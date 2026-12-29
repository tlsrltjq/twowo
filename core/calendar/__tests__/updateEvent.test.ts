import { updateEvent } from '../index';

jest.mock('firebase/firestore', () => require('../../../__mocks__/firebase'));
jest.mock('firebase/storage', () => ({ deleteObject: jest.fn(), ref: jest.fn() }));
jest.mock('../../config/firebase', () => ({ db: {}, storage: {} }));

const { getMockDb, resetMockDb, seedMockDb, setMockOffline } = require('../../../__mocks__/firebase');
const saved = () => getMockDb().get('calendarEvents/e');

beforeEach(() => {
  resetMockDb();
  seedMockDb('calendarEvents/e', { coupleId: 'c1', title: '전시회', date: new Date('2026-12-30T00:00:00Z'), photoIds: [] });
});
afterEach(() => setMockOffline(false));

it('[BR-12] 바꾼 칸만 쓴다', async () => {
  await updateEvent('e', { title: '사진전' });
  expect(saved()).toMatchObject({ title: '사진전', coupleId: 'c1', photoIds: [] });
});

it('[regression] [BR-12] 끊겨서 못 고친 것이 남아 있다가 저절로 닿지 않는다. 그 뒤에 새로 고친 것을 덮게 된다', async () => {
  setMockOffline(true);
  const save = updateEvent('e', { title: '옛 글' }).catch(() => {});
  setMockOffline(false);
  await save;
  expect(saved().title).toBe('전시회');
});

it('그 사이 지워진 일정은 되살리지 않는다', async () => {
  await expect(updateEvent('gone', { title: '사진전' })).rejects.toThrow('일정이 삭제되었습니다');
  expect(getMockDb().has('calendarEvents/gone')).toBe(false);
});
