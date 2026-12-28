/** 서버가 돌려준 까닭. 없으면 빈 글 */
export const authCode = (error: unknown): string => (error as { code?: string } | null)?.code ?? '';

/** 이메일과 비밀번호 가운데 어느 쪽이 틀렸는지는 알려 주지 않는다. */
const MISMATCH = ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'];
export const isWrongPassword = (error: unknown): boolean => MISMATCH.includes(authCode(error));

const MESSAGES: Record<string, string> = {
  'auth/email-already-in-use':   '이미 가입한 이메일이에요',
  'auth/invalid-email':          '이메일 주소를 다시 확인해 주세요',
  'auth/weak-password':          '비밀번호를 6자 이상으로 적어 주세요',
  'auth/too-many-requests':      '잠시 뒤에 다시 해 주세요',
  'auth/network-request-failed': '인터넷 연결을 확인해 주세요',
  'auth/user-disabled':          '지금은 쓸 수 없는 계정이에요',
};

/** 가입·로그인·비밀번호 화면에 적을 말 */
export function authMessage(error: unknown): string {
  if (isWrongPassword(error)) return '이메일이나 비밀번호가 맞지 않아요';
  return MESSAGES[authCode(error)] ?? '하지 못했어요. 다시 해 주세요';
}
