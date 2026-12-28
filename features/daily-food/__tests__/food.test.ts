import '../../../test-utils/mocks';

import { resetApp, restoreApp, seed, setClock, stored, storedUnder } from '../../../test-utils/app';
import { addExtraPhoto, deleteFood, FoodLog, mealAt, setFoodHeart, setMealPhoto, subscribeFoodDay } from '../index';

const ID = 'c1_u1_2026-12-28_lunch';
beforeEach(() => { resetApp(); setClock('2026-12-28 12:30'); });
afterEach(restoreApp);

it('[BR-DF1] 시각에 맞는 끼니를 고르고, 자정부터 5시까지는 고르지 않는다', () => {
  expect([0, 4].map(mealAt)).toEqual([null, null]);
  expect([5, 10, 11, 13, 14, 16, 17, 23].map(mealAt)).toEqual(['breakfast', 'breakfast', 'lunch', 'lunch', 'snack', 'snack', 'dinner', 'dinner']);
});

describe('setMealPhoto', () => {
  it('[BR-DF2] 정해진 끼니만 받는다', async () => {
    await expect(setMealPhoto('c1', 'u1', 'brunch' as never, 'file:///a.jpg')).rejects.toThrow('유효하지 않은');
    await expect(setMealPhoto('c1', 'u1', 'extra', 'file:///a.jpg')).rejects.toThrow('유효하지 않은');
  });

  it('사진·식사 기록·사진 목록을 함께 남긴다', async () => {
    await setMealPhoto('c1', 'u1', 'lunch', 'file:///a.jpg');
    const log = stored(`foodLogs/${ID}`)!;
    const photoId = storedUnder('couples/c1/photoData/')[0]![0].split('/').pop();
    expect(log).toMatchObject({ coupleId: 'c1', userId: 'u1', date: '2026-12-28', mealType: 'lunch', photoUrl: `fsphoto:c1/${photoId}`, thumb: 'data:image/jpeg;base64,QUJD' });
    expect(stored(`couples/c1/album/${photoId}`)).toMatchObject({ source: 'food', sourceId: ID, date: '2026-12-28', by: 'u1' });
  });

  it('같은 끼니를 다시 찍으면 앞 사진이 어디에도 남지 않는다', async () => {
    await setMealPhoto('c1', 'u1', 'lunch', 'file:///a.jpg');
    const before = stored(`foodLogs/${ID}`)!.photoUrl;
    await setMealPhoto('c1', 'u1', 'lunch', 'file:///b.jpg');
    expect(stored(`foodLogs/${ID}`)!.photoUrl).not.toBe(before);
    expect(storedUnder('foodLogs/')).toHaveLength(1);
    expect(storedUnder('couples/c1/photoData/')).toHaveLength(1);
    expect(storedUnder('couples/c1/album/')).toHaveLength(1);
  });

  it('상대의 기록은 바꾸지 않는다', async () => {
    seed(`foodLogs/${ID}`, { coupleId: 'c1', userId: 'u2', date: '2026-12-28', mealType: 'lunch', photoUrl: null });
    await expect(setMealPhoto('c1', 'u1', 'lunch', 'file:///a.jpg')).rejects.toThrow('내 식사 기록만');
    expect(storedUnder('couples/c1/photoData/')).toHaveLength(0);
  });

  it('더 찍은 사진은 여러 장 남는다', async () => {
    await addExtraPhoto('c1', 'u1', 'file:///a.jpg');
    await addExtraPhoto('c1', 'u1', 'file:///b.jpg');
    expect(storedUnder('foodLogs/').map(([, d]) => d.mealType)).toEqual(['extra', 'extra']);
  });
});

it('[BR-DF5] 지우면 사진과 사진 목록에서도 사라진다', async () => {
  await setMealPhoto('c1', 'u1', 'dinner', 'file:///a.jpg');
  await deleteFood('c1_u1_2026-12-28_dinner');
  for (const place of ['foodLogs/', 'couples/c1/photoData/', 'couples/c1/album/']) expect(storedUnder(place)).toHaveLength(0);
  await expect(deleteFood('없는 기록')).resolves.toBeUndefined();
});

it('[BR-DF7] 하트를 남기고 거둔다', async () => {
  seed('foodLogs/f', { coupleId: 'c1', userId: 'u2', date: '2026-12-28', mealType: 'lunch', loggedAt: new Date() });
  let logs: FoodLog[] = [];
  subscribeFoodDay('c1', '2026-12-28', next => { logs = next; });
  expect(logs[0]!.hearted).toBe(false);
  await setFoodHeart('f', true);
  expect(logs[0]!.hearted).toBe(true);
  await setFoodHeart('f', false);
  expect(logs[0]!.hearted).toBe(false);
});

it('[BR-DF3][BR-DF4] 고른 날의 두 사람 기록만 시간순으로, 바뀌면 바로 알린다', async () => {
  const log = (id: string, date: string, hour: number, more: object = {}) =>
    seed(`foodLogs/${id}`, { coupleId: 'c1', userId: 'u1', date, mealType: 'lunch', name: id, loggedAt: new Date(`${date}T0${hour}:00:00Z`), ...more });
  log('나중', '2026-12-28', 5); log('먼저', '2026-12-28', 3, { userId: 'u2' });
  log('어제', '2026-12-27', 3); log('남', '2026-12-28', 3, { coupleId: 'c2' });
  const next = jest.fn();
  const stop = subscribeFoodDay('c1', '2026-12-28', next);
  const names = () => (next.mock.lastCall![0] as FoodLog[]).map(l => l.name);
  expect(names()).toEqual(['먼저', '나중']);
  log('방금', '2026-12-28', 6);
  expect(names()).toEqual(['먼저', '나중', '방금']);
  stop();
});
