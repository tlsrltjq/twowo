import '../../../test-utils/mocks';

import { resetApp, restoreApp, seed, setClock, stored, storedUnder } from '../../../test-utils/app';
import { deleteWish, getWishlistSummary, saveWish, setHold, setReceived, subscribeHolds, subscribeWishes, Wish, wishSchema } from '../index';

const input = { name: '무선 이어폰', memo: '', priceRange: '', link: '' };
const ok = (patch: Partial<typeof input>) => wishSchema.safeParse({ ...input, ...patch }).success;
const list = () => { let seen: Wish[] = []; subscribeWishes('c1', wishes => { seen = wishes; }); return seen; };
const held = (uid = 'u1') => { let seen: string[] = []; subscribeHolds('c1', uid, ids => { seen = ids; }); return seen; };

beforeEach(() => { resetApp(); setClock('2026-12-28 12:00'); });
afterEach(restoreApp);

it('[BR-GW1/2/7] 이름은 1~60자, 메모 100자, 가격대 30자, 링크는 주소만', () => {
  expect([' ', '가'.repeat(60), '가'.repeat(61)].map(name => ok({ name }))).toEqual([false, true, false]);
  expect([100, 101].map(n => ok({ memo: '가'.repeat(n) }))).toEqual([true, false]);
  expect([30, 31].map(n => ok({ priceRange: '가'.repeat(n) }))).toEqual([true, false]);
  expect(['', 'shop.example.com/1', '그 가게'].map(link => ok({ link }))).toEqual([true, true, false]);
});

it('[BR-GW3/5] 내 이름으로 넣고, 두 사람의 것이 새것부터 온다', async () => {
  await saveWish('c1', 'u1', 'a', { ...input, memo: ' 흰색 ', link: 'shop.example.com/1' });
  setClock('2026-12-28 12:01');
  await saveWish('c1', 'u2', 'b', { ...input, name: '장갑' });
  expect(list()).toMatchObject([
    { id: 'b', addedBy: 'u2', name: '장갑' },
    { id: 'a', addedBy: 'u1', memo: '흰색', priceRange: null, link: 'https://shop.example.com/1', received: false, receivedAt: null },
  ]);
  expect(await getWishlistSummary('c1')).toEqual({ count: 2, latest: '장갑' });
});

it('[BR-GW4] 받은 때를 함께 남기고, 되돌리면 지운다. 받은 때가 없던 옛 기록도 받은 것으로 본다', async () => {
  await saveWish('c1', 'u1', 'a', input);
  await setReceived('a', true);
  expect(list()[0]).toMatchObject({ received: true, receivedAt: new Date('2026-12-28T03:00:00Z') });
  await setReceived('a', false);
  expect(list()[0]).toMatchObject({ received: false, receivedAt: null });
  seed('wishlistItems/a', { coupleId: 'c1', addedBy: 'u1', name: '옛것', received: true, createdAt: new Date() });
  expect(list()[0]).toMatchObject({ received: true, receivedAt: null });
});

it('[BR-GW7] 사진은 위시와 함께 쓰고 지우며, 사진 묶음에는 넣지 않는다', async () => {
  await saveWish('c1', 'u1', 'a', input, { uri: 'file:///a.jpg' });
  expect(stored('wishlistItems/a')).toMatchObject({ photoUrl: expect.stringMatching(/^fsphoto:c1\//), thumb: 'data:image/jpeg;base64,QUJD' });
  expect(storedUnder('couples/c1/album/')).toHaveLength(0);
  await deleteWish('a'); // BR-GW6
  expect(storedUnder('wishlistItems/')).toHaveLength(0);
  expect(storedUnder('couples/c1/photoData/')).toHaveLength(0);
});

it('[regression] [BR-GW3] 다른 기기에서 받았다고 한 뒤에 고쳐도 받은 표시가 남고, 지운 위시는 다시 생기지 않는다', async () => {
  await saveWish('c1', 'u1', 'a', input);
  await setReceived('a', true);
  await saveWish('c1', 'u1', 'a', { ...input, memo: '흰색' }, 'keep', ['memo']);
  expect(list()[0]).toMatchObject({ memo: '흰색', received: true });
  await deleteWish('a');
  await expect(saveWish('c1', 'u1', 'a', { ...input, memo: '검정' }, 'keep', ['memo'])).rejects.toMatchObject({ reason: 'gone' });
  expect(storedUnder('wishlistItems/')).toHaveLength(0);
});

it('[BR-GW8] 찜은 내 문서에만 남고, 지워진 위시의 찜은 다음에 함께 사라진다', async () => {
  expect(held()).toEqual([]);
  await setHold('c1', 'u1', [], 'a', true);
  await setHold('c1', 'u1', ['a'], 'b', true);
  expect(held()).toEqual(['a', 'b']);
  expect(held('u2')).toEqual([]);
  await setHold('c1', 'u1', ['b'], 'c', true); // a 는 상대가 지움
  expect(held()).toEqual(['b', 'c']);
  await setHold('c1', 'u1', ['b', 'c'], 'b', false);
  expect(held()).toEqual(['c']);
});
