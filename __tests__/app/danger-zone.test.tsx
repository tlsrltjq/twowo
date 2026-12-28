import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import DangerZonePage from '../../app/danger-zone';
import { AccountDeletionPendingError, deleteAccount } from '../../core/auth';
import { disconnectCouple } from '../../core/couple';
import { useAuthStore } from '../../core/stores/auth.store';
import { buildColors } from '../../design-system/themes';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), replace: jest.fn() } }));
jest.mock('../../core/auth', () => ({
  deleteAccount: jest.fn(), signOut: jest.fn(),
  AccountDeletionPendingError: class extends Error { constructor() { super('계정 삭제를 다시 시도해주세요'); } },
}));
jest.mock('../../core/couple', () => ({ disconnectCouple: jest.fn() }));
jest.mock('../../core/notifications', () => ({ cancelMoodReminder: jest.fn().mockResolvedValue(undefined) }));
const mockColors = buildColors({ accentId: 'orange', isDark: false });
jest.mock('../../design-system/ThemeContext', () => ({ useColors: () => mockColors }));

beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.setState({ user: { uid: 'alice' } as never, coupleId: 'pair', accountDeletionPending: false, deletingAccount: false });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('[BR-A1] 틀린 비밀번호 입력 시 화면에서 먼저 연결을 끊지 않는다', async () => {
  (deleteAccount as jest.Mock).mockRejectedValueOnce(new Error('auth/invalid-credential'));
  const screen = await render(<DangerZonePage />);
  await fireEvent.press(screen.getByTestId('btn-delete-account'));
  await fireEvent.changeText(screen.getByTestId('input-delete-password'), 'wrong');
  await fireEvent.press(screen.getByTestId('btn-confirm-delete'));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('오류', '비밀번호가 올바르지 않아요'));
  expect(disconnectCouple).not.toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
  expect(useAuthStore.getState().coupleId).toBe('pair');
});

it('[BR-A3] 삭제 마무리 실패 시 재시도 화면과 공유 기록 보관 안내를 보여준다', async () => {
  (deleteAccount as jest.Mock).mockRejectedValueOnce(new AccountDeletionPendingError());
  const screen = await render(<DangerZonePage />);
  await fireEvent.press(screen.getByTestId('btn-delete-account'));
  await fireEvent.changeText(screen.getByTestId('input-delete-password'), 'correct');
  await fireEvent.press(screen.getByTestId('btn-confirm-delete'));
  await waitFor(() => expect(useAuthStore.getState().accountDeletionPending).toBe(true));
  expect(screen.getByText(/두 사람이 공유한 사진·대화·일정은 보관/)).toBeTruthy();
  expect(screen.queryByText('커플 연결 해제')).toBeNull();
  expect(screen.getByText('로그아웃하고 나중에 마무리')).toBeTruthy();
});

it('[BR-A2] 탈퇴 완료 후 로그인 화면으로 이동한다', async () => {
  (deleteAccount as jest.Mock).mockResolvedValueOnce(undefined);
  const screen = await render(<DangerZonePage />);
  await fireEvent.press(screen.getByTestId('btn-delete-account'));
  await fireEvent.changeText(screen.getByTestId('input-delete-password'), 'correct');
  await fireEvent.press(screen.getByTestId('btn-confirm-delete'));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/(auth)/login'));
  expect(useAuthStore.getState().deletingAccount).toBe(false);
});
