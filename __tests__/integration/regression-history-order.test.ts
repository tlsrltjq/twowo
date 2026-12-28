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
import { getFoodHistory } from '../../features/daily-food';
import { getMessageHistory } from '../../features/night-message';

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
  currentDb = env.authenticatedContext('alice').firestore() as unknown as Firestore;
});
afterAll(async () => { await env.clearFirestore(); await env.cleanup(); });

it('[regression] [BR-NM6] 지난 한 마디는 어제부터 30일이 빠짐없이 나온다', async () => {
  const history = await getMessageHistory('pair', 'alice', 'bob');
  const days = [...new Set(history.map(h => h.date))];
  expect(days).toEqual(Array.from({ length: 30 }, (_, i) => addDaysYMD(today, -(i + 1))));
  expect(history.every(h => h.mine && h.partner)).toBe(true);
});

it('[regression] [BR-DF6] 지난 밥 기록은 어제부터 30일이 두 사람 모두 빠짐없이 나온다', async () => {
  const logs = await getFoodHistory('pair');
  const days = [...new Set(logs.map(l => l.date))];
  expect(days.slice(0, 30)).toEqual(Array.from({ length: 30 }, (_, i) => addDaysYMD(today, -(i + 1))));
  for (const day of days.slice(0, 30)) {
    for (const uid of ['alice', 'bob']) expect(logs.filter(l => l.date === day && l.userId === uid)).toHaveLength(3);
  }
});
