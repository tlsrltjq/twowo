import * as Notifications from 'expo-notifications';
import { Href, router, useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { CalendarEvent, subscribeUpcoming } from '../core/calendar';
import { useLive } from '../core/firestore-hooks';
import { planEventReminders, syncEventReminders } from '../core/notifications/events';
import { useAuthStore } from '../core/stores/auth.store';
import { useTodayKST } from '../core/utils/useToday';

const report = (error: unknown) => { console.error('[reminders] 일정 알림을 예약하지 못했어요', error); };

/** 두 사람의 일정 알림을 이 휴대폰에 예약하고, 알림을 누르면 그 일정을 연다. 화면에는 아무것도 그리지 않는다. */
export function EventReminders() {
  const coupleId = useAuthStore(s => s.coupleId);
  const loading = useAuthStore(s => s.loading);
  const today = useTodayKST();
  // 오늘 탭과 같은 쿼리라 서버에서 두 번 읽지 않는다.
  const upcoming = useLive<CalendarEvent[]>(coupleId && `upcoming:${coupleId}:${today}`, (next, fail) => subscribeUpcoming(coupleId!, today, next, fail));
  const [woke, setWoke] = useState(0);

  // 설정에서 알림을 켜고 돌아오면 그때 예약한다.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => { if (state === 'active') setWoke(n => n + 1); });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (upcoming.data) syncEventReminders(planEventReminders(upcoming.data, new Date())).catch(report);
    // 로그아웃하거나 연결이 끊기면 예약도 지운다.
    else if (!coupleId && !loading) syncEventReminders([]).catch(report);
  }, [upcoming.data, coupleId, loading, woke]);

  const tapped = Notifications.useLastNotificationResponse();
  // 앱을 막 열면 첫 화면이 곧 오늘 탭으로 바뀐다. 그 전에 열면 함께 바뀌어 사라지므로 들어간 뒤에 연다.
  const [place] = useSegments() as string[];
  const inside = coupleId !== null && place !== undefined && place !== '(auth)';
  useEffect(() => {
    const url = tapped?.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER ? tapped.notification.request.content.data?.url : null;
    if (!inside || typeof url !== 'string' || !url.startsWith('/event/')) return;
    Notifications.clearLastNotificationResponse();
    router.push(url as Href);
  }, [tapped, inside]);

  return null;
}
