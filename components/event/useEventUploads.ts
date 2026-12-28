import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { CalendarEvent } from '../../core/calendar';
import { PickedPhoto } from '../../core/photos/pick';
import { newPhotoId, uploadPhoto } from '../../core/storage';
import { haptic } from '../../design-system/haptics';

export interface PendingPhoto extends PickedPhoto {
  /** 올라간 뒤의 사진 ID 이기도 하다. 다시 올려도 같은 ID 라 두 장이 되지 않는다(BR-7). */
  id: string;
  failed: boolean;
}

/** 다른 화면에서 고른 사진을 일정 상세로 넘긴다. 상세가 열리면서 올리기 시작한다. */
let handed: { eventId: string; photos: PickedPhoto[] } | null = null;
export const handPhotos = (eventId: string, photos: PickedPhoto[]): void => { handed = { eventId, photos }; };
const takeHanded = (eventId: string): PickedPhoto[] => {
  if (handed?.eventId !== eventId) return [];
  const { photos } = handed;
  handed = null;
  return photos;
};

type Target = Pick<CalendarEvent, 'id' | 'coupleId' | 'title'>;

/** 일정에 올리는 중이거나 올리지 못한 사진. 한 장씩 차례로 올린다. */
export function useEventUploads(event: Target | null, uploaded: ReadonlySet<string>) {
  const [pending, setPending] = useState<PendingPhoto[]>([]);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const waiting = useRef(0);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const send = useCallback((photo: PendingPhoto, to: Target) => {
    waiting.current++;
    queue.current = queue.current.then(async () => {
      try {
        await uploadPhoto(photo.uri, { coupleId: to.coupleId, eventId: to.id, currentPhotoCount: 0, width: photo.width, height: photo.height, operationId: photo.id });
        waiting.current--;
        if (waiting.current === 0) haptic.success(); // 여러 장이면 마지막에 한 번만
        setPending(all => all.filter(p => p.id !== photo.id));
      } catch (error) {
        waiting.current--;
        console.error('[event] 사진을 올리지 못했어요', error);
        haptic.warning();
        if (alive.current) { setPending(all => all.map(p => (p.id === photo.id ? { ...p, failed: true } : p))); return; }
        // 상세를 떠난 뒤의 실패는 그 자리에 표시할 수 없어 창으로 알린다.
        Alert.alert('사진을 올리지 못했어요', to.title, [{ text: '닫기', style: 'cancel' }, { text: '일정 열기', onPress: () => router.push(`/event/${to.id}`) }]);
      }
    });
  }, []);

  const add = useCallback((photos: PickedPhoto[]) => {
    if (!event || photos.length === 0) return;
    const added = photos.map(photo => ({ ...photo, id: newPhotoId(), failed: false }));
    setPending(all => [...all, ...added]);
    added.forEach(photo => send(photo, event));
  }, [event, send]);

  const retry = useCallback((id: string) => {
    const photo = pending.find(p => p.id === id && p.failed);
    if (!event || !photo) return;
    setPending(all => all.map(p => (p.id === id ? { ...p, failed: false } : p)));
    send(photo, event);
  }, [event, pending, send]);

  const drop = useCallback((id: string) => setPending(all => all.filter(p => p.id !== id)), []);

  const ready = event !== null;
  useEffect(() => { if (ready) add(takeHanded(event.id)); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // 목록에 이미 나온 사진은 올리는 중 칸에서 뺀다. 둘이 한순간 함께 보이지 않게 한다.
  return { pending: pending.filter(p => !uploaded.has(p.id)), add, retry, drop };
}
