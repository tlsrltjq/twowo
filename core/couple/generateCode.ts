// BR-2: 6자리 대문자 영숫자. 0/O/I/1 제외(가독성).
const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;

export function generateCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CHARSET[Math.floor(Math.random() * CHARSET.length)];
  }
  return code;
}

/** 적거나 붙여 넣은 글에서 코드를 찾는다. 받은 메시지를 통째로 붙여 넣어도 코드만 남긴다. 코드에 쓰지 않는 글자는 버린다. */
export function readCode(text: string): string {
  const upper = text.toUpperCase();
  const usable = (word: string) => [...word].filter(c => CHARSET.includes(c)).join('');
  const whole = upper.split(/[^A-Z0-9]+/).find(word => word.length === CODE_LENGTH && usable(word) === word);
  return whole ?? usable(upper).slice(0, CODE_LENGTH);
}
