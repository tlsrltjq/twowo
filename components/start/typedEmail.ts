/** 가입·로그인·비밀번호 찾기를 오갈 때 적던 이메일을 이어 쓴다. 기기에 남기지 않고, 들어가면 잊는다. */
let typed = '';

export const typedEmail = {
  get: (): string => typed,
  keep: (email: string): void => { typed = email.trim(); },
  forget: (): void => { typed = ''; },
};
