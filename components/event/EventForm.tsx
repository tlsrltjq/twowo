import { zodResolver } from '@hookform/resolvers/zod';
import { router, useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { AlignLeft, CalendarDays, Clock, MapPin, X } from 'lucide-react-native';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert, Keyboard, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EventForm as Values, eventFormSchema, EventType, Reminder } from '../../core/calendar/schema';
import { reminderMoment } from '../../core/calendar/when';
import { useNotificationsAllowed } from '../../core/notifications/useAllowed';
import { eventDateFromYMD, formatClock, formatDayLong, relativeDay } from '../../core/utils/date';
import { useTodayKST } from '../../core/utils/useToday';
import { Chip } from '../../design-system/Chip';
import { haptic } from '../../design-system/haptics';
import { HeaderButton } from '../../design-system/HeaderButton';
import { IconButton, LucideIcon } from '../../design-system/IconButton';
import { SaveFailed } from '../../design-system/LoadFailed';
import { Row } from '../../design-system/Row';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { Toggle } from '../../design-system/Toggle';
import { hairline, size, space, typography } from '../../design-system/tokens';
import { DatePicker } from '../DatePicker';
import { TimePicker } from '../TimePicker';
import { useSubmit } from '../useSubmit';
import { EVENT_TYPES } from './types';

const FIRST_TIME = '19:00';
const REMINDERS: { kind: Reminder; label: string }[] = [
  { kind: 'dayBefore', label: '전날 저녁 9시에 알림' },
  { kind: 'hourBefore', label: '1시간 전에 알림' },
];

/** 처음 값과 달라진 칸 */
const changedKeys = (now: Values, before: Values) =>
  (Object.keys(before) as (keyof Values)[]).filter(key => JSON.stringify(now[key]) !== JSON.stringify(before[key]));

interface EventFormProps {
  heading: string;
  initial: Values;
  /** changed 는 처음 값과 달라진 칸 */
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
  const today = useTodayKST();
  const { allowed, ask } = useNotificationsAllowed();
  const { control, handleSubmit, watch, setValue } = useForm<Values>({ resolver: zodResolver(eventFormSchema), defaultValues: initial });
  const [open, setOpen] = useState<'day' | 'time' | null>(null);
  /** 저장하거나 지운 뒤 닫을 화면 수 */
  const [leaving, setLeaving] = useState(0);
  const save = useSubmit('event');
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

  const submit = handleSubmit(checked => { void save.submit(() => onSave(checked, changedKeys(checked, initial)), () => setLeaving(1)); });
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
  const possible = REMINDERS.filter(({ kind }) => (reminderMoment({ date: eventDateFromYMD(day), time }, kind)?.getTime() ?? 0) > Date.now());

  return (
    <SafeAreaView style={styles.screen} edges={['top']} testID="screen-event-form">
      <ScreenHeader
        title={heading} close onBack={() => { if (!busy) router.back(); }}
        right={<HeaderButton testID="btn-event-save" label="저장" onPress={() => { void submit(); }} busy={save.busy} disabled={title.trim() === '' || busy} />}
      />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {save.failed && <SaveFailed />}
          <Controller
            control={control} name="title"
            render={({ field }) => (
              <TextInput
                testID="input-event-title" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} maxLength={100} editable={!busy} autoFocus={initial.title === ''}
                placeholder="무슨 일정이에요?" placeholderTextColor={colors.text.muted} accessibilityLabel="제목" returnKeyType="done" style={styles.title}
              />
            )}
          />
          <View style={styles.chips}>
            {EVENT_TYPES.map(({ type, label }) => (
              <Chip key={type} testID={`chip-type-${type}`} label={label} selected={chosen === type} disabled={busy} onPress={() => change('type', type as EventType)} />
            ))}
          </View>

          <Field icon={CalendarDays} styles={styles} colors={colors}>
            <Pressable testID="input-event-date" disabled={busy} onPress={() => toggleOpen('day')} accessibilityRole="button" accessibilityLabel={`날짜 ${formatDayLong(day, today)}, ${relativeDay(day, today)}`} style={styles.value}>
              <Text style={styles.text}>{formatDayLong(day, today)}</Text>
              <Text style={styles.side}>{relativeDay(day, today)}</Text>
            </Pressable>
          </Field>
          {open === 'day' && <DatePicker testID="picker-day" value={day} onChange={picked => { haptic.select(); change('day', picked); setOpen(null); }} onClose={() => setOpen(null)} />}

          <Field icon={Clock} styles={styles} colors={colors}>
            <Pressable testID="input-event-time" disabled={busy} onPress={() => toggleOpen('time')} accessibilityRole="button" accessibilityLabel={`시간 ${time ? formatClock(time) : '하루 종일'}`} style={styles.value}>
              <Text style={[styles.text, !time && styles.muted]}>{time ? formatClock(time) : '하루 종일'}</Text>
            </Pressable>
            {time !== null && <View style={styles.icon}><IconButton icon={X} label="시간 지우기" onPress={clearTime} disabled={busy} color={colors.text.muted} testID="btn-event-time-clear" /></View>}
          </Field>
          {open === 'time' && <TimePicker testID="picker-time" value={time ?? FIRST_TIME} onChange={picked => change('time', picked)} onClose={() => setOpen(null)} />}

          <Field icon={MapPin} styles={styles} colors={colors}>
            <Controller
              control={control} name="placeName"
              render={({ field }) => (
                <TextInput
                  testID="input-event-place" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} maxLength={100} editable={!busy}
                  placeholder="장소" placeholderTextColor={colors.text.muted} accessibilityLabel="장소" returnKeyType="done" style={styles.input}
                />
              )}
            />
          </Field>
          <Field icon={AlignLeft} styles={styles} colors={colors}>
            <Controller
              control={control} name="memo"
              render={({ field }) => (
                <TextInput
                  testID="input-event-memo" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} maxLength={500} editable={!busy} multiline scrollEnabled={false}
                  placeholder="메모" placeholderTextColor={colors.text.muted} accessibilityLabel="메모" style={[styles.input, styles.memo]}
                />
              )}
            />
          </Field>

          {possible.map(({ kind, label }) => (
            <Row key={kind} title={label} right={<Toggle testID={`toggle-${kind}`} label={label} value={reminders.includes(kind)} disabled={busy} onChange={on => remind(kind, on)} />} />
          ))}
          {allowed === false && possible.some(({ kind }) => reminders.includes(kind)) && (
            <Pressable testID="reminder-blocked" onPress={() => { void Linking.openSettings(); }} accessibilityRole="button" style={styles.blocked}>
              <Text style={styles.blockedText}>이 휴대폰은 알림이 꺼져 있어요</Text>
              <Text style={styles.link}>설정 열기</Text>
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
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ icon: Icon, styles, colors, children }: { icon: LucideIcon; styles: Styles; colors: Colors; children: ReactNode }) {
  return <View style={styles.field}><View style={styles.icon}><Icon size={size.icon.md} color={colors.text.muted} strokeWidth={1.8} /></View>{children}</View>;
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:      { flex: 1, backgroundColor: colors.bg.base },
  fill:        { flex: 1 },
  body:        { paddingHorizontal: space[5], paddingBottom: space[12] },
  title:       { ...typography.title2, lineHeight: undefined, color: colors.text.primary, minHeight: size.row, paddingVertical: space[2] },
  chips:       { flexDirection: 'row', gap: space[2], paddingTop: space[1], paddingBottom: space[4] },
  field:       { flexDirection: 'row', alignItems: 'flex-start', gap: space[3], minHeight: size.row, borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  icon:        { height: size.row, justifyContent: 'center' },
  value:       { flex: 1, minHeight: size.row, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  text:        { ...typography.body, color: colors.text.primary },
  muted:       { color: colors.text.muted },
  side:        { ...typography.caption, color: colors.text.muted },
  input:       { ...typography.body, lineHeight: undefined, flex: 1, minHeight: size.row, color: colors.text.primary, paddingVertical: space[4] },
  memo:        { minHeight: size.row * 2 },
  blocked:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3], minHeight: size.touch },
  blockedText: { ...typography.caption, color: colors.text.muted, flexShrink: 1 },
  link:        { ...typography.caption, color: colors.text.primary, textDecorationLine: 'underline' },
  erase:       { paddingTop: space[8] },
  eraseButton: { minHeight: size.touch, justifyContent: 'center', alignSelf: 'flex-start' },
  eraseText:   { ...typography.body, color: colors.status.danger },
  dim:         { opacity: 0.4 },
});
