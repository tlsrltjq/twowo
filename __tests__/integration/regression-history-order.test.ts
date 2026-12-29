/**
 * [regression] 결함 16 — 지난 기록이 한 달쯤 쌓이면 최신 기록이 목록에서 빠지던 문제.
 * 정렬 없이 limit 만 걸어 문서 ID 순(오래된 날짜부터)으로 잘렸다.
 */
import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, Firestore, setDoc, Timestamp, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: Firestore;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; } }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: jest.fn() }));
import { addDaysYMD, getTodayKST } from '../../core/utils/date';
import { FoodLog, subscribeFoodDay } from '../../features/daily-food';
import { getGreetingHistory } from '../../features/night-message';

const DAYS = 75;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
let env: RulesTestEnvironment;
const today = getTodayKST();

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: {
    host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
  } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore() as unknown as Firestore;
    for (const uid of ['alice', 'bob']) await setDoc(doc(db, 'users', uid), { id: uid, coupleId: 'pair' });
    await setDoc(doc(db, 'couples', 'pair'), { memberIds: ['alice', 'bob'], status: 'active', createdAt: Timestamp.now() });
    for (const uid of ['alice', 'bob']) {
      const batch = writeBatch(db);
      for (let ago = 0; ago < DAYS; ago++) {
        const date = addDaysYMD(today, -ago);
        for (const type of ['night', 'morning']) {
          batch.set(doc(db, 'nightMessages', `pair_${uid}_${date}_${type}`), {
            coupleId: 'pair', userId: uid, date, type, text: `${ago}일 전`, sentAt: Timestamp.now(),
          });
        }
        for (const mealType of ['breakfast', 'lunch', 'dinner']) {
          batch.set(doc(db, 'foodLogs', `pair_${uid}_${date}_${mealType}`), {
            coupleId: 'pair', userId: uid, date, mealType, name: '', photoUrl: null, loggedAt: Timestamp.now(),
          });
        }
      }
      await batch.commit();
    }
  });
});
// 읽는 연결은 테스트마다 새로 연다. 하나를 이어 쓰면 다시 돌린 시도도 쉬고 있는 연결을 기다리다 실패한다(fixtures/retry.ts).
beforeEach(() => { currentDb = env.authenticatedContext('alice').firestore() as unknown as Firestore; });
afterAll(async () => { await env.clearFirestore(); await env.cleanup(); });

it('[regression] [BR-NM6] 지난 한 마디는 어제부터 첫날까지 하루도 빠지지 않고 이어진다', async () => {
  const seen: string[] = [];
  let before: string | null = today;
  let first = true;
  while (before) {
    const page: Awaited<ReturnType<typeof getGreetingHistory>> = await getGreetingHistory('pair', before);
    if (first) expect(page.days[0]!.date).toBe(addDaysYMD(today, -1));
    for (const day of page.days) { expect(day.messages).toHaveLength(4); seen.push(day.date); }
    before = page.next; first = false;
  }
  expect(seen).toEqual(Array.from({ length: DAYS - 1 }, (_, i) => addDaysYMD(today, -(i + 1))));
});

it('[regression] [BR-DF6] 얼마나 쌓였든 고른 날의 밥 기록이 두 사람 것 모두 나온다', async () => {
  for (const ago of [1, 30, DAYS - 1]) {
    const logs = await new Promise<FoodLog[]>((resolve, reject) => {
      const stop = subscribeFoodDay('pair', addDaysYMD(today, -ago), next => { resolve(next); setTimeout(() => stop()); }, reject);
    });
    for (const uid of ['alice', 'bob']) expect(logs.filter(l => l.userId === uid)).toHaveLength(3);
  }
});
