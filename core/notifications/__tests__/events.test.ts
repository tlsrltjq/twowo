import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { CalendarEvent } from '../../calendar';
import { eventDateFromYMD } from '../../utils/date';
import { EVENT_PREFIX, planEventReminders } from '../events';
import { syncReminders } from '../index';

jest.mock('firebase/firestore', () => require('../../../__mocks__/firebase'));
jest.mock('../../config/firebase', () => ({ db: {}, storage: {} }));

const NOW = new Date('2026-12-28T12:00:00+09:00');
const AT = '21:00';
const event = (id: string, day: string, time: string | null, reminders: CalendarEvent['reminders'], patch: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id, coupleId: 'c1', type: 'date', title: '성수 데이트', date: eventDateFromYMD(day), time, reminders, photoIds: [], coverPhotoId: null, placeName: '성수동',
  createdBy: 'u2', createdAt: new Date(0), updatedAt: new Date(0), ...patch,
} as CalendarEvent);
const scheduled = async () => (await Notifications.getAllScheduledNotificationsAsync()).map(n => n.identifier).sort();
const schedule = Notifications.scheduleNotificationAsync as jest.Mock;

beforeEach(async () => { await Notifications.cancelAllScheduledNotificationsAsync(); jest.clearAllMocks(); });

describe('[BR-14] 일정 알림 계획', () => {
  it('제목·시각·장소를 담고 누르면 그 일정으로 간다', () => {
    const plans = planEventReminders([event('e1', '2026-12-30', '19:00', ['dayBefore', 'hourBefore'])], NOW, AT);
    expect(plans).toEqual([
      { id: 'event:e1:dayBefore', at: new Date('2026-12-29T21:00:00+09:00'), title: '내일 · 성수 데이트', body: '저녁 7:00 · 성수동', url: '/event/e1' },
      { id: 'event:e1:hourBefore', at: new Date('2026-12-30T18:00:00+09:00'), title: '1시간 뒤 · 성수 데이트', body: '저녁 7:00 · 성수동', url: '/event/e1' },
    ]);
  });

  it('[BR-ST3] 전날 알림은 이 휴대폰에서 고른 시각에 울린다', () => {
    const plans = planEventReminders([event('e1', '2026-12-30', '19:00', ['dayBefore', 'hourBefore'])], NOW, '08:30');
    expect(plans.map(p => p.at)).toEqual([new Date('2026-12-29T08:30:00+09:00'), new Date('2026-12-30T18:00:00+09:00')]);
  });

  it('이미 지난 때와 켜지 않은 알림은 없다', () => {
    expect(planEventReminders([event('e1', '2026-12-28', '12:30', ['dayBefore', 'hourBefore']), event('e2', '2026-12-30', '19:00', [])], NOW, AT)).toEqual([]);
  });

  it('많으면 가까운 40개만 예약한다', () => {
    const many = Array.from({ length: 50 }, (_, i) => event(`e${i}`, `2027-0${1 + Math.floor(i / 25)}-${String((i % 25) + 1).padStart(2, '0')}`, null, ['dayBefore']));
    const plans = planEventReminders(many.reverse(), NOW, AT);
    expect(plans).toHaveLength(40);
    expect(plans[0]!.id).toBe('event:e0:dayBefore');
  });
});

describe('[BR-14] 휴대폰의 예약을 계획에 맞춘다', () => {
  const plan = (day: string, time: string | null = '19:00') => planEventReminders([event('e1', day, time, ['dayBefore', 'hourBefore'])], NOW, AT);

  it('그대로인 예약은 건드리지 않고, 바뀐 것만 다시 건다', async () => {
    await syncReminders(EVENT_PREFIX, plan('2026-12-30'));
    expect(await scheduled()).toEqual(['event:e1:dayBefore', 'event:e1:hourBefore']);
    schedule.mockClear();
    await syncReminders(EVENT_PREFIX, plan('2026-12-30'));
    expect(schedule).not.toHaveBeenCalled();
    await syncReminders(EVENT_PREFIX, plan('2026-12-30', '20:00'));
    expect(schedule).toHaveBeenCalledTimes(2);
    expect(await scheduled()).toEqual(['event:e1:dayBefore', 'event:e1:hourBefore']);
  });

  it('일정을 지우거나 시각을 없애면 예약도 지우고, 다른 알림은 남긴다', async () => {
    await Notifications.scheduleNotificationAsync({ identifier: 'todo:2026-12-29', content: {}, trigger: null });
    await syncReminders(EVENT_PREFIX, plan('2026-12-30'));
    await syncReminders(EVENT_PREFIX, plan('2026-12-30', null));
    expect(await scheduled()).toEqual(['event:e1:dayBefore', 'todo:2026-12-29']);
    await syncReminders(EVENT_PREFIX, []);
    expect(await scheduled()).toEqual(['todo:2026-12-29']);
  });

  describe('때가 지났는데 아직 울리지 않은 알림 (Android 는 한 시간까지 늦게 울린다)', () => {
    const EVENT = event('e1', '2026-12-30', '19:00', ['hourBefore']);
    const planAt = (clock: string, events = [EVENT]) => planEventReminders(events, new Date(`2026-12-30T${clock}:00+09:00`), AT);
    let os: jest.ReplaceProperty<typeof Platform.OS>;
    beforeEach(async () => {
      os = jest.replaceProperty(Platform, 'OS', 'android');
      await syncReminders(EVENT_PREFIX, planAt('12:00')); // 18:00 에 울릴 것
      schedule.mockClear();
    });
    afterEach(() => os.restore());

    it('그사이 앱을 열어도 지우지 않고, 두 번 울리게 하지도 않는다', async () => {
      await syncReminders(EVENT_PREFIX, planAt('18:05'));
      expect(await scheduled()).toEqual(['event:e1:hourBefore']);
      expect(schedule).not.toHaveBeenCalled();
    });

    it('이미 울렸으면 다시 걸지 않는다', async () => {
      await Notifications.cancelScheduledNotificationAsync('event:e1:hourBefore'); // 울리면 예약에서 빠진다
      await syncReminders(EVENT_PREFIX, planAt('18:05'));
      expect(schedule).not.toHaveBeenCalled();
    });

    it('그사이 일정이 바뀌거나 지워지거나, 한 시간이 다 지났으면 지운다', async () => {
      await syncReminders(EVENT_PREFIX, planAt('17:45', [{ ...EVENT, time: '18:30' }])); // 앞당겨 이미 때가 지났다
      expect(await scheduled()).toEqual([]);
      await syncReminders(EVENT_PREFIX, planAt('12:00'));
      await syncReminders(EVENT_PREFIX, planAt('18:05', []));
      expect(await scheduled()).toEqual([]);
      await syncReminders(EVENT_PREFIX, planAt('12:00'));
      await syncReminders(EVENT_PREFIX, planAt('19:00'));
      expect(await scheduled()).toEqual([]);
    });

    it('iPhone 은 제때 울리므로 지난 것을 남기지 않는다', () => {
      os.replaceValue('ios');
      expect(planAt('18:05')).toEqual([]);
    });
  });

  it('알림 권한이 없으면 예약하지 않는다', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, canAskAgain: true });
    await syncReminders(EVENT_PREFIX, plan('2026-12-30'));
    expect(schedule).not.toHaveBeenCalled();
  });

  it('잇달아 불러도 마지막 계획만 남는다', async () => {
    await Promise.all([syncReminders(EVENT_PREFIX, plan('2026-12-30')), syncReminders(EVENT_PREFIX, plan('2026-12-31')), syncReminders(EVENT_PREFIX, [])]);
    expect(await scheduled()).toEqual([]);
  });
});
