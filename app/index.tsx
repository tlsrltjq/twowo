import { Redirect } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuthStore } from '../core/stores/auth.store';
import { Spinner } from '../design-system/Spinner';
import { useColors } from '../design-system/ThemeContext';
import { Colors } from '../design-system/themes';
import { space, typography } from '../design-system/tokens';

export default function Index() {
  const { user, coupleId, loading, accountDeletionPending, waitingForNetwork } = useAuthStore();
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  if (loading) {
    return (
      <View style={styles.center}>
        <Spinner />
        {waitingForNetwork && <Text style={styles.waiting}>인터넷에 연결되면 바로 열게요</Text>}
      </View>
    );
  }

  if (!user) return <Redirect href="/(auth)/login" />;
  if (accountDeletionPending) return <Redirect href="/danger-zone" />;
  if (!coupleId) return <Redirect href="/(auth)/couple-connect" />;
  return <Redirect href="/(tabs)" />;
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg.base, alignItems: 'center', justifyContent: 'center', gap: space[4] },
  waiting: { ...typography.caption, color: colors.text.secondary },
});
