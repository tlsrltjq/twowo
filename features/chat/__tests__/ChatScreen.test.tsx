import { formatDateLabel } from '../helpers';

// ─── BR-8: formatDateLabel 순수 함수 ──────────────────────────────────────────

describe('[BR-8] formatDateLabel — 날짜 구분선 형식', () => {
  const FIXED_NOW = new Date('2024-06-15T12:00:00');

  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(FIXED_NOW);
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it('오늘 날짜 → "오늘"', () => {
    expect(formatDateLabel(new Date('2024-06-15T08:00:00'))).toBe('오늘');
  });

  it('어제 날짜 → "어제"', () => {
    expect(formatDateLabel(new Date('2024-06-14T23:59:59'))).toBe('어제');
  });

  it('같은 연도 과거 → 연도 없이 월·일 포함', () => {
    const label = formatDateLabel(new Date('2024-03-10T10:00:00'));
    expect(label).toMatch(/3/);
    expect(label).toMatch(/10/);
    expect(label).not.toMatch(/2024/);
  });

  it('다른 연도 → 연도 포함', () => {
    const label = formatDateLabel(new Date('2023-01-05T10:00:00'));
    expect(label).toMatch(/2023/);
  });

  it('null → 빈 문자열', () => {
    expect(formatDateLabel(null)).toBe('');
  });
});

// ─── 화면 상태와 전송 ─────────────────────────────────────────────────────────

import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import ChatScreen from '../ChatScreen';
import type { ChatPage, Message } from '../types';

const mockSendMessage = jest.fn();
const mockFetchOlder  = jest.fn();
let mockPush: (page: ChatPage) => void = () => {};
let mockFail: (error: Error) => void = () => {};
const mockSubscribe = jest.fn();

jest.mock('../index', () => ({
  subscribeMessages: (_: string, cb: (p: ChatPage) => void, onError: (e: Error) => void) => {
    mockSubscribe();
    mockPush = cb;
    mockFail = onError;
    return () => {};
  },
  fetchOlderMessages: (...args: unknown[]) => mockFetchOlder(...args),
  sendMessage:        (...args: unknown[]) => mockSendMessage(...args),
  sendImageMessage:   jest.fn(),
}));

jest.mock('../../../core/photos/PhotoImage', () => ({ PhotoImage: () => null }));

jest.mock('../../../core/stores/auth.store', () => {
  const state = { user: { uid: 'u1', email: 'a@b.com' }, coupleId: 'c1' };
  return { useAuthStore: () => state };
});

jest.mock('../../../core/couple/usePartnerProfile', () => ({
  usePartnerProfile: () => ({ partnerName: '파트너' }),
}));

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync:             jest.fn(),
  MediaTypeOptions:                    { Images: 'Images' },
}));

const T0 = Date.parse('2026-12-28T03:00:00Z');
const msg = (n: number, extra: Partial<Message> = {}): Message =>
  ({ id: `m${n}`, senderId: 'u2', text: `말 ${n}`, createdAt: new Date(T0 + n * 60_000), ...extra });
const page = (messages: Message[], extra: Partial<ChatPage> = {}): ChatPage => ({
  messages,
  cursor: messages.length ? ({ id: messages[messages.length - 1]!.id } as never) : null,
  hasMore: false,
  fromCache: false,
  ...extra,
});
const push = (p: ChatPage) => act(async () => { mockPush(p); });

beforeEach(() => {
  mockSendMessage.mockReset();
  mockFetchOlder.mockReset();
  mockSubscribe.mockClear();
});

describe('[BR-10] 읽는 중·빈 대화·오류를 나눠 보여 준다', () => {
  it('첫 결과가 오기 전에는 빈 대화 문구를 보이지 않는다', async () => {
    const screen = await render(<ChatScreen />);
    expect(screen.getByTestId('chat-loading')).toBeTruthy();
    expect(screen.queryByTestId('chat-empty')).toBeNull();
    await push(page([]));
    expect(screen.getByTestId('chat-empty')).toBeTruthy();
    expect(screen.queryByTestId('chat-loading')).toBeNull();
  });

  it('읽지 못하면 다시 시도를 보여 주고, 누르면 다시 구독한다', async () => {
    const screen = await render(<ChatScreen />);
    await act(async () => { mockFail(new Error('permission-denied')); });
    expect(screen.queryByTestId('chat-empty')).toBeNull();
    await fireEvent.press(screen.getByText('다시 시도'));
    expect(mockSubscribe).toHaveBeenCalledTimes(2);
    await push(page([msg(1)]));
    expect(screen.getByText('말 1')).toBeTruthy();
  });

  it('오프라인이라 서버와 맞춰 보지 못했으면 빈 대화라고 하지 않는다', async () => {
    const screen = await render(<ChatScreen />);
    await push(page([], { fromCache: true }));
    expect(screen.queryByTestId('chat-empty')).toBeNull();
    expect(screen.getByText('인터넷에 연결되면 대화를 불러올게요')).toBeTruthy();
    await push(page([msg(1)]));
    expect(screen.getByText('말 1')).toBeTruthy();
  });
});

describe('[regression] [BR-5] 이전 대화 이어 보기', () => {
  it('위로 올리면 이전 대화를 이어 붙인다', async () => {
    const screen = await render(<ChatScreen />);
    await push(page([msg(3), msg(2)], { hasMore: true }));
    mockFetchOlder.mockResolvedValueOnce(page([msg(1)]));
    await fireEvent(screen.getByTestId('chat-list'), 'endReached');
    expect(mockFetchOlder).toHaveBeenCalledWith('c1', { id: 'm2' });
    expect(await screen.findByText('말 1')).toBeTruthy();
    expect(screen.getByText('말 3')).toBeTruthy();

    await fireEvent(screen.getByTestId('chat-list'), 'endReached');
    expect(mockFetchOlder).toHaveBeenCalledTimes(1); // 더 없으면 묻지 않는다
  });

  it('이전 대화를 읽지 못하면 다시 불러올 수 있다', async () => {
    const screen = await render(<ChatScreen />);
    await push(page([msg(2)], { hasMore: true }));
    mockFetchOlder.mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce(page([msg(1)]));
    await fireEvent(screen.getByTestId('chat-list'), 'endReached');
    await fireEvent.press(await screen.findByText('이전 대화 다시 불러오기'));
    expect(await screen.findByText('말 1')).toBeTruthy();
  });
});

describe('[regression] [BR-9] 텍스트 전송', () => {
  const type = async (screen: Awaited<ReturnType<typeof render>>, text: string) => {
    await fireEvent.changeText(screen.getByTestId('input-chat'), text);
    await fireEvent.press(screen.getByTestId('btn-chat-send'));
  };

  it('서버 응답이 오지 않아도(오프라인) 다음 말을 이어서 보낼 수 있다', async () => {
    mockSendMessage.mockReturnValue(new Promise(() => {}));
    const screen = await render(<ChatScreen />);
    await push(page([]));
    await type(screen, '첫 번째');
    expect(screen.getByTestId('input-chat').props.value).toBe('');
    await type(screen, '두 번째');
    expect(mockSendMessage.mock.calls.map(c => c[2])).toEqual(['첫 번째', '두 번째']);
  });

  it('전송 단추를 연달아 눌러도 한 번만 보낸다', async () => {
    mockSendMessage.mockResolvedValue(undefined);
    const screen = await render(<ChatScreen />);
    await push(page([]));
    await fireEvent.changeText(screen.getByTestId('input-chat'), '한 번만');
    // 다시 그려지기 전에 두 번 눌린 경우
    const { onClick } = screen.getByTestId('btn-chat-send').props;
    const press = { nativeEvent: {}, persist: () => {}, stopPropagation: () => {} };
    await act(async () => { onClick(press); onClick(press); });
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });

  it('실패한 말은 그 자리에 남고, 새로 쓰던 글을 덮지 않는다', async () => {
    let reject: (e: Error) => void = () => {};
    mockSendMessage.mockReturnValueOnce(new Promise((_, r) => { reject = r; }));
    const screen = await render(<ChatScreen />);
    await push(page([]));
    await type(screen, '실패할 말');
    await fireEvent.changeText(screen.getByTestId('input-chat'), '쓰던 글');
    await act(async () => { reject(new Error('permission-denied')); });
    expect(screen.getByText('실패할 말')).toBeTruthy();
    expect(screen.getByTestId('input-chat').props.value).toBe('쓰던 글');
  });

  it('다시 보내기를 누르면 같은 글을 보내고 실패 표시가 사라진다', async () => {
    mockSendMessage.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(undefined);
    const screen = await render(<ChatScreen />);
    await push(page([]));
    await type(screen, '다시 갈 말');
    await fireEvent.press(await screen.findByText('보내지 못했어요 · 다시 보내기'));
    await waitFor(() => expect(mockSendMessage).toHaveBeenCalledTimes(2));
    expect(mockSendMessage.mock.calls[1]![2]).toBe('다시 갈 말');
    expect(screen.queryByText('보내지 못했어요 · 다시 보내기')).toBeNull();
  });
});
