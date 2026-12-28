import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDailyText } from '../../components/useDailyText';
import { useLive, usePages } from '../../core/firestore-hooks';
import { Member, useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { formatClock, formatDayLong, toKSTTime } from '../../core/utils/date';
import { eunNeun } from '../../core/utils/josa';
import { useOffline } from '../../core/utils/useOffline';
import { useHourKST, useTodayKST } from '../../core/utils/useToday';
import { Avatar } from '../../design-system/Avatar';
import { Chip } from '../../design-system/Chip';
import { Composer } from '../../design-system/Composer';
import { LoadFailed } from '../../design-system/LoadFailed';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { SectionHeader } from '../../design-system/SectionHeader';
import { Skeleton, SkeletonBlock } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, size, space, typography } from '../../design-system/tokens';
import {
  getGreetingHistory, greetingDate, GreetingDay, greetingTypeAt, MessageType, NightMessage, sendNightMessage, subscribeGreetings, TEXT_MAX,
} from './index';

const TABS: { id: MessageType; label: string }[] = [{ id: 'morning', label: '좋은 아침' }, { id: 'night', label: '잘자' }];
const QUICK: Record<MessageType, string[]> = {
  morning: ['좋은 아침', '잘 잤어?', '오늘도 힘내', '밥 챙겨 먹어'],
  night:   ['잘 자', '오늘도 고마워', '좋은 꿈 꿔', '내일 봐'],
};
const clock = (at: Date) => formatClock(toKSTTime(at));

export default function NightMessageScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const params = useLocalSearchParams<{ type?: string }>();
  const coupleId = useAuthStore(s => s.coupleId);
  const { me, partner } = useMembers();
  const today = useTodayKST();
  const hour = useHourKST(); // 새벽 5시가 지나면 잘자의 날이 바뀐다
  const [picked, setPicked] = useState<MessageType | null>(params.type === 'morning' || params.type === 'night' ? params.type : null);
  const type = picked ?? greetingTypeAt();
  const date = useMemo(() => greetingDate(type), [type, today, hour]); // eslint-disable-line react-hooks/exhaustive-deps

  const live = useLive<Record<string, NightMessage>>(coupleId && `greetings:${coupleId}:${type}:${date}`, (next, fail) => subscribeGreetings(coupleId!, type, date, next, fail));
  // 새벽 5시에 잘자의 날이 바뀌면 다시 읽는다. 그사이 온 말이 지난 것이 된다.
  const history = usePages<GreetingDay, string>(coupleId && `greeting-history:${coupleId}:${today}:${greetingDate('night')}`, async cursor => {
    const page = await getGreetingHistory(coupleId!, cursor ?? today);
    return { items: page.days, next: page.next };
  });
  /** 위에 이미 나온 인사는 지난 목록에서 뺀다. 자정~5시에는 어제 날짜의 잘자가 아직 오늘 것이다. */
  const days = history.items
    .map(day => (day.date === date ? { ...day, messages: day.messages.filter(m => m.type !== type) } : day))
    .filter(day => day.messages.length > 0);

  const theirs = live.data?.[partner.uid] ?? null;
  const own = live.data?.[me.uid] ?? null;
  const { draft, setDraft, editing, busy: sending, failed, start, stop, send } =
    useDailyText('night-message', own && !own.pending ? own.text : null, text => sendNightMessage(coupleId!, me.uid, type, text));
  /** 서버에 닿은 내 말. 보낸 말은 서버의 답보다 먼저 이 휴대폰의 구독에 들어온다. */
  const arrived = useRef(new Map<string, NightMessage>()).current;
  if (own && !own.pending) arrived.set(own.id, own);
  const offline = useOffline();
  // 닿을지 모르는 말을 보낸 것처럼 보여 주지 않는다. 그 전에 닿은 말을 보여 준다.
  const mine = own?.pending && (sending || failed || offline) ? arrived.get(own.id) ?? null : own;
  const change = (next: MessageType) => { if (next !== type) { setPicked(next); stop(); } };

  /** 쓰는 도중에 시간대가 바뀌어도 쓰던 인사의 종류를 지킨다 */
  const write = (text: string) => { setPicked(type); setDraft(text); };

  return (
    <SafeAreaView testID="screen-night-message" style={styles.screen} edges={['top']}>
      <ScreenHeader title="자기 전 한 마디" onBack={() => router.back()} />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          data={days}
          keyExtractor={d => d.date}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          onEndReached={history.loadMore}
          ListHeaderComponent={
            <View style={styles.today}>
              <View style={styles.tabs}>
                {TABS.map(t => <Chip key={t.id} testID={`tab-${t.id}`} label={t.label} selected={t.id === type} onPress={() => change(t.id)} disabled={sending} />)}
              </View>
              {live.failed ? <LoadFailed onRetry={live.retry} /> : live.data === undefined ? (
                <View style={styles.hero}><Skeleton width={size.avatar.md} height={size.avatar.md} /><SkeletonBlock lines={2} /></View>
              ) : (
                <>
                  <View style={styles.hero} testID="partner-message">
                    <View style={styles.who}>
                      <Avatar person={partner} />
                      <Text style={styles.name}>{[partner.name, theirs && clock(theirs.sentAt)].filter(Boolean).join(' · ')}</Text>
                    </View>
                    {theirs ? <Text style={styles.big}>{theirs.text}</Text> : <Text style={styles.empty}>{eunNeun(partner.name)} 아직 안 남겼어요</Text>}
                  </View>
                  <View style={styles.mine} testID="my-message">
                    <Avatar person={me} />
                    <View style={styles.fill}>
                      <Text style={mine ? styles.body15 : styles.empty}>{mine ? mine.text : '아직 안 남겼어요'}</Text>
                      {mine && <Text style={styles.time}>{clock(mine.sentAt)}</Text>}
                    </View>
                    {mine && !editing && (
                      <Pressable testID="btn-message-edit" accessibilityRole="button" style={styles.edit} onPress={() => start(mine.text)}>
                        <Text style={styles.editText}>고치기</Text>
                      </Pressable>
                    )}
                  </View>
                </>
              )}
              {(days.length > 0 || history.failed) && <SectionHeader title="지난 한 마디" />}
            </View>
          }
          renderItem={({ item }) => <Day day={item} me={me} partner={partner} today={today} styles={styles} />}
          ListFooterComponent={
            history.failed ? <LoadFailed onRetry={history.retry} testID="history-failed" />
              : history.loading || history.more ? <View style={styles.more}><SkeletonBlock lines={2} /></View> : null
          }
        />
        {live.data !== undefined && (!mine || editing) && (
          <Composer
            testID="message"
            value={draft} onChange={write} onSubmit={send} busy={sending} maxLength={TEXT_MAX} autoFocus={editing}
            placeholder={type === 'morning' ? `${partner.name}에게 아침 인사` : `${partner.name}에게 잘자 한 마디`} submitLabel="보내기"
            failed={failed ? '보내지 못했어요. 다시 눌러 주세요' : null} onCancel={editing ? stop : undefined}
            above={
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.quick}>
                {QUICK[type].map(q => <Chip key={q} label={q} onPress={() => write(q)} disabled={sending} />)}
              </ScrollView>
            }
          />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** 하루치. 아침과 밤, 두 사람의 말을 한 묶음으로 */
function Day({ day, me, partner, today, styles }: { day: GreetingDay; me: Member; partner: Member; today: string; styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.day} testID={`day-${day.date}`}>
      <Text style={styles.dayLabel}>{formatDayLong(day.date, today)}</Text>
      {day.messages.map((m: NightMessage) => (
        <View key={m.id} style={styles.line}>
          <Avatar person={m.userId === me.uid ? me : partner} size="sm" />
          <Text style={styles.lineText}>{m.text}</Text>
          <Text style={styles.time}>{m.type === 'morning' ? '아침' : '밤'}</Text>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:   { flex: 1, backgroundColor: colors.bg.base },
  fill:     { flex: 1 },
  body:     { paddingHorizontal: space[5], paddingBottom: space[8] },
  today:    { gap: space[5], paddingTop: space[2] },
  tabs:     { flexDirection: 'row', gap: space[2] },
  hero:     { gap: space[3], paddingVertical: space[3], minHeight: size.cover / 2 },
  who:      { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  name:     { ...typography.caption, color: colors.text.secondary },
  big:      { ...typography.title2, color: colors.text.primary },
  body15:   { ...typography.body, color: colors.text.primary },
  empty:    { ...typography.body, color: colors.text.muted },
  mine:     { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], borderTopWidth: hairline, borderTopColor: colors.border.subtle },
  time:     { ...typography.tiny, color: colors.text.muted },
  edit:     { minHeight: size.touch, justifyContent: 'center', paddingLeft: space[3] },
  editText: { ...typography.caption, color: colors.text.secondary },
  quick:    { gap: space[2] },
  day:      { paddingVertical: space[4], gap: space[2], borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  dayLabel: { ...typography.label, color: colors.text.muted },
  line:     { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  lineText: { ...typography.body, color: colors.text.primary, flex: 1 },
  more:     { paddingVertical: space[4] },
});
