import { ensureUserDoc, getConnectedCoupleId } from '../couple';
import { ensurePermissionAndToken } from '../notifications';
import { useAuthStore } from '../stores/auth.store';
import { isAccountDeletionPending, subscribeAuthState } from './index';

/** 이전 로그인 요청이 늦게 끝나도 현재 계정의 상태·화면을 바꾸지 않는다. */
export function watchAuthSession(onDeletionPending: () => void): () => void {
  let generation = 0;
  const unsubscribe = subscribeAuthState(async user => {
    const request = ++generation;
    const current = () => request === generation;
    useAuthStore.setState({ user, coupleId: null, loading: true, accountDeletionPending: false });
    try {
      if (!user) return;
      const pending = await isAccountDeletionPending(user.uid);
      if (!current()) return;
      useAuthStore.getState().setAccountDeletionPending(pending);
      if (pending) { onDeletionPending(); return; }
      await ensureUserDoc(user.uid, user.displayName ?? '');
      if (!current()) return;
      const coupleId = await getConnectedCoupleId(user.uid);
      if (!current()) return;
      useAuthStore.getState().setCoupleId(coupleId);
      void ensurePermissionAndToken(user.uid).catch(() => {});
    } catch (error) {
      if (current()) {
        console.error('[auth] 세션을 불러오지 못했어요', error);
        useAuthStore.getState().setCoupleId(null);
      }
    } finally {
      if (current()) useAuthStore.getState().setLoading(false);
    }
  });
  return () => { generation++; unsubscribe(); };
}
