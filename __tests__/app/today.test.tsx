import '../../test-utils/mocks';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { onSnapshot } from 'firebase/firestore';
import { Platform, StyleSheet } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import TodayScreen from '../../app/(tabs)/index';
import { useDeviceStore } from '../../core/stores/device.store';
import { comeBack, cover, failReads, holdReads, renderApp, resetApp, restoreApp, router, seed, setClock, setOnline, setPath, settle, stored, tap } from '../../test-utils/app';

const mockOpen = jest.fn();
jest.mock('../../components/camera/useCamera', () => ({ useCamera: () => ({ open: mockOpen, element: null }) }));
jest.mock('expo-status-bar', () => {
  const [{ createElement }, { View }] = [require('react'), require('react-native')];
  return { StatusBar: ({ style }: { style: string }) => createElement(View, { testID: `clock-${style}` }) };
});

const mood = (uid: string, date: string, more: object = {}) => seed(`moodChecks/c1_${uid}_${date}`, { coupleId: 'c1', userId: uid, date, mood: 'okay', canMeet: true, memo: null, updatedAt: new Date(), ...more });
const event = (id: string, title: string, date: string, more: object = {}) => seed(`calendarEvents/${id}`, {
  coupleId: 'c1', createdBy: 'u1', type: 'date', title, date: new Date(`${date}T00:00:00Z`), endDate: null, photoIds: [], createdAt: new Date(), updatedAt: new Date(), ...more,
});
const reading = (path: string) => (onSnapshot as jest.Mock).mock.calls.some(([ref]) => ref.path === path);
const todoIds = () => screen.queryAllByTestId(/^todo-(?!done|failed)[a-z]+$/).map(n => n.props.testID.slice(5));

beforeEach(() => { resetApp(); setClock('2026-12-28 21:00'); mockOpen.mockReset(); });
afterEach(restoreApp);

describe('커버와 상대의 한 줄', () => {
  it('날짜와 함께한 일수를 커버 위에 보여 준다', async () => {
    await renderApp(<TodayScreen />);
    expect(screen.getByText('12월 28일 월요일')).toBeTruthy();
    expect(screen.getByTestId('cover-days')).toHaveTextContent('348일째');
  });

  it('[regression] [BR-CV3] 켜자마자 두 사람을 아직 모르면 자리만 두고, "상"과 "나"를 스쳐 보이지 않는다', async () => {
    await AsyncStorage.clear(); // 앞 테스트가 남긴 두 사람
    const answer = holdReads('couples/c1');
    await renderApp(<TodayScreen />);
    expect(screen.getByTestId('cover-waiting')).toBeTruthy();
    expect(screen.queryByText('상')).toBeNull();
    expect(screen.queryByText('나')).toBeNull();
    await answer();
    expect(screen.getByTestId('cover')).toBeTruthy();
    expect(screen.queryByTestId('cover-waiting')).toBeNull();
  });

  it('커버가 없으면 두 프로필과 일수를 두고, 할 것에 "커버 사진 걸기"가 들어간다', async () => {
    resetApp({ coverPhoto: null });
    for (const uid of ['u1', 'u2']) mood(uid, '2026-12-28');
    seed('featureSettings/a', { coupleId: 'c1', featureId: 'daily-food', enabled: false });
    seed('featureSettings/b', { coupleId: 'c1', featureId: 'night-message', enabled: false });
    await renderApp(<TodayScreen />);
    expect(screen.getByTestId('cover-empty')).toBeTruthy();
    expect(todoIds()).toEqual(['gratitude', 'cover']);
    await fireEvent.press(screen.getByTestId('todo-cover'));
    expect(router.push).toHaveBeenCalledWith('/settings/cover');
  });

  it('상대가 한 줄을 남기지 않았으면 이름으로 알려 주고, 누르면 채팅으로 간다', async () => {
    await renderApp(<TodayScreen />);
    expect(screen.getByText('지우는 아직 조용해요')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('partner-line'));
    expect(router.navigate).toHaveBeenCalledWith('/chat');
  });

  it('한 줄을 적었으면 그 말을, 기분만 골랐으면 기분과 만날 수 있는지를 보여 준다', async () => {
    mood('u2', '2026-12-28', { memo: '회의가 길어져서 지쳤어' });
    await renderApp(<TodayScreen />);
    expect(screen.getByText('회의가 길어져서 지쳤어')).toBeTruthy();
    expect(screen.getByText('지우 · 오늘 만날 수 있음')).toBeTruthy();
    await act(async () => { mood('u2', '2026-12-28'); });
    expect(screen.getByText('기분 보통 · 오늘 만날 수 있음')).toBeTruthy();
    expect(screen.getByText('지우')).toBeTruthy();
  });

  it('내가 이미 남겼으면 여기서 다시 열어 고칠 수 있다', async () => {
    mood('u1', '2026-12-28', { memo: '배고파' });
    await renderApp(<TodayScreen />);
    expect(screen.getByText('나 · 배고파')).toBeTruthy();
    expect(screen.getByLabelText('나, 배고파, 고치기')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('btn-my-mood'));
    expect(screen.getByTestId('input-mood-memo').props.value).toBe('배고파');
  });

  it('할 것에 상태 한 줄이 없는 시간에도 남길 수 있고, 할 것에 있으면 두 번 나오지 않는다', async () => {
    await renderApp(<TodayScreen />);
    expect(screen.queryByTestId('todo-mood')).toBeNull();
    expect(screen.getByText('나 · 아직 안 남겼어요')).toBeTruthy();
    expect(screen.getByLabelText('나, 아직 안 남겼어요, 남기기')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('btn-my-mood'));
    expect(screen.getByTestId('input-mood-memo')).toBeTruthy();
    await act(async () => { setClock('2026-12-29 09:00'); });
    await comeBack();
    expect(screen.getByTestId('todo-mood')).toBeTruthy();
    expect(screen.queryByTestId('btn-my-mood')).toBeNull();
  });

  it('상태 한 줄을 끄면 두 사람의 줄이 모두 빠진다', async () => {
    seed('featureSettings/c1_mood-share', { coupleId: 'c1', featureId: 'mood-share', enabled: false });
    await renderApp(<TodayScreen />);
    expect(screen.queryByTestId('partner-line')).toBeNull();
    expect(screen.queryByTestId('btn-my-mood')).toBeNull();
  });
});

describe('[BR-TD9] 시계 자리', () => {
  const CLOCK = 47;
  const phone = <SafeAreaInsetsContext.Provider value={{ top: CLOCK, right: 0, bottom: 34, left: 0 }}><TodayScreen /></SafeAreaInsetsContext.Provider>;
  const scrollTo = (y: number) => fireEvent.scroll(screen.getByTestId('today-list'), { nativeEvent: { contentOffset: { x: 0, y } } });
  const textsAt = (y: number) => fireEvent(screen.getByTestId('cover-texts'), 'layout', { nativeEvent: { layout: { x: 20, y, width: 335, height: 61 } } });
  const covered = () => screen.queryByTestId('under-clock');

  it('[regression] 커버의 글이 시계에 닿으면 그 자리를 바탕색으로 덮고, 흰 시계를 되돌린다', async () => {
    await renderApp(phone);
    await textsAt(186);
    await scrollTo(100); // 아직 사진만 시계 밑에 있다
    expect(screen.getByTestId('clock-light')).toBeTruthy();
    expect(covered()).toBeNull();
    await scrollTo(186 - CLOCK);
    expect(StyleSheet.flatten(covered()!.props.style)).toMatchObject({ height: CLOCK });
    expect(screen.queryByTestId('clock-light')).toBeNull();
    await scrollTo(0);
    expect(screen.getByTestId('clock-light')).toBeTruthy();
    expect(covered()).toBeNull();
  });

  it('[regression] 새 일정 카드 뒤로 커버가 비칠 때만 흰 시계를 둔다. 어디 갈까의 결과에서 열면 비치는 것은 흰 화면이다', async () => {
    cover();
    setPath('/event/new', ['event/new']);
    const { unmount } = await renderApp(phone);
    expect(screen.getByTestId('clock-light')).toBeTruthy();
    await unmount();
    setPath('/event/new', ['(features)', 'event/new']);
    await renderApp(phone);
    expect(screen.queryByTestId('clock-light')).toBeNull();
  });

  it('[regression] Android 에서는 새 일정이 화면을 다 덮으므로 시계를 희게 두지 않는다', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    cover();
    setPath('/event/new', ['event/new']);
    await renderApp(phone);
    expect(screen.queryByTestId('clock-light')).toBeNull();
  });

  it('[regression] 커버 사진이 없어도 두 프로필이 시계에 닿으면 덮는다', async () => {
    resetApp({ coverPhoto: null });
    await renderApp(phone);
    await textsAt(CLOCK + 20);
    expect(covered()).toBeNull();
    await scrollTo(20);
    expect(covered()).toBeTruthy();
  });
});

describe('오늘 할 것', () => {
  it('[BR-TD2] 상대가 먼저 고른 투표와 안 읽은 칭찬이 코랄 점과 함께 앞에 온다', async () => {
    seed('voteSessions/v1', { coupleId: 'c1', status: 'in_progress', choices: { u2: 'x' }, startedAt: new Date() });
    seed('compliments/k1', { coupleId: 'c1', fromUid: 'u2', toUid: 'u1', text: '멋져', readAt: null, createdAt: new Date() });
    seed('foodLogs/f1', { coupleId: 'c1', userId: 'u2', date: '2026-12-28', mealType: 'dinner', name: '저녁', photoUrl: null, thumb: 'data:image/jpeg;base64,RA==', heartAt: null, loggedAt: new Date() });
    await renderApp(<TodayScreen />);
    expect(todoIds()).toEqual(['vote', 'compliment', 'dinner']);
    expect(screen.getByTestId('todo-vote-dot')).toBeTruthy();
    expect(screen.queryByTestId('todo-dinner-dot')).toBeNull();
    expect(screen.getByTestId('todo-vote').props.accessibilityLabel).toMatch(/, 새로 온 것$/);
    expect(screen.getByTestId('todo-dinner').props.accessibilityLabel).not.toMatch(/새로 온 것/);
    expect(screen.getByText('지우가 먼저 올렸어요')).toBeTruthy();
    for (const [id, route] of [['vote', '/(features)/vote'], ['compliment', '/(features)/compliment-jar']]) {
      await fireEvent.press(screen.getByTestId(`todo-${id}`));
      expect(router.push).toHaveBeenLastCalledWith(route);
    }
  });

  it('[BR-TD3] 꺼 둔 기능은 나오지 않는다', async () => {
    seed('featureSettings/a', { coupleId: 'c1', featureId: 'daily-food', enabled: false });
    await renderApp(<TodayScreen />);
    expect(todoIds()).toEqual(['gratitude', 'night']);
    await fireEvent.press(screen.getByTestId('todo-night'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/(features)/night-message', params: { type: 'night' } });
  });

  it('[BR-TD3] 무엇을 껐는지 읽는 동안에도 오늘 것을 함께 읽고, 꺼 둔 것이 잠깐 비치지 않는다', async () => {
    seed('featureSettings/a', { coupleId: 'c1', featureId: 'daily-food', enabled: false });
    const answer = holdReads('featureSettings');
    await renderApp(<TodayScreen />);
    expect(todoIds()).toEqual([]);
    expect(reading('gratitudeEntries/c1_u1_2026-12-28')).toBe(true);
    await answer();
    expect(todoIds()).toEqual(['gratitude', 'night']);
  });

  it('[BR-TD4] 다 끝내면 "오늘은 여기까지"와 내일 아침에 나올 것을 보여 준다', async () => {
    seed('gratitudeEntries/c1_u1_2026-12-28', { coupleId: 'c1', userId: 'u1', date: '2026-12-28', message: '고마워', updatedAt: new Date() });
    seed('nightMessages/n', { coupleId: 'c1', userId: 'u1', date: '2026-12-28', type: 'night', text: '잘 자', sentAt: new Date() });
    seed('foodLogs/f', { coupleId: 'c1', userId: 'u1', date: '2026-12-28', mealType: 'dinner', name: '저녁', photoUrl: null, heartAt: null, loggedAt: new Date() });
    await renderApp(<TodayScreen />);
    expect(screen.getByText('오늘은 여기까지')).toBeTruthy();
    expect(screen.getByText('내일 아침에는 좋은 아침 한 마디와 상태 한 줄이 나와요')).toBeTruthy();
  });

  it('찍은 밥 사진을 올리지 못하면 그 줄에서 다시 올릴 수 있다', async () => {
    mockOpen.mockResolvedValue({ uri: 'file:///meal.jpg', width: 4, height: 3 });
    const manipulate = require('expo-image-manipulator').manipulateAsync as jest.Mock;
    manipulate.mockRejectedValueOnce(new Error('메모리 부족'));
    await renderApp(<TodayScreen />);
    await fireEvent.press(screen.getByTestId('todo-dinner'));
    await waitFor(() => expect(screen.getByText('올리지 못했어요. 다시 눌러 주세요')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('todo-dinner'));
    await waitFor(() => expect(stored('foodLogs/c1_u1_2026-12-28_dinner')).toBeTruthy());
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(todoIds()).toEqual(['gratitude', 'night']);
  });

  it('[regression] [BR-DF3] 어제 저녁에 올리지 못한 사진을 오늘 저녁 것으로 올리지 않는다', async () => {
    mockOpen.mockResolvedValue({ uri: 'file:///yesterday.jpg', width: 4, height: 3 });
    (require('expo-image-manipulator').manipulateAsync as jest.Mock).mockRejectedValueOnce(new Error('메모리 부족')).mockRejectedValueOnce(new Error('메모리 부족'));
    await renderApp(<TodayScreen />);
    await fireEvent.press(screen.getByTestId('todo-dinner'));
    await waitFor(() => expect(screen.getByText('올리지 못했어요. 다시 눌러 주세요')).toBeTruthy());
    setClock('2026-12-29 19:00');
    await comeBack();
    expect(screen.queryByText('올리지 못했어요. 다시 눌러 주세요')).toBeNull();
    mockOpen.mockResolvedValue({ uri: 'file:///today.jpg', width: 4, height: 3 });
    await fireEvent.press(screen.getByTestId('todo-dinner'));
    await waitFor(() => expect(stored('foodLogs/c1_u1_2026-12-29_dinner')).toBeTruthy());
    expect(mockOpen).toHaveBeenCalledTimes(2); // 어제 사진을 다시 올린 것이 아니라 새로 찍었다
  });

  it('[BR-TD7] 일부를 읽지 못하면 읽은 것은 그대로 두고 다시 시도를 붙인다. 다 끝냈다고 말하지 않는다', async () => {
    const recover = failReads('gratitudeEntries');
    await renderApp(<TodayScreen />);
    expect(todoIds()).toEqual(['dinner', 'night']);
    expect(screen.getByTestId('todo-failed')).toBeTruthy();
    expect(screen.queryByTestId('todo-done')).toBeNull();
    recover();
    await fireEvent.press(screen.getByTestId('todo-failed-retry'));
    expect(todoIds()).toEqual(['dinner', 'gratitude', 'night']);
    expect(screen.queryByTestId('todo-failed')).toBeNull();
  });

  it('[regression] [BR-TD7] 두 사람의 정보를 읽지 못하면 기다리는 모습에 머물지 않고 다시 시도를 둔다', async () => {
    await AsyncStorage.clear(); // 기기에 남은 두 사람의 정보가 없을 때다
    const recover = failReads('couples/c1');
    await renderApp(<TodayScreen />);
    expect(screen.getByTestId('partner-failed')).toBeTruthy();
    expect(screen.getByTestId('todo-failed')).toBeTruthy();
    expect(screen.queryByTestId('todo-done')).toBeNull();
    recover();
    await tap('todo-failed-retry');
    expect(todoIds()).toEqual(['dinner', 'gratitude', 'night']);
    expect(screen.queryByTestId('partner-failed')).toBeNull();
  });

  it('[BR-TD7] 인터넷이 끊기면 내용은 그대로 두고 할 것만 누를 수 없게 한다', async () => {
    await renderApp(<TodayScreen />);
    expect(screen.queryByTestId('offline-strip')).toBeNull();
    await setOnline(false);
    expect(screen.getByTestId('offline-strip')).toBeTruthy();
    expect(todoIds()).toEqual(['dinner', 'gratitude', 'night']);
    await tap('todo-gratitude');
    expect(router.push).not.toHaveBeenCalled();
    await setOnline(true);
    await tap('todo-gratitude');
    expect(router.push).toHaveBeenCalledWith('/(features)/daily-gratitude');
  });
});

describe('다가오는 일정과 작년 오늘', () => {
  it('[BR-TD5] 오늘 일정은 "오늘", 며칠 뒤면 요일과 남은 날을 붙인다', async () => {
    event('e1', '전시 보기', '2027-01-02');
    await renderApp(<TodayScreen />);
    expect(screen.getByText('토요일 · 5일 뒤')).toBeTruthy();
    await act(async () => { event('e2', '칼국수 먹기', '2026-12-28'); });
    expect(screen.getByText('칼국수 먹기')).toBeTruthy();
    expect(screen.getByTestId('next-event-today')).toHaveTextContent('오늘');
    await fireEvent.press(screen.getByTestId('next-event'));
    expect(router.push).toHaveBeenCalledWith('/event/e2');
  });

  it('[BR-TD5] 잡힌 일정이 없으면 바로 잡을 수 있다', async () => {
    event('old', '지난 일정', '2026-12-20');
    await renderApp(<TodayScreen />);
    expect(screen.getByText('아직 잡힌 일정이 없어요')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('next-event-none'));
    expect(router.push).toHaveBeenCalledWith('/event/new');
  });

  it('[BR-TD6] 한 해 전 같은 날의 일정이 있을 때만 "작년 오늘"이 나온다', async () => {
    event('last', '눈 오는 날 온천', '2025-12-28');
    await renderApp(<TodayScreen />);
    await waitFor(() => expect(screen.getByText('눈 오는 날 온천')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('last-year'));
    expect(router.push).toHaveBeenCalledWith('/event/last');
  });

  it('[regression] [BR-TD6] 끊긴 채 켜서 읽지 못한 작년 오늘은 인터넷이 돌아오면 나온다', async () => {
    event('last', '눈 오는 날 온천', '2025-12-28');
    await setOnline(false);
    await renderApp(<TodayScreen />);
    await settle();
    expect(screen.queryByTestId('last-year')).toBeNull();
    await setOnline(true);
    await waitFor(() => expect(screen.getByText('눈 오는 날 온천')).toBeTruthy());
  });

  it('[BR-TD6] 작년 오늘의 기록이 없으면 줄이 나오지 않는다', async () => {
    event('near', '하루 전', '2025-12-27');
    await renderApp(<TodayScreen />);
    await act(async () => {});
    expect(screen.queryByTestId('last-year')).toBeNull();
  });
});

describe('[BR-TD8] 시간이 흐름', () => {
  it('[regression] 자정이 지나 앱이 다시 앞으로 오면 날짜·일수·할 것이 새 날로 바뀐다', async () => {
    mood('u2', '2026-12-28', { memo: '어제 말' });
    await renderApp(<TodayScreen />);
    expect(screen.getByText('어제 말')).toBeTruthy();
    setClock('2026-12-29 07:00');
    await comeBack();
    expect(screen.getByText('12월 29일 화요일')).toBeTruthy();
    expect(screen.getByTestId('cover-days')).toHaveTextContent('349일째');
    expect(screen.getByText('지우는 아직 조용해요')).toBeTruthy();
    expect(todoIds()).toEqual(['morning', 'mood', 'breakfast']);
  });

  it('[regression] 켜 둔 채 자정을 넘기면 새 날의 일정 범위로 바뀐다', async () => {
    setClock('2026-12-28 23:30');
    event('e1', '오늘까지인 일정', '2026-12-28');
    await renderApp(<TodayScreen />);
    expect(screen.getByText('오늘까지인 일정')).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(31 * 60 * 1000); });
    expect(screen.getByText('12월 29일 화요일')).toBeTruthy();
    expect(screen.getByText('아직 잡힌 일정이 없어요')).toBeTruthy();
  });

  it('켜 둔 채 11시가 되면 아침 할 것이 점심 것으로 바뀐다', async () => {
    setClock('2026-12-28 10:50');
    await renderApp(<TodayScreen />);
    expect(todoIds()).toEqual(['morning', 'mood', 'breakfast']);
    await act(async () => { jest.advanceTimersByTime(11 * 60 * 1000); });
    expect(todoIds()).toEqual(['lunch', 'mood', 'snack']);
  });
});

describe('[BR-ST4] 오늘 할 것 알림', () => {
  const booked = async () => { await settle(); return (await Notifications.getAllScheduledNotificationsAsync()).map(n => n.identifier).sort(); };
  const turnOn = (at = '22:00') => useDeviceStore.setState({ todoReminder: { on: true, at } });
  beforeEach(() => Notifications.cancelAllScheduledNotificationsAsync());

  it('꺼 두면 걸지 않고, 켜면 남은 것이 있는 오늘부터 두 주치를 건다', async () => {
    await renderApp(<TodayScreen />);
    expect(await booked()).toEqual([]);
    await act(async () => { turnOn(); });
    expect(await booked()).toHaveLength(14);
    expect((await booked())[0]).toBe('todo:2026-12-28');
    await act(async () => { useDeviceStore.setState({ todoReminder: { on: false, at: '22:00' } }); });
    expect(await booked()).toEqual([]);
  });

  it('오늘 할 것을 다 하면 오늘 알림만 거둔다', async () => {
    turnOn();
    for (const id of ['daily-food', 'date-decision', 'compliment-jar', 'night-message']) seed(`featureSettings/${id}`, { coupleId: 'c1', featureId: id, enabled: false });
    mood('u1', '2026-12-28');
    await renderApp(<TodayScreen />);
    expect(await booked()).toHaveLength(14);
    await act(async () => { seed('gratitudeEntries/c1_u1_2026-12-28', { coupleId: 'c1', userId: 'u1', date: '2026-12-28', message: '고마워', createdAt: new Date() }); });
    expect((await booked())[0]).toBe('todo:2026-12-29');
  });

  it('일부를 읽지 못했으면 걸어 둔 것을 그대로 둔다', async () => {
    await Notifications.scheduleNotificationAsync({ identifier: 'todo:2026-12-28', content: {}, trigger: null });
    turnOn();
    failReads('gratitudeEntries');
    await renderApp(<TodayScreen />);
    expect(screen.getByTestId('todo-failed')).toBeTruthy();
    expect(await booked()).toEqual(['todo:2026-12-28']);
  });
});
