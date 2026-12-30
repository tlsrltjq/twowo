/** record-export BR-1·3: 읽은 만큼 적고 놓는지, 마지막에 연결을 다시 확인하는지. 담는 내용은 가짜 서버로 하는 통합 테스트가 본다. */
import { writeCoupleExport } from './coupleExport';

jest.mock('firebase/firestore', () => require('../../__mocks__/firebase'));
jest.mock('../config/firebase', () => ({ db: {} }));

const { seedMockDb: seed, resetMockDb, getDocFromServer } = require('../../__mocks__/firebase');
const pair = { memberIds: ['u1', 'u2'], status: 'active' };

beforeEach(() => {
  resetMockDb();
  seed('users/u1', { coupleId: 'c1' });
  seed('couples/c1', pair);
});

it('[BR-3] 사진은 스무 장씩만 들고 있는다. 적은 뒤에 그다음 것을 읽는다', async () => {
  for (let i = 0; i < 45; i++) {
    seed(`photos/p${i}`, { coupleId: 'c1', originalUrl: `fsphoto:c1/p${i}` });
    seed(`couples/c1/photoData/p${i}`, { data: `사진 ${i}` });
  }
  let held = 0; let most = 0; let json = '';
  const read = getDocFromServer.getMockImplementation();
  getDocFromServer.mockImplementation((ref: { path: string }) => {
    if (ref.path.includes('photoData')) most = Math.max(most, ++held);
    return read(ref);
  });
  await writeCoupleExport('c1', 'u1', piece => { json += piece; if (piece.includes('"사진 ')) held--; });
  getDocFromServer.mockImplementation(read);
  expect(most).toBe(20);
  expect(Object.keys(JSON.parse(json).photoData)).toHaveLength(45);
});

it('[BR-1] 다 적는 사이 연결이 끊겼으면 실패로 끝낸다', async () => {
  const cut = (piece: string) => { if (piece.includes('"missingPhotos"')) seed('couples/c1', { ...pair, status: 'disconnected' }); };
  await expect(writeCoupleExport('c1', 'u1', cut)).rejects.toThrow('지금 연결된 두 사람의 기록만');
});
