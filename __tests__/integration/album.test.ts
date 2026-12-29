/**
 * 통합 테스트: 사진 목록(album)이 원본과 함께 생기고 지워지는지, 묶음과 규칙
 */
import { assertFails, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, doc, Firestore, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: Firestore;
let mockUid = 'a';
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; }, auth: { get currentUser() { return { uid: mockUid }; } }, storage: {} }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: jest.fn(async () => ({ base64: 'QUJD', width: 10, height: 10 })) }));
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return { __esModule: true, default: { getItem: async (k: string) => store.get(k) ?? null, setItem: async (k: string, v: string) => { store.set(k, v); }, clear: async () => { store.clear(); } } };
});
import { countAlbum, getAlbumPage } from '../../core/album';
import { backfillAlbum } from '../../core/album/backfill';
import { getPastBundles } from '../../core/album/bundles';
import { updateEvent } from '../../core/calendar';
import { deleteEvent } from '../../core/calendar/deleteEvent';
import { deletePhoto } from '../../core/storage/delete';
import { uploadPhoto } from '../../core/storage/upload';
import { deleteFood, setMealPhoto } from '../../features/daily-food';

let env: RulesTestEnvironment;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const seed = (path: string, data: Record<string, unknown>) => env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), path), data));
const album = async () => (await getDocs(collection(currentDb, 'couples/pair/album'))).docs.map(d => ({ id: d.id, ...d.data() }) as Record<string, unknown> & { id: string });
const ALL = { from: '2000-01-01', to: '2099-12-31' };

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: {
    host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
  } });
});
beforeEach(async () => {
  await env.clearFirestore();
  await AsyncStorage.clear();
  mockUid = 'a';
  await seed('couples/pair', { memberIds: ['a', 'b'], status: 'active', createdAt: new Date() });
  for (const uid of ['a', 'b']) await seed(`users/${uid}`, { id: uid, coupleId: 'pair' });
  await seed('users/x', { id: 'x', coupleId: null });
  await seed('calendarEvents/e', { coupleId: 'pair', createdBy: 'a', type: 'date', title: '서점', date: new Date('2026-12-25T00:00:00Z'), photoIds: [], createdAt: new Date() });
  currentDb = as('a');
});
afterAll(() => env.cleanup());

const upload = (operationId: string) => uploadPhoto('file:///a.jpg', { coupleId: 'pair', eventId: 'e', currentPhotoCount: 0, operationId });

it('[BR-AL1] 일정 사진은 일정 날짜로 목록에 들고, 사진을 지우면 함께 빠진다', async () => {
  await upload('p1');
  expect(await album()).toEqual([expect.objectContaining({ id: 'p1', date: '2026-12-25', source: 'event', sourceId: 'e', by: 'a' })]);
  await deletePhoto('p1');
  expect(await album()).toEqual([]);
});

it('[BR-AL1] 일정 날짜를 옮기면 사진의 날짜도 옮겨 가고, 일정을 지우면 모두 빠진다', async () => {
  await upload('p1'); await upload('p2');
  await updateEvent('e', { date: new Date('2026-11-30T00:00:00Z') });
  expect((await album()).map(e => e.date)).toEqual(['2026-11-30', '2026-11-30']);
  await updateEvent('e', { title: '제목만' });
  await deleteEvent('e');
  expect(await album()).toEqual([]);
});

it('[BR-AL1] 밥 사진을 바꾸면 목록에는 새 사진 하나만 남고, 지우면 비워진다', async () => {
  await setMealPhoto('pair', 'a', 'lunch', 'file:///a.jpg');
  const first = await album();
  await setMealPhoto('pair', 'a', 'lunch', 'file:///b.jpg');
  const second = await album();
  expect([first.length, second.length]).toEqual([1, 1]);
  expect(second[0]!.id).not.toBe(first[0]!.id);
  expect(second[0]).toMatchObject({ source: 'food', by: 'a' });
  await deleteFood(second[0]!.sourceId as string);
  expect(await album()).toEqual([]);
});

it('[BR-AL2] 목록이 생기기 전 사진을 한 번 채우고, 다시 돌거나 상대 기기에서 돌아도 늘지 않는다', async () => {
  await seed('photos/old', { id: 'old', eventId: 'e', coupleId: 'pair', originalUrl: 'fsphoto:pair/o', thumbUrl: 'data:image/jpeg;base64,QQ==', createdAt: new Date() });
  await seed('photos/orphan', { id: 'orphan', eventId: 'gone', coupleId: 'pair', originalUrl: 'fsphoto:pair/z', createdAt: new Date() });
  await seed('foodLogs/f', { coupleId: 'pair', userId: 'b', date: '2026-10-02', mealType: 'lunch', photoUrl: 'fsphoto:pair/meal', loggedAt: new Date() });
  await seed('foodLogs/text', { coupleId: 'pair', userId: 'b', date: '2026-10-02', mealType: 'lunch', photoUrl: null, loggedAt: new Date() });
  expect(await backfillAlbum('pair')).toBe(2);
  expect(await backfillAlbum('pair')).toBe(0);
  await AsyncStorage.clear();
  currentDb = as('b');
  expect(await backfillAlbum('pair')).toBe(0);
  expect((await album()).map(e => [e.id, e.date, e.by])).toEqual([['meal', '2026-10-02', 'b'], ['old', '2026-12-25', null]]);
});

it('[BR-AL3] 지난 묶음은 사진이 있는 주와 달만 새것부터 나오고 이어서 더 부를 수 있다', async () => {
  const dates = ['2026-12-28', '2026-12-22', '2026-12-14', '2026-12-13', '2026-12-05', '2026-09-30', '2025-12-31'];
  for (const [i, date] of dates.entries()) await seed(`couples/pair/album/d${i}`, { date, source: 'event', sourceId: 'e', ref: 'fsphoto:pair/o', thumb: null, by: 'a', createdAt: new Date() });
  const first = await getPastBundles('pair', '2026-12-28', 3);
  expect(first.bundles.map(b => [b.period.label, b.cover.date])).toEqual([['지난주', '2026-12-22'], ['12.13 - 12.19', '2026-12-14'], ['12월', '2026-12-05']]);
  const rest: string[] = [];
  for (let from = first.next; from;) { const more = await getPastBundles('pair', '2026-12-28', 3, from); rest.push(...more.bundles.map(b => b.period.label)); from = more.next; }
  expect(rest).toEqual(['9월', '2025년 12월']);
});

it('[BR-AL3] 기간의 장수를 세고, 나눠 불러도 빠지거나 겹치지 않는다', async () => {
  for (let i = 0; i < 7; i++) await seed(`couples/pair/album/d${i}`, { date: `2026-12-0${1 + (i % 3)}`, source: 'food', sourceId: 'f', ref: 'fsphoto:pair/o', thumb: null, by: 'a', createdAt: new Date() });
  expect(await countAlbum('pair', ALL)).toBe(7);
  const seen: string[] = [];
  let cursor: Awaited<ReturnType<typeof getAlbumPage>>['cursor'] | undefined;
  do { const page = await getAlbumPage('pair', ALL, 3, cursor); seen.push(...page.entries.map(e => e.id)); cursor = page.cursor; } while (cursor);
  expect(new Set(seen).size).toBe(7);
});

it('[BR-AL4] 남은 읽거나 쓸 수 없고, 날짜 말고는 고칠 수 없다', async () => {
  const entry = { date: '2026-12-25', source: 'event', sourceId: 'e', ref: 'fsphoto:pair/o', thumb: null, by: 'a', createdAt: new Date() };
  await setDoc(doc(currentDb, 'couples/pair/album/ok'), entry);
  await assertFails(getDocs(collection(as('x'), 'couples/pair/album')));
  await assertFails(setDoc(doc(as('x'), 'couples/pair/album/no'), entry));
  await assertFails(setDoc(doc(currentDb, 'couples/pair/album/no'), { ...entry, by: 'x' }));
  await assertFails(setDoc(doc(currentDb, 'couples/pair/album/no'), { ...entry, thumb: 'A'.repeat(130_001) }));
  await assertFails(setDoc(doc(currentDb, 'couples/pair/album/no'), { ...entry, date: '어제' }));
  await assertFails(updateDoc(doc(currentDb, 'couples/pair/album/ok'), { by: 'b' }));
  await updateDoc(doc(currentDb, 'couples/pair/album/ok'), { date: '2026-12-26' });
});
