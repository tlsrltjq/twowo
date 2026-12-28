import { zodResolver } from '@hookform/resolvers/zod';
import { router, useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { AlignLeft, CalendarDays, Clock, MapPin, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert, Keyboard, KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EventForm as Values, eventFormSchema, EventType, Reminder } from '../../core/calendar/schema';
import { reminderMoment } from '../../core/calendar/when';
import { useNotificationsAllowed } from '../../core/notifications/useAllowed';
import { useDeviceStore } from '../../core/stores/device.store';
import { eventDateFromYMD, formatClock, formatDayLong, formatHour, relativeDay } from '../../core/utils/date';
import { useTodayKST } from '../../core/utils/useToday';
import { Chip } from '../../design-system/Chip';
import { FormScroll } from '../../design-system/FormScroll';
import { haptic } from '../../design-system/haptics';
import { HeaderButton } from '../../design-system/HeaderButton';
import { IconButton } from '../../design-system/IconButton';
import { SaveFailed } from '../../design-system/LoadFailed';
import { Row } from '../../design-system/Row';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { Toggle } from '../../design-system/Toggle';
import { size, space, typography } from '../../design-system/tokens';
import { DatePicker } from '../DatePicker';
import { Line, LineInput } from '../form/Line';
import { useTried } from '../form/useTried';
import { TimePicker } from '../TimePicker';
import { useModalOffset } from '../useModalOffset';
import { useSubmit } from '../useSubmit';
import { EVENT_TYPES } from './types';

const FIRST_TIME = '19:00';
const KINDS: Reminder[] = ['dayBefore', 'hourBefore'];

/** 처음 값과 달라진 칸 */
const changedKeys = (now: Values, before: Values) =>
  (Object.keys(before) as (keyof Values)[]).filter(key => JSON.stringify(now[key]) !== JSON.stringify(before[key]));

interface EventFormProps {
  heading: string;
  initial: Values;
  /** changed 는 처음 값과 달라졌거나 앞에서 저장하려 했던 칸 */
  onSave: (values: Values, changed: (keyof Values)[]) => Promise<unknown>;
  /** 고칠 때만: 지우기와 함께 지워질 사진 수 */
  onDelete?: () => Promise<unknown>;
  photoCount?: number;
}

/** 새 일정과 고치기가 함께 쓰는 폼. 저장은 오른쪽 위에만, 지우기는 고칠 때 맨 아래에만 있다. */
export function EventForm({ heading, initial, onSave, onDelete, photoCount = 0 }: EventFormProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const navigation = useNavigation();
  const { onLayout, keyboardVerticalOffset } = useModalOffset();
  const today = useTodayKST();
  const { allowed, ask } = useNotificationsAllowed();
  const eventReminder = useDeviceStore(s => s.eventReminder);
  const { control, handleSubmit, watch, setValue } = useForm<Values>({ resolver: zodResolver(eventFormSchema), defaultValues: initial });
  const [open, setOpen] = useState<'day' | 'time' | null>(null);
  /** 저장하거나 지운 뒤 닫을 화면 수 */
  const [leaving, setLeaving] = useState(0);
  const save = useSubmit('event');
  const tried = useTried<keyof Values>();
  const erase = useSubmit('event-delete', { quiet: true });
  const busy = save.busy || erase.busy || leaving > 0;
  const values = watch();
  const { title, type: chosen, day, time, reminders } = values;

  // 저장이 끝난 것을 화면이 안 다음에 닫는다. 그래야 "버릴까요?"가 묻지 않는다.
  useEffect(() => { if (leaving === 1) router.back(); else if (leaving > 1) router.dismiss(leaving); }, [leaving]);
  usePreventRemove(leaving === 0 && changedKeys(values, initial).length > 0, ({ data }) => {
    if (busy) return;
    Alert.alert('쓰던 내용을 버릴까요?', undefined, [
      { text: '계속 쓰기', style: 'cancel' },
      { text: '버리기', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const submit = handleSubmit(checked => { const keys = tried(changedKeys(checked, initial)); void save.submit(() => onSave(checked, keys), () => setLeaving(1)); });
  const confirmDelete = () => Alert.alert('이 일정을 지울까요?', photoCount > 0 ? `사진 ${photoCount}장도 함께 지워져요` : undefined, [
    { text: '그만두기', style: 'cancel' },
    { text: '지우기', style: 'destructive', onPress: () => { haptic.warning(); void erase.submit(onDelete!, () => setLeaving(2)); } },
  ]);

  const change = <K extends keyof Values>(key: K, value: Values[K]) => setValue(key, value as never, { shouldDirty: true });
  const toggleOpen = (which: 'day' | 'time') => {
    Keyboard.dismiss();
    setOpen(open === which ? null : which);
    // 시계를 열면 보이는 시각이 곧 고른 시각이다. Android 는 창에서 확인을 눌러야 정해진다.
    if (which === 'time' && open !== 'time' && time === null && Platform.OS === 'ios') change('time', FIRST_TIME);
  };
  const clearTime = () => { change('time', null); change('reminders', reminders.filter(r => r !== 'hourBefore')); setOpen(null); };
  const remind = (kind: Reminder, on: boolean) => {
    change('reminders', on ? [...reminders, kind] : reminders.filter(r => r !== kind));
    if (on) void ask();
  };
  const possible = KINDS
    .filter(kind => (reminderMoment({ date: eventDateFromYMD(day), time }, kind, eventReminder.at)?.getTime() ?? 0) > Date.now())
    .map(kind => ({ kind, label: kind === 'dayBefore' ? `전날 ${formatHour(eventReminder.at)}에 알림` : '1시간 전에 알림' }));
  /** 이 휴대폰이 알리지 못하는 까닭과 푸는 길 */
  const silent = allowed === false ? { text: '이 휴대폰은 알림이 꺼져 있어요', label: '설정 열기', fix: () => { void Linking.openSettings(); } }
    : !eventReminder.on ? { text: '이 휴대폰은 일정 알림이 꺼져 있어요', label: '켜기', fix: () => useDeviceStore.setState({ eventReminder: { ...eventReminder, on: true } }) } : null;

  return (
    <SafeAreaView style={styles.screen} edges={['top']} onLayout={onLayout} testID="screen-event-form">
      <ScreenHeader
        title={heading} close onBack={() => { if (!busy) router.back(); }}
        right={<HeaderButton testID="btn-event-save" label="저장" onPress={() => { void submit(); }} busy={save.busy} disabled={title.trim() === '' || busy} />}
      />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={keyboardVerticalOffset}>
        <FormScroll contentStyle={styles.body}>
          {save.failed && <SaveFailed />}
          <LineInput control={control} name="title" label="제목" placeholder="무슨 일정이에요?" big maxLength={100} disabled={busy} autoFocus={initial.title === ''} testID="input-event-title" />
          <View style={styles.chips}>
            {EVENT_TYPES.map(({ type, label }) => (
              <Chip key={type} testID={`chip-type-${type}`} label={label} selected={chosen === type} disabled={busy} onPress={() => change('type', type as EventType)} />
            ))}
          </View>

          <Line icon={CalendarDays}>
            <Pressable testID="input-event-date" disabled={busy} onPress={() => toggleOpen('day')} accessibilityRole="button" accessibilityLabel={`날짜 ${formatDayLong(day, today)}, ${relativeDay(day, today)}`} style={styles.value}>
              <Text style={styles.text}>{formatDayLong(day, today)}</Text>
              <Text style={styles.side}>{relativeDay(day, today)}</Text>
            </Pressable>
          </Line>
          {open === 'day' && <DatePicker testID="picker-day" value={day} onChange={picked => { haptic.select(); change('day', picked); setOpen(null); }} onClose={() => setOpen(null)} />}

          <Line icon={Clock}>
            <Pressable testID="input-event-time" disabled={busy} onPress={() => toggleOpen('time')} accessibilityRole="button" accessibilityLabel={`시간 ${time ? formatClock(time) : '하루 종일'}`} style={styles.value}>
              <Text style={[styles.text, !time && styles.muted]}>{time ? formatClock(time) : '하루 종일'}</Text>
            </Pressable>
            {time !== null && <View style={styles.icon}><IconButton icon={X} label="시간 지우기" onPress={clearTime} disabled={busy} color={colors.text.muted} testID="btn-event-time-clear" /></View>}
          </Line>
          {open === 'time' && <TimePicker testID="picker-time" value={time ?? FIRST_TIME} onChange={picked => change('time', picked)} onClose={() => setOpen(null)} />}

          <Line icon={MapPin}><LineInput control={control} name="placeName" label="장소" maxLength={100} disabled={busy} testID="input-event-place" /></Line>
          <Line icon={AlignLeft}><LineInput control={control} name="memo" label="메모" maxLength={500} multiline disabled={busy} testID="input-event-memo" /></Line>

          {possible.map(({ kind, label }) => (
            <Row key={kind} title={label} right={<Toggle testID={`toggle-${kind}`} label={label} value={reminders.includes(kind)} disabled={busy} onChange={on => remind(kind, on)} />} />
          ))}
          {silent && possible.some(({ kind }) => reminders.includes(kind)) && (
            <Pressable testID="reminder-blocked" onPress={silent.fix} accessibilityRole="button" style={styles.blocked}>
              <Text style={styles.blockedText}>{silent.text}</Text>
              <Text style={styles.link}>{silent.label}</Text>
            </Pressable>
          )}

          {onDelete && (
            <View style={styles.erase}>
              {erase.failed && <SaveFailed message="지우지 못했어요. 다시 눌러 주세요" />}
              <Pressable testID="btn-event-delete" onPress={confirmDelete} disabled={busy} accessibilityRole="button" accessibilityState={{ disabled: busy }} style={styles.eraseButton}>
                <Text style={[styles.eraseText, busy && styles.dim]}>일정 지우기</Text>
              </Pressable>
            </View>
          )}
        </FormScroll>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:      { flex: 1, backgroundColor: colors.bg.base },
  fill:        { flex: 1 },
  body:        { paddingHorizontal: space[5], paddingBottom: space[12] },
  chips:       { flexDirection: 'row', gap: space[2], paddingTop: space[1], paddingBottom: space[4] },
  icon:        { height: size.row, justifyContent: 'center' },
  value:       { flex: 1, minHeight: size.row, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  text:        { ...typography.body, color: colors.text.primary },
  muted:       { color: colors.text.muted },
  side:        { ...typography.caption, color: colors.text.muted },
  blocked:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3], minHeight: size.touch },
  blockedText: { ...typography.caption, color: colors.text.muted, flexShrink: 1 },
  link:        { ...typography.caption, color: colors.text.primary, textDecorationLine: 'underline' },
  erase:       { paddingTop: space[8] },
  eraseButton: { minHeight: size.touch, justifyContent: 'center', alignSelf: 'flex-start' },
  eraseText:   { ...typography.body, color: colors.status.danger },
  dim:         { opacity: 0.4 },
});
