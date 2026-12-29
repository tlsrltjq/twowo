import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { SinceForm } from '../../components/profile/SinceForm';
import { WithMembers } from '../../components/profile/WithMembers';
import { useCloseWhenDone } from '../../components/useCloseWhenDone';
import { SafeArea } from '../../design-system/SafeArea';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { useColors } from '../../design-system/ThemeContext';

export default function SinceScreen() {
  const colors = useColors();
  const close = useCloseWhenDone();
  return (
    <SafeArea style={[styles.screen, { backgroundColor: colors.bg.base }]} testID="screen-since">
      <ScreenHeader title="사귄 날" onBack={() => router.back()} />
      <WithMembers padded><SinceForm onSaved={close} /></WithMembers>
    </SafeArea>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
