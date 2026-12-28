import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptic } from './haptics';
import { Text } from './Text';
import { useColors } from './ThemeContext';
import { Colors } from './themes';
import { radius, size, space, typography } from './tokens';

interface SegmentProps<T extends string> {
  options: { id: T; label: string; /** 화면을 소리로 읽을 때의 이름 */ name?: string }[];
  value: T;
  onChange: (id: T) => void;
  testID?: string;
}

/** 둘이나 셋 가운데 하나를 고르는 작은 칸. 보기를 바꿀 때 쓴다. */
export function Segment<T extends string>({ options, value, onChange, testID }: SegmentProps<T>) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.box} accessibilityRole="tablist">
      {options.map(({ id, label, name }) => (
        <Pressable
          key={id} testID={testID && `${testID}-${id}`} onPress={() => { if (id !== value) { haptic.select(); onChange(id); } }} hitSlop={{ top: 8, bottom: 8 }}
          accessibilityRole="tab" accessibilityLabel={name ?? label} accessibilityState={{ selected: id === value }} style={[styles.item, id === value && styles.on]}
        >
          <Text tight style={[styles.text, id === value && styles.textOn]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  box:    { flexDirection: 'row', borderRadius: radius.lg, backgroundColor: colors.bg.subtle, padding: 2 },
  item:   { minWidth: size.touch, minHeight: 28, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg - 2, paddingHorizontal: space[2] },
  on:     { backgroundColor: colors.bg.base },
  text:   { ...typography.caption, color: colors.text.muted },
  textOn: { color: colors.text.primary, fontFamily: typography.bodyBold.fontFamily, fontWeight: typography.bodyBold.fontWeight },
});
