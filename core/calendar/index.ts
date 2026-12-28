import {
  addDoc,
  collection,
  deleteField,
  doc,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';

import { albumRef } from '../album';
import { db } from '../config/firebase';
import { listenQuery } from '../firestore-hooks/listen';
import { addDaysYMD, kstDayEnd, kstDayStart, toKSTYMD } from '../utils/date';
import { tsToDate } from '../utils/firestore';
import { deleteEvent } from './deleteEvent';
import { CalendarEvent, CalendarEventInput } from './schema';

function toFirestore(input: CalendarEventInput) {
  const doc: Record<string, unknown> = {
    coupleId:  input.coupleId,
    createdBy: input.createdBy,
    type:      input.type,
    title:     input.title,
    date:      Timestamp.fromDate(input.date),
    endDate:   input.endDate ? Timestamp.fromDate(input.endDate) : null,
    photoIds:  [],
  };
  if (input.placeName != null) doc.placeName = input.placeName;
  if (input.memo      != null) doc.memo      = input.memo;
  return doc;
}

function fromFirestore(id: string, data: Record<string, unknown>): CalendarEvent {
  return {
    ...(data as Omit<CalendarEvent, 'id' | 'date' | 'endDate' | 'createdAt' | 'updatedAt'>),
    id,
    date:      (data.date as Timestamp).toDate(),
    endDate:   data.endDate ? (data.endDate as Timestamp).toDate() : undefined,
    createdAt: (data.createdAt as Timestamp).toDate(),
    updatedAt: data.updatedAt ? (data.updatedAt as Timestamp).toDate() : new Date(),
    photoIds:  Array.isArray(data.photoIds) ? (data.photoIds as string[]) : [],
  };
}

export async function createEvent(input: CalendarEventInput): Promise<string> {
  const now = Timestamp.now();
  const ref = await addDoc(collection(db, 'calendarEvents'), {
    ...toFirestore(input),
    createdAt: now,
    updatedAt: now,
  });
  return ref.id;
}

export async function updateEvent(id: string, patch: Partial<CalendarEventInput>): Promise<void> {
  const data: Record<string, unknown> = { updatedAt: Timestamp.now() };
  if (patch.type      !== undefined) data.type      = patch.type;
  if (patch.title     !== undefined) data.title     = patch.title;
  if (patch.date      !== undefined) data.date      = Timestamp.fromDate(patch.date);
  if (patch.endDate   !== undefined) data.endDate   = patch.endDate ? Timestamp.fromDate(patch.endDate) : null;
  // 'key' in patch 로 의도적 undefined(필드 삭제) 감지
  if ('placeName' in patch) data.placeName = patch.placeName ?? deleteField();
  if ('memo'      in patch) data.memo      = patch.memo      ?? deleteField();
  const ref = doc(db, 'calendarEvents', id);
  if (patch.date === undefined) { await updateDoc(ref, data); return; }
  const day = toKSTYMD(patch.date);
  await runTransaction(db, async tx => {
    const event = await tx.get(ref);
    if (!event.exists()) throw new Error('일정이 삭제되었습니다');
    const { coupleId, photoIds = [] } = event.data() as { coupleId: string; photoIds?: string[] };
    // 사진 묶음의 날짜도 일정을 따라간다.
    const entries = toKSTYMD(tsToDate(event.data()!.date)) === day ? [] : await Promise.all(photoIds.map(p => tx.get(albumRef(coupleId, p))));
    await tx.update(ref, data);
    for (const entry of entries) if (entry.exists()) await tx.update(entry.ref, { date: day });
  });
}

export { deleteEvent };

export function subscribeEvents(
  coupleId: string,
  range: { from: Date; to: Date },
  cb: (events: CalendarEvent[]) => void,
): () => void {
  const q = query(
    collection(db, 'calendarEvents'),
    where('coupleId', '==', coupleId),
    where('date', '>=', Timestamp.fromDate(range.from)),
    where('date', '<=', Timestamp.fromDate(range.to)),
    orderBy('date', 'asc'),
  );
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map(d => fromFirestore(d.id, d.data() as Record<string, unknown>)));
  });
}

// coupleId+type+date DESC 복합 인덱스 사용 (firestore.indexes.json 4번째 항목)
// maxCount: 최근 N개로 제한 (기본 100). 장기 사용 시 무제한 read 방지.
export function subscribeEventsByType(
  coupleId: string,
  type: string,
  cb: (events: CalendarEvent[]) => void,
  maxCount = 100,
): () => void {
  const q = query(
    collection(db, 'calendarEvents'),
    where('coupleId', '==', coupleId),
    where('type', '==', type),
    orderBy('date', 'desc'),
    limit(maxCount),
  );
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map(d => fromFirestore(d.id, d.data() as Record<string, unknown>)));
  });
}

// 사진 탭 전용: 특정 날짜 이후의 모든 타입 이벤트 구독
// 기존 3종 병렬 구독 대신 단일 range 쿼리로 대체 (coupleId+date DESC 인덱스 사용)
// maxCount: 최대 200개로 서버 사이드 차단. 2년치 이벤트에서 사진 있는 것만 필터해도 충분한 값.
export function subscribeEventsSince(
  coupleId: string,
  since: Date,
  cb: (events: CalendarEvent[]) => void,
  maxCount = 200,
): () => void {
  const q = query(
    collection(db, 'calendarEvents'),
    where('coupleId', '==', coupleId),
    where('date', '>=', Timestamp.fromDate(since)),
    orderBy('date', 'desc'),
    limit(maxCount),
  );
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map(d => fromFirestore(d.id, d.data() as Record<string, unknown>)));
  });
}

/** 오늘 이어지고 있거나 앞으로 올 일정, 가까운 것부터. 며칠째 이어지는 일정을 놓치지 않게 지난 한 주부터 읽는다. */
export function subscribeUpcoming(coupleId: string, today: string, next: (events: CalendarEvent[]) => void, fail?: (e: Error) => void): () => void {
  const q = query(
    collection(db, 'calendarEvents'), where('coupleId', '==', coupleId),
    where('date', '>=', Timestamp.fromDate(kstDayStart(addDaysYMD(today, -7)))), orderBy('date', 'asc'), limit(30),
  );
  return listenQuery(q, d => fromFirestore(d.id, d.data()), events => next(events.filter(e => toKSTYMD(e.endDate ?? e.date) >= today)), fail);
}

/** 그날의 일정 */
export async function getEventsOn(coupleId: string, ymd: string): Promise<CalendarEvent[]> {
  const snap = await getDocsFromServer(query(
    collection(db, 'calendarEvents'), where('coupleId', '==', coupleId),
    where('date', '>=', Timestamp.fromDate(kstDayStart(ymd))), where('date', '<=', Timestamp.fromDate(kstDayEnd(ymd))), orderBy('date', 'asc'), limit(5),
  ));
  return snap.docs.map(d => fromFirestore(d.id, d.data()));
}

export type { CalendarEvent, CalendarEventInput } from './schema';
