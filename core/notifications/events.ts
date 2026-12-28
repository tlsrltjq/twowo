// 일정 알림. 두 휴대폰이 같은 일정을 보고 각자 예약한다(ADR-038).
import type { CalendarEvent } from '../calendar/schema';
import { eventClock, reminderMoment } from '../calendar/when';
import type { PlannedReminder } from './index';

export const EVENT_PREFIX = 'event:';
/** iOS 는 앱 하나의 예약을 64개까지만 받는다. 나머지는 오늘 할 것 알림 몫으로 남긴다. */
const MAX = 40;

/** 앞으로 울릴 일정 알림. 가까운 것부터. dayBeforeAt 은 이 휴대폰에서 고른 전날 알림 시각 */
export function planEventReminders(events: CalendarEvent[], now: Date, dayBeforeAt: string): PlannedReminder[] {
  return events
    .flatMap(event => event.reminders.flatMap(kind => {
      const at = reminderMoment(event, kind, dayBeforeAt);
      if (!at || at <= now) return [];
      return [{
        id: `${EVENT_PREFIX}${event.id}:${kind}`, at, title: `${kind === 'dayBefore' ? '내일' : '1시간 뒤'} · ${event.title}`,
        body: [eventClock(event), event.placeName].filter(Boolean).join(' · '), url: `/event/${event.id}`,
      }];
    }))
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX);
}
