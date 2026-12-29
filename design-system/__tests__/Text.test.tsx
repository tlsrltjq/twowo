import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { Text } from '../Text';
import { textScale } from '../tokens';

/** 낱말 안의 글자 사이에 넣는 보이지 않는 이음표를 눈에 보이게 바꾼다 */
const shown = (node: { children: unknown[] }) => node.children.map(child => (typeof child === 'string' ? child.replace(/\u2060/g, '·') : child)).join('');

afterEach(() => { jest.restoreAllMocks(); });

describe('글자', () => {
  it('한국어를 낱말 가운데서 끊지 않고, 휴대폰의 글자 크기를 두 배까지 따라간다', async () => {
    await render(<Text>둘이 처음 해본 일</Text>);
    expect(screen.getByText('둘이 처음 해본 일').props).toMatchObject({ lineBreakStrategyIOS: 'hangul-word', maxFontSizeMultiplier: textScale.body });
  });

  it('자리가 정해진 글자는 덜 커진다', async () => {
    await render(<Text tight>오늘의 밥</Text>);
    expect(screen.getByText('오늘의 밥').props.maxFontSizeMultiplier).toBe(textScale.tight);
    expect(textScale.tight).toBeLessThan(textScale.body);
  });

  describe('Android', () => {
    beforeEach(() => { jest.replaceProperty(Platform, 'OS', 'android'); });

    it('낱말 안의 글자를 이어 두고, 소리로는 원래 글을 읽는다', async () => {
      const name = '워터파크';
      await render(<Text testID="t">{name}에서 {12}월 PC방, OK!</Text>);
      const text = screen.getByTestId('t');
      expect(shown(text)).toBe('워·터·파·크·에·서 12·월 PC·방, OK!');
      expect(text.props.accessibilityLabel).toBe('워터파크에서 12월 PC방, OK!');
    });

    it('[regression] 글이 바뀌거나 비면 읽을 이름도 함께 바뀐다. 이름을 빼기만 하면 Android 는 앞의 이름을 계속 읽는다', async () => {
      const view = await render(<Text testID="t">한강 피크닉</Text>);
      await view.rerender(<Text testID="t">{''}</Text>);
      expect(screen.getByTestId('t').props.accessibilityLabel).toBe('');
      await view.rerender(<Text testID="t">12:30</Text>);
      expect(screen.getByTestId('t').props.accessibilityLabel).toBe('12:30');
    });

    it('이을 것이 없는 글과 따로 준 이름은 그대로 둔다', async () => {
      await render(<><Text testID="plain">ABC 123</Text><Text testID="named" accessibilityLabel="함께한 날">사귄 날</Text></>);
      expect(shown(screen.getByTestId('plain'))).toBe('ABC 123');
      expect(screen.getByTestId('plain').props.accessibilityLabel).toBe('ABC 123');
      expect(screen.getByTestId('named').props.accessibilityLabel).toBe('함께한 날');
    });

    it('[regression] 작은 제목의 글자 사이를 띄우지 않는다. 띄우면 폭을 모자라게 재서 자리가 있어도 두 줄로 나뉜다', () => {
      jest.isolateModules(() => {
        // 토큰의 값은 파일을 처음 읽을 때 정해진다
        jest.replaceProperty(jest.requireActual<typeof import('react-native')>('react-native').Platform, 'OS', 'android');
        const { typography } = jest.requireActual<typeof import('../tokens')>('../tokens');
        expect(typography.label).not.toHaveProperty('letterSpacing');
      });
    });

    it('글 안에 다른 모양의 글이 섞여 있어도 저마다 잇는다', async () => {
      await render(<Text testID="outer">내일 <Text testID="inner">오늘</Text></Text>);
      expect(shown(screen.getByTestId('inner'))).toBe('오·늘');
      expect(screen.getByTestId('outer').children[0]).toBe('내\u2060일 ');
    });
  });
});
