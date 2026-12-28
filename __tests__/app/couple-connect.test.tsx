import '../../test-utils/mocks';

import { act, fireEvent, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { runTransaction } from 'firebase/firestore';
import { Share, StyleSheet } from 'react-native';

import CoupleConnectScreen from '../../app/(auth)/couple-connect';
import { readCode } from '../../core/couple/generateCode';
import { useAuthStore } from '../../core/stores/auth.store';
import { comeBack, renderApp, resetApp, restoreApp, router, seed, setClock, setOnline, stored, storedUnder, tap } from '../../test-utils/app';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('../../core/auth', () => ({ signOut: jest.fn(async () => {}) }));

const at = (kst: string) => new Date(`${kst.replace(' ', 'T')}:00+09:00`);
const hexOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).color as string;
const type = (text: string) => fireEvent.changeText(screen.getByTestId('input-code'), text);
/** 상대(u2)가 만들어 보낸 초대 */
const invitedBy = (uid: string, code: string, expires = '2026-12-29 21:00', couple: Record<string, unknown> = {}) => {
  seed(`couples/c-${uid}`, { memberIds: [uid], status: 'active', createdAt: at('2026-12-28 20:00'), ...couple });
  seed(`users/${uid}`, { id: uid, displayName: uid === 'u1' ? '민서' : '지우', coupleId: `c-${uid}`, activeInviteCode: code });
  seed(`invitations/${code}`, { code, coupleId: `c-${uid}`, createdBy: uid, createdAt: at('2026-12-28 20:00'), expiresAt: at(expires), usedBy: null });
};

beforeEach(() => {
  resetApp({ memberIds: ['x', 'y'] }); setClock('2026-12-28 21:00');
  seed('users/u1', { id: 'u1', displayName: '민서', coupleId: null });
  seed('users/u2', { id: 'u2', displayName: '지우', coupleId: null });
  useAuthStore.setState({ coupleId: null });
});
afterEach(restoreApp);

describe('코드 만들기', () => {
  it('[BR-SU3] 만들면 코드와 남은 시간이 크게 나오고, 복사와 보내기를 할 수 있다', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await renderApp(<CoupleConnectScreen />);
    expect(screen.getByLabelText('5단계 가운데 3단계')).toBeTruthy();
    expect(screen.queryByTestId('btn-back')).toBeNull();
    await tap('btn-make-code');
    const code = screen.getByTestId('my-code').props.children as string;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(stored(`invitations/${code}`)).toMatchObject({ createdBy: 'u1' });
    expect(screen.getByTestId('code-left')).toHaveTextContent('24시간 남았어요');
    expect(screen.getByText('상대가 코드를 넣으면 자동으로 넘어가요')).toBeTruthy();
    await tap('btn-code-copy');
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(code);
    expect(screen.getByLabelText('복사했어요')).toBeTruthy();
    await tap('btn-code-send');
    expect(share.mock.calls[0]![0]).toMatchObject({ message: expect.stringContaining(code) });
  });

  it('[regression] [BR-SU3] 결함 6: 유효한 코드가 있으면 다시 들어와도 그 코드를 보여 준다', async () => {
    invitedBy('u1', 'ABC234');
    await renderApp(<CoupleConnectScreen />);
    expect(screen.getByTestId('my-code')).toHaveTextContent('ABC234');
    await tap('btn-back');
    expect(screen.getByLabelText('내 코드 보기')).toBeTruthy();
    await tap('btn-make-code');
    expect(screen.getByTestId('my-code')).toHaveTextContent('ABC234');
    expect(storedUnder('invitations/')).toHaveLength(1);
  });

  it('[BR-SU3] 1시간이 안 남으면 남은 시간을 강조하고, 지나면 새 코드를 만들게 한다', async () => {
    invitedBy('u1', 'ABC234', '2026-12-28 22:30');
    await renderApp(<CoupleConnectScreen />);
    const calm = hexOf('code-left');
    expect(screen.getByTestId('code-left')).toHaveTextContent('1시간 30분 남았어요');
    setClock('2026-12-28 21:45'); await comeBack();
    expect(screen.getByTestId('code-left')).toHaveTextContent('45분 남았어요');
    expect(hexOf('code-left')).not.toBe(calm);
    setClock('2026-12-28 22:31'); await comeBack();
    expect(screen.getByTestId('code-left')).toHaveTextContent('코드가 만료됐어요');
    expect(screen.queryByTestId('btn-code-copy')).toBeNull();
    await tap('btn-make-again');
    expect(screen.getByTestId('my-code')).not.toHaveTextContent('ABC234');
    expect(screen.getByTestId('code-left')).toHaveTextContent('24시간 남았어요');
  });

  it('[BR-SU3] 상대가 코드를 넣으면 다음 걸음으로 넘어간다', async () => {
    invitedBy('u1', 'ABC234');
    await renderApp(<CoupleConnectScreen />);
    await act(async () => { seed('couples/c-u1', { ...stored('couples/c-u1'), memberIds: ['u1', 'u2'] }); });
    expect(useAuthStore.getState()).toMatchObject({ coupleId: 'c-u1', setup: 'since' });
  });

  it('만들지 못하면 까닭을 적고 다시 누르게 하고, 인터넷이 없으면 누를 수 없다', async () => {
    await renderApp(<CoupleConnectScreen />);
    (runTransaction as jest.Mock).mockRejectedValueOnce(new Error('저장 실패'));
    await tap('btn-make-code');
    expect(screen.getByTestId('save-failed')).toBeTruthy();
    expect(screen.queryByTestId('my-code')).toBeNull();
    await setOnline(false);
    expect(screen.getByTestId('btn-make-again').props.accessibilityState.disabled).toBe(true);
    await setOnline(true);
    await tap('btn-make-again');
    expect(screen.getByTestId('my-code')).toBeTruthy();
  });
});

describe('받은 코드 넣기', () => {
  const open = async () => { await renderApp(<CoupleConnectScreen />); await tap('btn-have-code'); };

  it('[BR-SU3] 여섯 자가 차면 바로 확인하고 이어진다', async () => {
    invitedBy('u2', 'ABC234');
    await open();
    await type('abc23');
    expect(useAuthStore.getState().coupleId).toBeNull();
    await type('abc234');
    expect(useAuthStore.getState()).toMatchObject({ coupleId: 'c-u2', setup: 'since' });
    expect(stored('couples/c-u2')!.memberIds).toEqual(['u2', 'u1']);
  });

  it('[BR-SU3] 확인하는 동안에도 칸을 잠그지 않고 적는 것만 무시한다. 잠그면 자판이 닫혀 틀렸을 때 다시 눌러야 한다', async () => {
    invitedBy('u2', 'ABC234');
    let answer = () => {};
    (runTransaction as jest.Mock).mockImplementationOnce(() => new Promise((_, no) => { answer = () => no(Object.assign(new Error('unavailable'), { code: 'unavailable' })); }));
    await open();
    await type('ABC234');
    await type('ABC23');
    expect(screen.getByTestId('input-code').props.value).toBe('ABC234');
    expect(screen.getByTestId('input-code').props.editable).not.toBe(false);
    await act(async () => { answer(); });
    expect(screen.getByTestId('save-failed')).toBeTruthy();
    expect(screen.getByTestId('btn-join-again')).toBeTruthy();
  });

  it('[BR-SU3] 받은 메시지를 통째로 붙여 넣어도 코드만 남는다', () => {
    expect(readCode('둘다좋아 초대 코드: ABC234\n앱에서 이 코드를 넣으면 바로 연결돼요')).toBe('ABC234');
    expect(readCode('ab c-2 34')).toBe('ABC234');
    expect(readCode('A0B1C')).toBe('ABC');
  });

  it.each([
    ['없는 코드', () => {}, '코드를 다시 확인해 주세요'],
    ['만료된 코드', () => invitedBy('u2', 'ABC234', '2026-12-28 20:59'), '만료된 코드예요. 새 코드를 부탁해 주세요'],
    ['다른 사람과 이어진 코드', () => invitedBy('u2', 'ABC234', undefined, { memberIds: ['u2', 'u3'] }), '이미 다른 사람과 연결된 코드예요'],
  ])('[BR-SU3] %s는 칸을 비우고 알린다', async (_name, prepare, message) => {
    prepare();
    await open();
    await type('ABC234');
    expect(screen.getByTestId('save-failed')).toHaveTextContent(message);
    expect(screen.getByTestId('input-code').props.value).toBe('');
    expect(useAuthStore.getState().coupleId).toBeNull();
    await type('K');
    expect(screen.queryByTestId('save-failed')).toBeNull();
  });

  it('[BR-6] 내가 만든 코드면 상대가 넣어야 한다고 알리고, 내 코드는 그대로 둔다', async () => {
    invitedBy('u1', 'ABC234');
    await renderApp(<CoupleConnectScreen />);
    await tap('btn-back'); await tap('btn-have-code');
    await type('ABC234');
    expect(screen.getByTestId('save-failed')).toHaveTextContent('내가 만든 코드예요. 상대가 넣어야 해요');
    expect(stored('users/u1')!.activeInviteCode).toBe('ABC234');
  });
});

describe('끊긴 뒤 새로 연결하기', () => {
  it('[BR-D4] 새 코드를 만들면 지난 연결은 되돌릴 수 없다고 미리 알리고, 만들기 전에는 돌아갈 수 있다', async () => {
    useAuthStore.setState({ ended: { coupleId: 'c1', by: 'u1' } });
    await renderApp(<CoupleConnectScreen />);
    expect(screen.getByText('새로 연결하기 시작하면 지난 연결은 되돌릴 수 없어요.')).toBeTruthy();
    await tap('btn-back');
    expect(router.back).toHaveBeenCalled();
    await tap('btn-make-code');
    expect(useAuthStore.getState().ended).toBeNull();
  });
});

it('어느 계정인지 보고 로그아웃하거나 지울 수 있다', async () => {
  await renderApp(<CoupleConnectScreen />);
  await tap('btn-account-menu');
  expect(screen.getByText('me@example.com')).toBeTruthy();
  expect(screen.getByTestId('btn-signout')).toBeTruthy();
  await tap('btn-delete-account');
  expect(router.push).toHaveBeenCalledWith('/settings/delete-account');
});
