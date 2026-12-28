import { createContext, ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react';

import { useAuthStore } from '../../core/stores/auth.store';
import { haptic } from '../../design-system/haptics';
import { addExtraPhoto, foodId, MealType, setMealPhoto } from './index';

export interface MealUpload {
  /** 저장될 기록의 문서 ID. 다시 올려도 같은 기록이라 둘이 되지 않는다. */
  id: string;
  coupleId: string;
  uid: string;
  /** 찍은 날(KST). 자정이 지난 뒤에 다시 올려도 이 날의 기록이 된다. */
  date: string;
  meal: MealType;
  uri: string;
  failed: boolean;
}

interface Uploads { all: MealUpload[]; start: (upload: MealUpload) => Promise<void>; drop: (id: string) => void }
const Context = createContext<Uploads | null>(null);

/** 올리는 중이거나 올리지 못한 밥 사진. 화면을 나가도 이어지도록 앱의 맨 위에 둔다. 앱을 끄면 사라진다. */
export function MealUploadsProvider({ children }: { children: ReactNode }) {
  const [all, setAll] = useState<MealUpload[]>([]);
  const running = useRef(new Set<string>());
  const drop = useCallback((id: string) => setAll(list => list.filter(u => u.id !== id)), []);

  const start = useCallback(async (upload: MealUpload) => {
    const { id, coupleId, uid, date, meal, uri } = upload;
    if (running.current.has(id)) return;
    running.current.add(id);
    const mine = { ...upload, failed: false };
    setAll(list => (list.some(u => u.id === id) ? list.map(u => (u.id === id ? mine : u)) : [...list, mine]));
    try {
      if (meal === 'extra') await addExtraPhoto(coupleId, uid, uri, { id, date });
      else await setMealPhoto(coupleId, uid, meal, uri, date);
      haptic.success();
      drop(id);
    } catch (error) {
      console.error('[daily-food] 올리지 못했어요', error);
      haptic.warning();
      setAll(list => list.map(u => (u.id === id ? { ...u, failed: true } : u)));
    } finally {
      running.current.delete(id);
    }
  }, [drop]);

  return <Context.Provider value={useMemo(() => ({ all, start, drop }), [all, start, drop])}>{children}</Context.Provider>;
}

/**
 * 그날의 밥 사진 올리기. 올리는 동안과 실패한 뒤에도 고른 사진을 들고 있어, 다시 찍지 않고 다시 올릴 수 있다.
 * 오늘 탭과 오늘의 밥이 함께 쓴다.
 */
export function useMealUploads(date: string) {
  const context = useContext(Context);
  if (!context) throw new Error('MealUploadsProvider 안에서만 쓸 수 있습니다');
  const { all, start, drop } = context;
  const uid = useAuthStore(s => s.user?.uid);
  const coupleId = useAuthStore(s => s.coupleId);
  return {
    uploads: useMemo(() => all.filter(u => u.uid === uid && u.coupleId === coupleId && u.date === date), [all, uid, coupleId, date]),
    /** 끼니마다 한 장이라 같은 끼니를 다시 올리면 앞의 것을 대신한다. 더 찍은 사진은 여러 장이다. */
    upload: useCallback((meal: MealType, uri: string) => {
      if (uid && coupleId) void start({ id: foodId(coupleId, uid, date, meal), coupleId, uid, date, meal, uri, failed: false });
    }, [uid, coupleId, date, start]),
    retry: useCallback((upload: MealUpload) => { void start(upload); }, [start]),
    /** 실패한 사진을 치운다 */
    discard: drop,
  };
}
