import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useDeviceStore } from '../../core/stores/device.store';
import { haptic } from '../../design-system/haptics';
import { useColors } from '../../design-system/ThemeContext';
import { ACCENT_META, AccentId, Colors } from '../../design-system/themes';
import { radius, size, space } from '../../design-system/tokens';

const IDS = Object.keys(ACCENT_META) as AccentId[];

/** 포인트 색 고르기. 고른 색의 이름은 위의 줄에 적힌다. */
export function AccentPicker() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const chosen = useDeviceStore(s => s.accentId);
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {IDS.map(id => (
        <Pressable
          key={id} testID={`accent-${id}`} onPress={() => { haptic.select(); useDeviceStore.setState({ accentId: id }); }} style={styles.touch}
          accessibilityRole="radio" accessibilityLabel={ACCENT_META[id].label} accessibilityState={{ selected: id === chosen }}
        >
          <View style={[styles.ring, id === chosen && styles.on]}><View style={[styles.dot, { backgroundColor: ACCENT_META[id].preview }]} /></View>
        </Pressable>
      ))}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  // 원은 작아도 누르는 자리가 넓어 양 끝이 안쪽으로 들어가 보인다. 그만큼 바깥으로 당긴다.
  row:   { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -space[1], paddingBottom: space[2] },
  touch: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  ring:  { width: size.avatar.md + space[1], height: size.avatar.md + space[1], borderRadius: radius.pill, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  on:    { borderColor: colors.text.primary },
  dot:   { width: size.icon.lg + space[1] / 2, height: size.icon.lg + space[1] / 2, borderRadius: radius.pill },
});
