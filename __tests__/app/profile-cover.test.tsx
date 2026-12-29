import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import CoverScreen from '../../app/settings/cover';
import ProfileScreen from '../../app/settings/profile';
import SinceScreen from '../../app/settings/since';
import { Members, useMembers } from '../../core/members';
import { choosePhoto } from '../../core/photos/pick';

const mockBack = jest.fn();
const mockSave = jest.fn();
const mockSetCover = jest.fn();
const mockClearCover = jest.fn();
jest.mock('expo-router', () => ({ router: { back: () => mockBack() }, useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]) }));
jest.mock('firebase/firestore', () => require('../../__mocks__/firebase'));
jest.mock('../../core/config/firebase', () => ({ db: {}, auth: {} }));
jest.mock('../../core/couple/profile', () => ({ NAME_MAX: 20, saveProfile: (...args: unknown[]) => mockSave(...args) }));
jest.mock('../../core/couple/cover', () => ({
  setCoverPhoto: (...args: unknown[]) => mockSetCover(...args),
  clearCoverPhoto: (...args: unknown[]) => mockClearCover(...args),
}));
jest.mock('../../core/couple/since', () => ({ setSince: jest.fn() }));
jest.mock('../../core/members', () => ({ useMembers: jest.fn() }));
jest.mock('../../core/photos/pick', () => ({ choosePhoto: jest.fn() }));
jest.mock('../../core/photos/PhotoImage', () => ({ usePhotoUri: () => null }));
jest.mock('../../core/stores/auth.store', () => ({ useAuthStore: (pick: (s: unknown) => unknown) => pick({ user: { uid: 'u1' } }) }));

const COVER = { ref: 'fsphoto:c1/p1', thumb: 'data:image/jpeg;base64,QQ==', by: 'u2' };
const members = (patch: Partial<Members> = {}, cover: typeof COVER | null = null) => (useMembers as jest.Mock).mockReturnValue({
  me: { uid: 'u1', name: '하늘', photo: null, tone: 0 }, partner: { uid: 'u2', name: '바다', photo: null, tone: 1 },
  couple: { id: 'c1', memberIds: ['u1', 'u2'], coverPhoto: cover }, since: '2026-01-15', loading: false, error: false, retry: jest.fn(), ...patch,
});

beforeEach(() => {
  jest.clearAllMocks();
  members();
  mockSave.mockResolvedValue(undefined); mockSetCover.mockResolvedValue(undefined); mockClearCover.mockResolvedValue(undefined);
});

describe('[regression] 두 사람의 정보를 아직 읽지 못했으면 눌러도 소용없는 단추를 두지 않는다', () => {
  const screens = [['프로필', ProfileScreen, 'btn-profile-save'], ['사귄 날', SinceScreen, 'btn-since-save'], ['커버 사진', CoverScreen, 'btn-cover-pick']] as const;

  it.each(screens)('%s: 읽는 동안에는 자리만 잡아 둔다', async (_name, Screen, button) => {
    members({ couple: null, loading: true });
    await render(<Screen />);
    expect(screen.queryByTestId(button)).toBeNull();
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it.each(screens)('%s: 읽지 못했으면 다시 시도하게 한다', async (_name, Screen, button) => {
    const retry = jest.fn();
    members({ couple: null, error: true, retry });
    await render(<Screen />);
    expect(screen.queryByTestId(button)).toBeNull();
    await fireEvent.press(screen.getByTestId('members-failed-retry'));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe('프로필', () => {
  it('[BR-PF3] 이름이 상대 화면에 보인다고 상대 이름으로 알려 준다', async () => {
    await render(<ProfileScreen />);
    expect(screen.getByText('바다의 화면에 이 이름으로 보여요')).toBeTruthy();
    expect(screen.getByLabelText('하늘 프로필')).toBeTruthy();
  });

  it('[BR-PF1] 이름만 바꾸면 사진은 건드리지 않고, 저장하면 돌아간다', async () => {
    await render(<ProfileScreen />);
    await fireEvent.changeText(screen.getByTestId('input-profile-name'), '구름');
    await fireEvent.press(screen.getByTestId('btn-profile-save'));
    expect(mockSave).toHaveBeenCalledWith('u1', { name: '구름' });
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('[regression] 저장하는 사이 밀어서 나가면, 끝났을 때 그 앞의 화면까지 닫지 않는다', async () => {
    let done = () => {};
    mockSave.mockReturnValueOnce(new Promise<void>(resolve => { done = resolve; }));
    const view = await render(<ProfileScreen />);
    await fireEvent.changeText(screen.getByTestId('input-profile-name'), '구름');
    await fireEvent.press(screen.getByTestId('btn-profile-save'));
    await view.unmount();
    await act(async () => { done(); });
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('[BR-PF1] 이름을 비우면 저장할 수 없다', async () => {
    await render(<ProfileScreen />);
    await fireEvent.changeText(screen.getByTestId('input-profile-name'), '  ');
    await fireEvent.press(screen.getByTestId('btn-profile-save'));
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('[BR-PF2] 고른 사진을 이름과 함께 저장한다', async () => {
    (choosePhoto as jest.Mock).mockResolvedValue({ uri: 'file:///me.jpg', width: 10, height: 10 });
    await render(<ProfileScreen />);
    await fireEvent.press(screen.getByTestId('btn-profile-photo'));
    await fireEvent.press(screen.getByTestId('btn-profile-save'));
    expect(mockSave).toHaveBeenCalledWith('u1', { name: '하늘', photoUri: 'file:///me.jpg' });
  });

  it('저장하지 못하면 화면에 남아 다시 누를 수 있다', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockSave.mockRejectedValueOnce(new Error('offline'));
    await render(<ProfileScreen />);
    await fireEvent.changeText(screen.getByTestId('input-profile-name'), '구름');
    await fireEvent.press(screen.getByTestId('btn-profile-save'));
    expect(screen.getByText('저장하지 못했어요. 다시 눌러 주세요')).toBeTruthy();
    expect(screen.getByDisplayValue('구름')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('btn-profile-save'));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});

describe('커버 사진', () => {
  it('[BR-CV1] 올리는 동안 고른 사진을 먼저 보여 주고 두 번 누를 수 없다', async () => {
    let done = () => {};
    mockSetCover.mockImplementation(() => new Promise<void>(resolve => { done = resolve; }));
    (choosePhoto as jest.Mock).mockResolvedValue({ uri: 'file:///us.jpg', width: 30, height: 20 });
    await render(<CoverScreen />);
    await fireEvent.press(screen.getByTestId('btn-cover-pick'));
    await fireEvent.press(screen.getByTestId('btn-cover-pick'));
    expect(mockSetCover).toHaveBeenCalledTimes(1);
    expect(mockSetCover).toHaveBeenCalledWith('c1', 'u1', 'file:///us.jpg', expect.objectContaining({ width: 30, height: 20 }));
    await act(async () => { done(); });
  });

  it('[BR-CV2] 걸려 있을 때만 뺄 수 있고, 실패하면 알린다', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await render(<CoverScreen />);
    expect(screen.queryByTestId('btn-cover-remove')).toBeNull();
    members({}, COVER);
    mockClearCover.mockRejectedValueOnce(new Error('offline'));
    await screen.rerender(<CoverScreen />);
    await fireEvent.press(screen.getByTestId('btn-cover-remove'));
    await waitFor(() => expect(screen.getByTestId('save-failed')).toBeTruthy());
  });
});
