import '../../test-utils/mocks';

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { hideAsync } from 'expo-splash-screen';
import { readdirSync } from 'fs';
import { join } from 'path';

import RootLayout from '../../app/_layout';
import AuthLayout from '../../app/(auth)/_layout';
import NotFoundScreen from '../../app/+not-found';
import { screenTouched } from '../../core/export/exportFile';
import { useAuthStore } from '../../core/stores/auth.store';
import { useDeviceStore } from '../../core/stores/device.store';
import { resetApp, restoreApp, router } from '../../test-utils/app';

jest.mock('expo-font', () => ({ useFonts: () => [true] }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('../../components/Reminders', () => ({ Reminders: () => null }));
jest.mock('../../core/auth/session', () => ({ watchAuthSession: () => () => {} }));
jest.mock('../../core/export/exportFile', () => ({ deleteUnfinishedExport: jest.fn(), screenTouched: jest.fn() }));

const APP = join(__dirname, '../../app');
/** app 폴더의 화면 이름. 묶음(괄호 폴더)은 자기 _layout 이 맡으므로 이름 하나로 친다. */
const files = (dir = ''): string[] => readdirSync(join(APP, dir), { withFileTypes: true }).flatMap(entry => {
  const name = dir ? `${dir}/${entry.name}` : entry.name;
  if (entry.isDirectory()) return entry.name.startsWith('(') ? [name] : files(name);
  return entry.name.endsWith('.tsx') && entry.name !== '_layout.tsx' ? [name.replace('.tsx', '')] : [];
});
const opened = () => screen.queryAllByText(/^화면 /).map(node => (node.props.children as string).slice(3));
const signedIn = { user: { uid: 'u1' } as never, coupleId: null, loading: false };

const PLACES: [string, Partial<ReturnType<typeof useAuthStore.getState>>, string[], string[]][] = [
  ['확인하는 중', { loading: true }, ['index'], []],
  ['로그인 전', { user: null, coupleId: null }, ['(auth)'], ['welcome', 'signup', 'login', 'reset']],
  ['로그인하고 확인하는 중', { ...signedIn, loading: true, signingIn: true }, ['(auth)'], ['welcome', 'signup', 'login', 'reset']],
  ['지우다 만 계정', { ...signedIn, accountDeletionPending: true }, ['settings/delete-account'], []],
  ['이름을 적기 전', { ...signedIn, needsName: true }, ['(auth)', 'settings/delete-account'], ['profile']],
  ['연결하기 전', signedIn, ['(auth)', 'settings/delete-account'], ['couple-connect']],
  ['사귄 날', { ...signedIn, coupleId: 'c1', setup: 'since' }, ['(auth)', 'settings/delete-account'], ['since']],
  ['커버 사진', { ...signedIn, coupleId: 'c1', setup: 'cover' }, ['(auth)', 'settings/delete-account'], ['cover']],
  ['끊긴 뒤', { ...signedIn, ended: { coupleId: 'c1', by: 'u2' } }, ['(auth)', 'settings/delete-account'], ['disconnected', 'couple-connect']],
];

beforeEach(() => { resetApp(); useDeviceStore.setState({ ready: true }); });
afterEach(restoreApp);

it.each(PLACES)('[BR-TB3] %s: 들어갈 수 있는 화면이 정해져 있다', async (_name, state, root, start) => {
  useAuthStore.setState(state);
  const view = await render(<RootLayout />);
  expect(opened()).toEqual([...root, 'legal/[slug]', '+not-found']);
  await view.unmount();
  await render(<AuthLayout />);
  expect(opened()).toEqual(start);
});

it('[BR-TB3] 이어진 뒤에는 시작 흐름을 뺀 모든 화면이 열리고, 첫 화면은 탭이다', async () => {
  await render(<RootLayout />);
  expect(opened()[0]).toBe('(tabs)');
  expect(opened().sort()).toEqual(files().filter(name => name !== 'index' && name !== '(auth)').sort());
});

it('[BR-TB3] 앱에 없는 주소로 열리면 우리말로 알리고, 돌아갈 곳이 없으면 지금 상태의 첫 화면으로 간다', async () => {
  useAuthStore.setState({ ...signedIn, coupleId: 'c1' });
  await render(<NotFoundScreen />);
  expect(screen.getByText('앱에 없는 화면이에요')).toBeTruthy();
  router.canGoBack.mockReturnValueOnce(false);
  await fireEvent.press(screen.getByRole('button', { name: '돌아가기' }));
  expect(router.replace).toHaveBeenCalledWith('/(tabs)');
  router.canGoBack.mockReturnValueOnce(true);
  await fireEvent.press(screen.getByRole('button', { name: '돌아가기' }));
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('[record-export BR-5] 어느 화면이든 눌리면 알린다. 공유 창이 답 없이 닫힌 것을 그것으로 안다', async () => {
  await render(<RootLayout />);
  await fireEvent(screen.getByText('화면 (tabs)'), 'touchStart');
  expect(screenTouched).toHaveBeenCalledTimes(1);
});

it('저장해 둔 설정을 읽기 전에는 그리지 않는다', async () => {
  useDeviceStore.setState({ ready: false });
  await render(<RootLayout />);
  expect(opened()).toEqual([]);
});

it('[BR-TB3] 갈 곳을 알게 되면 시작 그림을 내린다', async () => {
  useAuthStore.setState({ loading: true });
  await render(<RootLayout />);
  expect(hideAsync).not.toHaveBeenCalled();
  await act(async () => { useAuthStore.setState({ ...signedIn, coupleId: 'c1' }); });
  expect(hideAsync).toHaveBeenCalledTimes(1);
});
