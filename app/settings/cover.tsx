import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { CoverForm } from '../../components/profile/CoverForm';
import { WithMembers } from '../../components/profile/WithMembers';
import { SafeArea } from '../../design-system/SafeArea';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { useColors } from '../../design-system/ThemeContext';
import { space } from '../../design-system/tokens';

export default function CoverScreen() {
  const colors = useColors();
  return (
    <SafeArea style={[styles.screen, { backgroundColor: colors.bg.base }]} testID="screen-cover">
      <ScreenHeader title="커버 사진" onBack={() => router.back()} />
      <View style={styles.body}><WithMembers><CoverForm /></WithMembers></View>
    </SafeArea>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 }, body: { padding: space[5] } });
