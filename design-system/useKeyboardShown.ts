import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/** 자판이 올라와 있는지. iOS 는 움직이기 시작할 때, Android 는 다 움직인 뒤에 바뀐다(Android 는 그 전에 알려 주지 않는다). */
export function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const when = Platform.OS === 'ios' ? 'Will' as const : 'Did' as const;
    const up = Keyboard.addListener(`keyboard${when}Show`, () => setShown(true));
    const down = Keyboard.addListener(`keyboard${when}Hide`, () => setShown(false));
    return () => { up.remove(); down.remove(); };
  }, []);
  return shown;
}
