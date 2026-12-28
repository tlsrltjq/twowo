import { Href, router } from 'expo-router';
import { Settings } from 'lucide-react-native';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PhotoBundles } from '../../components/us/PhotoBundles';
import { useRecords } from '../../components/us/useRecords';
import { useFeatures } from '../../core/features/useFeatures';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { formatYMD } from '../../core/utils/date';
import { waGwa } from '../../core/utils/josa';
import { useTodayKST } from '../../core/utils/useToday';
import { AvatarPair } from '../../design-system/Avatar';
import { IconButton } from '../../design-system/IconButton';
import { OfflineStrip } from '../../design-system/OfflineStrip';
import { Row } from '../../design-system/Row';
import { SectionHeader } from '../../design-system/SectionHeader';
import { Skeleton } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { size, space, typography } from '../../design-system/tokens';

/** 매일 쓰는 기능은 오늘 탭에서 시작하지만, 때가 아니거나 다 끝낸 뒤에도 여기서 열어 볼 수 있다. */
const DAILY: { id: string; title: string; route: Href }[] = [
  { id: 'daily-food', title: '오늘의 밥', route: '/(features)/daily-food' },
  { id: 'night-message', title: '자기 전 한 마디', route: '/(features)/night-message' },
  { id: 'daily-gratitude', title: '오늘의 고마움', route: '/(features)/daily-gratitude' },
];

export default function UsScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const { me, partner, since, couple } = useMembers();
  const { isOn, ready } = useFeatures();
  const today = useTodayKST();
  const { rows } = useRecords();
  const daily = DAILY.filter(d => isOn(d.id));

  return (
    <SafeAreaView testID="screen-us" style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <AvatarPair people={[partner, me]} size="md" />
        <View style={styles.names}>
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">{waGwa(partner.name)} {me.name}</Text>
          {since !== null && <Text style={styles.since}>{formatYMD(since)}부터{couple && !couple.anniversaryDate ? ' (연결한 날)' : ''}</Text>}
        </View>
        <IconButton icon={Settings} label="설정" onPress={() => router.push('/settings')} testID="btn-settings" />
      </View>
      <OfflineStrip />
      <ScrollView contentContainerStyle={styles.body}>
        {coupleId && <PhotoBundles coupleId={coupleId} today={today} />}
        {!ready ? <View style={styles.waiting}>{[0, 1, 2].map(i => <Skeleton key={i} height={size.row - space[4]} />)}</View>
          : rows.length + daily.length === 0 ? <Text style={styles.off} testID="us-all-off">쓰는 기능은 설정에서 고를 수 있어요</Text> : (
            <>
              {rows.length > 0 && (
                <View>
                  <SectionHeader title="쌓는 기록" />
                  {rows.map((r, i) => (
                    <Row
                      key={r.id} testID={`record-${r.id}`} title={r.title} sub={r.sub} dot={r.isNew} last={i === rows.length - 1} chevron onPress={() => router.push(r.route)}
                      right={r.right === undefined ? <Skeleton width={size.icon.lg} height={space[3]} /> : r.right}
                    />
                  ))}
                </View>
              )}
              {daily.length > 0 && (
                <View>
                  <SectionHeader title="매일 남기는 것" />
                  {daily.map((d, i) => <Row key={d.id} testID={`daily-${d.id}`} title={d.title} last={i === daily.length - 1} chevron onPress={() => router.push(d.route)} />)}
                </View>
              )}
            </>
          )}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:  { flex: 1, backgroundColor: colors.bg.base },
  header:  { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingLeft: space[5], paddingRight: space[2], minHeight: size.row + space[2] },
  names:   { flex: 1 },
  title:   { ...typography.title3, color: colors.text.primary },
  since:   { ...typography.label, fontFamily: typography.body.fontFamily, fontWeight: typography.body.fontWeight, color: colors.text.muted },
  body:    { paddingHorizontal: space[5], paddingTop: space[3], paddingBottom: space[10], gap: space[6] },
  waiting: { gap: space[3] },
  off:     { ...typography.caption, color: colors.text.muted, textAlign: 'center' },
});
