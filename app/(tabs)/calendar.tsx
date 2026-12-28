import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Calendar, DateData, LocaleConfig } from 'react-native-calendars';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MonthDayComponent } from '../../components/calendar/_CalendarDayCell';
import { DateView } from '../../components/calendar/_DateView';
import { ExerciseView } from '../../components/calendar/_ExerciseView';
import { PhotoView } from '../../components/calendar/_PhotoView';
import { CalendarEventCard, useDotColor } from '../../components/calendar/_shared';
import { WeekAgenda } from '../../components/calendar/_WeekAgenda';
import { Couple, subscribeCouple } from '../../core/couple';
import { usePartnerProfile } from '../../core/couple/usePartnerProfile';
import { useCalendarEvents, useCalendarEventsByType, useEventThumbnails, usePhotoEvents } from '../../core/memory';
import { useAuthStore } from '../../core/stores/auth.store';
import {
  addDaysYMD, getAnniversaryMarkers, getTodayKST, kstDayEnd, kstDayStart, monthRangeYMD, parseYMD, startOfWeekYMD, toKSTYMD,
} from '../../core/utils/date';
import { tsToDate } from '../../core/utils/firestore';
import { EmptyState } from '../../design-system/EmptyState';
import { Skeleton } from '../../design-system/Skeleton';
import { Spinner } from '../../design-system/Spinner';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, shadow, space, typography } from '../../design-system/tokens';

type ViewTab = 'calendar' | 'exercise' | 'date' | 'photos';
type CalendarMode = 'month' | 'week';

const DOTS_MAX = 5;

LocaleConfig.locales.ko = {
  monthNames:      ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'],
  monthNamesShort: ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'],
  dayNames:        ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'],
  dayNamesShort:   ['일', '월', '화', '수', '목', '금', '토'],
  today:           '오늘',
};
LocaleConfig.defaultLocale = 'ko';

const VIEW_TABS: { key: ViewTab; label: string }[] = [
  { key: 'calendar', label: '달력' },
  { key: 'exercise', label: '운동' },
  { key: 'date',     label: '데이트' },
  { key: 'photos',   label: '사진' },
];

export default function CalendarScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const dotColorMap = useDotColor();

  const { coupleId, user } = useAuthStore();
  const myUid = user?.uid ?? '';
  const { partnerName } = usePartnerProfile(coupleId, myUid || null);
  const [couple, setCouple] = useState<Couple | null>(null);
  useEffect(() => {
    if (!coupleId) return;
    return subscribeCouple(coupleId, setCouple);
  }, [coupleId]);

  const [activeView, setActiveView]     = useState<ViewTab>('calendar');
  const [calendarMode, setCalendarMode] = useState<CalendarMode>('month');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayKST);
  const [currentMonth, setCurrentMonth] = useState<string>(() => getTodayKST().slice(0, 7)); // 'YYYY-MM'
  const [calendarKey, setCalendarKey]   = useState(0);

  // 조회 범위는 날짜 문자열로 정하고, 쿼리에 넘길 때만 그날의 처음과 끝(KST) 시각으로 바꾼다.
  const month     = useMemo(() => {
    const [y = 0, m = 1] = currentMonth.split('-').map(Number);
    return monthRangeYMD(y, m);
  }, [currentMonth]);
  const weekStart = useMemo(() => startOfWeekYMD(selectedDate), [selectedDate]);
  const weekDays  = useMemo(() => Array.from({ length: 7 }, (_, i) => parseYMD(addDaysYMD(weekStart, i))), [weekStart]);

  const firstDay = calendarMode === 'week' ? weekStart                : month.first;
  const lastDay  = calendarMode === 'week' ? addDaysYMD(weekStart, 6) : month.last;

  const { events, loading } = useCalendarEvents(coupleId, { from: kstDayStart(firstDay), to: kstDayEnd(lastDay) });
  const { events: exerciseEvents, loading: exerciseLoading } = useCalendarEventsByType(
    activeView === 'exercise' ? coupleId : null, 'exercise',
  );
  const { events: dateEvents, loading: dateLoading } = useCalendarEventsByType(
    activeView === 'date' ? coupleId : null, 'date',
  );
  const { events: photoEvents, loading: photoLoading } = usePhotoEvents(
    activeView === 'photos' ? coupleId : null,
  );

  const thumbnails = useEventThumbnails(events);

  const anniversaryBase = useMemo(() => {
    const raw = couple?.anniversaryDate ?? couple?.createdAt;
    return raw ? toKSTYMD(tsToDate(raw)) : null;
  }, [couple?.anniversaryDate, couple?.createdAt]);
  const anniversaryMarkers = useMemo<Record<string, string>>(() => {
    if (!anniversaryBase) return {};
    const list = getAnniversaryMarkers(anniversaryBase, firstDay, lastDay);
    return Object.fromEntries(list.map(m => [m.dateString, m.label]));
  }, [anniversaryBase, firstDay, lastDay]);

  const dotsByDate = useMemo(() => {
    const marks: Record<string, { color: string }[]> = {};
    events.forEach(ev => {
      const key = toKSTYMD(ev.date);
      if (!marks[key]) marks[key] = [];
      if (marks[key]!.length < DOTS_MAX) {
        marks[key]!.push({ color: dotColorMap[ev.type] ?? colors.text.muted });
      }
    });
    return marks;
  }, [events, dotColorMap, colors.text.muted]);

  const markedDates = useMemo(() => {
    const marks: Record<string, { dots: { color: string }[]; selected?: boolean; selectedColor?: string; hasThumbnail?: boolean }> = {};
    Object.entries(dotsByDate).forEach(([key, dots]) => {
      marks[key] = { dots, hasThumbnail: Boolean(thumbnails[key]) };
    });
    if (marks[selectedDate]) {
      marks[selectedDate]!.selected = true;
      marks[selectedDate]!.selectedColor = colors.accent.primary;
    } else {
      marks[selectedDate] = { dots: [], selected: true, selectedColor: colors.accent.primary };
    }
    return marks;
  }, [dotsByDate, selectedDate, thumbnails, colors.accent.primary]);

  const dayEvents = useMemo(
    () => events.filter(ev => toKSTYMD(ev.date) === selectedDate),
    [events, selectedDate],
  );

  const onDayPress    = useCallback((day: DateData) => setSelectedDate(day.dateString), []);
  const onMonthChange = useCallback((shown: DateData) => setCurrentMonth(shown.dateString.slice(0, 7)), []);

  const goToToday = useCallback(() => {
    const today = getTodayKST();
    setSelectedDate(today);
    setCurrentMonth(today.slice(0, 7));
    setCalendarKey(k => k + 1);
  }, []);

  const showMonthMode = useCallback(() => {
    setCurrentMonth(selectedDate.slice(0, 7));
    setCalendarKey(k => k + 1);
    setCalendarMode('month');
  }, [selectedDate]);

  const showWeekMode = useCallback(() => setCalendarMode('week'), []);

  const goPrevWeek = useCallback(() => {
    setSelectedDate(prev => addDaysYMD(prev, -7));
  }, []);

  const goNextWeek = useCallback(() => {
    setSelectedDate(prev => addDaysYMD(prev, 7));
  }, []);

  if (!coupleId) return <Spinner />;

  return (
    <SafeAreaView testID="screen-calendar" style={styles.container} edges={['top']}>
      <View style={styles.viewTabBar}>
        {VIEW_TABS.map(v => (
          <TouchableOpacity
            key={v.key}
            style={[styles.viewTab, activeView === v.key && styles.viewTabActive]}
            onPress={() => setActiveView(v.key)}
          >
            <Text style={[styles.viewTabText, activeView === v.key && styles.viewTabTextActive]}>
              {v.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {activeView === 'calendar' && (
        <View style={styles.flex}>
          <View style={styles.calendarToolbar}>
            <View style={styles.viewModeToggle}>
              <TouchableOpacity
                onPress={showMonthMode}
                style={[styles.viewModeBtn, calendarMode === 'month' && styles.viewModeBtnActive]}
              >
                <Text style={[styles.viewModeBtnText, calendarMode === 'month' && styles.viewModeBtnTextActive]}>월</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={showWeekMode}
                style={[styles.viewModeBtn, calendarMode === 'week' && styles.viewModeBtnActive]}
              >
                <Text style={[styles.viewModeBtnText, calendarMode === 'week' && styles.viewModeBtnTextActive]}>주</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity onPress={goToToday} style={styles.todayBtn}>
              <Text style={styles.todayBtnText}>오늘</Text>
            </TouchableOpacity>
          </View>
          {calendarMode === 'week' ? (
            <WeekAgenda
              weekDays={weekDays}
              events={events}
              loading={loading}
              myUid={myUid}
              partnerName={partnerName}
              anniversaryMarkers={anniversaryMarkers}
              onPrevWeek={goPrevWeek}
              onNextWeek={goNextWeek}
            />
          ) : (
            <>
              <Calendar
                key={`${calendarKey}-${colors.bg.base}`}
                style={{ backgroundColor: colors.bg.base }}
                current={`${currentMonth}-01`}
                markingType="multi-dot"
                monthFormat="yyyy년 M월"
                markedDates={markedDates}
                onDayPress={onDayPress}
                onMonthChange={onMonthChange}
                dayComponent={({ date, state, marking, onPress }) => (
                  <MonthDayComponent
                    date={date}
                    state={marking?.selected ? 'selected' : state}
                    dots={date ? dotsByDate[date.dateString] ?? [] : []}
                    thumbnailUrl={date ? thumbnails[date.dateString] : undefined}
                    {...(date && anniversaryMarkers[date.dateString] ? { anniversaryLabel: anniversaryMarkers[date.dateString] } : {})}
                    onPress={() => onPress?.(date)}
                  />
                )}
                theme={{
                  backgroundColor:            colors.bg.base,
                  calendarBackground:         colors.bg.base,
                  selectedDayBackgroundColor: colors.accent.primary,
                  selectedDayTextColor:       colors.text.inverse,
                  todayTextColor:             colors.accent.primary,
                  dayTextColor:               colors.text.primary,
                  textDisabledColor:          colors.text.muted,
                  monthTextColor:             colors.text.primary,
                  textSectionTitleColor:      colors.text.secondary,
                  arrowColor:                 colors.text.secondary,
                  textDayFontFamily:          'Pretendard-Regular',
                  textMonthFontFamily:        'Pretendard-SemiBold',
                  textDayHeaderFontFamily:    'Pretendard-Regular',
                }}
              />
              {loading ? (
                <View style={styles.skeletonContainer}>
                  {[0, 1, 2].map(i => <Skeleton key={i} style={styles.skeletonRow} />)}
                </View>
              ) : dayEvents.length === 0 ? (
                <EmptyState title="이 날은 일정이 없어요" description="+ 버튼으로 추가할 수 있어요" />
              ) : (
                <FlatList
                  data={dayEvents}
                  keyExtractor={item => item.id}
                  renderItem={({ item }) => <CalendarEventCard event={item} myUid={myUid} partnerName={partnerName} />}
                  contentContainerStyle={styles.listContent}
                />
              )}
            </>
          )}
        </View>
      )}

      {activeView === 'exercise' && <ExerciseView events={exerciseEvents} loading={exerciseLoading} myUid={myUid} partnerName={partnerName} />}
      {activeView === 'date'     && <DateView     events={dateEvents}     loading={dateLoading}     myUid={myUid} partnerName={partnerName} />}
      {activeView === 'photos'   && <PhotoView    events={photoEvents}    loading={photoLoading}    />}

      <Pressable
        testID="btn-new-event"
        style={styles.fab}
        onPress={() => router.push('/event/new')}
        accessibilityLabel="새 일정 추가"
      >
        <Plus size={24} color={colors.text.inverse} strokeWidth={2} />
      </Pressable>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  container:         { flex: 1, backgroundColor: colors.bg.base },
  flex:              { flex: 1 },
  viewTabBar:        { flexDirection: 'row', backgroundColor: colors.bg.base, borderBottomWidth: hairline, borderBottomColor: colors.border.strong },
  viewTab:           { flex: 1, paddingVertical: space[3], alignItems: 'center' },
  viewTabActive:     { borderBottomWidth: 2, borderBottomColor: colors.text.primary },
  viewTabText:       { ...typography.caption, color: colors.text.secondary },
  viewTabTextActive: { ...typography.caption, color: colors.text.primary, fontFamily: typography.bodyBold.fontFamily },
  skeletonContainer: { padding: space[4], gap: space[3] },
  skeletonRow:       { height: 60, borderRadius: radius.md },
  listContent:       { padding: space[4], gap: space[3], paddingBottom: 96 },
  calendarToolbar:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space[5], paddingVertical: space[3], backgroundColor: colors.bg.base },
  viewModeToggle:       { flexDirection: 'row', borderWidth: hairline * 2, borderColor: colors.border.strong, borderRadius: radius.md, overflow: 'hidden' },
  viewModeBtn:          { paddingHorizontal: space[4], paddingVertical: space[1], backgroundColor: colors.bg.surface },
  viewModeBtnActive:    { backgroundColor: colors.text.primary },
  viewModeBtnText:      { ...typography.tiny, color: colors.text.secondary },
  viewModeBtnTextActive: { color: colors.text.inverse, fontFamily: typography.bodyBold.fontFamily },
  todayBtn:          { paddingHorizontal: space[3], paddingVertical: space[1], borderRadius: radius.md, borderWidth: hairline * 2, borderColor: colors.border.strong },
  todayBtnText:      { ...typography.tiny, color: colors.text.primary },
  eventCard:         { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bg.surface, borderRadius: radius.md, padding: space[4], gap: space[3] },
  typeDot:           { width: 10, height: 10, borderRadius: 5 },
  eventInfo:         { flex: 1 },
  eventTitle:        { ...typography.bodyBold, color: colors.text.primary },
  eventSub:          { ...typography.caption, color: colors.text.secondary, marginTop: 2 },
  fab:               { position: 'absolute', right: space[5], bottom: space[6], width: space[12] + space[1], height: space[12] + space[1], borderRadius: radius.pill, backgroundColor: colors.text.primary, alignItems: 'center', justifyContent: 'center', ...shadow.md },
});
