/**
 * 통합 테스트: 쌓는 기록 다섯 기능의 실제 쓰기가 보안 규칙에서 되는지, 남의 것을 바꾸는 쓰기가 막히는지
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, Firestore, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: Firestore;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; }, auth: {}, storage: {} }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: jest.fn(async () => ({ base64: 'QUJD', width: 10, height: 10 })) }));
import { AlbumEntry, subscribeAlbumOf } from '../../core/album';
import { addCompliment, Compliment, countCompliments, drawCompliment, markComplimentRead, Side, subscribeCompliments } from '../../features/compliment-jar';
import { BingoBoard, Boards, checkCell, DEFAULT_BINGO_ITEMS, deleteCellPhoto, getPastBoards, renameItem, startBoard, subscribeBoards, uncheckCell } from '../../features/couple-bingo';
import { deleteMoment, FirstMoment, saveMoment, subscribeMoments } from '../../features/first-moments';
import { deleteWish, saveWish, setHold, setReceived, subscribeHolds, subscribeWishes, Wish } from '../../features/gift-wishlist';
import { deleteSong, saveSong, Song, subscribeSongs } from '../../features/our-playlist';
import { clearAll, first } from './fixtures/live';

let env: RulesTestEnvironment;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
/** 앱을 이 사람의 기기로 바꾼다 */
const be = (uid: string) => { currentDb = as(uid); };
const seed = (path: string, data: Record<string, unknown>) => env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), path), data));
/** 규칙을 거치지 않고 서버에 실제로 남은 것을 본다 */
async function peek<T>(read: (db: Firestore) => Promise<T>): Promise<T> {
  let value: T;
  await env.withSecurityRulesDisabled(async ctx => { value = await read(ctx.firestore() as unknown as Firestore); });
  return value!;
}
const raw = (path: string) => peek(async db => (await getDoc(doc(db, path))).data());
const countIn = (path: string) => peek(async db => (await getDocs(collection(db, path))).size);
const PHOTO = { uri: 'file:///a.jpg' };

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: { host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8') } });
});
beforeEach(async () => {
  await clearAll(env);
  await seed('couples/pair', { memberIds: ['a', 'b'], status: 'active', createdAt: new Date() });
  for (const uid of ['a', 'b']) await seed(`users/${uid}`, { id: uid, coupleId: 'pair' });
  await seed('users/x', { id: 'x', coupleId: null });
  be('a');
});
afterAll(() => env.cleanup());

describe('처음 한 것들', () => {
  const input = { title: '첫 캠핑', date: '2026-10-03', memo: '비가 왔다' };
  const moments = () => first<FirstMoment[]>((next, fail) => subscribeMoments('pair', 10, next, fail));

  it('[BR-FM5/7/8] 상대가 고치고 사진을 바꿀 수 있지만 지울 수는 없다', async () => {
    await saveMoment('pair', 'a', 'm', input, PHOTO);
    be('b');
    await saveMoment('pair', 'b', 'm', { ...input, title: '첫 글램핑', date: '2026-10-04' }, 'keep', { changed: ['title', 'date'] });
    await saveMoment('pair', 'b', 'm', { ...input, title: '첫 글램핑' }, PHOTO, { changed: ['date'] });
    expect(await moments()).toMatchObject([{ title: '첫 글램핑', addedBy: 'a', date: '2026-10-03' }]);
    expect([await countIn('couples/pair/photoData'), await countIn('couples/pair/album')]).toEqual([1, 1]);
    await expect(deleteMoment('m')).rejects.toThrow();
    be('a');
    await deleteMoment('m');
    expect([await countIn('firstMoments'), await countIn('couples/pair/photoData'), await countIn('couples/pair/album')]).toEqual([0, 0, 0]);
  });

  it('[BR-FM9] 같은 일정에서 둘이 함께 남기면 하나만 남고, 늦은 쪽은 거절된다', async () => {
    const [dbA, dbB] = [as('a'), as('b')];
    const leave = (db: Firestore, uid: string, title: string) => { currentDb = db; return saveMoment('pair', uid, 'event-1', { ...input, title }, null, { eventId: 'event-1' }); };
    const results = await Promise.allSettled([leave(dbA, 'a', '첫 캠핑'), leave(dbB, 'b', '우리 첫 캠핑')]);
    expect(results.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await countIn('firstMoments')).toBe(1);
    be('b');
    await expect(saveMoment('pair', 'b', '지운 것', input, 'keep', { changed: ['title'] })).rejects.toMatchObject({ reason: 'gone' });
    expect(await countIn('firstMoments')).toBe(1);
  });

  it('적은 사람·적은 때를 바꾸거나 다른 커플의 사진을 붙일 수 없고, 남은 손댈 수 없다', async () => {
    await saveMoment('pair', 'a', 'm', input);
    const theirs = doc(as('b'), 'firstMoments/m');
    for (const patch of [{ addedBy: 'b' }, { createdAt: serverTimestamp() }, { title: '' }, { date: '10월 3일' }, { photoUrl: 'fsphoto:other/p' }, { eventId: 'e' }]) await assertFails(updateDoc(theirs, patch));
    await assertFails(getDoc(doc(as('x'), 'firstMoments/m')));
    await assertFails(updateDoc(doc(as('x'), 'firstMoments/m'), { title: '바꿈' }));
  });

  it('[BR-FM9] 일정 사진을 베껴 온 뒤 일정 사진이 지워져도 남는다', async () => {
    await seed('couples/pair/photoData/ev', { data: 'QUJD', width: 10, height: 10, createdBy: 'b' });
    await saveMoment('pair', 'a', 'm', input, { borrow: 'fsphoto:pair/ev' }, { eventId: 'event-1' });
    await deleteDoc(doc(as('b'), 'couples/pair/photoData/ev'));
    const { photoUrl } = (await moments())[0]!;
    expect(await raw(`couples/pair/photoData/${photoUrl!.split('/')[1]}`)).toMatchObject({ data: 'QUJD', createdBy: 'a' });
  });
});

describe('플레이리스트', () => {
  const input = { title: '밤편지', artist: '아이유', period: '', memo: '', link: '' };
  const songs = () => first<Song[]>((next, fail) => subscribeSongs('pair', 10, next, fail));

  it('[BR-6/7] 상대가 넣은 곡도 고치고 지운다', async () => {
    await saveSong('pair', 'a', 's', input);
    be('b');
    await saveSong('pair', 'b', 's', { ...input, link: 'youtu.be/abc', memo: '드라이브' }, ['link', 'memo']);
    expect(await songs()).toMatchObject([{ addedBy: 'a', link: 'https://youtu.be/abc', memo: '드라이브' }]);
    await deleteSong('s');
    expect(await songs()).toEqual([]);
  });

  it('넣은 사람을 바꾸거나 주소가 아닌 링크를 둘 수 없고, 남은 손댈 수 없다', async () => {
    await saveSong('pair', 'a', 's', input);
    const theirs = doc(as('b'), 'playlistSongs/s');
    for (const patch of [{ addedBy: 'b' }, { link: 'javascript:alert(1)' }, { title: '' }, { memo: '가'.repeat(101) }, { extra: 1 }]) await assertFails(updateDoc(theirs, patch));
    await assertFails(updateDoc(doc(as('x'), 'playlistSongs/s'), { title: '바꿈' }));
    await assertFails(deleteDoc(doc(as('x'), 'playlistSongs/s')));
  });
});

describe('위시리스트', () => {
  const input = { name: '이어폰', memo: '', priceRange: '', link: 'shop.example.com' };
  const wishes = () => first<Wish[]>((next, fail) => subscribeWishes('pair', next, fail));
  const holds = (uid: string) => first<string[]>((next, fail) => subscribeHolds('pair', uid, next, fail));

  it('[BR-GW3/4/6/7] 적은 사람만 고치고 받았다고 표시하고 지운다', async () => {
    await saveWish('pair', 'a', 'w', input, PHOTO);
    be('b');
    await expect(saveWish('pair', 'b', 'w', { ...input, name: '바꿈' }, 'keep', ['name'])).rejects.toThrow();
    await expect(setReceived('w', true)).rejects.toThrow();
    await expect(deleteWish('w')).rejects.toThrow();
    be('a');
    await setReceived('w', true);
    expect(await wishes()).toMatchObject([{ received: true, receivedAt: expect.any(Date), link: 'https://shop.example.com' }]);
    await setReceived('w', false);
    await deleteWish('w');
    expect([await countIn('wishlistItems'), await countIn('couples/pair/photoData')]).toEqual([0, 0]);
  });

  it('[BR-GW8] 찜은 찜한 사람만 읽고 쓴다', async () => {
    expect(await holds('a')).toEqual([]);
    await setHold('pair', 'a', [], 'w', true);
    expect(await holds('a')).toEqual(['w']);
    be('b');
    await expect(holds('a')).rejects.toThrow();
    await expect(setHold('pair', 'a', [], 'w', false)).rejects.toThrow();
    await assertFails(getDocs(collection(as('b'), 'couples/pair/wishHolds')));
    await assertFails(getDoc(doc(as('x'), 'couples/pair/wishHolds/x')));
  });
});

describe('칭찬 저금통', () => {
  const page = (uid: string, side: Side) => first<Compliment[]>((next, fail) => subscribeCompliments('pair', uid, side, 10, next, fail));

  it('[BR-CJ2/5/7] 받은 것과 넣은 것을 읽고, 같은 ID 로 다시 보내도 하나이며, 아무거나 하나 꺼낸다', async () => {
    await addCompliment('pair', 'a', 'b', '첫째', 'c1');
    await addCompliment('pair', 'a', 'b', '첫째', 'c1');
    await addCompliment('pair', 'a', 'b', '둘째', 'c2');
    expect((await page('a', 'sent')).map(c => c.text)).toEqual(['둘째', '첫째']);
    be('b');
    expect(await countCompliments('pair', 'b', 'received')).toBe(2);
    expect(await countCompliments('pair', 'b', 'sent')).toBe(0);
    await markComplimentRead('c1');
    expect((await page('b', 'received')).find(c => c.id === 'c1')!.readAt).toBeInstanceOf(Date);
    expect((await drawCompliment('pair', 'b', 'c1'))!.id).toBe('c2');
    expect((await drawCompliment('pair', 'b', 'c2', 'zzz'))!.id).toBe('c1');
  });
});

describe('데이트 빙고', () => {
  const boards = () => first<Boards>((next, fail) => subscribeBoards('pair', next, fail));

  it('[BR-1/4/9/11/12] 한 판을 둘이 채우고, 다음 판을 시작하면 지난 판으로 간다', async () => {
    await startBoard('pair', DEFAULT_BINGO_ITEMS, null, 'one');
    await checkCell('pair', 'one', 'a', 0, PHOTO);
    be('b');
    await checkCell('pair', 'one', 'b', 1, PHOTO);
    await renameItem('one', 2, '별 보기');
    const current = (await boards()).current!;
    expect(current).toMatchObject({ id: 'one', checkedItems: { 0: true, 1: true }, checkedBy: { 0: { uid: 'a' }, 1: { uid: 'b' } } });
    expect(current.items[2]).toBe('별 보기');
    expect((await first<AlbumEntry[]>((next, fail) => subscribeAlbumOf('pair', 'one', next, fail))).map(e => e.by).sort()).toEqual(['a', 'b']);
    await deleteCellPhoto('one', current.photos[1]!.ref);
    await uncheckCell('one', 0);
    expect([await countIn('couples/pair/photoData'), await countIn('couples/pair/album')]).toEqual([0, 0]);
    expect(await raw('bingoBoards/one')).toMatchObject({ checkedItems: { 1: true }, photos: {} });

    await startBoard('pair', DEFAULT_BINGO_ITEMS, current.id, 'two');
    expect((await boards()).current!.id).toBe('two');
    const past: BingoBoard[] = (await getPastBoards('pair', 10, null)).items;
    expect(past).toMatchObject([{ id: 'one', status: 'completed' }]);
  });

  it('둘이 서로 다른 칸을 동시에 눌러도 둘 다 남는다', async () => {
    await startBoard('pair', DEFAULT_BINGO_ITEMS, null, 'one');
    await Promise.all([0, 1, 2, 3, 4].map(i => checkCell('pair', 'one', 'a', i)));
    expect(await raw('bingoBoards/one')).toMatchObject({ checkedItems: { 0: true, 1: true, 2: true, 3: true, 4: true }, completedLines: [0] });
  });
});

describe('예전 앱이 보내던 모양도 그대로 받는다', () => {
  it('새로 적기와, 상대 목록에서 받았다고 누르기', async () => {
    const db = as('a');
    const at = serverTimestamp();
    await assertSucceeds(setDoc(doc(db, 'firstMoments/m'), { coupleId: 'pair', addedBy: 'a', title: '첫 여행', date: '2026-03-15', createdAt: at }));
    await assertSucceeds(setDoc(doc(db, 'playlistSongs/s'), { coupleId: 'pair', addedBy: 'a', title: '노래', artist: '가수', period: null, memo: null, createdAt: at }));
    await assertSucceeds(setDoc(doc(db, 'compliments/c'), { coupleId: 'pair', fromUid: 'a', toUid: 'b', text: '좋아', createdAt: at }));
    await assertSucceeds(setDoc(doc(db, 'wishlistItems/w'), { coupleId: 'pair', addedBy: 'a', name: '장갑', received: false, createdAt: at, memo: '털' }));
    await assertSucceeds(updateDoc(doc(as('b'), 'wishlistItems/w'), { received: true }));
    await assertFails(updateDoc(doc(as('b'), 'wishlistItems/w'), { received: 'yes' }));
  });

  it('빙고 칸을 누르면 판 전체를 다시 쓴다', async () => {
    await seed('bingoBoards/old', { coupleId: 'pair', status: 'active', items: DEFAULT_BINGO_ITEMS, checkedItems: {}, checkedBy: {}, completedLines: [], startedAt: new Date() });
    await assertSucceeds(updateDoc(doc(as('b'), 'bingoBoards/old'), { checkedItems: { 3: true }, checkedBy: { 3: { uid: 'b', at: serverTimestamp() } }, completedLines: [] }));
    expect((await boardsOf('b')).current).toMatchObject({ id: 'old', boardType: 'couple', checkedItems: { 3: true } });
  });
});
const boardsOf = (uid: string) => { be(uid); return first<Boards>((next, fail) => subscribeBoards('pair', next, fail)); };
