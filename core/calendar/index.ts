import {
  collection,
  deleteField,
  doc,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';

import { albumRef } from '../album';
import { db } from '../config/firebase';
import { listenDoc, listenQuery } from '../firestore-hooks/listen';
import { addDaysYMD, kstDayEnd, kstDayStart, toKSTYMD } from '../utils/date';
import { tsToDate } from '../utils/firestore';
import { transact } from '../utils/transact';
import { deleteEvent } from './deleteEvent';
import { CalendarEvent, CalendarEventInput, reminderSchema } from './schema';
import { byTime } from './when';

type Fail = (error: Error) => void;

function toFirestore(input: CalendarEventInput) {
  const doc: Record<string, unknown> = {
    coupleId:  input.coupleId,
    createdBy: input.createdBy,
    type:      input.type,
    title:     input.title,
    date:      Timestamp.fromDate(input.date),
    endDate:   input.endDate ? Timestamp.fromDate(input.endDate) : null,
    time:      input.time ?? null,
    reminders: input.reminders ?? [],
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
    time:         typeof data.time === 'string' ? data.time : null,
    reminders:    (Array.isArray(data.reminders) ? data.reminders : []).filter(r => reminderSchema.safeParse(r).success),
    coverPhotoId: typeof data.coverPhotoId === 'string' ? data.coverPhotoId : null,
    date:      (data.date as Timestamp).toDate(),
    endDate:   data.endDate ? (data.endDate as Timestamp).toDate() : undefined,
    createdAt: (data.createdAt as Timestamp).toDate(),
    updatedAt: data.updatedAt ? (data.updatedAt as Timestamp).toDate() : new Date(),
    photoIds:  Array.isArray(data.photoIds) ? (data.photoIds as string[]) : [],
  };
}

/** 새 일정의 ID. 화면이 열릴 때 하나 정해 두면, 저장을 다시 눌러도 일정이 둘 생기지 않는다. */
export const newEventId = (): string => doc(collection(db, 'calendarEvents')).id;

export async function createEvent(input: CalendarEventInput, id: string = newEventId()): Promise<string> {
  const ref = doc(db, 'calendarEvents', id);
  const now = Timestamp.now();
  const made = await transact(async tx => {
    if ((await tx.get(ref)).exists()) return true;
    await tx.set(ref, { ...toFirestore(input), createdAt: now, updatedAt: now });
    return false;
  });
  // 저장됐는데 답을 받지 못해 다시 누른 것이다. 그사이 상대가 붙인 사진은 두고 적은 것만 고친다.
  if (made) await updateEvent(id, input);
  return id;
}

export async function updateEvent(id: string, patch: Partial<CalendarEventInput>): Promise<void> {
  const data: Record<string, unknown> = { updatedAt: Timestamp.now() };
  if (patch.type      !== undefined) data.type      = patch.type;
  if (patch.title     !== undefined) data.title     = patch.title;
  if (patch.date      !== undefined) data.date      = Timestamp.fromDate(patch.date);
  if (patch.endDate   !== undefined) data.endDate   = patch.endDate ? Timestamp.fromDate(patch.endDate) : null;
  if (patch.time      !== undefined) data.time      = patch.time;
  if (patch.reminders !== undefined) data.reminders = patch.reminders;
  // 'key' in patch 로 의도적 undefined(필드 삭제) 감지
  if ('placeName' in patch) data.placeName = patch.placeName ?? deleteField();
  if ('memo'      in patch) data.memo      = patch.memo      ?? deleteField();
  const ref = doc(db, 'calendarEvents', id);
  if (patch.date === undefined) { await updateDoc(ref, data); return; }
  const day = toKSTYMD(patch.date);
  await transact(async tx => {
    const event = await tx.get(ref);
    if (!event.exists()) throw new Error('일정이 삭제되었습니다');
    const { coupleId, photoIds = [] } = event.data() as { coupleId: string; photoIds?: string[] };
    // 사진 묶음의 날짜도 일정을 따라간다.
    const entries = toKSTYMD(tsToDate(event.data()!.date)) === day ? [] : await Promise.all(photoIds.map(p => tx.get(albumRef(coupleId, p))));
    await tx.update(ref, data);
    for (const entry of entries) if (entry.exists()) await tx.update(entry.ref, { date: day });
  });
}

/** 대표 사진을 바꾼다. 달력 칸과 상세가 함께 쓴다. */
export async function setEventCover(id: string, photoId: string): Promise<void> {
  await updateDoc(doc(db, 'calendarEvents', id), { coverPhotoId: photoId, updatedAt: Timestamp.now() });
}

export { deleteEvent };

/** 일정 하나. 지워졌으면 null */
export function subscribeEvent(id: string, next: (event: CalendarEvent | null) => void, fail?: Fail): () => void {
  return listenDoc(doc(db, 'calendarEvents', id), snap => fromFirestore(snap.id, snap.data()!), next, fail);
}

const between = (first: string, last: string) => [
  where('date', '>=', Timestamp.fromDate(kstDayStart(first))), where('date', '<=', Timestamp.fromDate(kstDayEnd(last))),
];

/** first 부터 last 까지(두 날 모두 포함, KST)의 일정. 이른 것부터 */
export function subscribeEvents(coupleId: string, range: { first: string; last: string }, next: (events: CalendarEvent[]) => void, fail?: Fail): () => void {
  const q = query(collection(db, 'calendarEvents'), where('coupleId', '==', coupleId), ...between(range.first, range.last), orderBy('date', 'asc'));
  return listenQuery(q, d => fromFirestore(d.id, d.data()), events => next(events.sort(byTime)), fail);
}

/** 한 유형의 일정을 새것부터. coupleId+type+date DESC 인덱스를 쓰고, 끝없이 읽지 않게 100개까지만 읽는다. */
export function subscribeEventsByType(coupleId: string, type: string, next: (events: CalendarEvent[]) => void, fail?: Fail, maxCount = 100): () => void {
  const q = query(collection(db, 'calendarEvents'), where('coupleId', '==', coupleId), where('type', '==', type), orderBy('date', 'desc'), limit(maxCount));
  return listenQuery(q, d => fromFirestore(d.id, d.data()), next, fail);
}

/** 오늘 이어지고 있거나 앞으로 올 일정, 가까운 것부터. 며칠째 이어지는 일정을 놓치지 않게 지난 한 주부터 읽는다. */
export function subscribeUpcoming(coupleId: string, today: string, next: (events: CalendarEvent[]) => void, fail?: Fail): () => void {
  const q = query(
    collection(db, 'calendarEvents'), where('coupleId', '==', coupleId),
    where('date', '>=', Timestamp.fromDate(kstDayStart(addDaysYMD(today, -7)))), orderBy('date', 'asc'), limit(30),
  );
  return listenQuery(q, d => fromFirestore(d.id, d.data()), events => next(events.filter(e => toKSTYMD(e.endDate ?? e.date) >= today).sort(byTime)), fail);
}

/** 그날의 일정 */
export async function getEventsOn(coupleId: string, ymd: string): Promise<CalendarEvent[]> {
  const snap = await getDocsFromServer(query(
    collection(db, 'calendarEvents'), where('coupleId', '==', coupleId), ...between(ymd, ymd), orderBy('date', 'asc'), limit(5),
  ));
  return snap.docs.map(d => fromFirestore(d.id, d.data()));
}

export type { CalendarEvent, CalendarEventInput, EventType, Reminder } from './schema';
export { byTime, coverOf, eventClock, eventDay, pickNext, streakUntil } from './when';
