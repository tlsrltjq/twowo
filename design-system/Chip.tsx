import { useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { haptic } from './haptics';
import { Text } from './Text';
import { useColors } from './ThemeContext';
import { Colors } from './themes';
import { radius, space, typography } from './tokens';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}

/** 여럿 가운데 고르는 알약. 고른 것은 글자색으로 채운다(포인트 색은 쓰지 않는다). */
export function Chip({ label, selected = false, onPress, disabled = false, testID }: ChipProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <Pressable
      testID={testID}
      onPress={() => { haptic.select(); onPress(); }}
      disabled={disabled}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [styles.chip, selected && styles.on, (pressed || disabled) && styles.dim]}
    >
      <Text tight style={[styles.text, selected && styles.textOn]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  chip:   { minHeight: 32, justifyContent: 'center', paddingHorizontal: space[3], borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border.strong, backgroundColor: colors.bg.base },
  on:     { backgroundColor: colors.text.primary, borderColor: colors.text.primary },
  dim:    { opacity: 0.5 },
  text:   { ...typography.caption, color: colors.text.secondary },
  textOn: { color: colors.text.inverse, fontFamily: typography.bodyBold.fontFamily, fontWeight: typography.bodyBold.fontWeight },
});
