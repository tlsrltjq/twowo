import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardShown } from './useKeyboardShown';

/** 화면 맨 아래에 붙는 것의 아래 여백. 자판이 올라와 있으면 홈 막대 자리를 비워 두지 않는다. */
export function useBottomInset(least: number): number {
  const { bottom } = useSafeAreaInsets();
  return useKeyboardShown() ? least : Math.max(bottom, least);
}
