// 우리 탭의 사진 묶음과 "작년 오늘"이 쓰는 목록(ADR-036). 사진이 어디에 붙어 있든 날짜로 한 번에 찾는다.
// 사진을 올리는 쪽이 원본과 같은 트랜잭션에서 한 줄을 쓰고, 지울 때 함께 지운다.
import {
  collection, doc, DocumentData, getCountFromServer, getDocsFromServer, limit, orderBy, query, QueryConstraint, QueryDocumentSnapshot,
  serverTimestamp, startAfter, where,
} from 'firebase/firestore';

import { db } from '../config/firebase';
import { listenQuery } from '../firestore-hooks/listen';
import { tsToDate } from '../utils/firestore';

export type AlbumSource = 'event' | 'food' | 'first' | 'bingo';

export interface AlbumEntry {
  id: string;
  /** 사진이 속한 날(KST) */
  date: string;
  source: AlbumSource;
  sourceId: string;
  /** 큰 사진의 참조. 옛 사진은 http 주소일 수 있다. */
  ref: string;
  thumb: string | null;
  /** 올린 사람. 옛 일정 사진은 모를 수 있다. */
  by: string | null;
  createdAt: Date;
}

export type AlbumInput = Omit<AlbumEntry, 'id' | 'createdAt'>;

const albumCollection = (coupleId: string) => collection(db, `couples/${coupleId}/album`);
export const albumRef = (coupleId: string, photoId: string) => doc(db, `couples/${coupleId}/album`, photoId);

/** 사진 원본과 같은 트랜잭션에 넣을 값 */
export function albumData(input: AlbumInput) {
  return { ...input, createdAt: serverTimestamp() };
}

function read(snap: QueryDocumentSnapshot<DocumentData>): AlbumEntry {
  const d = snap.data();
  return {
    id: snap.id, date: d.date, source: d.source, sourceId: d.sourceId, ref: d.ref,
    thumb: d.thumb ?? null, by: d.by ?? null, createdAt: tsToDate(d.createdAt),
  };
}

const within = (from: string, to: string) => [where('date', '>=', from), where('date', '<=', to)];
/** 새 날부터, 같은 날은 나중에 올린 것부터 */
const newest = [orderBy('date', 'desc'), orderBy('createdAt', 'desc')];

export function subscribeAlbum(
  coupleId: string, range: { from: string; to: string }, max: number, next: (entries: AlbumEntry[]) => void, fail?: (error: Error) => void,
): () => void {
  return listenQuery(query(albumCollection(coupleId), ...within(range.from, range.to), ...newest, limit(max)), read, next, fail);
}

/** 기록 하나(빙고판)에 붙은 사진들 */
export function subscribeAlbumOf(coupleId: string, sourceId: string, next: (entries: AlbumEntry[]) => void, fail?: (error: Error) => void): () => void {
  return listenQuery(query(albumCollection(coupleId), where('sourceId', '==', sourceId)), read, next, fail);
}

export async function countAlbum(coupleId: string, range: { from: string; to: string }): Promise<number> {
  return (await getCountFromServer(query(albumCollection(coupleId), ...within(range.from, range.to)))).data().count;
}

export type AlbumCursor = QueryDocumentSnapshot<DocumentData>;

/** 기간의 사진을 새것부터 size 장씩. 끝이면 cursor 가 null. */
export async function getAlbumPage(
  coupleId: string, range: { from: string; to: string }, size: number, after?: AlbumCursor | null,
): Promise<{ entries: AlbumEntry[]; cursor: AlbumCursor | null }> {
  const filters: QueryConstraint[] = [...within(range.from, range.to), ...newest, limit(size), ...(after ? [startAfter(after)] : [])];
  const snap = await getDocsFromServer(query(albumCollection(coupleId), ...filters));
  return { entries: snap.docs.map(read), cursor: snap.docs.length < size ? null : snap.docs[snap.docs.length - 1]! };
}

async function getLatest(coupleId: string, ...filters: QueryConstraint[]): Promise<AlbumEntry | null> {
  const snap = await getDocsFromServer(query(albumCollection(coupleId), ...filters, orderBy('date', 'desc'), limit(1)));
  return snap.docs[0] ? read(snap.docs[0]) : null;
}
/** 그날보다 앞선 사진 가운데 가장 새것 */
export const getLatestBefore = (coupleId: string, date: string) => getLatest(coupleId, where('date', '<', date));
/** 그 기간의 사진 가운데 가장 새것 */
export const getLatestIn = (coupleId: string, range: { from: string; to: string }) => getLatest(coupleId, ...within(range.from, range.to));
