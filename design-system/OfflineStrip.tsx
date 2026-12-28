import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { useOffline } from '../core/utils/useOffline';
import { Text } from './Text';
import { useColors } from './ThemeContext';
import { Colors } from './themes';
import { space, typography } from './tokens';

/** 인터넷이 끊겼음을 알리는 얇은 띠. 머리말 바로 아래에 자리를 차지해, 제목과 뒤로 버튼을 덮지 않는다. */
export function OfflineStrip() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const offline = useOffline();
  if (!offline) return null;
  return (
    <View style={styles.strip} testID="offline-strip" accessibilityLiveRegion="polite">
      <Text style={styles.text}>인터넷에 연결되어 있지 않아요</Text>
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  strip: { alignItems: 'center', paddingVertical: space[2], paddingHorizontal: space[5], backgroundColor: colors.bg.subtle },
  text:  { ...typography.label, color: colors.text.secondary },
});
