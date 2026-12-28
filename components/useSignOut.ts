import { useCallback } from 'react';
import { Alert } from 'react-native';

import { signOut } from '../core/auth';
import { useAuthStore } from '../core/stores/auth.store';

/** 한 번 묻고 로그아웃한다. 끝나면 첫 화면이 저절로 열린다. */
export function useSignOut(): () => void {
  const deleting = useAuthStore(s => s.accountDeletionPending);
  return useCallback(() => {
    Alert.alert('로그아웃할까요?', deleting ? '아직 다 지우지 못했어요. 다시 로그인하면 이어서 지울 수 있어요.' : '남긴 기록은 지워지지 않아요.', [
      { text: '취소', style: 'cancel' },
      { text: '로그아웃', style: 'destructive', onPress: () => {
        signOut().catch(error => { console.error('[auth] 로그아웃하지 못했어요', error); Alert.alert('로그아웃하지 못했어요', '다시 해 주세요'); });
      } },
    ]);
  }, [deleting]);
}
