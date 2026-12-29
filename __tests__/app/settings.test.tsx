import '../../test-utils/mocks';

import { act, fireEvent, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { Alert, Linking, Platform } from 'react-native';

import AboutScreen from '../../app/settings/about';
import SettingsScreen from '../../app/settings/index';
import PasswordScreen from '../../app/settings/password';
import { changePassword, sendPasswordReset, signOut } from '../../core/auth';
import { useDeviceStore } from '../../core/stores/device.store';
import { white } from '../../design-system/tokens';
import { answerAlert, comeBack, pickOn, renderApp, resetApp, restoreApp, router, setClock, setOnline, tap } from '../../test-utils/app';

jest.mock('../../core/auth', () => ({ signOut: jest.fn(async () => {}), changePassword: jest.fn(async () => {}), sendPasswordReset: jest.fn(async () => {}) }));
jest.mock('expo-image-picker', () => ({}));

const permission = (granted: boolean, canAskAgain = true) => ({ granted, canAskAgain, status: granted ? 'granted' : 'denied' });
/** 이 휴대폰의 알림 허락. asked 는 시스템 창에서 고르는 답 */
const phoneAllows = (now: ReturnType<typeof permission>, asked = now) => {
  let state = now;
  (Notifications.getPermissionsAsync as jest.Mock).mockImplementation(async () => state);
  (Notifications.requestPermissionsAsync as jest.Mock).mockImplementation(async () => { state = asked; return state; });
};
const isOn = (id: string) => screen.getByTestId(`toggle-${id}`).props.value as boolean;
const flip = (id: string, on: boolean) => fireEvent(screen.getByTestId(`toggle-${id}`), 'valueChange', on);
const device = () => useDeviceStore.getState();
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);

let alert: jest.SpyInstance;
beforeEach(() => {
  resetApp(); setClock('2026-12-28 21:00'); phoneAllows(permission(true));
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(restoreApp);

describe('설정', () => {
  it('[BR-ST1] 내 프로필이 맨 위에 있고, 묶음마다 지금 값을 보여 준다', async () => {
    await renderApp(<SettingsScreen />);
    expect(screen.getByText('민서')).toBeTruthy();
    expect(screen.getByText('me@example.com')).toBeTruthy();
    expect(screen.getByText('2026년 1월 15일')).toBeTruthy();
    expect(screen.getAllByRole('header').map(h => h.props.children)).toEqual(expect.arrayContaining(['우리', '화면', '알림', '계정']));
    await tap('btn-profile');
    expect(router.push).toHaveBeenLastCalledWith('/settings/profile');
    await tap('btn-cover');
    expect(router.push).toHaveBeenLastCalledWith('/settings/cover');
  });

  it('[BR-ST1] 아직 정하지 않은 사귄 날과 커버는 그렇다고 적는다', async () => {
    resetApp({ anniversaryDate: null, coverPhoto: null }); phoneAllows(permission(true));
    await renderApp(<SettingsScreen />);
    expect(screen.getByText('아직 안 정했어요')).toBeTruthy();
    expect(screen.getByText('아직 없어요')).toBeTruthy();
  });

  it('[BR-ST2] 포인트 색을 고르면 이름이 바뀌고, 화면 모드는 셋 가운데 고른다', async () => {
    await renderApp(<SettingsScreen />);
    const before = screen.getByTestId('accent-name').props.children;
    await tap('accent-blue');
    expect(device().accentId).toBe('blue');
    expect(screen.getByTestId('accent-name').props.children).not.toBe(before);
    await tap('mode-dark');
    expect(device().mode).toBe('dark');
    await tap('mode-system');
    expect(device().mode).toBe('system');
  });

  it('연결 끊기와 계정 삭제는 묶음 밖의 작은 글씨이고, 저마다 화면으로 간다', async () => {
    await renderApp(<SettingsScreen />);
    await tap('btn-disconnect');
    expect(router.push).toHaveBeenLastCalledWith('/settings/disconnect');
    await tap('btn-delete-account');
    expect(router.push).toHaveBeenLastCalledWith('/settings/delete-account');
  });

  it('[BR-S2] 로그아웃은 한 번 묻고 한다', async () => {
    await renderApp(<SettingsScreen />);
    await tap('btn-signout');
    expect(signOut).not.toHaveBeenCalled();
    // 그만두는 말은 다른 확인 창과 같다
    expect((alert.mock.calls.at(-1)![2] as { text: string }[]).map(b => b.text)).toEqual(['그만두기', '로그아웃']);
    await answerAlert(alert, '로그아웃');
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

describe('알림', () => {
  it('[BR-ST3] 일정 알림을 따로 끄고, 켜져 있을 때만 전날 알림의 시각을 고른다', async () => {
    await renderApp(<SettingsScreen />);
    expect(isOn('event-reminder')).toBe(true);
    expect(isOn('todo-reminder')).toBe(false);
    expect(screen.queryByTestId('btn-todo-reminder-time')).toBeNull();
    expect(screen.getByText('저녁 9시')).toBeTruthy();
    await tap('btn-event-reminder-time');
    await pickOn('picker-event-reminder', 2026, 12, 28, 8, 30);
    expect(device().eventReminder).toEqual({ on: true, at: '08:30' });
    await flip('event-reminder', false);
    expect(device().eventReminder.on).toBe(false);
    expect(screen.queryByTestId('btn-event-reminder-time')).toBeNull();
  });

  it('[BR-ST4] 오늘 할 것 알림은 켤 때 처음으로 시스템에 묻는다', async () => {
    phoneAllows(permission(false), permission(true));
    await renderApp(<SettingsScreen />);
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(isOn('event-reminder')).toBe(false);
    await flip('todo-reminder', true);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(isOn('todo-reminder')).toBe(true);
    expect(isOn('event-reminder')).toBe(true);
  });

  it('[BR-ST5] 허락하지 않으면 켜지지 않고, 그 뒤로는 기기 설정으로 가는 줄을 둔다', async () => {
    phoneAllows(permission(false), permission(false, false));
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderApp(<SettingsScreen />);
    expect(screen.queryByTestId('notifications-blocked')).toBeNull();
    await flip('todo-reminder', true);
    expect(alert).not.toHaveBeenCalled(); // 방금 거절한 사람에게 창으로 다시 부탁하지 않는다
    expect(device().todoReminder.on).toBe(false);
    expect(isOn('todo-reminder')).toBe(false);
    await tap('notifications-blocked');
    expect(open).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('toggle-event-reminder').props.disabled).toBe(true);
    // 설정에서 켜고 돌아온다
    phoneAllows(permission(true));
    await comeBack();
    expect(screen.queryByTestId('notifications-blocked')).toBeNull();
    expect(isOn('event-reminder')).toBe(true);
    expect(isOn('todo-reminder')).toBe(false);
  });
});

it('[regression] Android 의 스위치 손잡이는 시스템 색으로 두지 않고 흰색으로 정한다', async () => {
  const thumb = async () => { const view = await renderApp(<SettingsScreen />); const { props } = screen.getByTestId('toggle-event-reminder'); await view.unmount(); return props.thumbTintColor as string | undefined; };
  expect(await thumb()).toBeUndefined();
  const android = jest.replaceProperty(Platform, 'OS', 'android');
  expect(await thumb()).toBe(white);
  android.restore();
});

describe('[BR-PW1] 비밀번호 바꾸기', () => {
  const refuse = (code: string) => (changePassword as jest.Mock).mockRejectedValueOnce(Object.assign(new Error(code), { code }));
  const fill = async (current = 'old-secret', next = 'new-secret') => { await type('input-current-password', current); await type('input-new-password', next); };

  it('지금 비밀번호와 새 비밀번호를 받아 바꾸고 돌아간다', async () => {
    await renderApp(<PasswordScreen />);
    await fill();
    await tap('btn-password-save', 2);
    expect(changePassword).toHaveBeenCalledTimes(1);
    expect(changePassword).toHaveBeenCalledWith('old-secret', 'new-secret');
    expect(alert.mock.calls.at(-1)![0]).toBe('비밀번호를 바꿨어요');
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('[regression] 바꾸는 사이 밀어서 나가면, 바꿨다고만 알리고 그 앞의 화면은 닫지 않는다', async () => {
    let done = () => {};
    (changePassword as jest.Mock).mockReturnValueOnce(new Promise<void>(resolve => { done = resolve; }));
    const view = await renderApp(<PasswordScreen />);
    await fill();
    await tap('btn-password-save');
    await view.unmount();
    await act(async () => { done(); });
    expect(alert.mock.calls.at(-1)![0]).toBe('비밀번호를 바꿨어요');
    expect(router.back).not.toHaveBeenCalled();
  });

  it('지금 비밀번호가 틀리면 그 말을 하고, 적은 것은 그대로 둔다', async () => {
    refuse('auth/invalid-credential');
    await renderApp(<PasswordScreen />);
    await fill();
    await tap('btn-password-save');
    expect(screen.getByText('지금 비밀번호가 맞지 않아요')).toBeTruthy();
    expect(screen.getByTestId('input-new-password').props.value).toBe('new-secret');
    expect(router.back).not.toHaveBeenCalled();
  });

  it('[regression] Android 는 보이는 동안에만 비밀번호용 영문 자판을 쓴다. 가린 칸에 쓰면 적은 것이 드러난다', async () => {
    const android = jest.replaceProperty(Platform, 'OS', 'android');
    await renderApp(<PasswordScreen />);
    const field = () => { const { secureTextEntry, keyboardType } = screen.getByTestId('input-current-password').props; return { secureTextEntry, keyboardType }; };
    expect(field()).toEqual({ secureTextEntry: true, keyboardType: 'default' });
    await tap('input-current-password-show');
    expect(field()).toEqual({ secureTextEntry: false, keyboardType: 'visible-password' });
    await tap('input-current-password-show');
    expect(field()).toEqual({ secureTextEntry: true, keyboardType: 'default' });
    android.restore();
  });

  it('새 비밀번호가 짧으면 칸 아래에 알리고 보내지 않는다', async () => {
    await renderApp(<PasswordScreen />);
    await fill('old-secret', '123');
    await tap('btn-password-save');
    expect(screen.getByText('6자 이상으로 적어 주세요')).toBeTruthy();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('[BR-PW2] 지금 비밀번호를 잊었으면 내 메일로 재설정 메일을 보낸다', async () => {
    await renderApp(<PasswordScreen />);
    await tap('btn-forgot');
    expect(sendPasswordReset).toHaveBeenCalledWith('me@example.com');
    expect(alert.mock.calls.at(-1)![0]).toBe('메일을 보냈어요');
  });

  it('인터넷이 끊기면 누를 수 없다', async () => {
    await renderApp(<PasswordScreen />);
    await fill();
    await setOnline(false);
    await tap('btn-password-save');
    expect(changePassword).not.toHaveBeenCalled();
  });
});

it('앱 정보에서 약관과 문의로 가고, 메일 앱이 없으면 주소를 알려 준다', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no mail app'));
  await renderApp(<AboutScreen />);
  await tap('btn-privacy');
  expect(router.push).toHaveBeenCalledWith('/legal/privacy');
  await tap('btn-contact');
  await act(async () => {});
  expect(alert.mock.calls.at(-1)![0]).toBe('메일 앱을 열지 못했어요');
});
