import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { ReactNode, useMemo } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccentPicker } from '../../components/settings/AccentPicker';
import { LinkText } from '../../components/settings/LinkText';
import { ReminderRows } from '../../components/settings/ReminderRows';
import { useExportRecords } from '../../components/useExportRecords';
import { useSignOut } from '../../components/useSignOut';
import { useMembers } from '../../core/members';
import { useNotificationsAllowed } from '../../core/notifications/useAllowed';
import { askToOpenSettings } from '../../core/photos/pick';
import { useAuthStore } from '../../core/stores/auth.store';
import { ReminderSetting, ThemeMode, useDeviceStore } from '../../core/stores/device.store';
import { formatYMD } from '../../core/utils/date';
import { useOffline } from '../../core/utils/useOffline';
import { Avatar } from '../../design-system/Avatar';
import { Row } from '../../design-system/Row';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { SectionHeader } from '../../design-system/SectionHeader';
import { Segment } from '../../design-system/Segment';
import { Skeleton } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { ACCENT_META, Colors } from '../../design-system/themes';
import { hairline, size, space, typography } from '../../design-system/tokens';

const MODES: { id: ThemeMode; label: string }[] = [{ id: 'system', label: '기기 설정' }, { id: 'light', label: '밝게' }, { id: 'dark', label: '어둡게' }];

export default function SettingsScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const email = useAuthStore(s => s.user?.email);
  const { me, couple, since, loading } = useMembers();
  const { accentId, mode, eventReminder, todoReminder } = useDeviceStore();
  const { allowed, blocked, ask } = useNotificationsAllowed();
  const offline = useOffline();
  const { exporting, exportRecords } = useExportRecords();
  const signOut = useSignOut();

  /** 켤 때만 시스템에 묻는다. 허락받지 못하면 켜지 않는다. */
  const toggle = async (key: 'eventReminder' | 'todoReminder', setting: ReminderSetting, on: boolean) => {
    if (on && !await ask()) { askToOpenSettings('알림'); return; }
    useDeviceStore.setState({ [key]: { ...setting, on } });
  };

  return (
    <SafeAreaView testID="screen-settings" style={styles.screen} edges={['top']}>
      <ScreenHeader title="설정" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body}>
        <Pressable testID="btn-profile" onPress={() => router.push('/settings/profile')} accessibilityRole="button" accessibilityLabel={`내 프로필 고치기, ${me.name}`} style={({ pressed }) => [styles.me, pressed && styles.pressed]}>
          {loading ? <Skeleton width={size.avatar.lg} height={size.avatar.lg} /> : <Avatar person={me} size="lg" />}
          <View style={styles.fill}>
            <Text style={styles.name} numberOfLines={1}>{me.name}</Text>
            {email && <Text style={styles.email} numberOfLines={1}>{email}</Text>}
          </View>
          <ChevronRight size={size.icon.sm} color={colors.text.muted} strokeWidth={1.8} />
        </Pressable>

        <Section title="우리">
          <Row testID="btn-since" title="사귄 날" right={since === null ? undefined : couple?.anniversaryDate ? formatYMD(since) : '아직 안 정했어요'} chevron onPress={() => router.push('/settings/since')} />
          <Row testID="btn-cover" title="커버 사진" right={couple && !couple.coverPhoto ? '아직 없어요' : undefined} chevron onPress={() => router.push('/settings/cover')} />
          <Row testID="btn-features" title="쓰는 기능" chevron onPress={() => router.push('/settings/features')} />
          <Row
            testID="btn-export-records" title="기록 내보내기" sub={exporting ? '기록을 모으고 있어요' : '기록과 사진을 파일 하나로 저장해요'} last dim={offline}
            right={exporting ? <ActivityIndicator size="small" color={colors.text.muted} /> : undefined} accessibilityLabel="기록 내보내기" onPress={exporting || offline ? undefined : () => { void exportRecords(); }}
          />
        </Section>

        <Section title="화면">
          <View style={styles.accent}>
            <View style={styles.accentLine}>
              <Text style={styles.label}>포인트 색</Text>
              <Text style={styles.value} testID="accent-name">{ACCENT_META[accentId].label}</Text>
            </View>
            <AccentPicker />
          </View>
          <Row title="화면 모드" last right={<Segment testID="mode" options={MODES} value={mode} onChange={next => useDeviceStore.setState({ mode: next })} />} />
        </Section>

        <Section title="알림">
          {blocked && (
            <Pressable testID="notifications-blocked" onPress={() => { void Linking.openSettings(); }} accessibilityRole="button" style={styles.blocked}>
              <Text style={styles.blockedText}>기기 설정에서 알림이 꺼져 있어요</Text>
              <Text style={styles.link}>설정 열기</Text>
            </Pressable>
          )}
          <ReminderRows
            testID="event-reminder" title="일정 알림" sub="일정마다 고른 때에 이 휴대폰에서 알려요" timeLabel="전날 알림 시각" setting={eventReminder}
            on={eventReminder.on && allowed !== false} disabled={blocked} onToggle={on => { void toggle('eventReminder', eventReminder, on); }} onTime={at => useDeviceStore.setState({ eventReminder: { ...eventReminder, at } })}
          />
          <ReminderRows
            testID="todo-reminder" title="오늘 할 것 알림" sub="남은 것이 있는 날에만 한 번 알려요" timeLabel="알림 시각" setting={todoReminder}
            on={todoReminder.on && allowed !== false} disabled={blocked} onToggle={on => { void toggle('todoReminder', todoReminder, on); }} onTime={at => useDeviceStore.setState({ todoReminder: { ...todoReminder, at } })}
          />
        </Section>

        <Section title="계정">
          <Row testID="btn-password" title="비밀번호 바꾸기" chevron onPress={() => router.push('/settings/password')} />
          <Row testID="btn-signout" title="로그아웃" onPress={signOut} />
          <Row testID="btn-about" title="앱 정보" chevron last onPress={() => router.push('/settings/about')} />
        </Section>

        <View style={styles.quiet}>
          <LinkText testID="btn-disconnect" label="연결 끊기" onPress={() => router.push('/settings/disconnect')} />
          <LinkText testID="btn-delete-account" label="계정 삭제" onPress={() => router.push('/settings/delete-account')} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <View><SectionHeader title={title} />{children}</View>;
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:      { flex: 1, backgroundColor: colors.bg.base },
  fill:        { flex: 1 },
  body:        { paddingHorizontal: space[5], paddingTop: space[3], paddingBottom: space[12], gap: space[8] },
  me:          { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  pressed:     { opacity: 0.6 },
  name:        { ...typography.title3, color: colors.text.primary },
  email:       { ...typography.caption, color: colors.text.muted },
  accent:      { borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  accentLine:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: size.touch },
  label:       { ...typography.body, color: colors.text.primary },
  value:       { ...typography.caption, color: colors.text.muted },
  blocked:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3], minHeight: size.touch },
  blockedText: { ...typography.caption, color: colors.text.secondary, flexShrink: 1 },
  link:        { ...typography.caption, color: colors.text.primary, textDecorationLine: 'underline' },
  quiet:       { flexDirection: 'row', gap: space[5] },
});
