import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SinceForm } from '../../components/profile/SinceForm';
import { useMembers } from '../../core/members';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { SkeletonBlock } from '../../design-system/Skeleton';
import { useColors } from '../../design-system/ThemeContext';

export default function SinceScreen() {
  const colors = useColors();
  const { loading } = useMembers();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg.base }]} testID="screen-since">
      <ScreenHeader title="사귄 날" onBack={() => router.back()} />
      {loading ? <SkeletonBlock /> : <SinceForm onSaved={() => router.back()} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
