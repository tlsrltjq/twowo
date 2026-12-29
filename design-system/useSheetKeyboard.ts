import { useEffect, useMemo } from 'react';
import { AppState, Platform, TextInput } from 'react-native';

/**
 * 글 칸을 고른 채로 여는 시트(autoFocus)의 자판. Android 는 시트의 창이 앞에 나오기 전에 고른 칸에는 자판을 올려 주지 않는다.
 * 그래서 창이 나오면(그때 앱의 창이 blur 된다) 한 번 더 고른다. 돌려주는 것은 시트 안쪽에 onFocus 로 준다. iOS 에는 필요 없다.
 */
export function useSheetKeyboard(visible: boolean): (() => void) | undefined {
  const at = useMemo(() => ({ front: false, chosen: false }), []);
  /** 둘 가운데 늦게 온 쪽이 부른다 */
  const raise = () => {
    if (!at.front || !at.chosen) return;
    const input = TextInput.State.currentlyFocusedInput();
    // 이미 고른 칸은 다시 골라도 아무 일이 없어, 한 번 놓았다가 고른다.
    input?.blur();
    input?.focus();
  };

  useEffect(() => {
    if (Platform.OS !== 'android' || !visible) return;
    at.front = false; at.chosen = false;
    const blur = AppState.addEventListener('blur', () => { at.front = true; raise(); });
    return () => blur.remove();
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  return Platform.OS === 'android' ? () => { if (!at.chosen) { at.chosen = true; raise(); } } : undefined;
}
