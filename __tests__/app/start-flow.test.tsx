import '../../test-utils/mocks';

import { act, fireEvent, screen } from '@testing-library/react-native';

import CoverStep from '../../app/(auth)/cover';
import LoginScreen from '../../app/(auth)/login';
import ProfileStep from '../../app/(auth)/profile';
import ResetScreen from '../../app/(auth)/reset';
import SignUpScreen from '../../app/(auth)/signup';
import SinceStep from '../../app/(auth)/since';
import WelcomeScreen from '../../app/(auth)/welcome';
import { typedEmail } from '../../components/start/typedEmail';
import { sendPasswordReset, signInWithEmail, signUpWithEmail } from '../../core/auth';
import { choosePhoto } from '../../core/photos/pick';
import { useAuthStore } from '../../core/stores/auth.store';
import { answerWrites, failNextWrite, holdWrites, pickOn, renderApp, resetApp, restoreApp, router, seed, setClock, setOnline, stored, tap } from '../../test-utils/app';

jest.mock('../../core/auth', () => ({ signUpWithEmail: jest.fn(async () => {}), signInWithEmail: jest.fn(async () => {}), sendPasswordReset: jest.fn(async () => {}), signOut: jest.fn(async () => {}) }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('../../core/photos/pick', () => ({ ...jest.requireActual('../../core/photos/pick'), choosePhoto: jest.fn() }));

const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const refuse = (work: unknown, code: string) => (work as jest.Mock).mockRejectedValueOnce(Object.assign(new Error(code), { code }));
const disabled = (id: string) => screen.getByTestId(id).props.accessibilityState.disabled as boolean;

beforeEach(() => {
  resetApp(); setClock('2026-12-28 21:00'); typedEmail.forget();
  useAuthStore.setState({ user: null, coupleId: null });
});
afterEach(restoreApp);

it('첫 화면에는 시작하기와 이미 계정이 있어요 둘만 있다', async () => {
  await renderApp(<WelcomeScreen />);
  expect(screen.getAllByRole('button')).toHaveLength(2);
  await tap('btn-start');
  expect(router.push).toHaveBeenLastCalledWith('/signup');
  await tap('btn-have-account');
  expect(router.push).toHaveBeenLastCalledWith('/login');
});

describe('[BR-SU2] 가입', () => {
  const fill = async (email = 'me@example.com', password = 'secret1') => { await type('input-email', email); await type('input-password', password); await tap('check-agree'); };

  it('약관에 동의해야 누를 수 있고, 이메일과 비밀번호만으로 가입한다', async () => {
    await renderApp(<SignUpScreen />);
    expect(screen.getByLabelText('5단계 가운데 1단계')).toBeTruthy();
    expect(screen.getByText('6자 이상')).toBeTruthy();
    await type('input-email', ' me@example.com '); await type('input-password', 'secret1');
    await tap('btn-signup');
    expect(signUpWithEmail).not.toHaveBeenCalled();
    await tap('check-agree');
    await tap('btn-signup', 2);
    expect(signUpWithEmail).toHaveBeenCalledTimes(1);
    expect(signUpWithEmail).toHaveBeenCalledWith('me@example.com', 'secret1');
  });

  it('약관은 펼쳐서 각각 읽을 수 있다', async () => {
    await renderApp(<SignUpScreen />);
    expect(screen.queryByTestId('btn-legal-terms')).toBeNull();
    await tap('btn-agree-open');
    await tap('btn-legal-privacy');
    expect(router.push).toHaveBeenCalledWith('/legal/privacy');
  });

  it('이메일 형식과 비밀번호 길이는 칸 아래에 알린다', async () => {
    await renderApp(<SignUpScreen />);
    await fill('me@', '12345');
    await tap('btn-signup');
    expect(screen.getByText('이메일 주소를 다시 확인해 주세요')).toBeTruthy();
    expect(screen.getByText('6자 이상으로 적어 주세요')).toBeTruthy();
    expect(signUpWithEmail).not.toHaveBeenCalled();
  });

  it('이미 가입한 이메일이면 로그인으로 가는 단추를 주고, 적은 이메일을 이어 쓴다', async () => {
    refuse(signUpWithEmail, 'auth/email-already-in-use');
    const view = await renderApp(<SignUpScreen />);
    await fill();
    await tap('btn-signup');
    expect(screen.getByText('이미 가입한 이메일이에요')).toBeTruthy();
    await tap('btn-to-login');
    expect(router.replace).toHaveBeenCalledWith('/login');
    expect(screen.getByTestId('input-password').props.value).toBe(''); // 남겨 두면 iOS 가 틀린 비밀번호를 저장할지 묻는다
    await view.unmount();
    await renderApp(<LoginScreen />);
    expect(screen.getByTestId('input-email').props.value).toBe('me@example.com');
  });

  it('비밀번호는 눈 모양을 눌러야 보인다', async () => {
    await renderApp(<SignUpScreen />);
    expect(screen.getByTestId('input-password').props.secureTextEntry).toBe(true);
    await tap('input-password-show');
    expect(screen.getByTestId('input-password').props.secureTextEntry).toBe(false);
  });

  it('인터넷이 끊기면 단추를 막고 까닭을 적는다', async () => {
    await renderApp(<SignUpScreen />);
    await fill();
    await setOnline(false);
    expect(screen.getByText('인터넷 연결을 확인해 주세요')).toBeTruthy();
    expect(disabled('btn-signup')).toBe(true);
  });
});

describe('[BR-SU2] 로그인', () => {
  it('어느 쪽이 틀렸는지 알려 주지 않고, 다시 적을 수 있다', async () => {
    refuse(signInWithEmail, 'auth/invalid-credential');
    await renderApp(<LoginScreen />);
    await type('input-email', 'me@example.com'); await type('input-password', 'wrong');
    await tap('btn-login');
    expect(screen.getByText('이메일이나 비밀번호가 맞지 않아요')).toBeTruthy();
    await type('input-password', 'right');
    await tap('btn-login');
    expect(signInWithEmail).toHaveBeenLastCalledWith('me@example.com', 'right');
    expect(screen.queryByTestId('save-failed')).toBeNull();
  });

  it('들어간 뒤 계정을 확인하는 동안에도 진행 표시를 둔다', async () => {
    await renderApp(<LoginScreen />);
    await act(async () => { useAuthStore.setState({ loading: true, signingIn: true }); });
    expect(screen.getByTestId('btn-login').props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(screen.queryByTestId('btn-back')).toBeNull();
  });
});

describe('[BR-PW2] 비밀번호를 잊었을 때', () => {
  it('적던 이메일을 이어 쓰고, 보낸 뒤에는 가입했는지와 무관하게 같은 말을 한다', async () => {
    const view = await renderApp(<LoginScreen />);
    await type('input-email', 'me@example.com'); await type('input-password', 'wrong');
    await tap('btn-forgot');
    expect(router.push).toHaveBeenCalledWith('/reset');
    expect(screen.getByTestId('input-password').props.value).toBe('');
    await view.unmount();
    await renderApp(<ResetScreen />);
    await tap('btn-reset');
    expect(sendPasswordReset).toHaveBeenCalledWith('me@example.com');
    expect(screen.getByText('메일을 보냈어요')).toBeTruthy();
    await tap('btn-reset-done');
    expect(router.back).toHaveBeenCalled();
  });

  it('보내지 못하면 까닭을 적고 그대로 남는다', async () => {
    refuse(sendPasswordReset, 'auth/too-many-requests');
    await renderApp(<ResetScreen />);
    await type('input-email', 'me@example.com');
    await tap('btn-reset');
    expect(screen.getByText('잠시 뒤에 다시 해 주세요')).toBeTruthy();
    expect(screen.queryByText('메일을 보냈어요')).toBeNull();
  });
});

describe('[BR-SU1] 이름과 프로필', () => {
  it('이름을 적어야 넘어가고, 사진은 없어도 된다', async () => {
    useAuthStore.setState({ user: { uid: 'u1', email: 'me@example.com' } as never, needsName: true });
    await renderApp(<ProfileStep />);
    expect(screen.getByLabelText('5단계 가운데 2단계')).toBeTruthy();
    expect(disabled('btn-profile-save')).toBe(true);
    await type('input-profile-name', '민서');
    await tap('btn-profile-save');
    expect(stored('users/u1')).toMatchObject({ displayName: '민서' });
    expect(useAuthStore.getState().needsName).toBe(false);
  });
});

describe('연결한 뒤의 두 걸음', () => {
  const at = (setup: 'since' | 'cover') => useAuthStore.setState({ user: { uid: 'u1', email: 'me@example.com' } as never, coupleId: 'c1', setup });
  const step = () => useAuthStore.getState().setup;

  it('[BR-SU1] 연결됐음을 알리고 사귄 날을 받는다', async () => {
    resetApp({ anniversaryDate: null }); at('since');
    await renderApp(<SinceStep />);
    expect(screen.getByText('지우와 연결됐어요. 언제부터 만났어요?')).toBeTruthy();
    await pickOn('picker-since', 2026, 12, 1);
    expect(screen.getByTestId('since-days')).toHaveTextContent('28일째');
    await tap('btn-since-save');
    expect((stored('couples/c1')!.anniversaryDate as { toDate(): Date }).toDate().toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(step()).toBe('cover');
  });

  it('[regression] [BR-AN1] 달력에 표시된 오늘이 곧 고른 날이라, 오늘부터 만난 두 사람은 그대로 다음을 누른다', async () => {
    resetApp({ anniversaryDate: null }); at('since');
    await renderApp(<SinceStep />);
    expect(screen.getByTestId('since-days')).toHaveTextContent('1일째');
    await tap('btn-since-save');
    expect((stored('couples/c1')!.anniversaryDate as { toDate(): Date } | null)?.toDate().toISOString()).toBe('2026-12-28T00:00:00.000Z');
  });

  it('[BR-SU1] 건너뛸 수 있다', async () => {
    resetApp({ anniversaryDate: null }); at('since');
    await renderApp(<SinceStep />);
    await tap('btn-skip');
    expect(stored('couples/c1')!.anniversaryDate).toBeNull();
    expect(step()).toBe('cover');
  });

  it('[BR-SU1] 상대가 먼저 정했으면 확인만 받는다. 고칠 수도 있다', async () => {
    at('since');
    await renderApp(<SinceStep />);
    expect(screen.getByText('지우가 1월 15일로 정했어요')).toBeTruthy();
    expect(screen.getByText('오늘이 348일째예요. 맞나요?')).toBeTruthy();
    await tap('btn-change');
    expect(screen.getByTestId('picker-since')).toBeTruthy();
    await tap('btn-back');
    await tap('btn-agree');
    expect(step()).toBe('cover');
  });

  it('[BR-SU1] 내가 고르는 사이 상대가 정해도 고르던 것을 잃지 않고, 저장하는 순간에도 화면이 바뀌지 않는다', async () => {
    resetApp({ anniversaryDate: null }); at('since');
    await renderApp(<SinceStep />);
    await pickOn('picker-since', 2026, 12, 1);
    await act(async () => { seed('couples/c1', { ...stored('couples/c1'), anniversaryDate: new Date('2026-11-01T00:00:00Z') }); });
    expect(screen.getByTestId('since-days')).toHaveTextContent('28일째');
    failNextWrite('update');
    await tap('btn-since-save');
    expect(screen.getByTestId('save-failed')).toBeTruthy();
    expect(step()).toBe('since');
  });

  it('[regression] [BR-SU1] 저장이 늦게 끝나도 그다음 걸음을 건너뛰지 않고, 저장하는 사이 상대가 정해도 화면이 바뀌지 않는다', async () => {
    resetApp({ anniversaryDate: null }); at('since');
    await renderApp(<SinceStep />);
    holdWrites();
    await tap('btn-since-save'); // 달력을 건드리지 않고 표시된 오늘로
    await act(async () => { seed('couples/c1', { ...stored('couples/c1'), anniversaryDate: new Date('2026-11-01T00:00:00Z') }); });
    expect(screen.getByTestId('since-days')).toBeTruthy();
    await tap('btn-skip');
    expect(step()).toBe('cover');
    await answerWrites(true);
    expect(step()).toBe('cover');
  });

  it('[regression] [BR-SU1] 커버를 고르고 올리는 사이 상대가 먼저 걸어도 화면이 바뀌지 않고, 올리는 동안에는 뒤로 가지 못한다', async () => {
    resetApp({ coverPhoto: null }); at('cover');
    let picked = (_: unknown) => {};
    (choosePhoto as jest.Mock).mockReturnValueOnce(new Promise(resolve => { picked = resolve; }));
    await renderApp(<CoverStep />);
    await tap('btn-cover-pick');
    await act(async () => { seed('couples/c1', { ...stored('couples/c1'), coverPhoto: { ref: 'fsphoto:c1/theirs', thumb: 'data:image/jpeg;base64,VA==', by: 'u2' } }); });
    expect(screen.queryByText('지우가 이 사진을 걸었어요')).toBeNull();
    let encoded = (_: unknown) => {};
    require('expo-image-manipulator').manipulateAsync.mockImplementationOnce(() => new Promise(resolve => { encoded = resolve; }));
    await act(async () => { picked({ uri: 'file:///mine.jpg', width: 1200, height: 900 }); });
    expect(screen.queryByTestId('btn-back')).toBeNull(); // 올리는 중
    await act(async () => { encoded({ uri: 'file:///out.jpg', base64: 'QUJD', width: 1200, height: 900 }); });
    expect(stored('couples/c1')!.coverPhoto).toMatchObject({ by: 'u1' });
    expect(step()).toBeNull();
  });

  it('[BR-SU1] 상대가 건 커버는 확인만 받고, 없으면 고르거나 건너뛴다', async () => {
    at('cover');
    const view = await renderApp(<CoverStep />);
    expect(screen.getByText('지우가 이 사진을 걸었어요')).toBeTruthy();
    await tap('btn-agree');
    expect(step()).toBeNull();
    await view.unmount();

    resetApp({ coverPhoto: null }); at('cover');
    await renderApp(<CoverStep />);
    expect(screen.getByText('첫 화면에 걸 사진')).toBeTruthy();
    (choosePhoto as jest.Mock).mockResolvedValueOnce({ uri: 'file:///mine.jpg', width: 1200, height: 900 });
    await tap('btn-cover-pick');
    expect(stored('couples/c1')!.coverPhoto).toMatchObject({ by: 'u1' });
    expect(step()).toBeNull();
  });
});
