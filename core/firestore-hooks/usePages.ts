import { useCallback, useEffect, useRef, useState } from 'react';

import { steadily } from '../utils/firestore';
import { useBackOnline } from '../utils/useOffline';

export interface Pages<T> {
  items: T[];
  /** 첫 쪽을 읽는 중 */
  loading: boolean;
  failed: boolean;
  /** 더 읽을 것이 남았는지 */
  more: boolean;
  loadMore: () => void;
  retry: () => void;
}

/**
 * 지난 기록을 나눠 읽는다. read 는 앞쪽의 커서를 받아 항목과 다음 커서를 돌려준다(처음은 null, 끝이면 다음이 null).
 * key 가 바뀌면 처음부터 다시 읽는다. key 가 null 이면 읽지 않는다.
 */
export function usePages<T, C>(key: string | null, read: (cursor: C | null) => Promise<{ items: T[]; next: C | null }>): Pages<T> {
  const [state, setState] = useState<{ key: string | null; items: T[]; next: C | null; loading: boolean; failed: boolean }>({ key, items: [], next: null, loading: key !== null, failed: false });
  const run = useRef(0);
  const busy = useRef(false);
  const latest = useRef(read);
  latest.current = read;  

  const load = useCallback(async (cursor: C | null, before: T[]) => {
    const mine = ++run.current;
    busy.current = true;
    try {
      const page = await steadily(() => latest.current(cursor));
      if (mine === run.current) setState({ key, items: [...before, ...page.items], next: page.next, loading: false, failed: false });
    } catch (error) {
      console.warn(`[pages] ${key} 를 읽지 못했어요`, error);
      if (mine === run.current) setState(prev => ({ ...prev, key, loading: false, failed: true }));
    } finally { if (mine === run.current) busy.current = false; }
  }, [key]);

  useEffect(() => {
    if (key === null) return;
    setState({ key, items: [], next: null, loading: true, failed: false });
    void load(null, []);
    return () => { run.current++; busy.current = false; }; // eslint-disable-line react-hooks/exhaustive-deps -- 화면 요소가 아니라 차례를 세는 값이다
  }, [key, load]);

  /** 목록 끝에 닿았을 때. 읽지 못한 뒤에는 retry 로만 다시 읽는다. */
  const loadMore = useCallback(() => { if (state.next !== null && !state.failed && !busy.current) void load(state.next, state.items); }, [load, state.next, state.failed, state.items]);
  const retry = useCallback(() => {
    if (busy.current) return;
    setState(prev => ({ ...prev, failed: false, loading: prev.items.length === 0 }));
    void load(state.next, state.items);
  }, [load, state.next, state.items]);

  useBackOnline(() => { if (state.failed) retry(); });

  const current = state.key === key;
  return {
    items: current ? state.items : [], loading: key !== null && (!current || state.loading), failed: current && state.failed,
    more: current && state.next !== null, loadMore, retry,
  };
}
