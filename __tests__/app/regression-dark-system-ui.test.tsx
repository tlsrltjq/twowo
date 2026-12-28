/**
 * [regression] 결함 23 — 앱은 어두운데 날짜 선택기·키보드·확인 창은 밝게 남던 문제.
 */
import { act, render, screen } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import * as RN from 'react-native';
import { Appearance, Text } from 'react-native';

import { useDeviceStore } from '../../core/stores/device.store';
import { ThemeProvider, useColors } from '../../design-system/ThemeContext';
import { buildColors } from '../../design-system/themes';

const app = JSON.parse(readFileSync(join(__dirname, '../../app.json'), 'utf8')) as { expo: { userInterfaceStyle: string } };
const Shade = () => <Text testID="shade">{useColors().bg.base}</Text>;
const shade = () => screen.getByTestId('shade').props.children as string;
const [LIGHT, DARK] = [false, true].map(isDark => buildColors({ accentId: 'orange', isDark }).bg.base);

describe('[regression] [BR-ST2] 화면 모드와 시스템 화면', () => {
  let setColorScheme: jest.SpyInstance;
  let phone: 'light' | 'dark';
  beforeEach(() => {
    phone = 'light';
    useDeviceStore.setState({ mode: 'system' });
    setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
    jest.spyOn(RN, 'useColorScheme').mockImplementation(() => phone);
  });
  afterEach(() => jest.restoreAllMocks());

  it('설정 파일이 밝은 화면으로 고정하지 않는다', () => {
    expect(app.expo.userInterfaceStyle).toBe('automatic');
  });

  it('고른 밝기를 앱과 시스템 화면에 함께 적용한다', async () => {
    useDeviceStore.setState({ mode: 'light' });
    await render(<ThemeProvider><Shade /></ThemeProvider>);
    expect(setColorScheme).toHaveBeenLastCalledWith('light');
    expect(shade()).toBe(LIGHT);
    await act(async () => { useDeviceStore.setState({ mode: 'dark' }); });
    expect(setColorScheme).toHaveBeenLastCalledWith('dark');
    expect(shade()).toBe(DARK);
  });

  it('기기 설정을 따라가면 시스템 화면을 고정하지 않고 휴대폰의 밝기로 그린다', async () => {
    phone = 'dark';
    await render(<ThemeProvider><Shade /></ThemeProvider>);
    expect(setColorScheme).toHaveBeenLastCalledWith('unspecified');
    expect(shade()).toBe(DARK);
  });
});
