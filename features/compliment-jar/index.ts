import {
  collection, doc, documentId, getCountFromServer, getDocsFromServer, limit, orderBy, query, QueryDocumentSnapshot, serverTimestamp, updateDoc, where,
} from 'firebase/firestore';

import { db } from '../../core/config/firebase';
import { listenQuery } from '../../core/firestore-hooks/listen';
import { tsToDate } from '../../core/utils/firestore';
import { putDoc } from '../../core/utils/putDoc';

export interface Compliment {
  id: string;
  fromUid: string;
  toUid: string;
  text: string;
  createdAt: Date;
  /** 읽음 기록이 생기기 전의 칭찬은 읽었는지 알 수 없어 undefined 다. */
  readAt: Date | null | undefined;
}

/** 받은 것과 넣은 것 */
export type Side = 'received' | 'sent';
export const COMPLIMENT_MAX = 150;

const all = (coupleId: string) => query(collection(db, 'compliments'), where('coupleId', '==', coupleId));
const of = (coupleId: string, uid: string, side: Side) => query(all(coupleId), where(side === 'received' ? 'toUid' : 'fromUid', '==', uid));

function read(snap: QueryDocumentSnapshot): Compliment {
  const d = snap.data({ serverTimestamps: 'estimate' });
  return {
    id: snap.id, fromUid: d.fromUid, toUid: d.toUid, text: d.text, createdAt: tsToDate(d.createdAt),
    readAt: d.readAt ? tsToDate(d.readAt) : d.readAt as null | undefined,
  };
}

export const newComplimentId = () => doc(collection(db, 'compliments')).id;

/** BR-CJ1/2/3: 상대에게 넣는다. 넣은 뒤에는 고치거나 지울 수 없다. 같은 ID 로 다시 보내도 하나만 남는다. */
export async function addCompliment(coupleId: string, fromUid: string, toUid: string, text: string, id: string = newComplimentId()): Promise<void> {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > COMPLIMENT_MAX) throw new Error(`칭찬은 1~${COMPLIMENT_MAX}자여야 합니다`);
  await putDoc(doc(db, 'compliments', id), {}, { coupleId, fromUid, toUid, text: trimmed, readAt: null, createdAt: serverTimestamp() });
}

/** BR-CJ4/5: 새것부터 count 개를 실시간으로 */
export function subscribeCompliments(coupleId: string, uid: string, side: Side, count: number, next: (items: Compliment[]) => void, fail?: (e: Error) => void): () => void {
  return listenQuery(query(of(coupleId, uid, side), orderBy('createdAt', 'desc'), limit(count)), read, next, fail);
}

export const countCompliments = async (coupleId: string, uid: string, side: Side) => (await getCountFromServer(of(coupleId, uid, side))).data().count;

const UNREAD_MAX = 50;

/** BR-CJ6: 내가 아직 안 읽은 칭찬, 오래된 것부터. 읽음 기록이 생기기 전의 칭찬은 읽은 것으로 본다. */
export function subscribeUnreadCompliments(coupleId: string, uid: string, next: (unread: Compliment[]) => void, fail?: (e: Error) => void): () => void {
  const q = query(of(coupleId, uid, 'received'), where('readAt', '==', null), limit(UNREAD_MAX));
  return listenQuery(q, read, items => next(items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())), fail);
}

/** BR-CJ6: 화면에서 본 칭찬을 읽음으로 남긴다. 한 번만 적을 수 있다(보안 규칙). */
export const markComplimentRead = (id: string) => updateDoc(doc(db, 'compliments', id), { readAt: serverTimestamp() });

/** BR-CJ7: 받은 칭찬 가운데 아무거나 하나. 지금 보고 있는 것은 빼고, 다른 것이 없으면 null */
export async function drawCompliment(coupleId: string, uid: string, showing: string | null, from: string = newComplimentId()): Promise<Compliment | null> {
  // 문서 ID 는 무작위라 아무 데서나 시작해 뒤로 두 개를 읽으면 된다. 끝에 닿았으면 처음부터 읽는다.
  const take = async (at: string | null) =>
    (await getDocsFromServer(query(of(coupleId, uid, 'received'), ...(at === null ? [] : [where(documentId(), '>=', at)]), orderBy(documentId()), limit(2)))).docs.map(read);
  const other = (items: Compliment[]) => items.find(c => c.id !== showing) ?? null;
  return other(await take(from)) ?? other(await take(null));
}

/** 우리 탭의 한 줄: 내가 받은 개수와 가장 최근에 받은 것. 아직 열지 않았으면 글은 주지 않는다(BR-CJ6). */
export async function getComplimentSummary(coupleId: string, uid: string): Promise<{ count: number; latest: string | null }> {
  const [count, last] = await Promise.all([
    countCompliments(coupleId, uid, 'received'), getDocsFromServer(query(of(coupleId, uid, 'received'), orderBy('createdAt', 'desc'), limit(1))),
  ]);
  const newest = last.docs[0]?.data();
  return { count, latest: newest && newest.readAt !== null ? newest.text as string : null };
}
