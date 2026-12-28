import { collection, deleteDoc, doc, DocumentData, getCountFromServer, getDocsFromServer, limit, orderBy, query, QueryDocumentSnapshot, serverTimestamp, where } from 'firebase/firestore';
import { z } from 'zod';

import { db } from '../../core/config/firebase';
import { listenQuery } from '../../core/firestore-hooks/listen';
import { tsToDate } from '../../core/utils/firestore';
import { linkText, tidyLink } from '../../core/utils/link';
import { onlyChanged, putDoc } from '../../core/utils/putDoc';

export interface Song {
  id: string;
  addedBy: string;
  title: string;
  artist: string;
  /** "연애 초반"처럼 듣던 때 */
  period: string | null;
  memo: string | null;
  link: string | null;
  createdAt: Date;
}

export const songSchema = z.object({
  title:  z.string().trim().min(1).max(80),  // BR-1
  artist: z.string().trim().min(1).max(60),  // BR-2
  period: z.string().trim().max(30),         // BR-3
  memo:   z.string().trim().max(100),        // BR-4
  link:   linkText,                          // BR-7
});
export type SongInput = z.infer<typeof songSchema>;

const all = (coupleId: string) => query(collection(db, 'playlistSongs'), where('coupleId', '==', coupleId));

function read(snap: QueryDocumentSnapshot<DocumentData>): Song {
  const d = snap.data();
  return {
    id: snap.id, addedBy: d.addedBy, title: d.title, artist: d.artist,
    period: d.period ?? null, memo: d.memo ?? null, link: d.link ?? null, createdAt: tsToDate(d.createdAt),
  };
}

export const newSongId = () => doc(collection(db, 'playlistSongs')).id;

/** 만들거나 고친다. 누가 넣은 곡이든 둘 다 고칠 수 있다(BR-6). 고칠 때는 바뀐 칸의 이름을 함께 준다. */
export async function saveSong(coupleId: string, uid: string, id: string, input: SongInput, changed: readonly string[] | null = null): Promise<void> {
  const { title, artist, period, memo, link } = songSchema.parse(input);
  await putDoc(
    doc(db, 'playlistSongs', id),
    onlyChanged({ title, artist, period: period || null, memo: memo || null, link: tidyLink(link) ?? null }, changed),
    changed ? null : { coupleId, addedBy: uid, createdAt: serverTimestamp() },
  );
}

/** BR-6: 둘 다 지울 수 있다. */
export const deleteSong = (id: string) => deleteDoc(doc(db, 'playlistSongs', id));

/** BR-5: 나중에 넣은 곡부터 count 개를 실시간으로 */
export function subscribeSongs(coupleId: string, count: number, next: (songs: Song[]) => void, fail?: (e: Error) => void): () => void {
  return listenQuery(query(all(coupleId), orderBy('createdAt', 'desc'), limit(count)), read, next, fail);
}

export const countSongs = async (coupleId: string) => (await getCountFromServer(all(coupleId))).data().count;

/** BR-8: 링크가 있으면 그 링크, 없으면 유튜브에서 제목과 아티스트로 찾는 주소 */
export const listenAt = ({ link, title, artist }: Song): string =>
  link ?? `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} ${artist}`)}`;

/** 우리 탭의 한 줄: 곡 수와 가장 최근에 넣은 곡 */
export async function getPlaylistSummary(coupleId: string): Promise<{ count: number; latest: string | null }> {
  const [count, last] = await Promise.all([countSongs(coupleId), getDocsFromServer(query(all(coupleId), orderBy('createdAt', 'desc'), limit(1)))]);
  const song = last.docs[0]?.data();
  return { count, latest: song ? `${song.title} · ${song.artist}` : null };
}
