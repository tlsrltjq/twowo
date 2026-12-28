import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuthStore } from '../core/stores/auth.store';
import { Spinner } from '../design-system/Spinner';
import { Text } from '../design-system/Text';
import { useColors } from '../design-system/ThemeContext';
import { Colors } from '../design-system/themes';
import { space, typography } from '../design-system/tokens';

/** 로그인과 연결을 확인하는 동안의 화면. 확인이 끝나면 들어갈 수 있는 화면이 대신 열린다(app/_layout.tsx). */
export default function Index() {
  const waitingForNetwork = useAuthStore(s => s.waitingForNetwork);
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.center} testID="screen-waiting">
      <Spinner />
      {waitingForNetwork && <Text style={styles.waiting}>인터넷에 연결되면 바로 열게요</Text>}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg.base, alignItems: 'center', justifyContent: 'center', gap: space[4] },
  waiting: { ...typography.caption, color: colors.text.secondary },
});
