import { getDocsFromServer } from 'firebase/firestore';

import { getPastBundles } from './bundles';

jest.mock('firebase/firestore', () => require('../../__mocks__/firebase'));
jest.mock('../config/firebase', () => ({ db: {} }));
const { resetMockDb, seedMockDb } = require('../../__mocks__/firebase') as { resetMockDb(): void; seedMockDb(path: string, data: object): void };

const TODAY = '2026-12-28';
const photos = (...dates: string[]) => dates.forEach((date, i) => seedMockDb(`couples/c1/album/p${i}`, { date, source: 'event', sourceId: 'e', ref: 'r', thumb: null, by: 'u1', createdAt: new Date() }));
const labels = ({ bundles }: Awaited<ReturnType<typeof getPastBundles>>) => bundles.map(b => [b.period.label, b.cover.date]);

beforeEach(() => { resetMockDb(); jest.clearAllMocks(); });

describe('지난 사진 묶음', () => {
  it('[BR-AL3] 묶음마다 기다리지 않고 한꺼번에 묻는다. 그 달의 뒷부분이 주 묶음에 들었으면 달에는 나머지만 든다', async () => {
    photos('2026-12-28', '2026-12-22', '2026-12-14', '2026-12-13', '2026-12-05', '2026-11-30', '2026-11-02');
    const reading = getPastBundles('c1', TODAY, 4);
    expect(getDocsFromServer).toHaveBeenCalledTimes(5); // 첫 답이 오기 전에 모두 보냈다: 묶음 넷과, 더 앞에 남은 것
    const all = await reading;
    expect(labels(all)).toEqual([['지난주', '2026-12-22'], ['12.13 - 12.19', '2026-12-14'], ['12월', '2026-12-05'], ['11월', '2026-11-30']]);
    expect(all.next).toBeNull();
  });

  it('[BR-AL3] 사진이 없는 주와 달은 빼고, 이어서 부르면 오래 비었어도 그 앞의 것을 찾는다', async () => {
    photos('2026-12-14', '2026-09-30', '2024-02-10', '2024-01-05');
    const first = await getPastBundles('c1', TODAY, 3);
    expect(labels(first)).toEqual([['12.13 - 12.19', '2026-12-14']]);
    const second = await getPastBundles('c1', TODAY, 3, first.next!);
    expect(labels(second)).toEqual([['9월', '2026-09-30']]);
    const last = await getPastBundles('c1', TODAY, 3, second.next!);
    expect(labels(last)).toEqual([['2024년 2월', '2024-02-10'], ['2024년 1월', '2024-01-05']]);
    expect(last.next).toBeNull();
  });

  it('[BR-AL3] 바로 앞이 오래 비었으면 사진이 있는 곳까지 건너뛴다', async () => {
    photos('2025-03-05');
    expect(labels(await getPastBundles('c1', TODAY, 3))).toEqual([['2025년 3월', '2025-03-05']]);
  });

  it('지난 사진이 하나도 없으면 비어 있다고 답한다', async () => {
    photos('2026-12-28');
    expect(await getPastBundles('c1', TODAY, 6)).toEqual({ bundles: [], next: null });
  });
});
