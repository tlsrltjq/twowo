import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EventForm } from '../../../components/event/EventForm';
import { CalendarEvent, CalendarEventInput, deleteEvent, eventDay, subscribeEvent, updateEvent } from '../../../core/calendar';
import { useLive } from '../../../core/firestore-hooks';
import { useMembers } from '../../../core/members';
import { eventDateFromYMD } from '../../../core/utils/date';
import { iGa } from '../../../core/utils/josa';
import { EmptyState } from '../../../design-system/EmptyState';
import { LoadFailed } from '../../../design-system/LoadFailed';
import { ScreenHeader } from '../../../design-system/ScreenHeader';
import { SkeletonBlock } from '../../../design-system/Skeleton';
import { useColors } from '../../../design-system/ThemeContext';
import { Colors } from '../../../design-system/themes';
import { space } from '../../../design-system/tokens';

export default function EditEventScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { partner } = useMembers();
  const event = useLive<CalendarEvent | null>(`event:${id}`, (next, fail) => subscribeEvent(id, next, fail));
  /** 처음 읽은 값으로 폼을 채운다. 쓰는 동안 상대가 고쳐도 내 입력을 덮지 않는다. */
  const first = useRef<CalendarEvent | null>(null);
  first.current ??= event.data ?? null;
  const erasing = useRef(false);

  const start = first.current;
  const initial = useMemo(() => start && {
    title: start.title, type: start.type, day: eventDay(start), time: start.time, placeName: start.placeName ?? '', memo: start.memo ?? '', reminders: start.reminders,
  }, [start]);

  // 내가 지우는 중이면 닫힐 때까지 폼을 그대로 둔다.
  if (initial && (event.data !== null || erasing.current)) {
    return (
      <EventForm
        heading="일정 고치기" initial={initial} photoCount={event.data?.photoIds.length ?? 0}
        onDelete={async () => {
          erasing.current = true;
          try { await deleteEvent(id); } catch (error) { erasing.current = false; throw error; }
        }}
        onSave={async (v, changed) => {
          const patch: Partial<CalendarEventInput> = {};
          if (changed.includes('title')) patch.title = v.title;
          if (changed.includes('type')) patch.type = v.type;
          if (changed.includes('day')) patch.date = eventDateFromYMD(v.day);
          if (changed.includes('time')) patch.time = v.time;
          if (changed.includes('reminders')) patch.reminders = v.reminders;
          if (changed.includes('placeName')) patch.placeName = v.placeName || undefined;
          if (changed.includes('memo')) patch.memo = v.memo || undefined;
          if (changed.length > 0) await updateEvent(id, patch);
        }}
      />
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader close onBack={() => router.back()} />
      {event.data === null ? <EmptyState title={start ? `${iGa(partner.name)} 이 일정을 지웠어요` : '지워진 일정이에요'} action={{ label: '닫기', onPress: () => router.back() }} />
        : event.failed ? <View style={styles.body}><LoadFailed onRetry={event.retry} /></View>
        : <View style={styles.body}><SkeletonBlock lines={4} /></View>}
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg.base },
  body:   { paddingHorizontal: space[5], paddingTop: space[3] },
});
