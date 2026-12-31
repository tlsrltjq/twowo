/** record-export BR-1·2·3: 읽은 만큼 적고 놓는지, 답이 없으면 다시 읽는지, 마지막에 연결을 다시 확인하는지. 담는 내용은 가짜 서버로 하는 통합 테스트가 본다. */
import { writeCoupleExport } from './coupleExport';

jest.mock('firebase/firestore', () => require('../../__mocks__/firebase'));
jest.mock('../config/firebase', () => ({ db: {} }));

const { seedMockDb: seed, resetMockDb, getDocFromServer, getDocsFromServer, disableNetwork, enableNetwork } = require('../../__mocks__/firebase');
const [readOne, readSome, cut] = [getDocFromServer, getDocsFromServer, disableNetwork].map(mock => mock.getMockImplementation());
const pair = { memberIds: ['u1', 'u2'], status: 'active' };

beforeEach(() => {
  jest.clearAllMocks();
  resetMockDb();
  seed('users/u1', { coupleId: 'c1' });
  seed('couples/c1', pair);
});
afterEach(() => {
  getDocFromServer.mockImplementation(readOne);
  getDocsFromServer.mockImplementation(readSome);
  disableNetwork.mockImplementation(cut);
  jest.useRealTimers();
});
/** 사진이 붙은 기록 */
const seedPhotos = (count: number, data: (i: number) => string) => {
  for (let i = 0; i < count; i++) {
    seed(`photos/p${i}`, { coupleId: 'c1', originalUrl: `fsphoto:c1/p${i}` });
    seed(`couples/c1/photoData/p${i}`, { data: data(i) });
  }
};

it('[BR-3] 사진은 스무 장씩만 들고 있는다. 적은 뒤에 그다음 것을 읽는다', async () => {
  seedPhotos(45, i => `사진 ${i}`);
  let held = 0; let most = 0; let json = '';
  getDocFromServer.mockImplementation((ref: { path: string }) => {
    if (ref.path.includes('photoData')) most = Math.max(most, ++held);
    return readOne(ref);
  });
  await writeCoupleExport('c1', 'u1', piece => { json += piece; if (piece.includes('"사진 ')) held--; });
  expect(most).toBe(20);
  expect(Object.keys(JSON.parse(json).photoData)).toHaveLength(45);
});

// Firestore 는 연결 하나로 받은 글자를 모두 들고 있다. iPhone 시뮬레이터에서 사진 1,013장을 받다가 2억 6,800만 자를 넘는 순간 앱이 꺼졌다.
it('[BR-3][regression] 연결 하나로 3천만 자 남짓만 받는다. 읽는 중에는 끊지 않는다', async () => {
  const size = 500_000;
  seedPhotos(200, () => 'A'.repeat(size));
  let received = 0; let most = 0; let reading = 0;
  const counted = (read: (ref: unknown) => Promise<unknown>, chars: number) => async (ref: unknown) => {
    reading++;
    const found = await read(ref);
    reading--; received += chars; most = Math.max(most, received);
    return found;
  };
  getDocFromServer.mockImplementation(counted(readOne, size));
  getDocsFromServer.mockImplementation(counted(readSome, 0));
  disableNetwork.mockImplementation(async () => { expect(reading).toBe(0); received = 0; await cut(); });
  let written = 0;
  await writeCoupleExport('c1', 'u1', piece => { written += piece.length; });
  expect(written).toBeGreaterThan(200 * size);
  expect(most).toBeGreaterThan(20_000_000);
  expect(most).toBeLessThan(45_000_000);
  expect(enableNetwork).toHaveBeenCalledTimes(disableNetwork.mock.calls.length);
});

it('[BR-3] 사진이 없어도 처음에 연결을 새로 맺는다. 화면을 보며 받아 둔 것부터 놓는다', async () => {
  await writeCoupleExport('c1', 'u1', () => {});
  expect(disableNetwork).toHaveBeenCalledTimes(1);
  expect(disableNetwork.mock.invocationCallOrder[0]).toBeLessThan(getDocsFromServer.mock.invocationCallOrder[0]);
});

describe('이어져 있는데 답만 오지 않을 때', () => {
  /** 처음 몇 번은 답하지 않는다. 앱이 연결을 끊으면 실제 SDK 처럼 unavailable 로 끝난다. */
  const silentFor = (times: number) => {
    let left = times; const waiting = new Set<(error: Error) => void>();
    getDocFromServer.mockImplementation((ref: { path: string }) => (!ref.path.includes('photoData') || left-- <= 0
      ? readOne(ref) : new Promise((_, reject) => { waiting.add(reject); })));
    disableNetwork.mockImplementation(async () => {
      waiting.forEach(reject => reject(Object.assign(new Error('unavailable'), { code: 'unavailable' })));
      waiting.clear();
      await cut();
    });
  };
  beforeEach(() => { jest.useFakeTimers(); seedPhotos(1, () => 'A'); });

  it('[BR-2][regression] 2분이 지나면 연결을 새로 맺고 다시 읽는다', async () => {
    silentFor(1);
    const done = jest.fn();
    let json = '';
    void writeCoupleExport('c1', 'u1', piece => { json += piece; }).then(done);
    await jest.advanceTimersByTimeAsync(119_000);
    expect(done).not.toHaveBeenCalled();
    expect(disableNetwork).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(2_000);
    expect(done).toHaveBeenCalledWith({ missingPhotos: [], externalPhotos: [] });
    expect(JSON.parse(json).photoData).toEqual({ 'fsphoto:c1/p0': { data: 'A' } });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('[BR-2] 두 번 다시 읽어도 답이 없으면 실패로 끝낸다', async () => {
    silentFor(3);
    const failed = jest.fn();
    writeCoupleExport('c1', 'u1', () => {}).catch(failed);
    await jest.advanceTimersByTimeAsync(359_000);
    expect(failed).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(4_000);
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ code: 'unavailable' }));
    expect(jest.getTimerCount()).toBe(0);
  });
});

it('[BR-1] 다 적는 사이 연결이 끊겼으면 실패로 끝낸다', async () => {
  const leave = (piece: string) => { if (piece.includes('"missingPhotos"')) seed('couples/c1', { ...pair, status: 'disconnected' }); };
  await expect(writeCoupleExport('c1', 'u1', leave)).rejects.toThrow('지금 연결된 두 사람의 기록만');
});
