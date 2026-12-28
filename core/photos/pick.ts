import * as ImagePicker from 'expo-image-picker';
import { ActionSheetIOS, Alert, Keyboard, Linking, Platform } from 'react-native';

import { eulReul } from '../utils/josa';

export interface PickedPhoto { uri: string; width: number; height: number }

const toPicked = (assets: ImagePicker.ImagePickerAsset[] | null) =>
  (assets ?? []).map(({ uri, width, height }) => ({ uri, width, height }));

/**
 * 앨범에서 고른다. 시스템 선택 화면을 쓰므로 사진 권한을 묻지 않는다. 여러 장은 고른 순서대로 준다.
 * 그만두면 빈 배열. 고른 것을 받지 못하면 알리고 빈 배열: 한 장이라도 못 받으면 시스템이 하나도 주지 않는다.
 */
export async function pickPhotos({ limit = 1, square = false }: { limit?: number; square?: boolean } = {}): Promise<PickedPhoto[]> {
  try {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], quality: 1,
      // 10비트 HEIC(HDR 화면 캡처, 다른 카메라)는 줄이는 부품이 읽지 못한다. 시스템이 JPEG 로 바꿔 주게 한다.
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      ...(square ? { allowsEditing: true, aspect: [1, 1] as [number, number] } : { allowsMultipleSelection: limit > 1, selectionLimit: limit, orderedSelection: limit > 1 }),
    });
    return result.canceled ? [] : toPicked(result.assets).slice(0, limit);
  } catch (error) {
    console.error('[photos] 고른 사진을 받지 못했어요', error);
    Alert.alert('사진을 가져오지 못했어요', 'iCloud에 있는 사진이면 인터넷에 연결한 뒤 다시 골라 주세요');
    return [];
  }
}

/** 설정에서 권한을 켜는 방법을 알린다. 거부한 권한을 앱이 다시 물을 수는 없다. */
export function askToOpenSettings(what: '카메라' | '사진'): void {
  Alert.alert(`설정에서 ${eulReul(what)} 허용해 주세요`, undefined, [
    { text: '닫기', style: 'cancel' },
    { text: '설정 열기', onPress: () => { void Linking.openSettings(); } },
  ]);
}

/** 카메라로 찍는다. 그만두거나 권한이 없거나 열지 못하면(알린다) null. */
async function takePhoto({ square = false }: { square?: boolean } = {}): Promise<PickedPhoto | null> {
  try {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) { askToOpenSettings('카메라'); return null; }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, ...(square ? { allowsEditing: true, aspect: [1, 1] as [number, number] } : {}) });
    return result.canceled ? null : toPicked(result.assets)[0] ?? null;
  } catch (error) {
    console.error('[photos] 카메라를 열지 못했어요', error);
    Alert.alert('카메라를 열지 못했어요');
    return null;
  }
}

type Source = 'album' | 'camera' | 'remove';
const LABEL: Record<Source, string> = { album: '앨범에서 고르기', camera: '사진 찍기', remove: '사진 빼기' };

/** 자판을 내리고 이어 간다. 떠 있는 채로 시스템 창을 열면 그 창이 닫힐 때 자판이 다시 올라온다. */
function hideKeyboard(): Promise<void> {
  if (!Keyboard.isVisible()) return Promise.resolve();
  return new Promise(resolve => {
    const done = () => { hidden.remove(); clearTimeout(timer); resolve(); };
    const hidden = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', done);
    const timer = setTimeout(done, 500);
    Keyboard.dismiss();
  });
}

async function chooseSource(sources: Source[]): Promise<Source | null> {
  await hideKeyboard();
  return new Promise(resolve => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({
        options: [...sources.map(s => LABEL[s]), '그만두기'], cancelButtonIndex: sources.length,
        ...(sources.includes('remove') ? { destructiveButtonIndex: sources.indexOf('remove') } : {}),
      }, index => resolve(sources[index] ?? null));
    } else {
      Alert.alert('사진', undefined, [
        ...sources.map(s => ({ text: LABEL[s], onPress: () => resolve(s) })),
        { text: '그만두기', style: 'cancel' as const, onPress: () => resolve(null) },
      ], { onDismiss: () => resolve(null) });
    }
  });
}

/** 앨범·카메라·빼기 가운데 고르게 한 뒤 사진 한 장을 받는다. */
export async function choosePhoto({ square = false, removable = false }: { square?: boolean; removable?: boolean } = {}): Promise<PickedPhoto | 'remove' | null> {
  const source = await chooseSource(removable ? ['album', 'camera', 'remove'] : ['album', 'camera']);
  if (source === 'album') return (await pickPhotos({ square }))[0] ?? null;
  if (source === 'camera') return takePhoto({ square });
  return source;
}

/** 앨범에서 여러 장(limit 까지) 고르거나 한 장 찍는다. 그만두면 빈 배열. */
export async function choosePhotos(limit: number): Promise<PickedPhoto[]> {
  const source = await chooseSource(['album', 'camera']);
  if (source === 'album') return pickPhotos({ limit });
  if (source === 'camera') return [await takePhoto()].filter(photo => photo !== null);
  return [];
}
