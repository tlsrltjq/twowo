import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SinceForm } from '../../components/profile/SinceForm';
import { WithMembers } from '../../components/profile/WithMembers';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { useColors } from '../../design-system/ThemeContext';

export default function SinceScreen() {
  const colors = useColors();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg.base }]} testID="screen-since">
      <ScreenHeader title="사귄 날" onBack={() => router.back()} />
      <WithMembers padded><SinceForm onSaved={() => router.back()} /></WithMembers>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
