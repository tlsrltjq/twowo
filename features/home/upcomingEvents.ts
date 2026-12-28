import type { CalendarEvent } from '../../core/calendar';
import { addDaysYMD, kstDayStart } from '../../core/utils/date';

export const UPCOMING_DAYS = 7;
export const UPCOMING_LIMIT = 3;

/** 오늘(KST) 0시부터 7일 뒤 0시까지 */
export function getUpcomingRange(today: string): { from: Date; to: Date } {
  return { from: kstDayStart(today), to: kstDayStart(addDaysYMD(today, UPCOMING_DAYS)) };
}

export function sliceUpcoming(events: CalendarEvent[]): CalendarEvent[] {
  return events.slice(0, UPCOMING_LIMIT);
}
