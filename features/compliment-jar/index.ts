import { addDoc, collection, DocumentData, getCountFromServer, getDocsFromServer, limit, onSnapshot, orderBy, query, serverTimestamp, where } from 'firebase/firestore';

import { db } from '../../core/config/firebase';
import { listenQuery } from '../../core/firestore-hooks/listen';
import { tsToDate } from '../../core/utils/firestore';

export interface Compliment {
  id: string;
  coupleId: string;
  fromUid: string;
  toUid: string;
  text: string;
  createdAt: Date;
}

function fromFirestore(id: string, data: DocumentData): Compliment {
  return {
    id,
    coupleId:  data.coupleId,
    fromUid:   data.fromUid,
    toUid:     data.toUid,
    text:      data.text,
    createdAt: tsToDate(data.createdAt),
  };
}

// BR-CJ1: 최대 150자, 공백 금지
// BR-CJ3: toUid = 상대방
export async function addCompliment(
  coupleId: string,
  fromUid: string,
  toUid: string,
  text: string,
): Promise<void> {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > 150) {
    throw new Error('칭찬은 1~150자여야 합니다');
  }
  await addDoc(collection(db, 'compliments'), {
    coupleId,
    fromUid,
    toUid,
    text: trimmed,
    readAt: null,
    createdAt: serverTimestamp(),
  });
}

// BR-CJ4: 실시간 구독
// BR-CJ5: createdAt DESC 정렬
export function subscribeCompliments(
  coupleId: string,
  cb: (compliments: Compliment[]) => void,
): () => void {
  const q = query(
    collection(db, 'compliments'),
    where('coupleId', '==', coupleId),
    orderBy('createdAt', 'desc'),
  );
  return onSnapshot(
    q,
    (snap) => { cb(snap.docs.map(d => fromFirestore(d.id, d.data() as DocumentData))); },
    () => { cb([]); },
  );
}

const UNREAD_MAX = 50;

/** BR-CJ6: 내가 아직 안 읽은 칭찬, 오래된 것부터. 읽음 기록이 생기기 전의 칭찬은 읽은 것으로 본다. */
export function subscribeUnreadCompliments(coupleId: string, uid: string, next: (unread: Compliment[]) => void, fail?: (e: Error) => void): () => void {
  const q = query(collection(db, 'compliments'), where('coupleId', '==', coupleId), where('toUid', '==', uid), where('readAt', '==', null), limit(UNREAD_MAX));
  return listenQuery(q, d => fromFirestore(d.id, d.data()), items => next(items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())), fail);
}

/** 우리 탭의 한 줄: 내가 받은 개수와 가장 최근에 받은 것 */
export async function getComplimentSummary(coupleId: string, uid: string): Promise<{ count: number; latest: string | null }> {
  const received = query(collection(db, 'compliments'), where('coupleId', '==', coupleId), where('toUid', '==', uid));
  const [count, last] = await Promise.all([getCountFromServer(received), getDocsFromServer(query(received, orderBy('createdAt', 'desc'), limit(1)))]);
  return { count: count.data().count, latest: (last.docs[0]?.data().text as string | undefined) ?? null };
}
