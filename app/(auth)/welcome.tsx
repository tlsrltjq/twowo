import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../design-system/Button';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { space, typography } from '../../design-system/tokens';

export default function WelcomeScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <SafeAreaView style={styles.screen} testID="screen-welcome">
      <View style={styles.center}>
        <Text style={styles.name} accessibilityRole="header">둘다좋아</Text>
        <Text style={styles.about}>우리 둘의 달력과 기록</Text>
      </View>
      <View style={styles.buttons}>
        <Button testID="btn-start" label="시작하기" size="lg" onPress={() => router.push('/signup')} />
        <Button testID="btn-have-account" label="이미 계정이 있어요" size="lg" variant="secondary" onPress={() => router.push('/login')} />
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:  { flex: 1, backgroundColor: colors.bg.base },
  center:  { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[2] },
  name:    { ...typography.display, color: colors.text.primary },
  about:   { ...typography.body, color: colors.text.secondary },
  buttons: { padding: space[5], gap: space[3] },
});
