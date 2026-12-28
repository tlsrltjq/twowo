import NetInfo from '@react-native-community/netinfo';
import type { User } from 'firebase/auth';

import { ensureUserDoc, getConnectedCoupleId } from '../couple';
import { ensurePermissionAndToken } from '../notifications';
import { useAuthStore } from '../stores/auth.store';
import { isAccountDeletionPending, subscribeAuthState } from './index';
import { recallCoupleId, rememberCoupleId } from './lastCouple';

/** 확인이 이보다 늦으면 이 기기가 마지막으로 확인한 연결로 먼저 들어간다. */
const SLOW_CHECK_MS = 3_000;
const RETRY_MS = 10_000;

/** 서버가 답했지만 거절한 경우. 인터넷이 돌아와도 결과가 같다. */
const isRefused = (error: unknown) =>
  ['permission-denied', 'unauthenticated'].includes((error as { code?: string } | null)?.code ?? '');

/**
 * 로그인 상태를 따라 계정과 연결을 확인한다.
 * 이전 로그인 요청이 늦게 끝나도 현재 계정의 상태·화면을 바꾸지 않는다.
 * 서버에 묻지 못하면 마지막으로 확인한 연결로 들어가고, 인터넷이 돌아오면 다시 확인한다.
 */
export function watchAuthSession(onDeletionPending: () => void): () => void {
  let generation = 0;
  let stopWaiting = () => {};

  const enterLastCouple = async (uid: string, current: () => boolean) => {
    const remembered = await recallCoupleId(uid);
    const { loading, coupleId } = useAuthStore.getState();
    if (current() && loading && (coupleId ?? remembered)) {
      useAuthStore.setState({ coupleId: coupleId ?? remembered, loading: false });
    }
  };

  const check = async (user: User, current: () => boolean): Promise<void> => {
    const slow = setTimeout(() => { void enterLastCouple(user.uid, current); }, SLOW_CHECK_MS);
    try {
      const pending = await isAccountDeletionPending(user.uid);
      if (!current()) return;
      useAuthStore.getState().setAccountDeletionPending(pending);
      if (pending) {
        useAuthStore.setState({ coupleId: null, loading: false, waitingForNetwork: false });
        onDeletionPending();
        return;
      }
      await ensureUserDoc(user.uid, user.displayName ?? '');
      if (!current()) return;
      const coupleId = await getConnectedCoupleId(user.uid);
      if (!current()) return;
      useAuthStore.setState({ coupleId, loading: false, waitingForNetwork: false });
      void rememberCoupleId(user.uid, coupleId);
      void ensurePermissionAndToken(user.uid).catch(() => {});
    } catch (error) {
      if (!current()) return;
      if (isRefused(error)) {
        console.error('[auth] 세션을 불러오지 못했어요', error);
        useAuthStore.setState({ coupleId: null, loading: false, waitingForNetwork: false });
        return;
      }
      await enterLastCouple(user.uid, current);
      if (!current()) return;
      if (useAuthStore.getState().loading) useAuthStore.setState({ waitingForNetwork: true });
      retryLater(user, current);
    } finally {
      clearTimeout(slow);
    }
  };

  const retryLater = (user: User, current: () => boolean) => {
    const retry = () => { stopWaiting(); void check(user, current); };
    const timer = setTimeout(retry, RETRY_MS);
    let reachable: boolean | null | undefined; // 구독하자마자 오는 지금 상태는 기준으로만 쓴다
    const unsubscribe = NetInfo.addEventListener(state => {
      const cameBack = reachable !== undefined && !reachable && state.isInternetReachable === true;
      reachable = state.isInternetReachable;
      if (cameBack) retry();
    });
    stopWaiting = () => { clearTimeout(timer); unsubscribe(); stopWaiting = () => {}; };
  };

  const unsubscribeAuth = subscribeAuthState(async user => {
    const request = ++generation;
    stopWaiting();
    useAuthStore.setState({
      user, coupleId: null, loading: user !== null, accountDeletionPending: false, waitingForNetwork: false,
    });
    if (user) await check(user, () => request === generation);
  });

  // 연결 화면에서 이어지거나 쓰는 중에 끊긴 것도 기억에 반영한다.
  const unsubscribeStore = useAuthStore.subscribe((next, previous) => {
    if (!next.user || next.loading || next.user.uid !== previous.user?.uid || next.coupleId === previous.coupleId) return;
    void rememberCoupleId(next.user.uid, next.coupleId);
  });

  return () => { generation++; stopWaiting(); unsubscribeAuth(); unsubscribeStore(); };
}
