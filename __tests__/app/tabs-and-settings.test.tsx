import '../../test-utils/mocks';

import { act, fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import TabsLayout from '../../app/(tabs)/_layout';
import FeaturesScreen from '../../app/settings/features';
import SinceScreen from '../../app/settings/since';
import { setSince } from '../../core/couple/since';
import { answerWrites, cover, failNextWrite, holdWrites, pickOn, refocus, renderApp, resetApp, restoreApp, router, seed, setClock, setOnline, setPath, stored, tap } from '../../test-utils/app';

beforeEach(() => { resetApp(); setClock('2026-12-28 21:00'); });
afterEach(restoreApp);

describe('탭', () => {
  const partnerSays = (text: string) => seed(`couples/c1/messages/${text}`, { senderId: 'u2', type: 'text', text, createdAt: new Date() });

  it('[BR-TB1] 네 탭이 정해진 순서로 있다', async () => {
    await renderApp(<TabsLayout />);
    expect(['today', 'chat', 'calendar', 'us'].map(id => screen.getByTestId(`tab-${id}`).props.accessibilityLabel)).toEqual(['오늘', '채팅', '캘린더', '우리']);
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

  it('[BR-AN1] 아직 오지 않은 날은 정할 수 없다', async () => {
    await expect(setSince('c1', '2026-12-29')).rejects.toThrow('오늘까지만');
    await expect(setSince('c1', '2026/12/01')).rejects.toThrow('오늘까지만');
  });
});
