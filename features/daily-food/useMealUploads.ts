import { useCallback, useRef, useState } from 'react';

import { useAuthStore } from '../../core/stores/auth.store';
import { haptic } from '../../design-system/haptics';
import { addExtraPhoto, MealType, setMealPhoto } from './index';

export interface MealUpload { key: string; meal: MealType; uri: string; failed: boolean }

/**
 * 밥 사진 올리기. 올리는 동안과 실패한 뒤에도 고른 사진을 들고 있어, 다시 찍지 않고 다시 올릴 수 있다.
 * 오늘 탭과 오늘의 밥이 함께 쓴다.
 */
export function useMealUploads() {
  const uid = useAuthStore(s => s.user?.uid);
  const coupleId = useAuthStore(s => s.coupleId);
  const [uploads, setUploads] = useState<MealUpload[]>([]);
  const count = useRef(0);
  const drop = useCallback((key: string) => setUploads(list => list.filter(u => u.key !== key)), []);

  const start = useCallback(async (meal: MealType, uri: string, key: string) => {
    if (!uid || !coupleId) return;
    const mine: MealUpload = { key, meal, uri, failed: false };
    // 끼니마다 한 장이라 같은 끼니를 다시 올리면 앞의 것을 대신한다. 더 찍은 사진은 여러 장이다.
    setUploads(list => [...list.filter(u => u.key !== key && (meal === 'extra' || u.meal !== meal)), mine]);
    try {
      if (meal === 'extra') await addExtraPhoto(coupleId, uid, uri);
      else await setMealPhoto(coupleId, uid, meal, uri);
      haptic.success();
      drop(key);
    } catch (error) {
      console.error('[daily-food] 올리지 못했어요', error);
      haptic.warning();
      setUploads(list => list.map(u => (u.key === key ? { ...u, failed: true } : u)));
    }
  }, [uid, coupleId, drop]);

  return {
    uploads,
    upload: useCallback((meal: MealType, uri: string) => start(meal, uri, `${meal}-${count.current++}`), [start]),
    retry: useCallback((u: MealUpload) => start(u.meal, u.uri, u.key), [start]),
    /** 실패한 사진을 치운다 */
    discard: drop,
  };
}
