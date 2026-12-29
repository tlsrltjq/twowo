import { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, StyleProp, ViewStyle } from 'react-native';

import { useKeyboardShown } from './useKeyboardShown';

interface AboveKeyboardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** 모달로 뜬 화면이 창보다 낮은 만큼(components/useModalOffset) */
  offset?: number;
}

/**
 * 글 칸이 있는 화면을 감싼다. 자판이 올라오면 그만큼 아래를 비운다.
 * Android 의 KeyboardAvoidingView 는 자판이 내려간 뒤에도 시스템 막대 높이만큼을 비워 두어, 맨 아래 칸이 떠 있게 된다. 그래서 자판이 있을 때만 켠다.
 */
export function AboveKeyboard({ children, style, offset = 0 }: AboveKeyboardProps) {
  const shown = useKeyboardShown();
  return (
    <KeyboardAvoidingView style={style} behavior="padding" keyboardVerticalOffset={offset} enabled={Platform.OS === 'ios' || shown}>
      {children}
    </KeyboardAvoidingView>
  );
}
