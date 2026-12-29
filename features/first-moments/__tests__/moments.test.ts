import '../../../test-utils/mocks';

import { resetApp, restoreApp, seed, setClock, stored, storedUnder } from '../../../test-utils/app';
import { deleteMoment, deleteMomentPhoto, FirstMoment, getMomentsSummary, saveMoment, subscribeMoments } from '../index';

const { manipulateAsync } = require('expo-image-manipulator') as { manipulateAsync: jest.Mock };
const input = { title: '첫 캠핑', date: '2026-10-03', memo: '' };
const list = (count = 10) => { let seen: FirstMoment[] = []; subscribeMoments('c1', count, items => { seen = items; }); return seen; };
const photoId = () => (stored('firstMoments/m')!.photoUrl as string).split('/')[1];

beforeEach(() => { resetApp(); setClock('2026-12-28 12:00'); });
afterEach(restoreApp);

describe('saveMoment', () => {
  it('[BR-FM1] 제목은 1~60자다', async () => {
    for (const title of ['', '   ', '가'.repeat(61)]) await expect(saveMoment('c1', 'u1', 'm', { ...input, title })).rejects.toThrow();
    await saveMoment('c1', 'u1', 'm', { ...input, title: ` ${'가'.repeat(60)} ` });
    expect(stored('firstMoments/m')).toMatchObject({ title: '가'.repeat(60), coupleId: 'c1', addedBy: 'u1', eventId: null, photoUrl: null });
  });

  it('[BR-FM2] 오늘까지만 적을 수 있다', async () => {
    await expect(saveMoment('c1', 'u1', 'm', { ...input, date: '2026-12-29' })).rejects.toThrow('지난 날만');
    await saveMoment('c1', 'u1', 'm', { ...input, date: '2026-12-28' });
    expect(stored('firstMoments/m')!.date).toBe('2026-12-28');
  });

  it('[BR-FM3] 메모는 100자까지이고 비우면 남기지 않는다', async () => {
    await expect(saveMoment('c1', 'u1', 'm', { ...input, memo: '가'.repeat(101) })).rejects.toThrow();
    await saveMoment('c1', 'u1', 'm', { ...input, memo: ' 비가 왔다 ' });
    expect(stored('firstMoments/m')!.memo).toBe('비가 왔다');
    await saveMoment('c1', 'u1', 'm', { ...input, memo: ' ' });
    expect(stored('firstMoments/m')!.memo).toBeNull();
  });

  it('[BR-FM7] 상대가 고쳐도 적은 사람과 적은 때는 그대로다. 다시 보내도 하나만 남는다', async () => {
    await saveMoment('c1', 'u1', 'm', input, null, { eventId: 'e1' });
    const { createdAt } = stored('firstMoments/m')!;
    setClock('2026-12-28 13:00');
    await saveMoment('c1', 'u2', 'm', { ...input, title: '첫 글램핑' }, 'keep', { changed: ['title'] });
    expect(stored('firstMoments/m')).toMatchObject({ title: '첫 글램핑', addedBy: 'u1', eventId: 'e1', createdAt });
    expect(storedUnder('firstMoments/')).toHaveLength(1);
  });

  it('[regression] [BR-FM7] 고치는 사이 상대가 고친 다른 칸은 그대로 둔다', async () => {
    await saveMoment('c1', 'u1', 'm', input, { uri: 'file:///a.jpg' });
    await saveMoment('c1', 'u2', 'm', { ...input, date: '2026-10-05', memo: '비가 왔다' }, 'keep', { changed: ['date', 'memo'] });
    await saveMoment('c1', 'u1', 'm', { ...input, title: '첫 글램핑' }, 'keep', { changed: ['title'] }); // 폼에는 앞의 날짜와 메모가 남아 있다
    expect(stored('firstMoments/m')).toMatchObject({ title: '첫 글램핑', date: '2026-10-05', memo: '비가 왔다' });
    expect(stored(`couples/c1/album/${photoId()}`)!.date).toBe('2026-10-05');
  });

  it('[regression] [BR-FM7] 고치는 사이 지워진 기록은 다시 만들지 않는다', async () => {
    await expect(saveMoment('c1', 'u1', 'm', input, 'keep', { changed: ['title'] })).rejects.toMatchObject({ reason: 'gone' });
    await expect(saveMoment('c1', 'u1', 'm', input, { uri: 'file:///a.jpg' }, { changed: [] })).rejects.toMatchObject({ reason: 'gone' });
    for (const place of ['firstMoments/', 'couples/c1/photoData/', 'couples/c1/album/']) expect(storedUnder(place)).toHaveLength(0);
  });

  it('[regression] [BR-FM9] 같은 일정에서 상대가 먼저 남겼으면 덮지 않는다', async () => {
    await saveMoment('c1', 'u2', 'e1', { ...input, title: '우리 첫 캠핑' }, null, { eventId: 'e1' });
    await expect(saveMoment('c1', 'u1', 'e1', input, null, { eventId: 'e1' })).rejects.toMatchObject({ reason: 'taken' });
    expect(stored('firstMoments/e1')).toMatchObject({ title: '우리 첫 캠핑', addedBy: 'u2' });
  });
});

describe('[BR-FM8] 사진', () => {
  it('사진은 기록·사진 묶음과 함께 쓰이고, 바꾸면 앞 사진이 남지 않는다', async () => {
    await saveMoment('c1', 'u1', 'm', input, { uri: 'file:///a.jpg', width: 3000, height: 2000 });
    const first = photoId();
    expect(stored(`couples/c1/album/${first}`)).toMatchObject({ date: '2026-10-03', source: 'first', sourceId: 'm', by: 'u1', ref: `fsphoto:c1/${first}` });
    await saveMoment('c1', 'u2', 'm', input, { uri: 'file:///b.jpg' }, { changed: [] });
    expect(photoId()).not.toBe(first);
    expect(storedUnder('couples/c1/photoData/').map(([p]) => p)).toEqual([`couples/c1/photoData/${photoId()}`]);
    expect(storedUnder('couples/c1/album/')).toHaveLength(1);
  });

  it('사진을 두고 날짜만 고치면 사진 묶음의 날짜도 따라간다', async () => {
    await saveMoment('c1', 'u1', 'm', input, { uri: 'file:///a.jpg' });
    await saveMoment('c1', 'u1', 'm', { ...input, date: '2026-10-05' });
    expect(stored(`couples/c1/album/${photoId()}`)!.date).toBe('2026-10-05');
  });

  it('빼면 기록만 남고, 지우면 사진까지 지워진다', async () => {
    const photo = { uri: 'file:///a.jpg' };
    const left = () => ['firstMoments/', 'couples/c1/photoData/', 'couples/c1/album/'].map(place => storedUnder(place).length);
    await saveMoment('c1', 'u1', 'm', input, photo);
    await saveMoment('c1', 'u1', 'm', input, null);
    expect(left()).toEqual([1, 0, 0]);
    expect(stored('firstMoments/m')).toMatchObject({ photoUrl: null, thumb: null });
    await saveMoment('c1', 'u1', 'm', input, photo);
    await deleteMomentPhoto('m', stored('firstMoments/m')!.photoUrl as string);
    expect(left()).toEqual([1, 0, 0]);
    await saveMoment('c1', 'u1', 'm', input, photo);
    await deleteMoment('m');
    expect(left()).toEqual([0, 0, 0]);
    await expect(deleteMoment('m')).resolves.toBeUndefined();
  });

  it('[regression] [BR-FM8] 우리 탭의 낡은 목록에서 지워도, 그 사이 상대가 바꿔 단 사진은 지우지 않는다', async () => {
    await saveMoment('c1', 'u1', 'm', input, { uri: 'file:///a.jpg' });
    const mine = stored('firstMoments/m')!.photoUrl as string;
    await saveMoment('c1', 'u2', 'm', input, { uri: 'file:///b.jpg' }, { changed: [] });
    await deleteMomentPhoto('m', mine);
    expect(stored(`couples/c1/photoData/${photoId()}`)).toBeDefined();
    expect(stored(`couples/c1/album/${photoId()}`)).toBeDefined();
  });

  it('[BR-FM9] 일정 사진은 베껴 오고, 이미 묶음에 있으므로 또 넣지 않는다', async () => {
    seed('couples/c1/photoData/ev', { data: 'RVZFTlQ=', width: 900, height: 1200 });
    await saveMoment('c1', 'u1', 'm', input, { borrow: 'fsphoto:c1/ev' }, { eventId: 'e1' });
    expect(manipulateAsync).toHaveBeenCalledWith('data:image/jpeg;base64,RVZFTlQ=', [{ resize: { width: 600, height: 800 } }], expect.anything());
    expect(photoId()).not.toBe('ev');
    expect(stored('couples/c1/photoData/ev')).toBeDefined();
    expect(storedUnder('couples/c1/album/')).toHaveLength(0);
    await expect(saveMoment('c1', 'u1', 'n', input, { borrow: 'fsphoto:c1/없음' })).rejects.toThrow('베껴 올 사진');
    await expect(saveMoment('c1', 'u1', 'n', input, { borrow: 'fsphoto:other/ev' })).rejects.toThrow('참조가 올바르지');
  });
});

it('[BR-FM4/6] 새것부터, 같은 날이면 나중에 적은 것부터 준다', () => {
  const put = (id: string, date: string, hour: number, coupleId = 'c1') => seed(`firstMoments/${id}`, { coupleId, title: id, date, addedBy: 'u1', createdAt: new Date(2026, 11, 1, hour) });
  put('가', '2026-01-10', 1); put('나', '2026-10-03', 1); put('다', '2026-10-03', 2); put('남', '2026-12-01', 1, 'c2');
  expect(list().map(m => m.id)).toEqual(['다', '나', '가']);
  expect(list(1)).toHaveLength(1);
});

it('우리 탭에는 개수와 가장 최근 것을 준다', async () => {
  expect(await getMomentsSummary('c1')).toEqual({ count: 0, latest: null });
  await saveMoment('c1', 'u1', 'm', input);
  await saveMoment('c1', 'u1', 'n', { ...input, title: '첫 영화', date: '2026-02-01' });
  expect(await getMomentsSummary('c1')).toEqual({ count: 2, latest: '첫 캠핑' });
});
