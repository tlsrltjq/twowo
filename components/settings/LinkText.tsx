import { useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { size, typography } from '../../design-system/tokens';

interface LinkTextProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID: string;
}

/** 작은 글씨의 갈 곳. 눈에 덜 띄어야 하는 연결 끊기와 계정 삭제, 곁가지 안내에 쓴다. */
export function LinkText({ label, onPress, disabled = false, testID }: LinkTextProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <Pressable testID={testID} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} style={({ pressed }) => [styles.area, (pressed || disabled) && styles.dim]}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  area: { minHeight: size.touch, justifyContent: 'center' },
  text: { ...typography.caption, color: colors.text.muted, textDecorationLine: 'underline' },
  dim:  { opacity: 0.5 },
});
