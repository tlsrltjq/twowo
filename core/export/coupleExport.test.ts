/** record-export BR-1·2·3: 읽은 만큼 적고 놓는지, 답을 받지 못하면 다시 묻는지, 마지막에 연결을 다시 확인하는지. 담는 내용은 가짜 서버로 하는 통합 테스트가 본다. */
import { writeCoupleExport } from './coupleExport';

jest.mock('firebase/firestore/lite', () => require('../../__mocks__/firebaseLite'));
jest.mock('../config/firebase', () => ({ liteDb: {} }));

const { seedMockDb: seed, resetMockDb, setMockOffline } = require('../../__mocks__/firebase');
const { getDoc } = require('../../__mocks__/firebaseLite');
const readOne = getDoc.getMockImplementation();
const pair = { memberIds: ['u1', 'u2'], status: 'active' };

beforeEach(() => {
  jest.clearAllMocks();
  resetMockDb();
  seed('users/u1', { coupleId: 'c1' });
  seed('couples/c1', pair);
});
afterEach(() => { getDoc.mockImplementation(readOne); setMockOffline(false); jest.useRealTimers(); });
/** 사진이 붙은 기록 */
const seedPhotos = (count: number) => {
  for (let i = 0; i < count; i++) {
    seed(`photos/p${i}`, { coupleId: 'c1', originalUrl: `fsphoto:c1/p${i}` });
    seed(`couples/c1/photoData/p${i}`, { data: `사진 ${i}` });
  }
};
/** 사진 원본을 물을 때만 달리 답한다 */
const answerPhotos = (answer: (ref: { path: string }) => Promise<unknown>) =>
  getDoc.mockImplementation((ref: { path: string }) => (ref.path.includes('photoData') ? answer(ref) : readOne(ref)));

it('[BR-3] 사진은 스무 장씩만 들고 있는다. 적은 뒤에 그다음 것을 읽는다', async () => {
  seedPhotos(45);
  let held = 0; let most = 0; let json = '';
  answerPhotos(ref => { most = Math.max(most, ++held); return readOne(ref); });
  await writeCoupleExport('c1', 'u1', piece => { json += piece; if (piece.includes('"사진 ')) held--; });
  expect(most).toBe(20);
  expect(Object.keys(JSON.parse(json).photoData)).toHaveLength(45);
});

describe('답을 받지 못할 때', () => {
  const run = () => {
    const done = jest.fn(); const failed = jest.fn(); const out = { json: '' };
    writeCoupleExport('c1', 'u1', piece => { out.json += piece; }).then(done, failed);
    return { done, failed, out };
  };
  beforeEach(() => { jest.useFakeTimers(); seedPhotos(1); });
  afterEach(() => { expect(jest.getTimerCount()).toBe(0); });

  it('[BR-2][regression] 모으는 사이 인터넷이 10초 끊겼다 이어지면 이어서 모은다', async () => {
    answerPhotos(ref => {
      answerPhotos(readOne); // 처음 물을 때 한 번만 끊는다
      setMockOffline(true);
      setTimeout(() => setMockOffline(false), 10_000);
      return readOne(ref);
    });
    const { done, failed, out } = run();
    await jest.advanceTimersByTimeAsync(10_000);
    expect(done).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(2_000);
    expect(failed).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalledWith({ missingPhotos: [], externalPhotos: [] });
    expect(JSON.parse(out.json).photoData).toEqual({ 'fsphoto:c1/p0': { data: '사진 0' } });
  });

  it('[BR-2] 끊긴 채로 있으면 두 번 더 묻고 실패로 끝낸다', async () => {
    setMockOffline(true);
    const { failed } = run();
    await jest.advanceTimersByTimeAsync(10_500);
    expect(failed).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1_000);
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ code: 'unavailable' }));
    expect(getDoc).toHaveBeenCalledTimes(3);
  });

  it.each(['permission-denied', 'resource-exhausted'])('[BR-2] 서버가 거절하면(%s) 다시 묻지 않는다', async code => {
    answerPhotos(async () => { throw Object.assign(new Error(code), { code }); });
    const { failed } = run();
    await jest.advanceTimersByTimeAsync(0);
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ code }));
  });
});

it('[BR-1] 다 적는 사이 연결이 끊겼으면 실패로 끝낸다', async () => {
  const leave = (piece: string) => { if (piece.includes('"missingPhotos"')) seed('couples/c1', { ...pair, status: 'disconnected' }); };
  await expect(writeCoupleExport('c1', 'u1', leave)).rejects.toThrow('지금 연결된 두 사람의 기록만');
});
