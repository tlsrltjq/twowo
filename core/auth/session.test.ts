import type { User } from 'firebase/auth';

import { ensureUserDoc, getConnectedCoupleId } from '../couple';
import { ensurePermissionAndToken } from '../notifications';
import { useAuthStore } from '../stores/auth.store';
import { isAccountDeletionPending, subscribeAuthState } from './index';
import { watchAuthSession } from './session';

jest.mock('./index', () => ({ subscribeAuthState: jest.fn(), isAccountDeletionPending: jest.fn() }));
jest.mock('../couple', () => ({ ensureUserDoc: jest.fn(), getConnectedCoupleId: jest.fn() }));
jest.mock('../notifications', () => ({ ensurePermissionAndToken: jest.fn() }));
const user = (uid: string) => ({ uid }) as User;
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
let notify: (user: User | null) => Promise<void>;
let stop: () => void;
const navigate = jest.fn();
beforeEach(() => {
  jest.resetAllMocks();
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
