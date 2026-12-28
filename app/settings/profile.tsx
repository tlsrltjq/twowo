import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileForm } from '../../components/profile/ProfileForm';
import { useMembers } from '../../core/members';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { SkeletonBlock } from '../../design-system/Skeleton';
import { useColors } from '../../design-system/ThemeContext';

export default function ProfileScreen() {
  const colors = useColors();
  const { me, partner, loading } = useMembers();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg.base }]} testID="screen-profile">
      <ScreenHeader title="프로필" onBack={() => router.back()} />
      {loading ? <SkeletonBlock /> : (
        <ProfileForm
          initialName={me.name} initialPhoto={me.photo} submitLabel="저장"
          hint={`${partner.name}의 화면에 이 이름으로 보여요`} onSaved={() => router.back()}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
