import { cacheDirectory, deleteAsync, StorageAccessFramework as folders, writeAsStringAsync } from 'expo-file-system/legacy';
import { Platform, Share } from 'react-native';

import type { CoupleExport } from './coupleExport';

/** 저장할 곳을 고르게 하고 파일로 남긴다. 그만두면 false. */
export function shareCoupleExport(backup: CoupleExport): Promise<boolean> {
  const name = `twowo-records-${Date.now()}.json`;
  return (Platform.OS === 'ios' ? shareFile : saveToFolder)(name, JSON.stringify(backup));
}

/** iPhone 공유 시트에서 파일 저장 위치를 직접 선택한다. 임시 사본은 항상 제거한다. */
async function shareFile(name: string, json: string): Promise<boolean> {
  if (!cacheDirectory) throw new Error('임시 폴더가 없습니다');
  const uri = `${cacheDirectory}${name}`;
  try {
    await writeAsStringAsync(uri, json);
    const result = await Share.share({ url: uri, title: '둘다좋아 기록' });
    return result.action === Share.sharedAction;
  } finally {
    await deleteAsync(uri, { idempotent: true }).catch(() => {});
  }
}

/** Android 는 고른 폴더에 바로 적는다. 다 적지 못했으면 남은 조각을 지운다. 처음에는 "문서" 폴더를 연다. */
async function saveToFolder(name: string, json: string): Promise<boolean> {
  const picked = await folders.requestDirectoryPermissionsAsync(folders.getUriForDirectoryInRoot('Documents'));
  if (!picked.granted) return false;
  const uri = await folders.createFileAsync(picked.directoryUri, name, 'application/json');
  try {
    await writeAsStringAsync(uri, json);
    return true;
  } catch (error) {
    await deleteAsync(uri, { idempotent: true }).catch(() => {});
    throw error;
  }
}
