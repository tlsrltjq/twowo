import { collection, doc, DocumentData, orderBy, query, QueryDocumentSnapshot, runTransaction, serverTimestamp, updateDoc, where } from 'firebase/firestore';

import { albumData, albumRef } from '../../core/album';
import { db } from '../../core/config/firebase';
import { listenQuery } from '../../core/firestore-hooks/listen';
import { encodeJpeg, forgetPhoto, makePhotoWrite, photoDataRefForCouple, toDataUrl } from '../../core/photos';
import { getTodayKST } from '../../core/utils/date';
import { tsToDate } from '../../core/utils/firestore';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'extra';

// 4개 고정 슬롯 (순서: 아침·점심·간식·저녁)
export const MEAL_TYPES: Exclude<MealType, 'extra'>[] = ['breakfast', 'lunch', 'snack', 'dinner'];

export const MEAL_LABEL: Record<MealType, string> = {
  breakfast: '아침',
  lunch:     '점심',
  dinner:    '저녁',
  snack:     '간식',
  extra:     '더 찍은 것',
};

export interface FoodLog {
  id: string;
  userId: string;
  date: string;
  mealType: MealType;
  name: string;
  photoUrl: string | null;
  thumb: string | null;
  /** 상대가 남긴 하트 */
  hearted: boolean;
  loggedAt: Date;
}

function read(snap: QueryDocumentSnapshot<DocumentData>): FoodLog {
  // 방금 누른 하트가 서버 시각을 받기 전에도 바로 보이도록 어림한 시각을 쓴다.
  const d = snap.data({ serverTimestamps: 'estimate' });
  return {
    id: snap.id, userId: d.userId, date: d.date, mealType: d.mealType, name: d.name ?? '',
    photoUrl: d.photoUrl ?? null, thumb: d.thumb ?? null, hearted: d.heartAt != null, loggedAt: tsToDate(d.loggedAt),
  };
}

export type Meal = Exclude<MealType, 'extra'>;

/** 지금 시각의 끼니. 05~11시 아침, 11~14시 점심, 14~17시 간식, 17~24시 저녁. 자정부터 5시까지는 없다. */
export function mealAt(hour: number): Meal | null {
  if (hour < 5) return null;
  if (hour < 11) return 'breakfast';
  if (hour < 14) return 'lunch';
  return hour < 17 ? 'snack' : 'dinner';
}

// 사진과 식사 기록의 생성·교체를 같은 트랜잭션으로 처리한다.
async function writeMealPhoto(coupleId: string, userId: string, mealType: MealType, localUri: string, id?: string): Promise<void> {
  const date = getTodayKST();
  const foodRef = id ? doc(db, 'foodLogs', id) : doc(collection(db, 'foodLogs'));
  const [encoded, small] = await Promise.all([
    encodeJpeg(localUri, { maxSide: 800, quality: 0.75 }),
    encodeJpeg(localUri, { maxSide: 320, quality: 0.5, maxChars: 80_000 }),
  ]);
  const thumb = toDataUrl(small.base64);
  const photo = makePhotoWrite(coupleId, userId, encoded);
  const previous = await runTransaction(db, async tx => {
    const current = await tx.get(foodRef);
    const old = current.exists() ? current.data() : null;
    if (old && (old.coupleId !== coupleId || old.userId !== userId)) throw new Error('내 식사 기록만 변경할 수 있습니다');
    const oldRef = photoDataRefForCouple(old?.photoUrl, coupleId);
    await tx.set(photo.ref, photo.data);
    await tx.set(foodRef, { coupleId, userId, date, mealType, name: MEAL_LABEL[mealType], photoUrl: photo.url, thumb, loggedAt: serverTimestamp() });
    await tx.set(albumRef(coupleId, photo.ref.id), albumData({ date, source: 'food', sourceId: foodRef.id, ref: photo.url, thumb, by: userId }));
    if (oldRef) { await tx.delete(oldRef); await tx.delete(albumRef(coupleId, oldRef.id)); }
    return old?.photoUrl as string | undefined;
  });
  forgetPhoto(previous);
}

export async function setMealPhoto(coupleId: string, userId: string, mealType: MealType, localUri: string): Promise<void> {
  if (!(MEAL_TYPES as MealType[]).includes(mealType)) throw new Error('유효하지 않은 식사 타입입니다');
  await writeMealPhoto(coupleId, userId, mealType, localUri, `${coupleId}_${userId}_${getTodayKST()}_${mealType}`);
}

export async function addExtraPhoto(coupleId: string, userId: string, localUri: string): Promise<void> {
  await writeMealPhoto(coupleId, userId, 'extra', localUri);
}

// BR-DF5: 삭제 (내 기록만 — 보안 규칙에서 userId 검증)
export async function deleteFood(id: string): Promise<void> {
  const ref = doc(db, 'foodLogs', id);
  const previous = await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return undefined;
    const data = snap.data();
    const photo = photoDataRefForCouple(data.photoUrl, data.coupleId);
    if (photo) { await tx.delete(photo); await tx.delete(albumRef(data.coupleId, photo.id)); }
    await tx.delete(ref);
    return data.photoUrl as string | undefined;
  });
  forgetPhoto(previous);
}

/** BR-DF7: 상대 사진에 하트를 남기거나 거둔다. 내 사진에는 남길 수 없다(보안 규칙). */
export async function setFoodHeart(id: string, on: boolean): Promise<void> {
  await updateDoc(doc(db, 'foodLogs', id), { heartAt: on ? serverTimestamp() : null });
}

// BR-DF3/4/6: 하루치를 실시간으로. 지난 날도 날짜로 바로 읽으므로 얼마나 쌓였든 빠지지 않는다.
export function subscribeFoodDay(coupleId: string, date: string, next: (logs: FoodLog[]) => void, fail?: (e: Error) => void): () => void {
  const q = query(collection(db, 'foodLogs'), where('coupleId', '==', coupleId), where('date', '==', date), orderBy('loggedAt', 'asc'));
  return listenQuery(q, read, next, fail);
}
