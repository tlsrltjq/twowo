import { useCallback, useEffect, useRef, useState } from 'react';

import { Live, useLive } from './useLive';

export interface Growing<T> extends Live<T[]> {
  /** 더 있을 수 있음 */
  more: boolean;
  loadMore: () => void;
  /** 전체 개수. 아직 모르면 undefined */
  total: number | undefined;
}

type Subscribe<T> = (count: number, next: (items: T[]) => void, fail: (error: Error) => void) => () => void;

/**
 * 실시간 목록을 step 개씩 늘려 간다. 늘리는 동안 보던 것은 그대로 둔다.
 * 다 읽었으면 개수를 세지 않아도 알고, 남은 것이 있을 때만 countAll 로 서버에 묻는다.
 */
export function useGrowing<T>(key: string | null, step: number, subscribe: Subscribe<T>, countAll?: () => Promise<number>): Growing<T> {
  const [size, setSize] = useState({ key, count: step });
  const count = size.key === key ? size.count : step;
  const live = useLive<T[]>(key && `${key}:${count}`, (next, fail) => subscribe(count, next, fail));
  const kept = useRef<{ key: string | null; items: T[]; count: number } | null>(null);
  if (live.data) kept.current = { key, items: live.data, count };
  const seen = kept.current?.key === key ? kept.current : undefined;
  const data = seen?.items;
  // 늘리는 동안에는 앞의 크기로 읽은 것을 보고 있다. 새 크기와 견주면 다 읽은 것처럼 보인다.
  const more = seen !== undefined && seen.items.length >= seen.count;
  // 앞에서 늘린 것이 아직 오지 않았으면 또 늘리지 않는다.
  const loadMore = useCallback(() => { if (more && live.data) setSize({ key, count: count + step }); }, [more, live.data, key, count, step]);

  const [counted, setCounted] = useState<{ key: string | null; total: number } | null>(null);
  const latest = useRef(countAll);
  latest.current = countAll;
  useEffect(() => {
    if (!more || !latest.current) return;
    let alive = true;
    latest.current().then(total => { if (alive) setCounted({ key, total }); }).catch(error => console.warn(`[growing] ${key} 의 개수를 세지 못했어요`, error));
    return () => { alive = false; };
  }, [key, more, data]);
  const total = data && !more ? data.length : counted?.key === key ? counted.total : undefined;
  return { data, failed: live.failed && data === undefined, retry: live.retry, more, loadMore, total };
}
