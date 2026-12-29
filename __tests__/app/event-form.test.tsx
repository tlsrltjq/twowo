import '../../test-utils/mocks';

import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { Alert } from 'react-native';

import EditEventScreen from '../../app/event/edit/[id]';
import NewEventScreen from '../../app/event/new';
import { eventDateFromYMD } from '../../core/utils/date';
import { answerAlert, answerWrites, cover, erase, failNextWrite, holdWrites, left, pickOn, refocus, renderApp, resetApp, restoreApp, retryLater, router, seed, setClock, setOnline, setParams, stored, storedUnder, tap, tryToLeave } from '../../test-utils/app';

let alert: jest.SpyInstance;
beforeEach(() => { resetApp(); setClock('2026-12-28 14:00'); alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });
afterEach(restoreApp);

/** 저장된 일정. 날짜는 견주기 쉽게 ISO 문자열로 바꾼다. */
const plain = (data: Record<string, unknown>) => ({ ...data, date: (data.date as { toDate: () => Date }).toDate().toISOString() });
const events = () => storedUnder('calendarEvents/').map(([, data]) => plain(data));
const type = (testID: string, text: string) => fireEvent.changeText(screen.getByTestId(testID), text);
const toggle = (testID: string, on = true) => fireEvent(screen.getByTestId(testID), 'valueChange', on);
const isOn = (testID: string) => screen.getByTestId(testID).props.value;
const label = (testID: string) => screen.getByTestId(testID).props.accessibilityLabel;

describe('새 일정', () => {
  it('[BR-11] 새벽에 열어도 처음 날짜는 오늘(한국 날짜)이고, 유형은 데이트다', async () => {
    setClock('2026-12-28 05:00');
    await renderApp(<NewEventScreen />);
    expect(label('input-event-date')).toBe('날짜 12월 28일 월요일, 오늘');
    expect(screen.getByTestId('chip-type-date').props.accessibilityState.selected).toBe(true);
    expect(label('input-event-time')).toBe('시간 하루 종일');
  });

  it('[BR-11][regression] 고른 날짜와 시각 그대로 저장한다', async () => {
    await renderApp(<NewEventScreen />);
    await type('input-event-title', ' 저녁 약속 ');
    await tap('input-event-date'); await pickOn('picker-day', 2026, 12, 30);
    expect(label('input-event-date')).toBe('날짜 12월 30일 수요일, 2일 뒤');
    await tap('input-event-time');
    expect(label('input-event-time')).toBe('시간 저녁 7:00');
    await pickOn('picker-time', 2026, 1, 1, 18, 30);
    await type('input-event-place', '성수동');
    await tap('btn-event-save');
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(events()).toEqual([expect.objectContaining({ title: '저녁 약속', type: 'date', date: '2026-12-30T00:00:00.000Z', time: '18:30', placeName: '성수동', createdBy: 'u1', coupleId: 'c1' })]);
  });

  it('[BR-12][regression] 두 번 눌러도, 실패한 뒤 다시 눌러도 일정은 하나다', async () => {
    await renderApp(<NewEventScreen />);
    await type('input-event-title', '저녁');
    failNextWrite();
    await tap('btn-event-save', 2);
    expect(await screen.findByTestId('save-failed')).toBeTruthy();
    expect(screen.getByTestId('input-event-title').props.value).toBe('저녁');
    await tap('btn-event-save', 2);
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(events()).toHaveLength(1);
  });

  it('[BR-12][regression] 저장됐는데 답만 받지 못해 다시 눌러도, 그사이 상대가 붙인 사진을 떼지 않는다', async () => {
    await renderApp(<NewEventScreen />);
    await type('input-event-title', '저녁');
    await type('input-event-memo', '예약 확인');
    holdWrites();
    await tap('btn-event-save');
    await setOnline(false);
    expect(screen.getByTestId('save-failed')).toBeTruthy();
    await setOnline(true);
    await answerWrites(true);
    holdWrites(false);
    const [[path, made]] = storedUnder('calendarEvents/') as [[string, Record<string, unknown>]];
    await act(async () => { seed(path, { ...made, photoIds: ['p1'], coverPhotoId: 'p1' }); });
    await type('input-event-memo', '');
    await tap('btn-event-save');
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(events()).toEqual([expect.objectContaining({ title: '저녁', photoIds: ['p1'], coverPhotoId: 'p1', createdBy: 'u1' })]);
    expect(stored(path)!.memo).not.toBe('예약 확인');
  });

  it('[BR-12][regression] 못 했다고 한 저장을 SDK 가 뒤늦게 다시 해도, 그사이 고쳐 새로 저장한 것을 옛 글로 덮지 않는다', async () => {
    await renderApp(<NewEventScreen />);
    await type('input-event-title', '저녁');
    const again = retryLater();
    await tap('btn-event-save');
    await setOnline(false);
    expect(screen.getByTestId('save-failed')).toBeTruthy();
    await setOnline(true);
    await type('input-event-title', '늦은 저녁');
    await tap('btn-event-save');
    await again();
    expect(events()).toEqual([expect.objectContaining({ title: '늦은 저녁' })]);
  });

  it('[regression] 인터넷이 끊겨 있으면 저장이 멈춰 있지 않고 바로 알린다', async () => {
    await renderApp(<NewEventScreen />);
    await type('input-event-title', '저녁');
    await setOnline(false);
    await tap('btn-event-save');
    expect(await screen.findByTestId('save-failed')).toBeTruthy();
    expect(screen.getByTestId('btn-event-save').props.accessibilityState.busy).toBe(false);
    expect(router.back).not.toHaveBeenCalled();
  });

  it('[regression] 저장하는 사이 알림을 눌러 다른 화면이 위에 열렸으면, 그 화면을 닫지 않고 돌아왔을 때 이 화면을 닫는다', async () => {
    await renderApp(<NewEventScreen />);
    await type('input-event-title', '저녁');
    holdWrites();
    await tap('btn-event-save');
    cover();
    await answerWrites(true);
    expect(router.back).not.toHaveBeenCalled();
    await refocus();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('제목이 비면 저장할 수 없다', async () => {
    await renderApp(<NewEventScreen />);
    await type('input-event-title', '   ');
    await tap('btn-event-save');
    expect(events()).toEqual([]);
    expect(screen.getByTestId('btn-event-save').props.accessibilityState.disabled).toBe(true);
  });

  it('캘린더에서 고른 날과 투표 결과의 제목을 채워 연다', async () => {
    setParams({ day: '2027-01-15', type: 'exercise', title: '클라이밍' });
    await renderApp(<NewEventScreen />);
    expect(screen.getByTestId('input-event-title').props.value).toBe('클라이밍');
    expect(label('input-event-date')).toContain('2027년 1월 15일 금요일');
    expect(screen.getByTestId('chip-type-exercise').props.accessibilityState.selected).toBe(true);
    expect(await tryToLeave()).toBe(true); // 채워 둔 그대로면 묻지 않는다
  });

  it('쓰던 내용이 있으면 버릴지 묻고, 저장한 뒤에는 묻지 않는다', async () => {
    await renderApp(<NewEventScreen />);
    await type('input-event-title', '저녁');
    expect(await tryToLeave()).toBe(false);
    expect(alert.mock.calls.at(-1)![0]).toBe('쓰던 내용을 버릴까요?');
    await answerAlert(alert, '버리기');
    expect(left()).toBe(true);
    await tap('btn-event-save');
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(await tryToLeave()).toBe(true);
  });
});

describe('[BR-14] 알림', () => {
  it('기본은 꺼져 있고, 시각을 정해야 1시간 전 알림이 나온다. 시각을 지우면 함께 꺼진다', async () => {
    setParams({ day: '2026-12-30' });
    await renderApp(<NewEventScreen />);
    await type('input-event-title', '저녁');
    expect(isOn('toggle-dayBefore')).toBe(false);
    expect(screen.queryByTestId('toggle-hourBefore')).toBeNull();
    await tap('input-event-time');
    await toggle('toggle-dayBefore'); await toggle('toggle-hourBefore');
    await tap('btn-event-time-clear');
    expect(screen.queryByTestId('toggle-hourBefore')).toBeNull();
    await tap('btn-event-save');
    await waitFor(() => expect(events()).toEqual([expect.objectContaining({ time: null, reminders: ['dayBefore'] })]));
  });

  it('이미 지난 때의 알림은 고를 수 없다', async () => {
    await renderApp(<NewEventScreen />); // 오늘
    expect(screen.queryByTestId('toggle-dayBefore')).toBeNull();
    await tap('input-event-time'); // 저녁 7시
    expect(screen.getByTestId('toggle-hourBefore')).toBeTruthy();
    await pickOn('picker-time', 2026, 1, 1, 14, 30);
    expect(screen.queryByTestId('toggle-hourBefore')).toBeNull();
  });

  it('권한이 없으면 값은 남기고 설정으로 가는 길을 보여 준다', async () => {
    const denied = { granted: false, canAskAgain: true, status: 'undetermined' };
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue(denied);
    (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ ...denied, status: 'denied', canAskAgain: false });
    setParams({ day: '2026-12-30' });
    await renderApp(<NewEventScreen />);
    expect(screen.queryByTestId('reminder-blocked')).toBeNull();
    await toggle('toggle-dayBefore');
    expect(await screen.findByText('이 휴대폰은 알림이 꺼져 있어요')).toBeTruthy();
    expect(isOn('toggle-dayBefore')).toBe(true);
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true, canAskAgain: true, status: 'granted' });
  });
});

describe('일정 고치기', () => {
  const EVENT = {
    coupleId: 'c1', type: 'general', title: '전시회', date: eventDateFromYMD('2026-12-30'), time: '19:00', reminders: ['hourBefore'], placeName: '성수동', memo: '표 챙기기',
    photoIds: ['p1', 'p2'], createdBy: 'u2', createdAt: new Date(0), updatedAt: new Date(0),
  };
  beforeEach(() => { seed('calendarEvents/e1', EVENT); setParams({ id: 'e1' }); });

  it('[BR-11][regression] 저장된 날을 그대로 보여 주고, 바꾼 칸만 저장한다', async () => {
    await renderApp(<EditEventScreen />);
    expect(label('input-event-date')).toContain('12월 30일 수요일');
    await tap('input-event-date'); await pickOn('picker-day', 2026, 12, 31);
    // 쓰는 사이에 상대가 제목을 고쳤다.
    await act(async () => { seed('calendarEvents/e1', { ...EVENT, title: '사진전' }); });
    await tap('btn-event-save');
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(plain(stored('calendarEvents/e1')!)).toMatchObject({ title: '사진전', date: '2026-12-31T00:00:00.000Z', time: '19:00', placeName: '성수동', memo: '표 챙기기', reminders: ['hourBefore'] });
  });

  it('[BR-12][regression] 못 했다고 한 저장이 서버에는 닿았어도, 처음 값으로 되돌려 저장하면 되돌아간다', async () => {
    await renderApp(<EditEventScreen />);
    await type('input-event-title', '사진전');
    holdWrites();
    await tap('btn-event-save');
    await setOnline(false);
    expect(await screen.findByTestId('save-failed')).toBeTruthy();
    await setOnline(true); await answerWrites(true); // 놓아 준 저장이 뒤늦게 닿았다
    holdWrites(false);
    await type('input-event-title', '전시회');
    await tap('btn-event-save');
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(stored('calendarEvents/e1')!.title).toBe('전시회');
  });

  it('장소와 시각을 비우면 지워진다', async () => {
    await renderApp(<EditEventScreen />);
    await type('input-event-place', '');
    await tap('btn-event-time-clear');
    await tap('btn-event-save');
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(stored('calendarEvents/e1')).toMatchObject({ time: null, reminders: [] });
    expect(stored('calendarEvents/e1')!.placeName).not.toBe('성수동');
  });

  it('지울 때 함께 지워질 사진 수를 알리고, 지우면 상세까지 닫는다', async () => {
    await renderApp(<EditEventScreen />);
    await tap('btn-event-delete');
    expect(alert.mock.calls.at(-1)!.slice(0, 2)).toEqual(['이 일정을 지울까요?', '사진 2장도 함께 지워져요']);
    await answerAlert(alert, '지우기');
    await waitFor(() => expect(router.dismiss).toHaveBeenCalledWith(2));
    expect(stored('calendarEvents/e1')).toBeUndefined();
    expect(screen.queryByText(/지웠어요/)).toBeNull();
  });

  it('고치는 사이에 상대가 지우면 알려 준다', async () => {
    await renderApp(<EditEventScreen />);
    await erase('calendarEvents/e1');
    expect(await screen.findByText('지우가 이 일정을 지웠어요')).toBeTruthy();
    expect(screen.queryByTestId('btn-event-save')).toBeNull();
  });
});
