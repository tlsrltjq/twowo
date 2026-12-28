import '../../test-utils/mocks';

import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { Heart } from 'lucide-react-native';
import { ComponentProps, useState } from 'react';
import { Alert, Dimensions } from 'react-native';

import { PhotoViewer, ViewerPhoto } from '../../components/PhotoViewer';
import { askToOpenSettings } from '../../core/photos/pick';
import { saveToDevice } from '../../core/photos/save';
import { answerAlert, renderApp, resetApp, restoreApp, seed, setClock, tap } from '../../test-utils/app';

jest.mock('../../core/photos/save', () => ({ saveToDevice: jest.fn() }));
jest.mock('../../core/photos/pick', () => ({ askToOpenSettings: jest.fn() }));

const DATA = 'data:image/jpeg;base64,QUJD';
const at = new Date('2026-12-28T10:05:00Z');
const PHOTOS: ViewerPhoto[] = [
  { id: 'a', source: DATA, by: 'u1', at }, { id: 'b', source: DATA, by: 'u2', at: new Date('2025-03-01T00:00:00Z') }, { id: 'old', source: DATA, by: null, at: null },
];
const close = jest.fn();
const show = (props: Partial<ComponentProps<typeof PhotoViewer>> = {}) => renderApp(<PhotoViewer photos={PHOTOS} startId="a" onClose={close} {...props} />);
const page = (n: number) => fireEvent.scroll(screen.getByTestId('viewer-pages'), { nativeEvent: { contentOffset: { x: Dimensions.get('window').width * n, y: 0 } } });

beforeEach(() => { resetApp(); setClock('2026-12-28 21:00'); (saveToDevice as jest.Mock).mockResolvedValue('saved'); });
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

it('화면이 더하는 동작을 사진마다 다르게 보여 준다', async () => {
  const onPress = jest.fn();
  await show({ actions: p => (p.by === 'u2' ? [{ key: 'heart', icon: Heart, label: '하트', on: true, onPress }] : []) });
  expect(screen.queryByTestId('btn-viewer-heart')).toBeNull();
  await page(1);
  await tap('btn-viewer-heart');
  expect(onPress).toHaveBeenCalledTimes(1);
});
