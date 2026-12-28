import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import type { User } from 'firebase/auth';

import { disconnectCouple, ensureUserDoc, readConnection, restoreCouple, subscribeCouple } from '../couple';
import { useAuthStore } from '../stores/auth.store';
import { AccountDeletionPendingError, deleteAccount, subscribeAuthState } from './index';
import { placeOf } from './place';
import { enterCouple, leaveCouple, passSetup, recheckConnection, removeAccount, returnToCouple, watchAuthSession } from './session';
import { rememberSetup } from './setup';

jest.mock('./index', () => ({ subscribeAuthState: jest.fn(), deleteAccount: jest.fn(), AccountDeletionPendingError: class extends Error {} }));
jest.mock('../couple', () => ({
  ensureUserDoc: jest.fn(), readConnection: jest.fn(), subscribeCouple: jest.fn(), disconnectCouple: jest.fn(), restoreCouple: jest.fn(),
}));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn() } }));
const user = (uid: string) => ({ uid }) as User;
const account = (patch: Record<string, unknown> = {}) => ({ name: '민서', coupleId: 'pair', deleting: false, ...patch });
const connected = (coupleId: string | null) => ({ coupleId, ended: null });
const place = () => placeOf(useAuthStore.getState());
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
let notify: (user: User | null) => Promise<void>;
let stop: () => void;
/** 구독 중인 커플 문서와 그 문서가 바뀌었음을 알리는 함수 */
const couples = new Map<string, (couple: Record<string, unknown>) => void>();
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
  couples.clear();
  useAuthStore.setState({ user: null, coupleId: null, ended: null, needsName: false, setup: null, loading: false, signingIn: false, accountDeletionPending: false });
  (subscribeAuthState as jest.Mock).mockImplementation(cb => { notify = cb; return jest.fn(); });
  (ensureUserDoc as jest.Mock).mockImplementation(async uid => account({ coupleId: `pair-${uid}` }));
  (readConnection as jest.Mock).mockImplementation(async coupleId => connected(coupleId));
  (subscribeCouple as jest.Mock).mockImplementation((id, tell) => { couples.set(id, tell); return () => { couples.delete(id); }; });
  stop = watchAuthSession();
});
afterEach(() => stop());

it('[BR-S2] 로그아웃 후 늦게 도착한 연결 조회가 이전 커플을 복구하지 않는다', async () => {
  const old = deferred<unknown>();
  (readConnection as jest.Mock).mockReturnValueOnce(old.promise);
  const pending = notify(user('a'));
  await Promise.resolve(); await Promise.resolve();
  await notify(null);
  old.resolve(connected('old-pair'));
  await pending;
  expect(useAuthStore.getState()).toMatchObject({ user: null, coupleId: null, loading: false });
});

it('[BR-S2] 이전 계정의 탈퇴 표식이 새 계정을 탈퇴 화면으로 보내지 않는다', async () => {
  const old = deferred<unknown>();
  (ensureUserDoc as jest.Mock).mockReturnValueOnce(old.promise);
  const pending = notify(user('a'));
  await notify(user('b'));
  old.resolve(account({ deleting: true }));
  await pending;
  expect(useAuthStore.getState()).toMatchObject({ user: { uid: 'b' }, coupleId: 'pair-b', accountDeletionPending: false });
});

it('[BR-S2] 새 계정 확인 중에는 이전 커플과 완료 상태를 사용하지 않는다', async () => {
  await notify(user('a'));
  const next = deferred<unknown>();
  (ensureUserDoc as jest.Mock).mockReturnValueOnce(next.promise);
  const pending = notify(user('b'));
  expect(useAuthStore.getState()).toMatchObject({ coupleId: null, loading: true });
  expect(place()).toBeNull();
  next.resolve(account({ coupleId: 'pair-b' }));
  await pending;
  expect(useAuthStore.getState().coupleId).toBe('pair-b');
});

it('[BR-S2] 구독 해제 후 진행 중 조회 결과를 버린다', async () => {
  const old = deferred<unknown>();
  (ensureUserDoc as jest.Mock).mockReturnValueOnce(old.promise);
  const pending = notify(user('a'));
  stop();
  old.resolve(account({ deleting: true }));
  await pending;
  expect(readConnection).not.toHaveBeenCalled();
  expect(useAuthStore.getState().accountDeletionPending).toBe(false);
});

describe('[BR-TB3] 상태마다 있을 곳', () => {
  it('앱을 켜고 확인하는 동안에는 아직 정하지 않고, 로그인한 뒤의 확인은 로그인 화면에서 기다린다', async () => {
    useAuthStore.setState({ loading: true });
    const slow = deferred<unknown>();
    (ensureUserDoc as jest.Mock).mockReturnValueOnce(slow.promise);
    void notify(user('a'));
    expect(place()).toBeNull();
    await notify(null);
    expect(place()).toBe('welcome');
    const next = deferred<unknown>();
    (ensureUserDoc as jest.Mock).mockReturnValueOnce(next.promise);
    const pending = notify(user('b'));
    expect(place()).toBe('welcome');
    next.resolve(account({ name: '', coupleId: null }));
    await pending;
    expect(place()).toBe('profile');
  });

  it.each([
    ['지우던 계정', account({ deleting: true }), connected(null), 'deleting'],
    ['이름을 적지 않은 사람', account({ name: '', coupleId: null }), connected(null), 'profile'],
    ['연결하지 않은 사람', account({ coupleId: null }), connected(null), 'connect'],
    ['끊긴 사람', account(), { coupleId: null, ended: { coupleId: 'pair', by: 'b' } }, 'ended'],
    ['이어진 사람', account(), connected('pair'), 'app'],
  ])('%s', async (_name, me, connection, expected) => {
    (ensureUserDoc as jest.Mock).mockResolvedValue(me);
    (readConnection as jest.Mock).mockResolvedValue(connection);
    await notify(user('a'));
    expect(place()).toBe(expected);
  });
});

describe('[BR-SU1] 연결한 뒤의 걸음', () => {
  /** 앱을 껐다 켠다. 기기에 적어 둔 것만 남는다. */
  const restart = async () => {
    stop();
    useAuthStore.setState({ user: null, coupleId: null, setup: null, loading: true });
    stop = watchAuthSession();
    await notify(user('a'));
  };

  it('사귄 날, 커버 사진을 차례로 묻고, 앱을 다시 켜도 마친 걸음부터 이어 간다', async () => {
    (ensureUserDoc as jest.Mock).mockResolvedValue(account());
    (readConnection as jest.Mock).mockResolvedValueOnce(connected(null));
    await notify(user('a'));
    expect(place()).toBe('connect');
    await enterCouple('a', 'pair');
    expect(place()).toBe('since');
    await restart();
    expect(place()).toBe('since');
    passSetup('since');
    expect(place()).toBe('cover');
    await restart();
    expect(place()).toBe('cover');
    passSetup('since'); // 늦게 끝난 앞 걸음의 답
    expect(place()).toBe('cover');
    passSetup('cover');
    expect(place()).toBe('app');
    passSetup('since'); // 두 걸음을 다 지난 뒤에 닿은 답
    expect(place()).toBe('app');
    await restart();
    expect(place()).toBe('app');
  });

  it('[regression] 이어진 뒤에 늦게 온 답이 이미 지난 걸음으로 되돌리지 않는다', async () => {
    await notify(user('a'));
    await enterCouple('a', 'pair');
    passSetup('since'); passSetup('cover');
    await enterCouple('a', 'pair');
    expect(place()).toBe('app');
  });

  it('[regression] [BR-S2] 앞 계정의 연결이 늦게 끝나도 지금 계정에 쓰지 않는다', async () => {
    await notify(user('a'));
    await notify(user('b'));
    await enterCouple('a', 'pair-of-a');
    expect(useAuthStore.getState()).toMatchObject({ user: { uid: 'b' }, coupleId: 'pair-b', setup: null });
  });

  it('초대를 만들고 앱을 닫은 사이 상대가 들어왔어도 사귄 날부터 묻는다', async () => {
    (ensureUserDoc as jest.Mock).mockResolvedValue(account());
    await rememberSetup('a', 'pair', 'since');
    await notify(user('a'));
    expect(place()).toBe('since');
  });

  it('앞 연결에서 하다 만 걸음을 새 연결에 이어 붙이지 않는다', async () => {
    await rememberSetup('a', 'old-pair', 'cover');
    (ensureUserDoc as jest.Mock).mockResolvedValue(account());
    await notify(user('a'));
    expect(place()).toBe('app');
  });
});

describe('이어진 커플을 지켜본다', () => {
  beforeEach(async () => {
    (ensureUserDoc as jest.Mock).mockResolvedValue(account());
    await notify(user('a'));
  });

  it('[BR-D2] 상대가 끊으면 끊긴 화면으로, 되돌리면 원래대로 간다', async () => {
    couples.get('pair')!({ status: 'disconnected', disconnectedBy: 'b' });
    expect(useAuthStore.getState()).toMatchObject({ coupleId: null, ended: { coupleId: 'pair', by: 'b' } });
    expect(place()).toBe('ended');
    couples.get('pair')!({ status: 'active' });
    expect(useAuthStore.getState()).toMatchObject({ coupleId: 'pair', ended: null });
    expect(place()).toBe('app');
    expect(subscribeCouple).toHaveBeenCalledTimes(1);
  });

  it('[BR-D1/D4] 내가 끊고 되돌려도 화면이 따라가고, 실패하면 그대로 있는다', async () => {
    await leaveCouple();
    expect(disconnectCouple).toHaveBeenCalledWith('a', 'pair');
    expect(useAuthStore.getState()).toMatchObject({ coupleId: null, ended: { coupleId: 'pair', by: 'a' } });
    (restoreCouple as jest.Mock).mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'permission-denied' }));
    await expect(returnToCouple()).rejects.toThrow('denied');
    expect(place()).toBe('ended');
    await returnToCouple();
    expect(restoreCouple).toHaveBeenCalledWith('a', 'pair');
    expect(place()).toBe('app');
    (disconnectCouple as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    await expect(leaveCouple()).rejects.toThrow('offline');
    expect(place()).toBe('app');
  });

  it('[BR-D1] 상대가 먼저 끊었으면 끊은 사람을 바로잡는다', async () => {
    await leaveCouple();
    couples.get('pair')!({ status: 'disconnected', disconnectedBy: 'b' });
    expect(useAuthStore.getState().ended).toEqual({ coupleId: 'pair', by: 'b' });
  });

  it('[regression] [BR-D1] 둘이 함께 끊어 상대의 것이 먼저 닿았으면, 내가 끊은 것으로 고쳐 적지 않는다. 되돌리기는 끊은 사람만 할 수 있다', async () => {
    (disconnectCouple as jest.Mock).mockImplementationOnce(async () => { couples.get('pair')!({ status: 'disconnected', disconnectedBy: 'b' }); });
    await leaveCouple();
    expect(useAuthStore.getState()).toMatchObject({ coupleId: null, ended: { coupleId: 'pair', by: 'b' } });
  });

  it('[regression] [BR-D4] 다시 확인해 보니 상대가 되돌려 두었으면, 처음 이어진 것처럼 사귄 날부터 묻지 않는다', async () => {
    useAuthStore.setState({ coupleId: null, ended: { coupleId: 'pair', by: 'b' } });
    expect(await recheckConnection('a')).toBe(true);
    expect(useAuthStore.getState()).toMatchObject({ coupleId: 'pair', ended: null, setup: null });
    expect(place()).toBe('app');
  });

  it('[regression] [BR-A3] 지우다 끊겨 무엇이 남았는지 보지 못했으면, 인터넷이 돌아왔을 때 다시 본다', async () => {
    (deleteAccount as jest.Mock).mockImplementationOnce(async () => {
      couples.get('pair')!({ status: 'disconnected', disconnectedBy: 'b' });
      throw new Error('끊김');
    });
    (ensureUserDoc as jest.Mock).mockRejectedValueOnce(new Error('끊김'));
    await expect(removeAccount('pw')).rejects.toThrow('끊김');
    await flush();
    expect(place()).toBe('app');
    (readConnection as jest.Mock).mockResolvedValueOnce({ coupleId: null, ended: { coupleId: 'pair', by: 'b' } });
    network({ isInternetReachable: true });
    await flush();
    expect(place()).toBe('ended');
  });

  it('[regression] [BR-A1] 비밀번호를 확인하는 사이 상대가 끊었으면, 틀린 뒤에 끊긴 화면으로 간다', async () => {
    (deleteAccount as jest.Mock).mockImplementationOnce(async () => {
      couples.get('pair')!({ status: 'disconnected', disconnectedBy: 'b' });
      throw Object.assign(new Error('wrong'), { code: 'auth/wrong-password' });
    });
    (readConnection as jest.Mock).mockResolvedValueOnce({ coupleId: null, ended: { coupleId: 'pair', by: 'b' } });
    await expect(removeAccount('pw')).rejects.toThrow('wrong');
    await flush();
    expect(place()).toBe('ended');
    expect(useAuthStore.getState().ended).toEqual({ coupleId: 'pair', by: 'b' });
  });

  it('[regression] [BR-A3] 지우겠다는 표시가 서버에 남았는데 답만 끊겼으면, 연결 화면이 아니라 마저 지우는 화면으로 간다', async () => {
    (deleteAccount as jest.Mock).mockImplementationOnce(async () => {
      couples.get('pair')!({ status: 'disconnected', disconnectedBy: 'a' });
      throw Object.assign(new Error('답이 끊김'), { code: 'unavailable' });
    });
    (ensureUserDoc as jest.Mock).mockResolvedValueOnce({ name: '', coupleId: null, deleting: true });
    await expect(removeAccount('pw')).rejects.toThrow('답이 끊김');
    await flush();
    expect(place()).toBe('deleting');
  });

  it('[BR-A3] 계정을 지우는 동안에는 끊긴 화면으로 보내지 않고, 덜 지웠으면 마저 지우는 화면에 머문다', async () => {
    (deleteAccount as jest.Mock).mockImplementationOnce(async () => {
      couples.get('pair')!({ status: 'disconnected', disconnectedBy: 'a' });
      expect(place()).toBe('app');
      throw new AccountDeletionPendingError(null);
    });
    await expect(removeAccount('pw')).rejects.toBeInstanceOf(AccountDeletionPendingError);
    expect(useAuthStore.getState()).toMatchObject({ coupleId: null, ended: null });
    expect(place()).toBe('deleting');
  });

  it('[BR-A1] 비밀번호가 틀려 지우지 못했으면 있던 곳에 그대로 있는다', async () => {
    (deleteAccount as jest.Mock).mockRejectedValueOnce(Object.assign(new Error('wrong'), { code: 'auth/wrong-password' }));
    await expect(removeAccount('pw')).rejects.toThrow('wrong');
    expect(place()).toBe('app');
  });

  it('새 연결로 옮기면 앞 커플은 더 보지 않는다', async () => {
    const tellOld = couples.get('pair')!;
    await enterCouple('a', 'next');
    expect([...couples.keys()]).toEqual(['next']);
    tellOld({ status: 'disconnected', disconnectedBy: 'b' });
    expect(useAuthStore.getState()).toMatchObject({ coupleId: 'next', ended: null });
    await notify(null);
    expect(couples.size).toBe(0);
  });
});

describe('[regression] [BR-12] 인터넷 없이 켜기', () => {
  const offline = Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable' });
  /** 앱을 껐다 켠다. 스토어는 비고 기기에 저장한 값만 남는다. */
  const restart = () => {
    stop();
    useAuthStore.setState({ user: null, coupleId: null, ended: null, loading: true, accountDeletionPending: false, waitingForNetwork: false });
    stop = watchAuthSession();
  };

  it('마지막으로 확인한 연결로 들어간다', async () => {
    await notify(user('a'));
    restart();
    (ensureUserDoc as jest.Mock).mockRejectedValueOnce(offline);
    await notify(user('a'));
    expect(useAuthStore.getState()).toMatchObject({ user: { uid: 'a' }, coupleId: 'pair-a', loading: false });
  });

  it('인터넷이 돌아오면 다시 확인해 끊긴 연결을 바로잡는다', async () => {
    await notify(user('a'));
    restart();
    (ensureUserDoc as jest.Mock).mockRejectedValueOnce(offline);
    await notify(user('a'));
    (readConnection as jest.Mock).mockResolvedValue(connected(null));
    network({ isInternetReachable: true });
    await flush();
    expect(useAuthStore.getState()).toMatchObject({ coupleId: null, loading: false });

    restart();
    (ensureUserDoc as jest.Mock).mockRejectedValueOnce(offline);
    await notify(user('a'));
    expect(useAuthStore.getState().coupleId).toBeNull(); // 끊긴 연결은 더 기억하지 않는다
  });

  it('기억한 연결이 없으면 연결 화면으로 보내지 않고 인터넷을 기다린다', async () => {
    (ensureUserDoc as jest.Mock).mockRejectedValueOnce(offline);
    await notify(user('a'));
    expect(useAuthStore.getState()).toMatchObject({ coupleId: null, loading: true, waitingForNetwork: true });
    network({ isInternetReachable: true });
    await flush();
    expect(useAuthStore.getState()).toMatchObject({ coupleId: 'pair-a', loading: false, waitingForNetwork: false });
  });

  it('다른 계정의 연결을 쓰지 않는다', async () => {
    await notify(user('a'));
    restart();
    (ensureUserDoc as jest.Mock).mockRejectedValueOnce(offline);
    await notify(user('b'));
    expect(useAuthStore.getState()).toMatchObject({ coupleId: null, waitingForNetwork: true });
  });

  it('접근이 막힌 계정은 기억한 연결로 들이지 않는다', async () => {
    await notify(user('a'));
    restart();
    (ensureUserDoc as jest.Mock).mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'permission-denied' }));
    await notify(user('a'));
    expect(useAuthStore.getState()).toMatchObject({ coupleId: null, loading: false, waitingForNetwork: false });
  });

  it('응답이 늦으면 먼저 들어가고, 확인이 끝나면 그 값으로 바꾼다', async () => {
    await notify(user('a'));
    restart();
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
    try {
      const slow = deferred<unknown>();
      (ensureUserDoc as jest.Mock).mockReturnValueOnce(slow.promise);
      const pending = notify(user('a'));
      expect(useAuthStore.getState()).toMatchObject({ coupleId: null, loading: true });
      jest.advanceTimersByTime(3000);
      await flush();
      expect(useAuthStore.getState()).toMatchObject({ coupleId: 'pair-a', loading: false });
      slow.resolve(account({ coupleId: 'pair-new' }));
      await pending;
      expect(useAuthStore.getState()).toMatchObject({ coupleId: 'pair-new', loading: false });
    } finally { jest.useRealTimers(); }
  });

  it('연결 화면에서 새로 이어진 연결도 기억한다', async () => {
    (readConnection as jest.Mock).mockResolvedValueOnce(connected(null));
    await notify(user('a'));
    await enterCouple('a', 'fresh-pair');
    await flush();
    restart();
    (ensureUserDoc as jest.Mock).mockRejectedValueOnce(offline);
    await notify(user('a'));
    expect(useAuthStore.getState().coupleId).toBe('fresh-pair');
  });
});
