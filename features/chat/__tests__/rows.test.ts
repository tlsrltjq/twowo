import type { Message } from '../index';
import { buildRows, dayLabel } from '../rows';

jest.mock('firebase/firestore', () => require('../../../__mocks__/firebase'));
jest.mock('../../../core/config/firebase', () => ({ db: {} }));

/** 한국 시각으로 보낸 말. 최신순으로 넣는다. */
const said = (id: string, senderId: string, kst: string | null, extra: Partial<Message> = {}): Message =>
  ({ id, senderId, text: id, hearts: [], createdAt: kst === null ? null : new Date(`${kst.replace(' ', 'T')}+09:00`), ...extra });
const AROUND = { me: 'u1', today: '2026-12-29', readUpTo: null, whole: false };
const build = (messages: Message[], around: Partial<typeof AROUND> | { readUpTo: Date } = {}) => buildRows(messages, { ...AROUND, ...around });

describe('[BR-8] 날짜 한 줄', () => {
  it.each([
    ['2026-12-29', '오늘'], ['2026-12-28', '어제'], ['2026-03-10', '3월 10일'], ['2025-12-29', '2025년 12월 29일'],
  ])('%s → %s', (ymd, label) => expect(dayLabel(ymd, '2026-12-29')).toBe(label));

  it('해가 바뀐 첫날에도 전날은 "어제"다', () => expect(dayLabel('2026-12-31', '2027-01-01')).toBe('어제'));

  it('날이 바뀐 첫 말 위에만 두고, 하루는 한국 시각으로 센다', () => {
    const rows = build([said('c', 'u1', '2026-12-29 00:01:00'), said('b', 'u1', '2026-12-28 23:59:00'), said('a', 'u2', '2026-12-28 09:00:00')]);
    expect(rows.map(r => r.day)).toEqual(['오늘', null, '어제']);
  });

  it('더 불러올 것이 없으면 맨 위에 대화를 시작한 날을 적는다', () => {
    const start = (kst: string) => build([said('a', 'u1', kst)], { whole: true } as never)[0]!.day;
    expect(start('2026-12-29 10:00:00')).toBe('오늘 대화를 시작했어요');
    expect(start('2026-12-28 10:00:00')).toBe('어제 대화를 시작했어요');
    expect(start('2026-01-20 10:00:00')).toBe('1월 20일에 대화를 시작했어요');
  });
});

describe('[BR-15] 묶음', () => {
  const ends = (messages: Message[]) => build(messages).map(r => `${r.first ? '[' : ''}${r.message.id}${r.last ? ']' : ''}`);

  it('같은 사람이 5분 안에 이어 보낸 말을 붙인다', () => {
    expect(ends([said('c', 'u1', '2026-12-29 10:07:00'), said('b', 'u1', '2026-12-29 10:04:59'), said('a', 'u1', '2026-12-29 10:00:00')])).toEqual(['c]', 'b', '[a']);
    expect(ends([said('b', 'u1', '2026-12-29 10:05:00'), said('a', 'u1', '2026-12-29 10:00:00')])).toEqual(['[b]', '[a]']);
  });

  it('사람이 바뀌거나 날이 바뀌면 끊는다', () => {
    expect(ends([said('b', 'u2', '2026-12-29 10:01:00'), said('a', 'u1', '2026-12-29 10:00:00')])).toEqual(['[b]', '[a]']);
    expect(ends([said('b', 'u1', '2026-12-29 00:00:30'), said('a', 'u1', '2026-12-28 23:59:30')])).toEqual(['[b]', '[a]']);
  });
});

describe('[BR-11] 읽음', () => {
  const list = [said('c', 'u2', '2026-12-29 10:10:00'), said('b', 'u1', '2026-12-29 10:05:00'), said('a', 'u1', '2026-12-29 09:00:00')];
  const read = (messages: Message[], at: string) => build(messages, { readUpTo: new Date(`${at.replace(' ', 'T')}+09:00`) }).filter(r => r.read).map(r => r.message.id);

  it('상대가 읽은 데까지 갔을 때만 내 마지막 말에 붙인다', () => {
    expect(read(list, '2026-12-29 10:05:00')).toEqual(['b']);
    expect(read(list, '2026-12-29 10:04:59')).toEqual([]); // 앞의 말만 읽었으면 붙이지 않는다
    expect(build(list).some(r => r.read)).toBe(false);
  });

  it('보내는 중인 말에는 붙이지 않는다', () => {
    expect(read([said('d', 'u1', '2026-12-29 10:04:00', { pending: true }), ...list], '2026-12-29 10:30:00')).toEqual([]);
  });
});
