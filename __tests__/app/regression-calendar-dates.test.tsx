/**
 * [regression] 캘린더 날짜 — 결함 2(말일·토요일 누락), 10(UTC·로컬 혼용), 29(한국 밖 시간대)
 *
 * 하루의 기준은 어디서나 KST 다(ADR-009). 종일 일정은 고른 날의 UTC 00:00(= KST 09:00)으로 저장된다.
 */
import { act, fireEvent, render } from '@testing-library/react-native';

import CalendarScreen from '../../app/(tabs)/calendar';

type Range = { from: Date; to: Date };
const mockRanges: Range[] = [];
let mockEvents: { id: string; title: string; type: string; date: Date; photoIds: string[]; createdBy: string }[] = [];

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('../../core/memory', () => ({
  useCalendarEvents: (_coupleId: string, range: Range) => {
    mockRanges.push(range);
    return { events: mockEvents, loading: false };
  },
  useCalendarEventsByType: () => ({ events: [], loading: false }),
  useEventThumbnails:      () => ({}),
  usePhotoEvents:          () => ({ events: [], loading: false }),
}));
jest.mock('../../core/couple', () => ({ subscribeCouple: () => () => {} }));
jest.mock('../../core/couple/usePartnerProfile', () => ({ usePartnerProfile: () => ({ partnerName: '지우' }) }));
jest.mock('../../core/config/firebase', () => ({ db: {} }));
jest.mock('firebase/firestore', () => require('../../__mocks__/firebase'));
jest.mock('../../core/stores/auth.store', () => ({ useAuthStore: () => ({ coupleId: 'c1', user: { uid: 'u1' } }) }));

const FAKE_ONLY_DATE = {
  doNotFake: [
    'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
    'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
    'setTimeout', 'clearTimeout',
  ] as const,
};
const setNow = (iso: string) =>
  jest.useFakeTimers({ now: new Date(iso), doNotFake: [...FAKE_ONLY_DATE.doNotFake] });

const allDay = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const event = (id: string, ymd: string) => ({ id, title: `일정 ${ymd}`, type: 'general', date: allDay(ymd), photoIds: [], createdBy: 'u1' });
const lastRange = () => mockRanges[mockRanges.length - 1]!;
const covers = (r: Range, at: Date) => r.from <= at && at <= r.to;

beforeEach(() => { mockRanges.length = 0; mockEvents = []; });
afterEach(() => { jest.useRealTimers(); });

describe('[regression] 캘린더 조회 범위', () => {
  it('월 보기는 말일 일정까지 조회한다', async () => {
    setNow('2026-12-28T03:00:00Z'); // KST 12/28 12:00
    await render(<CalendarScreen />);
    expect(covers(lastRange(), allDay('2026-12-01'))).toBe(true);
    expect(covers(lastRange(), allDay('2026-12-31'))).toBe(true);
    expect(covers(lastRange(), new Date('2026-12-31T14:30:00Z'))).toBe(true); // 말일 밤 11시 반
    expect(covers(lastRange(), new Date('2026-11-30T14:59:00Z'))).toBe(false);
    expect(covers(lastRange(), new Date('2026-12-31T15:00:00Z'))).toBe(false); // KST 1/1 0시
  });

  it('주 보기는 토요일 일정까지 조회한다', async () => {
    setNow('2026-12-28T03:00:00Z'); // 월요일
    const screen = await render(<CalendarScreen />);
    await fireEvent.press(screen.getByText('주'));
    expect(covers(lastRange(), allDay('2026-12-27'))).toBe(true);
    expect(covers(lastRange(), allDay('2027-01-02'))).toBe(true);
    expect(covers(lastRange(), allDay('2027-01-03'))).toBe(false);
  });
});

describe('[regression] 캘린더 날짜 기준', () => {
  it('새벽에 열어도 오늘(KST)이 선택돼 있다', async () => {
    setNow('2026-12-27T20:00:00Z'); // KST 12/28 05:00
    mockEvents = [event('a', '2026-12-27'), event('b', '2026-12-28')];
    const screen = await render(<CalendarScreen />);
    expect(screen.queryByText('일정 2026-12-28')).toBeTruthy();
    expect(screen.queryByText('일정 2026-12-27')).toBeNull();
  });

  it('주 이동은 앞뒤로 정확히 7일이다', async () => {
    setNow('2026-12-27T03:00:00Z'); // 일요일
    const screen = await render(<CalendarScreen />);
    await fireEvent.press(screen.getByText('주'));
    const start = lastRange().from.getTime();
    await fireEvent.press(screen.getByLabelText('다음 주'));
    expect((lastRange().from.getTime() - start) / 86400000).toBe(7);
    await fireEvent.press(screen.getByLabelText('이전 주'));
    await fireEvent.press(screen.getByLabelText('이전 주'));
    expect((lastRange().from.getTime() - start) / 86400000).toBe(-7);
  });

  it('주 목록은 일정을 저장한 날(KST) 아래에 둔다', async () => {
    setNow('2026-12-28T03:00:00Z');
    mockEvents = [event('a', '2026-12-30')];
    const screen = await render(<CalendarScreen />);
    await act(async () => { fireEvent.press(screen.getByText('주')); });
    const texts = screen.root!.queryAll(n => n.type === 'Text').map(n => n.children.join(''));
    const dayIdx = texts.indexOf('12.30');
    const nextIdx = texts.indexOf('12.31');
    const eventIdx = texts.indexOf('일정 2026-12-30');
    expect(dayIdx).toBeGreaterThan(-1);
    expect(eventIdx).toBeGreaterThan(dayIdx);
    expect(eventIdx).toBeLessThan(nextIdx);
  });
});
