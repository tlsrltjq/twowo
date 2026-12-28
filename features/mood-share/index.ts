import { collection, doc, DocumentData, DocumentSnapshot, getDocsFromServer, limit, orderBy, query, serverTimestamp, where } from 'firebase/firestore';

import { db } from '../../core/config/firebase';
import { listenDoc } from '../../core/firestore-hooks/listen';
import { getTodayKST } from '../../core/utils/date';
import { tsToDate } from '../../core/utils/firestore';
import { transact } from '../../core/utils/transact';
import { MoodCheck, MoodCheckInput, moodCheckInputSchema, moodLabel } from './schema';

const moodRef = (coupleId: string, uid: string, date: string) => doc(db, 'moodChecks', `${coupleId}_${uid}_${date}`);

function read(snap: DocumentSnapshot<DocumentData>): MoodCheck {
  const d = snap.data()!;
  return {
    id: snap.id, userId: d.userId, date: d.date, mood: d.mood, canMeet: d.canMeet === true,
    memo: d.memo?.trim() ? d.memo : null, updatedAt: tsToDate(d.updatedAt),
  };
}

// BR-2/3: 오늘(KST) 문서에만 쓴다. 다시 저장하면 고친다. 예전 앱이 넣은 에너지 값은 지우지 않는다.
export async function setTodayMood(input: MoodCheckInput): Promise<void> {
  const { coupleId, userId, mood, canMeet, memo } = moodCheckInputSchema.parse(input);
  const date = getTodayKST();
  const ref = moodRef(coupleId, userId, date);
  await transact(async tx => {
    const before = await tx.get(ref);
    await tx.set(ref, {
      ...(before.exists() ? before.data() : { createdAt: serverTimestamp() }),
      coupleId, userId, date, mood, canMeet, memo: memo || null, updatedAt: serverTimestamp(),
    });
  });
}

// BR-6: 그날의 한 줄을 실시간으로. 아직 없으면 null
export function subscribeMood(coupleId: string, uid: string, date: string, next: (mood: MoodCheck | null) => void, fail?: (e: Error) => void): () => void {
  return listenDoc(moodRef(coupleId, uid, date), read, next, fail);
}

// BR-7: 최근 기록(읽기만)
export async function getRecentMoods(coupleId: string, uid: string, days = 7): Promise<MoodCheck[]> {
  const snap = await getDocsFromServer(query(
    collection(db, 'moodChecks'), where('coupleId', '==', coupleId), where('userId', '==', uid), orderBy('date', 'desc'), limit(days),
  ));
  return snap.docs.map(read);
}

/** 채팅 머리말의 한 줄: '저녁에 볼까 · 오늘 만날 수 있음'. 적은 말이 없으면 기분을 쓴다. */
export const moodLine = ({ memo, mood, canMeet }: MoodCheck): string =>
  [memo ?? `기분 ${moodLabel(mood)}`, canMeet && '오늘 만날 수 있음'].filter(Boolean).join(' · ');

export type { Mood, MoodCheck, MoodCheckInput } from './schema';
export { MEMO_MAX, moodLabel, MOODS } from './schema';
