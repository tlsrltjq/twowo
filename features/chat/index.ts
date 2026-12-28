import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
} from 'firebase/firestore';

import { db } from '../../core/config/firebase';
import { encodeJpeg, makePhotoWrite } from '../../core/photos';
import type { Message } from './types';

export type { Message };
export type { PendingImage } from './types';

export function subscribeMessages(
  coupleId: string,
  cb: (messages: Message[]) => void,
): () => void {
  const q = query(
    collection(db, 'couples', coupleId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(50),
  );
  return onSnapshot(q, snap => {
    cb(
      snap.docs.map(d => ({
        id: d.id,
        senderId: d.data().senderId as string,
        text: d.data().text as string,
        ...(d.data().imageUrl ? { imageUrl: d.data().imageUrl as string } : {}),
        createdAt: d.data().createdAt?.toDate() ?? null,
      })),
    );
  });
}

export async function sendMessage(
  coupleId: string,
  senderId: string,
  text: string,
): Promise<void> {
  if (text.length > 1000) throw new Error('텍스트는 최대 1000자입니다');
  await addDoc(collection(db, 'couples', coupleId, 'messages'), {
    senderId,
    text: text.trim(),
    createdAt: serverTimestamp(),
  });
}

export function subscribeUnreadCount(
  coupleId: string,
  myUid: string,
  since: Date,
  cb: (n: number) => void,
): () => void {
  const q = query(
    collection(db, 'couples', coupleId, 'messages'),
    where('createdAt', '>', Timestamp.fromDate(since)),
    limit(10),
  );
  return onSnapshot(q, snap => {
    cb(snap.docs.filter(d => d.data().senderId !== myUid).length);
  });
}

export async function sendImageMessage(
  coupleId: string,
  senderId: string,
  localUri: string,
  operationId?: string,
): Promise<void> {
  if (operationId && !/^[A-Za-z0-9_-]{1,120}$/.test(operationId)) throw new Error('잘못된 작업 ID입니다');
  const encoded = await encodeJpeg(localUri, { maxSide: 1080, quality: 0.7 });
  const msgRef = operationId ? doc(db, `couples/${coupleId}/messages`, operationId) : doc(collection(db, `couples/${coupleId}/messages`));
  const photo = makePhotoWrite(coupleId, senderId, encoded);
  await runTransaction(db, async tx => {
    const existing = await tx.get(msgRef);
    if (existing.exists()) {
      if (existing.data().senderId !== senderId) throw new Error('다른 사람의 전송 ID입니다');
      return;
    }
    await tx.set(photo.ref, photo.data);
    await tx.set(msgRef, { senderId, text: '', imageUrl: photo.url, createdAt: serverTimestamp() });
  });
}
