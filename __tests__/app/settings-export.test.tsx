import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import SettingsScreen from '../../app/settings/index';
import { buildCoupleExport } from '../../core/export/coupleExport';
import { shareCoupleExport } from '../../core/export/shareExport';
import { useAuthStore } from '../../core/stores/auth.store';
import { buildColors } from '../../design-system/themes';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('expo-notifications', () => ({ getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }) }));
jest.mock('../../core/auth', () => ({ signOut: jest.fn() }));
jest.mock('../../core/config/firebase', () => ({ db: {} }));
jest.mock('firebase/firestore', () => ({ doc: jest.fn(), setDoc: jest.fn() }));
jest.mock('../../core/couple/usePartnerProfile', () => ({ usePartnerProfile: () => ({ couple: null, partnerName: '상대방' }) }));
jest.mock('../../core/export/coupleExport', () => ({ buildCoupleExport: jest.fn() }));
jest.mock('../../core/export/shareExport', () => ({ shareCoupleExport: jest.fn() }));
const mockColors = buildColors({ accentId: 'orange', isDark: false });
jest.mock('../../design-system/ThemeContext', () => ({ useColors: () => mockColors }));

beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.setState({ user: { uid: 'a' } as never, coupleId: 'pair' });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
function choose(title: string, button: string) {
  const call = (Alert.alert as jest.Mock).mock.calls.find(args => args[0] === title);
  return call?.[2]?.find((item: { text: string }) => item.text === button)?.onPress();
}

it('[BR-2/4] 사진 원본 누락을 알리고 사용자가 취소하면 파일을 공유하지 않는다', async () => {
  (buildCoupleExport as jest.Mock).mockResolvedValue({ missingPhotos: ['missing'], externalPhotos: ['old'] });
  const screen = await render(<SettingsScreen />);
  await fireEvent.press(screen.getByTestId('btn-export-records'));
  let task: Promise<void>;
  await act(async () => { task = choose('공유 기록 내보내기', '파일 만들기'); });
  await waitFor(() => expect((Alert.alert as jest.Mock).mock.calls.some(args => args[0] === '사진 일부는 원본이 포함되지 않습니다')).toBe(true));
  await act(async () => { choose('사진 일부는 원본이 포함되지 않습니다', '취소'); await task; });
  expect(shareCoupleExport).not.toHaveBeenCalled();
  expect(screen.getByText('공유 기록 파일로 내보내기')).toBeTruthy();
});

it('[BR-3] 내보내기 실패를 알리고 다시 시도할 수 있게 한다', async () => {
  (buildCoupleExport as jest.Mock).mockRejectedValue(new Error('기록 용량이 커서 한 파일로 내보낼 수 없습니다'));
  const screen = await render(<SettingsScreen />);
  await fireEvent.press(screen.getByTestId('btn-export-records'));
  await act(async () => { await choose('공유 기록 내보내기', '파일 만들기'); });
  expect(Alert.alert).toHaveBeenCalledWith('내보내지 못했습니다', '기록 용량이 커서 한 파일로 내보낼 수 없습니다');
  expect(shareCoupleExport).not.toHaveBeenCalled();
  expect(screen.getByText('공유 기록 파일로 내보내기')).toBeTruthy();
  expect(screen.getByText(/원격 알림은 지원하지 않습니다/)).toBeTruthy();
});
