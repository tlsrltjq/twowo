import { Heart } from 'lucide-react-native';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, size, space, typography } from '../../design-system/tokens';

/** 그날 목록 맨 위의 기념일 한 줄 */
export function AnniversaryRow({ label, day }: { label: string; day?: string }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.row} testID="anniversary-row" accessible accessibilityLabel={[label, day].filter(Boolean).join(', ')}>
      <Heart size={size.icon.sm} color={colors.text.secondary} strokeWidth={1.8} />
      <Text style={styles.text}>{label}</Text>
      {day && <Text style={styles.day}>{day}</Text>}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  row:  { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: size.touch, borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  text: { ...typography.bodyBold, color: colors.text.primary, flex: 1 },
  day:  { ...typography.caption, color: colors.text.muted },
});
