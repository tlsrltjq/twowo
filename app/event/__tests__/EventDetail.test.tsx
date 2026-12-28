/**
 * 일정 상세 사진 뷰어 회귀 테스트.
 * 뷰어 배경은 테마와 무관하게 검정이므로, 닫기 아이콘·쪽수 글씨도 테마와 무관하게 흰색이어야 한다.
 * (다크 모드에서 text.inverse 가 #111111 이 되어 검정 위에서 보이지 않던 문제)
 */
import { act, fireEvent, render } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Text, View } from 'react-native';

import { uploadPhoto } from '../../../core/storage';
import { buildColors } from '../../../design-system/themes';
import { white } from '../../../design-system/tokens';
import EventDetailScreen from '../[id]';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ id: 'e1' }),
}));
jest.mock('expo-image-picker', () => ({ requestMediaLibraryPermissionsAsync: jest.fn(), launchImageLibraryAsync: jest.fn() }));
jest.mock('firebase/firestore', () => ({ doc: () => ({}) }));
jest.mock('../../../core/config/firebase', () => ({ db: {} }));
jest.mock('../../../core/calendar', () => ({ deleteEvent: jest.fn() }));
jest.mock('../../../core/storage', () => ({ guardPhotoLimit: jest.fn(), uploadPhoto: jest.fn() }));
jest.mock('../../../core/stores/auth.store', () => ({ useAuthStore: Object.assign(() => ({ user: { uid: 'u1' }, coupleId: 'c1' }), { getState: () => ({ user: { uid: 'u1' }, coupleId: 'c1' }) }) }));
jest.mock('../../../core/photos/PhotoImage', () => ({ PhotoImage: () => null }));
jest.mock('../../../core/firestore-hooks', () => ({
  useFirestoreDoc: () => ({
    loading: false,
    data: {
      title: '사진', type: 'date', coupleId: 'c1',
      date: { toDate: () => new Date('2026-11-04T00:00:00') },
      createdAt: { toDate: () => new Date('2026-11-04T00:00:00') },
      photoIds: ['p1'],
    },
  }),
}));
jest.mock('../../../core/memory', () => ({
  useEventPhotos: () => ({
    photos: [{ id: 'p1', thumbUrl: 'data:image/jpeg;base64,QQ==', originalUrl: 'fsphoto:c1/p1' }],
  }),
}));
// 아이콘 색을 확인할 수 있게 lucide 아이콘을 색을 드러내는 View 로 바꾼다.
jest.mock('lucide-react-native', () => {
  const { View: RNView } = jest.requireActual('react-native');
  const icon = (name: string) => (p: { color?: string }) => <RNView testID={`icon-${name}`} accessibilityHint={p.color} />;
  return { X: icon('x'), Image: icon('image') };
});

const mockColors = { current: buildColors({ accentId: 'orange', isDark: true }) };
jest.mock('../../../design-system/ThemeContext', () => ({ useColors: () => mockColors.current }));

function flatColor(el: { props: { style?: unknown } }): string | undefined {
  const styles = ([] as unknown[]).concat(el.props.style as unknown[]).flat(Infinity) as { color?: string }[];
  return styles.reduce<string | undefined>((c, s) => (s && s.color) ?? c, undefined);
}

describe('일정 상세 사진 뷰어', () => {
  it.each([
    ['다크', true],
    ['라이트', false],
  ])('%s 모드에서도 닫기 아이콘과 쪽수 글씨는 흰색', async (_label, isDark) => {
    mockColors.current = buildColors({ accentId: 'orange', isDark });
    const screen = await render(<EventDetailScreen />);
    await fireEvent.press(screen.getByTestId('photo-thumb-0'));

    // 화면에서 X 아이콘은 뷰어 닫기 버튼 하나뿐이다.
    expect(screen.getByTestId('btn-viewer-close')).toBeTruthy();
    const icon = screen.getByTestId('icon-x') as unknown as View & { props: { accessibilityHint?: string } };
    expect(icon.props.accessibilityHint).toBe(white);

    const counter = screen.getByText('1 / 1') as unknown as Text & { props: { style?: unknown } };
    expect(flatColor(counter)).toBe(white);
  });
});

it('[BR-7] 사진 업로드 실패 안내에서 다시 시도하면 같은 작업 ID를 사용한다', async () => {
  (ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
  (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({ assets: [{ uri: 'file:///photo.jpg', width: 100, height: 100 }] });
  (uploadPhoto as jest.Mock).mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce({});
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    const view = await render(<EventDetailScreen />);
    await fireEvent.press(view.getByTestId('btn-add-photo'));
    expect(alert).toHaveBeenCalled();
    const retry = alert.mock.calls.at(-1)![2]!.find(button => button.text === '다시 시도')!;
    await act(async () => { retry.onPress!(); });
    const calls = (uploadPhoto as jest.Mock).mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0][1].operationId).toBeTruthy();
    expect(calls[1][1].operationId).toBe(calls[0][1].operationId);
  } finally { alert.mockRestore(); }
});
