import '../../../test-utils/mocks';

import { resetApp, restoreApp, seed, setClock, stored, storedUnder } from '../../../test-utils/app';
import {
  Boards, checkCell, DEFAULT_BINGO_ITEMS, deleteCellPhoto, getBingoSummary, getPastBoards, ITEM_MAX, nearestLine, renameItem, startBoard, subscribeBoards, uncheckCell,
} from '../index';

const checked = (...cells: number[]) => Object.fromEntries(cells.map(i => [i, true]));
const put = (id: string, patch: Record<string, unknown> = {}) => seed(`bingoBoards/${id}`, {
  coupleId: 'c1', boardType: 'couple', ownerUid: null, status: 'active', items: DEFAULT_BINGO_ITEMS, checkedItems: {}, checkedBy: {}, completedLines: [], startedAt: new Date(2026, 10, 1), ...patch,
});
const board = (id = 'b') => stored(`bingoBoards/${id}`)! as { items: string[]; checkedItems: object; checkedBy: Record<string, { uid: string }>; photos?: Record<string, { ref: string; by: string }>; completedLines: number[] };
const now = () => { let seen: Boards | undefined; subscribeBoards('c1', boards => { seen = boards; }); return seen!; };

beforeEach(() => { resetApp(); setClock('2026-12-28 12:00'); });
afterEach(restoreApp);

describe('판', () => {
  it('[BR-2/3/8] 25칸이 모두 1~20자여야 시작한다', async () => {
    const bad = [DEFAULT_BINGO_ITEMS.slice(1), [...DEFAULT_BINGO_ITEMS, '하나 더'], [' ', ...DEFAULT_BINGO_ITEMS.slice(1)], ['가'.repeat(ITEM_MAX + 1), ...DEFAULT_BINGO_ITEMS.slice(1)]];
    for (const items of bad) await expect(startBoard('c1', items, null)).rejects.toThrow('항목은');
    expect(storedUnder('bingoBoards/')).toHaveLength(0);
    expect(DEFAULT_BINGO_ITEMS.every(item => item.length <= ITEM_MAX)).toBe(true);
  });

  it('[BR-1/9] 새 판을 시작하면 지금 판은 지난 판이 되고, 새 판 하나만 남는다', async () => {
    put('b', { checkedItems: checked(...Array(25).keys()) });
    await startBoard('c1', DEFAULT_BINGO_ITEMS, now().current!.id, 'new');
    expect(now()).toMatchObject({ current: { id: 'new', status: 'active', checkedItems: {} }, others: [] });
    expect((await getPastBoards('c1', 10, null)).items.map(b => b.id)).toEqual(['b']);
  });

  it('[BR-1] 예전 앱의 둘째·셋째 판과 개인 판이 남아 있으면 가장 나중에 시작한 함께 판만 쓴다', () => {
    put('첫째', { startedAt: new Date(2026, 8, 1) }); put('둘째', { startedAt: new Date(2026, 9, 1), boardType: undefined });
    put('개인', { startedAt: new Date(2026, 11, 1), boardType: 'personal', ownerUid: 'u2' }); put('남', { coupleId: 'c2' });
    expect(now().current!.id).toBe('둘째');
    expect(now().others.map(b => b.id)).toEqual(['개인', '첫째']);
  });

  it('[BR-9] 지난 판은 나중에 끝낸 것부터 나눠 읽는다', async () => {
    for (const day of [1, 2, 3]) put(`${day}일`, { status: 'completed', completedAt: new Date(2026, 11, day) });
    put('b', { checkedItems: checked(0, 1) }); await startBoard('c1', DEFAULT_BINGO_ITEMS, 'b', 'new');
    const first = await getPastBoards('c1', 3, null);
    expect(first.items.map(b => b.id)).toEqual(['b', '3일', '2일']);
    expect(await getPastBoards('c1', 3, first.next)).toMatchObject({ items: [{ id: '1일' }], next: null });
  });

  it('우리 탭에는 지금 판에서 채운 칸과 줄을 준다', async () => {
    expect(await getBingoSummary('c1')).toBeNull();
    put('b', { checkedItems: checked(0, 1, 2, 3, 4, 7) });
    expect(await getBingoSummary('c1')).toEqual({ checked: 6, lines: 1 });
  });
});

describe('칸', () => {
  it('[BR-4/7] 누가 언제 했는지 남기고, 줄이 완성되면 그 줄을 알려 준다', async () => {
    put('b', { checkedItems: checked(1, 2, 3, 4) });
    expect(await checkCell('c1', 'b', 'u1', 6)).toEqual([]);
    expect(await checkCell('c1', 'b', 'u1', 0)).toEqual([0]);
    expect(board().completedLines).toEqual([0]);
    expect(board().checkedBy[0]).toEqual({ uid: 'u1', at: new Date('2026-12-28T03:00:00Z') });
  });

  it('[BR-4] 상대가 먼저 한 칸을 또 눌러도 한 사람은 바뀌지 않는다', async () => {
    put('b', { checkedItems: checked(0), checkedBy: { 0: { uid: 'u2', at: new Date() } } });
    expect(await checkCell('c1', 'b', 'u1', 0)).toEqual([]);
    expect(board().checkedBy[0]!.uid).toBe('u2');
  });

  it('[BR-6] 25칸을 다 채워도 판은 그대로 남는다', async () => {
    put('b', { checkedItems: checked(...[...Array(25).keys()].slice(1)) });
    expect(await checkCell('c1', 'b', 'u1', 0)).toEqual([0, 5, 10]);
    expect(now().current).toMatchObject({ id: 'b', status: 'active' });
  });

  it('[BR-4] 되돌리면 완성했던 줄도 풀린다. 없는 판은 던진다', async () => {
    put('b', { checkedItems: checked(0, 1, 2, 3, 4), completedLines: [0] });
    await uncheckCell('b', 2);
    expect(board()).toMatchObject({ checkedItems: checked(0, 1, 3, 4), completedLines: [] });
    await expect(checkCell('c1', '없음', 'u1', 0)).rejects.toThrow('찾을 수 없습니다');
  });

  it('[BR-11] 사진은 칸·사진 묶음과 함께 쓰이고, 되돌리면 함께 지워진다', async () => {
    put('b');
    await checkCell('c1', 'b', 'u1', 3, { uri: 'file:///a.jpg' });
    const { ref } = board().photos![3]!;
    const id = ref.split('/')[1];
    expect(board().photos![3]).toEqual({ ref: `fsphoto:c1/${id}`, by: 'u1' });
    expect(stored(`couples/c1/album/${id}`)).toMatchObject({ date: '2026-12-28', source: 'bingo', sourceId: 'b', by: 'u1', ref });
    await uncheckCell('b', 3);
    expect(board()).toMatchObject({ checkedItems: {}, photos: {} });
    for (const place of ['couples/c1/photoData/', 'couples/c1/album/']) expect(storedUnder(place)).toHaveLength(0);
  });

  it('[BR-11] 이미 한 칸에 사진을 붙이거나 바꿔도 한 사람은 그대로고, 앞 사진은 남지 않는다', async () => {
    put('b', { checkedItems: checked(3), checkedBy: { 3: { uid: 'u2', at: new Date() } } });
    await checkCell('c1', 'b', 'u1', 3, { uri: 'file:///a.jpg' });
    await checkCell('c1', 'b', 'u1', 3, { uri: 'file:///b.jpg' });
    expect(board().checkedBy[3]!.uid).toBe('u2');
    expect(storedUnder('couples/c1/photoData/')).toHaveLength(1);
    await deleteCellPhoto('b', board().photos![3]!.ref);
    expect(board()).toMatchObject({ checkedItems: checked(3), photos: {} });
    expect(storedUnder('couples/c1/photoData/')).toHaveLength(0);
  });

  it('[BR-8/12] 안 한 칸의 항목만 20자까지 고친다', async () => {
    put('b', { checkedItems: checked(0) });
    await renameItem('b', 1, ' 별 보러 가기 ');
    expect(board().items.slice(0, 3)).toEqual([DEFAULT_BINGO_ITEMS[0], '별 보러 가기', DEFAULT_BINGO_ITEMS[2]]);
    await expect(renameItem('b', 1, '가'.repeat(21))).rejects.toThrow('20자');
    await expect(renameItem('b', 0, '바꿈')).rejects.toThrow('이미 한 칸');
  });
});

describe('[BR-10] 가장 가까운 줄', () => {
  it.each([
    [[5, 6], 7, '하면 둘째 줄이 2칸 남아요'],
    [[2, 7, 12, 17], 22, '하면 세로 셋째 줄이 완성돼요'],
    [[0, 6, 12], 18, '하면 대각선 줄이 1칸 남아요'],
    [[], 12, null],
    [[1], 24, null],
  ])('%j 가 찬 판에서 %d 번 칸', (cells, index, text) => { expect(nearestLine(checked(...cells), index)).toBe(text); });
});
