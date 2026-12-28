/**
 * 통합 테스트: 오늘·우리 탭이 새로 쓰는 쓰기(하트·칭찬 읽음·상태 한 줄)의 규칙과, 화면이 쓰는 조회가 규칙에서 허용되는지
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, Firestore, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: Firestore;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; }, auth: {}, storage: {} }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: jest.fn(async () => ({ base64: 'QUJD', width: 10, height: 10 })) }));
import { getEventsOn, subscribeUpcoming } from '../../core/calendar';
import { addDaysYMD, eventDateFromYMD, getTodayKST } from '../../core/utils/date';
import { addCompliment, Compliment, getComplimentSummary, subscribeUnreadCompliments } from '../../features/compliment-jar';
import { getBingoSummary } from '../../features/couple-bingo';
import { addExtraPhoto, foodId, setFoodHeart, setMealPhoto } from '../../features/daily-food';
import { getGratitudeHistory, setTodayGratitude } from '../../features/daily-gratitude';
import { subscribeOpenRound } from '../../features/date-decision';
import { getMomentsSummary } from '../../features/first-moments';
import { getWishlistSummary } from '../../features/gift-wishlist';
import { getRecentMoods, setTodayMood } from '../../features/mood-share';
import { sendNightMessage, subscribeGreetings } from '../../features/night-message';
import { getPlaylistSummary } from '../../features/our-playlist';
import { clearAll, first } from './fixtures/live';

let env: RulesTestEnvironment;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const seed = (path: string, data: Record<string, unknown>) => env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), path), data));
const today = getTodayKST();

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: {
    host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
  } });
});
beforeEach(async () => {
  await clearAll(env);
  await seed('couples/pair', { memberIds: ['a', 'b'], status: 'active', createdAt: new Date() });
  for (const uid of ['a', 'b']) await seed(`users/${uid}`, { id: uid, coupleId: 'pair' });
  await seed('users/x', { id: 'x', coupleId: null });
  currentDb = as('a');
});
afterAll(() => env.cleanup());

describe('[BR-DF7] 밥 사진의 하트', () => {
  const ID = `pair_a_${today}_dinner`;
  beforeEach(() => setMealPhoto('pair', 'a', 'dinner', 'file:///a.jpg'));

  it('상대는 남기고 거둘 수 있고, 올린 사람과 남은 남길 수 없다', async () => {
    await expect(setFoodHeart(ID, true)).rejects.toThrow();
    currentDb = as('b');
    await setFoodHeart(ID, true);
    expect((await getDoc(doc(currentDb, 'foodLogs', ID))).data()!.heartAt).toBeInstanceOf(Timestamp);
    await setFoodHeart(ID, false);
    await assertFails(updateDoc(doc(as('x'), 'foodLogs', ID), { heartAt: serverTimestamp() }));
  });

  it('하트를 핑계로 다른 값을 바꾸거나 시각을 꾸밀 수 없다', async () => {
    const theirs = doc(as('b'), 'foodLogs', ID);
    await assertFails(updateDoc(theirs, { heartAt: serverTimestamp(), name: '바꿈' }));
    await assertFails(updateDoc(theirs, { heartAt: Timestamp.fromMillis(0) }));
  });

  it('다시 찍으면 앞 사진에 받은 하트는 사라진다', async () => {
    currentDb = as('b'); await setFoodHeart(ID, true);
    currentDb = as('a'); await setMealPhoto('pair', 'a', 'dinner', 'file:///b.jpg');
    expect((await getDoc(doc(currentDb, 'foodLogs', ID))).data()!.heartAt).toBeUndefined();
  });
});

it('[BR-DF3] 어제 올리지 못한 끼니를 오늘 다시 올리면 어제의 기록이 된다', async () => {
  const yesterday = addDaysYMD(today, -1);
  await setMealPhoto('pair', 'a', 'dinner', 'file:///a.jpg', yesterday);
  expect((await getDoc(doc(currentDb, 'foodLogs', `pair_a_${yesterday}_dinner`))).data()).toMatchObject({ date: yesterday, mealType: 'dinner' });
});

it('[BR-DF8] 더 찍은 사진은 처음 정한 ID 로 두 번 올려도 한 장이다', async () => {
  const id = foodId('pair', 'a', today, 'extra');
  await addExtraPhoto('pair', 'a', 'file:///a.jpg', { id, date: today });
  await addExtraPhoto('pair', 'a', 'file:///a.jpg', { id, date: today });
  const photo = (await getDoc(doc(currentDb, 'foodLogs', id))).data()!.photoUrl as string;
  expect((await getDocs(collection(currentDb, 'couples/pair/album'))).docs.map(d => [d.id, d.data().sourceId])).toEqual([[photo.split('/')[1], id]]);
});

describe('[BR-CJ6] 칭찬 읽음', () => {
  const unread = (uid: string) => { currentDb = as(uid); return first<Compliment[]>((next, fail) => subscribeUnreadCompliments('pair', uid, next, fail)); };

  it('받은 사람만 한 번 읽음으로 남길 수 있고, 글은 고칠 수 없다', async () => {
    await addCompliment('pair', 'a', 'b', '웃는 게 예뻐');
    expect(await unread('a')).toEqual([]);
    const [mine] = await unread('b');
    expect(mine!.text).toBe('웃는 게 예뻐');
    const path = `compliments/${mine!.id}`;
    await assertFails(updateDoc(doc(as('a'), path), { readAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as('b'), path), { readAt: serverTimestamp(), text: '바꿈' }));
    await assertFails(updateDoc(doc(as('b'), path), { readAt: Timestamp.fromMillis(0) }));
    await assertSucceeds(updateDoc(doc(as('b'), path), { readAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as('b'), path), { readAt: serverTimestamp() }));
    expect(await unread('b')).toEqual([]);
  });

  it('읽음 기록이 없던 옛 칭찬은 새것으로 세지 않는다', async () => {
    await seed('compliments/old', { coupleId: 'pair', fromUid: 'b', toUid: 'a', text: '옛날', createdAt: new Date() });
    expect(await unread('a')).toEqual([]);
    expect(await getComplimentSummary('pair', 'a')).toEqual({ count: 1, latest: '옛날' });
  });
});

it('[BR-5] 상태 한 줄은 200자를 넘으면 규칙에서도 막고, 예전 앱이 적은 문서도 고칠 수 있다', async () => {
  const path = `moodChecks/pair_a_${today}`;
  const base = { coupleId: 'pair', userId: 'a', date: today, mood: 'good', canMeet: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
  await assertFails(setDoc(doc(currentDb, path), { ...base, memo: 'a'.repeat(201) }));
  await seed(path, { ...base, energy: 4, memo: 'a'.repeat(200), createdAt: new Date(), updatedAt: new Date() });
  await setTodayMood({ coupleId: 'pair', userId: 'a', mood: 'bad', canMeet: false });
  expect((await getDoc(doc(currentDb, path))).data()).toMatchObject({ mood: 'bad', energy: 4, memo: null });
  await assertFails(updateDoc(doc(currentDb, path), { memo: 'a'.repeat(201) }));
});

it('오늘 탭과 우리 탭이 쓰는 조회가 모두 규칙에서 허용되고, 남에게는 막힌다', async () => {
  const at = Timestamp.now();
  await seed('calendarEvents/trip', { coupleId: 'pair', createdBy: 'b', type: 'travel', title: '부산', date: Timestamp.fromDate(eventDateFromYMD(addDaysYMD(today, -2))), endDate: Timestamp.fromDate(eventDateFromYMD(today)), photoIds: [], createdAt: at });
  await seed('calendarEvents/past', { coupleId: 'pair', createdBy: 'b', type: 'date', title: '지난 것', date: Timestamp.fromDate(eventDateFromYMD(addDaysYMD(today, -1))), photoIds: [], createdAt: at });
  await seed('voteSessions/v', { coupleId: 'pair', status: 'in_progress', choices: { b: 'c1' }, startedAt: at });
  await seed('firstMoments/m', { coupleId: 'pair', title: '첫 캠핑', date: '2026-10-01', addedBy: 'a', createdAt: at });
  await seed('playlistSongs/s', { coupleId: 'pair', title: '밤편지', artist: '아이유', addedBy: 'a', createdAt: at, addedAt: at });
  await seed('wishlistItems/w', { coupleId: 'pair', ownerUid: 'a', name: '장갑', createdAt: at });
  await setTodayGratitude({ coupleId: 'pair', userId: 'a', message: '고마워' });
  await sendNightMessage('pair', 'a', 'night', '잘자');
  await setTodayMood({ coupleId: 'pair', userId: 'a', mood: 'great', canMeet: true });

  const readAll = async () => ({
    upcoming: (await first<{ title: string }[]>((next, fail) => subscribeUpcoming('pair', today, next, fail))).map(e => e.title),
    onDay: (await getEventsOn('pair', addDaysYMD(today, -1))).map(e => e.title),
    round: (await first<{ id: string } | null>((next, fail) => subscribeOpenRound('pair', next, fail)))?.id,
    moments: await getMomentsSummary('pair'), songs: (await getPlaylistSummary('pair')).count, wishes: (await getWishlistSummary('pair')).count, bingo: await getBingoSummary('pair'),
    moods: (await getRecentMoods('pair', 'a')).length, thanks: (await getGratitudeHistory('pair', ['a', 'b'], addDaysYMD(today, 1))).days.length,
    greetings: Object.keys(await first<object>((next, fail) => subscribeGreetings('pair', 'night', today, next, fail))).length <= 1,
  });
  currentDb = as('b');
  // 여행은 끝나는 날까지, 어제로 끝난 일정은 나오지 않는다(BR-TD5).
  expect(await readAll()).toEqual({ upcoming: ['부산'], onDay: ['지난 것'], round: 'v', moments: { count: 1, latest: '첫 캠핑' }, songs: 1, wishes: 1, bingo: null, moods: 1, thanks: 1, greetings: true });
  currentDb = as('x');
  await expect(readAll()).rejects.toThrow();
  await expect(getMomentsSummary('pair')).rejects.toThrow();
  await expect(getGratitudeHistory('pair', ['a'], addDaysYMD(today, 1))).rejects.toThrow();
});
