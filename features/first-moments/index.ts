import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getCountFromServer,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore' ;

import { db } from '../../core/config/firebase';
import { getTodayKST } from '../../core/utils/date';
import { tsToDate } from '../../core/utils/firestore';

export interface FirstMoment {
  id: string;
  coupleId: string;
  addedBy: string;
  title: string;
  date: string;
  memo?: string;
  createdAt: Date;
}

function fromFirestore(id: string, data: DocumentData): FirstMoment {
  return {
    id,
    coupleId: data.coupleId,
    addedBy:  data.addedBy,
    title:    data.title,
    date:     data.date,
    memo:     data.memo,
    createdAt: tsToDate(data.createdAt),
  };
}

// BR-FM1: 제목 1~60자
// BR-FM2: 과거 날짜만 (오늘 포함)
// BR-FM3: 메모 선택
export async function addFirstMoment(
  coupleId: string,
  addedBy: string,
  title: string,
  date: string,
  memo?: string,
): Promise<void> {
  const trimmedTitle = title.trim();
  if (trimmedTitle.length === 0 || trimmedTitle.length > 60) {
    throw new Error('제목은 1~60자여야 합니다');
  }
  const today = getTodayKST();
  if (date > today) {
    throw new Error('과거 날짜만 기록할 수 있어요');
  }
  const payload: DocumentData = {
    coupleId,
    addedBy,
    title: trimmedTitle,
    date,
    createdAt: serverTimestamp(),
  };
  if (memo && memo.trim()) {
    payload.memo = memo.trim().slice(0, 100);
  }
  await addDoc(collection(db, 'firstMoments'), payload);
}

// BR-FM5: 삭제 (보안 규칙에서 addedBy == uid 강제)
export async function deleteFirstMoment(id: string): Promise<void> {
  await deleteDoc(doc(db, 'firstMoments', id));
}

// BR-FM4: 실시간
// BR-FM6: date ASC
export function subscribeFirstMoments(
  coupleId: string,
  cb: (moments: FirstMoment[]) => void,
): () => void {
  const q = query(
    collection(db, 'firstMoments'),
    where('coupleId', '==', coupleId),
    orderBy('date', 'asc'),
  );
  return onSnapshot(
    q,
    (snap) => { cb(snap.docs.map(d => fromFirestore(d.id, d.data() as DocumentData))); },
    () => { cb([]); },
  );
}

/** 우리 탭의 한 줄: 개수와 가장 최근 것 */
export async function getMomentsSummary(coupleId: string): Promise<{ count: number; latest: string | null }> {
  const mine = query(collection(db, 'firstMoments'), where('coupleId', '==', coupleId));
  const [count, last] = await Promise.all([getCountFromServer(mine), getDocsFromServer(query(mine, orderBy('date', 'desc'), limit(1)))]);
  return { count: count.data().count, latest: (last.docs[0]?.data().title as string | undefined) ?? null };
}
