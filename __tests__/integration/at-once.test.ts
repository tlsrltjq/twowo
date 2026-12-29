/**
 * 통합 테스트: 두 사람이 같은 순간에 누른다. 실제 보안 규칙과 실제 트랜잭션으로 본다.
 * 늦은 쪽은 낡은 값을 읽고 쓴 것이 된다. 규칙이 문서의 지금 값을 보는 자리에서는 서버가 그것을 거절한다(core/utils/transact.ts).
 */
import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import * as sdk from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

import { clearAll } from './fixtures/live';

const { collection, doc, getDoc, getDocs, setDoc } = sdk;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
let env: RulesTestEnvironment;

/** 이 사람의 휴대폰에서 도는 앱. 한 앱에서 db 만 바꿔 끼우면, 기다렸다가 이어지는 코드가 남의 db 를 쓰게 된다. */
function phoneOf(uid: string) {
  let app!: ReturnType<typeof load>;
  jest.isolateModules(() => {
    jest.doMock('firebase/firestore', () => sdk); // SDK 는 하나를 함께 써야 서로의 문서 참조를 알아본다
    jest.doMock('../../core/config/firebase', () => ({ db: env.authenticatedContext(uid).firestore(), auth: { currentUser: { uid } }, storage: {} }));
    jest.doMock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: async () => ({ base64: 'QUJD', width: 10, height: 10 }) }));
    app = load();
  });
  return app;
}
const load = () => ({
  ...require('../../core/calendar') as typeof import('../../core/calendar'),
  ...require('../../core/storage') as typeof import('../../core/storage'),
  ...require('../../features/couple-bingo') as typeof import('../../features/couple-bingo'),
  ...require('../../features/date-decision') as typeof import('../../features/date-decision'),
  ...require('../../features/first-moments') as typeof import('../../features/first-moments'),
});
type Phone = ReturnType<typeof load>;

let mine: Phone;
let theirs: Phone;
/** 두 사람이 함께 누르고, 저마다 어떻게 끝났는지 */
const press = (what: (phone: Phone, uid: string) => Promise<unknown>) =>
  Promise.all([what(mine, 'a'), what(theirs, 'b')].map(done => done.then(() => 'ok', (e: { reason?: string; code?: string; message: string }) => e.reason ?? e.code ?? e.message)));
/** 규칙을 거치지 않고 서버에 남은 것을 본다 */
async function peek<T>(read: (db: sdk.Firestore) => Promise<T>): Promise<T> {
  let value!: T;
  await env.withSecurityRulesDisabled(async ctx => { value = await read(ctx.firestore() as unknown as sdk.Firestore); });
  return value;
}
const at = (path: string) => peek(async db => (await getDoc(doc(db, path))).data()!);
const countIn = (path: string) => peek(async db => (await getDocs(collection(db, path))).size);
const openRounds = () => peek(async db => (await getDocs(collection(db, 'voteSessions'))).docs.filter(d => d.data()['status'] === 'in_progress').map(d => d.id));

const PHOTO = { uri: 'file:///a.jpg' };
const BOTH = ['ok', 'ok'];

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: { host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8') } });
});
// 두 휴대폰은 테스트마다 새로 켠다. 하나를 이어 쓰면 다시 돌린 시도도 쉬고 있는 연결을 기다리다 실패한다(fixtures/retry.ts).
beforeEach(async () => {
  await clearAll(env);
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore() as unknown as sdk.Firestore;
    await setDoc(doc(db, 'couples/pair'), { memberIds: ['a', 'b'], status: 'active', createdAt: new Date() });
    for (const uid of ['a', 'b']) await setDoc(doc(db, `users/${uid}`), { id: uid, coupleId: 'pair' });
  });
  mine = phoneOf('a'); theirs = phoneOf('b');
});
afterAll(() => env.cleanup());

describe('어디 갈까', () => {
  it('[regression] [BR-5] 둘 다 고른 것이 남고 그 자리에서 공개된다', async () => {
    const id = await mine.startNewRound('pair', 'a');
    expect(await press((phone, uid) => phone.castVote(id, uid, uid === 'a' ? { id: 'escape', title: '방탈출' } : { id: 'movie', title: '영화관' }, ['a', 'b']))).toEqual(BOTH);
    expect(await at(`voteSessions/${id}`)).toMatchObject({ status: 'revealed', choices: { a: 'escape', b: 'movie' }, titles: { escape: '방탈출', movie: '영화관' } });
    // [BR-12] 이어서 함께 뽑아도 하나로 정해진다
    expect(await press(phone => phone.drawOne(id))).toEqual(BOTH);
    expect(['escape', 'movie']).toContain((await at(`voteSessions/${id}`))['drawnId']);
  });

  it('[regression] [BR-3] 함께 시작해도 고르는 중인 라운드는 하나만 남고, 함께 그만두면 아무것도 남지 않는다', async () => {
    expect(await press((phone, uid) => phone.startNewRound('pair', uid))).toEqual(BOTH);
    const open = await openRounds();
    expect(open).toHaveLength(1);
    expect(await press((phone, uid) => phone.cancelRound(open[0]!, uid))).toEqual(BOTH);
    expect(await openRounds()).toEqual([]);
  });
});

describe('일정', () => {
  it('[regression] 같은 사진과 같은 일정을 함께 지워도 둘 다 지운 것이 되고, 사진은 하나도 남지 않는다', async () => {
    const eventId = await mine.createEvent({ coupleId: 'pair', createdBy: 'a', type: 'date', title: '홍대', date: new Date() });
    const upload = (phone: Phone) => phone.uploadPhoto(PHOTO.uri, { coupleId: 'pair', eventId, currentPhotoCount: 0 });
    expect(await press(upload)).toEqual(BOTH);
    expect((await at(`calendarEvents/${eventId}`))['photoIds']).toHaveLength(2);
    const { photoId } = await upload(mine);
    expect(await press(phone => phone.deletePhoto(photoId))).toEqual(BOTH);
    expect(await press(phone => phone.deleteEvent(eventId))).toEqual(BOTH);
    for (const path of ['calendarEvents', 'photos', 'couples/pair/photoData', 'couples/pair/album']) expect([path, await countIn(path)]).toEqual([path, 0]);
  });
});

describe('쌓는 기록', () => {
  it('[BR-4] 빙고의 다른 칸은 둘 다 남고, 같은 칸의 사진을 함께 바꾸면 하나만 남는다', async () => {
    await mine.startBoard('pair', mine.DEFAULT_BINGO_ITEMS.slice(0, 25), null, 'board');
    expect(await press((phone, uid) => phone.checkCell('pair', 'board', uid, uid === 'a' ? 0 : 1))).toEqual(BOTH);
    expect((await at('bingoBoards/board'))['checkedItems']).toEqual({ 0: true, 1: true });
    expect(await press((phone, uid) => phone.checkCell('pair', 'board', uid, 2, PHOTO))).toEqual(BOTH);
    const url = (await at('bingoBoards/board'))['photos'][2].ref as string;
    expect([await countIn('couples/pair/photoData'), url.startsWith('fsphoto:pair/')]).toEqual([1, true]);
    expect(await press(phone => phone.uncheckCell('board', 2))).toEqual(BOTH);
    expect(await countIn('couples/pair/photoData')).toBe(0);
  });

  it('[BR-FM9] 같은 일정에서 함께 남기면 하나만 남고, 늦은 쪽은 상대가 먼저 남겼다고 듣는다', async () => {
    const input = { title: '첫 캠핑', date: '2026-10-03', memo: '' };
    expect((await press((phone, uid) => phone.saveMoment('pair', uid, 'event-1', input, PHOTO, { eventId: 'event-1' }))).sort()).toEqual(['ok', 'taken']);
    expect([await countIn('firstMoments'), await countIn('couples/pair/photoData'), await countIn('couples/pair/album')]).toEqual([1, 1, 1]);
  });
});
