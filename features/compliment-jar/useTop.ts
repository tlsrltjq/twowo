import { useCallback, useEffect, useState } from 'react';

import { Compliment, markComplimentRead } from './index';

export interface Top {
  /** 맨 위에 크게 둘 칭찬. 받은 것이 없으면 undefined */
  item: Compliment | undefined;
  /** 이번에 처음 보는 것 */
  fresh: boolean;
  /** 아직 안 본 나머지 */
  waiting: Compliment[];
  show: (item: Compliment) => void;
}

/**
 * BR-CJ6: 맨 위에 둘 칭찬 하나를 고른다. 안 읽은 것이 있으면 오래된 것부터, 없으면 가장 최근에 받은 것이다.
 * 화면에 나온 순간 읽음으로 남기고, 읽은 뒤에도 다음 것을 고를 때까지 그 자리에 둔다.
 */
export function useTop(unread: Compliment[] | undefined, latest: Compliment | undefined, visible: boolean): Top {
  const [shown, setShown] = useState<{ item: Compliment; fresh: boolean } | null>(null);
  const show = useCallback((item: Compliment) => {
    const fresh = item.readAt === null;
    setShown({ item, fresh });
    if (fresh) void markComplimentRead(item.id).catch(e => console.error('[compliment-jar] 읽음을 남기지 못했어요', e));
  }, []);
  const next = unread?.[0];
  useEffect(() => { if (visible && shown === null && next) show(next); }, [visible, shown, next, show]);
  return { item: shown?.item ?? latest, fresh: shown?.fresh ?? false, waiting: (unread ?? []).filter(c => c.id !== shown?.item.id), show };
}
