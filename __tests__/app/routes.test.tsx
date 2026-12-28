import '../../test-utils/mocks';

import { act, render, screen } from '@testing-library/react-native';
import { hideAsync } from 'expo-splash-screen';
import { readdirSync } from 'fs';
import { join } from 'path';

import RootLayout from '../../app/_layout';
import AuthLayout from '../../app/(auth)/_layout';
import { useAuthStore } from '../../core/stores/auth.store';
import { useDeviceStore } from '../../core/stores/device.store';
import { resetApp, restoreApp } from '../../test-utils/app';

jest.mock('@sentry/react-native', () => ({ init: jest.fn(), wrap: (view: unknown) => view, reactNavigationIntegration: () => ({ registerNavigationContainer: jest.fn() }) }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), setOptions: jest.fn(), hideAsync: jest.fn() }));
jest.mock('expo-font', () => ({ useFonts: () => [true] }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('../../components/Reminders', () => ({ Reminders: () => null }));
jest.mock('../../core/auth/session', () => ({ watchAuthSession: () => () => {} }));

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
  expect(opened()).toEqual([...root, 'legal/[slug]']);
  await view.unmount();
  await render(<AuthLayout />);
  expect(opened()).toEqual(start);
});

it('[BR-TB3] 이어진 뒤에는 시작 흐름을 뺀 모든 화면이 열리고, 첫 화면은 탭이다', async () => {
  await render(<RootLayout />);
  expect(opened()[0]).toBe('(tabs)');
  expect(opened().sort()).toEqual(files().filter(name => name !== 'index' && name !== '(auth)').sort());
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
