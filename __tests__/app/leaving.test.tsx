import '../../test-utils/mocks';

import { act, fireEvent, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import DisconnectedScreen from '../../app/(auth)/disconnected';
import LegalPage from '../../app/legal/[slug]';
import DeleteAccountScreen from '../../app/settings/delete-account';
import DisconnectScreen from '../../app/settings/disconnect';
import { AccountDeletionPendingError, deleteAccount, signOut } from '../../core/auth';
import { rememberMembers } from '../../core/members/cache';
import { useAuthStore } from '../../core/stores/auth.store';
import { answerAlert, renderApp, resetApp, restoreApp, router, seed, setClock, setOnline, setParams, stored, tap, tryToLeave } from '../../test-utils/app';

jest.mock('../../core/auth', () => ({
  signOut: jest.fn(async () => {}), deleteAccount: jest.fn(async () => {}), AccountDeletionPendingError: class extends Error {},
}));
jest.mock('expo-image-picker', () => ({}));

const { runTransaction } = require('firebase/firestore') as { runTransaction: jest.Mock };
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const auth = () => useAuthStore.getState();
const refused = (code: string) => Object.assign(new Error(code), { code });

let alert: jest.SpyInstance;
beforeEach(() => {
  resetApp(); setClock('2026-12-28 21:00');
  seed('users/u1', { displayName: '민서', photo: null, coupleId: 'c1' });
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(restoreApp);

describe('연결 끊기', () => {
  it('[BR-D1] 무엇이 달라지는지 먼저 보여 주고, 상대 이름을 다 적어야 끊는다', async () => {
    await renderApp(<DisconnectScreen />);
    expect(screen.getByText('지우의 앱에서도 바로 끊겨요')).toBeTruthy();
    expect(screen.getByText('둘 다 새 연결을 시작하기 전까지는 내가 되돌릴 수 있어요')).toBeTruthy();
    await tap('btn-confirm-disconnect');
    await type('input-partner-name', '지');
    await tap('btn-confirm-disconnect');
    expect(stored('couples/c1')!.status).toBe('active');
    await type('input-partner-name', ' 지우 '.normalize('NFD')); // 자판마다 다르게 이어 붙인 한글
    await tap('btn-confirm-disconnect', 2);
    expect(stored('couples/c1')).toMatchObject({ status: 'disconnected', disconnectedBy: 'u1' });
    expect(auth()).toMatchObject({ coupleId: null, ended: { coupleId: 'c1', by: 'u1' } });
  });

  it('[BR-D1] 끊지 못하면 그대로 있고 다시 누를 수 있다. 인터넷이 끊기면 누를 수 없다', async () => {
    await renderApp(<DisconnectScreen />);
    await type('input-partner-name', '지우');
    runTransaction.mockRejectedValueOnce(new Error('network'));
    await tap('btn-confirm-disconnect');
    expect(screen.getByText('끊지 못했어요. 다시 눌러 주세요')).toBeTruthy();
    expect(auth().coupleId).toBe('c1');
    await setOnline(false);
    await tap('btn-confirm-disconnect');
    expect(stored('couples/c1')!.status).toBe('active');
  });
});

describe('끊긴 뒤', () => {
  const ended = async (by: string) => {
    await rememberMembers('u1', { coupleId: 'c1', couple: { id: 'c1', memberIds: ['u1', 'u2'] } as never, users: { u1: { name: '민서', photo: null }, u2: { name: '지우', photo: null } } });
    seed('couples/c1', { ...stored('couples/c1'), status: 'disconnected', disconnectedBy: by, disconnectedAt: new Date() });
    useAuthStore.setState({ coupleId: null, ended: { coupleId: 'c1', by } });
    await renderApp(<DisconnectedScreen />);
  };

  it('[BR-D4] 끊은 사람은 되돌릴 수 있다', async () => {
    await ended('u1');
    expect(screen.getByText('연결을 끊었어요')).toBeTruthy();
    expect(screen.getByText('둘이 남긴 기록은 지워지지 않았어요. 지우가 새 연결을 시작하기 전까지는 되돌릴 수 있어요.')).toBeTruthy();
    await tap('btn-restore', 2);
    expect(stored('couples/c1')).toMatchObject({ status: 'active' });
    expect(auth()).toMatchObject({ coupleId: 'c1', ended: null });
  });

  it('[BR-D4] 상대가 새 연결을 시작해 거절되면 되돌리기를 거두고 까닭을 적는다', async () => {
    await ended('u1');
    runTransaction.mockRejectedValueOnce(refused('unavailable'));
    await tap('btn-restore');
    expect(screen.getByText('되돌리지 못했어요. 다시 눌러 주세요')).toBeTruthy();
    runTransaction.mockRejectedValueOnce(refused('permission-denied'));
    await tap('btn-restore');
    expect(screen.getByText('이제 되돌릴 수 없어요. 지우가 새 연결을 시작했거나 계정을 지웠어요')).toBeTruthy();
    expect(screen.queryByTestId('btn-restore')).toBeNull();
    await tap('btn-new-couple');
    expect(router.push).toHaveBeenCalledWith('/couple-connect');
  });

  it('[BR-D2] 상대에게는 누가 끊었는지 알리고, 되돌리기는 두지 않는다', async () => {
    await ended('u2');
    expect(screen.getByText('지우가 연결을 끊었어요')).toBeTruthy();
    expect(screen.queryByTestId('btn-restore')).toBeNull();
    expect(screen.getByTestId('btn-new-couple')).toBeTruthy();
    await tap('btn-signout');
    await answerAlert(alert, '로그아웃');
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

describe('계정 삭제', () => {
  const remove = deleteAccount as jest.Mock;
  const open = async (password = 'secret1') => { await renderApp(<DeleteAccountScreen />); await type('input-delete-password', password); };

  it('[BR-A5] 지워지는 것과 남는 것을 나눠 보여 주고, 비밀번호를 적어야 누를 수 있다', async () => {
    await renderApp(<DeleteAccountScreen />);
    expect(screen.getByText('지워지는 것')).toBeTruthy();
    expect(screen.getByText('내가 올린 사진')).toBeTruthy();
    expect(screen.getByText('지우와의 연결')).toBeTruthy();
    expect(screen.getByText('지우가 올린 사진과 적은 글. 연결이 끊겨 앱에서는 볼 수 없어요')).toBeTruthy();
    expect(screen.getByTestId('btn-export-records')).toBeTruthy();
    await tap('btn-confirm-delete');
    expect(remove).not.toHaveBeenCalled();
  });

  it('[BR-A1] 비밀번호가 틀리면 아무것도 지우지 않고 그 말을 한다', async () => {
    remove.mockRejectedValueOnce(refused('auth/invalid-credential'));
    await open('wrong');
    await tap('btn-confirm-delete');
    expect(screen.getByText('비밀번호가 맞지 않아요')).toBeTruthy();
    expect(auth()).toMatchObject({ coupleId: 'c1', accountDeletionPending: false });
    expect(screen.getByTestId('btn-back')).toBeTruthy();
  });

  it('[BR-A3] 지우는 동안에는 나갈 수 없고, 끝나면 이 휴대폰에 남은 것도 지우고 알린다', async () => {
    await rememberMembers('u1', { coupleId: 'c1', couple: { id: 'c1', memberIds: ['u1', 'u2'] } as never, users: {} });
    let finish = () => {};
    remove.mockImplementationOnce(() => new Promise<void>(done => { finish = done; }));
    await open();
    await tap('btn-confirm-delete', 2);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith('secret1');
    expect(screen.queryByTestId('btn-back')).toBeNull();
    expect(await tryToLeave()).toBe(false);
    // 끊겨도 놓아 주지 않는다. 놓으면 화면은 실패라고 하는데 뒤에서 계속 지워진다.
    await setOnline(false);
    expect(screen.queryByTestId('save-failed')).toBeNull();
    await act(async () => { finish(); });
    expect(alert.mock.calls.at(-1)![0]).toBe('계정을 지웠어요');
    const { recallMembers } = jest.requireActual<typeof import('../../core/members/cache')>('../../core/members/cache');
    expect(await recallMembers('u1', 'c1')).toBeNull();
  });

  it('[BR-A3] 덜 지웠으면 마저 지우는 화면이 되고, 뒤로 갈 수 없지만 로그아웃하고 나중에 할 수 있다', async () => {
    remove.mockRejectedValueOnce(new AccountDeletionPendingError(null));
    await open();
    await tap('btn-confirm-delete');
    expect(auth().accountDeletionPending).toBe(true);
    expect(screen.getByText('계정을 마저 지워 주세요')).toBeTruthy();
    expect(screen.queryByText('남는 것')).toBeNull();
    expect(screen.queryByTestId('btn-back')).toBeNull();
    await tap('btn-confirm-delete');
    expect(remove).toHaveBeenCalledTimes(2);
    await tap('btn-signout');
    expect(alert).toHaveBeenLastCalledWith('로그아웃할까요?', '아직 다 지우지 못했어요. 다시 로그인하면 이어서 지울 수 있어요.', expect.anything());
    await answerAlert(alert, '로그아웃');
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('연결하지 않은 사람에게는 연결과 내보내기를 말하지 않고, 인터넷이 없으면 누를 수 없다', async () => {
    useAuthStore.setState({ coupleId: null });
    await open();
    expect(screen.queryByText(/의 연결|과의|와의/)).toBeNull();
    expect(screen.queryByTestId('btn-export-records')).toBeNull();
    await setOnline(false);
    await tap('btn-confirm-delete');
    expect(remove).not.toHaveBeenCalled();
  });
});

describe('[BR-A5] 약관과 개인정보 안내', () => {
  it.each([
    ['terms', '이용약관', '이용자가 올린 사진과 작성한 글·일정·대화가 함께 삭제되며'],
    ['privacy', '개인정보 처리방침', '이용자가 올린 사진과 작성한 글·일정·대화를 함께 삭제합니다'],
  ])('%s 는 지우는 범위를 화면과 같게 적는다', async (slug, title, text) => {
    setParams({ slug });
    await renderApp(<LegalPage />);
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByText(new RegExp(text))).toBeTruthy();
    expect(screen.queryByText(/공유한 사진·대화·일정은 자동 삭제되지 않고 보관/)).toBeNull();
  });
});

describe('[regression] [BR-TB3] 약관이나 계정 삭제를 보는 사이에 상태가 바뀌어 뒤에 있던 화면이 모두 사라졌을 때', () => {
  const ENDED = { coupleId: null, ended: { coupleId: 'c1', by: 'u2' } };
  it.each([
    ['상대가 끊었으면', ENDED, '/(auth)/disconnected'],
    ['상대가 되돌렸으면', { coupleId: 'c1', ended: null }, '/(tabs)'],
    ['상대가 내 코드를 넣었으면', { setup: 'since' as const }, '/(auth)/since'],
    ['로그인이 풀렸으면', { user: null, coupleId: null }, '/(auth)/welcome'],
  ])('%s 뒤로는 지금 상태의 첫 화면으로 간다', async (_, state, first) => {
    setParams({ slug: 'terms' });
    router.canGoBack.mockReturnValue(false);
    for (const page of [<LegalPage key="legal" />, <DeleteAccountScreen key="delete" />]) {
      useAuthStore.setState(state);
      const { unmount } = await renderApp(page);
      await tap('btn-back');
      expect(router.back).not.toHaveBeenCalled();
      expect(router.replace).toHaveBeenLastCalledWith(first);
      router.replace.mockClear();
      await unmount();
    }
  });

  it('뒤에 화면이 있으면 그대로 돌아간다', async () => {
    router.canGoBack.mockReturnValue(true);
    await renderApp(<DeleteAccountScreen />);
    await tap('btn-back');
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });
});
