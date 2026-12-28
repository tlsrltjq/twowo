import '../../../test-utils/mocks';

import { resetApp, restoreApp, seed, setClock, stored, storedUnder } from '../../../test-utils/app';
import { addCompliment, Compliment, drawCompliment, getComplimentSummary, markComplimentRead, Side, subscribeCompliments, subscribeUnreadCompliments } from '../index';

const list = (side: Side, count = 10) => { let seen: Compliment[] = []; subscribeCompliments('c1', 'u1', side, count, items => { seen = items; }); return seen; };
const put = (id: string, day: number, patch: Record<string, unknown> = {}) =>
  seed(`compliments/${id}`, { coupleId: 'c1', fromUid: 'u2', toUid: 'u1', text: id, createdAt: new Date(2026, 11, day), readAt: null, ...patch });

beforeEach(() => { resetApp(); setClock('2026-12-28 12:00'); });
afterEach(restoreApp);

it('[BR-CJ1] 1~150자만 받는다', async () => {
  for (const text of ['  ', '가'.repeat(151)]) await expect(addCompliment('c1', 'u1', 'u2', text)).rejects.toThrow('1~150자');
  await addCompliment('c1', 'u1', 'u2', ` ${'가'.repeat(150)} `);
  expect(storedUnder('compliments/')).toHaveLength(1);
});

it('[BR-CJ2/3] 상대에게 넣고, 같은 ID 로 다시 보내도 처음 넣은 글이 남는다', async () => {
  await addCompliment('c1', 'u1', 'u2', '웃는 게 예뻐', 'c');
  await addCompliment('c1', 'u1', 'u2', '바꾼 글', 'c');
  expect(stored('compliments/c')).toMatchObject({ coupleId: 'c1', fromUid: 'u1', toUid: 'u2', text: '웃는 게 예뻐', readAt: null });
});

it('[BR-CJ4/5] 받은 것과 넣은 것을 따로, 새것부터 준다', () => {
  put('어제', 27); put('오늘', 28); put('내 것', 26, { fromUid: 'u1', toUid: 'u2' }); put('남', 28, { coupleId: 'c2' });
  expect(list('received').map(c => c.id)).toEqual(['오늘', '어제']);
  expect(list('sent').map(c => c.id)).toEqual(['내 것']);
  expect(list('received', 1)).toHaveLength(1);
});

it('[BR-CJ6] 안 읽은 것만 오래된 것부터 주고, 읽으면 빠진다. 읽음 기록이 없던 칭찬은 새것이 아니다', async () => {
  put('셋째', 28); put('첫째', 26); put('읽은 것', 25, { readAt: new Date() }); put('옛것', 24, { readAt: undefined });
  let unread: Compliment[] = [];
  subscribeUnreadCompliments('c1', 'u1', items => { unread = items; });
  expect(unread.map(c => c.id)).toEqual(['첫째', '셋째']);
  await markComplimentRead('첫째');
  expect(unread.map(c => c.id)).toEqual(['셋째']);
  expect(list('received').find(c => c.id === '첫째')!.readAt).toBeInstanceOf(Date);
});

it('[BR-CJ7] 하나 꺼내면 지금 보는 것 말고 다른 것이 나온다. 끝에 닿으면 처음으로 돌아간다', async () => {
  for (const id of ['a', 'm', 'z']) put(id, 20);
  const draw = async (showing: string | null, from: string) => (await drawCompliment('c1', 'u1', showing, from))?.id;
  expect(await draw(null, 'b')).toBe('m');
  expect(await draw('m', 'b')).toBe('z');
  expect(await draw('z', 'n')).toBe('a');
  expect(await draw(null, 'zz')).toBe('a');
});

it('[BR-CJ7] 받은 것이 하나뿐이면 꺼낼 다른 것이 없다', async () => {
  put('a', 20);
  expect(await drawCompliment('c1', 'u1', 'a')).toBeNull();
});

it('우리 탭에는 받은 개수와 가장 최근에 받은 것을 준다', async () => {
  put('어제', 27); put('오늘', 28); put('내 것', 28, { fromUid: 'u1', toUid: 'u2' });
  expect(await getComplimentSummary('c1', 'u1')).toEqual({ count: 2, latest: null }); // 아직 열지 않은 것의 글은 주지 않는다
  put('오늘', 28, { readAt: new Date() });
  expect(await getComplimentSummary('c1', 'u1')).toEqual({ count: 2, latest: '오늘' });
  put('옛것', 29, { readAt: undefined }); // 읽음을 적기 전의 칭찬은 읽은 것으로 본다
  expect(await getComplimentSummary('c1', 'u1')).toEqual({ count: 3, latest: '옛것' });
});
