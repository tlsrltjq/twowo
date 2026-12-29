// 사진은 지금 이어진 두 사람의 것만 둔다.
import { AuthState, useAuthStore } from '../stores/auth.store';
import { closePhotoFiles, settlePhotoFiles } from './files';
import { clearPhotoCache } from './index';

/**
 * 계정이나 커플이 달라지면 메모리의 사진을 비우고, 휴대폰에 남긴 남의 사진을 지운다.
 * 앱을 켤 때도 확인이 끝나기까지 아무도 아닌 상태를 거친다. 그때 지우면 남긴 것이 켤 때마다 사라지므로 확인이 끝난 뒤에만 지운다.
 */
export function watchPhotoCacheSession(): () => void {
  const settle = (now: AuthState, before?: AuthState) => {
    if (!now.loading) settlePhotoFiles(now.user && now.coupleId ? { uid: now.user.uid, coupleId: now.coupleId } : null);
    else if (before?.user && before.user.uid !== now.user?.uid) settlePhotoFiles(null); // 쓰던 사람이 나갔다
  };
  settle(useAuthStore.getState());
  const unsubscribe = useAuthStore.subscribe((next, previous) => {
    if (next.user?.uid !== previous.user?.uid || next.coupleId !== previous.coupleId) clearPhotoCache();
    settle(next, previous);
  });
  return () => { unsubscribe(); clearPhotoCache(); closePhotoFiles(); };
}
