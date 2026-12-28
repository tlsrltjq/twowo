import { useCallback, useRef } from 'react';
import { ScrollView, ScrollViewProps, StyleProp, TextInput, View, ViewStyle } from 'react-native';

import { space } from './tokens';

interface FormScrollProps extends Omit<ScrollViewProps, 'contentContainerStyle' | 'onScroll' | 'onLayout' | 'onContentSizeChange'> {
  /** 칸들을 담는 안쪽의 모양 */
  contentStyle?: StyleProp<ViewStyle>;
  /**
   * 쓰고 있는 칸이 보이더라도 되도록 끝까지 굴린다. 칸 아래에 눌러야 할 것이 있는 짧은 폼에 쓴다.
   * 작은 폰에서는 자판이 그것을 가려, 무엇이 빠졌는지 알 수 없다.
   */
  showRest?: boolean;
}

/**
 * 폼을 담는 스크롤. 자판이 올라와 높이가 줄거나 다른 칸으로 옮겨 가면 쓰고 있는 칸이 보이도록 굴린다.
 * 손으로 굴리면 자판이 내려가므로 아래에 있는 저장 단추에 바로 닿는다.
 */
export function FormScroll({ contentStyle, showRest = false, children, ...rest }: FormScrollProps) {
  const scroll = useRef<ScrollView>(null);
  const content = useRef<View>(null);
  const at = useRef({ top: 0, height: 0, full: 0 });

  const reveal = useCallback(() => {
    const input = TextInput.State.currentlyFocusedInput();
    if (!input || !content.current) return;
    input.measureLayout(content.current, (_x, y, _w, h) => {
      const { top, height, full } = at.current;
      if (showRest) {
        const to = Math.min(y, Math.max(0, full - height));
        if (to !== top) scroll.current?.scrollTo({ y: to, animated: true });
        return;
      }
      // 칸이 보이는 높이보다 길면 윗부분을 맞춘다. 커서는 칸 안에서 스스로 따라온다.
      const bottom = Math.min(y + h + space[2], y + height);
      if (bottom > top + height) scroll.current?.scrollTo({ y: bottom - height, animated: true });
      else if (y < top) scroll.current?.scrollTo({ y, animated: true });
    }, () => {});
  }, [showRest]);

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" {...rest} ref={scroll} scrollEventThrottle={16}
      onScroll={e => { at.current.top = e.nativeEvent.contentOffset.y; }}
      onLayout={e => { at.current.height = e.nativeEvent.layout.height; reveal(); }}
      onContentSizeChange={(_w, h) => { at.current.full = h; reveal(); }}
    >
      <View ref={content} style={contentStyle} onFocus={reveal}>{children}</View>
    </ScrollView>
  );
}
