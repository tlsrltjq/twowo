import { eventDateFromYMD } from '../../utils/date';
import type { CalendarEvent } from '../schema';
import { byTime, coverOf, eventClock, eventDay, pickNext, reminderMoment, streakUntil } from '../when';

const event = (day: string, time: string | null = null, patch: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: `${day}-${time}`, coupleId: 'c1', type: 'date', title: '일정', date: eventDateFromYMD(day), time, reminders: [], photoIds: [], coverPhotoId: null,
  createdBy: 'u1', createdAt: new Date(0), updatedAt: new Date(0), ...patch,
} as CalendarEvent);
const ids = (events: CalendarEvent[]) => events.map(e => e.id);

describe('[BR-13] 일정의 시각', () => {
  it('시각이 없으면 하루 종일이다', () => {
    expect(eventClock(event('2026-12-30'))).toBe('하루 종일');
    expect(eventClock(event('2026-12-30', '19:00'))).toBe('저녁 7:00');
  });

  it('시각을 정해도 일정의 날은 그대로다', () => {
    expect(eventDay(event('2026-12-30', '00:05'))).toBe('2026-12-30');
    expect(eventDay(event('2026-12-30', '23:55'))).toBe('2026-12-30');
  });

  it('이른 날부터, 같은 날에는 하루 종일이 먼저 온다', () => {
    const list = [event('2026-12-30', '19:00'), event('2026-12-29', '23:00'), event('2026-12-30'), event('2026-12-30', '09:30')];
    expect(ids(list.sort(byTime))).toEqual(['2026-12-29-23:00', '2026-12-30-null', '2026-12-30-09:30', '2026-12-30-19:00']);
  });
});

describe('[BR-TD5] 다음 일정', () => {
  const list = [event('2026-12-28', '12:00'), event('2026-12-28', '19:00'), event('2026-12-30')];
  it('시작한 지 세 시간이 지난 일정은 건너뛴다', () => {
    expect(pickNext(list, '2026-12-28', 9)?.id).toBe('2026-12-28-12:00');
    expect(pickNext(list, '2026-12-28', 14)?.id).toBe('2026-12-28-12:00');
    expect(pickNext(list, '2026-12-28', 15)?.id).toBe('2026-12-28-19:00');
    expect(pickNext(list, '2026-12-28', 22)?.id).toBe('2026-12-30-null');
  });

  it('하루 종일인 오늘 일정은 밤까지 남는다', () => {
    expect(pickNext([event('2026-12-28')], '2026-12-28', 23)?.id).toBe('2026-12-28-null');
    expect(pickNext([], '2026-12-28', 9)).toBeUndefined();
  });
});

describe('[BR-17] 연속 기록', () => {
  it('오늘부터 거꾸로 이어진 날을 센다', () => {
    expect(streakUntil(new Set(['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-24']), '2026-12-28')).toBe(3);
  });
  it('오늘 아직 안 했으면 어제까지를 센다', () => {
    expect(streakUntil(new Set(['2026-12-26', '2026-12-27']), '2026-12-28')).toBe(2);
    expect(streakUntil(new Set(['2026-12-26']), '2026-12-28')).toBe(0);
  });
  it('앞으로 잡아 둔 일정은 세지 않는다', () => {
    expect(streakUntil(new Set(['2026-12-28', '2026-12-29', '2026-12-30']), '2026-12-28')).toBe(1);
  });
});

describe('[BR-15] 대표 사진', () => {
  it('정한 사진이 있으면 그것, 없거나 지워졌으면 마지막에 올린 사진', () => {
    expect(coverOf(event('2026-12-20', null, { photoIds: ['p1', 'p2', 'p3'], coverPhotoId: 'p1' }))).toBe('p1');
    expect(coverOf(event('2026-12-20', null, { photoIds: ['p1', 'p2', 'p3'] }))).toBe('p3');
    expect(coverOf(event('2026-12-20', null, { photoIds: ['p2'], coverPhotoId: 'p1' }))).toBe('p2');
    expect(coverOf(event('2026-12-20'))).toBeNull();
  });
});

describe('[BR-14] 알림이 울리는 때', () => {
  it('전날 고른 시각과 시작 1시간 전이다(한국 시각)', () => {
    expect(reminderMoment(event('2026-12-30', '19:00'), 'dayBefore', '08:30')).toEqual(new Date('2026-12-29T08:30:00+09:00'));
    expect(reminderMoment(event('2026-12-30', '19:00'), 'dayBefore', '21:00')).toEqual(new Date('2026-12-29T21:00:00+09:00'));
    expect(reminderMoment(event('2026-12-30', '19:00'), 'hourBefore', '21:00')).toEqual(new Date('2026-12-30T18:00:00+09:00'));
    expect(reminderMoment(event('2026-12-30', '00:30'), 'hourBefore', '21:00')).toEqual(new Date('2026-12-29T23:30:00+09:00'));
  });
  it('시각이 없으면 1시간 전 알림은 없다', () => {
    expect(reminderMoment(event('2026-12-30'), 'hourBefore', '21:00')).toBeNull();
  });
});
