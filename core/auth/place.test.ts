import { act, renderHook } from '@testing-library/react-native';

import { useAuthStore } from '../stores/auth.store';
import { Place, useOpening } from './place';

const open = (place: Place | null) => renderHook((now: Place | null) => useOpening(now), { initialProps: place });

describe('useOpening (BR-TB3)', () => {
  beforeEach(() => { jest.useFakeTimers(); useAuthStore.setState({ waitingForNetwork: false }); });
  afterEach(() => jest.useRealTimers());

  it('갈 곳을 알 때까지 시작 그림을 두고, 처음 열리는 화면은 그 자리에 나타난다', async () => {
    const { result, rerender } = await open(null);
    expect(result.current.held).toBe(true);
    await rerender('app');
    expect(result.current).toEqual({ held: false, arriving: true });
  });

  it('쓰는 동안 바뀌는 화면은 밀려 들어온다', async () => {
    const { result, rerender } = await open(null);
    await rerender('app');
    await rerender('welcome');
    expect(result.current.arriving).toBe(false);
    await rerender('app');
    expect(result.current.arriving).toBe(false);
  });

  it('2초가 넘거나 인터넷을 기다리면 기다리는 화면을 보인다', async () => {
    const slow = await open(null);
    await act(async () => { jest.advanceTimersByTime(1999); });
    expect(slow.result.current.held).toBe(true);
    await act(async () => { jest.advanceTimersByTime(1); });
    expect(slow.result.current.held).toBe(false);

    const offline = await open(null);
    expect(offline.result.current.held).toBe(true);
    await act(async () => { useAuthStore.setState({ waitingForNetwork: true }); });
    expect(offline.result.current.held).toBe(false);
  });
});
