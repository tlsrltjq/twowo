import { act, renderHook } from '@testing-library/react-native';

import { useLive } from '../useLive';

type Tell = { next: (v: string[]) => void; fail: (e: Error) => void };
let open: Record<string, Tell> = {};
let opened: string[] = [];
const subscribe = (key: string) => (next: Tell['next'], fail: Tell['fail']) => {
  opened.push(key); open[key] = { next, fail };
  return () => { delete open[key]; };
};
const show = (first: string | null) => renderHook(({ key }: { key: string | null }) => useLive<string[]>(key, subscribe(key!)), { initialProps: { key: first } });

beforeEach(() => { open = {}; opened = []; jest.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => jest.restoreAllMocks());

it('아직 모름과 비어 있음을 구분한다', async () => {
  const { result } = await show('a');
  expect(result.current).toMatchObject({ data: undefined, failed: false });
  await act(async () => open.a!.next([]));
  expect(result.current).toMatchObject({ data: [], failed: false });
});

it('읽지 못하면 failed, 다시 시도하면 새로 구독한다', async () => {
  const { result } = await show('a');
  await act(async () => open.a!.fail(new Error('권한 없음')));
  expect(result.current.failed).toBe(true);
  await act(async () => result.current.retry());
  expect(opened).toEqual(['a', 'a']);
  expect(result.current.failed).toBe(false);
  await act(async () => open.a!.next(['값']));
  expect(result.current.data).toEqual(['값']);
});

it('보여 주던 값이 있으면 끊겨도 값을 지우지 않는다', async () => {
  const { result } = await show('a');
  await act(async () => open.a!.next(['값']));
  await act(async () => open.a!.fail(new Error('끊김')));
  expect(result.current).toMatchObject({ data: ['값'], failed: false });
});

it('key 가 바뀌면 앞 값을 바로 버리고 갈아탄다. null 이면 구독하지 않는다', async () => {
  const { result, rerender } = await show('a');
  await act(async () => open.a!.next(['어제']));
  await rerender({ key: 'b' });
  expect(result.current.data).toBeUndefined();
  expect(Object.keys(open)).toEqual(['b']);
  await rerender({ key: null });
  expect(open).toEqual({});
  expect(result.current).toMatchObject({ data: undefined, failed: false });
});
