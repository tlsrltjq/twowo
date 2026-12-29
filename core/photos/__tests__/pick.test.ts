import { act } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { ActionSheetIOS, Alert, Keyboard, Platform } from 'react-native';

import { choosePhoto, choosePhotos, pickPhotos } from '../pick';
import { usePhotoSourceAsking } from '../source';

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(), launchCameraAsync: jest.fn(), requestCameraPermissionsAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: 'compatible' },
}));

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

it('[regression] 줄이지 못하는 모양의 사진(10비트 HEIC)도 올릴 수 있게, 널리 쓰는 모양으로 받는다', async () => {
  (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({ canceled: true, assets: null });
  await expect(pickPhotos()).resolves.toEqual([]);
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ preferredAssetRepresentationMode: 'compatible' }));
});

it('[regression] 고른 사진을 받지 못하면 앨범을 못 열었다고 하지 않고, 까닭과 할 일을 알린다', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  (ImagePicker.launchImageLibraryAsync as jest.Mock).mockRejectedValue(new Error('Cannot load representation of type public.jpeg'));
  const picking = choosePhotos(2);
  await act(async () => {});
  await choose('앨범에서 고르기');
  await expect(picking).resolves.toEqual([]);
  expect(alert).toHaveBeenCalledWith('사진을 가져오지 못했어요', expect.stringContaining('iCloud'));
  await expect(pickPhotos({ limit: 20 })).resolves.toEqual([]); // 캘린더와 카메라 화면은 메뉴 없이 바로 연다
  expect(alert).toHaveBeenCalledTimes(2);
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

describe('Android', () => {
  beforeEach(() => { jest.replaceProperty(Platform, 'OS', 'android'); });
  const asking = () => usePhotoSourceAsking.getState().asking;

  it('[regression] 고를 것이 넷이어도 다 보이게 시스템 창 대신 앱의 시트로 묻는다. 시스템 창은 단추를 세 개까지만 보여 준다', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const picking = choosePhoto({ removable: true });
    await act(async () => {});
    expect(asking()?.sources).toEqual(['album', 'camera', 'remove']);
    expect(sheet).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
    await act(async () => { asking()!.answer('remove'); });
    await expect(picking).resolves.toBe('remove');
    expect(asking()).toBeNull();
  });

  it('묻는 사이 다른 자리에서 또 물으면 앞의 것은 그만둔 것으로 친다', async () => {
    const first = choosePhotos(10);
    await act(async () => {});
    const second = choosePhoto();
    await act(async () => {});
    await expect(first).resolves.toEqual([]);
    await act(async () => { asking()!.answer(null); });
    await expect(second).resolves.toBeNull();
  });

  it('고른 사진을 받지 못한 까닭에 iCloud 를 말하지 않는다', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockRejectedValue(new Error('no such file'));
    await expect(pickPhotos()).resolves.toEqual([]);
    expect(alert).toHaveBeenCalledWith('사진을 가져오지 못했어요', expect.stringContaining('Google 포토'), expect.anything(), expect.anything());
  });
});
