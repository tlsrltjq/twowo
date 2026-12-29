import '../../test-utils/mocks';

import { act, fireEvent, screen, userEvent } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import TabsLayout from '../../app/(tabs)/_layout';
import FeaturesScreen from '../../app/settings/features';
import SinceScreen from '../../app/settings/since';
import { setSince } from '../../core/couple/since';
import { size, typography } from '../../design-system/tokens';
import { answerWrites, cover, failNextWrite, holdWrites, pickOn, refocus, renderApp, resetApp, restoreApp, router, seed, setClock, setOnline, setPath, stored, tabPressed, tap } from '../../test-utils/app';

beforeEach(() => { resetApp(); setClock('2026-12-28 21:00'); });
afterEach(restoreApp);

describe('탭', () => {
  const partnerSays = (text: string) => seed(`couples/c1/messages/${text}`, { senderId: 'u2', type: 'text', text, createdAt: new Date() });

  it('[BR-TB1] 네 탭이 정해진 순서로 있다', async () => {
    await renderApp(<TabsLayout />);
    expect(['today', 'chat', 'calendar', 'us'].map(id => screen.getByTestId(`tab-${id}`).props.accessibilityLabel)).toEqual(['오늘', '채팅', '캘린더', '우리']);
  });

  it('[regression] Android 에서 글자를 키우면 탭 이름이 아래 시스템 단추에 가려지지 않게 막대도 높아진다', async () => {
    const height = () => StyleSheet.flatten(screen.getByTestId('tab-bar').props.style).height;
    const text = jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width: 360, height: 800, scale: 3, fontScale: 2 });
    await renderApp(<TabsLayout />);
    expect(height()).toBeUndefined(); // iOS 는 기본 높이 그대로
    const android = jest.replaceProperty(Platform, 'OS', 'android');
    await screen.rerender(<TabsLayout key="android" />);
    expect(height()).toBe(size.tabBar + typography.tiny.lineHeight);
    text.mockReturnValue({ width: 360, height: 800, scale: 3, fontScale: 1 });
    await screen.rerender(<TabsLayout key="android-1" />);
    expect(height()).toBe(size.tabBar);
    android.restore();
  });

  it.each(['ios', 'android'] as const)('[regression] 탭을 천천히 눌러도 바뀐다: %s', async os => {
    const phone = jest.replaceProperty(Platform, 'OS', os);
    await renderApp(<TabsLayout />);
    await userEvent.longPress(screen.getByTestId('tab-chat'), { duration: 800 });
    expect(tabPressed()).toBe(true);
    phone.restore();
  });

  it('[BR-TB2] 읽지 않은 말이 있으면 채팅에 점이 붙고, 소리로도 알 수 있다', async () => {
    await renderApp(<TabsLayout />);
    expect(screen.queryByTestId('tab-chat-dot')).toBeNull();
    await act(async () => partnerSays('밥 먹었어?'));
    expect(screen.getByTestId('tab-chat-dot')).toBeTruthy();
    expect(screen.getByLabelText('채팅, 새로 온 말이 있어요')).toBeTruthy();
    setPath('/chat');
    await screen.rerender(<TabsLayout />);
    expect(screen.queryByTestId('tab-chat-dot')).toBeNull();
  });
});

describe('쓰는 기능', () => {
  const isOn = (id: string) => screen.getByTestId(`switch-${id}`).props.value as boolean;
  const flip = (id: string, on: boolean) => fireEvent(screen.getByTestId(`switch-${id}`), 'valueChange', on);

  it('[BR-L2] 고른 적이 없으면 켜져 있고, 끄면 기록이 남는다고 알린다', async () => {
    await renderApp(<FeaturesScreen />);
    expect(screen.getByText('지우에게도 함께 적용돼요')).toBeTruthy();
    expect(isOn('couple-bingo')).toBe(true);
    await flip('couple-bingo', false);
    expect(stored('featureSettings/c1_couple-bingo')).toMatchObject({ enabled: false });
    expect(isOn('couple-bingo')).toBe(false);
    expect(screen.getByText('꺼 두었어요. 남긴 기록은 지워지지 않아요')).toBeTruthy();
  });

  it('[BR-L2] 저장하지 못하면 스위치를 되돌리고 알린다', async () => {
    await renderApp(<FeaturesScreen />);
    failNextWrite();
    await flip('couple-bingo', false);
    expect(isOn('couple-bingo')).toBe(true);
    expect(screen.getByTestId('save-failed')).toBeTruthy();
  });

  it('인터넷이 끊기면 스위치를 막는다', async () => {
    await renderApp(<FeaturesScreen />);
    await setOnline(false);
    expect(screen.getByTestId('switch-couple-bingo').props.disabled).toBe(true);
  });
});

it('[regression] 끊김 띠는 머리말 아래에 자리를 차지해 뒤로 버튼을 덮지 않는다', async () => {
  await renderApp(<FeaturesScreen />);
  await setOnline(false);
  expect(StyleSheet.flatten(screen.getByTestId('offline-strip').props.style).position).toBeUndefined();
  await fireEvent.press(screen.getByTestId('btn-back'));
  expect(router.back).toHaveBeenCalled();
});

describe('사귄 날', () => {
  it('[BR-AN1] 고르면 며칠째인지 바로 보여 주고, 저장하면 돌아간다', async () => {
    await renderApp(<SinceScreen />);
    expect(screen.getByTestId('since-days')).toHaveTextContent('348일째');
    await tap('btn-since-save');
    expect(router.back).not.toHaveBeenCalled();
    await pickOn('picker-since', 2026, 12, 28, 12);
    expect(screen.getByTestId('since-days')).toHaveTextContent('1일째');
    await tap('btn-since-save', 2);
    expect(router.back).toHaveBeenCalledTimes(1);
    const saved = stored('couples/c1')!.anniversaryDate as { toDate(): Date };
    expect(saved.toDate().toISOString()).toBe('2026-12-28T00:00:00.000Z');
  });

  it('[regression] 저장하는 사이 밀어서 나가면, 끝났을 때 그 앞의 화면까지 닫지 않는다', async () => {
    const view = await renderApp(<SinceScreen />);
    await pickOn('picker-since', 2026, 12, 28, 12);
    holdWrites();
    await tap('btn-since-save');
    await view.unmount();
    await answerWrites(true);
    expect(router.back).not.toHaveBeenCalled();
  });

  it('[regression] 저장하는 사이 알림을 눌러 다른 화면이 위에 열렸으면, 그 화면을 닫지 않고 돌아왔을 때 이 화면을 닫는다', async () => {
    await renderApp(<SinceScreen />);
    await pickOn('picker-since', 2026, 12, 28, 12);
    holdWrites();
    await tap('btn-since-save');
    cover();
    await answerWrites(true);
    expect(router.back).not.toHaveBeenCalled();
    await refocus();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('[regression] Android 의 달력은 창이라, 닫은 뒤에도 고른 날이 보이고 그것을 눌러 다시 연다', async () => {
    const android = jest.replaceProperty(Platform, 'OS', 'android');
    await renderApp(<SinceScreen />);
    expect(screen.getByLabelText('날짜 2026년 1월 15일')).toBeTruthy();
    expect(screen.queryByTestId('picker-since')).toBeNull(); // 들어오자마자 창이 뜨지 않는다
    await tap('input-since');
    await fireEvent(screen.getByTestId('picker-since'), 'dismiss');
    expect(screen.queryByTestId('picker-since')).toBeNull();
    await tap('input-since');
    await pickOn('picker-since', 2026, 12, 1);
    expect(screen.queryByTestId('picker-since')).toBeNull();
    expect(screen.getByLabelText('날짜 2026년 12월 1일')).toBeTruthy();
    expect(screen.getByLabelText('28일째')).toBeTruthy();
    await tap('btn-since-save', 2);
    expect(router.back).toHaveBeenCalledTimes(1);
    android.restore();
  });

  it('[regression] Android 에서는 날짜 줄과 며칠째를 넉넉히 띄운다. 좁히는 것은 달력이 펼쳐진 iPhone 뿐이다', async () => {
    const gapOn = async (os: 'ios' | 'android') => {
      const phone = jest.replaceProperty(Platform, 'OS', os);
      const view = await renderApp(<SinceScreen />);
      const { gap } = StyleSheet.flatten(screen.getByTestId('since-days').parent!.parent!.props.contentContainerStyle);
      await view.unmount(); phone.restore();
      return gap as number;
    };
    expect(await gapOn('android')).toBeGreaterThan(await gapOn('ios'));
  });

  it('[BR-AN1] 아직 오지 않은 날은 정할 수 없다', async () => {
    await expect(setSince('c1', '2026-12-29')).rejects.toThrow('오늘까지만');
    await expect(setSince('c1', '2026/12/01')).rejects.toThrow('오늘까지만');
  });
});
