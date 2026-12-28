import { steadily, tsToDate } from './firestore';

const lost = () => Object.assign(new Error('Failed to get documents from server.'), { code: 'unavailable' });
const refused = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('steadily: 연결을 한순간 놓친 읽기', () => {
  it('[regression] 잠깐 뒤에 다시 읽어 준다', async () => {
    const read = jest.fn().mockRejectedValueOnce(lost()).mockRejectedValueOnce(lost()).mockResolvedValue('읽음');
    const result = steadily(read);
    await jest.advanceTimersByTimeAsync(3_000);
    await expect(result).resolves.toBe('읽음');
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('정말 끊겼으면 세 번 만에 그대로 알린다', async () => {
    const read = jest.fn(async () => { throw lost(); });
    const result = expect(steadily(read)).rejects.toMatchObject({ code: 'unavailable' });
    await jest.advanceTimersByTimeAsync(3_000);
    await result;
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('서버가 거절한 것은 다시 묻지 않는다', async () => {
    const read = jest.fn(async () => { throw refused(); });
    await expect(steadily(read)).rejects.toMatchObject({ code: 'permission-denied' });
    expect(read).toHaveBeenCalledTimes(1);
  });
});

it('서버 시각·Date·모르는 값을 Date 로 바꾼다', () => {
  const at = new Date('2026-12-29T00:00:00Z');
  expect(tsToDate({ toDate: () => at })).toBe(at);
  expect(tsToDate(at)).toBe(at);
  expect(tsToDate(undefined)).toBeInstanceOf(Date);
});
