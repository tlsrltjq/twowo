import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { useAuthStore } from '../../stores/auth.store';
import { Members, MembersProvider, useMembers } from '..';

jest.mock('firebase/firestore', () => require('../../../__mocks__/firebase'));
jest.mock('../../config/firebase', () => ({ db: {}, auth: {} }));

const { resetMockDb, seedMockDb, setMockCold, onSnapshot } = require('../../../__mocks__/firebase');
const normalSnapshot = onSnapshot.getMockImplementation();

let seen: Members;
function Probe() {
  seen = useMembers();
  return <Text>{`${seen.me.name}/${seen.partner.name}`}</Text>;
}
const show = () => render(<MembersProvider><Probe /></MembersProvider>);
/** 구독이 바로 실패한다 */
const refuse = (_ref: unknown, ...args: unknown[]) => {
  const [, fail] = args.filter(a => typeof a === 'function') as ((e: Error) => void)[];
  fail!(new Error('offline'));
  return () => {};
};

const COUPLE = { memberIds: ['u1', 'u2'], status: 'active', createdAt: new Date('2026-01-20T03:00:00Z'), anniversaryDate: new Date('2026-01-15T00:00:00Z') };

beforeEach(async () => {
  resetMockDb();
  onSnapshot.mockImplementation(normalSnapshot);
  await AsyncStorage.clear();
  useAuthStore.setState({ user: { uid: 'u1' } as never, coupleId: 'c1' });
  seedMockDb('couples/c1', COUPLE);
  seedMockDb('users/u1', { displayName: '하늘', photo: null });
  seedMockDb('users/u2', { displayName: '바다', photo: 'data:image/jpeg;base64,QUJD' });
});

it('[BR-PF3] 두 사람의 이름과 사진, 사귄 날을 준다', async () => {
  await show();
  await waitFor(() => expect(screen.getByText('하늘/바다')).toBeTruthy());
  expect(seen.partner).toEqual({ uid: 'u2', name: '바다', photo: 'data:image/jpeg;base64,QUJD', tone: 1 });
  expect(seen.me.tone).toBe(0);
  expect(seen.since).toBe('2026-01-15');
  expect(seen.loading).toBe(false);
});

it('[BR-PF3] 상대가 이름을 바꾸면 앱을 다시 켜지 않아도 바뀐다', async () => {
  await show();
  await act(async () => { seedMockDb('users/u2', { displayName: '파도', photo: null }); });
  expect(screen.getByText('하늘/파도')).toBeTruthy();
});

it('[BR-PF3] 이름을 적지 않은 상대는 "상대방"으로 부른다', async () => {
  seedMockDb('users/u2', { displayName: '  ' });
  await show();
  expect(screen.getByText('하늘/상대방')).toBeTruthy();
});

it('[BR-CV3] 켜자마자 이 기기에 남은 값으로 그리고, 서버를 읽지 못해도 이름을 잃지 않는다', async () => {
  const first = await show();
  await waitFor(async () => expect(await AsyncStorage.getItem('members:u1')).toContain('바다'));
  await first.unmount();

  onSnapshot.mockImplementation(refuse);
  await show();
  await waitFor(() => expect(screen.getByText('하늘/바다')).toBeTruthy());
  expect(seen.couple?.anniversaryDate).toEqual(COUPLE.anniversaryDate);
  expect(seen.error).toBe(false);
});

it('[regression] [BR-CV3] 인터넷 없이 켜도 남은 이름과 사진을 비우지 않고, 이어지면 새 값으로 바뀐다', async () => {
  const saved = async () => JSON.parse((await AsyncStorage.getItem('members:u1'))!).users;
  const first = await show();
  await waitFor(async () => expect((await saved()).u2.name).toBe('바다'));
  await first.unmount();

  setMockCold([]); // Firestore 는 읽지 못한 문서를 "없음(확인하지 못함)"으로 알린다
  seedMockDb('users/u2', { displayName: '파도', photo: null });
  await show();
  await waitFor(() => expect(screen.getByText('하늘/바다')).toBeTruthy());
  expect(seen.partner.photo).toBe('data:image/jpeg;base64,QUJD');
  expect(await saved()).toMatchObject({ u1: { name: '하늘' }, u2: { name: '바다' } });
  await act(async () => { setMockCold(null); });
  expect(screen.getByText('하늘/파도')).toBeTruthy();
});

it('남은 값도 서버 값도 없으면 실패를 알린다', async () => {
  onSnapshot.mockImplementation(refuse);
  await show();
  expect(seen).toMatchObject({ error: true, loading: false, couple: null });
});

it('다른 연결로 바뀌면 앞 상대의 정보를 보여 주지 않는다', async () => {
  await show();
  await act(async () => { useAuthStore.setState({ coupleId: 'c2' }); });
  expect(seen).toMatchObject({ couple: null, loading: true });
  expect(seen.partner.name).toBe('상대방');
});

it.each([
  ['사귄 날이 글자', { anniversaryDate: 'x' }, {}],
  ['사귄 날이 묶음', { anniversaryDate: { a: 1 } }, {}],
  ['연결한 날이 글자', { createdAt: 'x' }, {}],
  ['상대 이름이 숫자', {}, { displayName: 1 }],
  ['상대 사진이 묶음', {}, { photo: { a: 1 } }],
])('[regression] %s여도 앱이 멈추지 않는다', async (_, couple, partner) => {
  seedMockDb('couples/c1', { ...COUPLE, ...couple });
  seedMockDb('users/u2', { displayName: '바다', photo: null, ...partner });
  await show();
  await waitFor(() => expect(seen.loading).toBe(false));
  expect(seen.me.name).toBe('하늘');
  expect(typeof seen.partner.name).toBe('string');
  expect(seen.partner.photo).toBeNull();
  expect(seen.since === null || /^\d{4}-\d{2}-\d{2}$/.test(seen.since)).toBe(true);
});
