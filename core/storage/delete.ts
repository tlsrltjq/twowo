import { doc, serverTimestamp } from 'firebase/firestore';
import { deleteObject, ref } from 'firebase/storage';

import { albumRef } from '../album';
import { db, storage } from '../config/firebase';
import { forgetPhoto, forgetThumb, photoDataRefForCouple } from '../photos';
import { transact } from '../utils/transact';

export async function deletePhoto(photoId: string): Promise<void> {
  const removed = await transact(async tx => {
    const photoRef = doc(db, 'photos', photoId);
    const photo = await tx.get(photoRef);
    if (!photo.exists()) return null;
    const data = photo.data();
    const eventRef = doc(db, 'calendarEvents', data.eventId);
    const event = await tx.get(eventRef);
    if (event.exists() && event.data().coupleId !== data.coupleId) throw new Error('사진과 일정의 연결이 올바르지 않습니다');
    const originalRef = photoDataRefForCouple(data.originalUrl, data.coupleId);
    if (originalRef) await tx.delete(originalRef);
    await tx.delete(photoRef);
    await tx.delete(albumRef(data.coupleId, photoId));
    if (event.exists()) await tx.update(eventRef, {
      ...(event.data().coverPhotoId === photoId ? { coverPhotoId: null } : {}),
      photoIds: ((event.data().photoIds ?? []) as string[]).filter(id => id !== photoId), updatedAt: serverTimestamp(),
    });
    return data;
  });
  forgetThumb(photoId);
  if (!removed) return;
  forgetPhoto(removed.originalUrl);
  await Promise.allSettled([removed.storagePath, removed.thumbnailPath]
    .filter((p): p is string => typeof p === 'string' && !!p)
    .map(p => deleteObject(ref(storage, p))));
}
