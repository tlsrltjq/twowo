import { useCallback, useRef } from 'react';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { writeCoupleExport } from '../core/export/coupleExport';
import { ExportError } from '../core/export/error';
import { openExportFile } from '../core/export/exportFile';
import { useAuthStore } from '../core/stores/auth.store';
import { showAlert } from '../core/utils/alert';

/** 모으는 중인지. 설정에서 시작해 두고 연결 끊기나 계정 삭제로 갈 수 있어 화면 밖에 둔다. */
const useExporting = create<{ exporting: boolean }>(() => ({ exporting: false }));

const ask = (title: string, message: string, yes: string) => new Promise<boolean>(resolve => {
  showAlert(title, message, [
    { text: '그만두기', style: 'cancel', onPress: () => resolve(false) },
    { text: yes, onPress: () => resolve(true) },
  ]);
});

/** 기록을 모두 모은 뒤 저장할 곳을 고르게 한다. 그만두면 false. 만들던 파일은 어떻게 끝나도 휴대폰에 남지 않는다. */
async function makeFile(coupleId: string, uid: string): Promise<boolean> {
  const file = openExportFile();
  try {
    const { missingPhotos: { length: missing }, externalPhotos: { length: outside } } = await writeCoupleExport(coupleId, uid, file.write);
    if (missing + outside > 0) {
      const lost = [missing > 0 && `찾을 수 없는 사진 ${missing}장`, outside > 0 && `예전 저장소나 바깥에 있는 사진 ${outside}장`].filter(Boolean).join(', ');
      if (!await ask('사진 몇 장은 원본이 빠져요', `${lost}이에요. 파일에는 그 목록과 주소를 남겨요.`, '그대로 만들기')) return false;
    }
    return await file.save();
  } finally {
    file.discard();
  }
}

/** 두 사람의 기록을 파일 하나로 모아 저장할 곳을 고르게 한다(record-export BR-1~4). 설정과 연결 끊기·계정 삭제 화면이 함께 쓴다. */
export function useExportRecords(): { exporting: boolean; exportRecords: () => Promise<void> } {
  const exporting = useExporting(s => s.exporting);
  const asking = useRef(false);

  const exportRecords = useCallback(async () => {
    const { user, coupleId } = useAuthStore.getState();
    if (!user || !coupleId || asking.current || useExporting.getState().exporting) return;
    asking.current = true;
    const yes = await ask('기록을 파일로 저장할까요?', '두 사람의 기록과 사진을 파일 하나로 모아요. 암호가 걸려 있지 않으니 저장할 곳을 잘 골라 주세요. 앱으로 다시 불러올 수는 없고, 연결을 끊은 뒤에도 파일은 남아요.', '파일 만들기');
    asking.current = false;
    if (!yes) return;
    useExporting.setState({ exporting: true });
    try {
      const saved = await makeFile(coupleId, user.uid);
      // iPhone 은 공유 창이 알려 준다. Android 는 폴더를 고르면 말없이 끝난다.
      if (saved && Platform.OS === 'android') showAlert('파일로 저장했어요', '고른 폴더에 twowo-records로 시작하는 파일이 있어요');
    } catch (error) {
      console.error('[export] 기록을 내보내지 못했어요', error);
      showAlert('내보내지 못했어요', error instanceof ExportError ? error.message : '인터넷 연결과 저장 공간을 확인하고 다시 해 주세요');
    } finally {
      useExporting.setState({ exporting: false });
    }
  }, []);

  return { exporting, exportRecords };
}
