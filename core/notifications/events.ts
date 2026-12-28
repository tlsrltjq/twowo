// 일정 알림. 원격 푸시를 쓸 수 없어 두 휴대폰이 각자 로컬 알림을 예약한다(ADR-038).
import * as Notifications from 'expo-notifications';

import type { CalendarEvent } from '../calendar/schema';
import { eventClock, reminderMoment } from '../calendar/when';

const PREFIX = 'event:';
/** iOS 는 앱 하나의 예약을 64개까지만 받는다. 나머지는 매일 알림 몫으로 남긴다. */
const MAX = 40;

export interface PlannedReminder { id: string; at: Date; title: string; body: string; url: string }

/** 앞으로 울릴 일정 알림. 가까운 것부터 */
export function planEventReminders(events: CalendarEvent[], now: Date): PlannedReminder[] {
  return events
    .flatMap(event => event.reminders.flatMap(kind => {
      const at = reminderMoment(event, kind);
      if (!at || at <= now) return [];
      return [{
        id: `${PREFIX}${event.id}:${kind}`, at, title: `${kind === 'dayBefore' ? '내일' : '1시간 뒤'} · ${event.title}`,
        body: [eventClock(event), event.placeName].filter(Boolean).join(' · '), url: `/event/${event.id}`,
      }];
    }))
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX);
}

const signOf = (plan: PlannedReminder) => [plan.at.toISOString(), plan.title, plan.body].join('|');

async function match(plans: PlannedReminder[]): Promise<void> {
  const wanted = new Map(plans.map(plan => [plan.id, plan]));
  for (const { identifier, content } of await Notifications.getAllScheduledNotificationsAsync()) {
    if (!identifier.startsWith(PREFIX)) continue;
    const plan = wanted.get(identifier);
    if (!plan) await Notifications.cancelScheduledNotificationAsync(identifier);
    else if (content.data?.sign === signOf(plan)) wanted.delete(identifier);
  }
  if (wanted.size === 0 || !(await Notifications.getPermissionsAsync()).granted) return;
  // 같은 ID 로 예약하면 앞의 예약을 대신한다.
  for (const plan of wanted.values()) {
    await Notifications.scheduleNotificationAsync({
      identifier: plan.id,
      content: { title: plan.title, body: plan.body, data: { url: plan.url, sign: signOf(plan) } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: plan.at },
    });
  }
}

let queue: Promise<void> = Promise.resolve();

/** 이 휴대폰의 예약을 plans 와 같게 만든다. 그대로인 것은 두고 바뀐 것만 다시 건다. 잇달아 불러도 차례로 한다. */
export function syncEventReminders(plans: PlannedReminder[]): Promise<void> {
  const work = queue.then(() => match(plans));
  queue = work.catch(() => {});
  return work;
}
