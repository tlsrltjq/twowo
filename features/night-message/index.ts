import { collection, doc, DocumentData, getDocsFromServer, limit, orderBy, query, QueryDocumentSnapshot, serverTimestamp, setDoc, where } from 'firebase/firestore';

import { db } from '../../core/config/firebase';
import { listenQuery } from '../../core/firestore-hooks/listen';
import { addDaysYMD, toKSTTime, toKSTYMD } from '../../core/utils/date';
import { tsToDate } from '../../core/utils/firestore';

export type MessageType = 'night' | 'morning';
export const TEXT_MAX = 100;

export interface NightMessage {
  id: string;
  userId: string;
  date: string;
  type: MessageType;
  text: string;
  sentAt: Date;
  /** 이 휴대폰에서 보냈고 아직 서버에 닿지 않았다 */
  pending: boolean;
}

const HOUR = 3_600_000;

/** 인사가 속한 날(BR-NM4). 잘자의 하루는 새벽 5시에 바뀐다. 자정 넘어 보낸 잘자는 그날 밤 것이다. */
export function greetingDate(type: MessageType, now: Date = new Date()): string {
  return toKSTYMD(type === 'night' ? new Date(now.getTime() - 5 * HOUR) : now);
}

/** 열었을 때 먼저 보여 줄 인사. 05~12시는 좋은 아침, 그 밖은 잘자 */
export function greetingTypeAt(now: Date = new Date()): MessageType {
  const hour = Number(toKSTTime(now).slice(0, 2));
  return hour >= 5 && hour < 12 ? 'morning' : 'night';
}

function read(snap: QueryDocumentSnapshot<DocumentData>): NightMessage {
  const d = snap.data();
  return { id: snap.id, userId: d.userId, date: d.date, type: d.type, text: d.text, sentAt: tsToDate(d.sentAt), pending: snap.metadata.hasPendingWrites };
}

// BR-NM1: 하루에 종류마다 하나. 다시 보내면 고친다. BR-NM2: 1~100자
export async function sendNightMessage(coupleId: string, userId: string, type: MessageType, text: string): Promise<void> {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > TEXT_MAX) throw new Error(`한 마디는 1~${TEXT_MAX}자여야 해요`);
  const date = greetingDate(type);
  await setDoc(doc(db, 'nightMessages', `${coupleId}_${userId}_${date}_${type}`), {
    coupleId, userId, date, type, text: trimmed, sentAt: serverTimestamp(),
  });
}

// BR-NM3: 그날의 인사를 보낸 사람별로
export function subscribeGreetings(
  coupleId: string, type: MessageType, date: string, next: (byUid: Record<string, NightMessage>) => void, fail?: (e: Error) => void,
): () => void {
  const q = query(collection(db, 'nightMessages'), where('coupleId', '==', coupleId), where('date', '==', date), where('type', '==', type));
  return listenQuery(q, read, items => next(Object.fromEntries(items.map(m => [m.userId, m]))), fail);
}

export interface GreetingDay { date: string; messages: NightMessage[] }

const DAYS_PER_PAGE = 14;

/**
 * 지난 인사를 날짜별로, 최신 날짜부터(BR-NM6). before 보다 앞선 날만. 더 없으면 next 가 null.
 * 하루에 많아야 네 건이라 한도에 걸린 마지막 날은 잘렸을 수 있다. 그날은 다음 쪽에서 통째로 읽는다.
 */
export async function getGreetingHistory(coupleId: string, before: string): Promise<{ days: GreetingDay[]; next: string | null }> {
  const max = DAYS_PER_PAGE * 4;
  const snap = await getDocsFromServer(query(
    collection(db, 'nightMessages'), where('coupleId', '==', coupleId), where('date', '<', before), orderBy('date', 'desc'), limit(max),
  ));
  const all = snap.docs.map(read);
  const cut = all.length === max ? all[max - 1]!.date : null;
  const days: GreetingDay[] = [];
  for (const message of all) {
    if (message.date === cut) continue;
    if (days.at(-1)?.date !== message.date) days.push({ date: message.date, messages: [] });
    days.at(-1)!.messages.push(message);
  }
  for (const day of days) day.messages.sort((a, b) => (a.type === b.type ? a.sentAt.getTime() - b.sentAt.getTime() : a.type === 'morning' ? -1 : 1));
  return { days, next: cut ? addDaysYMD(cut, 1) : null };
}
