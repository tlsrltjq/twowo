import {
  collection, doc, documentId, getDocFromServer, getDocsFromServer, limit, orderBy,
  query, QueryConstraint, QueryDocumentSnapshot, startAfter, where,
} from 'firebase/firestore';

import { db } from '../config/firebase';
import { steadily } from '../utils/firestore';
import { ExportError } from './error';

const COLLECTIONS = [
  'calendarEvents', 'photos', 'featureSettings', 'dateCandidates', 'moodChecks', 'bingoBoards',
  'voteSessions', 'wishlistItems', 'firstMoments', 'foodLogs', 'compliments', 'nightMessages',
  'gratitudeEntries', 'playlistSongs',
] as const;

const MAX_CHARS = 8_000_000;
const MAX_RECORDS = 1000;
const PAGE_SIZE = 200;
/** 한꺼번에 읽는 사진 수. 한 장씩 차례로 읽으면 사진이 많을수록 오래 기다린다. */
const PHOTOS_AT_ONCE = 20;

export interface CoupleExport {
  format: 'twowo-couple-export';
  version: 1;
  exportedAt: string;
  coupleId: string;
  couple: Record<string, unknown>;
  records: Record<string, Record<string, unknown>[]>;
  photoData: Record<string, Record<string, unknown>>;
  missingPhotos: string[];
  externalPhotos: string[];
}

const one = (path: string, id: string) => steadily(() => getDocFromServer(doc(db, path, id)));

/** 서버에서 읽은 현재 공유 기록의 휴대용 사본. 계정·토큰·초대는 포함하지 않는다. */
export async function buildCoupleExport(coupleId: string, uid: string): Promise<CoupleExport> {
  async function checkMembership() {
    const user = await one('users', uid);
    const pair = await one('couples', coupleId);
    if (user.data()?.coupleId !== coupleId || pair.data()?.status !== 'active' || !pair.data()?.memberIds?.includes(uid)) {
      throw new ExportError('지금 연결된 두 사람의 기록만 내보낼 수 있어요');
    }
    return pair.data()!;
  }
  const pair = await checkMembership();
  const result: CoupleExport = {
    format: 'twowo-couple-export', version: 1, exportedAt: new Date().toISOString(), coupleId,
    couple: { memberIds: pair.memberIds, createdAt: pair.createdAt ?? null, anniversaryDate: pair.anniversaryDate ?? null, coverPhoto: pair.coverPhoto ?? null },
    records: {}, photoData: {}, missingPhotos: [], externalPhotos: [],
  };
  let chars = 0;
  const photoRefs = new Set<string>();
  const external = new Set<string>();
  function accountFor(data: unknown) {
    chars += JSON.stringify(data).length;
    if (chars > MAX_CHARS) throw new ExportError('기록 용량이 커서 파일 하나에 담지 못해요');
  }
  if (typeof pair.coverPhoto?.ref === 'string') photoRefs.add(pair.coverPhoto.ref);
  async function readAll(name: string) {
    const path = name === 'messages' ? `couples/${coupleId}/messages` : name;
    const rows: Record<string, unknown>[] = [];
    let cursor: QueryDocumentSnapshot | undefined;
    for (;;) {
      const filters: QueryConstraint[] = name === 'messages' ? [] : [where('coupleId', '==', coupleId)];
      filters.push(orderBy(documentId()), limit(PAGE_SIZE));
      if (cursor) filters.push(startAfter(cursor));
      const page = await steadily(() => getDocsFromServer(query(collection(db, path), ...filters)));
      for (const snapshot of page.docs) {
        if (rows.length >= MAX_RECORDS) throw new ExportError('기록이 많아 한 번에 내보내지 못해요');
        const data = { ...snapshot.data(), id: snapshot.id };
        accountFor(data);
        rows.push(data);
        const { originalUrl, imageUrl, photoUrl, photos } = snapshot.data();
        // photos 는 빙고판의 칸별 사진이다.
        for (const value of [originalUrl, imageUrl, photoUrl, ...Object.values((photos ?? {}) as Record<string, { ref?: unknown }>).map(p => p.ref)]) {
          if (typeof value !== 'string') continue;
          if (value.startsWith('fsphoto:')) photoRefs.add(value);
          else if (/^https?:\/\//.test(value)) external.add(value);
        }
      }
      if (page.size < PAGE_SIZE) break;
      cursor = page.docs[page.docs.length - 1];
    }
    return rows;
  }
  const names = [...COLLECTIONS, 'messages'];
  const read = await Promise.all(names.map(readAll));
  names.forEach((name, i) => { result.records[name] = read[i]!; });

  const readPhoto = async (reference: string) => {
    const [owner, id, ...rest] = reference.slice('fsphoto:'.length).split('/');
    if (owner !== coupleId || !id || rest.length > 0) return null;
    return (await one(`couples/${coupleId}/photoData`, id)).data();
  };
  const references = [...photoRefs];
  for (let i = 0; i < references.length; i += PHOTOS_AT_ONCE) {
    const some = references.slice(i, i + PHOTOS_AT_ONCE);
    const photos = await Promise.all(some.map(readPhoto));
    some.forEach((reference, k) => {
      const photo = photos[k];
      if (typeof photo?.data !== 'string') { result.missingPhotos.push(reference); return; }
      accountFor(photo);
      result.photoData[reference] = photo;
    });
  }
  result.externalPhotos = [...external];
  if (JSON.stringify(result).length > MAX_CHARS) throw new ExportError('기록 용량이 커서 파일 하나에 담지 못해요');
  await checkMembership(); // 내보내는 중 해제/탈퇴된 연결의 파일 생성을 중단한다.
  return result;
}
