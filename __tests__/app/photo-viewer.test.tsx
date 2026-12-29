import '../../test-utils/mocks';

import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { Heart } from 'lucide-react-native';
import { ComponentProps, useState } from 'react';
import { Alert, Dimensions, FlatList } from 'react-native';

import { PhotoViewer, ViewerPhoto } from '../../components/PhotoViewer';
import { clearPhotoCache } from '../../core/photos';
import { closePhotoFiles, settlePhotoFiles } from '../../core/photos/files';
import { askToOpenSettings } from '../../core/photos/pick';
import { saveToDevice } from '../../core/photos/save';
import { answerAlert, renderApp, resetApp, restoreApp, seed, setClock, setOnline, settle, tap } from '../../test-utils/app';

jest.mock('../../core/photos/save', () => ({ saveToDevice: jest.fn() }));
jest.mock('../../core/photos/pick', () => ({ askToOpenSettings: jest.fn() }));
// 손가락 동작을 직접 부르려고, 사진에 붙은 동작을 잡아 둔다
type MockGesture = { gestures?: MockGesture[]; handlerName?: string; config?: { numberOfTaps?: number }; handlers?: { onEnd?: (e: object, ok: boolean) => void } };
const mockGestures: MockGesture[] = [];
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: ({ gesture, children }: { gesture: MockGesture; children: unknown }) => { mockGestures.push(gesture); return children; },
}));
/** n 번째로 그린 사진을 두 번 눌러 확대한다 */
const zoom = (n: number) => act(async () => {
  const flat = (g: MockGesture): MockGesture[] => (g.gestures ? g.gestures.flatMap(flat) : [g]);
  flat(mockGestures[n]!).find(g => g.config?.numberOfTaps === 2)!.handlers!.onEnd!({ x: 10, y: 10 }, true);
  await new Promise(done => { setImmediate(done); });
});
/** 큰 사진 읽기가 끊긴다. 돌려받은 함수로 되돌린다. */
const cutPhotos = () => {
  const { getDoc } = require('../../__mocks__/firebase') as { getDoc: jest.Mock };
  const real = getDoc.getMockImplementation()!;
  getDoc.mockImplementation(async (ref: { path: string }) => {
    if (ref.path.includes('photoData')) throw Object.assign(new Error('끊김'), { code: 'unavailable' });
    return real(ref);
  });
  return () => { getDoc.mockImplementation(real); };
};
/** 다시 읽기까지 쉬는 시간이 모두 지나게 한다 */
const waitRetries = async () => { for (let i = 0; i < 3; i++) { await act(async () => { jest.advanceTimersByTime(2_000); }); await settle(); } };

const DATA = 'data:image/jpeg;base64,QUJD';
const at = new Date('2026-12-28T10:05:00Z');
const PHOTOS: ViewerPhoto[] = [
  { id: 'a', source: DATA, by: 'u1', at }, { id: 'b', source: DATA, by: 'u2', at: new Date('2025-03-01T00:00:00Z') }, { id: 'old', source: DATA, by: null, at: null },
];
const close = jest.fn();
const show = (props: Partial<ComponentProps<typeof PhotoViewer>> = {}) => renderApp(<PhotoViewer photos={PHOTOS} startId="a" onClose={close} {...props} />);
const page = (n: number) => fireEvent.scroll(screen.getByTestId('viewer-pages'), { nativeEvent: { contentOffset: { x: Dimensions.get('window').width * n, y: 0 } } });

beforeEach(() => { resetApp(); clearPhotoCache(); setClock('2026-12-28 21:00'); mockGestures.length = 0; (saveToDevice as jest.Mock).mockResolvedValue('saved'); });
afterEach(restoreApp);

it('[BR-PV1] 고른 사진부터 보여 주고, 넘기면 순서와 올린 사람·시각이 따라 바뀐다', async () => {
  await show({ startId: 'b' });
  expect(screen.getByTestId('viewer-count')).toHaveTextContent('2 / 3');
  expect(screen.getByTestId('viewer-meta')).toHaveTextContent('지우 · 2025년 3월 1일 오전 9:00', { exact: false });
  await page(0);
  expect(screen.getByTestId('viewer-count')).toHaveTextContent('1 / 3');
  expect(screen.getByTestId('viewer-meta')).toHaveTextContent('민서 · 12월 28일 저녁 7:05');
});

it('[BR-PV1] 한 장이거나 전체 장수를 모르면 순서를 숨기고, 나눠 읽는 목록은 전체 장수를 보여 준다', async () => {
  await show({ photos: PHOTOS.slice(0, 1) });
  expect(screen.queryByTestId('viewer-count')).toBeNull();
  await screen.rerender(<></>);
  await show({ total: null });
  expect(screen.queryByTestId('viewer-count')).toBeNull();
  await screen.rerender(<></>);
  await show({ total: 40 });
  expect(screen.getByTestId('viewer-count')).toHaveTextContent('1 / 40');
});

it('[BR-PV2] 상대가 올린 사진에는 지우기가 없고, 올린 사람을 모르는 옛 사진에는 있다', async () => {
  await show({ onDelete: jest.fn() });
  expect(screen.getByTestId('btn-viewer-delete')).toBeTruthy();
  await page(1);
  expect(screen.queryByTestId('btn-viewer-delete')).toBeNull();
  await page(2);
  expect(screen.getByTestId('btn-viewer-delete')).toBeTruthy();
});

it('[BR-PV2] 지우기 전에 두 사람 모두에게서 지워진다고 묻고, 그만두면 지우지 않는다', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const onDelete = jest.fn().mockResolvedValue(undefined);
  await show({ onDelete });
  await tap('btn-viewer-delete');
  expect(alert.mock.calls[0]![1]).toBe('두 사람 모두에게서 지워져요');
  await answerAlert(alert, '그만두기');
  expect(onDelete).not.toHaveBeenCalled();
  await answerAlert(alert, '지우기');
  expect(onDelete).toHaveBeenCalledWith(PHOTOS[0]);
  expect((Haptics.notificationAsync as jest.Mock).mock.calls).toEqual([['warning']]); // 지우기는 확정할 때 한 번만 울린다
});

it('[BR-PV2] 지우지 못하면 알리고 사진은 그대로다. 마지막 한 장이 사라지면 닫힌다', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await show({ photos: PHOTOS.slice(0, 1), onDelete: jest.fn().mockRejectedValue(new Error('끊김')) });
  await tap('btn-viewer-delete');
  await answerAlert(alert, '지우기');
  expect(screen.getByText('지우지 못했어요')).toBeTruthy();
  expect(close).not.toHaveBeenCalled();
  await screen.rerender(<PhotoViewer photos={[]} startId="a" onClose={close} />);
  expect(close).toHaveBeenCalled();
});

it('[regression] 보던 끝 사진이 없어지면 빈 자리에 남지 않고 남은 끝 사진으로 옮긴다', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const toOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
  function Live() {
    const [photos, setPhotos] = useState(PHOTOS);
    return <PhotoViewer photos={photos} startId="a" onClose={close} onDelete={async p => setPhotos(all => all.filter(x => x.id !== p.id))} />;
  }
  await renderApp(<Live />);
  await tap('btn-viewer-delete'); await answerAlert(alert, '지우기');
  expect(screen.getByTestId('viewer-count')).toHaveTextContent('1 / 2');
  expect(toOffset).not.toHaveBeenCalled(); // 뒤에 사진이 있으면 그 사진이 제자리로 온다
  await page(1);
  await tap('btn-viewer-delete'); await answerAlert(alert, '지우기');
  expect(toOffset).toHaveBeenLastCalledWith({ offset: 0, animated: false });
});

it('[BR-PV3] 대표 사진은 지금 것이 아닐 때만 걸 수 있다', async () => {
  const onMakeCover = jest.fn().mockResolvedValue(undefined);
  await show({ coverId: 'a', onMakeCover });
  expect(screen.getByText('대표 사진이에요')).toBeTruthy();
  await tap('btn-viewer-cover');
  expect(onMakeCover).not.toHaveBeenCalled();
  await page(1);
  await tap('btn-viewer-cover');
  expect(onMakeCover).toHaveBeenCalledWith(PHOTOS[1]);
  expect(screen.getByText('대표 사진으로 걸었어요')).toBeTruthy();
});

it('[regression] 대표로 걸어 목록의 순서가 바뀌어도 보던 사진에 머문다', async () => {
  function Live() {
    const [photos, setPhotos] = useState(PHOTOS);
    return <PhotoViewer photos={photos} startId="b" onClose={close} coverId={photos[0]!.id} onMakeCover={async p => setPhotos([p, ...PHOTOS.filter(x => x.id !== p.id)])} />;
  }
  await renderApp(<Live />);
  await tap('btn-viewer-cover');
  expect(screen.getByText('대표 사진으로 걸었어요')).toBeTruthy();
  expect(screen.getByTestId('viewer-meta')).toHaveTextContent('지우', { exact: false });
  expect(screen.getByTestId('viewer-count')).toHaveTextContent('2 / 3');
  expect(screen.getByText('대표 사진이에요')).toBeTruthy();
});

it('[BR-PV4] 저장하면 알려 주고, 두 번 눌러도 한 번만 저장한다. 권한이 없으면 설정을 안내한다', async () => {
  let done = (_: string) => {};
  (saveToDevice as jest.Mock).mockReturnValueOnce(new Promise(resolve => { done = resolve; }));
  await show();
  await tap('btn-viewer-save'); await tap('btn-viewer-save');
  expect(saveToDevice).toHaveBeenCalledTimes(1);
  await act(async () => done('saved'));
  expect(screen.getByText('사진 보관함에 저장했어요')).toBeTruthy();
  (saveToDevice as jest.Mock).mockResolvedValueOnce('denied');
  await tap('btn-viewer-save');
  expect(askToOpenSettings).toHaveBeenCalledWith('사진');
  (saveToDevice as jest.Mock).mockRejectedValueOnce(new Error('공간 부족'));
  await tap('btn-viewer-save');
  expect(screen.getByText('저장하지 못했어요')).toBeTruthy();
});

it('[BR-PV5] 큰 사진을 읽는 동안 작은 사진을, 읽지 못하면 다시 시도를 보여 준다', async () => {
  await show({ photos: [{ id: 'x', source: 'fsphoto:c1/x', thumb: DATA, by: 'u1', at }], startId: 'x' });
  await waitFor(() => expect(screen.getByText('사진을 불러오지 못했어요')).toBeTruthy());
  expect(screen.getByTestId('viewer-thumb')).toBeTruthy();
  seed('couples/c1/photoData/x', { data: 'QUJD', uploadedBy: 'u1' });
  await tap('viewer-retry');
  await waitFor(() => expect(screen.getByTestId('viewer-large')).toBeTruthy());
  expect(screen.queryByTestId('viewer-retry')).toBeNull();
});

it('[regression] [BR-PV5] 연결을 한순간 놓친 것은 알리지 않고 다시 읽는다', async () => {
  seed('couples/c1/photoData/x', { data: 'QUJD' });
  const back = cutPhotos();
  await show({ photos: [{ id: 'x', source: 'fsphoto:c1/x', thumb: DATA, by: 'u1', at }], startId: 'x' });
  await settle();
  back();
  expect(screen.queryByText('사진을 불러오지 못했어요')).toBeNull();
  await waitRetries();
  expect(screen.getByTestId('viewer-large')).toBeTruthy();
});

it('[regression] [BR-PV5] 끊겨서 읽지 못한 사진은 인터넷이 돌아오면 스스로 다시 읽는다', async () => {
  seed('couples/c1/photoData/x', { data: 'QUJD' });
  await setOnline(false);
  const back = cutPhotos();
  await show({ photos: [{ id: 'x', source: 'fsphoto:c1/x', thumb: DATA, by: 'u1', at }], startId: 'x' });
  await waitRetries();
  expect(screen.getByText('사진을 불러오지 못했어요')).toBeTruthy();
  back();
  await setOnline(true);
  await settle();
  expect(screen.getByTestId('viewer-large')).toBeTruthy();
});

it('[regression] [BR-PV4] "다시 시도"로 읽은 사진도 저장할 수 있다', async () => {
  await show({ photos: [{ id: 'x', source: 'fsphoto:c1/x', thumb: DATA, by: 'u1', at }], startId: 'x' });
  await waitFor(() => expect(screen.getByText('사진을 불러오지 못했어요')).toBeTruthy());
  await tap('btn-viewer-save'); // 아직 읽지 못한 사진
  await settle();
  expect(screen.getByText('저장하지 못했어요')).toBeTruthy();
  seed('couples/c1/photoData/x', { data: 'QUJD' });
  await tap('viewer-retry');
  await waitFor(() => expect(screen.getByTestId('viewer-large')).toBeTruthy());
  await tap('btn-viewer-save');
  await settle();
  expect(saveToDevice).toHaveBeenCalledWith(DATA);
  expect(screen.getByText('사진 보관함에 저장했어요')).toBeTruthy();
});

it('[BR-PV6] 전에 본 사진은 앱을 다시 켠 뒤 인터넷이 없어도 첫 그림부터 또렷하고, 저장할 수 있다', async () => {
  const photos = [{ id: 'x', source: 'fsphoto:c1/x', thumb: DATA, by: 'u1', at }];
  /** 앱을 켠다: 메모리는 비고 휴대폰의 파일만 남아 있다 */
  const launch = () => { clearPhotoCache(); closePhotoFiles(); settlePhotoFiles({ uid: 'u1', coupleId: 'c1' }); };
  seed('couples/c1/photoData/x', { data: 'QUJD' });
  launch();
  try {
    await show({ photos, startId: 'x' });
    await waitFor(() => expect(screen.getByTestId('viewer-large')).toBeTruthy());
    await screen.rerender(<></>);
    launch();
    await setOnline(false); cutPhotos();
    await show({ photos, startId: 'x' });
    expect(screen.getByTestId('viewer-large')).toBeTruthy();
    await tap('btn-viewer-save');
    await settle();
    expect(saveToDevice).toHaveBeenCalledWith(DATA);
  } finally { settlePhotoFiles(null); closePhotoFiles(); }
});

it('[regression] [BR-PV2] 확대한 사진을 지운 뒤에도 옆으로 넘길 수 있다', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  function Live() {
    const [photos, setPhotos] = useState(PHOTOS);
    return <PhotoViewer photos={photos} startId="a" onClose={close} onDelete={async p => setPhotos(all => all.filter(x => x.id !== p.id))} />;
  }
  await renderApp(<Live />);
  const swipes = () => screen.getByTestId('viewer-pages').props.scrollEnabled;
  await zoom(0);
  expect(swipes()).toBe(false); // 확대한 동안에는 사진 안에서만 움직인다
  await tap('btn-viewer-delete');
  await answerAlert(alert, '지우기');
  await settle();
  expect(screen.queryByTestId('viewer-photo-a')).toBeNull();
  expect(swipes()).toBe(true);
});

it('[regression] [BR-PV3] 인터넷이 없으면 대표 사진을 걸지 못했다고 알리고, 버튼이 잠기지 않는다', async () => {
  const onMakeCover = jest.fn(() => new Promise<void>(() => {})); // 끊긴 채 쓰면 끝나지도 실패하지도 않는다
  await show({ coverId: 'b', onMakeCover });
  await setOnline(false);
  await tap('btn-viewer-cover');
  await settle();
  expect(screen.getByText('저장하지 못했어요')).toBeTruthy();
  await tap('btn-viewer-save'); // 이미 읽은 사진은 인터넷 없이도 휴대폰에 저장한다
  await settle();
  expect(saveToDevice).toHaveBeenCalledTimes(1);
});

it('화면이 더하는 동작을 사진마다 다르게 보여 준다', async () => {
  const onPress = jest.fn();
  await show({ actions: p => (p.by === 'u2' ? [{ key: 'heart', icon: Heart, label: '하트', on: true, onPress }] : []) });
  expect(screen.queryByTestId('btn-viewer-heart')).toBeNull();
  await page(1);
  await tap('btn-viewer-heart');
  expect(onPress).toHaveBeenCalledTimes(1);
});
