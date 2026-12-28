// 일정의 날과 시각을 다루는 계산. 날은 KST 'YYYY-MM-DD', 시각은 KST 'HH:mm'.
import { addDaysYMD, formatClock, kstMoment, toKSTYMD } from '../utils/date';
import type { CalendarEvent, Reminder } from './schema';

type Timed = Pick<CalendarEvent, 'date' | 'time'>;

export const eventDay = (event: Pick<CalendarEvent, 'date'>): string => toKSTYMD(event.date);

/** '저녁 7:00' · '하루 종일' */
export const eventClock = (event: Pick<CalendarEvent, 'time'>): string => (event.time ? formatClock(event.time) : '하루 종일');

/** 이른 날부터. 같은 날에는 하루 종일이 먼저, 그다음 이른 시각부터. */
export function byTime(a: Timed, b: Timed): number {
  return eventDay(a).localeCompare(eventDay(b)) || (a.time ?? '').localeCompare(b.time ?? '');
}

/** 시작한 지 이만큼 지난 오늘 일정은 끝난 것으로 본다 */
const LASTS_HOURS = 3;

/** 다음에 할 일정. 오늘 이미 끝난 것은 건너뛴다. events 는 이른 것부터. */
export function pickNext<T extends Timed & Pick<CalendarEvent, 'endDate'>>(events: T[], today: string, hour: number): T | undefined {
  return events.find(event => toKSTYMD(event.endDate ?? event.date) !== today || event.time === null || Number(event.time.slice(0, 2)) + LASTS_HOURS > hour);
}

/** 오늘까지 며칠째 이어지는지. 오늘 아직 안 했으면 어제까지를 센다. */
export function streakUntil(days: ReadonlySet<string>, today: string): number {
  let day = days.has(today) ? today : addDaysYMD(today, -1);
  let count = 0;
  while (days.has(day)) { count += 1; day = addDaysYMD(day, -1); }
  return count;
}

/** 달력 칸·상세·사진 묶음이 함께 쓰는 대표 사진. 고른 것이 없거나 지워졌으면 마지막 사진. */
export function coverOf(event: Pick<CalendarEvent, 'photoIds' | 'coverPhotoId'>): string | null {
  const { coverPhotoId, photoIds } = event;
  return coverPhotoId && photoIds.includes(coverPhotoId) ? coverPhotoId : photoIds.at(-1) ?? null;
}

const HOUR_MS = 3_600_000;

/** 알림이 울릴 순간. 전날 알림의 시각은 휴대폰마다 고른다. 1시간 전은 시각이 있는 일정에만 있다. */
export function reminderMoment(event: Timed, kind: Reminder, dayBeforeAt: string): Date | null {
  if (kind === 'dayBefore') return kstMoment(addDaysYMD(eventDay(event), -1), dayBeforeAt);
  return event.time ? new Date(kstMoment(eventDay(event), event.time).getTime() - HOUR_MS) : null;
}
