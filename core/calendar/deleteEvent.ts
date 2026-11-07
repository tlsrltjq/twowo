import { collection, doc, getDoc, getDocs, query, where, writeBatch } from 'firebase/firestore';
import { deleteObject, ref } from 'firebase/storage';

import { db, storage } from '../config/firebase';
import { forgetPhoto, photoDataRefForCouple } from '../photos';

// BR-8: 이벤트 삭제 시 photos 메타와 사진 데이터 모두 정리
//   - ADR-032 이후: originalUrl 이 가리키는 photoData 문서 삭제 (썸네일은 photos 문서 안에 있음)
//   - 이전 데이터: Storage 원본/썸네일 삭제 시도(결제 계정 종료로 실패할 수 있어 무시)
export async function deleteEvent(eventId: string): Promise<void> {
  const event = await getDoc(doc(db, 'calendarEvents', eventId));
  if (!event.exists() || typeof event.data()?.coupleId !== 'string') throw new Error('일정을 찾을 수 없습니다');
  const photosSnap = await getDocs(
    query(collection(db, 'photos'), where('coupleId', '==', event.data()!.coupleId), where('eventId', '==', eventId)),
  );

  if (photosSnap.size > 200) throw new Error('사진이 많아 한 번에 삭제하지 못했습니다');
  const batch = writeBatch(db);
  const legacyPaths: string[] = [];
  const originals: (string | undefined)[] = [];
  for (const photoDoc of photosSnap.docs) {
    const { originalUrl, storagePath, thumbnailPath } = photoDoc.data() as {
      originalUrl?: string;
      storagePath?: string;
      thumbnailPath?: string;
    };
    const originalRef = photoDataRefForCouple(originalUrl, event.data()!.coupleId);
    if (originalRef) batch.delete(originalRef);
    batch.delete(photoDoc.ref);
    originals.push(originalUrl);
    legacyPaths.push(...[storagePath, thumbnailPath].filter((p): p is string => !!p));
  }
  batch.delete(doc(db, 'calendarEvents', eventId));
  await batch.commit();
  originals.forEach(forgetPhoto);
  // 과거 유료 Storage 객체는 별도 서비스라 원자적으로 정리할 수 없다.
  await Promise.allSettled(legacyPaths.map(path => deleteObject(ref(storage, path))));
}
