import { Platform, Text as NativeText, TextProps } from 'react-native';

import { keepWords } from './keepWords';
import { textScale } from './tokens';

interface Props extends TextProps {
  /** 자리가 정해진 글자(머리말, 알약, 달력 칸). 휴대폰의 글자를 크게 해도 조금만 커진다. */
  tight?: boolean;
}

/** 앱의 모든 글자. 한국어를 낱말 가운데서 끊지 않고, 휴대폰의 글자 크기를 정한 만큼만 따라간다. */
export function Text({ tight = false, children, ...rest }: Props) {
  const words = Platform.OS === 'android' ? keepWords(children) : { children };
  return <NativeText lineBreakStrategyIOS="hangul-word" maxFontSizeMultiplier={tight ? textScale.tight : textScale.body} {...words} {...rest} />;
}
