import { act, renderHook } from '@testing-library/react-native';

import { useGrowing } from '../useGrowing';

const ALL = ['가', '나', '다', '라', '마'];
let tell: ((items: string[]) => void)[];
const subscribe = jest.fn((count: number, next: (items: string[]) => void) => { tell.push(next); if (count > 0) next(ALL.slice(0, count)); return () => {}; });
const countAll = jest.fn(async () => ALL.length);
const show = (step: number) => renderHook(({ key }: { key: string | null }) => useGrowing(key, step, subscribe, countAll), { initialProps: { key: 'a' as string | null } });

beforeEach(() => { tell = []; jest.clearAllMocks(); });

it('더 있으면 전체 개수를 서버에 묻고, 끝까지 늘려 간다', async () => {
  const { result } = await show(2);
  expect(result.current).toMatchObject({ data: ['가', '나'], more: true, total: 5 });
  await act(async () => result.current.loadMore());
  await act(async () => result.current.loadMore());
  expect(result.current).toMatchObject({ data: ALL, more: false, total: 5 });
  await act(async () => result.current.loadMore());
  expect(subscribe.mock.calls.map(([count]) => count)).toEqual([2, 4, 6]);
});

it('다 읽었으면 개수를 묻지 않는다', async () => {
  const { result } = await show(10);
  expect(result.current).toMatchObject({ more: false, total: 5 });
  expect(countAll).not.toHaveBeenCalled();
});

it('늘리는 동안 보던 것을 그대로 두고, 그 사이 또 늘리지 않는다', async () => {
  const { result } = await show(2);
  subscribe.mockImplementationOnce((_count, next) => { tell.push(next); return () => {}; });
  await act(async () => { result.current.loadMore(); });
  await act(async () => { result.current.loadMore(); });
  expect(result.current.data).toEqual(['가', '나']);
  expect(subscribe).toHaveBeenCalledTimes(2);
  await act(async () => tell.at(-1)!(ALL.slice(0, 4)));
  expect(result.current.data).toEqual(ALL.slice(0, 4));
});

it('[regression] 늘리는 동안에도 전체 개수가 줄어 보이지 않는다', async () => {
  const { result } = await show(2);
  subscribe.mockImplementationOnce((_count, next) => { tell.push(next); return () => {}; });
  await act(async () => { result.current.loadMore(); });
  expect(result.current).toMatchObject({ data: ['가', '나'], more: true, total: 5 });
  await act(async () => tell.at(-1)!(ALL.slice(0, 4)));
  expect(result.current).toMatchObject({ more: true, total: 5 });
});

it('key 가 바뀌면 앞 목록을 버리고 처음 크기부터 읽는다', async () => {
  const { result, rerender } = await show(2);
  await act(async () => result.current.loadMore());
  await rerender({ key: null });
  expect(result.current.data).toBeUndefined();
  await rerender({ key: 'b' });
  expect(subscribe).toHaveBeenLastCalledWith(2, expect.anything(), expect.anything());
});
