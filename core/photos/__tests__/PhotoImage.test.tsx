import { act, render, renderHook, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { useAuthStore } from '../../stores/auth.store';
import { readyPhotoUri, resolvePhotoUri } from '../index';
import { usePhoto, usePhotoUri } from '../PhotoImage';

jest.mock('../index', () => ({ readyPhotoUri: jest.fn(), resolvePhotoUri: jest.fn() }));
function Preview({ source }: { source: string }) {
  return <Text>{usePhotoUri(source) ?? 'empty'}</Text>;
}
beforeEach(() => {
  jest.resetAllMocks();
  useAuthStore.setState({ user: { uid: 'a' } as never, coupleId: 'pair' });
  (resolvePhotoUri as jest.Mock).mockResolvedValue('OLD_IMAGE');
  (readyPhotoUri as jest.Mock).mockReturnValue(null);
});

it('[BR-S2] 계정 로그아웃 즉시 이미 표시한 사진도 비운다', async () => {
  await render(<Preview source="fsphoto:pair/photo" />);
  expect(await screen.findByText('OLD_IMAGE')).toBeTruthy();
  await act(() => useAuthStore.getState().setUser(null));
  expect(screen.queryByText('OLD_IMAGE')).toBeNull();
});

it('[BR-S2] 새 커플에서 이전 커플의 사진 참조를 다시 읽지 않는다', async () => {
  await render(<Preview source="fsphoto:pair/photo" />);
  expect(await screen.findByText('OLD_IMAGE')).toBeTruthy();
  await act(() => useAuthStore.getState().setCoupleId('new-pair'));
  expect(screen.queryByText('OLD_IMAGE')).toBeNull();
  expect(resolvePhotoUri).toHaveBeenCalledTimes(1);
});

it('[BR-S2] 사진 주소가 바뀌고 새 사진 로딩 중이면 이전 사진을 표시하지 않는다', async () => {
  const view = await render(<Preview source="fsphoto:pair/photo" />);
  expect(await screen.findByText('OLD_IMAGE')).toBeTruthy();
  (resolvePhotoUri as jest.Mock).mockReturnValue(new Promise(() => {}));
  await view.rerender(<Preview source="fsphoto:pair/new-photo" />);
  expect(screen.queryByText('OLD_IMAGE')).toBeNull();
});

it('[BR-PV5] 읽지 못한 것과 읽는 중을 구분하고, 다시 시도할 수 있다', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  (resolvePhotoUri as jest.Mock).mockRejectedValueOnce(new Error('끊김'));
  const { result } = await renderHook(() => usePhoto('fsphoto:pair/photo'));
  expect(result.current).toMatchObject({ uri: null, failed: true });
  await act(async () => result.current.retry());
  expect(result.current).toMatchObject({ uri: 'OLD_IMAGE', failed: false });
});

it('[BR-PV5] 이미 읽은 사진은 기다리지 않고 첫 그림부터 보여 준다', async () => {
  (readyPhotoUri as jest.Mock).mockReturnValue('READY');
  (resolvePhotoUri as jest.Mock).mockReturnValue(new Promise(() => {}));
  const { result } = await renderHook(() => usePhoto('fsphoto:pair/photo'));
  expect(result.current).toMatchObject({ uri: 'READY', failed: false });
  await act(() => useAuthStore.getState().setUser(null));
  expect(result.current.uri).toBeNull();
});
