import { arrayRemove, doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { deleteObject, ref } from 'firebase/storage';

import { db, storage } from '../config/firebase';
import { forgetPhoto, photoDataRefForCouple } from '../photos';

export async function deletePhoto(photoId: string): Promise<void> {
  const photoRef = doc(db, 'photos', photoId);
  const photoDoc = await getDoc(photoRef);
  if (!photoDoc.exists()) return;
  const { originalUrl, storagePath, thumbnailPath, eventId, coupleId } = photoDoc.data() as {
    originalUrl?: string;
    storagePath?: string;
    thumbnailPath?: string;
    eventId: string;
    coupleId: string;
  };

  const batch = writeBatch(db);
  const originalRef = photoDataRefForCouple(originalUrl, coupleId);
  if (originalRef) batch.delete(originalRef);
  batch.delete(photoRef);
  batch.update(doc(db, 'calendarEvents', eventId), {
    photoIds:  arrayRemove(photoId),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  forgetPhoto(originalUrl);
  await Promise.allSettled([storagePath, thumbnailPath]
    .filter((p): p is string => !!p)
    .map(p => deleteObject(ref(storage, p))));
}
