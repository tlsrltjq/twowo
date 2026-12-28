import '../../test-utils/mocks';

import { act, screen } from '@testing-library/react-native';
import { Linking, Text } from 'react-native';

import { useCamera } from '../../components/camera/useCamera';
import { PickedPhoto, pickPhotos } from '../../core/photos/pick';
import { renderApp, resetApp, restoreApp, tap } from '../../test-utils/app';

const mockTake = jest.fn();
const mockPermission = { now: null as { granted: boolean; canAskAgain: boolean } | null, request: jest.fn() };
jest.mock('expo-camera', () => {
  const { forwardRef, useEffect, useImperativeHandle } = require('react');
  const { View } = require('react-native');
  return {
    useCameraPermissions: () => [mockPermission.now, mockPermission.request],
    CameraView: forwardRef(function CameraView({ onCameraReady, facing }: { onCameraReady: () => void; facing: string }, ref: unknown) {
      useImperativeHandle(ref, () => ({ takePictureAsync: mockTake }));
      useEffect(() => { onCameraReady(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
      return <View testID="camera-view" accessibilityLabel={facing} />;
    }),
  };
});
jest.mock('../../core/photos/pick', () => ({ pickPhotos: jest.fn() }));

let camera: ReturnType<typeof useCamera>;
let taken: PickedPhoto | null | undefined;
function Host() { camera = useCamera(); return <><Text>화면</Text>{camera.element}</>; }
const open = () => act(async () => { void camera.open().then(photo => { taken = photo; }); });

beforeEach(() => { resetApp(); taken = undefined; mockPermission.now = { granted: true, canAskAgain: true }; mockTake.mockReset(); });
afterEach(restoreApp);

it('찍은 사진을 돌려주고 닫힌다. 찍는 동안 또 눌러도 한 장만 찍는다', async () => {
  let done = (_: unknown) => {};
  mockTake.mockReturnValue(new Promise(resolve => { done = resolve; }));
  await renderApp(<Host />);
  await open();
  await tap('btn-camera-shoot'); await tap('btn-camera-shoot');
  expect(mockTake).toHaveBeenCalledTimes(1);
  await act(async () => done({ uri: 'file:///a.jpg', width: 3, height: 4 }));
  expect(taken).toEqual({ uri: 'file:///a.jpg', width: 3, height: 4 });
  expect(screen.queryByTestId('screen-camera')).toBeNull();
});

it('찍지 못하면 그대로 남아 다시 누를 수 있다', async () => {
  mockTake.mockRejectedValueOnce(new Error('카메라 사용 중')).mockResolvedValueOnce({ uri: 'file:///b.jpg', width: 3, height: 4 });
  await renderApp(<Host />);
  await open();
  await tap('btn-camera-shoot');
  expect(screen.getByText('찍지 못했어요. 다시 눌러 주세요')).toBeTruthy();
  await tap('btn-camera-shoot');
  expect(taken).toMatchObject({ uri: 'file:///b.jpg' });
});

it('앨범에서 골라도 되고, 고르지 않으면 카메라로 돌아온다. 닫으면 null', async () => {
  (pickPhotos as jest.Mock).mockResolvedValueOnce([]).mockResolvedValueOnce([{ uri: 'file:///c.jpg', width: 1, height: 1 }]);
  await renderApp(<Host />);
  await open();
  await tap('btn-camera-album');
  expect(screen.getByTestId('screen-camera')).toBeTruthy();
  await tap('btn-camera-album');
  expect(taken).toMatchObject({ uri: 'file:///c.jpg' });
  await open();
  await tap('btn-camera-close');
  expect(taken).toBeNull();
});

it('권한을 묻기 전에 까닭을 먼저 말하고, 거절했으면 설정으로 보낸다. 앨범은 그대로 쓸 수 있다', async () => {
  const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  mockPermission.now = { granted: false, canAskAgain: true };
  await renderApp(<Host />);
  await open();
  expect(screen.getByText('찍은 사진은 두 사람만 볼 수 있어요. 앨범에서 고를 수도 있어요.')).toBeTruthy();
  expect(screen.queryByTestId('btn-camera-shoot')).toBeNull();
  await tap('btn-camera-allow');
  expect(mockPermission.request).toHaveBeenCalledTimes(1);
  mockPermission.now = { granted: false, canAskAgain: false };
  await tap('btn-camera-close');
  await open();
  await tap('btn-camera-allow');
  expect(settings).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('btn-camera-album')).toBeTruthy();
});
