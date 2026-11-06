import { deleteAccount } from './index';

const mockReauthenticate = jest.fn();
const mockRefreshToken = jest.fn();
const mockPrepare = jest.fn();
const mockDeleteUser = jest.fn();
const mockUser = { uid: 'alice', email: 'alice@example.test' };

jest.mock('../config/firebase', () => ({ auth: { get currentUser() { return mockUser; } }, db: {} }));
jest.mock('firebase/auth', () => ({
  EmailAuthProvider: { credential: jest.fn(() => 'credential') },
  reauthenticateWithCredential: (...args: unknown[]) => mockReauthenticate(...args),
  getIdToken: (...args: unknown[]) => mockRefreshToken(...args),
  deleteUser: (...args: unknown[]) => mockDeleteUser(...args),
}));
jest.mock('firebase/firestore', () => ({ doc: jest.fn(), deleteDoc: jest.fn().mockRejectedValue(new Error('permission-denied')) }));
jest.mock('./accountDeletion', () => ({ prepareAccountDeletion: (...args: unknown[]) => mockPrepare(...args) }), { virtual: true });

beforeEach(() => {
  jest.clearAllMocks();
  mockReauthenticate.mockReset().mockResolvedValue(undefined);
  mockRefreshToken.mockReset().mockResolvedValue('fresh-token');
  mockPrepare.mockReset().mockResolvedValue(undefined);
  mockDeleteUser.mockReset().mockResolvedValue(undefined);
});

describe('[regression] 계정 탈퇴', () => {
  it('[BR-A1] 틀린 비밀번호이면 연결과 프로필에 손대지 않는다', async () => {
    mockReauthenticate.mockRejectedValueOnce(Object.assign(new Error('wrong password'), { code: 'auth/invalid-credential' }));
    await expect(deleteAccount('wrong')).rejects.toMatchObject({ code: 'auth/invalid-credential' });
    expect(mockPrepare).not.toHaveBeenCalled();
    expect(mockDeleteUser).not.toHaveBeenCalled();
  });
  it('[BR-A1] 재인증과 토큰 갱신 후 정리하고 마지막에 인증 계정을 삭제한다', async () => {
    await expect(deleteAccount('correct')).resolves.toBeUndefined();
    expect(mockRefreshToken).toHaveBeenCalledWith(mockUser, true);
    expect(mockPrepare).toHaveBeenCalledWith('alice');
    expect(mockReauthenticate.mock.invocationCallOrder[0]!).toBeLessThan(mockRefreshToken.mock.invocationCallOrder[0]!);
    expect(mockRefreshToken.mock.invocationCallOrder[0]!).toBeLessThan(mockPrepare.mock.invocationCallOrder[0]!);
    expect(mockPrepare.mock.invocationCallOrder[0]!).toBeLessThan(mockDeleteUser.mock.invocationCallOrder[0]!);
  });
  it('[BR-A2] 서버 정리가 실패하면 인증 계정을 남겨 재시도할 수 있다', async () => {
    mockPrepare.mockRejectedValueOnce(new Error('network unavailable'));
    await expect(deleteAccount('correct')).rejects.toThrow('network unavailable');
    expect(mockDeleteUser).not.toHaveBeenCalled();
  });
  it('[BR-A3] 인증 계정 삭제만 실패하면 마무리 재시도 상태로 구분한다', async () => {
    mockDeleteUser.mockRejectedValueOnce(new Error('network unavailable'));
    await expect(deleteAccount('correct')).rejects.toMatchObject({ name: 'AccountDeletionPendingError' });
    await expect(deleteAccount('correct')).resolves.toBeUndefined();
    expect(mockDeleteUser).toHaveBeenCalledTimes(2);
  });
});
