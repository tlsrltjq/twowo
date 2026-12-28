import { fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView, TextInput } from 'react-native';

import { FormScroll } from '../FormScroll';

const scrollTo = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype.scrollTo;

/** 작은 폰에서 자판이 열린 모습. 보이는 높이는 231, 쓰고 있는 칸은 위에서 72~124 에 있다. */
async function keyboardOpens(content: number, showRest: boolean) {
  jest.spyOn(TextInput.State, 'currentlyFocusedInput')
    .mockReturnValue({ measureLayout: (_to: unknown, done: (x: number, y: number, w: number, h: number) => void) => done(0, 72, 335, 52) } as never);
  await render(<FormScroll testID="form" showRest={showRest}><TextInput /></FormScroll>);
  await fireEvent(screen.getByTestId('form'), 'contentSizeChange', 335, content);
  scrollTo.mockClear();
  await fireEvent(screen.getByTestId('form'), 'layout', { nativeEvent: { layout: { height: 231 } } });
}

afterEach(() => { jest.restoreAllMocks(); });

describe('폼을 담는 스크롤', () => {
  it('쓰고 있는 칸이 이미 보이면 굴리지 않는다', async () => {
    await keyboardOpens(290, false);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('아래에 눌러야 할 것이 있는 폼은 끝까지 보이게 굴린다', async () => {
    await keyboardOpens(290, true);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 59, animated: true });
  });

  it('끝까지 굴리면 쓰고 있는 칸이 사라질 때는 그 칸을 맨 위에 둔다', async () => {
    await keyboardOpens(600, true);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 72, animated: true });
  });
});
