import '../../../test-utils/mocks';

import { resetApp, restoreApp, setClock, stored, storedUnder } from '../../../test-utils/app';
import { deleteSong, getPlaylistSummary, listenAt, saveSong, Song, songSchema, subscribeSongs } from '../index';

const input = { title: '밤편지', artist: '아이유', period: '', memo: '', link: '' };
const ok = (patch: Partial<typeof input>) => songSchema.safeParse({ ...input, ...patch }).success;
const list = () => { let seen: Song[] = []; subscribeSongs('c1', 10, songs => { seen = songs; }); return seen; };

beforeEach(() => { resetApp(); setClock('2026-12-28 12:00'); });
afterEach(restoreApp);

it.each([['BR-1', 'title', 80], ['BR-2', 'artist', 60]] as const)('[%s] %s 는 1~%d자다', (_, key, max) => {
  expect([' ', '가'.repeat(max), '가'.repeat(max + 1)].map(text => ok({ [key]: text }))).toEqual([false, true, false]);
});
it.each([['BR-3', 'period', 30], ['BR-4', 'memo', 100]] as const)('[%s] %s 는 비워도 되고 %d자까지다', (_, key, max) => {
  expect(['', '가'.repeat(max), '가'.repeat(max + 1)].map(text => ok({ [key]: text }))).toEqual([true, true, false]);
});
it('[BR-7] 링크는 비워도 되고, 적었으면 주소여야 한다', () => {
  expect(['', 'youtu.be/abc', '노래', 'javascript:alert(1)'].map(link => ok({ link }))).toEqual([true, true, false, false]);
});

it('[BR-5] 나중에 넣은 곡이 먼저 온다', async () => {
  await saveSong('c1', 'u1', 'a', { ...input, period: ' 여름 ', memo: ' ', link: 'youtu.be/abc' });
  setClock('2026-12-28 12:01');
  await saveSong('c1', 'u2', 'b', { ...input, title: '비밀번호 486', artist: '윤하' });
  await saveSong('c2', 'x', 'c', input);
  expect(list()).toMatchObject([{ id: 'b', addedBy: 'u2', link: null }, { id: 'a', addedBy: 'u1', period: '여름', memo: null, link: 'https://youtu.be/abc' }]);
  expect(await getPlaylistSummary('c1')).toEqual({ count: 2, latest: '비밀번호 486 · 윤하' });
});

it('[BR-6] 상대가 넣은 곡도 고치고 지운다. 넣은 사람은 바뀌지 않는다', async () => {
  await saveSong('c1', 'u2', 'a', input);
  await saveSong('c1', 'u1', 'a', { ...input, title: '밤 편지' }, ['title']);
  expect(stored('playlistSongs/a')).toMatchObject({ title: '밤 편지', addedBy: 'u2' });
  await deleteSong('a');
  expect(storedUnder('playlistSongs/')).toHaveLength(0);
});

it('[regression] [BR-6] 고치는 사이 상대가 고친 다른 칸은 그대로 두고, 지운 노래는 다시 만들지 않는다', async () => {
  await saveSong('c1', 'u1', 'a', input);
  await saveSong('c1', 'u2', 'a', { ...input, memo: '첫 드라이브' }, ['memo']);
  await saveSong('c1', 'u1', 'a', { ...input, title: '밤 편지' }, ['title']);
  expect(stored('playlistSongs/a')).toMatchObject({ title: '밤 편지', memo: '첫 드라이브' });
  await deleteSong('a');
  await expect(saveSong('c1', 'u1', 'a', { ...input, title: '밤편지' }, ['title'])).rejects.toMatchObject({ reason: 'gone' });
  expect(storedUnder('playlistSongs/')).toHaveLength(0);
});

it('[BR-8] 링크가 있으면 그 링크, 없으면 유튜브에서 찾는 주소를 연다', () => {
  const song = { title: '밤편지 & 봄', artist: '아이유', link: null } as Song;
  expect(listenAt(song)).toBe(`https://www.youtube.com/results?search_query=${encodeURIComponent('밤편지 & 봄 아이유')}`);
  expect(listenAt({ ...song, link: 'https://youtu.be/abc' })).toBe('https://youtu.be/abc');
});
