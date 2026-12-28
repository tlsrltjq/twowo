import { collection, doc, DocumentData, getCountFromServer, getDocsFromServer, limit, orderBy, query, QueryDocumentSnapshot, serverTimestamp, where } from 'firebase/firestore';
import { z } from 'zod';

import { db } from '../../core/config/firebase';
import { listenQuery } from '../../core/firestore-hooks/listen';
import { deleteRecord, deleteRecordPhoto, PhotoEdit, saveRecord } from '../../core/photos/attached';
import { daysBetween, getTodayKST } from '../../core/utils/date';
import { tsToDate } from '../../core/utils/firestore';
import { onlyChanged } from '../../core/utils/putDoc';

export interface FirstMoment {
  id: string;
  addedBy: string;
  title: string;
  /** 'YYYY-MM-DD' */
  date: string;
  memo: string | null;
  photoUrl: string | null;
  thumb: string | null;
  createdAt: Date;
}

export const TITLE_MAX = 60;
// BR-FM1: 제목 1~60자, BR-FM3: 메모 100자까지
export const momentSchema = z.object({
  title: z.string().trim().min(1).max(TITLE_MAX),
  date:  z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  memo:  z.string().trim().max(100),
});
export type MomentInput = z.infer<typeof momentSchema>;

const all = (coupleId: string) => query(collection(db, 'firstMoments'), where('coupleId', '==', coupleId));

function read(snap: QueryDocumentSnapshot<DocumentData>): FirstMoment {
  const d = snap.data();
  return {
    id: snap.id, addedBy: d.addedBy, title: d.title, date: d.date, memo: d.memo ?? null,
    photoUrl: d.photoUrl ?? null, thumb: d.thumb ?? null, createdAt: tsToDate(d.createdAt),
  };
}

export const newMomentId = () => doc(collection(db, 'firstMoments')).id;

interface MomentOptions {
  /** 지난 일정에서 남길 때만: 그 일정 */
  eventId?: string | null;
  /** 고칠 때만: 바뀐 칸의 이름 */
  changed?: readonly string[] | null;
}

/** BR-FM7: 만들거나 고친다. */
export async function saveMoment(coupleId: string, uid: string, id: string, input: MomentInput, photo: PhotoEdit = 'keep', { eventId = null, changed = null }: MomentOptions = {}): Promise<void> {
  const { title, date, memo } = momentSchema.parse(input);
  if (date > getTodayKST()) throw new Error('지난 날만 적을 수 있습니다'); // BR-FM2
  await saveRecord(doc(db, 'firstMoments', id), {
    coupleId, uid, photo, album: 'first',
    values: onlyChanged({ title, date, memo: memo || null }, changed), first: changed ? null : { eventId, createdAt: serverTimestamp() },
  });
}

/** BR-FM5: 적은 사람만 지운다(보안 규칙). 사진도 함께 지워진다. */
export const deleteMoment = (id: string) => deleteRecord(doc(db, 'firstMoments', id));

/** 우리 탭의 사진 묶음에서 지울 때: 기록은 두고 사진만 뺀다. */
export const deleteMomentPhoto = (id: string, photo: string) => deleteRecordPhoto(doc(db, 'firstMoments', id), photo);

/** BR-FM4/6: 새것부터 count 개를 실시간으로. 같은 날이면 나중에 적은 것이 앞이다. */
export function subscribeMoments(coupleId: string, count: number, next: (moments: FirstMoment[]) => void, fail?: (e: Error) => void): () => void {
  const newest = (a: FirstMoment, b: FirstMoment) => b.date.localeCompare(a.date) || b.createdAt.getTime() - a.createdAt.getTime();
  return listenQuery(query(all(coupleId), orderBy('date', 'desc'), limit(count)), read, items => next(items.sort(newest)), fail);
}

/** BR-FM9: 이 일정에서 남긴 기록. 없으면 null */
export function subscribeMomentOf(coupleId: string, eventId: string, next: (moment: FirstMoment | null) => void, fail?: (e: Error) => void): () => void {
  return listenQuery(query(all(coupleId), where('eventId', '==', eventId), limit(1)), read, ([moment]) => next(moment ?? null), fail);
}

/** BR-FM10: '사귄 지 340일째' · '사귄 날' · '만나기 전'. 사귄 날을 정하지 않았으면 null */
export function dayOfUs(date: string, since: string | null): string | null {
  if (since === null) return null;
  return date < since ? '만나기 전' : date === since ? '사귄 날' : `사귄 지 ${daysBetween(since, date) + 1}일째`;
}

export const countMoments = async (coupleId: string) => (await getCountFromServer(all(coupleId))).data().count;

/** 우리 탭의 한 줄: 개수와 가장 최근 것 */
export async function getMomentsSummary(coupleId: string): Promise<{ count: number; latest: string | null }> {
  const [count, last] = await Promise.all([countMoments(coupleId), getDocsFromServer(query(all(coupleId), orderBy('date', 'desc'), limit(1)))]);
  return { count, latest: (last.docs[0]?.data().title as string | undefined) ?? null };
}
