import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { Text } from './Text';
import { useColors } from './ThemeContext';
import { Colors } from './themes';
import { size, space, typography } from './tokens';

interface HeaderButtonProps {
  label: string;
  onPress: () => void;
  /** 저장하는 동안에는 글자 자리에 진행 표시를 둔다 */
  busy?: boolean;
  disabled?: boolean;
  testID?: string;
}

/** 머리말 오른쪽의 글자 버튼(저장) */
export function HeaderButton({ label, onPress, busy = false, disabled = false, testID }: HeaderButtonProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const off = disabled || busy;
  return (
    <Pressable
      testID={testID} onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off, busy }}
      style={({ pressed }) => [styles.area, pressed && styles.pressed]}
    >
      {busy ? <ActivityIndicator size="small" color={colors.text.muted} /> : <Text tight style={[styles.text, disabled && styles.off]}>{label}</Text>}
    </Pressable>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  area:    { minWidth: size.touch, minHeight: size.touch, paddingHorizontal: space[3], alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  text:    { ...typography.button, color: colors.accent.ink },
  off:     { color: colors.text.muted, opacity: 0.6 },
});
