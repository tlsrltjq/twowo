import '../../test-utils/mocks';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import { Alert, Dimensions, StyleSheet } from 'react-native';

import DailyFoodScreen from '../../features/daily-food/DailyFoodScreen';
import GratitudeScreen from '../../features/daily-gratitude/GratitudeScreen';
import { MoodCheck } from '../../features/mood-share';
import { MoodSheet } from '../../features/mood-share/MoodSheet';
import NightMessageScreen from '../../features/night-message/NightMessageScreen';
import { answerAlert, answerWrites, comeBack, failNextWrite, failPages, failReads, holdWrites, pass, renderApp, resetApp, restoreApp, seed, setClock, setOnline, setParams, settle, stored, storedUnder, tap } from '../../test-utils/app';

const mockOpen = jest.fn();
jest.mock('../../components/camera/useCamera', () => ({ useCamera: () => ({ open: mockOpen, element: null }) }));
const manipulate = () => require('expo-image-manipulator').manipulateAsync as jest.Mock;

const DAY = '2026-12-28';
const greeting = (uid: string, date: string, type: 'morning' | 'night', text: string) =>
  seed(`nightMessages/c1_${uid}_${date}_${type}`, { coupleId: 'c1', userId: uid, date, type, text, sentAt: new Date(`${date}T14:10:00Z`) });
const thanks = (uid: string, date: string, message: string) =>
  seed(`gratitudeEntries/c1_${uid}_${date}`, { coupleId: 'c1', userId: uid, date, message, updatedAt: new Date() });
const food = (id: string, uid: string, mealType: string, more: object = {}) => seed(`foodLogs/${id}`, {
  coupleId: 'c1', userId: uid, date: DAY, mealType, name: '밥', photoUrl: 'data:image/jpeg;base64,QUJD', thumb: 'data:image/jpeg;base64,VA==', heartAt: null, loggedAt: new Date(`${DAY}T03:00:00Z`), ...more,
});

beforeEach(() => { resetApp(); setClock(`${DAY} 21:00`); mockOpen.mockReset(); });
afterEach(restoreApp);

describe('자기 전 한 마디', () => {
  it('[BR-NM3] 상대의 말을 크게 보여 주고, 아직이면 이름으로 알려 준다', async () => {
    await renderApp(<NightMessageScreen />);
    expect(screen.getByText('지우는 아직 안 남겼어요')).toBeTruthy();
    await act(async () => greeting('u2', DAY, 'night', '오늘 고생했어'));
    expect(screen.getByText('오늘 고생했어')).toBeTruthy();
    expect(screen.getByText('지우 · 밤 11:10')).toBeTruthy();
  });

  it('[BR-NM5] 남기면 입력이 사라지고, 고치기를 누르면 쓴 말에서 다시 시작한다', async () => {
    await renderApp(<NightMessageScreen />);
    await fireEvent.changeText(screen.getByTestId('message-input'), '잘 자');
    await tap('message-send');
    expect(stored(`nightMessages/c1_u1_${DAY}_night`)!.text).toBe('잘 자');
    expect(screen.queryByTestId('message-input')).toBeNull();
    await tap('btn-message-edit');
    expect(screen.getByTestId('message-input').props.value).toBe('잘 자');
    await tap('message-cancel');
    expect(screen.queryByTestId('message-input')).toBeNull();
  });

  it('보내지 못하면 쓴 말을 지우지 않고 알린다', async () => {
    await renderApp(<NightMessageScreen />);
    await fireEvent.changeText(screen.getByTestId('message-input'), '좋은 꿈 꿔');
    failNextWrite();
    await tap('message-send');
    expect(screen.getByText('보내지 못했어요. 다시 눌러 주세요')).toBeTruthy();
    expect(screen.getByTestId('message-input').props.value).toBe('좋은 꿈 꿔');
    await tap('message-send');
    expect(stored(`nightMessages/c1_u1_${DAY}_night`)!.text).toBe('좋은 꿈 꿔');
  });

  it('[regression] 답을 기다리는 동안과 끊겼을 때는 보낸 것처럼 보이지 않고, 쓴 말이 입력에 남는다', async () => {
    await renderApp(<NightMessageScreen />);
    const unsent = () => {
      expect(screen.getByTestId('my-message')).toHaveTextContent('아직 안 남겼어요', { exact: false });
      expect(screen.getByTestId('message-input').props.value).toBe('좋은 꿈 꿔');
    };
    await fireEvent.changeText(screen.getByTestId('message-input'), '좋은 꿈 꿔');
    holdWrites();
    await tap('message-send');
    unsent();
    await tap('tab-morning'); // 보내는 동안에는 다른 인사로 넘어가지 않는다
    unsent();
    await setOnline(false);
    unsent();
    expect(screen.getByText('보내지 못했어요. 다시 눌러 주세요')).toBeTruthy();

    await setOnline(true);
    await tap('message-send');
    await answerWrites(true);
    expect(screen.queryByTestId('message-input')).toBeNull();
    expect(screen.getByTestId('my-message')).toHaveTextContent('좋은 꿈 꿔', { exact: false });
  });

  it('[regression] 고친 말을 보내지 못하면 고치기 전의 말이 그대로 있고, 그만두면 입력이 닫힌다', async () => {
    greeting('u1', DAY, 'night', '잘 자');
    await renderApp(<NightMessageScreen />);
    await tap('btn-message-edit');
    await fireEvent.changeText(screen.getByTestId('message-input'), '좋은 꿈 꿔');
    holdWrites();
    await tap('message-send');
    await setOnline(false);
    expect(screen.getByText('보내지 못했어요. 다시 눌러 주세요')).toBeTruthy();
    expect(screen.getByTestId('my-message')).toHaveTextContent('잘 자', { exact: false });
    await tap('message-cancel');
    expect(screen.queryByTestId('message-input')).toBeNull();
    expect(screen.getByTestId('my-message')).toHaveTextContent('잘 자', { exact: false });
    await answerWrites(false);
    expect(screen.getByTestId('my-message')).toHaveTextContent('잘 자', { exact: false });
  });

  it('[regression] 끊겨서 닿지 못한 말은 다른 인사를 보고 오거나 화면을 다시 열어도 보낸 것처럼 보이지 않고, 닿으면 보낸 것이 된다', async () => {
    const view = await renderApp(<NightMessageScreen />);
    await fireEvent.changeText(screen.getByTestId('message-input'), '좋은 꿈 꿔');
    holdWrites();
    await tap('message-send');
    await setOnline(false);
    await tap('tab-morning');
    await tap('tab-night');
    expect(screen.getByTestId('my-message')).toHaveTextContent('아직 안 남겼어요', { exact: false });
    await act(async () => { view.unmount(); });
    await renderApp(<NightMessageScreen />);
    expect(screen.getByTestId('my-message')).toHaveTextContent('아직 안 남겼어요', { exact: false });
    expect(screen.getByTestId('message-input')).toBeTruthy();

    await setOnline(true);
    await answerWrites(true);
    expect(screen.getByTestId('my-message')).toHaveTextContent('좋은 꿈 꿔', { exact: false });
    expect(screen.queryByTestId('message-input')).toBeNull();
  });

  it.each([
    ['그대로 두었으면 입력이 닫힌다', null],
    ['그사이 고쳐 적은 글은 이어서 고친다', '내일 봐'],
  ])('[regression] 보내지 못했다고 한 말이 뒤늦게 닿으면 보낸 것이 된다. %s', async (_name, rewritten) => {
    await renderApp(<NightMessageScreen />);
    await fireEvent.changeText(screen.getByTestId('message-input'), '좋은 꿈 꿔');
    holdWrites();
    await tap('message-send');
    await setOnline(false);
    expect(screen.getByText('보내지 못했어요. 다시 눌러 주세요')).toBeTruthy();
    if (rewritten) await fireEvent.changeText(screen.getByTestId('message-input'), rewritten);
    await setOnline(true);
    await answerWrites(true);
    expect(screen.queryByText('보내지 못했어요. 다시 눌러 주세요')).toBeNull();
    expect(screen.getByTestId('my-message')).toHaveTextContent('좋은 꿈 꿔', { exact: false });
    if (!rewritten) { expect(screen.queryByTestId('message-input')).toBeNull(); return; }
    expect(screen.getByTestId('message-input').props.value).toBe(rewritten);
    expect(screen.getByTestId('message-cancel')).toBeTruthy();
  });

  it('[BR-NM4] 새벽 1시에 보낸 잘자는 어젯밤 것으로 이어지고, 5시가 지나면 새로 쓴다', async () => {
    greeting('u2', DAY, 'night', '먼저 잘게');
    setClock('2026-12-29 01:00');
    await renderApp(<NightMessageScreen />);
    expect(screen.getByText('먼저 잘게')).toBeTruthy();
    setClock('2026-12-29 05:30');
    await comeBack();
    expect(screen.getByTestId('partner-message')).toHaveTextContent('지우는 아직 안 남겼어요', { exact: false });
    expect(screen.getByLabelText('지우에게 아침 인사')).toBeTruthy();
    await tap('tab-night');
    expect(screen.getByTestId('partner-message')).toHaveTextContent('지우는 아직 안 남겼어요', { exact: false });
    expect(screen.getByTestId(`day-${DAY}`)).toHaveTextContent('먼저 잘게', { exact: false });
  });

  it('쓰는 도중에 시간대가 바뀌어도 쓰던 인사의 종류를 지킨다', async () => {
    setClock('2026-12-29 04:58');
    await renderApp(<NightMessageScreen />);
    await fireEvent.changeText(screen.getByTestId('message-input'), '아직 안 자');
    setClock('2026-12-29 05:01');
    await comeBack();
    expect(screen.getByTestId('message-input').props.value).toBe('아직 안 자');
    expect(screen.getByLabelText('지우에게 잘자 한 마디')).toBeTruthy();
  });

  it('[BR-NM6] 지난 말을 날짜로 묶어 보여 주고, 읽지 못하면 그 자리에서 다시 시도한다', async () => {
    greeting('u1', '2026-12-27', 'morning', '일어났어?'); greeting('u2', '2026-12-27', 'night', '푹 자');
    const recover = failPages();
    await renderApp(<NightMessageScreen />);
    expect(screen.getByTestId('history-failed')).toBeTruthy();
    recover();
    await tap('history-failed-retry');
    expect(screen.getByTestId('day-2026-12-27')).toBeTruthy();
    expect(screen.getByText('푹 자')).toBeTruthy();
    expect(screen.queryByTestId('history-failed')).toBeNull();
  });

  it('[regression] [BR-NM6] 인터넷이 끊겨 지난 말을 모르면 없는 것처럼 비워 두지 않고, 돌아오면 스스로 읽는다', async () => {
    seed('nightMessages/c1_u2_2026-12-27_night', { coupleId: 'c1', userId: 'u2', date: '2026-12-27', type: 'night', text: '어제의 잘자', sentAt: new Date() });
    await setOnline(false);
    await renderApp(<NightMessageScreen />);
    await pass(2000);
    expect(screen.getByTestId('history-failed')).toBeTruthy();
    await setOnline(true);
    await waitFor(() => expect(screen.getByText('어제의 잘자')).toBeTruthy());
  });

  it('[regression] [BR-NM6] 새벽에는 어제의 아침 인사가 지난 한 마디에 나오고, 위에 나온 어젯밤 잘자는 겹쳐 나오지 않는다', async () => {
    greeting('u2', DAY, 'morning', '어제의 아침 인사'); greeting('u2', DAY, 'night', '어젯밤 인사');
    setClock('2026-12-29 00:30');
    await renderApp(<NightMessageScreen />);
    const yesterday = () => screen.getByTestId(`day-${DAY}`);
    expect(yesterday()).toHaveTextContent('어제의 아침 인사', { exact: false });
    expect(screen.getAllByText('어젯밤 인사')).toHaveLength(1); // 위에만
    // 좋은 아침으로 바꾸면 위에서 사라지므로 지난 한 마디에 나온다
    await tap('tab-morning');
    expect(yesterday()).toHaveTextContent('어젯밤 인사', { exact: false });
    await tap('tab-night');

    // 켜 둔 채 5시가 지나면 그사이 온 말까지 모두 내려간다
    greeting('u1', DAY, 'night', '나도 잘게');
    setClock('2026-12-29 05:30');
    await comeBack();
    for (const text of ['어제의 아침 인사', '어젯밤 인사', '나도 잘게']) expect(yesterday()).toHaveTextContent(text, { exact: false });
  });

  it('[regression] [BR-NM6] 새벽에 어젯밤 잘자뿐이면 지난 한 마디에 빈 날을 두지 않는다', async () => {
    greeting('u2', DAY, 'night', '어젯밤 인사');
    setClock('2026-12-29 00:30');
    await renderApp(<NightMessageScreen />);
    expect(screen.getByText('어젯밤 인사')).toBeTruthy();
    expect(screen.queryByTestId(`day-${DAY}`)).toBeNull();
    expect(screen.queryByText('지난 한 마디')).toBeNull();
  });

  it('오늘 탭에서 고른 인사로 연다', async () => {
    setParams({ type: 'morning' });
    await renderApp(<NightMessageScreen />);
    expect(screen.getByLabelText('지우에게 아침 인사')).toBeTruthy();
  });
});

describe('오늘의 고마움', () => {
  it('[BR-4] 상대가 먼저 적었으면 내용은 가리고, 내가 적으면 열린다', async () => {
    thanks('u2', DAY, '데리러 와 줘서 고마워');
    await renderApp(<GratitudeScreen />);
    expect(screen.getByTestId('gratitude-hidden')).toBeTruthy();
    expect(screen.queryByText('데리러 와 줘서 고마워')).toBeNull();
    expect(screen.getByText('적고 지우 글 보기')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('input-gratitude'), '맛있는 저녁');
    await tap('btn-gratitude-save');
    expect(screen.getByText('데리러 와 줘서 고마워')).toBeTruthy();
    expect(screen.getByText('맛있는 저녁')).toBeTruthy();
    expect(screen.queryByTestId('input-gratitude')).toBeNull();
  });

  it('비어 있으면 저장할 수 없고, 저장하지 못하면 쓴 글이 남는다', async () => {
    await renderApp(<GratitudeScreen />);
    await fireEvent.changeText(screen.getByTestId('input-gratitude'), '   ');
    await tap('btn-gratitude-save');
    expect(stored(`gratitudeEntries/c1_u1_${DAY}`)).toBeUndefined();
    await fireEvent.changeText(screen.getByTestId('input-gratitude'), '고마워');
    failNextWrite();
    await tap('btn-gratitude-save');
    expect(screen.getByTestId('save-failed')).toBeTruthy();
    expect(screen.getByTestId('input-gratitude').props.value).toBe('고마워');
  });

  it('[regression] 저장하지 못했다고 한 글이 뒤늦게 닿으면 저장한 것이 되고, 그 뒤에 고칠 때 앞의 실패가 남아 있지 않다', async () => {
    await renderApp(<GratitudeScreen />);
    const cutThenLand = async (text: string) => {
      await fireEvent.changeText(screen.getByTestId('input-gratitude'), text);
      holdWrites();
      await tap('btn-gratitude-save');
      await setOnline(false);
      expect(screen.getByTestId('save-failed')).toBeTruthy();
      await setOnline(true);
      await answerWrites(true);
      holdWrites(false);
      expect(screen.queryByTestId('input-gratitude')).toBeNull();
      expect(screen.getByTestId('gratitude-mine')).toHaveTextContent(text, { exact: false });
    };
    await cutThenLand('데리러 와 줘서');
    await tap('btn-gratitude-edit');
    expect(screen.queryByTestId('save-failed')).toBeNull();
    await cutThenLand('데리러 와 줘서 고마워');
  });

  it('[regression] 자정이 지나면 새 날의 빈 칸이 되고, 어제 글은 지난 고마움으로 내려간다', async () => {
    thanks('u1', DAY, '어제 쓴 글');
    await renderApp(<GratitudeScreen />);
    expect(screen.getByTestId('gratitude-mine')).toBeTruthy();
    setClock('2026-12-29 07:00');
    await comeBack();
    expect(screen.getByTestId('input-gratitude')).toBeTruthy();
    expect(screen.getByTestId(`day-${DAY}`)).toHaveTextContent('어제 쓴 글', { exact: false });
  });

  it('읽지 못한 것을 "아직 안 적음"으로 보여 주지 않는다', async () => {
    const recover = failReads('gratitudeEntries');
    await renderApp(<GratitudeScreen />);
    expect(screen.getByTestId('load-failed')).toBeTruthy();
    expect(screen.queryByTestId('input-gratitude')).toBeNull();
    recover();
    await tap('load-failed-retry');
    expect(screen.getByTestId('input-gratitude')).toBeTruthy();
  });

  it('[regression] 두 사람의 정보를 읽지 못해도 다시 시도할 수 있다', async () => {
    await AsyncStorage.clear(); // 기기에 남은 두 사람의 정보가 없을 때다
    const recover = failReads('couples/c1');
    await renderApp(<GratitudeScreen />);
    expect(screen.getByTestId('load-failed')).toBeTruthy();
    recover();
    await tap('load-failed-retry');
    expect(screen.getByTestId('input-gratitude')).toBeTruthy();
  });
});

describe('상태 한 줄', () => {
  const show = (current: MoodCheck | null = null) => {
    const onClose = jest.fn();
    return renderApp(<MoodSheet visible today={DAY} current={current} onClose={onClose} />).then(() => onClose);
  };
  it('[BR-3][BR-5] 한 줄 없이 기분만 골라도 남길 수 있고, 저장하면 닫힌다', async () => {
    const onClose = await show();
    await tap('btn-mood-great');
    await fireEvent(screen.getByTestId('switch-can-meet'), 'valueChange', true);
    await tap('btn-mood-save', 2);
    expect(stored(`moodChecks/c1_u1_${DAY}`)).toMatchObject({ mood: 'great', canMeet: true, memo: null });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('저장하지 못하면 닫지 않고, 쓴 한 줄이 남는다', async () => {
    const onClose = await show();
    await fireEvent.changeText(screen.getByTestId('input-mood-memo'), '회의 길다');
    failNextWrite();
    await tap('btn-mood-save');
    expect(screen.getByTestId('save-failed')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('input-mood-memo').props.value).toBe('회의 길다');
  });

  it('[BR-7] 지난 7일의 기분을 두 사람 것으로 보여 주고, 안 적은 날도 자리를 지킨다', async () => {
    seed('moodChecks/c1_u2_2026-12-27', { coupleId: 'c1', userId: 'u2', date: '2026-12-27', mood: 'bad', canMeet: false, memo: null, updatedAt: new Date() });
    await show();
    expect(screen.getAllByLabelText(/요일 안 적음$/)).toHaveLength(13);
    expect(screen.getByLabelText('일요일 별로')).toBeTruthy();
  });
});

describe('오늘의 밥', () => {
  it('두 사람의 끼니를 나란히 두고, 지금 끼니만 찍기로 도드라진다', async () => {
    food('f1', 'u2', 'lunch');
    await renderApp(<DailyFoodScreen />);
    expect(screen.getByLabelText('점심 사진')).toBeTruthy();
    expect(screen.getAllByText('찍기')).toHaveLength(1);
    expect(screen.getByTestId('meal-dinner')).toHaveTextContent('찍기', { exact: false });
    expect(screen.getAllByText('아직')).toHaveLength(3);
  });

  it('[regression] 빈 칸에 사진이 들어오면 점선의 두께를 0 으로 적는다. 빼기만 하면 Android 에서 사진이 보이지 않는다', async () => {
    await renderApp(<DailyFoodScreen />);
    const border = () => StyleSheet.flatten(screen.getByTestId('slot-mine-dinner').props.style).borderWidth;
    expect(border()).toBe(1);
    await act(async () => { food('f1', 'u1', 'dinner'); });
    await waitFor(() => expect(screen.getByLabelText('내 저녁 사진')).toBeTruthy());
    expect(border()).toBe(0);
  });

  it('올리지 못한 사진은 자리에 남아, 다시 찍지 않고 다시 올릴 수 있다', async () => {
    mockOpen.mockResolvedValue({ uri: 'file:///meal.jpg', width: 4, height: 3 });
    manipulate().mockRejectedValueOnce(new Error('메모리 부족'));
    await renderApp(<DailyFoodScreen />);
    await tap('slot-mine-dinner');
    await waitFor(() => expect(screen.getByTestId('btn-retry-dinner')).toBeTruthy());
    await tap('btn-retry-dinner');
    await waitFor(() => expect(stored(`foodLogs/c1_u1_${DAY}_dinner`)).toBeTruthy());
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('btn-retry-dinner')).toBeNull();
  });

  it('[regression] [BR-DF8] 화면을 나갔다 돌아와도 올리지 못한 사진이 남아 있다', async () => {
    let visit = (_: boolean) => {};
    function Visit() { const [here, setHere] = useState(true); visit = setHere; return here ? <DailyFoodScreen /> : null; }
    mockOpen.mockResolvedValue({ uri: 'file:///meal.jpg', width: 4, height: 3 });
    manipulate().mockRejectedValueOnce(new Error('메모리 부족'));
    await renderApp(<Visit />);
    await tap('slot-mine-dinner');
    await waitFor(() => expect(screen.getByTestId('btn-retry-dinner')).toBeTruthy());
    await act(async () => visit(false));
    await act(async () => visit(true));
    await tap('btn-retry-dinner');
    await waitFor(() => expect(stored(`foodLogs/c1_u1_${DAY}_dinner`)).toBeTruthy());
  });

  it('[regression] [BR-DF3] 올리지 못한 채 자정이 지나면 찍은 날에 남고, 다시 올려도 그날의 기록이 된다', async () => {
    mockOpen.mockResolvedValue({ uri: 'file:///meal.jpg', width: 4, height: 3 });
    manipulate().mockRejectedValueOnce(new Error('메모리 부족')).mockRejectedValueOnce(new Error('메모리 부족'));
    await renderApp(<DailyFoodScreen />);
    await tap('slot-mine-dinner');
    await waitFor(() => expect(screen.getByTestId('btn-retry-dinner')).toBeTruthy());
    setClock('2026-12-29 19:00');
    await comeBack();
    expect(screen.queryByTestId('btn-retry-dinner')).toBeNull();
    expect(screen.getByTestId('meal-dinner')).toHaveTextContent('찍기', { exact: false });
    await tap(`day-${DAY}`); // 다른 기록이 없는 날이어도 올리지 못한 사진은 보인다
    await tap('btn-retry-dinner');
    await waitFor(() => expect(stored(`foodLogs/c1_u1_${DAY}_dinner`)).toMatchObject({ date: DAY, mealType: 'dinner' }));
    expect(storedUnder('foodLogs/')).toHaveLength(1);
  });

  it('[regression] [BR-DF2] 더 찍은 사진은 답이 끊겨 다시 올려도 한 장이다', async () => {
    const { runTransaction } = require('../../__mocks__/firebase') as { runTransaction: jest.Mock };
    const real = runTransaction.getMockImplementation()!;
    mockOpen.mockResolvedValue({ uri: 'file:///more.jpg', width: 4, height: 3 });
    await renderApp(<DailyFoodScreen />);
    runTransaction.mockImplementationOnce(async (...args: unknown[]) => { await real(...args); throw new Error('답을 받지 못함'); }); // 서버에는 닿았다
    await tap('btn-food-extra');
    await waitFor(() => expect(screen.getByTestId('btn-retry-extra')).toBeTruthy());
    await tap('btn-retry-extra');
    await waitFor(() => expect(screen.queryByTestId('btn-retry-extra')).toBeNull());
    expect(storedUnder('foodLogs/').map(([, d]) => d.mealType)).toEqual(['extra']);
    expect(storedUnder('couples/c1/photoData/')).toHaveLength(1);
  });

  it('[regression] [BR-DF7] 인터넷이 없으면 하트를 남기지 못했다고 알린다', async () => {
    food('f1', 'u2', 'lunch');
    await renderApp(<DailyFoodScreen />);
    await tap('slot-partner-lunch');
    await setOnline(false);
    await tap('btn-viewer-heart');
    await settle();
    expect(stored('foodLogs/f1')!.heartAt).toBeNull();
    await tap('btn-viewer-close');
    expect(screen.getByTestId('save-failed')).toBeTruthy();
  });

  it('[regression] [BR-DF7] 하트를 남기는 중에 끊긴 뒤 시킨 대로 다시 누르면, 남은 하트가 풀리지 않는다', async () => {
    food('f1', 'u2', 'lunch');
    await renderApp(<DailyFoodScreen />);
    await tap('slot-partner-lunch');
    holdWrites();
    await tap('btn-viewer-heart');
    await setOnline(false); await settle();
    expect(screen.getByTestId('save-failed', { includeHiddenElements: true })).toBeTruthy();
    await setOnline(true); await answerWrites(true); // 놓아 준 저장이 뒤늦게 닿았다
    holdWrites(false);
    await tap('btn-viewer-heart'); await settle();
    expect(stored('foodLogs/f1')!.heartAt).not.toBeNull();
    expect(screen.queryByTestId('save-failed', { includeHiddenElements: true })).toBeNull();
    await tap('btn-viewer-heart'); await settle(); // 저장된 뒤에는 거둘 수 있다
    expect(stored('foodLogs/f1')!.heartAt).toBeNull();
  });

  it('[regression] [BR-DF2] 앞에 찍은 것을 올리는 동안에는 그 끼니를 다시 찍을 수 없다', async () => {
    let resized: (photo: object) => void = () => {};
    manipulate().mockImplementationOnce(() => new Promise(done => { resized = done; }));
    food('f1', 'u2', 'lunch'); food(`c1_u1_${DAY}_lunch`, 'u1', 'lunch');
    mockOpen.mockResolvedValue({ uri: 'file:///second.jpg', width: 4, height: 3 });
    await renderApp(<DailyFoodScreen />);
    const mine = async () => {
      await tap('slot-partner-lunch'); // 상대 사진에서 옆으로 넘기면 내 사진이다
      const { width } = Dimensions.get('window');
      await fireEvent.scroll(screen.getByTestId('viewer-pages'), { nativeEvent: { contentOffset: { x: width, y: 0 }, layoutMeasurement: { width, height: 600 }, contentSize: { width: width * 2, height: 600 } } });
      expect(screen.getByTestId('btn-viewer-delete')).toBeTruthy();
    };
    await mine();
    await tap('btn-viewer-again');
    await act(async () => { jest.advanceTimersByTime(500); }); await settle();
    await mine();
    expect(screen.queryByTestId('btn-viewer-again')).toBeNull();
    await act(async () => { resized({ uri: 'file:///small.jpg', base64: 'QUJD', width: 4, height: 3 }); }); await settle();
    expect(screen.getByTestId('btn-viewer-again')).toBeTruthy();
  });

  it('[BR-DF7] 상대 사진에만 하트를 남길 수 있고, 내 사진에는 다시 찍기와 지우기가 있다', async () => {
    food('f1', 'u2', 'lunch'); food('f2', 'u1', 'lunch', { heartAt: new Date() });
    await renderApp(<DailyFoodScreen />);
    expect(screen.getByLabelText('내 점심 사진, 하트를 받았어요')).toBeTruthy();
    await tap('slot-partner-lunch');
    expect(screen.queryByTestId('btn-viewer-delete')).toBeNull();
    await tap('btn-viewer-heart');
    expect(stored('foodLogs/f1')!.heartAt).not.toBeNull();
    expect(screen.getByLabelText('점심 사진, 하트를 남겼어요')).toBeTruthy();
    await tap('btn-viewer-close');
    await tap('slot-mine-lunch');
    expect(screen.queryByTestId('btn-viewer-heart')).toBeNull();
    expect(screen.getByTestId('btn-viewer-again')).toBeTruthy();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await tap('btn-viewer-delete');
    await answerAlert(alert, '지우기');
    expect(stored('foodLogs/f2')).toBeUndefined();
  });

  it('[BR-DF6] 지난 날은 보기만 되고, 비었으면 빈 끼니 네 줄 대신 한 줄로 말한다', async () => {
    food('old', 'u1', 'lunch', { date: '2026-12-26' });
    await renderApp(<DailyFoodScreen />);
    await tap('day-2026-12-26');
    expect(screen.queryByText('찍기')).toBeNull();
    expect(screen.queryByTestId('btn-food-extra')).toBeNull();
    await tap('slot-mine-lunch');
    expect(screen.queryByTestId('btn-viewer-again')).toBeNull();
    expect(screen.queryByTestId('btn-viewer-delete')).toBeNull();
    expect(screen.getByTestId('btn-viewer-save')).toBeTruthy();
    await tap('btn-viewer-close');
    await tap('day-2026-12-27');
    expect(screen.getByText('이 날은 기록이 없어요')).toBeTruthy();
    expect(screen.queryByTestId('meal-lunch')).toBeNull();
  });

  it('사진 없이 이름만 적은 옛 기록은 글자로 보여 준다', async () => {
    food('w', 'u2', 'lunch', { photoUrl: null, thumb: null, name: '김치볶음밥' });
    await renderApp(<DailyFoodScreen />);
    expect(screen.getByText('김치볶음밥')).toBeTruthy();
    expect(screen.getByLabelText('점심, 김치볶음밥')).toBeTruthy();
    await tap('slot-partner-lunch');
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
  });
});
