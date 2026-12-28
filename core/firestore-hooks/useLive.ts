import { useCallback, useEffect, useState } from 'react';

export interface Live<T> {
  /** 아직 읽지 못했으면 undefined. 비어 있음(null·[])과 다르다. */
  data: T | undefined;
  /** 읽지 못했고 보여 줄 값도 없음 */
  failed: boolean;
  retry: () => void;
}

type Subscribe<T> = (next: (value: T) => void, fail: (error: Error) => void) => () => void;

/**
 * 구독 하나의 읽는 중·값·실패를 구분해 준다. subscribe 가 null 이면 구독하지 않는다.
 * key 가 바뀌면 앞 값을 버리고 다시 구독한다(날짜가 넘어가면 오늘 문서로 갈아타는 식).
 */
export function useLive<T>(key: string | null, subscribe: Subscribe<T>): Live<T> {
  const [state, setState] = useState<{ key: string | null; data: T | undefined; failed: boolean }>({ key, data: undefined, failed: false });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(n => n + 1), []);

  useEffect(() => {
    if (key === null) return;
    setState(prev => (prev.key === key ? { ...prev, failed: false } : { key, data: undefined, failed: false }));
    return subscribe(
      data => setState({ key, data, failed: false }),
      error => {
        console.warn(`[live] ${key} 를 읽지 못했어요`, error);
        setState(prev => ({ key, data: prev.key === key ? prev.data : undefined, failed: true }));
      },
    );
  }, [key, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = state.key === key && key !== null;
  return { data: current ? state.data : undefined, failed: current && state.failed && state.data === undefined, retry };
}
