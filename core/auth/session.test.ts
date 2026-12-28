import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import type { User } from 'firebase/auth';

import { ensureUserDoc, getConnectedCoupleId } from '../couple';
import { ensurePermissionAndToken } from '../notifications';
import { useAuthStore } from '../stores/auth.store';
import { isAccountDeletionPending, subscribeAuthState } from './index';
import { watchAuthSession } from './session';

jest.mock('./index', () => ({ subscribeAuthState: jest.fn(), isAccountDeletionPending: jest.fn() }));
jest.mock('../couple', () => ({ ensureUserDoc: jest.fn(), getConnectedCoupleId: jest.fn() }));
jest.mock('../notifications', () => ({ ensurePermissionAndToken: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn() } }));
const user = (uid: string) => ({ uid }) as User;
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
let notify: (user: User | null) => Promise<void>;
let stop: () => void;
const navigate = jest.fn();
const saved = new Map<string, string>();
type Net = { isInternetReachable: boolean | null };
let network: (state: Net) => void = () => {};
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
beforeEach(() => {
  jest.resetAllMocks();
  saved.clear();
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async (k: string) => saved.get(k) ?? null);
  (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k: string, v: string) => { saved.set(k, v); });
  (AsyncStorage.removeItem as jest.Mock).mockImplementation(async (k: string) => { saved.delete(k); });
  (NetInfo.addEventListener as jest.Mock).mockImplementation((cb: (s: Net) => void) => {
    network = cb;
    cb({ isInternetReachable: false }); // 실제 NetInfo 처럼 구독하자마자 지금 상태를 준다
    return jest.fn();
  });
  useAuthStore.setState({ user: null, coupleId: null, loading: false, accountDeletionPending: false });
  (subscribeAuthState as jest.Mock).mockImplementation(cb => { notify = cb; return jest.fn(); });
  (isAccountDeletionPending as jest.Mock).mockResolvedValue(false);
  (ensureUserDoc as jest.Mock).mockResolvedValue(undefined);
  (getConnectedCoupleId as jest.Mock).mockImplementation(async uid => `pair-${uid}`);
  (ensurePermissionAndToken as jest.Mock).mockResolvedValue({ status: 'denied' });
  stop = watchAuthSession(navigate);
});
afterEach(() => stop());

it('[BR-S2] 로그아웃 후 늦게 도착한 연결 조회가 이전 커플을 복구하지 않는다', async () => {
  const old = deferred<string>();
  (getConnectedCoupleId as jest.Mock).mockReturnValueOnce(old.promise);
  const pending = notify(user('a'));
  await Promise.resolve(); await Promise.resolve();
  await notify(null);
  old.resolve('old-pair');
  await pending;
  expect(useAuthStore.getState()).toMatchObject({ user: null, coupleId: null, loading: false });
  expect(ensurePermissionAndToken).not.toHaveBeenCalled();
});

it('[BR-S2] 이전 계정의 탈퇴 표식이 새 계정을 탈퇴 화면으로 보내지 않는다', async () => {
  const old = deferred<boolean>();
  (isAccountDeletionPending as jest.Mock).mockReturnValueOnce(old.promise);
  const pending = notify(user('a'));
  await notify(user('b'));
  old.resolve(true);
  await pending;
  expect(useAuthStore.getState()).toMatchObject({ user: { uid: 'b' }, coupleId: 'pair-b', accountDeletionPending: false });
  expect(navigate).not.toHaveBeenCalled();
});

it('[BR-S2] 새 계정 확인 중에는 이전 커플과 완료 상태를 사용하지 않는다', async () => {
  await notify(user('a'));
  const next = deferred<boolean>();
  (isAccountDeletionPending as jest.Mock).mockReturnValueOnce(next.promise);
  const pending = notify(user('b'));
  expect(useAuthStore.getState()).toMatchObject({ coupleId: null, loading: true });
  next.resolve(false);
  await pending;
  expect(useAuthStore.getState().coupleId).toBe('pair-b');
});

it('[BR-S2] 구독 해제 후 진행 중 조회 결과를 버린다', async () => {
  const old = deferred<boolean>();
  (isAccountDeletionPending as jest.Mock).mockReturnValueOnce(old.promise);
  const pending = notify(user('a'));
  stop();
  old.resolve(true);
  await pending;
  expect(navigate).not.toHaveBeenCalled();
  expect(ensureUserDoc).not.toHaveBeenCalled();
});

describe('[regression] [BR-12] 인터넷 없이 켜기', () => {
  const offline = Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable' });
  /** 앱을 껐다 켠다. 스토어는 비고 기기에 저장한 값만 남는다. */
  const restart = () => {
    stop();
    useAuthStore.setState({ user: null, coupleId: null, loading: true, accountDeletionPending: false, waitingForNetwork: false });
    stop = watchAuthSession(navigate);
  };

  it('마지막으로 확인한 연결로 들어간다', async () => {
    await notify(user('a'));
    restart();
    (isAccountDeletionPending as jest.Mock).mockRejectedValueOnce(offline);
    await notify(user('a'));
    expect(useAuthStore.getState()).toMatchObject({ user: { uid: 'a' }, coupleId: 'pair-a', loading: false });
  });

  it('인터넷이 돌아오면 다시 확인해 끊긴 연결을 바로잡는다', async () => {
    await notify(user('a'));
    restart();
    (isAccountDeletionPending as jest.Mock).mockRejectedValueOnce(offline);
    await notify(user('a'));
    (getConnectedCoupleId as jest.Mock).mockResolvedValue(null);
    network({ isInternetReachable: true });
    await flush();
    expect(useAuthStore.getState()).toMatchObject({ coupleId: null, loading: false });

    restart();
    (isAccountDeletionPending as jest.Mock).mockRejectedValueOnce(offline);
    await notify(user('a'));
    expect(useAuthStore.getState().coupleId).toBeNull(); // 끊긴 연결은 더 기억하지 않는다
  });

  it('기억한 연결이 없으면 연결 화면으로 보내지 않고 인터넷을 기다린다', async () => {
    (isAccountDeletionPending as jest.Mock).mockRejectedValueOnce(offline);
    await notify(user('a'));
    expect(useAuthStore.getState()).toMatchObject({ coupleId: null, loading: true, waitingForNetwork: true });
    network({ isInternetReachable: true });
    await flush();
    expect(useAuthStore.getState()).toMatchObject({ coupleId: 'pair-a', loading: false, waitingForNetwork: false });
  });

  it('다른 계정의 연결을 쓰지 않는다', async () => {
    await notify(user('a'));
    restart();
    (isAccountDeletionPending as jest.Mock).mockRejectedValueOnce(offline);
    await notify(user('b'));
    expect(useAuthStore.getState()).toMatchObject({ coupleId: null, waitingForNetwork: true });
  });

  it('접근이 막힌 계정은 기억한 연결로 들이지 않는다', async () => {
    await notify(user('a'));
    restart();
    (isAccountDeletionPending as jest.Mock).mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'permission-denied' }));
    await notify(user('a'));
    expect(useAuthStore.getState()).toMatchObject({ coupleId: null, loading: false, waitingForNetwork: false });
  });

  it('응답이 늦으면 먼저 들어가고, 확인이 끝나면 그 값으로 바꾼다', async () => {
    await notify(user('a'));
    restart();
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
    try {
      const slow = deferred<boolean>();
      (isAccountDeletionPending as jest.Mock).mockReturnValueOnce(slow.promise);
      const pending = notify(user('a'));
      expect(useAuthStore.getState()).toMatchObject({ coupleId: null, loading: true });
      jest.advanceTimersByTime(3000);
      await flush();
      expect(useAuthStore.getState()).toMatchObject({ coupleId: 'pair-a', loading: false });
      (getConnectedCoupleId as jest.Mock).mockResolvedValue('pair-new');
      slow.resolve(false);
      await pending;
      expect(useAuthStore.getState()).toMatchObject({ coupleId: 'pair-new', loading: false });
    } finally { jest.useRealTimers(); }
  });

  it('연결 화면에서 새로 이어진 연결도 기억한다', async () => {
    (getConnectedCoupleId as jest.Mock).mockResolvedValueOnce(null);
    await notify(user('a'));
    useAuthStore.getState().setCoupleId('fresh-pair');
    await flush();
    restart();
    (isAccountDeletionPending as jest.Mock).mockRejectedValueOnce(offline);
    await notify(user('a'));
    expect(useAuthStore.getState().coupleId).toBe('fresh-pair');
  });
});
