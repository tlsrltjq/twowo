import '../../../test-utils/mocks';

import { resetApp, restoreApp, seed, setClock, stored } from '../../../test-utils/app';
import { getRecentMoods, setTodayMood, subscribeMood } from '../index';
import { moodCheckInputSchema } from '../schema';

const BASE = { coupleId: 'c1', userId: 'u1', mood: 'good' as const, canMeet: true };
const TODAY = 'moodChecks/c1_u1_2026-12-28';
beforeEach(() => { resetApp(); setClock('2026-12-28 09:00'); });
afterEach(restoreApp);

describe('moodCheckInputSchema', () => {
  it.each(['great', 'good', 'okay', 'bad'])('[BR-4] 기분 %s 를 받는다', mood => {
    expect(moodCheckInputSchema.safeParse({ ...BASE, mood }).success).toBe(true);
  });
  it('[BR-4] 정해지지 않은 기분은 거부한다', () => {
    expect(moodCheckInputSchema.safeParse({ ...BASE, mood: 'amazing' }).success).toBe(false);
  });
  it('[BR-5] 한 줄은 60자까지, 비워도 된다', () => {
    expect(moodCheckInputSchema.safeParse(BASE).success).toBe(true);
    expect(moodCheckInputSchema.safeParse({ ...BASE, memo: 'a'.repeat(60) }).success).toBe(true);
    expect(moodCheckInputSchema.safeParse({ ...BASE, memo: 'a'.repeat(61) }).success).toBe(false);
  });
});

describe('setTodayMood', () => {
  it('[BR-3] 오늘 문서에 남기고, 다시 저장하면 고친다', async () => {
    await setTodayMood({ ...BASE, memo: ' 점심 뭐 먹지 ' });
    expect(stored(TODAY)).toMatchObject({ date: '2026-12-28', mood: 'good', canMeet: true, memo: '점심 뭐 먹지' });
    await setTodayMood({ ...BASE, mood: 'bad', canMeet: false });
    expect(stored(TODAY)).toMatchObject({ mood: 'bad', canMeet: false, memo: null });
  });

  it('[BR-2] 자정이 지나면 어제 것은 그대로 두고 새 날에 쓴다', async () => {
    await setTodayMood(BASE);
    setClock('2026-12-29 00:10');
    await setTodayMood({ ...BASE, mood: 'great' });
    expect(stored(TODAY)!.mood).toBe('good');
    expect(stored('moodChecks/c1_u1_2026-12-29')!.mood).toBe('great');
  });

  it('예전 앱이 남긴 에너지 값과 처음 쓴 시각은 지우지 않는다', async () => {
    const first = new Date('2026-12-28T00:00:00Z');
    seed(TODAY, { ...BASE, date: '2026-12-28', energy: 4, createdAt: first });
    await setTodayMood({ ...BASE, mood: 'okay' });
    const saved = stored(TODAY)! as { energy: number; mood: string; createdAt: { toDate(): Date } };
    expect(saved).toMatchObject({ energy: 4, mood: 'okay' });
    expect(saved.createdAt.toDate()).toEqual(first);
  });
});

it('[BR-6] 상대의 한 줄을 실시간으로 알리고, 아직 없으면 null', async () => {
  const next = jest.fn();
  subscribeMood('c1', 'u2', '2026-12-28', next);
  expect(next).toHaveBeenLastCalledWith(null);
  await setTodayMood({ ...BASE, userId: 'u2', memo: '   ' });
  expect(next).toHaveBeenLastCalledWith(expect.objectContaining({ mood: 'good', memo: null }));
});

it('[BR-7] 최근 기록은 최신 날짜부터 7개까지, 예전 형식도 읽는다', async () => {
  for (let i = 1; i <= 9; i++) seed(`moodChecks/c1_u1_2026-12-0${i}`, { coupleId: 'c1', userId: 'u1', date: `2026-12-0${i}`, mood: 'good', energy: 3, canMeet: 'yes', memo: 'a'.repeat(200) });
  const moods = await getRecentMoods('c1', 'u1');
  expect(moods.map(m => m.date.slice(-1))).toEqual(['9', '8', '7', '6', '5', '4', '3']);
  expect(moods[0]).toMatchObject({ canMeet: false, memo: 'a'.repeat(200) });
});
