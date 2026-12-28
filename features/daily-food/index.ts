import { collection, doc, DocumentData, orderBy, query, QueryDocumentSnapshot, serverTimestamp, updateDoc, where } from 'firebase/firestore';

import { db } from '../../core/config/firebase';
import { listenQuery } from '../../core/firestore-hooks/listen';
import { forgetPhoto } from '../../core/photos';
import { deleteRecord, dropPhoto, putPhoto, readyPhoto } from '../../core/photos/attached';
import { getTodayKST } from '../../core/utils/date';
import { tsToDate } from '../../core/utils/firestore';
import { transact } from '../../core/utils/transact';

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

/** 기록의 문서 ID. 끼니는 하루에 한 자리씩 정해져 있고, 더 찍은 것은 부를 때마다 새로 정한다. */
export const foodId = (coupleId: string, userId: string, date: string, mealType: MealType): string =>
  (mealType === 'extra' ? doc(collection(db, 'foodLogs')).id : `${coupleId}_${userId}_${date}_${mealType}`);

// 사진과 식사 기록의 생성·교체를 같은 트랜잭션으로 처리한다.
async function writeMealPhoto(id: string, coupleId: string, userId: string, date: string, mealType: MealType, localUri: string): Promise<void> {
  const foodRef = doc(db, 'foodLogs', id);
  const photo = await readyPhoto(coupleId, userId, { uri: localUri });
  const previous = await transact(async tx => {
    const current = await tx.get(foodRef);
    const old = current.exists() ? current.data() : null;
    if (old && (old.coupleId !== coupleId || old.userId !== userId)) throw new Error('내 식사 기록만 변경할 수 있습니다');
    await dropPhoto(tx, coupleId, old?.photoUrl);
    await putPhoto(tx, coupleId, photo, { date, source: 'food', sourceId: foodRef.id, by: userId });
    await tx.set(foodRef, { coupleId, userId, date, mealType, name: MEAL_LABEL[mealType], photoUrl: photo.url, thumb: photo.thumb, loggedAt: serverTimestamp() });
    return old?.photoUrl as string | undefined;
  });
  forgetPhoto(previous);
}

export async function setMealPhoto(coupleId: string, userId: string, mealType: MealType, localUri: string, date = getTodayKST()): Promise<void> {
  if (!(MEAL_TYPES as MealType[]).includes(mealType)) throw new Error('유효하지 않은 식사 타입입니다');
  await writeMealPhoto(foodId(coupleId, userId, date, mealType), coupleId, userId, date, mealType, localUri);
}

/** 더 찍은 사진. 다시 올릴 때는 처음 정한 id 를 준다. */
export async function addExtraPhoto(coupleId: string, userId: string, localUri: string, { date = getTodayKST(), id = foodId(coupleId, userId, date, 'extra') } = {}): Promise<void> {
  await writeMealPhoto(id, coupleId, userId, date, 'extra', localUri);
}

/** BR-DF5: 내 기록만 지운다(보안 규칙). 사진도 함께 지워진다. */
export const deleteFood = (id: string) => deleteRecord(doc(db, 'foodLogs', id));

/** BR-DF7: 상대 사진에 하트를 남기거나 거둔다. 내 사진에는 남길 수 없다(보안 규칙). */
export async function setFoodHeart(id: string, on: boolean): Promise<void> {
  await updateDoc(doc(db, 'foodLogs', id), { heartAt: on ? serverTimestamp() : null });
}

// BR-DF3/4/6: 하루치를 실시간으로. 지난 날도 날짜로 바로 읽으므로 얼마나 쌓였든 빠지지 않는다.
export function subscribeFoodDay(coupleId: string, date: string, next: (logs: FoodLog[]) => void, fail?: (e: Error) => void): () => void {
  const q = query(collection(db, 'foodLogs'), where('coupleId', '==', coupleId), where('date', '==', date), orderBy('loggedAt', 'asc'));
  return listenQuery(q, read, next, fail);
}
