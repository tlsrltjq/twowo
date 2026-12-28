import { act } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { ActionSheetIOS, Alert, Keyboard } from 'react-native';

import { choosePhoto, choosePhotos } from '../pick';

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn(), launchCameraAsync: jest.fn(), requestCameraPermissionsAsync: jest.fn() }));

const photo = (name: string) => ({ uri: `file:///${name}.jpg`, width: 40, height: 30, exif: { GPSLatitude: 37 } });
let sheet: jest.SpyInstance;
/** 뜬 메뉴에서 고른다 */
const choose = (label: string) => act(async () => {
  const [{ options }, answer] = sheet.mock.calls.at(-1)!;
  answer((options as string[]).indexOf(label));
});

beforeEach(() => {
  jest.clearAllMocks();
  sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

it('[regression] 자판이 떠 있으면 내린 뒤에 메뉴를 연다. 함께 열면 사진을 고르고 돌아올 때 자판이 다시 올라온다', async () => {
  let hidden = () => {};
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
  jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((_event: string, tell: () => void) => { hidden = tell; return { remove: () => {} }; }) as never);
  const picking = choosePhotos(10);
  await act(async () => {});
  expect(Keyboard.dismiss).toHaveBeenCalled();
  expect(sheet).not.toHaveBeenCalled();
  await act(async () => { hidden(); });
  expect(sheet).toHaveBeenCalledTimes(1);
  await choose('그만두기');
  await expect(picking).resolves.toEqual([]);
});

it('여러 장은 고른 순서대로 정한 수까지만, 위치 같은 덧붙은 정보 없이 준다', async () => {
  (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({ canceled: false, assets: [photo('b'), photo('a'), photo('c')] });
  const picking = choosePhotos(2);
  await act(async () => {});
  await choose('앨범에서 고르기');
  await expect(picking).resolves.toEqual([{ uri: 'file:///b.jpg', width: 40, height: 30 }, { uri: 'file:///a.jpg', width: 40, height: 30 }]);
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ selectionLimit: 2, orderedSelection: true }));
});

it('카메라를 허용하지 않았으면 설정에서 켜는 방법을 알린다', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  (ImagePicker.requestCameraPermissionsAsync as jest.Mock).mockResolvedValue({ granted: false });
  const picking = choosePhoto({ removable: true });
  await act(async () => {});
  expect(sheet.mock.calls[0]![0]).toMatchObject({ options: ['앨범에서 고르기', '사진 찍기', '사진 빼기', '그만두기'], destructiveButtonIndex: 2, cancelButtonIndex: 3 });
  await choose('사진 찍기');
  await expect(picking).resolves.toBeNull();
  expect(alert.mock.calls[0]![0]).toBe('설정에서 카메라를 허용해 주세요');
  expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
});
