// 일정 사진 업로드 (ADR-032: Cloud Storage 대신 Firestore 에 저장)
import { doc, serverTimestamp } from 'firebase/firestore';

import { albumData, albumRef } from '../album';
import { auth, db } from '../config/firebase';
import { encodeJpeg, makePhotoWrite, toDataUrl } from '../photos';
import { toKSTYMD } from '../utils/date';
import { tsToDate } from '../utils/firestore';
import { RecordError } from '../utils/putDoc';
import { transact } from '../utils/transact';

/** BR-5: 일정 하나에 붙일 수 있는 사진 */
export const MAX_PHOTOS = 20;

export function newPhotoId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// BR-5: 20장 초과 시 거부
export function guardPhotoLimit(currentCount: number): void {
  if (currentCount >= MAX_PHOTOS) {
    throw new Error(`photoIds limit exceeded (max ${MAX_PHOTOS})`);
  }
}

// BR-6: 큰 이미지 1280px/0.7, 썸네일 400px/0.6. EXIF 제거(manipulateAsync 재인코딩).
// BR-7: 원본·메타·일정 참조를 한 트랜잭션으로 저장. 일정 삭제/동시 업로드와 충돌 시 재검사.
export async function uploadPhoto(
  localUri: string,
  ctx: { coupleId: string; eventId: string; currentPhotoCount: number; width?: number; height?: number; operationId?: string },
): Promise<{ photoId: string; originalUrl: string; thumbUrl: string }> {
  if (!ctx.operationId) guardPhotoLimit(ctx.currentPhotoCount);

  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('로그인이 필요합니다');
  const photoId = ctx.operationId ?? newPhotoId();
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(photoId)) throw new Error('잘못된 작업 ID입니다');
  const size = { width: ctx.width, height: ctx.height };

  const [original, thumb] = await Promise.all([
    encodeJpeg(localUri, { maxSide: 1280, quality: 0.7, ...size }),
    encodeJpeg(localUri, { maxSide: 400, quality: 0.6, maxChars: 120_000, ...size }),
  ]);

  const photo = makePhotoWrite(ctx.coupleId, uid, original);
  const thumbUrl = toDataUrl(thumb.base64);
  const result = await transact(async tx => {
    const eventRef = doc(db, 'calendarEvents', ctx.eventId);
    const metaRef = doc(db, 'photos', photoId);
    const [event, previous] = await Promise.all([tx.get(eventRef), tx.get(metaRef)]);
    if (!event.exists() || event.data().coupleId !== ctx.coupleId) throw new RecordError('gone');
    if (previous.exists()) {
      const data = previous.data();
      if (data.eventId !== ctx.eventId || data.coupleId !== ctx.coupleId) throw new Error('다른 작업의 사진 ID입니다');
      return { photoId, originalUrl: data.originalUrl as string, thumbUrl: data.thumbUrl as string };
    }
    const ids = (event.data().photoIds ?? []) as string[];
    guardPhotoLimit(ids.length);
    await tx.set(photo.ref, photo.data);
    await tx.set(metaRef, {
      id: photoId, eventId: ctx.eventId, coupleId: ctx.coupleId,
      originalUrl: photo.url, thumbUrl, width: original.width, height: original.height, uploadedBy: uid,
      createdAt: serverTimestamp(),
    });
    await tx.set(albumRef(ctx.coupleId, photoId), albumData({
      date: toKSTYMD(tsToDate(event.data().date)), source: 'event', sourceId: ctx.eventId, ref: photo.url, thumb: thumbUrl, by: uid,
    }));
    await tx.update(eventRef, { photoIds: [...ids, photoId], updatedAt: serverTimestamp() });
    return { photoId, originalUrl: photo.url, thumbUrl };
  });
  return result;
}
