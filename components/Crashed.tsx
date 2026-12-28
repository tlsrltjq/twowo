import * as Sentry from '@sentry/react-native';
import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '../design-system/Button';
import { Text } from '../design-system/Text';
import { ThemeProvider, useColors } from '../design-system/ThemeContext';
import { Colors } from '../design-system/themes';
import { space, typography } from '../design-system/tokens';

/** 화면을 그리다 멈췄을 때 앱이 꺼지는 대신 나오는 화면. 레이아웃이 ErrorBoundary 로 내보낸다(FRONTEND_RULES 네비게이션). */
export function Crashed({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    Sentry.captureException(error);
    void SplashScreen.hideAsync(); // 켜는 중에 멈추면 시작 그림이 이 화면을 덮고 있다
  }, [error]);
  // 앱을 감싸는 것들이 그려지기 전일 수 있어 테마를 스스로 두른다.
  return <ThemeProvider><Message retry={retry} /></ThemeProvider>;
}

function Message({ retry }: { retry: () => Promise<void> }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.screen} testID="screen-crashed">
      <Text style={styles.heading} accessibilityRole="header">화면을 열지 못했어요</Text>
      <Text style={styles.text}>다시 열어도 그대로면 앱을 껐다가 켜 주세요. 남긴 기록은 그대로 있어요.</Text>
      <Button testID="btn-reopen" label="다시 열기" size="lg" onPress={() => { void retry(); }} />
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:  { flex: 1, justifyContent: 'center', padding: space[5], gap: space[3], backgroundColor: colors.bg.base },
  heading: { ...typography.title2, color: colors.text.primary },
  text:    { ...typography.body, color: colors.text.secondary, marginBottom: space[3] },
});
