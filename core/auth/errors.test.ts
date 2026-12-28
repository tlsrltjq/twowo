import { authMessage, isWrongPassword } from './errors';

const error = (code: string) => Object.assign(new Error(code), { code });

describe('[BR-SU2] 로그인과 가입이 실패한 까닭', () => {
  it.each(['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'])('%s: 어느 쪽이 틀렸는지 알려 주지 않는다', code => {
    expect(authMessage(error(code))).toBe('이메일이나 비밀번호가 맞지 않아요');
    expect(isWrongPassword(error(code))).toBe(true);
  });

  it.each([
    ['auth/email-already-in-use', '이미 가입한 이메일이에요'],
    ['auth/invalid-email', '이메일 주소를 다시 확인해 주세요'],
    ['auth/too-many-requests', '잠시 뒤에 다시 해 주세요'],
    ['auth/network-request-failed', '인터넷 연결을 확인해 주세요'],
    ['auth/internal-error', '하지 못했어요. 다시 해 주세요'],
  ])('%s: %s', (code, message) => {
    expect(authMessage(error(code))).toBe(message);
    expect(isWrongPassword(error(code))).toBe(false);
  });

  it('까닭을 알 수 없는 것도 말로 바꾼다', () => {
    expect(authMessage(new Error('?'))).toBe('하지 못했어요. 다시 해 주세요');
    expect(authMessage(null)).toBe('하지 못했어요. 다시 해 주세요');
  });
});
