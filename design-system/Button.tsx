import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { Text } from './Text';
import { useColors } from './ThemeContext';
import { Colors } from './themes';
import { radius, space, typography } from './tokens';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}

const sizeStyle = {
  sm: { paddingVertical: space[2], paddingHorizontal: space[4], ...typography.caption },
  md: { paddingVertical: space[3], paddingHorizontal: space[6], ...typography.button },
  lg: { paddingVertical: space[4], paddingHorizontal: space[8], ...typography.button },
} as const;

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  accessibilityLabel,
  testID,
}: ButtonProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const variantStyle = {
    primary:   { bg: colors.accent.primary,  text: colors.text.inverse,   border: 'transparent' },
    secondary: { bg: colors.bg.surface,      text: colors.text.primary,   border: colors.border.strong },
    ghost:     { bg: 'transparent',          text: colors.text.secondary,  border: 'transparent' },
    danger:    { bg: colors.status.danger,   text: colors.text.inverse,   border: 'transparent' },
  };

  // 누를 수 없을 때는 색을 흐리게 하지 않고 회색으로 바꾼다. 흐린 색 위의 글씨는 어두운 화면에서 읽히지 않는다.
  const off = disabled && !loading;
  const v = off && variant !== 'ghost' ? { bg: colors.bg.subtle, text: colors.text.muted, border: 'transparent' } : variantStyle[variant];
  const s = sizeStyle[size];

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: v.bg, borderColor: v.border, paddingVertical: s.paddingVertical, paddingHorizontal: s.paddingHorizontal },
        ((off && variant === 'ghost') || loading) && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.text} size="small" />
      ) : (
        <Text style={{ color: v.text, fontSize: s.fontSize, lineHeight: s.lineHeight, fontWeight: s.fontWeight, fontFamily: s.fontFamily }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const makeStyles = (_colors: Colors) => StyleSheet.create({
  base: {
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.5 },
  pressed:  { opacity: 0.8 },
});
