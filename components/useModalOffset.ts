import { useCallback, useState } from 'react';
import { LayoutChangeEvent, useWindowDimensions } from 'react-native';

/**
 * 아래에서 올라온 화면(presentation: 'modal')은 창보다 짧고 위쪽이 비어 있다. KeyboardAvoidingView 는 이것을 몰라
 * 그만큼 덜 올라가고, 맨 아래 칸이 키보드에 가린다. 화면 맨 바깥에 onLayout 을, KeyboardAvoidingView 에 나머지를 준다.
 */
export function useModalOffset() {
  const { height } = useWindowDimensions();
  const [own, setOwn] = useState<number | null>(null);
  return {
    onLayout: useCallback((e: LayoutChangeEvent) => setOwn(e.nativeEvent.layout.height), []),
    keyboardVerticalOffset: own === null ? 0 : Math.max(0, height - own),
  };
}
