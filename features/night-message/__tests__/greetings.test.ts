import '../../../test-utils/mocks';

import { resetApp, restoreApp, seed, setClock, stored } from '../../../test-utils/app';
import { getGreetingHistory, greetingDate, greetingTypeAt, NightMessage, sendNightMessage, subscribeGreetings } from '../index';

const at = (kst: string) => new Date(`${kst.replace(' ', 'T')}:00+09:00`);
const say = (uid: string, date: string, type: 'morning' | 'night', more: object = {}) =>
  seed(`nightMessages/c1_${uid}_${date}_${type}`, { coupleId: 'c1', userId: uid, date, type, text: `${uid} ${type}`, sentAt: at(`${date} ${type === 'morning' ? '08:00' : '23:00'}`), ...more });
beforeEach(() => { resetApp(); setClock('2026-12-28 23:30'); });
afterEach(restoreApp);

describe('[BR-NM4] 인사가 속한 날', () => {
  it('잘자의 하루는 새벽 5시에 바뀐다', () => {
    expect(greetingDate('night', at('2026-12-28 23:59'))).toBe('2026-12-28');
    expect(greetingDate('night', at('2026-12-29 00:30'))).toBe('2026-12-28');
    expect(greetingDate('night', at('2026-12-29 04:59'))).toBe('2026-12-28');
    expect(greetingDate('night', at('2026-12-29 05:00'))).toBe('2026-12-29');
  });
  it('좋은 아침은 자정에 바뀐다', () => {
    expect(greetingDate('morning', at('2026-12-29 00:00'))).toBe('2026-12-29');
  });
  it('5시부터 12시까지는 좋은 아침을 먼저 보여 준다', () => {
    expect(['04:59', '05:00', '11:59', '12:00', '23:00'].map(t => greetingTypeAt(at(`2026-12-28 ${t}`)))).toEqual(['night', 'morning', 'morning', 'night', 'night']);
  });
});

describe('sendNightMessage', () => {
  it('[BR-NM1][BR-NM5] 같은 날 같은 인사를 다시 보내면 고친다', async () => {
    await sendNightMessage('c1', 'u1', 'night', '잘자');
    await sendNightMessage('c1', 'u1', 'night', ' 좋은 꿈 꿔 ');
    expect(stored('nightMessages/c1_u1_2026-12-28_night')).toMatchObject({ text: '좋은 꿈 꿔', type: 'night', date: '2026-12-28' });
  });

  it('[BR-NM4] 자정을 넘겨 보낸 잘자는 그날 밤 것으로 남는다', async () => {
    await sendNightMessage('c1', 'u1', 'night', '잘자');
    setClock('2026-12-29 01:00');
    await sendNightMessage('c1', 'u1', 'night', '아직 안 자?');
    expect(stored('nightMessages/c1_u1_2026-12-28_night')!.text).toBe('아직 안 자?');
    expect(stored('nightMessages/c1_u1_2026-12-29_night')).toBeUndefined();
  });

  it('[BR-NM2] 비었거나 100자를 넘으면 보내지 않는다', async () => {
    await expect(sendNightMessage('c1', 'u1', 'morning', '   ')).rejects.toThrow('1~100자');
    await expect(sendNightMessage('c1', 'u1', 'night', 'a'.repeat(101))).rejects.toThrow('1~100자');
    await sendNightMessage('c1', 'u1', 'night', 'a'.repeat(100));
  });
});

it('[BR-NM3] 그날 그 인사만 보낸 사람별로 알린다', async () => {
  say('u2', '2026-12-28', 'night'); say('u2', '2026-12-28', 'morning'); say('u2', '2026-12-27', 'night'); say('u9', '2026-12-28', 'night', { coupleId: 'c2' });
  const next = jest.fn();
  subscribeGreetings('c1', 'night', '2026-12-28', next);
  const last = () => next.mock.lastCall![0] as Record<string, NightMessage>;
  expect(Object.keys(last())).toEqual(['u2']);
  await sendNightMessage('c1', 'u1', 'night', '잘자');
  expect(last().u1!.text).toBe('잘자');
  expect(last().u2!.text).toBe('u2 night');
});

describe('[BR-NM6] 지난 한 마디', () => {
  it('날짜마다 묶어 최신부터, 하루 안에서는 아침이 먼저다', async () => {
    say('u1', '2026-12-27', 'night'); say('u2', '2026-12-27', 'morning'); say('u1', '2026-12-26', 'morning'); say('u1', '2026-12-28', 'night');
    const { days, next } = await getGreetingHistory('c1', '2026-12-28');
    expect(days.map(d => [d.date, d.messages.map(m => m.type)])).toEqual([['2026-12-27', ['morning', 'night']], ['2026-12-26', ['morning']]]);
    expect(next).toBeNull();
  });

  it('쪽이 나뉘어도 하루가 잘리지 않고 끝까지 이어진다', async () => {
    const dates = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 11, 27 - i)).toISOString().slice(0, 10));
    for (const d of dates) for (const uid of ['u1', 'u2']) for (const type of ['morning', 'night'] as const) say(uid, d, type);
    const seen: string[] = [];
    let before: string | null = '2026-12-28';
    while (before) {
      const page: Awaited<ReturnType<typeof getGreetingHistory>> = await getGreetingHistory('c1', before);
      for (const d of page.days) { expect(d.messages).toHaveLength(4); seen.push(d.date); }
      before = page.next;
    }
    expect(seen).toEqual(dates);
  });
});
