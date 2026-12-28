import { memo, useMemo } from 'react';
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { addDaysYMD, formatDayLong, startOfWeekYMD } from '../../core/utils/date';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, scrim, space, typography, white } from '../../design-system/tokens';

export interface DayMark {
  /** 그날 일정의 수 */
  events: number;
  /** 그날의 대표 사진 */
  photo?: string | undefined;
}

interface MonthGridProps {
  /** 보여 줄 달의 첫날과 마지막 날 */
  first: string;
  last: string;
  today: string;
  picked: string | null;
  marks: Record<string, DayMark>;
  /** 점 자리에 회색 막대를 둔다 */
  loading: boolean;
  onPick: (ymd: string) => void;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const SIDE = space[4];

/** 한 달. 사진이 있는 날은 칸이 그 사진으로 채워지고, 일정이 있으면 코랄 점, 오늘은 코랄 테두리. */
export function MonthGrid({ first, last, today, picked, marks, loading, onPick }: MonthGridProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const cell = Math.floor((width - SIDE * 2) / 7);
  const weeks = useMemo(() => {
    const rows: string[][] = [];
    for (let day = startOfWeekYMD(first); day <= last; day = addDaysYMD(day, 7)) rows.push(Array.from({ length: 7 }, (_, i) => addDaysYMD(day, i)));
    return rows;
  }, [first, last]);

  return (
    <View style={styles.grid}>
      <View style={styles.week} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {WEEKDAYS.map(name => <Text tight key={name} style={[styles.weekday, { width: cell }]}>{name}</Text>)}
      </View>
      {weeks.map(week => (
        <View key={week[0]} style={styles.week}>
          {week.map(day => (day < first || day > last ? <View key={day} style={{ width: cell }} /> : (
            <Day key={day} day={day} cell={cell} today={day === today} picked={day === picked} events={marks[day]?.events ?? 0} photo={marks[day]?.photo} loading={loading} onPick={onPick} styles={styles} />
          )))}
        </View>
      ))}
    </View>
  );
}

interface DayProps extends DayMark { day: string; cell: number; today: boolean; picked: boolean; loading: boolean; onPick: (ymd: string) => void; styles: Styles }

const Day = memo(function Day({ day, cell, today, picked, events, photo, loading, onPick, styles }: DayProps) {
  const box = { width: cell - space[1], height: cell - space[1] };
  return (
    <Pressable
      testID={`day-${day}`} onPress={() => onPick(day)} style={[styles.cell, { width: cell, height: cell }]} accessibilityRole="button" accessibilityState={{ selected: picked }}
      accessibilityLabel={[formatDayLong(day), today && '오늘', events > 0 && `일정 ${events}개`, photo && '사진 있음'].filter(Boolean).join(', ')}
    >
      <View style={[styles.box, box, picked && !photo && styles.filled, photo && picked && styles.photoPicked, today && styles.today]} testID={`day-${day}-box`}>
        {photo && <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} testID={`day-${day}-photo`} />}
        {/* 사진이 밝든 어둡든 숫자가 읽히도록 어두운 막을 덧댄다 */}
        {photo && <View style={[StyleSheet.absoluteFill, { backgroundColor: picked ? scrim.strong : scrim.soft }]} />}
        <Text tight style={[styles.number, (today || picked) && styles.strong, picked && !photo && styles.numberPicked, photo && styles.numberOnPhoto]}>{Number(day.slice(8))}</Text>
        {loading ? <View style={styles.bar} /> : events > 0 && <View style={styles.dot} testID={`day-${day}-dot`} />}
      </View>
    </Pressable>
  );
});

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (colors: Colors) => StyleSheet.create({
  grid:          { paddingHorizontal: SIDE },
  week:          { flexDirection: 'row' },
  weekday:       { ...typography.tiny, color: colors.text.muted, textAlign: 'center', paddingBottom: space[1] },
  cell:          { alignItems: 'center', justifyContent: 'center' },
  box:           { borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  filled:        { backgroundColor: colors.text.primary },
  photoPicked:   { borderWidth: 2, borderColor: colors.text.primary },
  today:         { borderWidth: 2, borderColor: colors.accent.primary },
  number:        { ...typography.body, color: colors.text.primary },
  strong:        { fontFamily: typography.bodyBold.fontFamily, fontWeight: typography.bodyBold.fontWeight },
  numberPicked:  { color: colors.text.inverse },
  numberOnPhoto: { color: white, fontFamily: typography.bodyBold.fontFamily, fontWeight: typography.bodyBold.fontWeight },
  dot:           { position: 'absolute', bottom: space[1], width: 5, height: 5, borderRadius: radius.pill, backgroundColor: colors.accent.primary },
  bar:           { position: 'absolute', bottom: space[1], width: space[3], height: 4, borderRadius: radius.pill, backgroundColor: colors.border.subtle },
});
