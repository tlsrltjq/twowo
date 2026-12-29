import { collection, doc, getDoc, getDocsFromServer, query, where } from 'firebase/firestore';
import { deleteObject, ref } from 'firebase/storage';

import { albumRef } from '../album';
import { db, storage } from '../config/firebase';
import { forgetPhoto, forgetThumb, photoDataRefForCouple } from '../photos';
import { transact } from '../utils/transact';

// BR-8: 이벤트 삭제 시 photos 메타와 사진 데이터 모두 정리
//   - ADR-032 이후: originalUrl 이 가리키는 photoData 문서 삭제 (썸네일은 photos 문서 안에 있음)
//   - 이전 데이터: Storage 원본/썸네일 삭제 시도(결제 계정 종료로 실패할 수 있어 무시)
export async function deleteEvent(eventId: string): Promise<void> {
  const event = await getDoc(doc(db, 'calendarEvents', eventId));
  if (!event.exists() || typeof event.data()?.coupleId !== 'string') throw new Error('일정을 찾을 수 없습니다');
  const photosSnap = await getDocsFromServer(
    query(collection(db, 'photos'), where('coupleId', '==', event.data()!.coupleId), where('eventId', '==', eventId)),
  );

  if (photosSnap.size > 200) throw new Error('사진이 많아 한 번에 삭제하지 못했습니다');
  const legacyPaths: string[] = [];
  const originals: (string | undefined)[] = [];
  let photoIds: string[] = [];
  await transact(async tx => {
    legacyPaths.length = 0; originals.length = 0;
    const eventRef = doc(db, 'calendarEvents', eventId);
    const fresh = await tx.get(eventRef);
    if (!fresh.exists()) return;
    const coupleId = fresh.data().coupleId as string;
    // 조회 뒤 추가된 사진도 최신 일정 참조에서 읽는다. 업로드와 동일한 일정 문서로 충돌을 감지한다.
    const ids = [...new Set([...photosSnap.docs.map(p => p.id), ...(fresh.data().photoIds ?? []) as string[]])];
    if (ids.length > 200) throw new Error('사진이 많아 한 번에 삭제하지 못했습니다');
    photoIds = ids;
    const refs = ids.map(id => doc(db, 'photos', id));
    const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
    for (let i = 0; i < snapshots.length; i++) {
      const snapshot = snapshots[i]!;
      if (!snapshot.exists()) continue;
      const data = snapshot.data();
      if (data.coupleId !== coupleId || data.eventId !== eventId) throw new Error('사진과 일정의 연결이 올바르지 않습니다');
      const originalRef = photoDataRefForCouple(data.originalUrl, coupleId);
      if (originalRef) await tx.delete(originalRef);
      await tx.delete(refs[i]!);
      await tx.delete(albumRef(coupleId, ids[i]!));
      originals.push(data.originalUrl);
      legacyPaths.push(...[data.storagePath, data.thumbnailPath].filter((p): p is string => typeof p === 'string' && !!p));
    }
    await tx.delete(eventRef);
  });
  originals.forEach(url => forgetPhoto(url));
  photoIds.forEach(id => forgetThumb(id));
  await Promise.allSettled(legacyPaths.map(path => deleteObject(ref(storage, path))));
}
