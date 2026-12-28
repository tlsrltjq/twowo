import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { AnniversaryRow } from '../../components/calendar/AnniversaryRow';
import { EventRow, shortDay } from '../../components/calendar/EventRow';
import { DayMark, MonthGrid } from '../../components/calendar/MonthGrid';
import { VoteLine } from '../../components/calendar/VoteLine';
import { WeekList } from '../../components/calendar/WeekList';
import { typeLabel } from '../../components/event/types';
import { CalendarEvent, eventDay, streakUntil, subscribeEvents, subscribeEventsByType } from '../../core/calendar';
import { useFeatures } from '../../core/features/useFeatures';
import { useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useEventCovers } from '../../core/memory';
import { useAuthStore } from '../../core/stores/auth.store';
import { addDaysYMD, formatDayLong, getAnniversaryMarkers, monthRangeYMD, relativeDay, startOfWeekYMD } from '../../core/utils/date';
import { eunNeun } from '../../core/utils/josa';
import { useTodayKST } from '../../core/utils/useToday';
import { Chip } from '../../design-system/Chip';
import { haptic } from '../../design-system/haptics';
import { IconButton } from '../../design-system/IconButton';
import { LoadFailed } from '../../design-system/LoadFailed';
import { TabHeader } from '../../design-system/ScreenHeader';
import { Segment } from '../../design-system/Segment';
import { Skeleton } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { size, space, typography } from '../../design-system/tokens';

type Mode = 'month' | 'week';
type Kind = 'all' | 'date' | 'exercise';

const KINDS: { id: Kind; label: string }[] = [{ id: 'all', label: '전체' }, { id: 'date', label: typeLabel('date') }, { id: 'exercise', label: typeLabel('exercise') }];
const NONE: CalendarEvent[] = [];
/** 이만큼 옆으로 밀면 다음 달(주)로 넘어간다 */
const SWIPE = 48;

const monthOf = (ymd: string) => { const [y = 0, m = 1] = ymd.split('-').map(Number); return { year: y, month: m, ...monthRangeYMD(y, m) }; };
const dotted = (ymd: string) => `${Number(ymd.slice(5, 7))}.${Number(ymd.slice(8))}`;

export default function CalendarScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const today = useTodayKST();
  const { since } = useMembers();
  const { isOn } = useFeatures();
  const [mode, setMode] = useState<Mode>('month');
  const [kind, setKind] = useState<Kind>('all');
  /** 보여 줄 달이나 주를 정하는 날 */
  const [anchor, setAnchor] = useState(today);
  /** 고른 날. 고르지 않았으면 그 달의 목록을 보여 준다. */
  const [picked, setPicked] = useState<string | null>(today);

  const show = useCallback((day: string, pick: string | null) => { setAnchor(day); setPicked(pick); }, []);
  // 켜 둔 채 자정을 넘기면 고른 날도 새 오늘로 따라간다.
  const lastToday = useRef(today);
  useEffect(() => {
    if (picked === lastToday.current && picked !== today) show(today, today);
    lastToday.current = today;
  }, [today, picked, show]);

  const month = monthOf(anchor);
  const weekFirst = startOfWeekYMD(anchor);
  const first = mode === 'week' ? weekFirst : month.first;
  const last = mode === 'week' ? addDaysYMD(weekFirst, 6) : month.last;
  const isNow = first <= today && today <= last;

  const live = useLive<CalendarEvent[]>(coupleId && `events:${coupleId}:${first}:${last}`, (next, fail) => subscribeEvents(coupleId!, { first, last }, next, fail));
  const all = live.data ?? NONE;
  const events = useMemo(() => (kind === 'all' ? all : all.filter(e => e.type === kind)), [all, kind]);
  const loading = live.data === undefined && !live.failed;
  const covers = useEventCovers(events);
  const byDay = useMemo(() => {
    const days: Record<string, CalendarEvent[]> = {};
    for (const event of events) (days[eventDay(event)] ??= []).push(event);
    return days;
  }, [events]);
  const marks = useMemo(() => Object.fromEntries(Object.entries(byDay).map(([day, list]): [string, DayMark] => {
    const photo = list.map(e => covers[e.id]).find(Boolean);
    return [day, { events: list.length, ...(photo ? { photo } : {}) }];
  })), [byDay, covers]);
  const anniversaries = useMemo(() => (since ? Object.fromEntries(getAnniversaryMarkers(since, first, last).map(m => [m.dateString, m.label])) : {}), [since, first, last]);

  // 연속 기록은 이달 밖으로 이어질 수 있어 그 유형만 따로 읽는다. 읽지 못하면 횟수만 보여 준다.
  const typed = useLive<CalendarEvent[]>(coupleId && kind !== 'all' ? `typed:${coupleId}:${kind}` : null, (next, fail) => subscribeEventsByType(coupleId!, kind, next, fail));
  const streak = useMemo(() => (typed.data ? streakUntil(new Set(typed.data.map(eventDay)), today) : 0), [typed.data, today]);

  const move = useCallback((by: 1 | -1) => {
    const next = mode === 'week' ? addDaysYMD(startOfWeekYMD(anchor), 7 * by) : by === 1 ? addDaysYMD(monthOf(anchor).last, 1) : monthOf(addDaysYMD(monthOf(anchor).first, -1)).first;
    const end = mode === 'week' ? addDaysYMD(next, 6) : monthOf(next).last;
    if (next <= today && today <= end) show(today, today); else show(next, null);
  }, [mode, anchor, today, show]);
  const changeMode = (to: Mode) => {
    if (to === 'week') setAnchor(picked ?? (isNow ? today : anchor));
    else setPicked(anchor.slice(0, 7) === today.slice(0, 7) ? today : null);
    setMode(to);
  };
  const changeKind = (to: Kind) => {
    setKind(to);
    // 유형을 고르면 그 달의 기록을 모아 보여 주고, 전체로 돌아오면 다시 오늘을 고른다.
    setPicked(to === 'all' && isNow ? today : null);
  };
  const pick = useCallback((day: string) => { haptic.select(); setAnchor(day); setPicked(before => (before === day ? null : day)); }, []);
  const plan = (day: string) => router.push({ pathname: '/event/new', params: { day, ...(kind === 'all' ? {} : { type: kind }) } });

  const swipe = useMemo(() => Gesture.Pan().activeOffsetX([-24, 24]).failOffsetY([-16, 16])
    .onEnd(e => { if (Math.abs(e.translationX) > SWIPE) scheduleOnRN(move, e.translationX < 0 ? 1 : -1); }), [move]);

  const count = (id: Kind) => (id === 'all' ? all.length : all.filter(e => e.type === id).length);
  const monthName = isNow ? '이달' : `${month.month}월`;
  const title = mode === 'week' ? `${dotted(first)} – ${dotted(last)}` : `${month.year === Number(today.slice(0, 4)) ? '' : `${month.year}년 `}${month.month}월`;

  return (
    <SafeAreaView testID="screen-calendar" style={styles.screen} edges={['top']}>
      <TabHeader
        title={title}
        right={
          <>
            {!isNow && <Pressable testID="btn-go-today" onPress={() => show(today, today)} accessibilityRole="button" accessibilityLabel="오늘로 가기" style={styles.textButton}><Text style={styles.textButtonText}>오늘</Text></Pressable>}
            <Segment testID="mode" value={mode} onChange={changeMode} options={[{ id: 'month', label: '월', name: '월 보기' }, { id: 'week', label: '주', name: '주 보기' }]} />
            <IconButton icon={Plus} label="새 일정" size="lg" testID="btn-new-event" onPress={() => plan(picked ?? (isNow ? today : first))} />
          </>
        }
      />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.tools}>
          <View style={styles.chips}>
            {KINDS.map(({ id, label }) => {
              const n = mode === 'month' ? count(id) : 0;
              return <Chip key={id} testID={`chip-${id}`} label={n > 0 ? `${label} ${n}` : label} selected={kind === id} onPress={() => changeKind(id)} />;
            })}
          </View>
          <IconButton icon={ChevronLeft} label={mode === 'week' ? '지난주' : '지난달'} onPress={() => move(-1)} testID="btn-prev" />
          <IconButton icon={ChevronRight} label={mode === 'week' ? '다음 주' : '다음 달'} onPress={() => move(1)} testID="btn-next" />
        </View>

        <GestureDetector gesture={swipe}>
          <View collapsable={false}>
            {mode === 'month' && <MonthGrid first={first} last={last} today={today} picked={picked} marks={marks} loading={loading} onPick={pick} />}
            {mode === 'week' && !live.failed && <View style={styles.list}><WeekList first={first} today={today} byDay={byDay} anniversaries={anniversaries} loading={loading} emptyText={kind === 'all' ? '비어 있어요' : `${eunNeun(typeLabel(kind))} 없어요`} onPlan={plan} /></View>}
          </View>
        </GestureDetector>
        {mode === 'month' && kind !== 'all' && events.length > 0 && (
          <Text style={styles.summary} testID="kind-summary">{[`${monthName} ${events.length}번`, isNow && streak > 1 && `연속 ${streak}일`].filter(Boolean).join(' · ')}</Text>
        )}

        <View style={styles.list}>
          {isOn('date-decision') && <View style={styles.vote}><VoteLine /></View>}
          {live.failed ? <LoadFailed onRetry={live.retry} />
            : mode === 'week' ? null
            : picked !== null ? (
              <>
                <Text style={styles.heading} accessibilityRole="header" testID="picked-day">{formatDayLong(picked, today)}<Text style={picked === today ? styles.today : styles.quiet}>{`  ${relativeDay(picked, today)}`}</Text></Text>
                {anniversaries[picked] && <AnniversaryRow label={anniversaries[picked]!} />}
                {loading ? <Waiting /> : byDay[picked]?.map(event => <EventRow key={event.id} event={event} today={today} />) ?? (
                  <View style={styles.empty} testID="day-empty">
                    <Text style={styles.quiet}>{kind === 'all' ? '이 날은 비어 있어요' : `이 날 ${eunNeun(typeLabel(kind))} 없어요`}</Text>
                    <Pressable testID="btn-plan" onPress={() => plan(picked)} accessibilityRole="button" style={styles.textButton}><Text style={styles.link}>일정 잡기</Text></Pressable>
                  </View>
                )}
              </>
            ) : loading ? <Waiting /> : (
              <>
                {kind === 'all' && Object.entries(anniversaries).map(([day, label]) => <AnniversaryRow key={day} label={label} day={shortDay(day)} />)}
                {events.map(event => <EventRow key={event.id} event={event} today={today} showDay />)}
                {events.length === 0 && <View style={styles.empty}><Text style={styles.quiet} testID="month-empty">{isNow ? '이달에는 아직 없어요' : `${month.month}월에는 없어요`}</Text></View>}
              </>
            )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Waiting() {
  return <View style={waiting.box} testID="list-waiting">{[0, 1].map(i => <View key={i} style={waiting.row}><Skeleton width={i ? '45%' : '65%'} height={14} /></View>)}</View>;
}
const waiting = StyleSheet.create({ box: {}, row: { minHeight: size.row, justifyContent: 'center' } });

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:         { flex: 1, backgroundColor: colors.bg.base },
  body:           { paddingBottom: space[10] },
  tools:          { flexDirection: 'row', alignItems: 'center', paddingLeft: space[5], paddingRight: space[2], paddingBottom: space[2] },
  chips:          { flex: 1, flexDirection: 'row', gap: space[2] },
  textButton:     { minHeight: size.touch, minWidth: size.touch, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[2] },
  textButtonText: { ...typography.caption, color: colors.text.secondary },
  summary:        { ...typography.caption, color: colors.text.secondary, paddingHorizontal: space[5], paddingTop: space[3] },
  list:           { paddingHorizontal: space[5] },
  vote:           { paddingTop: space[2] },
  heading:        { ...typography.label, color: colors.text.secondary, paddingTop: space[4], paddingBottom: space[1] },
  today:          { color: colors.accent.ink },
  quiet:          { ...typography.caption, color: colors.text.muted },
  empty:          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: size.row },
  link:           { ...typography.caption, color: colors.text.primary, textDecorationLine: 'underline' },
});
