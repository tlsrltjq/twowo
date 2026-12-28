import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, doc, getDoc, getDocsFromServer, query, where, writeBatch } from 'firebase/firestore';

import { db } from '../config/firebase';
import { toKSTYMD } from '../utils/date';
import { tsToDate } from '../utils/firestore';
import { AlbumInput, albumRef } from './index';

const CHUNK = 20;

/**
 * 목록 문서가 생기기 전에 올린 일정·밥 사진을 목록에 채운다. 기기마다 한 번만 돈다.
 * 이미 있는 것은 건드리지 않으므로 두 기기가 함께 돌아도 결과가 같다. 채운 장수를 돌려준다.
 */
export async function backfillAlbum(coupleId: string): Promise<number> {
  const key = `album-backfill:${coupleId}`;
  if (await AsyncStorage.getItem(key)) return 0;
  const ofCouple = (name: string) => getDocsFromServer(query(collection(db, name), where('coupleId', '==', coupleId)));
  const [have, photos, foods] = await Promise.all([
    getDocsFromServer(collection(db, `couples/${coupleId}/album`)), ofCouple('photos'), ofCouple('foodLogs'),
  ]);
  const known = new Set(have.docs.map(d => d.id));
  const missing: { id: string; createdAt: unknown; entry: AlbumInput }[] = [];

  const eventPhotos = photos.docs.filter(d => !known.has(d.id));
  const eventIds = [...new Set(eventPhotos.map(d => d.data().eventId as string))];
  const events = new Map(await Promise.all(eventIds.map(async id => [id, await getDoc(doc(db, 'calendarEvents', id))] as const)));
  for (const photo of eventPhotos) {
    const data = photo.data();
    const event = events.get(data.eventId);
    if (!event?.exists()) continue;
    missing.push({ id: photo.id, createdAt: data.createdAt, entry: {
      date: toKSTYMD(tsToDate(event.data()!.date)), source: 'event', sourceId: data.eventId,
      ref: data.originalUrl, thumb: data.thumbUrl ?? null, by: data.uploadedBy ?? null,
    } });
  }
  for (const food of foods.docs) {
    const data = food.data();
    const id = typeof data.photoUrl === 'string' ? data.photoUrl.split('/').at(-1)! : '';
    if (!data.photoUrl?.startsWith('fsphoto:') || known.has(id)) continue;
    missing.push({ id, createdAt: data.loggedAt, entry: {
      date: data.date, source: 'food', sourceId: food.id, ref: data.photoUrl, thumb: data.thumb ?? null, by: data.userId,
    } });
  }

  for (let i = 0; i < missing.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const { id, createdAt, entry } of missing.slice(i, i + CHUNK)) batch.set(albumRef(coupleId, id), { ...entry, createdAt: createdAt ?? new Date() });
    await batch.commit();
  }
  await AsyncStorage.setItem(key, '1');
  return missing.length;
}
