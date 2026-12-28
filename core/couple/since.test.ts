import { toKSTYMD } from '../utils/date';
import { setSince } from './since';

jest.mock('firebase/firestore', () => require('../../__mocks__/firebase'));
jest.mock('../config/firebase', () => ({ db: {} }));

const { resetMockDb, seedMockDb, getMockDb } = require('../../__mocks__/firebase');
const saved = () => getMockDb().get('couples/c1').anniversaryDate;

beforeEach(() => {
  resetMockDb();
  seedMockDb('couples/c1', { id: 'c1', memberIds: ['u1', 'u2'] });
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'], now: new Date('2026-12-28T16:00:00Z') }); // KST 12-29 01:00
});
afterEach(() => { jest.useRealTimers(); });

it('[BR-AN1] 한국 날짜로 오늘까지 정할 수 있다', async () => {
  await setSince('c1', '2026-12-29');
  expect(toKSTYMD(saved().toDate())).toBe('2026-12-29');
});

it.each(['2026-12-30', '', '2026.01.15'])('[BR-AN1] 오지 않은 날이나 날짜가 아닌 값(%s)은 저장하지 않는다', async ymd => {
  await expect(setSince('c1', ymd)).rejects.toThrow();
  expect(saved()).toBeUndefined();
});
