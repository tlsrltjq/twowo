import { getDoc } from 'firebase/firestore';

import { resetMockDb, seedMockDb } from '../../../__mocks__/firebase';
import { AuthState, useAuthStore } from '../../stores/auth.store';
import { closePhotoFiles, readPhotoFile, settlePhotoFiles, writePhotoFile } from '../files';
import { clearPhotoCache, readyPhotoUri, resolvePhotoUri } from '../index';
import { watchPhotoCacheSession } from '../sessionCache';

jest.mock('firebase/firestore', () => require('../../../__mocks__/firebase'));
jest.mock('../../config/firebase', () => ({ db: {} }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' } }));
const NOBODY = useAuthStore.getState();
beforeEach(() => { useAuthStore.setState(NOBODY, true); resetMockDb(); clearPhotoCache(); settlePhotoFiles(null); });
afterEach(closePhotoFiles);

it.each(['logout', 'account', 'couple'])('[BR-S2] %s 경계가 바뀌면 이전 사진 캐시를 재사용하지 않는다', async boundary => {
  useAuthStore.setState({ user: { uid: 'a' } as never, coupleId: 'pair', loading: false });
  const stop = watchPhotoCacheSession();
  try {
    seedMockDb('couples/pair/photoData/p', { data: 'QUJD' });
    expect(readyPhotoUri('fsphoto:pair/p')).toBeNull();
    expect(await resolvePhotoUri('fsphoto:pair/p')).toContain('QUJD');
    expect(readyPhotoUri('fsphoto:pair/p')).toContain('QUJD');
    if (boundary === 'logout') useAuthStore.setState({ user: null });
    else if (boundary === 'account') useAuthStore.setState({ user: { uid: 'b' } as never });
    else useAuthStore.setState({ coupleId: null });
    expect(readyPhotoUri('fsphoto:pair/p')).toBeNull();
    (getDoc as jest.Mock).mockRejectedValueOnce(new Error('permission-denied'));
    await expect(resolvePhotoUri('fsphoto:pair/p')).rejects.toThrow('permission-denied');
  } finally { stop(); }
});

it('[BR-S2] 계정 전환 전 시작된 사진 읽기가 늦게 끝나도 캐시를 다시 채우지 않는다', async () => {
  let finish!: (value: unknown) => void;
  (getDoc as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const pending = resolvePhotoUri('fsphoto:pair/pending');
  clearPhotoCache();
  finish({ exists: () => true, data: () => ({ data: 'OLD' }) });
  expect(await pending).toBeNull();
  (getDoc as jest.Mock).mockRejectedValueOnce(new Error('permission-denied'));
  await expect(resolvePhotoUri('fsphoto:pair/pending')).rejects.toThrow();
});

describe('휴대폰에 남긴 사진', () => {
  const user = { uid: 'a' } as never;
  const inside: Partial<AuthState> = { user, coupleId: 'pair', loading: false };
  /** 두 사람의 사진 한 장이 남아 있는 휴대폰에서, 상태가 차례로 바뀐 뒤에도 남았는지 */
  const keptAfter = (...states: Partial<AuthState>[]) => {
    settlePhotoFiles({ uid: 'a', coupleId: 'pair' }); writePhotoFile('p', 'QUJD'); closePhotoFiles();
    const stop = watchPhotoCacheSession();
    states.forEach(state => useAuthStore.setState(state));
    stop();
    settlePhotoFiles({ uid: 'a', coupleId: 'pair' });
    return readPhotoFile('p') !== null;
  };
  const nobody: Partial<AuthState> = { coupleId: null, ended: null, accountDeletionPending: false, waitingForNetwork: false };
  const launch: Partial<AuthState>[] = [{ ...nobody, user, loading: true }];

  it('[BR-PV6] 켤 때 아무도 아닌 상태를 거쳐도 지우지 않는다', () => {
    expect(keptAfter()).toBe(true);
    expect(keptAfter(...launch, inside)).toBe(true);
  });

  it('[BR-PV6] 인터넷이 없어 확인을 기다리거나 기억한 연결로 먼저 들어가도 그대로 둔다', () => {
    expect(keptAfter(...launch, { waitingForNetwork: true })).toBe(true);
    expect(keptAfter(...launch, { coupleId: 'pair', loading: false }, { ...inside, waitingForNetwork: false })).toBe(true);
  });

  it.each<[string, Partial<AuthState>[]]>([
    ['로그아웃', [inside, { ...nobody, user: null, loading: false }]],
    ['로그아웃된 채 켬', [{ ...nobody, user: null, loading: false }]],
    ['확인을 기다리다 로그아웃', [...launch, { ...nobody, user: null, loading: false }]],
    ['다른 계정으로 바로 바뀜', [inside, { ...nobody, user: { uid: 'b' } as never, loading: true }]],
    ['연결이 끊김', [inside, { coupleId: null, ended: { coupleId: 'pair', by: 'b' } }]],
    ['끊긴 채 켬', [...launch, { coupleId: null, ended: { coupleId: 'pair', by: 'b' }, loading: false }]],
    ['다른 커플이 됨', [inside, { coupleId: 'new' }]],
    ['계정을 지우다 멈춤', [inside, { ...nobody, accountDeletionPending: true }]],
    ['서버가 이 계정을 거절함', [...launch, { ...nobody, loading: false }]],
  ])('[BR-S2] %s: 파일이 남지 않는다', (_, states) => {
    expect(keptAfter(...states)).toBe(false);
  });
});
