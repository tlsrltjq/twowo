import * as FileSystem from 'expo-file-system/legacy';
import { getPermissionsAsync, requestPermissionsAsync, saveToLibraryAsync } from 'expo-media-library/legacy';

/**
 * 보고 있는 사진을 이 휴대폰의 사진 보관함에 넣는다. 넣기만 하는 권한이라 다른 사진은 읽지 않는다.
 * 권한이 없으면 'denied'. 저장하지 못하면 던진다.
 */
export async function saveToDevice(uri: string): Promise<'saved' | 'denied'> {
  const current = await getPermissionsAsync(true);
  const { granted } = current.granted || !current.canAskAgain ? current : await requestPermissionsAsync(true);
  if (!granted) return 'denied';

  const file = `${FileSystem.cacheDirectory}save-${Date.now()}.jpg`;
  try {
    const base64 = /^data:image\/\w+;base64,(.+)$/.exec(uri)?.[1];
    if (base64) await FileSystem.writeAsStringAsync(file, base64, { encoding: FileSystem.EncodingType.Base64 });
    else await FileSystem.downloadAsync(uri, file);
    await saveToLibraryAsync(file);
  } finally {
    // 사진이 앱의 임시 폴더에 남지 않게 한다.
    await FileSystem.deleteAsync(file, { idempotent: true }).catch(() => {});
  }
  return 'saved';
}
