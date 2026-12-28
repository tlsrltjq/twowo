import { useAuthStore } from '../stores/auth.store';
import { clearPhotoCache } from './index';

export function watchPhotoCacheSession(): () => void {
  const unsubscribe = useAuthStore.subscribe((next, previous) => {
    if (next.user?.uid !== previous.user?.uid || next.coupleId !== previous.coupleId) clearPhotoCache();
  });
  return () => { unsubscribe(); clearPhotoCache(); };
}
