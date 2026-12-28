import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CoverForm } from '../../components/profile/CoverForm';
import { WithMembers } from '../../components/profile/WithMembers';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { useColors } from '../../design-system/ThemeContext';
import { space } from '../../design-system/tokens';

export default function CoverScreen() {
  const colors = useColors();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg.base }]} testID="screen-cover">
      <ScreenHeader title="커버 사진" onBack={() => router.back()} />
      <View style={styles.body}><WithMembers><CoverForm /></WithMembers></View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 }, body: { padding: space[5] } });
