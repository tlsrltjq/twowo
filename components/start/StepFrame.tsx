import { ReactNode, useMemo } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormScroll } from '../../design-system/FormScroll';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, space, typography } from '../../design-system/tokens';

const STEPS = 5;

interface StepFrameProps {
  /** 다섯 걸음 가운데 몇 번째인지. 시작 흐름이 아닌 화면(로그인, 비밀번호 찾기)에는 주지 않는다. */
  step?: 1 | 2 | 3 | 4 | 5;
  title?: string | undefined;
  onBack?: (() => void) | undefined;
  right?: ReactNode;
  children: ReactNode;
  testID: string;
}

/** 시작 흐름 화면의 틀: 머리말, 진행 막대, 그 아래 내용 */
export function StepFrame({ step, title, onBack, right, children, testID }: StepFrameProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <SafeAreaView style={styles.screen} testID={testID}>
      <ScreenHeader title={title} onBack={onBack} right={right} />
      {step !== undefined && (
        <View style={styles.bar} accessible accessibilityRole="progressbar" accessibilityLabel={`${STEPS}단계 가운데 ${step}단계`} testID="start-steps">
          {Array.from({ length: STEPS }, (_, i) => <View key={i} style={[styles.part, i < step && styles.done]} />)}
        </View>
      )}
      {children}
    </SafeAreaView>
  );
}

interface StepBodyProps {
  heading: string;
  sub?: string | undefined;
  children?: ReactNode;
  /** 아래에 붙는 단추. 자판이 올라오면 그 위로 올라간다. */
  footer?: ReactNode;
}

/** 큰 한 줄, 칸들, 아래의 단추 */
export function StepBody({ heading, sub, children, footer }: StepBodyProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FormScroll style={styles.fill} contentStyle={styles.body}>
        <View style={styles.texts}>
          <Text style={styles.heading} accessibilityRole="header" lineBreakStrategyIOS="hangul-word">{heading}</Text>
          {sub !== undefined && <Text style={styles.sub} lineBreakStrategyIOS="hangul-word">{sub}</Text>}
        </View>
        {children}
      </FormScroll>
      {footer !== undefined && <View style={styles.footer}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:  { flex: 1, backgroundColor: colors.bg.base },
  bar:     { flexDirection: 'row', gap: space[1], paddingHorizontal: space[5], paddingVertical: space[2] },
  part:    { flex: 1, height: space[1], borderRadius: radius.pill, backgroundColor: colors.border.subtle },
  done:    { backgroundColor: colors.text.primary },
  fill:    { flex: 1 },
  body:    { padding: space[5], gap: space[6] },
  texts:   { gap: space[2] },
  heading: { ...typography.title2, color: colors.text.primary },
  sub:     { ...typography.body, color: colors.text.secondary },
  footer:  { padding: space[5], paddingTop: space[2], gap: space[3] },
});
