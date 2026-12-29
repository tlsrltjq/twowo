import { Children, ReactNode } from 'react';

/** 눈에 보이지 않는 이음표(WORD JOINER). 이 자리에서는 줄을 바꾸지 않는다. */
const JOINER = '\u2060';

const joined = (text: string) => text.replace(/[가-힣](?=[0-9A-Za-z가-힣])|[0-9A-Za-z](?=[가-힣])/g, `$&${JOINER}`);
const isWords = (child: unknown) => child == null || typeof child === 'boolean' || typeof child === 'string' || typeof child === 'number';

/**
 * Android 는 한국어를 낱말 가운데서도 끊는다("워 / 터파크"). iOS 의 lineBreakStrategyIOS 와 같은 설정이 없어, 낱말 안의 글자 사이를 이어 둔다.
 * 한 줄보다 긴 낱말은 그래도 끊긴다. 소리로 읽을 때는 이음표가 없는 원래 글을 읽게 한다.
 */
export function keepWords(children: ReactNode): { children: ReactNode; accessibilityLabel?: string } {
  const parts = Array.isArray(children) ? children : [children];
  if (!parts.every(isWords)) return { children: Children.map(children, child => (typeof child === 'string' ? joined(child) : child)) };
  const text = parts.filter(part => typeof part === 'string' || typeof part === 'number').join('');
  // 이을 것이 없어도 이름을 적는다. Android 는 이름을 빼면 앞의 이름을 치우지 않아, 글이 바뀌어도 옛 글을 읽는다.
  return { children: joined(text), accessibilityLabel: text };
}
