import NetInfo from '@react-native-community/netinfo';
import type { User } from 'firebase/auth';

import { disconnectCouple, ensureUserDoc, readConnection, restoreCouple, subscribeCouple } from '../couple';
import { forgetMembers } from '../members/cache';
import { useAuthStore } from '../stores/auth.store';
import { AccountDeletionPendingError, deleteAccount, subscribeAuthState } from './index';
import { recallCoupleId, rememberCoupleId } from './lastCouple';
import { placeOf } from './place';
import { recallSetup, rememberSetup } from './setup';

/** 확인이 이보다 늦으면 이 기기가 마지막으로 확인한 연결로 먼저 들어간다. */
const SLOW_CHECK_MS = 3_000;
const RETRY_MS = 10_000;

/** 서버가 답했지만 거절한 경우. 인터넷이 돌아와도 결과가 같다. */
const isRefused = (error: unknown) =>
  ['permission-denied', 'unauthenticated'].includes((error as { code?: string } | null)?.code ?? '');

/** 아무도 아닌 상태. 계정이 바뀌는 순간 앞 계정의 것을 모두 버린다. */
const NOBODY = { coupleId: null, ended: null, needsName: false, setup: null, accountDeletionPending: false, waitingForNetwork: false };

/** 방금 이어졌다. 사귄 날을 묻는 걸음부터 시작한다. */
export async function enterCouple(uid: string, coupleId: string): Promise<void> {
  await rememberSetup(uid, coupleId, 'since');
  useAuthStore.setState({ coupleId, ended: null, setup: 'since' });
}

/** 연결을 끊는다. 끝나면 끊긴 화면으로 간다. */
export async function leaveCouple(): Promise<void> {
  const { user, coupleId } = useAuthStore.getState();
  if (!user || !coupleId) return;
  await disconnectCouple(user.uid, coupleId);
  useAuthStore.setState({ coupleId: null, ended: { coupleId, by: user.uid } });
}

/** 끊은 연결을 되돌린다. 서버가 거절하면(permission-denied) 이제 되돌릴 수 없는 연결이다. */
export async function returnToCouple(): Promise<void> {
  const { user, ended } = useAuthStore.getState();
  if (!user || !ended) return;
  await restoreCouple(user.uid, ended.coupleId);
  useAuthStore.setState({ coupleId: ended.coupleId, ended: null });
}

/** 지우는 동안에는 내 손으로 끊은 연결을 "끊겼어요"로 알리지 않는다. */
let removing = false;

/** 계정을 지운다. 끝까지 지우지 못하면 마저 지우는 화면에 머문다. */
export async function removeAccount(password: string): Promise<void> {
  const uid = useAuthStore.getState().user?.uid;
  removing = true;
  try {
    await deleteAccount(password);
    // 이 휴대폰에 남겨 둔 두 사람의 이름과 사진, 마지막 연결도 지운다.
    if (uid) await Promise.all([forgetMembers(uid), rememberCoupleId(uid, null), rememberSetup(uid, '', null)]);
  } catch (error) {
    if (error instanceof AccountDeletionPendingError) useAuthStore.setState({ ...NOBODY, accountDeletionPending: true });
    throw error;
  } finally {
    removing = false;
  }
}

/** 연결한 뒤의 한 걸음을 마쳤거나 건너뛰었다 */
export function passSetup(): void {
  const { user, coupleId, setup } = useAuthStore.getState();
  if (!user || !coupleId) return;
  const next = setup === 'since' ? 'cover' : null;
  useAuthStore.setState({ setup: next });
  void rememberSetup(user.uid, coupleId, next);
}

/**
 * 로그인 상태를 따라 계정과 연결을 확인하고, 이어진 커플이 끊기거나 되돌아오는 것을 지켜본다.
 * 화면은 옮기지 않는다. 상태만 바꾸면 들어갈 수 있는 화면이 따라 바뀐다(place.ts).
 * 이전 로그인 요청이 늦게 끝나도 현재 계정의 상태를 바꾸지 않는다.
 * 서버에 묻지 못하면 마지막으로 확인한 연결로 들어가고, 인터넷이 돌아오면 다시 확인한다.
 */
export function watchAuthSession(): () => void {
  let generation = 0;
  let stopWaiting = () => {};

  const enterLastCouple = async (uid: string, current: () => boolean) => {
    const remembered = await recallCoupleId(uid);
    const setup = remembered ? await recallSetup(uid, remembered) : null;
    if (current() && useAuthStore.getState().loading && remembered) useAuthStore.setState({ coupleId: remembered, setup, loading: false });
  };

  const check = async (user: User, current: () => boolean): Promise<void> => {
    const slow = setTimeout(() => { void enterLastCouple(user.uid, current); }, SLOW_CHECK_MS);
    try {
      const account = await ensureUserDoc(user.uid, user.displayName ?? '');
      if (!current()) return;
      if (account.deleting) {
        useAuthStore.setState({ ...NOBODY, accountDeletionPending: true, loading: false });
        return;
      }
      const connection = await readConnection(account.coupleId);
      if (!current()) return;
      // 먼저 들어가 있었다면 그동안 지난 걸음을 되돌리지 않는다.
      const { coupleId: entered, setup: at } = useAuthStore.getState();
      const setup = connection.coupleId === null ? null : connection.coupleId === entered ? at : await recallSetup(user.uid, connection.coupleId);
      if (!current()) return;
      useAuthStore.setState({ ...connection, setup, needsName: account.name === '', loading: false, waitingForNetwork: false });
      void rememberCoupleId(user.uid, connection.coupleId);
    } catch (error) {
      if (!current()) return;
      if (isRefused(error)) {
        console.error('[auth] 세션을 불러오지 못했어요', error);
        useAuthStore.setState({ ...NOBODY, loading: false });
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
    // 로그인 화면에서 들어올 때는 확인이 끝날 때까지 그 화면에 머문다.
    const signingIn = user !== null && placeOf(useAuthStore.getState()) === 'welcome';
    useAuthStore.setState({ ...NOBODY, user, loading: user !== null, signingIn });
    if (user) await check(user, () => request === generation);
  });

  let watched: string | null = null;
  let stopCouple = () => {};
  /** 이어진(끊긴) 커플 문서를 지켜본다. 상대가 끊거나, 끊은 사람이 되돌리면 두 사람 모두 따라간다. */
  const followCouple = () => {
    const { coupleId, ended } = useAuthStore.getState();
    const id = coupleId ?? ended?.coupleId ?? null;
    if (id === watched) return;
    stopCouple();
    watched = id;
    stopCouple = id === null ? () => {} : subscribeCouple(id, couple => {
      const now = useAuthStore.getState();
      if (removing || id !== (now.coupleId ?? now.ended?.coupleId)) return;
      const by = couple.disconnectedBy ?? null;
      if (couple.status === 'active' && now.ended) useAuthStore.setState({ coupleId: id, ended: null });
      if (couple.status === 'disconnected' && (now.coupleId || now.ended?.by !== by)) useAuthStore.setState({ coupleId: null, ended: { coupleId: id, by } });
    });
  };

  // 연결 화면에서 이어지거나 쓰는 중에 끊긴 것도 기억에 반영한다.
  const unsubscribeStore = useAuthStore.subscribe((next, previous) => {
    followCouple();
    if (!next.user || next.loading || next.user.uid !== previous.user?.uid || next.coupleId === previous.coupleId) return;
    void rememberCoupleId(next.user.uid, next.coupleId);
  });

  return () => { generation++; stopWaiting(); unsubscribeAuth(); unsubscribeStore(); stopCouple(); };
}
