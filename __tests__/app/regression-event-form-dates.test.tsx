/**
 * [regression] 일정 추가·수정 날짜 — 결함 10(날짜가 하루 밀림), 20(저장 직후 중복 저장)
 */
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import EditEventScreen from '../../app/event/edit/[id]';
import NewEventScreen from '../../app/event/new';

const mockCreate = jest.fn();
const mockUpdate = jest.fn();
let mockPicked = new Date(2026, 11, 30, 0, 0, 0); // 날짜 선택기는 기기 시간대의 날짜를 돌려준다
let mockStored = new Date('2026-12-30T00:00:00Z');

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'e1' }),
}));
jest.mock('../../core/calendar', () => ({
  createEvent: (...a: unknown[]) => mockCreate(...a),
  updateEvent: (...a: unknown[]) => mockUpdate(...a),
}));
jest.mock('../../core/config/firebase', () => ({ db: {} }));
jest.mock('firebase/firestore', () => ({ doc: () => ({}) }));
jest.mock('../../core/firestore-hooks', () => {
  const cache: { data?: unknown } = {};
  return {
    useFirestoreDoc: () => {
      cache.data ??= { title: '전시회', type: 'general', date: { toDate: () => mockStored } };
      return { loading: false, data: cache.data };
    },
  };
});
jest.mock('../../core/stores/auth.store', () => ({ useAuthStore: () => ({ coupleId: 'c1', user: { uid: 'u1' } }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: { children: ReactNode }) => children }));
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: (p: { onChange: (e: unknown, d: Date) => void }) => <Pressable testID="picker" onPress={() => p.onChange({}, mockPicked)} />,
  };
});

const DO_NOT_FAKE = [
  'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
  'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
  'setTimeout', 'clearTimeout',
] as const;
const setNow = (iso: string) => jest.useFakeTimers({ now: new Date(iso), doNotFake: [...DO_NOT_FAKE] });
const savedDay = (fn: jest.Mock, arg: number) => (fn.mock.calls[0]![arg] as { date: Date }).date.toISOString();

beforeEach(() => {
  mockCreate.mockReset().mockResolvedValue('new-id');
  mockUpdate.mockReset().mockResolvedValue(undefined);
  mockPicked = new Date(2026, 11, 30, 0, 0, 0);
  mockStored = new Date('2026-12-30T00:00:00Z');
});
afterEach(() => { jest.useRealTimers(); });

describe('[regression] 새 일정 날짜', () => {
  it('새벽에 열어도 기본 날짜는 오늘(KST)이다', async () => {
    setNow('2026-12-27T20:00:00Z'); // KST 12/28 05:00
    const screen = await render(<NewEventScreen />);
    expect(screen.getByText('2026년 12월 28일')).toBeTruthy();
  });

  it('선택기에서 고른 날짜 그대로 저장한다', async () => {
    setNow('2026-12-28T03:00:00Z');
    const screen = await render(<NewEventScreen />);
    await fireEvent.changeText(screen.getByTestId('input-event-title'), '저녁');
    await fireEvent.press(screen.getByTestId('input-event-date'));
    await fireEvent.press(screen.getByTestId('picker'));
    expect(screen.getByText('2026년 12월 30일')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('btn-event-save'));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(savedDay(mockCreate, 0)).toBe('2026-12-30T00:00:00.000Z');
  });

  it('저장한 뒤 화면이 닫히기 전에 다시 눌러도 한 번만 저장한다', async () => {
    setNow('2026-12-28T03:00:00Z');
    const screen = await render(<NewEventScreen />);
    await fireEvent.changeText(screen.getByTestId('input-event-title'), '저녁');
    await fireEvent.press(screen.getByTestId('btn-event-save'));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    await fireEvent.press(screen.getByTestId('btn-event-save'));
    await fireEvent.press(screen.getByTestId('btn-event-save-bottom'));
    await new Promise(r => setTimeout(r, 50));
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });
});

describe('[regression] 일정 수정 날짜', () => {
  it('저장된 날을 그대로 보여 주고, 고른 날짜 그대로 저장한다', async () => {
    mockPicked = new Date(2026, 11, 31, 0, 0, 0);
    const screen = await render(<EditEventScreen />);
    await fireEvent.press(await screen.findByText('2026년 12월 30일'));
    await fireEvent.press(screen.getByTestId('picker'));
    expect(screen.getByText('2026년 12월 31일')).toBeTruthy();
    await fireEvent.press(screen.getByText('저장'));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(savedDay(mockUpdate, 1)).toBe('2026-12-31T00:00:00.000Z');
  });
});
