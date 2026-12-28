import { useEffect } from 'react';

import { syncReminders } from '../../core/notifications';
import { planTodoReminders, TODO_PREFIX } from '../../core/notifications/todos';
import { useDeviceStore } from '../../core/stores/device.store';
import { useTodayKST } from '../../core/utils/useToday';
import { useWoke } from '../../core/utils/useWoke';

/** 오늘 할 것 알림을 지금 상태에 맞춘다. leftAt 은 그 시각에 할 것이 남는지. 아직 모르면 null 이고 예약을 그대로 둔다. */
export function useTodoReminder(leftAt: (hour: number) => boolean | null): void {
  const { on, at } = useDeviceStore(s => s.todoReminder);
  const today = useTodayKST();
  const woke = useWoke();
  const left = leftAt(Number(at.slice(0, 2)));
  useEffect(() => {
    if (on && left === null) return;
    syncReminders(TODO_PREFIX, on ? planTodoReminders(at, new Date(), left === true) : [])
      .catch(error => { console.error('[reminders] 오늘 할 것 알림을 예약하지 못했어요', error); });
  }, [on, at, left, today, woke]);
}
