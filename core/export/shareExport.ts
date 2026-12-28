import { cacheDirectory, deleteAsync, writeAsStringAsync } from 'expo-file-system/legacy';
import { Platform, Share } from 'react-native';

import type { CoupleExport } from './coupleExport';
import { ExportError } from './error';

/** iPhone 공유 시트에서 파일 저장 위치를 직접 선택한다. 임시 사본은 항상 제거한다. */
export async function shareCoupleExport(backup: CoupleExport): Promise<boolean> {
  if (Platform.OS !== 'ios' || !cacheDirectory) throw new ExportError('파일로 내보내기는 지금은 iPhone에서만 돼요');
  const uri = `${cacheDirectory}twowo-records-${Date.now()}.json`;
  try {
    await writeAsStringAsync(uri, JSON.stringify(backup));
    const result = await Share.share({ url: uri, title: '둘다좋아 기록' });
    return result.action === Share.sharedAction;
  } finally {
    await deleteAsync(uri, { idempotent: true }).catch(() => {});
  }
}
