// BR-A2: 계정을 지우는 사람이 적거나 올린 것을 찾아 지운다. 상대가 적고 올린 것과 둘이 함께 만든 것(투표 결과, 함께 하는 빙고판)은 남는다.
// 탈퇴 표식이 찍힌 뒤에만 서버가 허락한다(firestore.rules 의 isLeaving). 중간에 끊겨도 다시 부르면 남은 것부터 지운다.
import {
  collection, deleteDoc, doc, DocumentData, getDocsFromServer, limit, Query, query, QueryDocumentSnapshot, updateDoc, where, WriteBatch, writeBatch,
} from 'firebase/firestore';

import { db } from '../config/firebase';
import { PHOTO_REF_PREFIX } from '../photos/ref';

type Row = QueryDocumentSnapshot<DocumentData>;

/** 한 번에 읽고 지우는 수. 썸네일이 든 문서는 적게, 큰 사진은 아주 적게 읽는다. */
const LIGHT = 200;
const HEAVY = 40;
const WHOLE_PHOTOS = 3;

/** 기록마다 적은 사람이 있는 칸 */
const RECORDS: [name: string, author: string, size: number][] = [
  ['calendarEvents', 'createdBy', LIGHT], ['dateCandidates', 'createdBy', LIGHT],
  ['moodChecks', 'userId', LIGHT], ['nightMessages', 'userId', LIGHT], ['gratitudeEntries', 'userId', LIGHT],
  ['compliments', 'fromUid', LIGHT], ['playlistSongs', 'addedBy', LIGHT], ['bingoBoards', 'ownerUid', LIGHT],
  ['photos', 'uploadedBy', HEAVY], ['foodLogs', 'userId', HEAVY], ['firstMoments', 'addedBy', HEAVY], ['wishlistItems', 'addedBy', HEAVY],
];

/** 걸리는 문서가 없어질 때까지 한 묶음씩 지운다. more 로 함께 지울 것을 더한다. */
async function eraseAll(found: Query, size: number, more?: (batch: WriteBatch, row: Row) => void | Promise<void>): Promise<void> {
  for (;;) {
    const page = await getDocsFromServer(query(found, limit(size)));
    if (page.empty) return;
    const batch = writeBatch(db);
    for (const row of page.docs) { batch.delete(row.ref); await more?.(batch, row); }
    await batch.commit();
    if (page.size < size) return;
  }
}

/** 참조가 가리키는 원본. 옛 저장소의 주소나 다른 커플의 것이면 null */
function originalOf(coupleId: string, url: unknown) {
  const [of, id, ...rest] = typeof url === 'string' && url.startsWith(PHOTO_REF_PREFIX) ? url.slice(PHOTO_REF_PREFIX.length).split('/') : [];
  return of === coupleId && id && rest.length === 0 ? doc(db, `couples/${coupleId}/photoData`, id) : null;
}

/** 상대가 적은 "처음 한 것들"에 내가 붙인 사진. 글은 두고 사진 자리만 비운다. */
async function clearSharedMoment(momentId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'firstMoments', momentId), { photoUrl: null, thumb: null });
  } catch (error) {
    // 내 기록이라 이미 지웠거나, 상대가 사진을 바꿔 내 것이 아니게 됐다.
    if (!['permission-denied', 'not-found'].includes((error as { code?: string }).code ?? '')) throw error;
  }
}

async function eraseInCouple(uid: string, couple: Row): Promise<void> {
  const [coupleId, at] = [couple.id, `couples/${couple.id}`];
  const mine = (name: string, author: string) => query(collection(db, `${at}/${name}`), where(author, '==', uid));

  if (couple.data().coverPhoto?.by === uid) await updateDoc(couple.ref, { coverPhoto: null });
  await eraseAll(mine('album', 'by'), HEAVY, async (batch, row) => {
    const { ref, source, sourceId } = row.data();
    if (source === 'first') await clearSharedMoment(sourceId);
    const original = originalOf(coupleId, ref);
    if (original) batch.delete(original);
  });
  await eraseAll(mine('messages', 'senderId'), LIGHT, (batch, row) => {
    const original = originalOf(coupleId, row.data().imageUrl);
    if (original) batch.delete(original);
  });
  await deleteDoc(doc(db, `${at}/readStates`, uid));
  await deleteDoc(doc(db, `${at}/wishHolds`, uid));
  // 목록에 없는 원본: 커버, 위시에 붙인 사진, 베껴 온 사진, 올린 사람이 적히지 않은 옛 일정 사진
  await eraseAll(mine('photoData', 'createdBy'), WHOLE_PHOTOS, async (batch, row) => {
    const old = await getDocsFromServer(query(collection(db, 'photos'), where('originalUrl', '==', `${PHOTO_REF_PREFIX}${coupleId}/${row.id}`)));
    for (const photo of old.docs) { batch.delete(photo.ref); batch.delete(doc(db, `${at}/album`, photo.id)); }
  });
}

export async function eraseMine(uid: string): Promise<void> {
  await Promise.all(RECORDS.map(([name, author, size]) => eraseAll(query(collection(db, name), where(author, '==', uid)), size)));
  const couples = await getDocsFromServer(query(collection(db, 'couples'), where('memberIds', 'array-contains', uid)));
  for (const couple of couples.docs) await eraseInCouple(uid, couple);
}
