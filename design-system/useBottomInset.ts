import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** 화면 맨 아래에 붙는 것의 아래 여백. 자판이 올라와 있으면 홈 막대 자리를 비워 두지 않는다. */
export function useBottomInset(least: number): number {
  const { bottom } = useSafeAreaInsets();
  const [typing, setTyping] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const when = Platform.OS === 'ios' ? 'Will' as const : 'Did' as const;
    const shown = Keyboard.addListener(`keyboard${when}Show`, () => setTyping(true));
    const hidden = Keyboard.addListener(`keyboard${when}Hide`, () => setTyping(false));
    return () => { shown.remove(); hidden.remove(); };
  }, []);
  return typing ? least : Math.max(bottom, least);
}
