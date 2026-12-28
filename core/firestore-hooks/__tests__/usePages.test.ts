import { act, renderHook } from '@testing-library/react-native';

import { usePages } from '../usePages';

const read = jest.fn();
const show = (first: string | null = 'a') => renderHook(({ key }: { key: string | null }) => usePages<string, number>(key, cursor => read(key, cursor)), { initialProps: { key: first } });

beforeEach(() => { read.mockReset(); jest.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => jest.restoreAllMocks());

it('끝까지 이어 읽고, 끝이면 더 읽지 않는다', async () => {
  read.mockResolvedValueOnce({ items: ['1', '2'], next: 2 }).mockResolvedValueOnce({ items: ['3'], next: null });
  const { result } = await show();
  expect(result.current).toMatchObject({ items: ['1', '2'], more: true, loading: false });
  await act(async () => result.current.loadMore());
  expect(result.current).toMatchObject({ items: ['1', '2', '3'], more: false });
  await act(async () => result.current.loadMore());
  expect(read.mock.calls).toEqual([['a', null], ['a', 2]]);
});

it('읽는 동안 또 불러도 같은 쪽을 두 번 읽지 않는다', async () => {
  let done = (_: unknown) => {};
  read.mockResolvedValueOnce({ items: ['1'], next: 1 }).mockReturnValueOnce(new Promise(resolve => { done = resolve; }));
  const { result } = await show();
  await act(async () => { result.current.loadMore(); result.current.loadMore(); });
  expect(read).toHaveBeenCalledTimes(2);
  await act(async () => done({ items: ['2'], next: null }));
  expect(result.current.items).toEqual(['1', '2']);
});

it('다음 쪽을 읽지 못해도 읽은 것은 남고, 다시 시도하면 그 자리부터 읽는다', async () => {
  read.mockResolvedValueOnce({ items: ['1'], next: 1 }).mockRejectedValueOnce(new Error('끊김')).mockResolvedValueOnce({ items: ['2'], next: null });
  const { result } = await show();
  await act(async () => result.current.loadMore());
  expect(result.current).toMatchObject({ items: ['1'], failed: true, loading: false });
  await act(async () => result.current.retry());
  expect(result.current).toMatchObject({ items: ['1', '2'], failed: false });
  expect(read).toHaveBeenLastCalledWith('a', 1);
});

it('[regression] 읽지 못한 뒤에는 목록 끝에 다시 닿아도 스스로 읽지 않는다. "다시 시도"가 먹지 않는 사이가 생긴다', async () => {
  read.mockResolvedValueOnce({ items: ['1'], next: 1 }).mockRejectedValueOnce(new Error('끊김')).mockResolvedValueOnce({ items: ['2'], next: null });
  const { result } = await show();
  await act(async () => result.current.loadMore());
  await act(async () => result.current.loadMore()); // 실패한 줄이 나오면 목록이 길어져 다시 불린다
  expect(read).toHaveBeenCalledTimes(2);
  await act(async () => result.current.retry());
  expect(result.current.items).toEqual(['1', '2']);
});

it('[regression] 연결을 한순간 놓친 것은 알리지 않고 다시 읽는다', async () => {
  jest.useFakeTimers();
  read.mockRejectedValueOnce(Object.assign(new Error('끊김'), { code: 'unavailable' })).mockResolvedValueOnce({ items: ['1'], next: null });
  const { result } = await show();
  expect(result.current).toMatchObject({ loading: true, failed: false });
  await act(async () => { await jest.advanceTimersByTimeAsync(3_000); });
  expect(result.current).toMatchObject({ items: ['1'], loading: false, failed: false });
  jest.useRealTimers();
});

it('key 가 바뀌면 처음부터 읽고, 늦게 온 앞의 답은 버린다', async () => {
  let late = (_: unknown) => {};
  read.mockReturnValueOnce(new Promise(resolve => { late = resolve; })).mockResolvedValueOnce({ items: ['새것'], next: null });
  const { result, rerender } = await show();
  expect(result.current.loading).toBe(true);
  await rerender({ key: 'b' });
  await act(async () => late({ items: ['옛것'], next: 9 }));
  expect(result.current).toMatchObject({ items: ['새것'], more: false, loading: false });
});

it('key 가 null 이면 읽지 않는다', async () => {
  const { result } = await show(null);
  expect(read).not.toHaveBeenCalled();
  expect(result.current).toMatchObject({ items: [], loading: false });
});
