import { Href, router, useSegments } from 'expo-router';
import { useEffect } from 'react';

import { CalendarEvent, subscribeUpcoming } from '../core/calendar';
import { useLive } from '../core/firestore-hooks';
import { syncReminders } from '../core/notifications';
import { EVENT_PREFIX, planEventReminders } from '../core/notifications/events';
import * as Notifications from '../core/notifications/expo';
import { TODO_PREFIX } from '../core/notifications/todos';
import { useAuthStore } from '../core/stores/auth.store';
import { useDeviceStore } from '../core/stores/device.store';
import { useTodayKST } from '../core/utils/useToday';
import { useWoke } from '../core/utils/useWoke';

const report = (error: unknown) => { console.error('[reminders] 알림을 예약하지 못했어요', error); };

/**
 * 두 사람의 일정 알림을 이 휴대폰에 예약하고, 알림을 누르면 그 화면을 연다. 화면에는 아무것도 그리지 않는다.
 * 오늘 할 것 알림은 무엇이 남았는지 아는 오늘 탭이 예약한다(useTodoReminder).
 */
export function Reminders() {
  const coupleId = useAuthStore(s => s.coupleId);
  const loading = useAuthStore(s => s.loading);
  const { on, at } = useDeviceStore(s => s.eventReminder);
  const today = useTodayKST();
  // 오늘 탭과 같은 쿼리라 서버에서 두 번 읽지 않는다.
  const upcoming = useLive<CalendarEvent[]>(coupleId && `upcoming:${coupleId}:${today}`, (next, fail) => subscribeUpcoming(coupleId!, today, next, fail));
  const woke = useWoke(); // 설정에서 알림을 켜고 돌아오면 그때 예약한다.

  useEffect(() => {
    if (upcoming.data) syncReminders(EVENT_PREFIX, on ? planEventReminders(upcoming.data, new Date(), at) : []).catch(report);
    // 로그아웃하거나 연결이 끊기면 예약도 지운다.
    else if (!coupleId && !loading) Promise.all([EVENT_PREFIX, TODO_PREFIX].map(prefix => syncReminders(prefix, []))).catch(report);
  }, [upcoming.data, on, at, coupleId, loading, woke]);

  const tapped = Notifications.useLastNotificationResponse();
  // 앱을 막 열면 첫 화면이 곧 오늘 탭으로 바뀐다. 그 전에 열면 함께 바뀌어 사라지므로 들어간 뒤에 연다.
  const [place] = useSegments() as string[];
  const inside = coupleId !== null && place !== undefined && place !== '(auth)';
  useEffect(() => {
    const url = tapped?.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER ? tapped.notification.request.content.data?.url : null;
    if (!inside || typeof url !== 'string') return;
    Notifications.clearLastNotificationResponse();
    if (url.startsWith('/event/')) router.push(url as Href);
    else router.navigate('/(tabs)');
  }, [tapped, inside]);

  return null;
}
