import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CalendarEvent } from '../../core/calendar';
import { addDaysYMD, formatDayLong, weekdayOf } from '../../core/utils/date';
import { Skeleton } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, size, space, typography } from '../../design-system/tokens';
import { AnniversaryRow } from './AnniversaryRow';
import { EventRow } from './EventRow';

interface WeekListProps {
  /** 그 주의 일요일 */
  first: string;
  today: string;
  byDay: Record<string, CalendarEvent[]>;
  anniversaries: Record<string, string>;
  loading: boolean;
  /** 빈 날의 줄에 적을 말. 유형을 골랐으면 그 유형이 없다는 뜻이다. */
  emptyText: string;
  onPlan: (day: string) => void;
}

/** 일곱 날을 세로로. 빈 날은 한 줄로 줄이고, 그 줄을 누르면 그날의 새 일정을 만든다. */
export function WeekList({ first, today, byDay, anniversaries, loading, emptyText, onPlan }: WeekListProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View>
      {Array.from({ length: 7 }, (_, i) => addDaysYMD(first, i)).map(day => {
        const events = byDay[day] ?? [];
        const anniversary = anniversaries[day];
        const empty = events.length === 0 && !anniversary;
        const label = (
          <View style={styles.day} accessible accessibilityRole="header" accessibilityLabel={[formatDayLong(day, today), day === today && '오늘'].filter(Boolean).join(', ')}>
            <Text tight style={[styles.weekday, day === today && styles.today]}>{weekdayOf(day)}</Text>
            <Text tight style={[styles.number, day === today && styles.today]} testID={day === today ? 'week-today' : undefined}>{Number(day.slice(8))}</Text>
          </View>
        );
        if (empty && !loading) {
          return (
            <Pressable
              key={day} testID={`week-${day}`} onPress={() => onPlan(day)} accessibilityRole="button" accessibilityLabel={`${formatDayLong(day, today)}, ${emptyText}, 일정 잡기`}
              style={({ pressed }) => [styles.row, styles.center, pressed && styles.pressed]}
            >
              {label}<Text style={styles.empty}>{emptyText}</Text>
            </Pressable>
          );
        }
        return (
          <View key={day} testID={`week-${day}`} style={styles.row}>
            {label}
            <View style={styles.list}>
              {anniversary && <AnniversaryRow label={anniversary} />}
              {loading ? <View style={styles.wait}><Skeleton width="60%" height={14} /></View> : events.map((event, i) => <EventRow key={event.id} event={event} today={today} last={i === events.length - 1} />)}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  row:     { flexDirection: 'row', gap: space[3], minHeight: size.touch, borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  center:  { alignItems: 'center' },
  pressed: { opacity: 0.6 },
  day:     { width: size.touch, minHeight: size.touch, flexDirection: 'row', alignItems: 'center', gap: space[1] },
  weekday: { ...typography.caption, color: colors.text.muted },
  number:  { ...typography.bodyBold, color: colors.text.primary },
  today:   { color: colors.accent.ink },
  list:    { flex: 1 },
  wait:    { minHeight: size.touch, justifyContent: 'center' },
  empty:   { ...typography.caption, color: colors.text.muted },
});
