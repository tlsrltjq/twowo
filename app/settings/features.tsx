import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getRegistry, setFeatureEnabled } from '../../core/features';
import { useFeatures } from '../../core/features/useFeatures';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { useOffline } from '../../core/utils/useOffline';
import { haptic } from '../../design-system/haptics';
import { SaveFailed } from '../../design-system/LoadFailed';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { Skeleton } from '../../design-system/Skeleton';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, size, space, typography, white } from '../../design-system/tokens';

const FEATURES = getRegistry().filter(f => f.status === 'experimental');

/** 쓰는 기능 고르기. 끄면 오늘 탭과 우리 탭에서 빠지고, 기록은 그대로 남는다. */
export default function FeaturesScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const { partner } = useMembers();
  const { isOn, ready } = useFeatures();
  const offline = useOffline();
  /** 저장이 끝나기 전에 먼저 보여 주는 값 */
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const [failed, setFailed] = useState(false);

  const toggle = async (id: string, on: boolean) => {
    if (!coupleId) return;
    haptic.select();
    setFailed(false);
    setChosen(prev => ({ ...prev, [id]: on }));
    try {
      await setFeatureEnabled(coupleId, id, on);
    } catch (error) {
      console.error(`[features] ${id} 를 저장하지 못했어요`, error);
      haptic.warning(); setFailed(true);
    } finally {
      setChosen(({ [id]: _, ...rest }) => rest);
    }
  };

  return (
    <SafeAreaView testID="screen-features" style={styles.screen} edges={['top']}>
      <ScreenHeader title="쓰는 기능" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.lead}>{partner.name}에게도 함께 적용돼요</Text>
        {failed && <SaveFailed message="저장하지 못했어요" />}
        {FEATURES.map((feature, i) => {
          const on = chosen[feature.id] ?? isOn(feature.id);
          return (
            <View key={feature.id} style={[styles.row, i < FEATURES.length - 1 && styles.line]}>
              <View style={styles.texts}>
                <Text style={styles.name}>{feature.name}</Text>
                <Text style={styles.sub}>{ready && !on ? '꺼 두었어요. 남긴 기록은 지워지지 않아요' : feature.description}</Text>
              </View>
              {!ready ? <Skeleton width={size.touch} height={size.icon.lg} /> : (
                <Switch
                  testID={`switch-${feature.id}`} value={on} disabled={offline || feature.id in chosen} onValueChange={next => { void toggle(feature.id, next); }}
                  trackColor={{ false: colors.border.strong, true: colors.text.primary }} thumbColor={white} ios_backgroundColor={colors.border.strong} accessibilityLabel={feature.name}
                />
              )}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg.base },
  body:   { paddingHorizontal: space[5], paddingBottom: space[10] },
  lead:   { ...typography.caption, color: colors.text.secondary, paddingVertical: space[3] },
  row:    { flexDirection: 'row', alignItems: 'center', gap: space[4], minHeight: size.row, paddingVertical: space[3] },
  line:   { borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  texts:  { flex: 1 },
  name:   { ...typography.body, color: colors.text.primary },
  sub:    { ...typography.caption, color: colors.text.muted },
});
