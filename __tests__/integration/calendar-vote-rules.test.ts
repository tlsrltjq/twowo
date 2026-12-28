/**
 * 통합 테스트: 일정의 시각·알림·대표 사진과 "어디 갈까" 라운드(후보 범위·그만두기·하나 뽑기)의 규칙,
 * 그리고 화면이 쓰는 조회와 저장이 실제 Firestore 에서 되는지
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, Firestore, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: Firestore;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; }, auth: {}, storage: {} }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: jest.fn() }));
import { CalendarEvent, createEvent, newEventId, setEventCover, subscribeEvent, subscribeEvents, updateEvent } from '../../core/calendar';
import { eventDateFromYMD } from '../../core/utils/date';
import { addCandidate, cancelRound, castVote, DateCandidate, drawOne, getVoteHistory, removeCandidate, startNewRound, subscribeCandidates, subscribeLastResult, subscribeOpenRound, VoteSession } from '../../features/date-decision';
import { clearAll, first } from './fixtures/live';

let env: RulesTestEnvironment;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const seed = (path: string, data: Record<string, unknown>) => env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), path), data));
const read = async (path: string) => (await getDoc(doc(currentDb, path))).data()!;

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: { host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8') } });
});
beforeEach(async () => {
  await clearAll(env);
  await seed('couples/pair', { memberIds: ['a', 'b'], status: 'active', createdAt: new Date() });
  for (const uid of ['a', 'b']) await seed(`users/${uid}`, { id: uid, coupleId: 'pair' });
  await seed('users/x', { id: 'x', coupleId: null });
  currentDb = as('a');
});
afterAll(() => env.cleanup());

const BASE = { coupleId: 'pair', createdBy: 'a', type: 'date' as const, title: '성수 데이트', date: eventDateFromYMD('2026-12-30') };

describe('일정', () => {
  it('[BR-13][BR-14] 시각과 알림을 저장하고 읽는다. 같은 ID 로 다시 저장해도 하나다', async () => {
    const id = newEventId();
    await createEvent({ ...BASE, time: '19:00', reminders: ['dayBefore', 'hourBefore'] }, id);
    await createEvent({ ...BASE, time: '19:00', reminders: ['dayBefore', 'hourBefore'] }, id);
    const events = await first<CalendarEvent[]>((next, fail) => subscribeEvents('pair', { first: '2026-12-01', last: '2026-12-31' }, next, fail));
    expect(events).toEqual([expect.objectContaining({ id, time: '19:00', reminders: ['dayBefore', 'hourBefore'], coverPhotoId: null, photoIds: [] })]);
  });

  it('상대가 만든 일정도 고치고, 대표 사진을 바꿀 수 있다', async () => {
    const id = await createEvent({ ...BASE, time: '19:00' });
    currentDb = as('b');
    await updateEvent(id, { time: null, date: eventDateFromYMD('2026-12-31'), placeName: undefined });
    await setEventCover(id, 'p1');
    expect(await first<CalendarEvent | null>((next, fail) => subscribeEvent(id, next, fail))).toMatchObject({ time: null, coverPhotoId: 'p1', createdBy: 'a' });
  });

  it('형식이 다른 시각·알림·대표 사진은 막는다', async () => {
    const good = { ...BASE, createdAt: new Date(), photoIds: [] };
    const at = (n: number) => doc(currentDb, `calendarEvents/e${n}`);
    await assertFails(setDoc(at(1), { ...good, time: '25:00' }));
    await assertFails(setDoc(at(2), { ...good, time: 1900 }));
    await assertFails(setDoc(at(3), { ...good, reminders: ['always'] }));
    await assertFails(setDoc(at(4), { ...good, reminders: 'dayBefore' }));
    await assertFails(setDoc(at(5), { ...good, coverPhotoId: { evil: true } }));
    await assertSucceeds(setDoc(at(6), { ...good, time: null, reminders: [], coverPhotoId: null }));
    await assertFails(updateDoc(at(6), { time: '7:00' }));
  });

  it('새 칸을 모르는 예전 앱도 만들고 고칠 수 있다', async () => {
    const ref = doc(currentDb, 'calendarEvents/old');
    await assertSucceeds(setDoc(ref, { ...BASE, createdAt: new Date(), endDate: null, photoIds: [] }));
    await assertSucceeds(updateDoc(ref, { title: '홍대', updatedAt: new Date() }));
    await updateEvent('old', { time: '10:05' });
    await assertSucceeds(updateDoc(ref, { title: '합정' }));
    expect(await read('calendarEvents/old')).toMatchObject({ title: '합정', time: '10:05' });
  });

  it('지워진 일정을 구독하면 막히지 않고 없음(null)으로 온다', async () => {
    expect(await first<CalendarEvent | null>((next, fail) => subscribeEvent('gone', next, fail))).toBeNull();
  });
});

describe('어디 갈까', () => {
  const ESCAPE = { id: 'escape', title: '방탈출' };
  const MOVIE = { id: 'movie', title: '영화관' };
  const BOTH = ['a', 'b'];
  const openRound = () => first<VoteSession | null>((next, fail) => subscribeOpenRound('pair', next, fail));
  const lastResult = () => first<VoteSession | null>((next, fail) => subscribeLastResult('pair', next, fail));
  /** a 는 방탈출, b 는 영화관을 골라 공개된 라운드 */
  const split = async () => {
    currentDb = as('a');
    const id = await startNewRound('pair', 'a');
    await castVote(id, 'a', ESCAPE, BOTH);
    currentDb = as('b');
    await castVote(id, 'b', MOVIE, BOTH);
    return id;
  };

  it('[BR-1] 후보를 함께 적고 지운다', async () => {
    await addCandidate('pair', 'a', '방탈출', 'escape');
    currentDb = as('b');
    expect(await first<DateCandidate[]>((next, fail) => subscribeCandidates('pair', next, fail))).toEqual([expect.objectContaining({ id: 'escape', title: '방탈출', createdBy: 'a' })]);
    await removeCandidate('escape');
    expect(await first<DateCandidate[]>((next, fail) => subscribeCandidates('pair', next, fail))).toEqual([]);
  });

  it('[BR-3][BR-5] 상대가 시작한 라운드에 함께하고, 둘 다 고르면 이름과 함께 공개된다', async () => {
    const id = await startNewRound('pair', 'a');
    currentDb = as('b');
    expect(await startNewRound('pair', 'b')).toBe(id);
    expect((await openRound())!.id).toBe(id);
    await castVote(id, 'b', ESCAPE, BOTH);
    currentDb = as('a');
    await castVote(id, 'a', ESCAPE, BOTH);
    expect(await openRound()).toBeNull();
    expect(await lastResult()).toMatchObject({ id, status: 'revealed', choices: { a: 'escape', b: 'escape' }, titles: { escape: '방탈출' } });
    expect((await getVoteHistory('pair')).map(r => r.id)).toEqual([id]);
  });

  it('[BR-12] 이 둘로 다시에서는 좁힌 후보만 고를 수 있고, 범위는 바꿀 수 없다', async () => {
    const id = await startNewRound('pair', 'a', ['escape', 'movie']);
    await expect(castVote(id, 'a', { id: 'walk', title: '한강' }, BOTH)).rejects.toThrow();
    await assertFails(updateDoc(doc(currentDb, 'voteSessions', id), { pool: ['walk', 'movie'] }));
    await castVote(id, 'a', MOVIE, BOTH);
    await assertFails(setDoc(doc(currentDb, 'voteSessions/one'), { coupleId: 'pair', status: 'in_progress', choices: {}, pool: ['escape'], startedAt: serverTimestamp() }));
  });

  it('[BR-12] 서로 달랐을 때 둘 중 하나를 한 번만 뽑는다', async () => {
    const id = await split();
    await assertFails(updateDoc(doc(currentDb, 'voteSessions', id), { drawnId: 'walk' }));
    await drawOne(id);
    const { drawnId } = await read(`voteSessions/${id}`);
    expect(['escape', 'movie']).toContain(drawnId);
    currentDb = as('a');
    await drawOne(id); // 두 번째는 아무 일도 하지 않는다
    expect((await read(`voteSessions/${id}`)).drawnId).toBe(drawnId);
    await assertFails(updateDoc(doc(currentDb, 'voteSessions', id), { drawnId: drawnId === 'escape' ? 'movie' : 'escape' }));
  });

  it('[BR-11] 공개 전에는 누구나 그만둘 수 있고, 공개된 뒤에는 그만두거나 지울 수 없다', async () => {
    const id = await startNewRound('pair', 'a');
    await castVote(id, 'a', ESCAPE, BOTH);
    currentDb = as('b');
    await cancelRound(id, 'b');
    expect(await openRound()).toBeNull();
    expect(await lastResult()).toBeNull();
    await expect(castVote(id, 'b', ESCAPE, BOTH)).rejects.toThrow();
    const done = await split();
    await assertFails(updateDoc(doc(currentDb, 'voteSessions', done), { status: 'cancelled', cancelledBy: 'b', cancelledAt: serverTimestamp() }));
  });

  it('남의 이름으로 그만두거나, 상대가 고른 후보의 이름을 바꾸거나, 공개 전에 뽑을 수 없다', async () => {
    const id = await startNewRound('pair', 'a');
    await castVote(id, 'a', ESCAPE, BOTH);
    const mine = doc(as('b'), 'voteSessions', id);
    await assertFails(updateDoc(mine, { status: 'cancelled', cancelledBy: 'a', cancelledAt: serverTimestamp() }));
    await assertFails(updateDoc(mine, { choices: { a: 'escape', b: 'movie' }, titles: { escape: '바꿔치기', movie: '영화관' }, status: 'revealed', revealedAt: serverTimestamp() }));
    await assertFails(updateDoc(mine, { drawnId: 'escape' }));
    await assertFails(updateDoc(doc(as('x'), 'voteSessions', id), { status: 'cancelled', cancelledBy: 'x', cancelledAt: serverTimestamp() }));
  });

  it('제목을 적지 않는 예전 앱도 고를 수 있다', async () => {
    const id = await startNewRound('pair', 'a');
    await assertSucceeds(updateDoc(doc(currentDb, 'voteSessions', id), { choices: { a: 'escape' } }));
    currentDb = as('b');
    await castVote(id, 'b', MOVIE, BOTH);
    expect(await lastResult()).toMatchObject({ titles: { movie: '영화관' } });
  });
});
