/**
 * [regression] 결함 23 — 앱은 어두운데 날짜 선택기·키보드·확인 창은 밝게 남던 문제.
 */
import { act, render } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { Appearance, Text } from 'react-native';

import { useThemeStore } from '../../core/stores/theme.store';
import { ThemeProvider } from '../../design-system/ThemeContext';

const app = JSON.parse(readFileSync(join(__dirname, '../../app.json'), 'utf8')) as { expo: { userInterfaceStyle: string } };

describe('[regression] 다크 모드와 시스템 화면', () => {
  let setColorScheme: jest.SpyInstance;
  beforeEach(() => { setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {}); });
  afterEach(() => { setColorScheme.mockRestore(); useThemeStore.setState({ isDark: false }); });

  it('설정 파일이 밝은 화면으로 고정하지 않는다', () => {
    expect(app.expo.userInterfaceStyle).toBe('automatic');
  });

  it('앱에서 고른 밝기를 시스템 화면에도 적용한다', async () => {
    await render(<ThemeProvider><Text>화면</Text></ThemeProvider>);
    expect(setColorScheme).toHaveBeenLastCalledWith('light');
    await act(async () => { useThemeStore.setState({ isDark: true }); });
    expect(setColorScheme).toHaveBeenLastCalledWith('dark');
  });
});
