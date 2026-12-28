import { useEffect, useRef, useState } from 'react';

import { AlbumEntry, getAlbumPage } from '../../core/album';
import { CalendarEvent, getEventsOn } from '../../core/calendar';
import { steadily } from '../../core/utils/firestore';
import { useBackOnline } from '../../core/utils/useOffline';

export interface LastYear { day: string; event: CalendarEvent | null; photos: AlbumEntry[] }

/** 한 해 전 같은 날. 2월 29일은 전해에 없으므로 null */
export function yearBefore(today: string): string | null {
  const day = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  return today.slice(5) === '02-29' ? null : day;
}

const MAX_PHOTOS = 30;

/** 작년 오늘의 일정과 사진. 없거나 읽지 못하면 null 이고, 그 줄은 나오지 않는다. 끊겨서 읽지 못한 것은 이어지면 다시 읽는다. */
export function useLastYear(coupleId: string | null, today: string): LastYear | null {
  const [found, setFound] = useState<LastYear | null>(null);
  const [tries, setTries] = useState(0);
  const failed = useRef(false);
  useBackOnline(() => { if (failed.current) setTries(n => n + 1); });

  useEffect(() => {
    setFound(null);
    failed.current = false;
    const day = yearBefore(today);
    if (!coupleId || !day) return;
    let alive = true;
    steadily(() => Promise.all([getEventsOn(coupleId, day), getAlbumPage(coupleId, { from: day, to: day }, MAX_PHOTOS)]))
      .then(([events, page]) => {
        if (alive && (events.length > 0 || page.entries.length > 0)) setFound({ day, event: events[0] ?? null, photos: page.entries });
      })
      .catch(error => { console.warn('[today] 작년 오늘을 읽지 못했어요', error); if (alive) failed.current = true; });
    return () => { alive = false; };
  }, [coupleId, today, tries]);

  return found;
}
