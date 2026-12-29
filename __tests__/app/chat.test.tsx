import '../../test-utils/mocks';

import { act, fireEvent, screen, within } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { getCountFromServer, getDocsFromServer, onSnapshot, runTransaction } from 'firebase/firestore';
import { FlatList, StyleSheet } from 'react-native';

import ChatTab from '../../app/(tabs)/chat';
import { choosePhotos } from '../../core/photos/pick';
import { useAuthStore } from '../../core/stores/auth.store';
import { answerWrites, erase, failNextWrite, failPages, failReads, holdWrites, pass, renderApp, resetApp, restoreApp, seed, setClock, setOnline, settle, startOffline, stored, storedUnder, tap } from '../../test-utils/app';

jest.mock('../../core/photos/pick', () => ({ ...jest.requireActual('../../core/photos/pick'), choosePhotos: jest.fn() }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

const PHOTO = 'data:image/jpeg;base64,T1JJRw==';
const THUMB = 'data:image/jpeg;base64,VEg=';
const MESSAGES = 'couples/c1/messages/';
/** 민서(u1, 나)와 지우(u2)가 한국 시각으로 한 말 */
const say = (id: string, senderId: 'u1' | 'u2', kst: string, extra: Record<string, unknown> = {}) =>
  seed(`${MESSAGES}${id}`, { senderId, text: `말 ${id}`, createdAt: new Date(`2026-12-${kst.replace(' ', 'T')}:00+09:00`), ...extra });
const later = (work: () => void) => act(async () => { work(); });
const show = async () => { await renderApp(<ChatTab />); await settle(); };
/** 화면에 보이는 말의 순서(오래된 것부터) */
const order = () => screen.getAllByTestId(/^message-/).map(row => row.props.testID.slice(8)).reverse();
const write = async (text: string, times = 1) => { await fireEvent.changeText(screen.getByTestId('chat-input'), text); await tap('chat-send', times); };
const typed = () => screen.getByTestId('chat-input').props.value;
const sent = () => storedUnder(MESSAGES).map(([, m]) => m);
const openMenu = (id: string) => fireEvent(screen.getByTestId(`message-${id}`), 'longPress');
const pickPhotos = async (...names: string[]) => {
  (choosePhotos as jest.Mock).mockResolvedValueOnce(names.map(name => ({ uri: `file:///${name}.jpg`, width: 40, height: 30 })));
  await tap('btn-chat-photo');
  await settle();
};
/** 목록이 이 자리들을 차례로 지나간다 */
const slide = async (...places: number[]) => {
  for (const y of places) await fireEvent.scroll(screen.getByTestId('chat-list'), { nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 390, height: 4000 }, layoutMeasurement: { width: 390, height: 600 } } });
};
/** 손으로 잡아 옮긴다 */
const scrollTo = async (y: number) => { await fireEvent(screen.getByTestId('chat-list'), 'scrollBeginDrag'); await slide(y / 2, y); };
/** 새 줄이 오면 목록이 스스로 맨 아래로 내려가는, 가장 많이 올라간 자리 */
const followsFrom = () => screen.getByTestId('chat-list').props.maintainVisibleContentPosition.autoscrollToTopThreshold;

let toIndex: jest.SpyInstance;
let toOffset: jest.SpyInstance;
beforeEach(() => {
  resetApp();
  setClock('2026-12-28 14:00');
  toIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
  toOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
});
afterEach(restoreApp);

describe('[BR-10] 읽는 중·빈 대화·오프라인·오류를 나눠 보여 준다', () => {
  /** 대화 구독만 붙들어 두고, 돌려받은 함수로 결과를 준다 */
  const holdMessages = () => {
    const normal = (onSnapshot as jest.Mock).getMockImplementation()!;
    let tell: (snap: unknown) => void = () => {};
    (onSnapshot as jest.Mock).mockImplementation((ref: { __collection?: string }, ...args: unknown[]) => {
      if (ref.__collection !== 'couples/c1/messages') return normal(ref, ...args);
      tell = args.find(a => typeof a === 'function') as typeof tell;
      return () => {};
    });
    return (fromCache: boolean) => act(async () => { tell({ docs: [], docChanges: () => [], metadata: { fromCache } }); });
  };

  it('첫 결과가 오기 전에는 빈 대화 문구를 보이지 않는다', async () => {
    const answer = holdMessages();
    await show();
    expect(screen.getByTestId('chat-loading')).toBeTruthy();
    expect(screen.queryByTestId('chat-empty')).toBeNull();
    await answer(false);
    expect(screen.queryByTestId('chat-loading')).toBeNull();
    expect(screen.getByTestId('chat-empty')).toHaveTextContent('지우에게 첫 마디를 건네 볼까요');
  });

  it('오프라인이라 서버와 맞춰 보지 못했으면 빈 대화라고 하지 않는다', async () => {
    const answer = holdMessages();
    await show();
    await answer(true);
    expect(screen.queryByTestId('chat-empty')).toBeNull();
    expect(screen.getByTestId('chat-offline')).toHaveTextContent('인터넷에 연결되면 대화를 불러올게요');
  });

  it('[regression] 이 기기에 일부만 남아 있으면 그것이 전부인 것처럼 보이지 않고, 이어지면 나머지가 온다', async () => {
    for (let i = 1; i <= 5; i++) say(String(i), 'u2', `28 13:0${i}`);
    startOffline(`${MESSAGES}4`, `${MESSAGES}5`); // 안 읽은 수를 세느라 새 말만 먼저 와 있을 때가 있다
    await show();
    expect(order()).toEqual(['4', '5']);
    expect(screen.queryByText(/대화를 시작했어요/)).toBeNull();
    expect(screen.getByTestId('chat-partial')).toHaveTextContent('인터넷에 연결되면 이전 대화를 불러올게요');
    await fireEvent(screen.getByTestId('chat-list'), 'endReached'); await settle();
    expect(screen.queryByTestId('older-failed')).toBeNull();
    await setOnline(true); await settle();
    expect(order()).toEqual(['1', '2', '3', '4', '5']);
    expect(screen.getByTestId('day-1')).toHaveTextContent('오늘 대화를 시작했어요');
    expect(screen.queryByTestId('chat-partial')).toBeNull();
  });

  it('[regression] 아직 대화가 없는 두 사람이 인터넷 없이 켰다가 이어지면 첫 마디를 권한다', async () => {
    startOffline();
    await show();
    expect(screen.getByTestId('chat-offline')).toBeTruthy();
    await setOnline(true); await settle();
    expect(screen.queryByTestId('chat-offline')).toBeNull();
    expect(screen.getByTestId('chat-empty')).toBeTruthy();
  });

  it('읽지 못하면 다시 시도를 보여 주고, 누르면 다시 읽는다', async () => {
    say('1', 'u2', '28 13:00');
    const restore = failReads('/messages');
    await show();
    expect(screen.queryByTestId('chat-empty')).toBeNull();
    expect(screen.getByText('대화를 불러오지 못했어요')).toBeTruthy();
    restore();
    await fireEvent.press(screen.getByText('다시 시도'));
    expect(screen.getByText('말 1')).toBeTruthy();
  });
});

describe('대화의 모양', () => {
  it('[BR-8] [BR-15] 날짜는 바뀌는 자리에, 시각은 묶음 끝에 한 번만 두고 이름은 넣지 않는다', async () => {
    say('1', 'u2', '27 21:00'); say('2', 'u2', '27 21:02'); say('3', 'u1', '28 13:00');
    await show();
    expect(order()).toEqual(['1', '2', '3']);
    expect(screen.getByTestId('day-1')).toHaveTextContent('어제 대화를 시작했어요');
    expect(screen.getByTestId('day-3')).toHaveTextContent('오늘');
    expect(screen.queryByTestId('foot-1')).toBeNull();
    expect(screen.getByTestId('foot-2')).toHaveTextContent('저녁 9:02');
    expect(screen.getAllByText('지우')).toHaveLength(1); // 머리말에만
    expect(screen.getByTestId('message-2').props.accessibilityLabel).toBe('지우, 말 2, 저녁 9:02');
  });

  it('[BR-11] 상대가 읽은 내 마지막 말에만 "읽음"이 붙는다', async () => {
    say('1', 'u1', '28 13:00'); say('2', 'u1', '28 13:20');
    await show();
    expect(screen.getByTestId('foot-2')).toHaveTextContent('오후 1:20');
    await later(() => seed('couples/c1/readStates/u2', { chatReadAt: new Date('2026-12-28T04:20:00Z') }));
    expect(screen.getByTestId('foot-2')).toHaveTextContent('읽음 · 오후 1:20');
    expect(screen.getByTestId('foot-1')).toHaveTextContent('오후 1:00');
    await later(() => say('3', 'u1', '28 13:40'));
    expect(screen.queryByText(/읽음/)).toBeNull();
  });

  it('[BR-17] 머리말에 상대가 오늘 남긴 한 줄을 두고, 그 기능을 끄면 뺀다', async () => {
    const mood = (more: object) => seed('moodChecks/c1_u2_2026-12-28', { coupleId: 'c1', userId: 'u2', date: '2026-12-28', mood: 'good', canMeet: false, memo: null, updatedAt: new Date(), ...more });
    await show();
    expect(screen.queryByTestId('chat-status')).toBeNull();
    await later(() => mood({}));
    expect(screen.getByTestId('chat-status')).toHaveTextContent('기분 좋음');
    await later(() => mood({ canMeet: true, memo: '저녁에 볼까' }));
    expect(screen.getByTestId('chat-status')).toHaveTextContent('저녁에 볼까 · 오늘 만날 수 있음');
    await later(() => seed('featureSettings/c1_mood-share', { coupleId: 'c1', featureId: 'mood-share', enabled: false }));
    expect(screen.queryByTestId('chat-status')).toBeNull();
  });

  it('[regression] 사진은 말풍선 여백 없이 보이고, 누르면 그 사진부터 크게 본다', async () => {
    say('1', 'u2', '28 13:00', { text: '', imageUrl: PHOTO, thumb: THUMB }); say('2', 'u1', '28 13:30', { text: '', imageUrl: PHOTO, thumb: THUMB });
    await show();
    const { padding, paddingHorizontal, paddingVertical } = StyleSheet.flatten(screen.getByTestId('message-1').props.style);
    expect([padding, paddingHorizontal, paddingVertical]).toEqual([undefined, undefined, undefined]);
    expect(screen.getByTestId('photo-1').props.source).toEqual({ uri: THUMB });
    await tap('message-2');
    expect(screen.getByTestId('viewer-count')).toHaveTextContent('2 / 2');
    expect(screen.queryByTestId('btn-viewer-delete')).toBeNull();
  });
});

describe('[regression] [BR-5] 이전 대화 이어 보기', () => {
  const many = (count: number) => { for (let i = 1; i <= count; i++) say(String(i), i % 2 ? 'u1' : 'u2', `28 ${String(Math.floor(i / 60) + 8).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`); };
  const top = () => fireEvent(screen.getByTestId('chat-list'), 'endReached');
  const loaded = () => (screen.getByTestId('chat-list').props.data as unknown[]).length;

  it('위로 올리면 50개씩 이어 붙이고, 더 없으면 묻지 않는다', async () => {
    many(52);
    await show();
    expect(loaded()).toBe(50);
    await top(); await settle();
    expect(loaded()).toBe(52);
    (getDocsFromServer as jest.Mock).mockClear();
    await top(); await settle();
    expect(getDocsFromServer).not.toHaveBeenCalled();
  });

  it('읽지 못하면 다시 시도할 수 있고, 연결이 돌아오면 스스로 다시 읽는다', async () => {
    many(52);
    await show();
    const restore = failPages();
    await top(); await settle();
    expect(screen.getByText('이전 대화를 불러오지 못했어요')).toBeTruthy();
    await fireEvent.press(screen.getByText('다시 시도')); await settle();
    expect(loaded()).toBe(50);
    await setOnline(false); restore(); await setOnline(true); await settle();
    expect(loaded()).toBe(52);
  });

  it('[regression] 읽지 못한 뒤에는 스스로 되풀이해 읽지 않는다. 실패한 줄이 나오면 목록의 길이가 바뀌어 다시 불리기 때문이다', async () => {
    many(52);
    await show();
    const restore = failPages();
    await top(); await settle();
    restore();
    (getDocsFromServer as jest.Mock).mockClear();
    await top(); await settle();
    expect(getDocsFromServer).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('다시 시도')); await settle();
    expect(loaded()).toBe(52);
  });

  it('[BR-16] 올려 보는 중에 상대의 말이 오면 "새 메시지"가 뜨고, 누르면 맨 아래로 간다', async () => {
    many(20);
    await show();
    expect(screen.queryByTestId('btn-latest')).toBeNull();
    await later(() => say('a', 'u2', '28 12:00'));
    expect(screen.queryByTestId('btn-latest')).toBeNull(); // 맨 아래에 있었다
    await scrollTo(400);
    expect(screen.getByTestId('btn-latest').props.accessibilityLabel).toBe('맨 아래로');
    await later(() => say('b', 'u2', '28 12:01'));
    expect(screen.getByText('새 메시지')).toBeTruthy();
    await tap('btn-latest');
    expect(toOffset).toHaveBeenLastCalledWith({ offset: 0, animated: true });
    await scrollTo(0);
    expect(screen.queryByTestId('btn-latest')).toBeNull();
  });

  it('[regression] [BR-16] 맨 아래에 있으면 사진이 잇달아 와도 끝까지 내려가고, 그사이 단추가 번쩍이지 않는다', async () => {
    many(20);
    await show();
    const photo = { text: '', imageUrl: PHOTO, thumb: THUMB };
    await later(() => say('a', 'u2', '28 12:00', photo));
    await slide(225, 180); // 사진이 끼어들면 목록이 그 높이만큼 밀렸다가 내려간다
    expect(screen.queryByTestId('btn-latest')).toBeNull();
    expect(followsFrom()).toBeGreaterThan(1000);
    await later(() => say('b', 'u2', '28 12:01', photo)); // 다 내려가기 전에 또 왔다
    await slide(405, 300);
    expect(screen.queryByTestId('btn-latest')).toBeNull();
    expect(followsFrom()).toBeGreaterThan(1000);
    await slide(150, 0);
    await scrollTo(400);
    expect(screen.getByTestId('btn-latest').props.accessibilityLabel).toBe('맨 아래로');
    expect(followsFrom()).toBeLessThan(200); // 올려 보는 중에는 자리를 지킨다
  });

  it('[regression] [BR-16] "새 메시지"를 눌러 내려가는 사이에 또 와도 끝까지 내려간다', async () => {
    many(20);
    await show();
    await scrollTo(900);
    await later(() => say('a', 'u2', '28 12:00'));
    await tap('btn-latest');
    await slide(700, 500);
    await later(() => say('b', 'u2', '28 12:01'));
    expect(followsFrom()).toBeGreaterThan(1000);
    await slide(560, 300);
    expect(screen.queryByTestId('btn-latest')).toBeNull();
  });

  it('[BR-16] 내려가는 중에 손으로 잡아 올리거나, 손을 대지 않고 올려도(화면 읽기) 올려 보는 것으로 친다', async () => {
    many(20);
    await show();
    await later(() => say('a', 'u2', '28 12:00'));
    await scrollTo(400);
    expect(screen.getByTestId('btn-latest')).toBeTruthy();
    await tap('btn-latest');
    await slide(0);
    setClock('2026-12-28 14:01');
    await slide(400);
    expect(screen.getByTestId('btn-latest')).toBeTruthy();
  });
});

describe('[regression] [BR-9] 말 보내기', () => {
  it('서버가 답하지 않아도(오프라인) 이어서 보낼 수 있고, 그동안 흐리게 둔다', async () => {
    await show();
    await setOnline(false);
    holdWrites();
    await write('첫 번째');
    expect(typed()).toBe('');
    setClock('2026-12-28 14:01');
    await write('  두 번째  ');
    expect(sent().map(m => m.text)).toEqual(['첫 번째', '두 번째']);
    expect(screen.getAllByText('연결되면 보낼게요')).toHaveLength(1); // 묶음 끝에 한 번
    const [last] = screen.getAllByTestId(/^message-/);
    expect(StyleSheet.flatten(last!.props.style).opacity).toBe(0.5);
    await setOnline(true); await answerWrites(true);
    expect(screen.queryByText('연결되면 보낼게요')).toBeNull();
    expect(StyleSheet.flatten(screen.getAllByTestId(/^message-/)[0]!.props.style).opacity).toBeUndefined();
  });

  it('다시 그려지기 전에 두 번 눌러도 한 번만 보내고, 빈 말은 보내지 않는다', async () => {
    say('1', 'u2', '28 13:00');
    await show();
    await write('한 번만', 2);
    await write('   ');
    expect(sent()).toHaveLength(2);
  });

  it('[regression] [BR-16] 올려 보다가 보내면 그 말이 목록에 오른 뒤에 맨 아래로 간다', async () => {
    say('1', 'u2', '28 13:00');
    await show();
    const rows: number[] = [];
    toOffset.mockImplementation(function (this: FlatList) { rows.push((this.props.data as unknown[]).length); });
    await scrollTo(400);
    await write('위에서 보낸 말'); await settle();
    expect(rows).toEqual([2]); // 먼저 옮기면 새 줄이 끼어들면서 그만큼 밀려 반쯤 가려진다
    expect(toOffset).toHaveBeenLastCalledWith({ offset: 0, animated: false });
    await scrollTo(0);
    await scrollTo(400);
    await pickPhotos('a', 'b');
    expect(rows).toEqual([2, 4]);
  });

  it('서버가 거절한 말은 그 자리에 남고, 새로 쓰던 글을 덮지 않는다', async () => {
    await show();
    holdWrites();
    await write('거절될 말');
    await fireEvent.changeText(screen.getByTestId('chat-input'), '쓰던 글');
    await answerWrites(false);
    expect(screen.getByText('거절될 말')).toBeTruthy();
    expect(screen.getByText('보내지 못했어요')).toBeTruthy();
    expect(typed()).toBe('쓰던 글');
    expect(Haptics.notificationAsync).toHaveBeenLastCalledWith('warning');
  });

  it('다시 보내면 같은 자리에서 한 번만 가고, 또 거절되면 다시 남는다', async () => {
    await show();
    failNextWrite();
    await write('다시 갈 말'); await settle();
    const key = screen.getByTestId(/^outgoing-/).props.testID.slice(9);
    holdWrites();
    await tap('btn-resend', 2);
    expect(sent()).toHaveLength(1);
    expect(screen.queryByText('보내지 못했어요')).toBeNull();
    await answerWrites(false);
    expect(screen.getByText('보내지 못했어요')).toBeTruthy();
    await tap('btn-resend');
    await answerWrites(true);
    expect(screen.queryByText('보내지 못했어요')).toBeNull();
    expect(order()).toEqual([key]);
  });

  it('보내지 못한 말을 지울 수 있고, 커플이 바뀌면 보이지 않는다', async () => {
    await show();
    failNextWrite();
    await write('지울 말'); await settle();
    await tap('btn-drop');
    expect(screen.queryByText('지울 말')).toBeNull();
    failNextWrite();
    await write('예전 커플에게'); await settle();
    seed('couples/c2', { memberIds: ['u1', 'u3'], status: 'active', createdAt: new Date() });
    await act(async () => { useAuthStore.setState({ coupleId: 'c2' }); });
    expect(screen.queryByText('예전 커플에게')).toBeNull();
  });
});

describe('[BR-6] 사진 보내기', () => {
  const texts = (text: string) => screen.queryAllByText(text).length;

  it('고른 순서대로 한 장씩 올리고, 끝나면 대화에 한 번만 남는다', async () => {
    await show();
    await pickPhotos('a', 'b');
    expect(choosePhotos).toHaveBeenCalledWith(10);
    expect(sent()).toHaveLength(2);
    expect(sent()[0]).toMatchObject({ senderId: 'u1', text: '', thumb: 'data:image/jpeg;base64,QUJD' });
    expect(screen.queryAllByTestId(/^outgoing-/)).toHaveLength(0);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1); // 여러 장이어도 끝에 한 번
  });

  it('끊겨 있으면 기다렸다가 연결되면 고른 순서대로 보낸다', async () => {
    await show();
    await setOnline(false);
    await pickPhotos('a', 'b');
    const [second, first] = screen.getAllByTestId(/^outgoing-/).map(row => row.props.testID.slice(9)) as [string, string];
    expect(sent()).toHaveLength(0);
    expect(texts('연결되면 보낼게요')).toBe(1); // 이어진 사진에는 한 번만
    await setOnline(true); await settle();
    expect(storedUnder(MESSAGES).map(([path]) => path.slice(MESSAGES.length))).toEqual([first, second]);
  });

  const names = () => storedUnder(MESSAGES).map(([path]) => path.slice(MESSAGES.length));
  /** 화면에 있는 보내지 않은 사진. 고른 순서 */
  const unsent = () => screen.getAllByTestId(/^outgoing-/).map(row => row.props.testID.slice(9)).reverse();
  /** 다음 사진 하나를 올리다가 붙들려 있게 한다. 부르면 연결이 없어 실패한다. */
  const holdPhoto = () => {
    let fail = (_: Error) => {};
    (runTransaction as jest.Mock).mockImplementationOnce(() => new Promise((_, no) => { fail = no; }));
    return () => act(async () => { fail(Object.assign(new Error('offline'), { code: 'unavailable' })); });
  };

  it('[regression] 사진을 고르는 사이에 연결이 돌아오면 바로 보낸다', async () => {
    let choose = (_: unknown) => {};
    (choosePhotos as jest.Mock).mockImplementationOnce(() => new Promise(done => { choose = done; }));
    await show();
    await setOnline(false);
    await tap('btn-chat-photo');
    await setOnline(true);
    await act(async () => { choose([{ uri: 'file:///a.jpg', width: 40, height: 30 }]); }); await settle();
    expect(sent()).toHaveLength(1);
    expect(texts('연결되면 보낼게요')).toBe(0);
  });

  it('[regression] [BR-9] 여러 장을 보내다 끊기면 거기서 기다렸다가, 이어지면 고른 순서대로 마저 보낸다', async () => {
    await show();
    const giveUp = holdPhoto();
    await pickPhotos('a', 'b', 'c');
    const picked = unsent();
    await setOnline(false);
    await giveUp(); await settle();
    expect(sent()).toHaveLength(0);
    expect(unsent()).toEqual(picked);
    expect(texts('연결되면 보낼게요')).toBe(1);
    expect(texts('보내지 못했어요')).toBe(0);
    await setOnline(true); await settle();
    expect(names()).toEqual(picked);
  });

  it('[regression] [BR-9] 끊겼다가 이미 이어졌으면 실패한 그 사진부터 다시 보낸다', async () => {
    await show();
    const giveUp = holdPhoto();
    await pickPhotos('a', 'b');
    const picked = unsent();
    await setOnline(false); await setOnline(true);
    await giveUp(); await settle();
    expect(names()).toEqual(picked);
  });

  it('올리지 못한 사진만 남아 다시 보낼 수 있고, 둘이 되지 않는다', async () => {
    await show();
    (runTransaction as jest.Mock).mockImplementationOnce(async () => { throw new Error('unavailable'); });
    await pickPhotos('a', 'b');
    expect(sent()).toHaveLength(1);
    expect(texts('보내지 못했어요')).toBe(1);
    await tap('btn-resend', 2); await settle();
    expect(sent()).toHaveLength(2);
    expect(texts('보내지 못했어요')).toBe(0);
  });
});

describe('말풍선 메뉴', () => {
  const heart = async (id: string) => { await openMenu(id); await tap('btn-heart'); await settle(); };

  it('[BR-12] 하트를 남기고 거둔다. 상대의 하트는 그대로다', async () => {
    say('1', 'u2', '28 13:00', { reactions: { u2: '❤️' } });
    await show();
    expect(screen.getByTestId('hearts-1')).toHaveTextContent('❤️');
    await openMenu('1');
    expect(screen.getByText('하트 남기기')).toBeTruthy();
    await tap('btn-heart'); await settle();
    expect(stored(`${MESSAGES}1`)!.reactions).toEqual({ u1: '❤️', u2: '❤️' });
    expect(screen.getByTestId('hearts-1')).toHaveTextContent('❤️❤️');
    await openMenu('1');
    expect(screen.getByText('하트 거두기')).toBeTruthy();
    await tap('btn-heart'); await settle();
    expect(stored(`${MESSAGES}1`)!.reactions).toEqual({ u2: '❤️' });
  });

  it('[BR-12] 저장하지 못하면 되돌리고 알린다', async () => {
    say('1', 'u2', '28 13:00');
    await show();
    failNextWrite('update');
    await heart('1');
    expect(screen.queryByTestId('hearts-1')).toBeNull();
    expect(screen.getByTestId('chat-note')).toHaveTextContent('하트를 저장하지 못했어요');
  });

  it('[BR-12] 아직 서버에 없는 말에는 하트와 고정을 붙이지 않는다', async () => {
    await show();
    holdWrites();
    await write('가는 중');
    await openMenu(order()[0]!);
    expect(screen.getByTestId('btn-heart').props.accessibilityState?.disabled).toBe(true);
    expect(screen.getByTestId('btn-pin').props.accessibilityState?.disabled).toBe(true);
  });

  it('[BR-14] 글을 복사하고, 사진에는 복사가 없다', async () => {
    say('1', 'u2', '28 13:00', { text: '망원역 2번 출구' }); say('2', 'u2', '28 13:30', { text: '', imageUrl: PHOTO, thumb: THUMB });
    await show();
    await openMenu('1');
    await tap('btn-copy'); await settle();
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('망원역 2번 출구');
    expect(screen.getByTestId('chat-note')).toHaveTextContent('복사했어요');
    await openMenu('2');
    expect(screen.queryByTestId('btn-copy')).toBeNull();
  });
});

describe('[BR-13] 고정', () => {
  const pinned = () => screen.queryByTestId('pinned');

  it('하나만 고정하고, 다시 눌러 푼다. 상대가 바꾸면 따라 바뀐다', async () => {
    say('1', 'u2', '28 13:00'); say('2', 'u1', '28 13:30');
    await show();
    expect(pinned()).toBeNull();
    await openMenu('1'); await tap('btn-pin'); await settle();
    expect(pinned()).toHaveTextContent('말 1');
    await later(() => seed('couples/c1', { ...stored('couples/c1'), pinnedMessageId: '2' }));
    expect(pinned()).toHaveTextContent('말 2');
    await fireEvent(pinned()!, 'longPress');
    expect(screen.getByText('고정 풀기')).toBeTruthy();
    await tap('btn-pin'); await settle();
    expect(stored('couples/c1')!.pinnedMessageId).toBeNull();
    expect(pinned()).toBeNull();
  });

  it('고정한 말이 지워졌으면 줄을 두지 않는다', async () => {
    say('1', 'u2', '28 13:00');
    resetPin('1');
    await show();
    expect(pinned()).toBeTruthy();
    await erase(`${MESSAGES}1`);
    expect(pinned()).toBeNull();
  });

  const resetPin = (id: string) => seed('couples/c1', { ...stored('couples/c1'), pinnedMessageId: id });
  /** 1번이 가장 오래된 말 */
  const long = () => { for (let i = 1; i <= 60; i++) say(String(i), 'u2', `28 ${String(Math.floor(i / 60) + 8).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`); };

  it('누르면 그 말로 간다. 아직 읽지 않은 앞쪽이면 거기까지 이어 읽는다', async () => {
    long(); resetPin('3');
    await show();
    await tap('pinned'); await settle();
    expect(toIndex).toHaveBeenLastCalledWith({ index: 57, viewPosition: 0.5, animated: true });
    await later(() => resetPin('58'));
    await tap('pinned'); await settle();
    expect(toIndex).toHaveBeenLastCalledWith({ index: 2, viewPosition: 0.5, animated: true });
    expect(StyleSheet.flatten(screen.getByTestId('message-58').props.style).outlineWidth).toBe(2); // 어느 말인지 잠깐 두른다
  });

  it('너무 멀면 그 말만 펼쳐 보여 준다', async () => {
    long(); seed(`${MESSAGES}3`, { ...stored(`${MESSAGES}3`), text: '토요일 두 시 정문' }); resetPin('3');
    (getCountFromServer as jest.Mock).mockResolvedValueOnce({ data: () => ({ count: 501 }) });
    await show();
    await tap('pinned'); await settle();
    expect(toIndex).not.toHaveBeenCalled();
    expect(within(screen.getByTestId('message-sheet')).getByTestId('message-sheet-text')).toHaveTextContent('토요일 두 시 정문');
  });

  it('[regression] 이전 대화를 읽는 중에 눌러도 끝난 뒤에 그 말로 간다', async () => {
    long(); resetPin('3');
    await show();
    const read = (getDocsFromServer as jest.Mock).getMockImplementation()!;
    let answer = () => {};
    (getDocsFromServer as jest.Mock).mockImplementationOnce(async (q: unknown) => { await new Promise<void>(done => { answer = done; }); return read(q); });
    await fireEvent(screen.getByTestId('chat-list'), 'endReached');
    await tap('pinned'); await settle();
    expect(screen.queryByTestId('message-sheet-text')).toBeNull();
    await act(async () => { answer(); }); await settle();
    expect(toIndex).toHaveBeenLastCalledWith({ index: 57, viewPosition: 0.5, animated: true });
  });

  it('끊겨서 거기까지 읽지 못하면 알린다', async () => {
    long(); resetPin('3');
    await show();
    await setOnline(false);
    await tap('pinned'); await pass(2000);
    expect(screen.getByTestId('chat-note')).toHaveTextContent('그 말까지 불러오지 못했어요');
  });
});
