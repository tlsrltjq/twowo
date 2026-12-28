import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { useHourKST, useTodayKST } from './useToday';

describe('useTodayKST', () => {
  let listeners: ((s: string) => void)[] = [];

  beforeEach(() => {
    listeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_e: string, l: (s: string) => void) => {
      listeners.push(l);
      return { remove: () => { listeners = listeners.filter(x => x !== l); } };
    }) as never);
    jest.useFakeTimers({ now: new Date('2026-12-31T14:59:30Z'), doNotFake: ['setImmediate', 'queueMicrotask', 'nextTick'] });
  });
  afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

  it('[BR-9] 켜 둔 채 자정이 지나면 새 날짜로 바뀐다', async () => {
    const { result } = await renderHook(() => useTodayKST());
    expect(result.current).toBe('2026-12-31');
    await act(async () => { jest.advanceTimersByTime(32_000); });
    expect(result.current).toBe('2027-01-01');
  });

  it('[BR-9] 앱이 다시 앞으로 올 때 새로 계산한다', async () => {
    const { result } = await renderHook(() => useTodayKST());
    jest.setSystemTime(new Date('2027-01-02T01:00:00Z'));
    expect(result.current).toBe('2026-12-31');
    await act(async () => { listeners.forEach(l => l('background')); });
    expect(result.current).toBe('2026-12-31');
    await act(async () => { listeners.forEach(l => l('active')); });
    expect(result.current).toBe('2027-01-02');
  });

  it('화면이 사라지면 구독과 타이머를 정리한다', async () => {
    const { unmount } = await renderHook(() => useTodayKST());
    expect(listeners).toHaveLength(1);
    await unmount();
    expect(listeners).toHaveLength(0);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('[BR-TD8] 켜 둔 채 정각을 넘기면 시가 바뀐다', async () => {
    jest.setSystemTime(new Date('2026-12-31T01:59:30Z'));
    const { result } = await renderHook(() => useHourKST());
    expect(result.current).toBe(10);
    await act(async () => { jest.advanceTimersByTime(32_000); });
    expect(result.current).toBe(11);
    await act(async () => { jest.advanceTimersByTime(3_600_000); });
    expect(result.current).toBe(12);
  });
});
