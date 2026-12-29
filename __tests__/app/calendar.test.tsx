import '../../test-utils/mocks';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import CalendarScreen from '../../app/(tabs)/calendar';
import { clearPhotoCache } from '../../core/photos';
import { closePhotoFiles, settlePhotoFiles } from '../../core/photos/files';
import { pickPhotos } from '../../core/photos/pick';
import { eventDateFromYMD } from '../../core/utils/date';
import { comeBack, failReads, refocus, renderApp, resetApp, restoreApp, router, seed, setClock, tap } from '../../test-utils/app';

jest.mock('../../core/photos/pick', () => ({ ...jest.requireActual('../../core/photos/pick'), pickPhotos: jest.fn() }));
jest.mock('expo-image-picker', () => ({}));

const THUMB = 'data:image/jpeg;base64,VEg=';
let made = 0;
const event = (day: string, title: string, patch: Record<string, unknown> = {}) => {
  const id = `e${++made}`;
  seed(`calendarEvents/${id}`, {
    coupleId: 'c1', type: 'date', title, date: eventDateFromYMD(day), time: null, reminders: [], photoIds: [], createdBy: 'u2',
    createdAt: new Date('2026-12-01T00:00:00Z'), updatedAt: new Date('2026-12-01T00:00:00Z'), ...patch,
  });
  return id;
};
const rows = () => screen.queryAllByTestId(/^event-e\d+$/).map(n => n.props.accessibilityLabel as string);

beforeEach(async () => { made = 0; clearPhotoCache(); resetApp(); setClock('2026-12-28 14:00'); await AsyncStorage.clear(); });
afterEach(restoreApp);

describe('날짜', () => {
  it('[BR-11][regression] 새벽에 열어도 오늘(한국 날짜)이 골라져 있다', async () => {
    setClock('2026-12-28 05:00');
    event('2026-12-27', '어제 일정'); event('2026-12-28', '오늘 일정');
    await renderApp(<CalendarScreen />);
    expect(screen.getByTestId('picked-day')).toHaveTextContent('12월 28일 월요일 오늘');
    expect(rows()).toEqual(['데이트, 오늘 일정, 하루 종일']);
  });

  it('[BR-11][regression] 월 보기에는 첫날과 말일의 일정이 모두 나온다', async () => {
    event('2026-12-01', '첫날'); event('2026-12-31', '말일'); event('2026-11-30', '지난달'); event('2027-01-01', '새해');
    await renderApp(<CalendarScreen />);
    expect(screen.getByTestId('chip-all')).toHaveTextContent('전체 2');
    await tap('day-2026-12-31');
    expect(rows()).toEqual(['데이트, 말일, 하루 종일']);
    await tap('day-2026-12-01');
    expect(rows()).toEqual(['데이트, 첫날, 하루 종일']);
  });

  it('[BR-11][regression] 주 보기에는 토요일 일정이 나오고, 한 번에 7일씩 움직인다', async () => {
    event('2027-01-02', '토요일'); event('2026-12-30', '수요일');
    await renderApp(<CalendarScreen />);
    await tap('mode-week');
    expect(screen.getByText('12.27 – 1.2')).toBeTruthy();
    expect(within(screen.getByTestId('week-2027-01-02')).getByText('토요일')).toBeTruthy();
    expect(within(screen.getByTestId('week-2026-12-30')).getByText('수요일')).toBeTruthy();
    await tap('btn-next');
    expect(screen.getByText('1.3 – 1.9')).toBeTruthy();
    await tap('btn-prev'); await tap('btn-prev');
    expect(screen.getByText('12.20 – 12.26')).toBeTruthy();
    await tap('btn-go-today');
    expect(screen.getByText('12.27 – 1.2')).toBeTruthy();
    expect(screen.queryByTestId('btn-go-today')).toBeNull();
  });

  it('[regression] 켜 둔 채 자정을 넘기면 새 오늘로 옮겨 간다', async () => {
    event('2026-12-29', '내일 일정');
    setClock('2026-12-28 23:50');
    await renderApp(<CalendarScreen />);
    expect(rows()).toEqual([]);
    setClock('2026-12-29 00:10');
    await comeBack();
    expect(screen.getByTestId('picked-day')).toHaveTextContent('12월 29일 화요일 오늘');
    expect(rows()).toEqual(['데이트, 내일 일정, 하루 종일']);
  });

  it('다른 해의 달에는 연도를 붙인다', async () => {
    await renderApp(<CalendarScreen />);
    expect(screen.getByText('12월')).toBeTruthy();
    await tap('btn-next');
    expect(screen.getByText('2027년 1월')).toBeTruthy();
  });
});

describe('[BR-16] 달력 칸', () => {
  it('일정이 있으면 점, 사진이 있으면 대표 사진이 칸을 채운다', async () => {
    seed('photos/p1', { coupleId: 'c1', thumbUrl: 'data:image/jpeg;base64,MQ==' }); seed('photos/p2', { coupleId: 'c1', thumbUrl: THUMB });
    event('2026-12-24', '데이트', { photoIds: ['p1', 'p2'] }); event('2026-12-26', '약속');
    await renderApp(<CalendarScreen />);
    await waitFor(() => expect(screen.getByTestId('day-2026-12-24-photo').props.source).toEqual({ uri: THUMB }));
    expect(screen.getByTestId('day-2026-12-26-dot')).toBeTruthy();
    expect(screen.queryByTestId('day-2026-12-26-photo')).toBeNull();
    expect(screen.getByTestId('day-2026-12-24').props.accessibilityLabel).toBe('12월 24일 목요일, 일정 1개, 사진 있음');
    expect(screen.queryByTestId('day-2026-12-25-dot')).toBeNull();
  });

  it('한 번 본 칸의 사진은 앱을 다시 켜도 서버에서 다시 읽지 않는다', async () => {
    const { getDoc } = require('../../__mocks__/firebase') as { getDoc: jest.Mock };
    const asked = () => getDoc.mock.calls.filter(([ref]) => (ref as { path: string }).path === 'photos/p1').length;
    /** 앱을 켠다: 메모리는 비고 휴대폰의 파일만 남아 있다 */
    const launch = () => { clearPhotoCache(); closePhotoFiles(); settlePhotoFiles({ uid: 'u1', coupleId: 'c1' }); };
    const shown = () => waitFor(() => expect(screen.getByTestId('day-2026-12-24-photo').props.source).toEqual({ uri: THUMB }));
    seed('photos/p1', { coupleId: 'c1', thumbUrl: THUMB });
    event('2026-12-24', '데이트', { photoIds: ['p1'] });
    launch();
    try {
      await renderApp(<CalendarScreen />);
      await shown();
      expect(asked()).toBe(1);
      await screen.rerender(<></>);
      launch();
      await renderApp(<CalendarScreen />);
      await shown();
      expect(asked()).toBe(1);
    } finally { settlePhotoFiles(null); closePhotoFiles(); }
  });

  it('[regression] 고른 날의 테두리가 사라질 때 두께를 0 으로 적는다. 빼기만 하면 Android 에서 그 칸이 사진과 숫자까지 비어 버린다', async () => {
    seed('photos/p1', { coupleId: 'c1', thumbUrl: THUMB });
    event('2026-12-24', '데이트', { photoIds: ['p1'] });
    await renderApp(<CalendarScreen />);
    await waitFor(() => expect(screen.getByTestId('day-2026-12-24-photo')).toBeTruthy());
    const border = () => StyleSheet.flatten(screen.getByTestId('day-2026-12-24-box').props.style).borderWidth;
    await tap('day-2026-12-24');
    expect(border()).toBe(2);
    await tap('day-2026-12-25');
    expect(border()).toBe(0);
  });

  it('고른 날을 다시 누르면 그 달의 목록이 나온다', async () => {
    event('2026-12-24', '이브', { time: '19:00' }); event('2026-12-30', '전시회', { placeName: '성수동' });
    await renderApp(<CalendarScreen />);
    await tap('day-2026-12-28');
    expect(rows()).toEqual(['데이트, 이브, 24일 목요일 · 저녁 7:00', '데이트, 전시회, 30일 수요일 · 하루 종일 · 성수동']);
  });

  it('다른 달로 가면 그 달의 목록이, 이달로 돌아오면 오늘이 나온다', async () => {
    event('2027-01-10', '새해 여행');
    await renderApp(<CalendarScreen />);
    await tap('btn-next');
    expect(rows()).toEqual(['데이트, 새해 여행, 10일 일요일 · 하루 종일']);
    await tap('btn-prev');
    expect(screen.getByTestId('picked-day')).toHaveTextContent('12월 28일 월요일 오늘');
    await tap('btn-prev');
    expect(screen.getByTestId('month-empty')).toHaveTextContent('11월에는 없어요');
  });
});

describe('목록', () => {
  it('데이트가 아니면 만든 사람을 붙이고, 사진 없는 지난 일정에서 바로 사진을 올린다', async () => {
    const run = event('2026-12-26', '러닝', { type: 'exercise', createdBy: 'u1' });
    event('2026-12-30', '전시회');
    await renderApp(<CalendarScreen />);
    await tap('day-2026-12-26');
    expect(rows()).toEqual(['운동, 러닝, 하루 종일, 민서 일정']);
    (pickPhotos as jest.Mock).mockResolvedValue([{ uri: 'file:///a.jpg', width: 1, height: 1 }]);
    await tap(`event-${run}-photo`);
    expect(pickPhotos).toHaveBeenCalledWith({ limit: 20 });
    expect(router.push).toHaveBeenCalledWith(`/event/${run}`);
    await tap('day-2026-12-30');
    expect(screen.queryByTestId(/-photo$/)).toBeNull(); // 앞으로 올 일정
  });

  it('빈 날에서는 그날의 일정을 잡고, 새 일정은 고른 날과 유형을 가져간다', async () => {
    await renderApp(<CalendarScreen />);
    await tap('day-2026-12-30');
    expect(screen.getByText('이 날은 비어 있어요')).toBeTruthy();
    await tap('btn-plan');
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/event/new', params: { day: '2026-12-30' } });
    await tap('chip-exercise');
    await tap('btn-new-event');
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/event/new', params: { day: '2026-12-28', type: 'exercise' } });
  });

  it('[BR-17] 유형을 고르면 횟수와 연속 기록이 나온다', async () => {
    ['2026-12-20', '2026-12-26', '2026-12-27', '2026-12-28'].forEach(day => event(day, `러닝 ${day}`, { type: 'exercise' }));
    event('2026-12-24', '이브');
    await renderApp(<CalendarScreen />);
    await tap('chip-exercise');
    expect(screen.getByTestId('kind-summary')).toHaveTextContent('이달 4번 · 연속 3일');
    expect(rows()).toHaveLength(4);
    await tap('chip-date');
    expect(screen.getByTestId('kind-summary')).toHaveTextContent('이달 1번');
    expect(rows()).toHaveLength(1);
  });

  it('[BR-17] 유형을 고른 채 빈 날을 누르면 그 유형으로 잡는다. 다른 일정이 있는 날을 비었다고 하지 않는다', async () => {
    event('2026-12-29', '저녁 약속');
    await renderApp(<CalendarScreen />);
    await tap('chip-exercise');
    await tap('day-2026-12-29');
    expect(screen.getByText('이 날 운동은 없어요')).toBeTruthy();
    await tap('mode-week');
    expect(screen.getByTestId('week-2026-12-29')).toHaveTextContent('운동은 없어요', { exact: false });
    await tap('week-2026-12-29');
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/event/new', params: { day: '2026-12-29', type: 'exercise' } });
  });

  it('[BR-18] 기념일은 그날 목록 맨 위에 나온다', async () => {
    await renderApp(<CalendarScreen />); // 사귄 날 2026-01-15
    await tap('btn-next');
    expect(within(screen.getByTestId('anniversary-row')).getByText('1주년')).toBeTruthy();
    await tap('day-2027-01-15');
    expect(within(screen.getByTestId('anniversary-row')).getByText('1주년')).toBeTruthy();
    await tap('day-2027-01-16');
    expect(screen.queryByTestId('anniversary-row')).toBeNull();
  });

  it('읽지 못하면 비었다고 하지 않고 다시 읽는다', async () => {
    event('2026-12-28', '오늘 일정');
    const recover = failReads('calendarEvents');
    await renderApp(<CalendarScreen />);
    expect(screen.getByTestId('load-failed')).toBeTruthy();
    expect(screen.queryByTestId('day-empty')).toBeNull();
    recover();
    await tap('load-failed-retry');
    expect(rows()).toEqual(['데이트, 오늘 일정, 하루 종일']);
  });
});

describe('[vote BR-14] 어디 갈까 한 줄', () => {
  const round = (choices: Record<string, string>) => seed('voteSessions/v1', { coupleId: 'c1', status: 'in_progress', choices, startedAt: new Date() });

  it('고르는 중이 아니면 들어가는 줄, 내 차례면 코랄 점, 골랐으면 기다리는 줄이다', async () => {
    await renderApp(<CalendarScreen />);
    expect(screen.getByTestId('vote-line').props.accessibilityLabel).toBe('어디 갈까, 함께 고르기');
    await act(async () => { round({ u2: 'a' }); });
    expect(screen.getByTestId('vote-line').props.accessibilityLabel).toBe('어디 갈까, 내 차례');
    expect(screen.getByTestId('vote-line-dot')).toBeTruthy();
    await act(async () => { round({ u1: 'a' }); });
    expect(screen.getByTestId('vote-line').props.accessibilityLabel).toBe('어디 갈까, 지우를 기다리는 중');
    expect(screen.queryByTestId('vote-line-dot')).toBeNull();
    await fireEvent.press(screen.getByTestId('vote-line'));
    expect(router.push).toHaveBeenCalledWith('/(features)/vote');
  });

  it('[vote BR-13] 내가 없는 사이 결과가 나왔으면 알리고, 보고 돌아오면 들어가는 줄로 바뀐다', async () => {
    seed('voteSessions/v1', { coupleId: 'c1', status: 'revealed', choices: { u1: 'a', u2: 'a' }, titles: { a: '방탈출' }, startedAt: new Date('2026-12-28T04:00:00Z'), revealedAt: new Date('2026-12-28T04:30:00Z') });
    await renderApp(<CalendarScreen />);
    expect(await screen.findByLabelText('어디 갈까, 결과가 나왔어요')).toBeTruthy();
    expect(screen.getByTestId('vote-line-dot')).toBeTruthy();
    await AsyncStorage.setItem('vote-seen:u1', 'v1');
    await refocus();
    expect(screen.getByTestId('vote-line').props.accessibilityLabel).toBe('어디 갈까, 함께 고르기');
    expect(screen.queryByTestId('vote-line-dot')).toBeNull();
  });

  it('기능을 끄면 나오지 않는다', async () => {
    seed('featureSettings/c1_date-decision', { coupleId: 'c1', featureId: 'date-decision', enabled: false });
    await renderApp(<CalendarScreen />);
    expect(screen.queryByTestId('vote-line')).toBeNull();
  });
});
