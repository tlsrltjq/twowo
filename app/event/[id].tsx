import { router, useLocalSearchParams } from 'expo-router';
import { Bell, Camera, MapPin, Pencil } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { EventCover } from '../../components/event/EventCover';
import { EventPhotos } from '../../components/event/EventPhotos';
import { FirstMomentRow } from '../../components/event/FirstMomentRow';
import { typeColor, typeLabel } from '../../components/event/types';
import { useEventUploads } from '../../components/event/useEventUploads';
import { PhotoViewer } from '../../components/PhotoViewer';
import { CalendarEvent, coverOf, eventDay, setEventCover, subscribeEvent } from '../../core/calendar';
import { useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { EventPhoto, inOrder, subscribeEventPhotos } from '../../core/memory';
import { choosePhotos } from '../../core/photos/pick';
import { deletePhoto, MAX_PHOTOS } from '../../core/storage';
import { useAuthStore } from '../../core/stores/auth.store';
import { useDeviceStore } from '../../core/stores/device.store';
import { showAlert } from '../../core/utils/alert';
import { formatClock, formatDayLong, formatHour, relativeDay } from '../../core/utils/date';
import { iGa } from '../../core/utils/josa';
import { useTodayKST } from '../../core/utils/useToday';
import { EmptyState } from '../../design-system/EmptyState';
import { IconButton } from '../../design-system/IconButton';
import { LoadFailed } from '../../design-system/LoadFailed';
import { SafeArea } from '../../design-system/SafeArea';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { SectionHeader } from '../../design-system/SectionHeader';
import { Skeleton, SkeletonBlock } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, size, space, typography } from '../../design-system/tokens';

const NONE: EventPhoto[] = [];

/** 지도 앱에서 장소 이름으로 찾는다 */
const openMap = (name: string) => {
  const q = encodeURIComponent(name);
  Linking.openURL(Platform.OS === 'ios' ? `https://maps.apple.com/?q=${q}` : `geo:0,0?q=${q}`).catch(() => showAlert('지도 앱을 열지 못했어요'));
};

const reminderText = ({ reminders, time }: CalendarEvent, dayBeforeAt: string) =>
  [reminders.includes('dayBefore') && `전날 ${formatHour(dayBeforeAt)}`, time && reminders.includes('hourBefore') && '1시간 전'].filter(Boolean).join(', ');

export default function EventDetailScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const coupleId = useAuthStore(s => s.coupleId);
  const today = useTodayKST();
  const eventReminder = useDeviceStore(s => s.eventReminder);
  const { me, partner } = useMembers();
  const live = useLive<CalendarEvent | null>(`event:${id}`, (next, fail) => subscribeEvent(id, next, fail));
  const event = live.data ?? null;
  const hasPhotos = (event?.photoIds.length ?? 0) > 0;
  const loaded = useLive<EventPhoto[]>(coupleId && hasPhotos ? `event-photos:${coupleId}:${id}` : null, (next, fail) => subscribeEventPhotos(coupleId!, id, next, fail));
  const photos = useMemo(() => (event && loaded.data ? inOrder(event, loaded.data) : NONE), [event, loaded.data]);
  const uploads = useEventUploads(event, useMemo(() => new Set(photos.map(p => p.id)), [photos]));
  const [viewing, setViewing] = useState<string | null>(null);

  if (!event) {
    return (
      <SafeArea style={styles.screen} edges={['top']}>
        <ScreenHeader onBack={() => router.back()} />
        {live.data === null ? <EmptyState title="지워진 일정이에요" action={{ label: '뒤로', onPress: () => router.back() }} />
          : live.failed ? <View style={styles.body}><LoadFailed onRetry={live.retry} /></View>
          : <View style={styles.body}><SkeletonBlock lines={3} /></View>}
      </SafeArea>
    );
  }

  const day = eventDay(event);
  const past = day < today;
  const reminder = past || !eventReminder.on ? '' : reminderText(event, eventReminder.at);
  const maker = event.createdBy === me.uid ? me.name : event.createdBy === partner.uid ? partner.name : null;
  const any = hasPhotos || uploads.pending.length > 0;
  const add = async () => uploads.add(await choosePhotos(MAX_PHOTOS - event.photoIds.length - uploads.pending.length));

  return (
    <SafeArea testID="screen-event-detail" style={styles.screen} edges={['top']}>
      <ScreenHeader onBack={() => router.back()} right={<IconButton icon={Pencil} label="고치기" onPress={() => router.push(`/event/edit/${id}`)} testID="btn-event-edit" />} />
      {/* handled: "처음으로 남기기" 시트에 자판이 떠 있을 때 첫 누름을 이 스크롤이 가져가지 않게 한다 */}
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {photos.length > 0 ? <EventCover photos={photos} onOpen={setViewing} />
          : hasPhotos && !loaded.failed ? <Skeleton height={Math.round(width * 0.75)} style={styles.coverWait} />
          : past && !any ? (
            <Pressable testID="btn-first-photo" onPress={() => { void add(); }} accessibilityRole="button" style={({ pressed }) => [styles.first, { height: Math.round(width * 0.45) }, pressed && styles.pressed]}>
              <Camera size={size.icon.lg} color={colors.text.muted} strokeWidth={1.6} />
              <Text style={styles.firstText}>이 날 사진 남기기</Text>
            </Pressable>
          ) : null}

        <View style={styles.body}>
          <View style={styles.line}>
            <View style={[styles.dot, { backgroundColor: typeColor(event.type, colors) }]} />
            <Text style={styles.type}>{typeLabel(event.type)}</Text>
          </View>
          <Text style={styles.title} accessibilityRole="header">{event.title}</Text>
          <View style={styles.line}>
            <Text style={styles.when}>{[formatDayLong(day, today), event.time && formatClock(event.time)].filter(Boolean).join(' · ')}</Text>
            {!past && <Text style={[styles.left, day === today && styles.today]} testID="event-left">{relativeDay(day, today)}</Text>}
          </View>

          {event.placeName && (
            <Pressable testID="btn-event-place" onPress={() => openMap(event.placeName!)} accessibilityRole="link" accessibilityLabel={`${event.placeName}, 지도에서 찾기`} style={({ pressed }) => [styles.info, pressed && styles.pressed]}>
              <MapPin size={size.icon.md} color={colors.text.muted} strokeWidth={1.8} />
              <Text style={[styles.infoText, styles.link]}>{event.placeName}</Text>
            </Pressable>
          )}
          {reminder !== '' && (
            <View style={styles.info}>
              <Bell size={size.icon.md} color={colors.text.muted} strokeWidth={1.8} />
              <Text style={styles.infoText}>{reminder}에 알림</Text>
            </View>
          )}
          {event.memo && <Text style={styles.memo}>{event.memo}</Text>}
          {past && <FirstMomentRow event={event} cover={hasPhotos && !loaded.data && !loaded.failed ? null : photos[0]} />}
          {!past && !any && (
            <Pressable testID="btn-add-photo-row" onPress={() => { void add(); }} accessibilityRole="button" style={({ pressed }) => [styles.info, pressed && styles.pressed]}>
              <Camera size={size.icon.md} color={colors.text.muted} strokeWidth={1.8} />
              <Text style={[styles.infoText, styles.quiet]}>사진 넣기</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.photos}>
          {any && (
            <>
              <SectionHeader title={hasPhotos ? `사진 ${event.photoIds.length}` : '사진'} />
              {loaded.failed && <LoadFailed onRetry={loaded.retry} testID="photos-failed" />}
              <EventPhotos photos={photos} pending={uploads.pending} onOpen={setViewing} onAdd={() => { void add(); }} onRetry={uploads.retry} onDrop={uploads.drop} />
            </>
          )}
          {maker && <Text style={styles.maker}>{iGa(maker)} 만든 일정</Text>}
        </View>
      </ScrollView>

      <PhotoViewer
        photos={photos.map(p => ({ id: p.id, source: p.originalUrl, thumb: p.thumbUrl, by: p.by, at: p.createdAt }))} startId={viewing} onClose={() => setViewing(null)}
        coverId={coverOf(event)} onMakeCover={photo => setEventCover(id, photo.id)} onDelete={photo => deletePhoto(photo.id)}
      />
    </SafeArea>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:    { flex: 1, backgroundColor: colors.bg.base },
  scroll:    { paddingBottom: space[12] },
  coverWait: { borderRadius: 0 },
  first:     { marginHorizontal: space[5], marginTop: space[2], borderRadius: radius.xl, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border.strong, alignItems: 'center', justifyContent: 'center', gap: space[2] },
  firstText: { ...typography.caption, color: colors.text.secondary },
  pressed:   { opacity: 0.6 },
  body:      { paddingHorizontal: space[5], paddingTop: space[5], gap: space[2] },
  line:      { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  dot:       { width: space[2], height: space[2], borderRadius: radius.pill },
  type:      { ...typography.label, color: colors.text.secondary },
  title:     { ...typography.title2, color: colors.text.primary },
  when:      { ...typography.body, color: colors.text.secondary, flexShrink: 1 },
  left:      { ...typography.caption, color: colors.text.muted },
  today:     { color: colors.accent.ink, fontFamily: typography.bodyBold.fontFamily, fontWeight: typography.bodyBold.fontWeight },
  info:      { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: size.touch },
  infoText:  { ...typography.body, color: colors.text.primary, flexShrink: 1 },
  link:      { textDecorationLine: 'underline' },
  quiet:     { color: colors.text.secondary },
  memo:      { ...typography.body, color: colors.text.primary, paddingTop: space[2] },
  photos:    { paddingHorizontal: space[5], paddingTop: space[6], gap: space[3] },
  maker:     { ...typography.tiny, color: colors.text.muted, paddingTop: space[3] },
});
