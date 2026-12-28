import '../../test-utils/mocks';

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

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
});
