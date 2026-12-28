import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';

import { db } from '../config/firebase';
import { encodeJpeg, forgetPhoto, makePhotoWrite, photoDataRefForCouple, toDataUrl } from '../photos';

type Size = { width?: number | undefined; height?: number | undefined };

/** 커버 사진을 바꾼다. 원본, 커플 문서의 참조, 예전 원본 삭제를 한 번에 저장한다. 상대 화면도 함께 바뀐다. */
export async function setCoverPhoto(coupleId: string, uid: string, uri: string, size: Size = {}): Promise<void> {
  const [large, thumb] = await Promise.all([
    encodeJpeg(uri, { maxSide: 1280, quality: 0.7, ...size }),
    encodeJpeg(uri, { maxSide: 400, quality: 0.5, maxChars: 80_000, ...size }),
  ]);
  const photo = makePhotoWrite(coupleId, uid, large);
  await replaceCover(coupleId, { ref: photo.url, thumb: toDataUrl(thumb.base64), by: uid }, photo);
}

export async function clearCoverPhoto(coupleId: string): Promise<void> {
  await replaceCover(coupleId, null);
}

async function replaceCover(
  coupleId: string,
  next: { ref: string; thumb: string; by: string } | null,
  photo?: ReturnType<typeof makePhotoWrite>,
): Promise<void> {
  const coupleRef = doc(db, 'couples', coupleId);
  const previous = await runTransaction(db, async tx => {
    const couple = await tx.get(coupleRef);
    const old = couple.data()?.coverPhoto?.ref as string | undefined;
    const oldRef = photoDataRefForCouple(old, coupleId);
    if (photo) await tx.set(photo.ref, photo.data);
    await tx.update(coupleRef, { coverPhoto: next ? { ...next, at: serverTimestamp() } : null });
    if (oldRef) await tx.delete(oldRef);
    return old;
  });
  forgetPhoto(previous);
}
