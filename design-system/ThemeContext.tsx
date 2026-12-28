import { createContext, ReactNode, useContext, useEffect, useMemo } from 'react';
import { Appearance } from 'react-native';

import { useDeviceStore, useIsDark } from '../core/stores/device.store';
import { buildColors, Colors, DEFAULT_THEME } from './themes';

const ThemeContext = createContext<Colors>(buildColors(DEFAULT_THEME));

export function ThemeProvider({ children }: { children: ReactNode }) {
  const accentId = useDeviceStore(s => s.accentId);
  const mode = useDeviceStore(s => s.mode);
  const isDark = useIsDark();
  const colors = useMemo(() => buildColors({ accentId, isDark }), [accentId, isDark]);
  // 날짜 선택기·키보드·확인 창 같은 시스템 화면도 앱에서 고른 밝기를 따른다.
  useEffect(() => { Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode); }, [mode]);
  return <ThemeContext.Provider value={colors}>{children}</ThemeContext.Provider>;
}

export function useColors(): Colors {
  return useContext(ThemeContext);
}
