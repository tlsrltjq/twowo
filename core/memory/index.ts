// 일정에 붙은 사진 읽기
import { collection, doc, DocumentData, getDoc, query, where } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';

import { CalendarEvent, coverOf } from '../calendar';
import { db } from '../config/firebase';
import { listenQuery } from '../firestore-hooks/listen';
import { thumbCache } from '../photos';
import { steadily, tsToDate } from '../utils/firestore';
import { useBackOnline } from '../utils/useOffline';

export interface EventPhoto {
  id: string;
  /** 큰 사진의 참조(ADR-032) */
  originalUrl: string;
  thumbUrl: string | null;
  /** 올린 사람. 옛 사진은 모를 수 있다. */
  by: string | null;
  createdAt: Date;
}

const read = (id: string, d: DocumentData): EventPhoto => ({
  id, originalUrl: d.originalUrl, thumbUrl: d.thumbUrl || null, by: d.uploadedBy ?? null, createdAt: tsToDate(d.createdAt),
});

/** 일정 하나의 사진. 차례는 정해져 있지 않으므로 일정의 photoIds 로 맞춘다(inOrder). */
export function subscribeEventPhotos(coupleId: string, eventId: string, next: (photos: EventPhoto[]) => void, fail?: (e: Error) => void): () => void {
  const q = query(collection(db, 'photos'), where('coupleId', '==', coupleId), where('eventId', '==', eventId));
  return listenQuery(q, d => read(d.id, d.data()), next, fail);
}

/** 대표 사진을 맨 앞에, 나머지는 올린 차례로 */
export function inOrder(event: Pick<CalendarEvent, 'photoIds' | 'coverPhotoId'>, photos: EventPhoto[]): EventPhoto[] {
  const cover = coverOf(event);
  const at = (p: EventPhoto) => (p.id === cover ? -1 : event.photoIds.indexOf(p.id));
  return photos.filter(p => event.photoIds.includes(p.id)).sort((a, b) => at(a) - at(b));
}

/** 일정마다 대표 사진의 썸네일. 키는 일정 ID */
export function useEventCovers(events: CalendarEvent[]): Record<string, string> {
  const wanted = useMemo(() => events.flatMap(e => { const photo = coverOf(e); return photo ? [{ event: e.id, photo }] : []; }), [events]);
  const [version, setVersion] = useState(0);
  const missing = wanted.map(w => w.photo).filter(id => !thumbCache.has(id)).join();
  const [attempt, setAttempt] = useState(0);
  useBackOnline(() => setAttempt(n => n + 1));

  useEffect(() => {
    if (!missing) return;
    let alive = true;
    // 한 장을 읽지 못해도 나머지는 보여 준다.
    Promise.allSettled(missing.split(',').map(async id => {
      const thumb = (await steadily(() => getDoc(doc(db, 'photos', id)))).data()?.thumbUrl as string | undefined;
      if (thumb) thumbCache.set(id, thumb);
    })).then(() => { if (alive) setVersion(n => n + 1); });
    return () => { alive = false; };
  }, [missing, attempt]);

  return useMemo(
    () => Object.fromEntries(wanted.flatMap(w => (thumbCache.has(w.photo) ? [[w.event, thumbCache.get(w.photo)!]] : []))),
    [wanted, version], // eslint-disable-line react-hooks/exhaustive-deps
  );
}
