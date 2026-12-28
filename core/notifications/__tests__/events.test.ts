import * as Notifications from 'expo-notifications';

import type { CalendarEvent } from '../../calendar';
import { eventDateFromYMD } from '../../utils/date';
import { planEventReminders, syncEventReminders } from '../events';

jest.mock('firebase/firestore', () => require('../../../__mocks__/firebase'));
jest.mock('../../config/firebase', () => ({ db: {}, storage: {} }));

const NOW = new Date('2026-12-28T12:00:00+09:00');
const event = (id: string, day: string, time: string | null, reminders: CalendarEvent['reminders'], patch: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id, coupleId: 'c1', type: 'date', title: '성수 데이트', date: eventDateFromYMD(day), time, reminders, photoIds: [], coverPhotoId: null, placeName: '성수동',
  createdBy: 'u2', createdAt: new Date(0), updatedAt: new Date(0), ...patch,
} as CalendarEvent);
const scheduled = async () => (await Notifications.getAllScheduledNotificationsAsync()).map(n => n.identifier).sort();
const schedule = Notifications.scheduleNotificationAsync as jest.Mock;

beforeEach(async () => { await Notifications.cancelAllScheduledNotificationsAsync(); jest.clearAllMocks(); });

describe('[BR-14] 일정 알림 계획', () => {
  it('제목·시각·장소를 담고 누르면 그 일정으로 간다', () => {
    const plans = planEventReminders([event('e1', '2026-12-30', '19:00', ['dayBefore', 'hourBefore'])], NOW);
    expect(plans).toEqual([
      { id: 'event:e1:dayBefore', at: new Date('2026-12-29T21:00:00+09:00'), title: '내일 · 성수 데이트', body: '저녁 7:00 · 성수동', url: '/event/e1' },
      { id: 'event:e1:hourBefore', at: new Date('2026-12-30T18:00:00+09:00'), title: '1시간 뒤 · 성수 데이트', body: '저녁 7:00 · 성수동', url: '/event/e1' },
    ]);
  });

  it('이미 지난 때와 켜지 않은 알림은 없다', () => {
    expect(planEventReminders([event('e1', '2026-12-28', '12:30', ['dayBefore', 'hourBefore']), event('e2', '2026-12-30', '19:00', [])], NOW)).toEqual([]);
  });

  it('많으면 가까운 40개만 예약한다', () => {
    const many = Array.from({ length: 50 }, (_, i) => event(`e${i}`, `2027-0${1 + Math.floor(i / 25)}-${String((i % 25) + 1).padStart(2, '0')}`, null, ['dayBefore']));
    const plans = planEventReminders(many.reverse(), NOW);
    expect(plans).toHaveLength(40);
    expect(plans[0]!.id).toBe('event:e0:dayBefore');
  });
});

describe('[BR-14] 휴대폰의 예약을 계획에 맞춘다', () => {
  const plan = (day: string, time: string | null = '19:00') => planEventReminders([event('e1', day, time, ['dayBefore', 'hourBefore'])], NOW);

  it('그대로인 예약은 건드리지 않고, 바뀐 것만 다시 건다', async () => {
    await syncEventReminders(plan('2026-12-30'));
    expect(await scheduled()).toEqual(['event:e1:dayBefore', 'event:e1:hourBefore']);
    schedule.mockClear();
    await syncEventReminders(plan('2026-12-30'));
    expect(schedule).not.toHaveBeenCalled();
    await syncEventReminders(plan('2026-12-30', '20:00'));
    expect(schedule).toHaveBeenCalledTimes(2);
    expect(await scheduled()).toEqual(['event:e1:dayBefore', 'event:e1:hourBefore']);
  });

  it('일정을 지우거나 시각을 없애면 예약도 지우고, 다른 알림은 남긴다', async () => {
    await Notifications.scheduleNotificationAsync({ identifier: 'mood-reminder-daily', content: {}, trigger: null });
    await syncEventReminders(plan('2026-12-30'));
    await syncEventReminders(plan('2026-12-30', null));
    expect(await scheduled()).toEqual(['event:e1:dayBefore', 'mood-reminder-daily']);
    await syncEventReminders([]);
    expect(await scheduled()).toEqual(['mood-reminder-daily']);
  });

  it('알림 권한이 없으면 예약하지 않는다', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, canAskAgain: true });
    await syncEventReminders(plan('2026-12-30'));
    expect(schedule).not.toHaveBeenCalled();
  });

  it('잇달아 불러도 마지막 계획만 남는다', async () => {
    await Promise.all([syncEventReminders(plan('2026-12-30')), syncEventReminders(plan('2026-12-31')), syncEventReminders([])]);
    expect(await scheduled()).toEqual([]);
  });
});
