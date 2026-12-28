import { render, screen } from '@testing-library/react-native';

import { Text } from '../Text';
import { textScale } from '../tokens';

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
});
