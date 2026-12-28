/** 마지막 글자에 받침이 있는지. 한글이 아니면 소리로 어림한다(l·m·n·r, 0·1·3·6·7·8). */
function endsWithFinal(word: string): boolean {
  const last = [...word.trim()].at(-1) ?? '';
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  return /[lmnrLMNR013678]/.test(last);
}

const particle = (withFinal: string, without: string) => (word: string) => `${word}${endsWithFinal(word) ? withFinal : without}`;

/** 지우가 · 민준이 */
export const iGa = particle('이', '가');
/** 지우는 · 민준은 */
export const eunNeun = particle('은', '는');
/** 지우를 · 민준을 */
export const eulReul = particle('을', '를');
/** 지우와 · 민준과 */
export const waGwa = particle('과', '와');

/** 영화관으로 · 카페로 · 방탈출로. 받침이 ㄹ 이면 받침이 없을 때와 같다. */
export const euroRo = (word: string): string => {
  const last = [...word.trim()].at(-1) ?? '';
  const code = last.charCodeAt(0);
  const rieul = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 === 8 : /[lLrR178]/.test(last);
  return `${word}${endsWithFinal(word) && !rieul ? '으로' : '로'}`;
};
