/** 화면 테스트의 도우미: 메모리 Firestore, 라우터, 시계, 두 사람(민서 u1 · 지우 u2). ./mocks 를 먼저 불러온 뒤에 쓴다. */
import { act, render, screen } from '@testing-library/react-native';
import { ReactElement } from 'react';
import { AppState } from 'react-native';

import { MembersProvider } from '../core/members';
import { useAuthStore } from '../core/stores/auth.store';
import { useDeviceStore } from '../core/stores/device.store';
import { MealUploadsProvider } from '../features/daily-food/useMealUploads';
import { mockCover, mockFocus, mockLeave, mockNet, mockPickers, mockStack, mockTab } from './mocks';

const fake = require('../__mocks__/firebase');
export const seed: (path: string, data: Record<string, unknown>) => void = fake.seedMockDb;
export const stored = (path: string): Record<string, unknown> | undefined => fake.getMockDb().get(path);
export const storedUnder = (prefix: string): [string, Record<string, unknown>][] => [...fake.getMockDb()].filter(([path]: [string]) => path.startsWith(prefix));
/** 상대가 문서를 지운 것처럼 지우고 구독에 알린다 */
export const erase = (path: string) => act(async () => { await fake.deleteDoc(fake.doc({}, path)); });
export const router: Record<'push' | 'back' | 'navigate' | 'replace' | 'dismiss' | 'canGoBack', jest.Mock> = require('expo-router').router;
export const setParams = (params: Record<string, string>) => { require('expo-router').useLocalSearchParams.mockReturnValue(params); };
/** above 는 탭들 위에 차례로 쌓인 화면의 이름 */
export const setPath = (path: string, above: string[] = []) => { require('expo-router').usePathname.mockReturnValue(path); mockStack.names = ['(tabs)', ...above]; };
/** 지금 있는 경로 조각. 앱을 막 열어 어디로 갈지 정하는 중이면 빈 배열이다. */
export const setSegments = (segments: string[]) => { require('expo-router').useSegments.mockReturnValue(segments); };

const { onSnapshot, setDoc, updateDoc, getDocsFromServer, runTransaction } = fake;
const normal = {
  onSnapshot: onSnapshot.getMockImplementation(), setDoc: setDoc.getMockImplementation(), updateDoc: updateDoc.getMockImplementation(), getDocsFromServer: getDocsFromServer.getMockImplementation(),
};
/** match 에 걸리는 경로의 구독만 실패시킨다. 돌려받은 함수로 되돌린다. */
export function failReads(match: string): () => void {
  onSnapshot.mockImplementation((ref: { path?: string; __collection?: string }, ...args: unknown[]) => {
    if (!(ref.path ?? ref.__collection ?? '').includes(match)) return normal.onSnapshot(ref, ...args);
    const [, fail] = args.filter(a => typeof a === 'function') as ((e: Error) => void)[];
    fail?.(new Error(`읽기 실패: ${match}`));
    return () => {};
  });
  return () => { onSnapshot.mockImplementation(normal.onSnapshot); };
}
/** match 로 거르거나 경로에 match 가 든 구독이 아직 답하지 않은 상태로 둔다. 돌려받은 함수를 부르면 답한다. */
export function holdReads(match: string): () => Promise<void> {
  const waiting: (() => void)[] = [];
  onSnapshot.mockImplementation((ref: { path?: string; __collection?: string; __filters?: unknown[] }, ...args: unknown[]) => {
    const held = (ref.path ?? ref.__collection ?? '').includes(match) || ref.__filters?.some(f => Array.isArray(f) && f[0] === match);
    if (!held) return normal.onSnapshot(ref, ...args);
    let stop: (() => void) | null = () => {};
    waiting.push(() => { if (stop) stop = normal.onSnapshot(ref, ...args); });
    return () => { stop?.(); stop = null; };
  });
  return () => act(async () => { onSnapshot.mockImplementation(normal.onSnapshot); waiting.forEach(answer => answer()); });
}
/** 다음 저장 하나를 실패시킨다. 이미 있는 문서를 고치는 저장은 'update' */
export const failNextWrite = (kind: 'set' | 'update' = 'set') => { (kind === 'set' ? setDoc : updateDoc).mockImplementationOnce(async () => { throw new Error('저장 실패'); }); };
/** 다음 트랜잭션 하나는 끊겨서 끝나지 않는다. 돌려받은 함수를 부르면 SDK 가 스스로 다시 해 보는 것처럼 처음부터 한 번 더 한다. */
export function retryLater(): () => Promise<void> {
  const real = runTransaction.getMockImplementation();
  let again = async () => {};
  runTransaction.mockImplementationOnce((...args: unknown[]) => new Promise((resolve, reject) => { again = () => real(...args).then(resolve, reject); }));
  return () => act(() => again());
}
/** 나눠 읽기를 실패시킨다. 돌려받은 함수로 되돌린다. */
export function failPages(): () => void {
  getDocsFromServer.mockImplementation(async () => { throw new Error('읽기 실패'); });
  return () => { getDocsFromServer.mockImplementation(normal.getDocsFromServer); };
}

/** 떠 있는 날짜·시간 선택기에서 고른다. 기기 시간대의 연·월·일·시·분을 준다. */
export const pickOn = (testID: string, ...parts: [number, number, number, number?, number?]) => act(async () => {
  const [y, m, d, h = 0, min = 0] = parts;
  mockPickers.get(testID)!.pick(new Date(y, m - 1, d, h, min));
});
/** 뒤로 가려 한다. 화면이 막으면 그 화면의 확인이 뜬다. 막았는지 돌려준다. */
export const tryToLeave = async (): Promise<boolean> => {
  if (mockLeave.blocked) await act(async () => { mockLeave.tell({ data: { action: 'leave' } }); });
  return !mockLeave.blocked;
};
export const left = () => mockLeave.dispatch.mock.calls.length > 0;
/** 탭 단추를 누른 것으로 쳤는지 */
export const tabPressed = () => mockTab.onPress.mock.calls.length > 0;

const REAL_TIME = [
  'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
  'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
] as const;
let appState: ((s: string) => void)[] = [];

/** 한국 시각으로 시계를 맞춘다. 예: setClock('2026-12-28 21:00') */
export function setClock(kst: string) {
  const now = new Date(`${kst.replace(' ', 'T')}:00+09:00`);
  if (jest.isMockFunction(setTimeout) || 'clock' in setTimeout) { jest.setSystemTime(now); return; }
  jest.useFakeTimers({ now, doNotFake: [...REAL_TIME] });
}
/**
 * 잇달아 이어지는 비동기 일(권한 확인 → 예약 …)이 끝나기를 기다린다.
 * waitFor 에 async 함수를 주지 않는다. 시계를 세운 테스트에서는 act 가 겹쳐, 다음 테스트의 화면이 그려지지 않는다.
 */
export const settle = () => act(async () => { await new Promise(done => { setImmediate(done); }); });
/** 시계를 ms 만큼 돌린다. 끊겨서 다시 읽기(steadily, 모두 2초)가 끝나기를 기다릴 때 쓴다. */
export const pass = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
/** 앱을 다시 앞으로 가져온다 */
export const comeBack = () => act(async () => { appState.forEach(tell => tell('active')); });
/** 이 화면 위에 다른 화면이 열린다. refocus() 로 돌아온다. */
export const cover = () => { mockCover.on = true; };
/** 다른 화면에 갔다가 이 화면으로 돌아온다 */
export const refocus = () => act(async () => { mockCover.on = false; mockFocus.forEach(run => run()); });
export const setOnline = (online: boolean) => act(async () => {
  fake.setMockOffline(!online); mockNet.online = online;
  if (online) fake.setMockCold(null);
  mockNet.listeners.forEach(tell => tell({ isInternetReachable: online }));
});
/** 인터넷 없이 앱을 켠다. renderApp 앞에 부른다. cached 는 이 기기에 남아 있는 문서의 경로. setOnline(true) 로 이어진다. */
export const startOffline = (...cached: string[]) => { fake.setMockCold(cached); fake.setMockOffline(true); mockNet.online = false; };
/** 뒤의 저장을 서버가 답하지 않는 상태로 둔다. 이 기기에는 바로 보인다. */
export const holdWrites = (on = true) => { fake.setMockHolding(on); };
/** 기다리던 저장을 서버가 받아들이거나 거절한다 */
export const answerWrites = async (accepted: boolean) => { await act(async () => { fake.answerMockWrites(accepted); }); await settle(); };
/** 화면에 뜬 확인 창의 버튼을 누른다 */
export const answerAlert = (alert: jest.SpyInstance, label: string) => act(async () => {
  const buttons = alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];
  buttons.find(b => b.text === label)!.onPress?.();
});

const TOUCH = { stopPropagation: () => {}, preventDefault: () => {}, nativeEvent: {} };
type Element = ReturnType<typeof screen.getByTestId>;
/**
 * 바깥 스크롤이 첫 누름을 가져가 자판만 내리는지. ScrollView 는 keyboardShouldPersistTaps 를 정하지 않으면 자판이 떠 있는 동안 그렇게 한다.
 * 시트는 따로 뜬 창이어도 React 에서는 스크롤 안에 있어 함께 가로채인다. 글 칸이 있으면 자판이 떠 있는 것으로 본다.
 */
function takenByScroll(target: Element): boolean {
  if (screen.container.queryAll(e => e.type === 'TextInput').length === 0) return false;
  for (let at = target.parent; at; at = at.parent) {
    if (at.type === 'RCTScrollView' && !['handled', 'always'].includes(at.props.keyboardShouldPersistTaps)) return true;
  }
  return false;
}
/**
 * 손가락처럼 누른다. times 가 2면 화면이 다시 그려지기 전에 두 번 누른다.
 * fireEvent.press 는 막아 둔 줄이어도 위쪽 컴포넌트의 onPress 를 찾아 부르므로, 막힘을 볼 때는 이것을 쓴다.
 */
const press = (testID: string, times: number, includeHiddenElements: boolean) => act(async () => {
  const target = screen.getByTestId(testID, { includeHiddenElements });
  if (takenByScroll(target)) return;
  const { onClick } = target.props as { onClick?: (e: unknown) => void };
  for (let i = 0; i < times; i++) onClick?.(TOUCH);
});
export const tap = (testID: string, times = 1) => press(testID, times, false);
/** 시트의 바깥을 누른다. 올라오는 중인 배경은 아직 투명해서 따로 찾는다. */
export const tapOutside = (sheet: string) => press(`${sheet}-backdrop`, 1, true);

/** 앞 테스트의 흔적을 지우고 두 사람을 연결해 둔다 */
export function resetApp(couple: Record<string, unknown> = {}) {
  jest.clearAllMocks();
  fake.resetMockDb();
  onSnapshot.mockImplementation(normal.onSnapshot); setDoc.mockImplementation(normal.setDoc); updateDoc.mockImplementation(normal.updateDoc); getDocsFromServer.mockImplementation(normal.getDocsFromServer);
  fake.setMockOffline(false); mockNet.online = true; mockNet.listeners.clear();
  setParams({}); setPath('/'); setSegments(['(tabs)']); mockLeave.blocked = false; mockCover.on = false; mockPickers.clear();
  appState = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_event: string, tell: (s: string) => void) => {
    appState.push(tell);
    return { remove: () => { appState = appState.filter(x => x !== tell); } };
  }) as never);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  router.canGoBack.mockReturnValue(true);
  useAuthStore.setState({
    user: { uid: 'u1', email: 'me@example.com' } as never, coupleId: 'c1', loading: false, accountDeletionPending: false,
    ended: null, needsName: false, setup: null, signingIn: false, waitingForNetwork: false,
  });
  useDeviceStore.setState({ accentId: 'orange', mode: 'system', eventReminder: { on: true, at: '21:00' }, todoReminder: { on: false, at: '20:00' } });
  seed('couples/c1', {
    memberIds: ['u1', 'u2'], status: 'active', createdAt: new Date('2026-01-20T03:00:00Z'), anniversaryDate: new Date('2026-01-15T00:00:00Z'),
    coverPhoto: { ref: 'fsphoto:c1/cover', thumb: 'data:image/jpeg;base64,Q09WRVI=', by: 'u2' }, ...couple,
  });
  seed('users/u1', { displayName: '민서', photo: null });
  seed('users/u2', { displayName: '지우', photo: null });
}
export const restoreApp = () => { jest.useRealTimers(); jest.restoreAllMocks(); };

export const renderApp = (screen: ReactElement) => render(<MembersProvider><MealUploadsProvider>{screen}</MealUploadsProvider></MembersProvider>);
