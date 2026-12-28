import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';

/** 구독의 첫 값. 규칙에 막히면 던진다. */
export const first = <T,>(subscribe: (next: (v: T) => void, fail: (e: Error) => void) => () => void): Promise<T> =>
  new Promise<T>((resolve, reject) => { const stop = subscribe(v => { resolve(v); setTimeout(() => stop()); }, reject); });

/** 모두 비운다. 앞 테스트의 구독이 끊기는 순간과 겹치면 에뮬레이터가 "call already cancelled"(499)로 답하므로 그때는 한 번 더 부른다. */
export const clearAll = (env: RulesTestEnvironment): Promise<void> => env.clearFirestore().catch(() => env.clearFirestore());
