import { collection, doc, DocumentData, DocumentSnapshot, getDocsFromServer, limit, orderBy, query, serverTimestamp, where } from 'firebase/firestore';

import { db } from '../../core/config/firebase';
import { listenDoc } from '../../core/firestore-hooks/listen';
import { getTodayKST } from '../../core/utils/date';
import { tsToDate } from '../../core/utils/firestore';
import { transact } from '../../core/utils/transact';
import { GratitudeEntry, GratitudeInput, gratitudeInputSchema } from './schema';

const entryRef = (coupleId: string, uid: string, date: string) => doc(db, 'gratitudeEntries', `${coupleId}_${uid}_${date}`);

function read(snap: DocumentSnapshot<DocumentData>): GratitudeEntry {
  const d = snap.data()!;
  return { id: snap.id, userId: d.userId, date: d.date, message: d.message, updatedAt: tsToDate(d.updatedAt) };
}

// BR-1/2: 오늘(KST) 문서에만 쓴다. 하루에 하나, 다시 저장하면 고친다.
export async function setTodayGratitude(input: GratitudeInput): Promise<void> {
  const { coupleId, userId, message } = gratitudeInputSchema.parse(input);
  const date = getTodayKST();
  const ref = entryRef(coupleId, userId, date);
  await transact(async tx => {
    const before = await tx.get(ref);
    await tx.set(ref, {
      coupleId, userId, date, message,
      createdAt: before.exists() ? before.data().createdAt : serverTimestamp(), updatedAt: serverTimestamp(),
    });
  });
}

// BR-4: 그날의 고마움을 실시간으로. 아직 없으면 null
export function subscribeGratitude(coupleId: string, uid: string, date: string, next: (entry: GratitudeEntry | null) => void, fail?: (e: Error) => void): () => void {
  return listenDoc(entryRef(coupleId, uid, date), read, next, fail);
}

export interface GratitudeDay { date: string; entries: GratitudeEntry[] }

const PER_PERSON = 15;

/** BR-5: 지난 고마움을 날짜별로, 최신 날짜부터. before 보다 앞선 날만. 더 없으면 next 가 null. */
export async function getGratitudeHistory(coupleId: string, uids: string[], before: string): Promise<{ days: GratitudeDay[]; next: string | null }> {
  const lists = await Promise.all(uids.map(async uid => (await getDocsFromServer(query(
    collection(db, 'gratitudeEntries'), where('coupleId', '==', coupleId), where('userId', '==', uid),
    where('date', '<', before), orderBy('date', 'desc'), limit(PER_PERSON),
  ))).docs.map(read)));
  // 한 사람이 띄엄띄엄 적으면 목록의 끝 날짜가 서로 다르다. 둘 다 읽은 날까지만 보여 주고 나머지는 다음 쪽에서 읽는다.
  const edges = lists.filter(l => l.length === PER_PERSON).map(l => l.at(-1)!.date);
  const edge = edges.length ? edges.sort().at(-1)! : null;
  const byDate = new Map<string, GratitudeEntry[]>();
  for (const entry of lists.flat()) if (!edge || entry.date >= edge) byDate.set(entry.date, [...(byDate.get(entry.date) ?? []), entry]);
  return { days: [...byDate].sort((a, b) => b[0].localeCompare(a[0])).map(([date, entries]) => ({ date, entries })), next: edge };
}

export type { GratitudeEntry, GratitudeInput } from './schema';
export { MESSAGE_MAX } from './schema';
