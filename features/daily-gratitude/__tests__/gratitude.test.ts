import '../../../test-utils/mocks';

import { resetApp, restoreApp, seed, setClock, stored } from '../../../test-utils/app';
import { getGratitudeHistory, setTodayGratitude, subscribeGratitude } from '../index';

const BASE = { coupleId: 'c1', userId: 'u1', message: '오늘 맛있는 거 사줘서 고마워' };
const TODAY = 'gratitudeEntries/c1_u1_2026-12-28';
beforeEach(() => { resetApp(); setClock('2026-12-28 21:00'); });
afterEach(restoreApp);

describe('setTodayGratitude', () => {
  it('[BR-1] 오늘 날짜의 문서 하나에 남긴다', async () => {
    await setTodayGratitude(BASE);
    expect(stored(TODAY)).toMatchObject({ coupleId: 'c1', userId: 'u1', date: '2026-12-28', message: BASE.message });
  });

  it('[BR-1] 같은 날 다시 쓰면 글만 바뀌고 처음 쓴 시각은 남는다', async () => {
    const first = new Date('2026-12-28T01:00:00Z');
    seed(TODAY, { ...BASE, date: '2026-12-28', createdAt: first, updatedAt: first });
    await setTodayGratitude({ ...BASE, message: '  저녁도 맛있었어  ' });
    const saved = stored(TODAY)! as { message: string; createdAt: { toDate(): Date } };
    expect(saved.message).toBe('저녁도 맛있었어');
    expect(saved.createdAt.toDate()).toEqual(first);
  });

  it('[BR-2] 자정이 지나면 새 날의 문서에 쓰고 어제 글은 건드리지 않는다', async () => {
    await setTodayGratitude(BASE);
    setClock('2026-12-29 00:05');
    await setTodayGratitude({ ...BASE, message: '새 날' });
    expect(stored(TODAY)!.message).toBe(BASE.message);
    expect(stored('gratitudeEntries/c1_u1_2026-12-29')!.message).toBe('새 날');
  });

  it('[BR-3] 101자는 저장하지 않는다', async () => {
    await expect(setTodayGratitude({ ...BASE, message: 'a'.repeat(101) })).rejects.toThrow();
    expect(stored(TODAY)).toBeUndefined();
  });
});

it('[BR-4] 아직 없으면 null, 적으면 바로 알린다', async () => {
  const next = jest.fn();
  subscribeGratitude('c1', 'u1', '2026-12-28', next);
  expect(next).toHaveBeenLastCalledWith(null);
  await setTodayGratitude(BASE);
  expect(next).toHaveBeenLastCalledWith(expect.objectContaining({ message: BASE.message, userId: 'u1' }));
});

describe('[BR-5] 지난 고마움', () => {
  const entry = (uid: string, date: string) => seed(`gratitudeEntries/c1_${uid}_${date}`, { coupleId: 'c1', userId: uid, date, message: `${uid} ${date}`, updatedAt: new Date() });
  const day = (back: number) => new Date(Date.UTC(2026, 11, 28 - back)).toISOString().slice(0, 10);

  it('한 사람이 띄엄띄엄 적어도 하루도 빠지지 않고 끝까지 이어진다', async () => {
    for (let i = 1; i <= 40; i++) entry('u1', day(i));
    for (let i = 3; i <= 120; i += 3) entry('u2', day(i));
    const seen: Record<string, number> = {};
    let before: string | null = '2026-12-28';
    let pages = 0;
    while (before) {
      const page: Awaited<ReturnType<typeof getGratitudeHistory>> = await getGratitudeHistory('c1', ['u1', 'u2'], before);
      for (const d of page.days) { expect(seen[d.date]).toBeUndefined(); seen[d.date] = d.entries.length; }
      expect([...page.days].sort((a, b) => b.date.localeCompare(a.date))).toEqual(page.days);
      before = page.next; pages++;
    }
    expect(pages).toBeGreaterThan(1);
    expect(Object.values(seen).reduce((a, b) => a + b, 0)).toBe(80);
    expect(seen[day(3)]).toBe(2);
  });

  it('오늘 것은 지난 목록에 넣지 않는다', async () => {
    entry('u1', '2026-12-28'); entry('u1', '2026-12-27');
    expect(await getGratitudeHistory('c1', ['u1', 'u2'], '2026-12-28')).toMatchObject({ days: [{ date: '2026-12-27' }], next: null });
  });
});
