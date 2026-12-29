import '../../test-utils/mocks';

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Platform, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { Sheet } from '../Sheet';

const onClose = jest.fn();
const open = (props: Partial<Parameters<typeof Sheet>[0]> = {}) => (
  <Sheet visible onClose={onClose} testID="sheet" {...props}><Text>안쪽</Text></Sheet>
);

/** 손가락이 (0, 0)에서 y 까지 ms 동안 내려간 것으로 친다 */
const touch = (y: number, ms = 400) => ({
  nativeEvent: {},
  touchHistory: {
    numberActiveTouches: 1, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: ms,
    touchBank: [{
      touchActive: true, startPageX: 0, startPageY: 0, startTimeStamp: 0,
      previousPageX: 0, previousPageY: 0, previousTimeStamp: 0, currentPageX: 0, currentPageY: y, currentTimeStamp: ms,
    }],
  },
});
async function drag(y: number, ms?: number) {
  const { props } = screen.getByTestId('sheet-grip');
  await act(async () => {
    props.onResponderGrant(touch(0));
    props.onResponderMove(touch(y, ms));
    props.onResponderRelease(touch(y, ms));
  });
}

describe('Sheet', () => {
  beforeEach(() => { jest.useFakeTimers(); onClose.mockClear(); });
  afterEach(() => jest.useRealTimers());

  it('[regression] 손잡이는 누르는 순간 나선다. Modal 이 먼저 차지하면 끌어내려도 닫히지 않는다', async () => {
    await render(open());
    expect(screen.getByTestId('sheet-grip').props.onStartShouldSetResponder(touch(0))).toBe(true);
  });

  it('손잡이를 충분히 끌어내리거나 빠르게 튕기면 닫고, 조금 내리면 그대로다', async () => {
    await render(open());
    await drag(60);
    expect(onClose).not.toHaveBeenCalled();
    await drag(120);
    expect(onClose).toHaveBeenCalledTimes(1);
    await drag(60, 20);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('[regression] 시트가 화면을 채워도 손잡이를 알림 센터가 내려오는 맨 위에 두지 않는다', async () => {
    const on = (clock: number) => <SafeAreaInsetsContext.Provider value={{ top: clock, right: 0, bottom: 0, left: 0 }}>{open()}</SafeAreaInsetsContext.Provider>;
    const above = () => StyleSheet.flatten(screen.getByTestId('sheet').props.style).marginTop;
    const view = await render(on(20)); // iPhone SE. 맨 위에서 40pt 까지를 끌면 알림 센터가 내려온다
    expect(above()).toBeGreaterThan(40);
    await view.rerender(on(62)); // 시계 자리가 넓은 iPhone 은 그 아래면 된다
    expect(above()).toBe(62);
  });

  it('[regression] 자판이 떠 자리가 모자랄 때 버리는 곳이 없게, 아래 여백은 스크롤 안쪽에 둔다', async () => {
    await render(open());
    expect(StyleSheet.flatten(screen.getByTestId('sheet').props.style).paddingBottom).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByText('안쪽').parent!.props.style).paddingBottom).toBeGreaterThan(0);
  });

  it('바깥을 누르거나 화면 읽기의 닫는 손짓으로 닫는다. 저장하는 동안에는 닫히지 않는다', async () => {
    const view = await render(open());
    await fireEvent.press(screen.getByTestId('sheet-backdrop', { includeHiddenElements: true }));
    await fireEvent(screen.getByTestId('sheet'), 'accessibilityEscape');
    expect(onClose).toHaveBeenCalledTimes(2);
    await view.rerender(open({ locked: true }));
    await fireEvent(screen.getByTestId('sheet'), 'accessibilityEscape');
    await drag(200);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('닫으면 내려가는 동안 마지막 모습을 두었다가 치우고, 그 사이에 다시 열면 남는다', async () => {
    const view = await render(open());
    const closed = <Sheet visible={false} onClose={onClose} testID="sheet">{null}</Sheet>;
    await view.rerender(closed);
    expect(screen.getByText('안쪽')).toBeTruthy();
    await view.rerender(open());
    await act(async () => { jest.advanceTimersByTime(1000); });
    expect(screen.getByText('안쪽')).toBeTruthy();
    await view.rerender(closed);
    await act(async () => { jest.advanceTimersByTime(1000); });
    expect(screen.queryByText('안쪽')).toBeNull();
  });

  describe('글 칸을 고른 채로 열 때', () => {
    const input = { blur: jest.fn(), focus: jest.fn(), measureLayout: jest.fn() };
    let front: (() => void) | undefined;
    beforeEach(() => {
      jest.clearAllMocks(); front = undefined;
      jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(input as never);
      jest.spyOn(AppState, 'addEventListener').mockImplementation((type, listener) => { if (type === 'blur') front = listener as () => void; return { remove: jest.fn() } as never; });
    });
    afterEach(() => { jest.restoreAllMocks(); });
    const withInput = (visible = true) => <Sheet visible={visible} onClose={onClose} testID="sheet"><TextInput testID="input" /></Sheet>;
    /** 고른 것은 안쪽부터 바깥까지 차례로 전해진다. fireEvent 는 처음 만난 곳에서 멈춘다. */
    const choose = () => act(async () => { for (let at: ReturnType<typeof screen.getByTestId> | null = screen.getByTestId('input'); at; at = at.parent) at.props.onFocus?.({ nativeEvent: {} }); });

    it('[regression] Android 는 시트의 창이 앞에 나온 뒤 한 번 더 골라야 자판이 올라온다', async () => {
      jest.replaceProperty(Platform, 'OS', 'android');
      const view = await render(withInput());
      await choose();
      expect(input.focus).not.toHaveBeenCalled();
      await act(async () => { front!(); });
      expect(input.blur).toHaveBeenCalledTimes(1);
      expect(input.focus).toHaveBeenCalledTimes(1);
      // 다시 고르면서 온 focus 에는 또 부르지 않는다
      await choose();
      expect(input.focus).toHaveBeenCalledTimes(1);

      // 창이 먼저 나온 때도 같다
      await view.rerender(withInput(false));
      await view.rerender(withInput());
      await act(async () => { front!(); });
      expect(input.focus).toHaveBeenCalledTimes(1);
      await choose();
      expect(input.focus).toHaveBeenCalledTimes(2);
    });

    it('iOS 는 스스로 올라오므로 건드리지 않는다', async () => {
      await render(withInput());
      await choose();
      expect(front).toBeUndefined();
      expect(input.focus).not.toHaveBeenCalled();
    });
  });
});
