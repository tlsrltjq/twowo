import { useCallback, useRef } from 'react';
import { ScrollView, ScrollViewProps, StyleProp, TextInput, View, ViewStyle } from 'react-native';

import { space } from './tokens';

interface FormScrollProps extends Omit<ScrollViewProps, 'contentContainerStyle' | 'onScroll' | 'onLayout' | 'onContentSizeChange'> {
  /** 칸들을 담는 안쪽의 모양 */
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * 폼을 담는 스크롤. 자판이 올라와 높이가 줄거나 다른 칸으로 옮겨 가면 쓰고 있는 칸이 보이도록 굴린다.
 * 손으로 굴리면 자판이 내려가므로 아래에 있는 저장 단추에 바로 닿는다.
 */
export function FormScroll({ contentStyle, children, ...rest }: FormScrollProps) {
  const scroll = useRef<ScrollView>(null);
  const content = useRef<View>(null);
  const at = useRef({ top: 0, height: 0 });

  const reveal = useCallback(() => {
    const input = TextInput.State.currentlyFocusedInput();
    if (!input || !content.current) return;
    input.measureLayout(content.current, (_x, y, _w, h) => {
      const { top, height } = at.current;
      // 칸이 보이는 높이보다 길면 윗부분을 맞춘다. 커서는 칸 안에서 스스로 따라온다.
      const bottom = Math.min(y + h + space[2], y + height);
      if (bottom > top + height) scroll.current?.scrollTo({ y: bottom - height, animated: true });
      else if (y < top) scroll.current?.scrollTo({ y, animated: true });
    }, () => {});
  }, []);

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" {...rest} ref={scroll} scrollEventThrottle={16}
      onScroll={e => { at.current.top = e.nativeEvent.contentOffset.y; }}
      onLayout={e => { at.current.height = e.nativeEvent.layout.height; reveal(); }}
      onContentSizeChange={reveal}
    >
      <View ref={content} style={contentStyle} onFocus={reveal}>{children}</View>
    </ScrollView>
  );
}
