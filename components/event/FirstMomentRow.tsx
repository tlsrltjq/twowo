import { router } from 'expo-router';
import { Star } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { CalendarEvent, eventDay } from '../../core/calendar';
import { useFeatures } from '../../core/features/useFeatures';
import { useLive } from '../../core/firestore-hooks';
import type { EventPhoto } from '../../core/memory';
import { Sheet } from '../../design-system/Sheet';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { size, space, typography } from '../../design-system/tokens';
import { FirstMoment, subscribeMomentOf, TITLE_MAX } from '../../features/first-moments';
import { MomentDraft, MomentForm } from '../../features/first-moments/MomentForm';
import { useRecordSheet } from '../records/useRecordSheet';

/** 지난 일정을 "처음 한 것들"에 남기는 줄(BR-FM9). 제목·날짜·대표 사진을 채워 준다. 이미 남겼으면 그 목록을 연다. cover 는 사진을 아직 읽는 중이면 null */
export function FirstMomentRow({ event, cover }: { event: CalendarEvent; cover: EventPhoto | null | undefined }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { isOn, ready } = useFeatures();
  const on = ready && isOn('first-moments');
  const saved = useLive<FirstMoment | null>(on ? `moment-of:${event.id}` : null, (next, fail) => subscribeMomentOf(event.coupleId, event.id, next, fail));
  const { mode, prefill, add, close, onForm, sheet } = useRecordSheet<MomentDraft>(undefined);

  // 남겼는지 모르는 동안에는 두 번 남기지 않게, 사진을 읽는 동안에는 사진 없이 열리지 않게 줄을 감춘다. 쓰는 중이면 그 사이 첫 사진이 올라와도 폼을 그대로 둔다.
  if (mode === null && (!on || saved.data === undefined || (saved.data === null && cover === null))) return null;
  const open = () => {
    if (saved.data) { router.push('/(features)/first-moments'); return; }
    add({
      title: event.title.slice(0, TITLE_MAX), date: eventDay(event), eventId: event.id,
      ...(cover ? { photo: { source: cover.originalUrl, thumb: cover.thumbUrl, edit: { borrow: cover.originalUrl } } } : {}),
    });
  };
  return (
    <>
      <Pressable testID="btn-first-moment" onPress={open} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <Star size={size.icon.md} color={colors.text.muted} strokeWidth={1.8} {...(saved.data ? { fill: colors.text.muted } : {})} />
        <Text style={styles.text}>{saved.data ? '처음 한 것들에 남겼어요' : '처음으로 남기기'}</Text>
      </Pressable>
      <Sheet {...sheet} testID="sheet-moment">{mode === 'form' && <MomentForm draft={prefill} onSaved={close} onForm={onForm} />}</Sheet>
    </>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  row:     { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: size.touch },
  text:    { ...typography.body, color: colors.text.secondary, flexShrink: 1 },
  pressed: { opacity: 0.6 },
});
