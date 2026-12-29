import '../../test-utils/mocks';

import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { Alert, Dimensions, FlatList, Linking, Platform } from 'react-native';

import EventDetailScreen from '../../app/event/[id]';
import { handPhotos } from '../../components/event/useEventUploads';
import { choosePhotos } from '../../core/photos/pick';
import { eventDateFromYMD } from '../../core/utils/date';
import { answerAlert, erase, failReads, holdReads, renderApp, resetApp, restoreApp, router, seed, setClock, setParams, settle, stored, storedUnder, tap } from '../../test-utils/app';

jest.mock('../../core/photos/pick', () => ({ ...jest.requireActual('../../core/photos/pick'), choosePhotos: jest.fn() }));
jest.mock('expo-image-picker', () => ({}));

const THUMB = 'data:image/jpeg;base64,VEg=';
const event = (patch: Record<string, unknown> = {}) => ({
  coupleId: 'c1', type: 'date', title: '성수 데이트', date: eventDateFromYMD('2026-12-24'), time: '19:00', reminders: [], photoIds: [], createdBy: 'u2',
  createdAt: new Date('2026-12-01T00:00:00Z'), updatedAt: new Date('2026-12-01T00:00:00Z'), ...patch,
});
const photo = (id: string, by: string | null = 'u2') => seed(`photos/${id}`, { id, coupleId: 'c1', eventId: 'e1', originalUrl: `data:image/jpeg;base64,${id}`, thumbUrl: THUMB, uploadedBy: by, createdAt: new Date('2026-12-24T12:00:00Z') });
const open = async (patch?: Record<string, unknown>) => { seed('calendarEvents/e1', event(patch)); await renderApp(<EventDetailScreen />); };

let alert: jest.SpyInstance;
const auth = require('../../core/config/firebase').auth;
beforeEach(() => {
  resetApp(); setClock('2026-12-28 14:00'); setParams({ id: 'e1' }); auth.currentUser = { uid: 'u1' }; handPhotos('', []);
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(restoreApp);

describe('일정 상세', () => {
  it('[BR-13] 날짜와 시각, 장소와 만든 사람을 보여 준다', async () => {
    await open({ placeName: '성수동', memo: '표 챙기기' });
    expect(screen.getByText('12월 24일 목요일 · 저녁 7:00')).toBeTruthy();
    expect(screen.queryByTestId('event-left')).toBeNull(); // 지난 일정
    expect(screen.getByText('지우가 만든 일정')).toBeTruthy();
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await tap('btn-event-place');
    expect(openURL).toHaveBeenCalledWith(`https://maps.apple.com/?q=${encodeURIComponent('성수동')}`);
  });

  it('[regression] Android 에서 지도 앱이 없으면 아무 일도 없는 대신 알려 준다', async () => {
    const android = jest.replaceProperty(Platform, 'OS', 'android');
    await open({ placeName: '성수동' });
    const openURL = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No Activity found to handle Intent'));
    await tap('btn-event-place');
    expect(openURL).toHaveBeenCalledWith(`geo:0,0?q=${encodeURIComponent('성수동')}`);
    expect(alert.mock.calls[0]?.[0]).toBe('지도 앱을 열지 못했어요');
    android.restore();
  });

  it('시각이 없으면 날짜만, 다가오는 일정은 며칠 남았는지와 알림을 적는다', async () => {
    await open({ date: eventDateFromYMD('2026-12-31'), time: null, reminders: ['dayBefore', 'hourBefore'] });
    expect(screen.getByText('12월 31일 목요일')).toBeTruthy();
    expect(screen.getByTestId('event-left')).toHaveTextContent('3일 뒤');
    expect(screen.getByText('전날 저녁 9시에 알림')).toBeTruthy(); // 시각이 없으면 1시간 전 알림은 없다
  });

  it('[regression] 지워진 일정이면 빈 화면이 아니라 돌아갈 길을 보여 준다', async () => {
    await renderApp(<EventDetailScreen />);
    expect(screen.getByText('지워진 일정이에요')).toBeTruthy();
    await fireEvent.press(screen.getByText('뒤로'));
    expect(router.back).toHaveBeenCalled();
  });

  it('보는 사이에 지워져도 알려 준다', async () => {
    await open();
    await erase('calendarEvents/e1');
    expect(screen.getByText('지워진 일정이에요')).toBeTruthy();
  });

  it('읽지 못하면 지워졌다고 하지 않고 다시 읽을 수 있다', async () => {
    seed('calendarEvents/e1', event());
    const recover = failReads('calendarEvents/e1');
    await renderApp(<EventDetailScreen />);
    expect(screen.queryByText('지워진 일정이에요')).toBeNull();
    recover();
    await tap('load-failed-retry');
    expect(screen.getByText('성수 데이트')).toBeTruthy();
  });
});

describe('일정 사진', () => {
  it('[BR-15] 대표 사진이 맨 앞에 오고, 보기에서 대표를 바꾸면 달력도 따라간다', async () => {
    ['p1', 'p2', 'p3'].forEach(id => photo(id));
    await open({ photoIds: ['p1', 'p2', 'p3'] });
    const order = () => screen.getAllByTestId(/^event-photo-/).map(n => n.props.testID.replace('event-photo-', ''));
    expect(order()).toEqual(['p3', 'p1', 'p2']); // 정하지 않으면 마지막 사진
    expect(screen.getByTestId('event-cover-count')).toHaveTextContent('1 / 3');
    await tap('event-photo-p2');
    await tap('btn-viewer-cover');
    await waitFor(() => expect(stored('calendarEvents/e1')!.coverPhotoId).toBe('p2'));
    expect(order()).toEqual(['p2', 'p1', 'p3']);
  });

  it('[regression] 큰 사진의 끝 장을 보는 사이에 그 사진이 지워지면 남은 끝 장으로 옮긴다', async () => {
    ['p1', 'p2', 'p3'].forEach(id => photo(id));
    await open({ photoIds: ['p1', 'p2', 'p3'] });
    const { width } = Dimensions.get('window');
    await fireEvent.scroll(screen.getByTestId('event-cover'), { nativeEvent: { contentOffset: { x: width * 2, y: 0 } } });
    expect(screen.getByTestId('event-cover-count')).toHaveTextContent('3 / 3');
    const toOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    await erase('photos/p2');
    expect(screen.getByTestId('event-cover-count')).toHaveTextContent('2 / 2');
    expect(toOffset).toHaveBeenLastCalledWith({ offset: width, animated: false });
  });

  it('고른 사진이 올리는 중으로 먼저 나오고, 다 올리면 사진으로 바뀐다', async () => {
    (choosePhotos as jest.Mock).mockResolvedValue([{ uri: 'file:///a.jpg', width: 100, height: 100 }, { uri: 'file:///b.jpg', width: 100, height: 100 }]);
    await open();
    await tap('btn-first-photo');
    expect(choosePhotos).toHaveBeenCalledWith(20);
    await waitFor(() => expect(screen.getAllByTestId(/^event-photo-/)).toHaveLength(2));
    expect(screen.queryAllByTestId(/^pending-/)).toHaveLength(0);
    expect(stored('calendarEvents/e1')!.photoIds).toHaveLength(2);
    expect(storedUnder('photos/').map(([, p]) => p.uploadedBy)).toEqual(['u1', 'u1']);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1); // 두 장이어도 끝났을 때 한 번만 울린다
  });

  it('[BR-7] 올리지 못하면 그 칸에서 다시 올리고, 같은 ID를 써서 두 장이 되지 않는다', async () => {
    (choosePhotos as jest.Mock).mockResolvedValue([{ uri: 'file:///a.jpg', width: 100, height: 100 }]);
    await open({ photoIds: [] });
    auth.currentUser = null; // 올리기가 실패하게 한다
    await tap('btn-first-photo');
    const id = (await screen.findByTestId(/^pending-retry-/)).props.testID.replace('pending-retry-', '');
    auth.currentUser = { uid: 'u1' };
    await tap(`pending-retry-${id}`);
    await waitFor(() => expect(stored('calendarEvents/e1')!.photoIds).toEqual([id]));
    expect(screen.queryByTestId(`pending-${id}`)).toBeNull();
  });

  it('올리지 못한 사진은 치울 수 있다', async () => {
    (choosePhotos as jest.Mock).mockResolvedValue([{ uri: 'file:///a.jpg', width: 100, height: 100 }]);
    await open();
    auth.currentUser = null;
    await tap('btn-first-photo');
    const drop = await screen.findByTestId(/^pending-drop-/);
    await tap(drop.props.testID);
    expect(screen.queryAllByTestId(/^pending-/)).toHaveLength(0);
    expect(screen.getByTestId('btn-first-photo')).toBeTruthy();
  });

  it('캘린더에서 넘겨받은 사진을 열리자마자 올린다', async () => {
    handPhotos('e1', [{ uri: 'file:///a.jpg', width: 100, height: 100 }]);
    await open();
    await waitFor(() => expect(stored('calendarEvents/e1')!.photoIds).toHaveLength(1));
  });

  it('상세를 떠난 뒤 실패하면 창으로 알리고 그 일정으로 데려간다', async () => {
    let fail = (_: Error) => {};
    const { manipulateAsync } = require('expo-image-manipulator');
    manipulateAsync.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    (choosePhotos as jest.Mock).mockResolvedValue([{ uri: 'file:///a.jpg', width: 100, height: 100 }]);
    await open();
    await tap('btn-first-photo');
    await waitFor(() => expect(manipulateAsync).toHaveBeenCalled());
    await act(async () => { screen.unmount(); });
    await act(async () => { fail(new Error('읽을 수 없는 사진')); });
    await waitFor(() => expect(alert).toHaveBeenCalledWith('사진을 올리지 못했어요', '성수 데이트', expect.anything()));
    await answerAlert(alert, '다시 올리기');
    expect(router.push).toHaveBeenCalledWith('/event/e1');
  });

  it('[regression] 떠난 뒤 여러 장이 실패해도 창은 한 번만 뜨고, 다시 올리기를 누르면 그 사진들을 이어 올린다', async () => {
    let fail = (_: Error) => {};
    const { manipulateAsync } = require('expo-image-manipulator');
    manipulateAsync.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    (choosePhotos as jest.Mock).mockResolvedValue(['a', 'b', 'c'].map(name => ({ uri: `file:///${name}.jpg`, width: 100, height: 100 })));
    await open();
    await tap('btn-first-photo');
    await waitFor(() => expect(manipulateAsync).toHaveBeenCalled());
    await act(async () => { screen.unmount(); });
    auth.currentUser = null; // 나머지 두 장도 실패한다
    await act(async () => { fail(new Error('끊김')); });
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls.map(([title]) => title)).toEqual(['사진 3장을 올리지 못했어요']);
    auth.currentUser = { uid: 'u1' };
    await answerAlert(alert, '다시 올리기');
    await renderApp(<EventDetailScreen />);
    await waitFor(() => expect(stored('calendarEvents/e1')!.photoIds).toHaveLength(3));
  });

  it('[regression] 올리는 사이 일정이 지워졌으면 떠난 사람에게 알리지 않는다', async () => {
    let done = (_: unknown) => {};
    const { manipulateAsync } = require('expo-image-manipulator');
    manipulateAsync.mockImplementationOnce(() => new Promise(resolve => { done = resolve; }));
    (choosePhotos as jest.Mock).mockResolvedValue([{ uri: 'file:///a.jpg', width: 100, height: 100 }]);
    await open();
    await tap('btn-first-photo');
    await waitFor(() => expect(manipulateAsync).toHaveBeenCalled());
    await act(async () => { screen.unmount(); });
    await erase('calendarEvents/e1');
    await act(async () => { done({ uri: 'file:///out.jpg', base64: 'QUJD', width: 100, height: 100 }); });
    await settle();
    expect(alert).not.toHaveBeenCalled();
    expect(storedUnder('photos/')).toHaveLength(0);
  });

  it('[BR-5] 스무 장이면 넣기 칸이 사라진다', async () => {
    const ids = Array.from({ length: 20 }, (_, i) => `p${i}`);
    ids.forEach(id => photo(id));
    await open({ photoIds: ids });
    expect(screen.getByTestId('photos-full')).toHaveTextContent('20장을 다 채웠어요');
    expect(screen.queryByTestId('btn-add-photo')).toBeNull();
  });
});

describe('처음으로 남기기 [BR-FM9]', () => {
  const COVER = 'fsphoto:c1/big';
  const withCover = () => {
    seed('photos/p1', { id: 'p1', coupleId: 'c1', eventId: 'e1', originalUrl: COVER, thumbUrl: THUMB, uploadedBy: 'u2', createdAt: new Date('2026-12-24T12:00:00Z') });
    seed('couples/c1/photoData/big', { data: 'QUJD', width: 4, height: 3, uploadedBy: 'u2' });
    return open({ photoIds: ['p1'] });
  };

  it('지난 일정의 제목·날짜·대표 사진을 채워 주고, 사진은 베껴서 남긴다', async () => {
    await withCover();
    await tap('btn-first-moment');
    expect(screen.getByTestId('input-title').props.value).toBe('성수 데이트');
    expect(screen.getByLabelText('날짜 12월 24일 목요일')).toBeTruthy();
    expect(screen.getByLabelText('사진 바꾸기')).toBeTruthy();
    await tap('btn-save', 2);
    expect(await screen.findByText('처음 한 것들에 남겼어요')).toBeTruthy();
    const [[, moment]] = storedUnder('firstMoments/') as [[string, { photoUrl: string }]];
    expect(moment).toMatchObject({ title: '성수 데이트', date: '2026-12-24', eventId: 'e1', addedBy: 'u1' });
    expect(moment.photoUrl).not.toBe(COVER);
    expect(storedUnder('couples/c1/photoData/')).toHaveLength(2);
    expect(storedUnder('couples/c1/album/')).toEqual([]); // 일정 사진이 이미 우리 탭에 있다
    await tap('btn-first-moment');
    expect(router.push).toHaveBeenCalledWith('/(features)/first-moments');
  });

  it('[regression] 자판이 떠 있어도 저장을 한 번에 누를 수 있다', async () => {
    await withCover();
    await tap('btn-first-moment');
    await fireEvent.changeText(screen.getByTestId('input-title'), '첫 성수');
    await tap('btn-save');
    await waitFor(() => expect(storedUnder('firstMoments/')).toHaveLength(1));
  });

  it('[regression] 사진이 아직 오지 않았으면 기다렸다가 나온다. 사진 없이 열리지 않는다', async () => {
    const { onSnapshot } = require('../../__mocks__/firebase') as { onSnapshot: jest.Mock };
    const real = onSnapshot.getMockImplementation()!;
    let deliver = () => {};
    onSnapshot.mockImplementation((ref: { __collection?: string }, ...args: unknown[]) => {
      if (ref.__collection !== 'photos') return real(ref, ...args);
      deliver = () => { real(ref, ...args); };
      return () => {};
    });
    await withCover();
    expect(screen.queryByTestId('btn-first-moment')).toBeNull();
    await act(async () => deliver());
    await tap('btn-first-moment');
    expect(screen.getByLabelText('사진 바꾸기')).toBeTruthy();
  });

  it('[regression] 쓰는 사이 첫 사진이 올라와도 폼과 쓰던 글이 그대로다', async () => {
    await open();
    await tap('btn-first-moment');
    await fireEvent.changeText(screen.getByTestId('input-title'), '우리의 첫 성수');
    await fireEvent.changeText(screen.getByTestId('input-memo'), '비가 와서 카페에만 있었다');
    const answer = holdReads('eventId'); // 사진 목록은 조금 뒤에 온다
    await act(async () => { photo('p1'); seed('calendarEvents/e1', event({ photoIds: ['p1'] })); });
    await answer();
    await tap('btn-save');
    expect(await screen.findByText('처음 한 것들에 남겼어요')).toBeTruthy();
    expect(storedUnder('firstMoments/').map(([, m]) => [m.title, m.memo])).toEqual([['우리의 첫 성수', '비가 와서 카페에만 있었다']]);
  });

  it('[regression] 상대가 같은 일정에서 먼저 남겼으면 둘이 되지 않고 알려 준다', async () => {
    await withCover();
    await tap('btn-first-moment');
    // 저장하는 사이 상대의 것이 먼저 닿았다. 이 화면은 아직 모른다.
    const { runTransaction } = require('../../__mocks__/firebase') as { runTransaction: jest.Mock };
    const real = runTransaction.getMockImplementation()!;
    runTransaction.mockImplementationOnce(async (...args: unknown[]) => {
      seed('firstMoments/e1', { coupleId: 'c1', addedBy: 'u2', title: '우리 첫 성수', date: '2026-12-24', memo: null, photoUrl: null, thumb: null, eventId: 'e1', createdAt: new Date() });
      return real(...args);
    });
    await tap('btn-save');
    expect(await screen.findByText('상대가 먼저 남겼어요')).toBeTruthy();
    expect(storedUnder('firstMoments/').map(([, m]) => m.title)).toEqual(['우리 첫 성수']);
  });

  it('다가오는 일정과, 기능을 꺼 둔 커플에게는 나오지 않는다', async () => {
    await open({ date: eventDateFromYMD('2026-12-31') });
    expect(screen.queryByTestId('btn-first-moment')).toBeNull();
    seed('featureSettings/c1_first-moments', { coupleId: 'c1', featureId: 'first-moments', enabled: false });
    await act(async () => { seed('calendarEvents/e1', event()); });
    expect(screen.queryByTestId('btn-first-moment')).toBeNull();
  });
});
