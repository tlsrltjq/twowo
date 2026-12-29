import { Pin } from 'lucide-react-native';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { Picture } from '../../design-system/Picture';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, size, space, typography } from '../../design-system/tokens';
import type { Message } from './index';

/** 머리말 아래에 고정한 말 한 줄. 누르면 그 말로 가고, 길게 누르면 그 말의 메뉴가 열린다. */
export function PinnedLine({ message, busy, onPress, onMenu }: { message: Message; busy: boolean; onPress: () => void; onMenu: () => void }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const text = message.text || '사진';
  return (
    <Pressable
      testID="pinned" onPress={onPress} onLongPress={onMenu} disabled={busy} accessibilityRole="button" accessibilityLabel={`고정한 말, ${text}`} accessibilityHint="그 말로 가요"
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}
    >
      <Pin size={size.icon.sm} color={colors.text.muted} strokeWidth={1.8} />
      {message.thumb && <Picture source={{ uri: message.thumb }} style={styles.thumb} />}
      <Text style={styles.text} numberOfLines={1}>{text}</Text>
      {busy && <ActivityIndicator size="small" color={colors.text.muted} />}
    </Pressable>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  line:    { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: size.touch, paddingHorizontal: space[5], borderBottomWidth: hairline, borderBottomColor: colors.border.subtle, backgroundColor: colors.bg.base },
  pressed: { opacity: 0.6 },
  thumb:   { width: size.icon.lg, height: size.icon.lg, borderRadius: radius.sm, backgroundColor: colors.bg.subtle },
  text:    { ...typography.caption, color: colors.text.primary, flex: 1 },
});
