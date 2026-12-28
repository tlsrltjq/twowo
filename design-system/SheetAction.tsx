import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import type { LucideIcon } from './IconButton';
import { Text } from './Text';
import { useColors } from './ThemeContext';
import { Colors } from './themes';
import { size, space, typography } from './tokens';

interface SheetActionProps {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
  busy?: boolean;
  testID?: string;
}

/** 시트 안의 동작 한 줄: 아이콘과 글 */
export function SheetAction({ icon: Icon, label, onPress, danger = false, disabled = false, busy = false, testID }: SheetActionProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const color = danger ? colors.status.danger : colors.text.primary;
  const off = disabled || busy;
  return (
    <Pressable testID={testID} onPress={onPress} disabled={off} accessibilityRole="button" accessibilityState={{ disabled: off, busy }} style={({ pressed }) => [styles.row, (pressed || off) && styles.dim]}>
      {busy ? <ActivityIndicator size="small" color={color} style={styles.icon} /> : <Icon size={size.icon.md} color={color} strokeWidth={1.8} />}
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (_colors: Colors) => StyleSheet.create({
  row:   { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: size.row - space[1] },
  icon:  { width: size.icon.md },
  label: { ...typography.body, flexShrink: 1 },
  dim:   { opacity: 0.5 },
});
