import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { useUnreadChat } from '../useUnreadChat';

let mockEmit: (u: { count: number; latest: unknown }) => void = () => {};
const mockMark = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../index', () => ({
  subscribeUnread: (_c: string, _u: string, cb: typeof mockEmit) => { mockEmit = cb; return () => {}; },
  markChatRead: (...a: unknown[]) => mockMark(...a),
}));

let listeners: ((s: string) => void)[] = [];
const appState = (s: string) => act(async () => { listeners.forEach(l => l(s)); });
const LATEST = { at: '마지막 메시지 시각' };
const emit = (count: number) => act(async () => { mockEmit({ count, latest: count ? LATEST : null }); });

beforeEach(() => {
  mockMark.mockClear();
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_e: string, l: (s: string) => void) => {
    listeners.push(l);
    return { remove: () => {} };
  }) as never);
});
afterEach(() => jest.restoreAllMocks());

describe('[regression] [BR-11] 안 읽은 수와 읽음 표시', () => {
  it('다른 탭에 있으면 세기만 하고 읽음으로 남기지 않는다', async () => {
    const { result } = await renderHook(() => useUnreadChat('c1', 'u1', false));
    await emit(3);
    expect(result.current).toBe(3);
    expect(mockMark).not.toHaveBeenCalled();
  });

  it('채팅을 열면 읽음으로 남기고 배지를 지운다', async () => {
    const { result, rerender } = await renderHook(({ viewing }: { viewing: boolean }) => useUnreadChat('c1', 'u1', viewing), {
      initialProps: { viewing: false },
    });
    await emit(2);
    await rerender({ viewing: true });
    expect(result.current).toBe(0);
    expect(mockMark).toHaveBeenCalledWith('c1', 'u1', LATEST);
  });

  it('채팅을 보는 중에 온 말은 바로 읽음이 된다', async () => {
    await renderHook(() => useUnreadChat('c1', 'u1', true));
    expect(mockMark).not.toHaveBeenCalled();
    await emit(1);
    expect(mockMark).toHaveBeenCalledTimes(1);
  });

  it('채팅을 연 채 앱을 내려 두면 읽음이 아니고, 돌아오면 읽음이 된다', async () => {
    await renderHook(() => useUnreadChat('c1', 'u1', true));
    await appState('background');
    await emit(1);
    expect(mockMark).not.toHaveBeenCalled();
    await appState('active');
    expect(mockMark).toHaveBeenCalledTimes(1);
  });
});
