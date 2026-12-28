/**
 * [regression] 자정 넘김 — 결함 3
 * 앱을 켜 둔 채 날이 바뀌면 컨디션 입력 폼과 수정 링크가 모두 사라지던 문제.
 */
import { act, render } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { resetMockDb, seedMockDb } from '../../__mocks__/firebase';
import HomeScreen from '../../app/(tabs)/index';
import MoodScreen from '../../features/mood-share/MoodScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('firebase/firestore', () => require('../../__mocks__/firebase'));
jest.mock('../../core/config/firebase', () => ({ db: {} }));
jest.mock('../../core/notifications', () => ({ scheduleMoodReminderIfNeeded: jest.fn(async () => {}) }));
jest.mock('../../core/couple', () => {
  const couple = { memberIds: ['u1', 'u2'], createdAt: new Date('2026-12-01T03:00:00Z') };
  return {
    subscribeCouple: (_id: string, cb: (c: unknown) => void) => { cb(couple); return () => {}; },
  };
});
jest.mock('../../core/couple/usePartnerProfile', () => ({ usePartnerProfile: () => ({ partnerUid: 'u2', partnerName: '지우' }) }));
const mockSubscribeEvents = jest.fn((..._a: unknown[]) => () => {});
jest.mock('../../core/calendar', () => ({ subscribeEvents: (...a: unknown[]) => mockSubscribeEvents(...a) }));
jest.mock('../../core/stores/auth.store', () => {
  const state = { coupleId: 'c1', user: { uid: 'u1' } };
  return { useAuthStore: () => state };
});

const DO_NOT_FAKE = [
  'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
  'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
] as const;

let appStateListeners: ((s: string) => void)[] = [];
const comeBack = () => act(async () => { appStateListeners.forEach(l => l('active')); });

const mood = (uid: string, date: string) => ({
  coupleId: 'c1', userId: uid, date, energy: 4, mood: 'good', canMeet: true, memo: null,
  createdAt: new Date(), updatedAt: new Date(),
});

beforeEach(() => {
  resetMockDb();
  mockSubscribeEvents.mockClear();
  appStateListeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_e: string, l: (s: string) => void) => {
    appStateListeners.push(l);
    return { remove: () => { appStateListeners = appStateListeners.filter(x => x !== l); } };
  }) as never);
  jest.useFakeTimers({ now: new Date('2026-12-28T14:00:00Z'), doNotFake: [...DO_NOT_FAKE] }); // KST 23시
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

describe('[regression] 앱을 켜 둔 채 자정이 지남', () => {
  it('컨디션 화면은 다시 앞으로 올 때 새 날의 입력 폼을 보여 준다', async () => {
    seedMockDb('moodChecks/c1_u1_2026-12-28', mood('u1', '2026-12-28'));
    const screen = await render(<MoodScreen />);
    expect(await screen.findByText('수정')).toBeTruthy();
    expect(screen.queryByTestId('btn-mood-save')).toBeNull();

    jest.setSystemTime(new Date('2026-12-28T22:00:00Z')); // KST 다음 날 07시
    await comeBack();
    expect(await screen.findByTestId('btn-mood-save')).toBeTruthy();
    expect(screen.queryByText('수정')).toBeNull();
  });

  it('컨디션 화면은 켜 둔 채 자정을 넘겨도 새 날로 바뀐다', async () => {
    seedMockDb('moodChecks/c1_u1_2026-12-28', mood('u1', '2026-12-28'));
    const screen = await render(<MoodScreen />);
    expect(await screen.findByText('수정')).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(61 * 60 * 1000); });
    expect(await screen.findByTestId('btn-mood-save')).toBeTruthy();
  });

  it('홈은 날짜와 컨디션, 일정 범위를 새 날로 다시 잡는다', async () => {
    seedMockDb('moodChecks/c1_u1_2026-12-28', mood('u1', '2026-12-28'));
    const screen = await render(<HomeScreen />);
    expect(screen.getByText('12월 28일 월요일')).toBeTruthy();
    expect(screen.queryByText(/적기/)).toBeNull();
    const before = (mockSubscribeEvents.mock.calls.at(-1)![1] as { from: Date }).from;

    jest.setSystemTime(new Date('2026-12-28T22:00:00Z'));
    await comeBack();
    expect(screen.getByText('12월 29일 화요일')).toBeTruthy();
    expect(screen.queryAllByText(/적기/).length).toBeGreaterThan(0);
    const after = (mockSubscribeEvents.mock.calls.at(-1)![1] as { from: Date }).from;
    expect(after.getTime() - before.getTime()).toBe(24 * 60 * 60 * 1000);
  });
});
