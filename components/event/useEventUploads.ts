import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { CalendarEvent } from '../../core/calendar';
import { PickedPhoto } from '../../core/photos/pick';
import { newPhotoId, uploadPhoto } from '../../core/storage';
import { showAlert } from '../../core/utils/alert';
import { RecordError } from '../../core/utils/putDoc';
import { haptic } from '../../design-system/haptics';

export interface PendingPhoto extends PickedPhoto {
  /** 올라간 뒤의 사진 ID 이기도 하다. 다시 올려도 같은 ID 라 두 장이 되지 않는다(BR-7). */
  id: string;
  failed: boolean;
}

/** 올리던 것을 다시 넘길 때는 ID 도 함께 준다. 답만 끊기고 올라간 사진이 두 장이 되지 않는다. */
type HandedPhoto = PickedPhoto & { id?: string };

/** 다른 화면에서 고른 사진을 일정 상세로 넘긴다. 상세가 열리면서 올리기 시작한다. */
let handed: { eventId: string; photos: HandedPhoto[] } | null = null;
export const handPhotos = (eventId: string, photos: HandedPhoto[]): void => { handed = { eventId, photos }; };
const takeHanded = (eventId: string): HandedPhoto[] => {
  if (handed?.eventId !== eventId) return [];
  const { photos } = handed;
  handed = null;
  return photos;
};

type Target = Pick<CalendarEvent, 'id' | 'coupleId' | 'title'>;

/** 상세를 떠난 뒤의 실패는 그 자리에 표시할 수 없어 창으로 알린다. 다시 올리기는 일정을 열어 그 사진들을 넘긴다. */
const askToRetry = (to: Target, lost: PendingPhoto[]) => showAlert(lost.length > 1 ? `사진 ${lost.length}장을 올리지 못했어요` : '사진을 올리지 못했어요', to.title, [
  { text: '닫기', style: 'cancel' },
  { text: '다시 올리기', onPress: () => { handPhotos(to.id, lost); router.push(`/event/${to.id}`); } },
]);

/** 일정에 올리는 중이거나 올리지 못한 사진. 한 장씩 차례로 올린다. */
export function useEventUploads(event: Target | null, uploaded: ReadonlySet<string>) {
  const [pending, setPending] = useState<PendingPhoto[]>([]);
  const queue = useRef<Promise<void>>(Promise.resolve());
  /** 이번에 이어 올리는 묶음: 남은 수, 올리지 못한 것이 있는지, 상세를 떠난 뒤에 올리지 못한 사진 */
  const batch = useRef({ waiting: 0, failed: false, lost: [] as PendingPhoto[] });
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const send = useCallback((photo: PendingPhoto, to: Target) => {
    batch.current.waiting++;
    queue.current = queue.current.then(async () => {
      try {
        await uploadPhoto(photo.uri, { coupleId: to.coupleId, eventId: to.id, currentPhotoCount: 0, width: photo.width, height: photo.height, operationId: photo.id });
        setPending(all => all.filter(p => p.id !== photo.id));
      } catch (error) {
        console.error('[event] 사진을 올리지 못했어요', error);
        // 그 사이 지워진 일정이면 올릴 곳이 없다. 화면도 지워졌다고 알리므로 여기서는 아무 말도 하지 않는다.
        if (error instanceof RecordError) setPending(all => all.filter(p => p.id !== photo.id));
        else {
          batch.current.failed = true;
          if (alive.current) setPending(all => all.map(p => (p.id === photo.id ? { ...p, failed: true } : p)));
          else batch.current.lost.push(photo);
        }
      }
      if (--batch.current.waiting > 0) return;
      // 진동과 알림은 여러 장이어도 마지막에 한 번만.
      const { failed, lost } = batch.current;
      batch.current = { waiting: 0, failed: false, lost: [] };
      if (failed) haptic.warning(); else haptic.success();
      if (lost.length > 0) askToRetry(to, lost);
    });
  }, []);

  const add = useCallback((photos: HandedPhoto[]) => {
    if (!event || photos.length === 0) return;
    const added = photos.map(photo => ({ ...photo, id: photo.id ?? newPhotoId(), failed: false }));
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
