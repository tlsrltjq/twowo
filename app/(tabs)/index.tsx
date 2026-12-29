import { router, useIsFocused, useNavigation, usePathname } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCamera } from '../../components/camera/useCamera';
import { PhotoViewer } from '../../components/PhotoViewer';
import { Cover } from '../../components/today/Cover';
import { TodoRow } from '../../components/today/TodoRow';
import { useLastYear } from '../../components/today/useLastYear';
import { useTodoReminder } from '../../components/today/useTodoReminder';
import { useTodos } from '../../components/today/useTodos';
import { CalendarEvent, pickNext, subscribeUpcoming } from '../../core/calendar';
import { useFeatures } from '../../core/features/useFeatures';
import { useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { daysBetween, formatClock, relativeDay, toKSTYMD, weekdayOf } from '../../core/utils/date';
import { eunNeun } from '../../core/utils/josa';
import { useOffline } from '../../core/utils/useOffline';
import { useHourKST, useTodayKST } from '../../core/utils/useToday';
import { Avatar } from '../../design-system/Avatar';
import { LoadFailed } from '../../design-system/LoadFailed';
import { OfflineStrip } from '../../design-system/OfflineStrip';
import { Picture } from '../../design-system/Picture';
import { Row } from '../../design-system/Row';
import { SectionHeader } from '../../design-system/SectionHeader';
import { Skeleton, SkeletonBlock } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, size, space, typography } from '../../design-system/tokens';
import { useMealUploads } from '../../features/daily-food/useMealUploads';
import { Todo } from '../../features/home/todo';
import { MoodCheck, moodLabel } from '../../features/mood-share';
import { MoodSheet } from '../../features/mood-share/MoodSheet';

export default function TodayScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const focused = useIsFocused();
  // iOS 에서 새 일정은 카드로 덮여서 위쪽에 커버 사진이 그대로 비친다. 그동안에도 상태 표시줄 글자를 밝게 둔다. 어디 갈까의 결과에서 열었으면 비치는 것은 그 화면이다.
  const selected = useNavigationState(tabs => tabs.routes[tabs.index]?.name === 'index');
  const stack = useNavigation().getParent()?.getState().routes ?? [];
  const behindCard = usePathname() === '/event/new' && Platform.OS === 'ios' && selected && stack.at(-2)?.name === '(tabs)';
  const offline = useOffline();
  const today = useTodayKST();
  const hour = useHourKST();
  const { partner, couple } = useMembers();
  const { isOn } = useFeatures();
  const todos = useTodos();
  const upcoming = useLive<CalendarEvent[]>(coupleId && `upcoming:${coupleId}:${today}`, (next, fail) => subscribeUpcoming(coupleId!, today, next, fail));
  const lastYear = useLastYear(coupleId, today);
  const camera = useCamera();
  const { uploads, upload, retry } = useMealUploads(today);
  const [moodOpen, setMoodOpen] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  // 커버의 글이 시계에 닿을 만큼 올렸으면 시계 자리를 바탕색으로 덮는다. 덮지 않으면 글이 시계와 겹치고, 흰 시계가 흰 바탕에 묻힌다.
  const { top } = useSafeAreaInsets();
  const texts = useRef(Infinity);
  const [covered, setCovered] = useState(false);

  useTodoReminder(todos.leftAt);

  const myMood = todos.myMood.data;
  const [myLine, myEdit] = myMood ? [describe(myMood), '고치기'] : ['아직 안 남겼어요', '남기기'];

  const mealUpload = (id: Todo['id']) => uploads.find(u => u.meal === id);
  const start = async (id: Todo['id']) => {
    switch (id) {
      case 'vote':       router.push('/(features)/vote'); return;
      case 'gratitude':  router.push('/(features)/daily-gratitude'); return;
      case 'compliment': router.push('/(features)/compliment-jar'); return;
      case 'morning': case 'night': router.push({ pathname: '/(features)/night-message', params: { type: id } }); return;
      case 'mood':       setMoodOpen(true); return;
      case 'since':      router.push('/settings/since'); return;
      case 'cover':      router.push('/settings/cover'); return;
      default: {
        const failed = mealUpload(id);
        if (failed) { retry(failed); return; }
        const photo = await camera.open();
        if (photo) upload(id, photo.uri);
      }
    }
  };

  const next = upcoming.data && pickNext(upcoming.data, today, hour);
  const nextSub = next && [next.time && formatClock(next.time), next.placeName].filter(Boolean).join(' · ');
  return (
    <View testID="screen-today" style={styles.screen}>
      {(focused || behindCard) && couple?.coverPhoto && !covered && <StatusBar style="light" />}
      <ScrollView
        testID="today-list" contentContainerStyle={styles.body} contentInsetAdjustmentBehavior="never"
        onScroll={e => setCovered(e.nativeEvent.contentOffset.y >= texts.current - top)} scrollEventThrottle={16}
      >
        <Cover today={today} onTexts={y => { texts.current = y; }} />
        <OfflineStrip />

        {isOn('mood-share') && <View style={styles.section}>
          {todos.partnerMood.failed ? <LoadFailed onRetry={todos.partnerMood.retry} testID="partner-failed" /> : (
            <PartnerLine person={partner} mood={todos.partnerMood.data} loading={todos.loading} styles={styles} />
          )}
          {myMood !== undefined && !todos.loading && !todos.items.some(t => t.id === 'mood') && (
            <Pressable testID="btn-my-mood" onPress={() => setMoodOpen(true)} disabled={offline} accessibilityRole="button" accessibilityLabel={`나, ${myLine}, ${myEdit}`} style={styles.mine}>
              <Text style={styles.mineText} numberOfLines={1}>나 · {myLine}</Text>
              <Text style={styles.mineEdit}>{myEdit}</Text>
            </Pressable>
          )}
        </View>}

        <View style={styles.section}>
          <SectionHeader title="오늘 할 것" />
          {todos.loading ? [0, 1, 2].map(i => <View key={i} style={styles.waiting}><Skeleton width={size.thumb} height={size.thumb} /><View style={styles.fill}><SkeletonBlock lines={2} /></View></View>) : (
            <>
              {todos.items.map((todo, i) => (
                <TodoRow
                  key={todo.id} todo={todo} disabled={offline} last={i === todos.items.length - 1 && !todos.failed} upload={mealUpload(todo.id)}
                  thumb={todos.food.find(l => l.mealType === todo.id && l.userId === partner.uid)?.thumb} onPress={() => { void start(todo.id); }}
                />
              ))}
              {todos.done && (
                <View style={styles.done} testID="todo-done">
                  <Text style={styles.doneTitle}>{todos.done.title}</Text>
                  {todos.done.next && <Text style={styles.doneNext}>{todos.done.next}</Text>}
                </View>
              )}
              {todos.failed && <LoadFailed onRetry={todos.retry} testID="todo-failed" />}
            </>
          )}
        </View>

        <View style={styles.section}>
          <SectionHeader title="다가오는 일정" />
          {upcoming.failed ? <LoadFailed onRetry={upcoming.retry} testID="next-failed" />
            : upcoming.data === undefined ? <View style={styles.waiting}><View style={styles.fill}><SkeletonBlock lines={1} /></View></View>
            : next ? (
              <Row
                testID="next-event" title={next.title} sub={nextSub || undefined} last onPress={() => router.push(`/event/${next.id}`)}
                accessibilityLabel={[next.title, whenText(next, today), nextSub].filter(Boolean).join(', ')} right={<When event={next} today={today} styles={styles} />}
              />
            ) : (
              <Row
                testID="next-event-none" title="아직 잡힌 일정이 없어요" last dim={offline} onPress={offline ? undefined : () => router.push('/event/new')}
                right={<Text style={styles.link}>일정 잡기</Text>} accessibilityLabel="아직 잡힌 일정이 없어요, 일정 잡기"
              />
            )}
        </View>

        {lastYear && (
          <View style={styles.section}>
            <Row
              testID="last-year" title="작년 오늘" sub={lastYear.event?.title ?? `사진 ${lastYear.photos.length}장`} last
              left={lastYear.photos[0]?.thumb ? <Picture source={{ uri: lastYear.photos[0].thumb }} style={styles.thumb} /> : undefined}
              onPress={() => (lastYear.event ? router.push(`/event/${lastYear.event.id}`) : setViewing(lastYear.photos[0]!.id))}
            />
          </View>
        )}
      </ScrollView>
      {covered && <Animated.View testID="under-clock" entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={[styles.clock, { height: top }]} />}

      <MoodSheet visible={moodOpen} onClose={() => setMoodOpen(false)} today={today} current={myMood ?? null} />
      <PhotoViewer
        photos={(lastYear?.photos ?? []).map(p => ({ id: p.id, source: p.ref, thumb: p.thumb, by: p.by, at: p.createdAt }))}
        startId={viewing} onClose={() => setViewing(null)}
      />
      {camera.element}
    </View>
  );
}

const describe = (mood: MoodCheck) => mood.memo ?? `기분 ${moodLabel(mood.mood)}`;

/** 상대의 한 줄. 누르면 채팅으로 간다. */
function PartnerLine({ person, mood, loading, styles }: { person: ReturnType<typeof useMembers>['partner']; mood: MoodCheck | null | undefined; loading: boolean; styles: Styles }) {
  if (mood === undefined && loading) {
    const face = person.uid ? <Avatar person={person} /> : <Skeleton width={size.avatar.md} height={size.avatar.md} style={styles.round} />;
    return <View style={styles.partner}>{face}<View style={styles.fill}><SkeletonBlock lines={2} /></View></View>;
  }
  const meet = mood?.canMeet ? '오늘 만날 수 있음' : null;
  // 한 줄 없이 기분만 남겼으면 기분과 만날 수 있는지를 한 줄 자리에 올린다.
  const main = !mood ? `${eunNeun(person.name)} 아직 조용해요` : mood.memo ?? [`기분 ${moodLabel(mood.mood)}`, meet].filter(Boolean).join(' · ');
  const sub = !mood ? null : [person.name, mood.memo ? meet : null].filter(Boolean).join(' · ');
  return (
    <Pressable testID="partner-line" onPress={() => router.navigate('/chat')} accessibilityRole="button" accessibilityLabel={[main, sub, '채팅으로 가기'].filter(Boolean).join(', ')} style={({ pressed }) => [styles.partner, pressed && styles.pressed]}>
      <Avatar person={person} />
      <View style={styles.fill}>
        <Text style={mood ? styles.main : styles.quiet} numberOfLines={3}>{main}</Text>
        {sub && <Text style={styles.sub}>{sub}</Text>}
      </View>
    </Pressable>
  );
}

/** 오늘 · 토요일 · 5일 뒤 · 1월 9일 · 12일 뒤 */
function whenText(event: CalendarEvent, today: string): string {
  const day = toKSTYMD(event.date);
  // 며칠째 이어지는 일정은 오늘 일정이다.
  if (day <= today) return '오늘';
  return `${daysBetween(today, day) <= 7 ? `${weekdayOf(day)}요일` : `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`} · ${relativeDay(day, today)}`;
}

function When({ event, today, styles }: { event: CalendarEvent; today: string; styles: Styles }) {
  const text = whenText(event, today);
  return text === '오늘' ? <Text style={styles.now} testID="next-event-today">{text}</Text> : <Text style={styles.when}>{text}</Text>;
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:    { flex: 1, backgroundColor: colors.bg.base },
  fill:      { flex: 1 },
  clock:     { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg.base },
  body:      { paddingBottom: space[10] },
  section:   { paddingHorizontal: space[5], paddingTop: space[5] },
  partner:   { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: size.touch },
  round:     { borderRadius: radius.pill },
  pressed:   { opacity: 0.6 },
  main:      { ...typography.body, color: colors.text.primary },
  quiet:     { ...typography.body, color: colors.text.muted },
  sub:       { ...typography.label, fontFamily: typography.body.fontFamily, fontWeight: typography.body.fontWeight, color: colors.text.muted },
  mine:      { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: size.touch, paddingLeft: size.avatar.md + space[3] },
  mineText:  { ...typography.caption, color: colors.text.muted, flex: 1 },
  mineEdit:  { ...typography.caption, color: colors.text.secondary },
  waiting:   { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: size.row },
  done:      { minHeight: size.row, justifyContent: 'center', paddingVertical: space[3] },
  doneTitle: { ...typography.body, color: colors.text.primary },
  doneNext:  { ...typography.caption, color: colors.text.muted },
  now:       { ...typography.caption, color: colors.accent.ink, fontFamily: typography.bodyBold.fontFamily, fontWeight: typography.bodyBold.fontWeight },
  when:      { ...typography.caption, color: colors.text.muted },
  link:      { ...typography.caption, color: colors.text.primary, textDecorationLine: 'underline' },
  thumb:     { width: size.thumb, height: size.thumb, borderRadius: radius.lg, backgroundColor: colors.bg.subtle },
});
