import { changePassword, deleteAccount, sendPasswordReset, signUpWithEmail } from './index';

const mockCalls: string[] = [];
/** 다음 호출이 던질 것. 없으면 성공한다. */
const mockFails = new Map<string, Error>();
/** 부른 차례를 적는 가짜 단계 */
function mockStep(name: string) {
  return async () => {
    mockCalls.push(name);
    const error = mockFails.get(name);
    mockFails.delete(name);
    if (error) throw error;
  };
}
const mockUser = { uid: 'alice', email: 'alice@example.test' };
/** 서버의 비밀번호. null 이면 무엇이든 맞다. */
let mockPassword: string | null = null;
const refused = (code: string) => Object.assign(new Error(code), { code });

jest.mock('../config/firebase', () => ({ auth: { get currentUser() { return mockUser; } }, db: {} }));
jest.mock('firebase/auth', () => ({
  EmailAuthProvider: { credential: (_email: string, password: string) => password },
  reauthenticateWithCredential: async (_user: unknown, given: string) => {
    await mockStep('확인')();
    if (mockPassword !== null && given !== mockPassword) throw Object.assign(new Error('틀린 비밀번호'), { code: 'auth/invalid-credential' });
  },
  getIdToken: mockStep('토큰'),
  deleteUser: mockStep('계정'),
  updatePassword: async (_user: unknown, next: string) => { await mockStep('비밀번호')(); mockPassword = next; await mockStep('바꿨다는 답')(); },
  sendPasswordResetEmail: mockStep('메일'),
  createUserWithEmailAndPassword: async () => { mockCalls.push('가입'); return { user: mockUser }; },
}));
jest.mock('./accountDeletion', () => ({ prepareAccountDeletion: mockStep('정리') }));
jest.mock('./eraseMine', () => ({ eraseMine: mockStep('기록') }));

beforeEach(() => { mockCalls.length = 0; mockFails.clear(); mockPassword = null; });

describe('계정 삭제', () => {
  it('[regression] [BR-A1] 비밀번호가 틀리면 연결도 기록도 건드리지 않는다', async () => {
    mockFails.set('확인', refused('auth/invalid-credential'));
    await expect(deleteAccount('wrong')).rejects.toMatchObject({ code: 'auth/invalid-credential' });
    expect(mockCalls).toEqual(['확인']);
  });

  it('[BR-A1~A3] 본인 확인 → 연결과 프로필 → 내 기록 → 로그인 계정 순서로 지운다', async () => {
    await deleteAccount('correct');
    expect(mockCalls).toEqual(['확인', '토큰', '정리', '기록', '확인', '계정']);
  });

  it('[BR-A2] 첫 정리가 실패하면 아무것도 지우지 않고 그대로 알린다', async () => {
    mockFails.set('정리', new Error('network unavailable'));
    await expect(deleteAccount('correct')).rejects.toThrow('network unavailable');
    expect(mockCalls).toEqual(['확인', '토큰', '정리']);
  });

  it.each(['기록', '계정'])('[BR-A3] %s 단계에서 멈추면 덜 지운 상태로 알리고, 다시 하면 끝까지 간다', async step => {
    mockFails.set(step, new Error('network unavailable'));
    await expect(deleteAccount('correct')).rejects.toMatchObject({ name: 'AccountDeletionPendingError' });
    await expect(deleteAccount('correct')).resolves.toBeUndefined();
    expect(mockCalls.at(-1)).toBe('계정');
  });

  it('[regression] [BR-A3] 기록을 지우다가 연결을 한순간 놓치면 묻지 않고 남은 것부터 이어서 지운다', async () => {
    mockFails.set('기록', refused('unavailable'));
    await deleteAccount('correct');
    expect(mockCalls).toEqual(['확인', '토큰', '정리', '기록', '기록', '확인', '계정']);
  });
});

describe('가입과 비밀번호', () => {
  it('[BR-SU2] 가입은 이메일과 비밀번호만 받는다', async () => {
    expect((await signUpWithEmail('a@b.co', '123456')).uid).toBe('alice');
    expect(mockCalls).toEqual(['가입']);
  });

  it('[BR-PW1] 지금 비밀번호가 맞아야 새 비밀번호로 바꾼다', async () => {
    mockPassword = '123456';
    await expect(changePassword('wrong', '654321')).rejects.toMatchObject({ code: 'auth/invalid-credential' });
    expect(mockPassword).toBe('123456');
    await changePassword('123456', '654321');
    expect(mockPassword).toBe('654321');
  });

  it('[regression] [BR-PW1] 바꿨는데 답만 끊겼으면, 다시 눌렀을 때 지금 비밀번호가 틀렸다고 하지 않는다', async () => {
    mockPassword = '123456';
    mockFails.set('바꿨다는 답', refused('auth/network-request-failed'));
    await expect(changePassword('123456', '654321')).rejects.toMatchObject({ code: 'auth/network-request-failed' });
    await expect(changePassword('123456', '654321')).resolves.toBeUndefined();
    expect(mockPassword).toBe('654321');
  });

  it('[BR-PW2] 가입하지 않은 이메일이어도 메일을 보낸 것처럼 끝낸다', async () => {
    mockFails.set('메일', refused('auth/user-not-found'));
    await expect(sendPasswordReset('nobody@example.test')).resolves.toBeUndefined();
    mockFails.set('메일', refused('auth/too-many-requests'));
    await expect(sendPasswordReset('a@example.test')).rejects.toMatchObject({ code: 'auth/too-many-requests' });
  });
});
