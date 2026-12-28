import { collection, doc, query } from 'firebase/firestore';

import { db } from '../../config/firebase';
import { tsToDate } from '../../utils/firestore';
import { listenDoc, listenQuery } from '../listen';

jest.mock('firebase/firestore', () => require('../../../__mocks__/firebase'));
jest.mock('../../config/firebase', () => ({ db: {}, auth: {} }));

const { resetMockDb, seedMockDb } = require('../../../__mocks__/firebase');
const settle = () => new Promise(done => setTimeout(done, 0));
/** 글자가 아니면 던진다. 화면의 읽기 함수가 깨진 값에서 하는 일과 같다. */
const read = (snap: { data: () => unknown }) => (snap.data() as { text: string }).text.trim();

beforeEach(() => { resetMockDb(); jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => jest.restoreAllMocks());

it('[regression] 읽지 못하는 기록 하나 때문에 멈추지 않고, 그것만 빼고 넘긴다', async () => {
  seedMockDb('notes/1', { text: '하나' });
  seedMockDb('notes/2', { text: { a: 1 } });
  seedMockDb('notes/3', { text: '셋' });
  const next = jest.fn();
  listenQuery(query(collection(db, 'notes')), read, next);
  await settle();
  expect(next).toHaveBeenLastCalledWith(['하나', '셋']);
  expect(console.error).toHaveBeenCalledTimes(1);
});

it('[regression] 문서 하나를 읽지 못하면 실패로 알린다', async () => {
  seedMockDb('notes/2', { text: { a: 1 } });
  const [next, fail] = [jest.fn(), jest.fn()];
  listenDoc(doc(db, 'notes/2'), read, next, fail);
  await settle();
  expect(next).not.toHaveBeenCalled();
  expect(fail).toHaveBeenCalledTimes(1);
});

it('시각이 아닌 값은 지금으로 읽는다', () => {
  expect(tsToDate('x')).toBeInstanceOf(Date);
});
