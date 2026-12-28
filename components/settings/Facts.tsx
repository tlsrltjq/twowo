import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, size, space, typography } from '../../design-system/tokens';

/** 하기 전에 알아 둘 것을 한 줄씩 적은 묶음 */
export function Facts({ title, items }: { title?: string; items: string[] }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.box}>
      {title !== undefined && <Text style={styles.title} accessibilityRole="header">{title}</Text>}
      {items.map(item => (
        <View key={item} style={styles.row}>
          <View style={styles.dot} />
          <Text style={styles.text} lineBreakStrategyIOS="hangul-word">{item}</Text>
        </View>
      ))}
    </View>
  );
}

const DOT = size.dot - 2;

const makeStyles = (colors: Colors) => StyleSheet.create({
  box:   { gap: space[3] },
  title: { ...typography.bodyBold, color: colors.text.primary },
  row:   { flexDirection: 'row', gap: space[3] },
  dot:   { width: DOT, height: DOT, borderRadius: radius.pill, marginTop: (typography.body.lineHeight - DOT) / 2, backgroundColor: colors.text.muted },
  text:  { ...typography.body, color: colors.text.secondary, flex: 1 },
});
