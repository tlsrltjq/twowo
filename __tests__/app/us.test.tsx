import '../../test-utils/mocks';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, screen, waitFor, within } from '@testing-library/react-native';
import { Alert } from 'react-native';

import UsScreen from '../../app/(tabs)/us';
import AlbumScreen from '../../app/album/[period]';
import { yearBefore } from '../../components/today/useLastYear';
import { answerAlert, failPages, failReads, holdReads, refocus, renderApp, resetApp, restoreApp, router, seed, setClock, setOnline, setParams, stored, storedUnder, tap } from '../../test-utils/app';

const photo = (id: string, date: string, more: object = {}) => seed(`couples/c1/album/${id}`, {
  date, source: 'food', sourceId: `food-${id}`, ref: `fsphoto:c1/${id}`, thumb: 'data:image/jpeg;base64,QUJD', by: 'u1', createdAt: new Date(`${date}T03:00:00Z`), ...more,
});
const off = (...ids: string[]) => ids.forEach(id => seed(`featureSettings/c1_${id}`, { coupleId: 'c1', featureId: id, enabled: false }));
const rowIds = () => screen.queryAllByTestId(/^record-[a-z-]+$/).map(n => n.props.testID.slice(7)).filter((id: string) => !id.endsWith('-dot'));
const count = () => require('../../__mocks__/firebase').getCountFromServer as jest.Mock;

beforeEach(async () => { resetApp(); setClock('2026-12-28 21:00'); await AsyncStorage.clear(); });
afterEach(restoreApp);

describe('쌓는 기록', () => {
  it('두 사람의 이름과 사귄 날을 위에 둔다. 정하지 않았으면 연결한 날이라고 밝힌다', async () => {
    await renderApp(<UsScreen />);
    expect(screen.getByText('지우와 민서')).toBeTruthy();
    expect(screen.getByText('2026년 1월 15일부터')).toBeTruthy();
    await act(async () => seed('couples/c1', { ...stored('couples/c1'), anniversaryDate: null }));
    expect(screen.getByText('2026년 1월 20일부터 (연결한 날)')).toBeTruthy();
    await tap('btn-settings');
    expect(router.push).toHaveBeenCalledWith('/settings');
  });

  it('[BR-US1] 개수와 최근 한 줄을 보여 주고, 비어 있으면 "시작하기"', async () => {
    seed('firstMoments/m1', { coupleId: 'c1', title: '첫 캠핑', date: '2026-10-01', memo: null, addedBy: 'u1', createdAt: new Date() });
    seed('firstMoments/m2', { coupleId: 'c1', title: '첫 바다', date: '2026-08-01', memo: null, addedBy: 'u2', createdAt: new Date() });
    await renderApp(<UsScreen />);
    await waitFor(() => expect(screen.getByTestId('record-first-moments')).toHaveTextContent('첫 캠핑', { exact: false }));
    expect(screen.getByTestId('record-first-moments')).toHaveTextContent('2', { exact: false });
    expect(screen.getByTestId('record-our-playlist')).toHaveTextContent('시작하기', { exact: false });
    await tap('record-first-moments');
    expect(router.push).toHaveBeenCalledWith('/(features)/first-moments');
  });

  it('[BR-US2] 안 읽은 칭찬이 오면 바로 맨 위로 올라와 코랄 점이 붙는다', async () => {
    await renderApp(<UsScreen />);
    expect(rowIds()).toEqual(['first-moments', 'couple-bingo', 'our-playlist', 'compliment-jar', 'gift-wishlist']);
    await act(async () => seed('compliments/k', { coupleId: 'c1', fromUid: 'u2', toUid: 'u1', text: '멋져', readAt: null, createdAt: new Date() }));
    expect(rowIds()[0]).toBe('compliment-jar');
    expect(screen.getByTestId('record-compliment-jar-dot')).toBeTruthy();
    expect(screen.getByText('지우가 새로 넣었어요')).toBeTruthy();
  });

  it('[regression] [BR-US2] 아직 열지 않은 칭찬의 글은, 안 읽은 것인지 아직 모를 때도 보이지 않는다', async () => {
    seed('compliments/k', { coupleId: 'c1', fromUid: 'u2', toUid: 'u1', text: '멋져', readAt: null, createdAt: new Date() });
    const answer = holdReads('readAt');
    await renderApp(<UsScreen />);
    await waitFor(() => expect(screen.getByTestId('record-compliment-jar')).toHaveTextContent('1', { exact: false }));
    expect(screen.queryByText('멋져')).toBeNull();
    await answer();
    expect(screen.getByText('지우가 새로 넣었어요')).toBeTruthy();
  });

  it('[BR-US3] 꺼 둔 기능은 줄이 없고, 모두 끄면 설정을 가리킨다', async () => {
    off('couple-bingo', 'our-playlist');
    await renderApp(<UsScreen />);
    expect(rowIds()).toEqual(['first-moments', 'compliment-jar', 'gift-wishlist']);
    await act(async () => off('first-moments', 'compliment-jar', 'gift-wishlist', 'daily-food', 'night-message', 'daily-gratitude'));
    expect(screen.getByTestId('us-all-off')).toBeTruthy();
  });

  it('[BR-US1] 개수를 한 번 읽지 못하면 다시 읽고, 그래도 안 되면 비었다고 하지 않는다', async () => {
    const real = count().getMockImplementation()!;
    let calls = 0;
    count().mockImplementation(async (q: { __collection: string }) => {
      if (q.__collection === 'wishlistItems') throw new Error('끊김');
      if (q.__collection === 'playlistSongs' && calls++ === 0) throw new Error('끊김');
      return real(q);
    });
    await renderApp(<UsScreen />);
    await act(async () => { await jest.advanceTimersByTimeAsync(1600); });
    count().mockImplementation(real);
    expect(screen.getByTestId('record-our-playlist')).toHaveTextContent('시작하기', { exact: false });
    expect(screen.getByTestId('record-gift-wishlist')).toHaveTextContent('불러오지 못했어요', { exact: false });
    expect(screen.getByTestId('record-gift-wishlist')).not.toHaveTextContent('시작하기', { exact: false });
    expect(within(screen.getByTestId('record-gift-wishlist')).queryByTestId('skeleton')).toBeNull(); // 아직 읽는 중인 척하지 않는다
  });

  it('[regression] [BR-US1] 인터넷이 끊긴 채 열면 있는 빙고판을 "시작하기"라 하지 않고, 돌아오면 스스로 읽는다', async () => {
    seed('bingoBoards/b1', { coupleId: 'c1', status: 'active', boardType: 'couple', items: Array(25).fill('칸'), checkedItems: { 0: true, 1: true }, completedLines: [], startedAt: new Date() });
    await setOnline(false);
    await renderApp(<UsScreen />);
    await act(async () => { jest.advanceTimersByTime(2000); });
    expect(screen.getByTestId('record-couple-bingo')).toHaveTextContent('불러오지 못했어요', { exact: false });
    await setOnline(true);
    await waitFor(() => expect(screen.getByTestId('record-couple-bingo')).toHaveTextContent('2/25', { exact: false }));
  });

  it('매일 쓰는 화면을 때가 아니어도 열 수 있다', async () => {
    await renderApp(<UsScreen />);
    await tap('daily-night-message');
    expect(router.push).toHaveBeenCalledWith('/(features)/night-message');
  });
});

describe('사진 묶음', () => {
  it('[BR-AL3] 이번 주는 크게 석 장과 남은 수를, 지난 묶음은 아래에 보여 준다', async () => {
    for (let i = 0; i < 5; i++) photo(`w${i}`, '2026-12-28');
    photo('last', '2026-12-22'); photo('nov', '2026-11-03');
    await renderApp(<UsScreen />);
    await waitFor(() => expect(screen.getByTestId('album-more')).toHaveTextContent('+2'));
    await waitFor(() => expect(screen.getByText('11월')).toBeTruthy());
    expect(screen.getByText('지난주')).toBeTruthy();
    await tap('album-week');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/album/[period]', params: { period: 'w-2026-12-27' } });
  });

  it('[regression] [BR-AL3] 다른 화면에서 사진을 더 올리고 돌아오면 남은 수도 따라 는다', async () => {
    for (let i = 0; i < 5; i++) photo(`w${i}`, '2026-12-28');
    await renderApp(<UsScreen />);
    await waitFor(() => expect(screen.getByTestId('album-more')).toHaveTextContent('+2'));
    await act(async () => { photo('sunday', '2026-12-27'); }); // 어제 일정에 올린 사진이라 크게 보이는 석 장에는 들지 않는다
    await refocus();
    await waitFor(() => expect(screen.getByTestId('album-more')).toHaveTextContent('+3'));
  });

  it('[BR-AL3] 이번 주 사진이 없으면 그 자리를 비우지 않고 지난 묶음만 둔다', async () => {
    photo('nov', '2026-11-03');
    await renderApp(<UsScreen />);
    await waitFor(() => expect(screen.getByTestId('album-m-2026-11')).toBeTruthy());
    expect(screen.queryByTestId('album-week')).toBeNull();
  });

  it('사진이 한 장도 없으면 어떻게 모이는지 알려 주고, 읽지 못한 것과 구분한다', async () => {
    await renderApp(<UsScreen />);
    await waitFor(() => expect(screen.getByTestId('album-none')).toBeTruthy());
    await act(async () => { await screen.unmount(); });
    const recover = failReads('/album');
    await renderApp(<UsScreen />);
    expect(screen.getByTestId('album-failed')).toBeTruthy();
    expect(screen.queryByTestId('album-none')).toBeNull();
    recover();
  });

  it('[BR-AL2] 목록이 생기기 전에 올린 사진을 한 번 채운다', async () => {
    seed('calendarEvents/e1', { coupleId: 'c1', title: '단풍', date: new Date('2026-11-03T00:00:00Z'), photoIds: ['p1', 'p2'] });
    seed('photos/p1', { coupleId: 'c1', eventId: 'e1', originalUrl: 'fsphoto:c1/x1', thumbUrl: 'data:image/jpeg;base64,QQ==', createdAt: new Date('2026-11-03T05:00:00Z') });
    seed('photos/p2', { coupleId: 'c1', eventId: '지운 일정', originalUrl: 'fsphoto:c1/x2', createdAt: new Date() });
    seed('foodLogs/f1', { coupleId: 'c1', userId: 'u2', date: '2026-12-22', photoUrl: 'fsphoto:c1/x3', loggedAt: new Date() });
    await renderApp(<UsScreen />);
    await waitFor(() => expect(screen.getByTestId('album-m-2026-11')).toBeTruthy());
    expect(storedUnder('couples/c1/album/').map(([path]) => path.split('/').pop()).sort()).toEqual(['p1', 'x3']);
    expect(stored('couples/c1/album/p1')).toMatchObject({ source: 'event', sourceId: 'e1', date: '2026-11-03', by: null });
  });
});

describe('앨범', () => {
  beforeEach(() => setParams({ period: 'm-2026-11' }));

  it('[BR-AL3] 그 기간의 사진만 날짜별로 보여 주고, 누르면 사진 보기가 열린다', async () => {
    photo('a', '2026-11-03'); photo('b', '2026-11-20', { by: 'u2' }); photo('c', '2026-12-01');
    await renderApp(<AlbumScreen />);
    await waitFor(() => expect(screen.getByTestId('album-photo-a')).toBeTruthy());
    expect(screen.getByText('11월 20일 금요일')).toBeTruthy();
    expect(screen.queryByTestId('album-photo-c')).toBeNull();
    await tap('album-photo-b');
    expect(screen.getByTestId('viewer-count')).toHaveTextContent('1 / 2');
    expect(screen.queryByTestId('btn-viewer-delete')).toBeNull();
  });

  it('[regression] [BR-AL3] 같은 날의 사진은 나중에 올린 것부터 둔다', async () => {
    const at = (time: string) => ({ createdAt: new Date(`2026-11-20T${time}:00+09:00`) });
    photo('noon', '2026-11-20', at('12:00')); photo('night', '2026-11-20', at('21:00')); photo('morning', '2026-11-20', at('08:00')); photo('before', '2026-11-19', at('23:00'));
    await renderApp(<AlbumScreen />);
    await waitFor(() => expect(screen.getByTestId('album-photo-noon')).toBeTruthy());
    expect(screen.getAllByTestId(/^album-photo-/).map(n => n.props.testID.slice(12))).toEqual(['night', 'noon', 'morning', 'before']);
  });

  it('[BR-AL3] 여기서 지우면 밥 기록에서도 함께 지워진다', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    seed('foodLogs/food-a', { coupleId: 'c1', userId: 'u1', date: '2026-11-03', photoUrl: 'fsphoto:c1/a' });
    seed('couples/c1/photoData/a', { data: 'QUJD', uploadedBy: 'u1' });
    photo('a', '2026-11-03'); photo('b', '2026-11-04');
    await renderApp(<AlbumScreen />);
    await waitFor(() => expect(screen.getByTestId('album-photo-a')).toBeTruthy());
    await tap('album-photo-a');
    await tap('btn-viewer-delete');
    await answerAlert(alert, '지우기');
    expect(stored('foodLogs/food-a')).toBeUndefined();
    expect(stored('couples/c1/photoData/a')).toBeUndefined();
    expect(stored('couples/c1/album/a')).toBeUndefined();
    expect(screen.queryByTestId('album-photo-a')).toBeNull();
    expect(screen.getByTestId('album-photo-b')).toBeTruthy();
  });

  it('서른 장이 넘으면 나눠 읽고, 전체 장수는 바로 보여 준다', async () => {
    for (let i = 0; i < 40; i++) photo(`p${String(i).padStart(2, '0')}`, '2026-11-10', { createdAt: new Date(Date.UTC(2026, 10, 10, 0, i)) });
    await renderApp(<AlbumScreen />);
    await waitFor(() => expect(screen.getByTestId('album-photo-p39')).toBeTruthy());
    await tap('album-photo-p39');
    await waitFor(() => expect(screen.getByTestId('viewer-count')).toHaveTextContent('1 / 40'));
  });

  it('읽지 못한 것을 "사진이 없어요"로 보여 주지 않는다', async () => {
    const recover = failPages();
    await renderApp(<AlbumScreen />);
    await waitFor(() => expect(screen.getByTestId('load-failed')).toBeTruthy());
    expect(screen.queryByText('이 기간에는 사진이 없어요')).toBeNull();
    recover();
    await tap('load-failed-retry');
    expect(screen.getByText('이 기간에는 사진이 없어요')).toBeTruthy();
  });
});

it('[BR-TD6] 2월 29일에는 작년 오늘이 없다', () => {
  expect(yearBefore('2026-12-28')).toBe('2025-12-28');
  expect(yearBefore('2028-02-29')).toBeNull();
});
