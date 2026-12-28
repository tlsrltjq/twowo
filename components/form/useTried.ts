import { useCallback, useRef } from 'react';

/**
 * 고치는 폼이 적을 칸을 정한다. 지금 달라진 칸에, 앞에서 저장하려 했던 칸을 더한다.
 * 못 했다고 한 저장이 서버에는 닿았을 수 있어(useAttempt), 처음 값으로 되돌린 칸도 다시 적어야 되돌아간다.
 */
export function useTried<K extends string>(): (changed: readonly K[]) => K[] {
  const tried = useRef(new Set<K>());
  return useCallback(changed => { changed.forEach(key => tried.current.add(key)); return [...tried.current]; }, []);
}
