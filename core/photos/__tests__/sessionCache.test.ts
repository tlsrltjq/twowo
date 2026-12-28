import { getDoc } from 'firebase/firestore';

import { resetMockDb, seedMockDb } from '../../../__mocks__/firebase';
import { useAuthStore } from '../../stores/auth.store';
import { clearPhotoCache, readyPhotoUri, resolvePhotoUri } from '../index';
import { watchPhotoCacheSession } from '../sessionCache';

jest.mock('firebase/firestore', () => require('../../../__mocks__/firebase'));
jest.mock('../../config/firebase', () => ({ db: {} }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' } }));
beforeEach(() => { resetMockDb(); clearPhotoCache(); });

it.each(['logout', 'account', 'couple'])('[BR-S2] %s 경계가 바뀌면 이전 사진 캐시를 재사용하지 않는다', async boundary => {
  useAuthStore.setState({ user: { uid: 'a' } as never, coupleId: 'pair' });
  const stop = watchPhotoCacheSession();
  try {
    seedMockDb('couples/pair/photoData/p', { data: 'QUJD' });
    expect(readyPhotoUri('fsphoto:pair/p')).toBeNull();
    expect(await resolvePhotoUri('fsphoto:pair/p')).toContain('QUJD');
    expect(readyPhotoUri('fsphoto:pair/p')).toContain('QUJD');
    if (boundary === 'logout') useAuthStore.getState().setUser(null);
    else if (boundary === 'account') useAuthStore.getState().setUser({ uid: 'b' } as never);
    else useAuthStore.getState().setCoupleId(null);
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
