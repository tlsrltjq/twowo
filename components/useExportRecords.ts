import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { buildCoupleExport } from '../core/export/coupleExport';
import { ExportError } from '../core/export/error';
import { shareCoupleExport } from '../core/export/shareExport';
import { useAuthStore } from '../core/stores/auth.store';

const ask = (title: string, message: string, yes: string) => new Promise<boolean>(resolve => {
  Alert.alert(title, message, [
    { text: '그만두기', style: 'cancel', onPress: () => resolve(false) },
    { text: yes, onPress: () => resolve(true) },
  ], { cancelable: false });
});

/** 두 사람의 기록을 파일 하나로 모아 저장할 곳을 고르게 한다(record-export BR-1~4). 설정과 연결 끊기·계정 삭제 화면이 함께 쓴다. */
export function useExportRecords(): { exporting: boolean; exportRecords: () => Promise<void> } {
  const [exporting, setExporting] = useState(false);
  const running = useRef(false);

  const exportRecords = useCallback(async () => {
    const { user, coupleId } = useAuthStore.getState();
    if (!user || !coupleId || running.current) return;
    running.current = true;
    try {
      if (!await ask('기록을 파일로 저장할까요?', '두 사람의 기록과 사진을 파일 하나로 모아요. 암호가 걸려 있지 않으니 저장할 곳을 잘 골라 주세요. 앱으로 다시 불러올 수는 없고, 연결을 끊은 뒤에도 파일은 남아요.', '파일 만들기')) return;
      setExporting(true);
      const backup = await buildCoupleExport(coupleId, user.uid);
      const [missing, outside] = [backup.missingPhotos.length, backup.externalPhotos.length];
      if (missing + outside > 0) {
        const lost = [missing > 0 && `찾을 수 없는 사진 ${missing}장`, outside > 0 && `예전 저장소나 바깥에 있는 사진 ${outside}장`].filter(Boolean).join(', ');
        if (!await ask('사진 몇 장은 원본이 빠져요', `${lost}이에요. 파일에는 그 목록과 주소를 남겨요.`, '그대로 만들기')) return;
      }
      await shareCoupleExport(backup);
    } catch (error) {
      console.error('[export] 기록을 내보내지 못했어요', error);
      Alert.alert('내보내지 못했어요', error instanceof ExportError ? error.message : '인터넷 연결과 저장 공간을 확인하고 다시 해 주세요');
    } finally {
      running.current = false;
      setExporting(false);
    }
  }, []);

  return { exporting, exportRecords };
}
