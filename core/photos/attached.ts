// 기록 한 건에 붙는 사진 한 장(오늘의 밥·처음 한 것들·빙고 칸·위시리스트).
// 큰 사진은 photoData 에, 썸네일은 기록이나 사진 목록에 두고, 기록과 같은 트랜잭션에서 쓰고 지운다.
import { DocumentReference, getDocFromServer, runTransaction, Transaction } from 'firebase/firestore';

import { albumData, AlbumInput, albumRef } from '../album';
import { db } from '../config/firebase';
import { RecordError } from '../utils/putDoc';
import { encodeJpeg, forgetPhoto, makePhotoWrite, photoDataRefForCouple, toDataUrl } from './index';
import type { PickedPhoto } from './pick';

export interface ReadyPhoto {
  /** 기록에 적을 참조 'fsphoto:…' */
  url: string;
  thumb: string;
  write: ReturnType<typeof makePhotoWrite>;
}

export type PhotoSource = Pick<PickedPhoto, 'uri'> & Partial<PickedPhoto>;

/** 저장할 때 사진을 어떻게 할지: 새 사진, 다른 기록의 사진을 베껴 오기, 그대로 두기, 빼기(null) */
export type PhotoEdit = PhotoSource | { borrow: string } | 'keep' | null;

/** 큰 사진(긴 변 800)과 썸네일(320)로 줄여 둔다. 서버에는 아직 쓰지 않는다. */
export async function readyPhoto(coupleId: string, uid: string, { uri, width, height }: PhotoSource): Promise<ReadyPhoto> {
  const [big, small] = await Promise.all([
    encodeJpeg(uri, { maxSide: 800, quality: 0.75, width, height }),
    encodeJpeg(uri, { maxSide: 320, quality: 0.5, maxChars: 80_000, width, height }),
  ]);
  const write = makePhotoWrite(coupleId, uid, big);
  return { url: write.url, thumb: toDataUrl(small.base64), write };
}

/** 다른 기록의 사진을 내 것으로 베낀다. 그 기록을 지워도 여기에는 남는다. */
async function borrowPhoto(coupleId: string, uid: string, url: string): Promise<ReadyPhoto> {
  const ref = photoDataRefForCouple(url, coupleId);
  if (!ref) return readyPhoto(coupleId, uid, { uri: url });
  const big = (await getDocFromServer(ref)).data();
  if (!big) throw new Error('베껴 올 사진이 없습니다');
  return readyPhoto(coupleId, uid, { uri: toDataUrl(big.data), width: big.width, height: big.height });
}

/** 새 사진을 쓴다. album 을 주면 사진 목록(우리 탭)에도 한 줄을 쓴다. */
export async function putPhoto(tx: Transaction, coupleId: string, photo: ReadyPhoto, album: Omit<AlbumInput, 'ref' | 'thumb'> | null): Promise<void> {
  await tx.set(photo.write.ref, photo.write.data);
  if (album) await tx.set(albumRef(coupleId, photo.write.ref.id), albumData({ ...album, ref: photo.url, thumb: photo.thumb }));
}

/** 앞 사진을 사진 목록의 줄과 함께 지운다. 다른 커플을 가리키는 참조면 던진다. */
export async function dropPhoto(tx: Transaction, coupleId: string, url: string | null | undefined): Promise<void> {
  const ref = photoDataRefForCouple(url ?? undefined, coupleId);
  if (!ref) return;
  await tx.delete(ref);
  await tx.delete(albumRef(coupleId, ref.id));
}

interface RecordWrite {
  coupleId: string;
  uid: string;
  /** 적는 값. 고칠 때는 바뀐 칸만 준다(onlyChanged). */
  values: Record<string, unknown>;
  /** 처음 만들 때만 적는 값. 고치기만 할 때는 null */
  first: Record<string, unknown> | null;
  photo: PhotoEdit;
  /** 우리 탭의 사진 묶음에 넣을 때: 출처. 사진이 속한 날은 기록의 date 를 따른다. */
  album?: AlbumInput['source'];
}

/**
 * 사진 한 장(photoUrl·thumb)이 붙는 기록을 만들거나 고친다. 정해 둔 문서 ID 로 쓰므로 답이 끊겨 다시 눌러도 하나만 생긴다.
 * 고치려던 기록이 지워졌거나, 만들려던 자리에 상대의 것이 있으면 RecordError 를 던진다.
 * 베껴 온 사진은 원래 기록의 줄이 이미 있으므로 사진 묶음에 또 넣지 않는다.
 */
export async function saveRecord(ref: DocumentReference, { coupleId, uid, values, first, photo, album }: RecordWrite): Promise<void> {
  const borrowed = photo !== null && photo !== 'keep' && 'borrow' in photo;
  const ready = photo === null || photo === 'keep' ? null : borrowed ? await borrowPhoto(coupleId, uid, photo.borrow) : await readyPhoto(coupleId, uid, photo as PhotoSource);
  const replaced = await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    const old = snap.exists() ? snap.data() : null;
    if (!old && !first) throw new RecordError('gone');
    if (old && first && old.addedBy !== uid) throw new RecordError('taken');
    const before = (old?.photoUrl ?? null) as string | null;
    const date = (values.date ?? old?.date) as string;
    const kept = photo === 'keep' && album && before ? photoDataRefForCouple(before, coupleId) : null;
    const row = kept ? await tx.get(albumRef(coupleId, kept.id)) : null;
    if (photo !== 'keep') {
      await dropPhoto(tx, coupleId, before);
      if (ready) await putPhoto(tx, coupleId, ready, album && !borrowed ? { source: album, date, sourceId: ref.id, by: uid } : null);
    } else if (row?.exists() && row.data()?.date !== date) {
      await tx.update(row.ref, { date });
    }
    const next = photo === 'keep' ? values : { ...values, photoUrl: ready?.url ?? null, thumb: ready?.thumb ?? null };
    if (!old) await tx.set(ref, { coupleId, addedBy: uid, photoUrl: null, thumb: null, ...first, ...next });
    else if (Object.keys(next).length > 0) await tx.update(ref, next);
    return photo === 'keep' ? null : before;
  });
  forgetPhoto(replaced ?? undefined);
}

/** 기록을 붙은 사진과 함께 지운다. 이미 없으면 그대로 끝난다. */
export async function deleteRecord(ref: DocumentReference): Promise<void> {
  const gone = await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return null;
    const { coupleId, photoUrl } = snap.data() as { coupleId: string; photoUrl?: string | null };
    await dropPhoto(tx, coupleId, photoUrl);
    await tx.delete(ref);
    return photoUrl ?? null;
  });
  forgetPhoto(gone ?? undefined);
}

/** 기록은 두고 붙은 사진 url 만 뺀다. 그 사이 다른 사진으로 바뀌었으면 url 은 이미 지워졌으므로 그대로 둔다. */
export async function deleteRecordPhoto(ref: DocumentReference, url: string): Promise<void> {
  await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    const { coupleId, photoUrl } = (snap.data() ?? {}) as { coupleId?: string; photoUrl?: string | null };
    if (!coupleId || photoUrl !== url) return;
    await dropPhoto(tx, coupleId, url);
    await tx.update(ref, { photoUrl: null, thumb: null });
  });
  forgetPhoto(url);
}
