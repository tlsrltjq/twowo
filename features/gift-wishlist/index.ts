import { collection, doc, DocumentData, getCountFromServer, getDocsFromServer, limit, orderBy, query, QueryDocumentSnapshot, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { z } from 'zod';

import { db } from '../../core/config/firebase';
import { listenDoc, listenQuery } from '../../core/firestore-hooks/listen';
import { deleteRecord, PhotoEdit, saveRecord } from '../../core/photos/attached';
import { tsToDate } from '../../core/utils/firestore';
import { linkText, tidyLink } from '../../core/utils/link';
import { onlyChanged } from '../../core/utils/putDoc';

export interface Wish {
  id: string;
  /** 갖고 싶은 사람 */
  addedBy: string;
  name: string;
  memo: string | null;
  priceRange: string | null;
  link: string | null;
  photoUrl: string | null;
  thumb: string | null;
  received: boolean;
  /** 받은 때. 이 칸이 생기기 전에 받은 것은 null */
  receivedAt: Date | null;
  createdAt: Date;
}

export const wishSchema = z.object({
  name:       z.string().trim().min(1).max(60),  // BR-GW1
  memo:       z.string().trim().max(100),        // BR-GW2
  priceRange: z.string().trim().max(30),         // BR-GW2
  link:       linkText,                          // BR-GW7
});
export type WishInput = z.infer<typeof wishSchema>;

const all = (coupleId: string) => query(collection(db, 'wishlistItems'), where('coupleId', '==', coupleId));
const MAX = 300;

function read(snap: QueryDocumentSnapshot<DocumentData>): Wish {
  const d = snap.data({ serverTimestamps: 'estimate' });
  const received = d.received === true;
  return {
    id: snap.id, addedBy: d.addedBy, name: d.name, memo: d.memo ?? null, priceRange: d.priceRange ?? null, link: d.link ?? null,
    photoUrl: d.photoUrl ?? null, thumb: d.thumb ?? null, received, receivedAt: received && d.receivedAt ? tsToDate(d.receivedAt) : null, createdAt: tsToDate(d.createdAt),
  };
}

export const newWishId = () => doc(collection(db, 'wishlistItems')).id;

/** BR-GW3: 내 목록에 만들거나 고친다. 상대의 것은 고칠 수 없다(보안 규칙). 고칠 때는 바뀐 칸의 이름을 함께 준다. */
export async function saveWish(coupleId: string, uid: string, id: string, input: WishInput, photo: PhotoEdit = 'keep', changed: readonly string[] | null = null): Promise<void> {
  const { name, memo, priceRange, link } = wishSchema.parse(input);
  await saveRecord(doc(db, 'wishlistItems', id), {
    coupleId, uid, photo,
    values: onlyChanged({ name, memo: memo || null, priceRange: priceRange || null, link: tidyLink(link) ?? null }, changed),
    first: changed ? null : { received: false, receivedAt: null, createdAt: serverTimestamp() },
  });
}

/** BR-GW4: 받은 사람이 자기 목록에서 표시하고 되돌린다. */
export const setReceived = (id: string, received: boolean) =>
  updateDoc(doc(db, 'wishlistItems', id), { received, receivedAt: received ? serverTimestamp() : null });

/** BR-GW6: 내 것만 지운다. 사진도 함께 지워진다. */
export const deleteWish = (id: string) => deleteRecord(doc(db, 'wishlistItems', id));

/** BR-GW5: 두 사람의 목록을 새것부터 실시간으로 */
export function subscribeWishes(coupleId: string, next: (wishes: Wish[]) => void, fail?: (e: Error) => void): () => void {
  return listenQuery(query(all(coupleId), orderBy('createdAt', 'desc'), limit(MAX)), read, next, fail);
}

const holdsRef = (coupleId: string, uid: string) => doc(db, `couples/${coupleId}/wishHolds`, uid);

/** BR-GW8: 내가 찜해 둔 상대의 위시. 나만 읽을 수 있는 문서에 따로 둔다. */
export function subscribeHolds(coupleId: string, uid: string, next: (ids: string[]) => void, fail?: (e: Error) => void): () => void {
  return listenDoc(holdsRef(coupleId, uid), snap => (snap.data()?.ids ?? []) as string[], ids => next(ids ?? []), fail);
}

/** BR-GW8: 찜하거나 푼다. held 는 지금 찜한 것 가운데 아직 남아 있는 것이다(지워진 위시의 찜은 여기서 함께 사라진다). */
export const setHold = (coupleId: string, uid: string, held: string[], id: string, on: boolean) =>
  setDoc(holdsRef(coupleId, uid), { ids: on ? [...held.filter(h => h !== id), id] : held.filter(h => h !== id) });

/** 우리 탭의 한 줄: 적어 둔 개수와 가장 최근 것 */
export async function getWishlistSummary(coupleId: string): Promise<{ count: number; latest: string | null }> {
  const [count, last] = await Promise.all([getCountFromServer(all(coupleId)), getDocsFromServer(query(all(coupleId), orderBy('createdAt', 'desc'), limit(1)))]);
  return { count: count.data().count, latest: (last.docs[0]?.data().name as string | undefined) ?? null };
}
