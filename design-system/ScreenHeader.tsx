import { ChevronLeft, X } from 'lucide-react-native';
import { ReactNode, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton } from './IconButton';
import { OfflineStrip } from './OfflineStrip';
import { Text } from './Text';
import { useColors } from './ThemeContext';
import { Colors } from './themes';
import { size, space, typography } from './tokens';

interface ScreenHeaderProps {
  title?: string | undefined;
  /** 제목 아래 작은 한 줄(곡 수 같은 것) */
  sub?: string;
  onBack?: (() => void) | undefined;
  /** 뒤로 대신 닫기를 쓰는 화면(아래에서 올라온 화면) */
  close?: boolean;
  right?: ReactNode;
}

/** 안쪽 화면의 머리말: 왼쪽 뒤로, 가운데 제목, 오른쪽 동작 */
export function ScreenHeader({ title, sub, onBack, close = false, right }: ScreenHeaderProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <>
      <View style={styles.bar}>
        <View style={styles.side}>
          {onBack && <IconButton icon={close ? X : ChevronLeft} label={close ? '닫기' : '뒤로'} onPress={onBack} size="lg" testID="btn-back" />}
        </View>
        <View style={styles.center}>
          {title !== undefined && <Text tight style={styles.title} numberOfLines={1} accessibilityRole="header">{title}</Text>}
          {sub !== undefined && <Text tight style={styles.sub} numberOfLines={1}>{sub}</Text>}
        </View>
        <View style={[styles.side, styles.right]}>{right}</View>
      </View>
      <OfflineStrip />
    </>
  );
}

/** 탭 첫 화면의 머리말: 왼쪽에 큰 제목, 오른쪽 동작 */
export function TabHeader({ title, right }: { title: string; right?: ReactNode }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <>
      <View style={styles.tabBar}>
        <Text tight style={styles.tabTitle} accessibilityRole="header">{title}</Text>
        <View style={styles.right}>{right}</View>
      </View>
      <OfflineStrip />
    </>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  bar:      { flexDirection: 'row', alignItems: 'center', minHeight: size.row, paddingHorizontal: space[2], backgroundColor: colors.bg.base },
  side:     { minWidth: size.touch * 2, flexDirection: 'row' },
  right:    { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  center:   { flex: 1, alignItems: 'center' },
  title:    { ...typography.title3, color: colors.text.primary },
  sub:      { ...typography.tiny, color: colors.text.muted },
  tabBar:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: size.row, paddingLeft: space[5], paddingRight: space[2], backgroundColor: colors.bg.base },
  tabTitle: { ...typography.title1, color: colors.text.primary },
});
