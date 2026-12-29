import { ChevronRight } from 'lucide-react-native';
import { ReactNode, useMemo } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Text } from './Text';
import { useColors } from './ThemeContext';
import { Colors } from './themes';
import { hairline, radius, size, space, typography } from './tokens';

interface RowProps {
  title: string;
  sub?: string | undefined;
  /** 왼쪽의 사진·프로필·아이콘 */
  left?: ReactNode;
  /** 오른쪽 값이나 스위치. 글자만 넣으면 회색으로 그린다. */
  right?: ReactNode;
  /** 내 차례이거나 새로 온 것이 있음을 알리는 점 */
  dot?: boolean;
  chevron?: boolean;
  /** 목록의 마지막 줄은 아래 선을 긋지 않는다 */
  last?: boolean;
  dim?: boolean;
  onPress?: (() => void) | undefined;
  accessibilityLabel?: string;
  testID?: string;
}

/** 목록 한 줄(높이 54): 왼쪽 그림, 제목과 보조 한 줄, 오른쪽 값. 휴대폰의 글자를 키웠으면 말을 자르지 않고 두 줄까지 늘린다. */
export function Row({ title, sub, left, right, dot = false, chevron = false, last = false, dim = false, onPress, accessibilityLabel, testID }: RowProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const lines = useWindowDimensions().fontScale > 1 ? 2 : 1;

  const body = (
    <>
      {left}
      <View style={styles.texts}>
        <View style={styles.titleLine}>
          <Text style={styles.title} numberOfLines={lines}>{title}</Text>
          {dot && <View style={styles.dot} testID={testID ? `${testID}-dot` : undefined} />}
        </View>
        {sub !== undefined && <Text style={styles.sub} numberOfLines={lines}>{sub}</Text>}
      </View>
      {typeof right === 'string' ? <Text style={styles.value} numberOfLines={lines}>{right}</Text> : right}
      {chevron && <ChevronRight size={size.icon.sm} color={colors.text.muted} strokeWidth={1.8} />}
    </>
  );
  const style = [styles.row, !last && styles.line, dim && styles.dim];

  if (!onPress) return <View style={style} testID={testID}>{body}</View>;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, sub, typeof right === 'string' && right, dot && '새로 온 것'].filter(Boolean).join(', ')}
      style={({ pressed }) => [...style, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  row:       { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: size.row, paddingVertical: space[2] },
  line:      { borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  pressed:   { opacity: 0.6 },
  dim:       { opacity: 0.5 },
  texts:     { flex: 1 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  title:     { ...typography.body, color: colors.text.primary, flexShrink: 1 },
  sub:       { ...typography.label, fontWeight: typography.body.fontWeight, fontFamily: typography.body.fontFamily, color: colors.text.muted },
  value:     { ...typography.caption, color: colors.text.muted, maxWidth: '60%', textAlign: 'right' },
  dot:       { width: size.dot, height: size.dot, borderRadius: radius.pill, backgroundColor: colors.accent.primary },
});
