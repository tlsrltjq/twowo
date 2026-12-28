import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { useSubmit } from '../../components/useSubmit';
import { Member, useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { addDaysYMD, weekdayOf } from '../../core/utils/date';
import { Avatar } from '../../design-system/Avatar';
import { Button } from '../../design-system/Button';
import { Chip } from '../../design-system/Chip';
import { haptic } from '../../design-system/haptics';
import { SaveFailed } from '../../design-system/LoadFailed';
import { Sheet } from '../../design-system/Sheet';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, size, space, typography, white } from '../../design-system/tokens';
import { getRecentMoods, MEMO_MAX, Mood, MoodCheck, moodLabel, MOODS, setTodayMood } from './index';

interface MoodSheetProps {
  visible: boolean;
  onClose: () => void;
  today: string;
  /** 오늘 이미 남긴 것. 있으면 고친다. */
  current: MoodCheck | null;
}

/** 상태 한 줄. 오늘 탭에서 올라온다. */
export function MoodSheet({ visible, onClose, today, current }: MoodSheetProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const { me, partner } = useMembers();
  const [memo, setMemo] = useState('');
  const [mood, setMood] = useState<Mood>('good');
  const [canMeet, setCanMeet] = useState(false);
  const { busy: saving, failed, submit, clear } = useSubmit('mood-share');
  const [week, setWeek] = useState<Record<string, MoodCheck[]>>({});

  // 열 때마다 저장된 값에서 시작한다. 열려 있는 동안에는 입력을 덮어쓰지 않는다.
  useEffect(() => {
    if (!visible) return;
    setMemo(current?.memo?.slice(0, MEMO_MAX) ?? ''); setMood(current?.mood ?? 'good'); setCanMeet(current?.canMeet ?? false); clear();
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!visible || !coupleId || !partner.uid) return;
    let alive = true;
    // 지난 기록은 곁들이는 것이라, 읽지 못하면 비워 둔다.
    void Promise.all([me.uid, partner.uid].map(async uid => [uid, await getRecentMoods(coupleId, uid)] as const))
      .then(lists => { if (alive) setWeek(Object.fromEntries(lists)); })
      .catch(error => console.warn('[mood-share] 지난 기록을 읽지 못했어요', error));
    return () => { alive = false; };
  }, [visible, coupleId, me.uid, partner.uid]);

  const save = () => {
    if (coupleId) void submit(() => setTodayMood({ coupleId, userId: me.uid, mood, canMeet, ...(memo.trim() ? { memo } : {}) }), onClose);
  };

  const days = Array.from({ length: 7 }, (_, i) => addDaysYMD(today, i - 6));

  return (
    <Sheet visible={visible} onClose={onClose} locked={saving} testID="sheet-mood">
      <View>
        <TextInput
          testID="input-mood-memo" value={memo} onChangeText={setMemo} maxLength={MEMO_MAX} editable={!saving} returnKeyType="done"
          placeholder="지금 어때요?" placeholderTextColor={colors.text.muted} accessibilityLabel="지금 어때요?" style={styles.memo}
        />
        <Text style={styles.count}>{memo.length}/{MEMO_MAX}</Text>
      </View>
      <View style={styles.chips}>
        {MOODS.map(m => <Chip key={m.id} testID={`btn-mood-${m.id}`} label={m.label} selected={mood === m.id} onPress={() => setMood(m.id)} disabled={saving} />)}
      </View>
      <View style={styles.meet}>
        <Text style={styles.meetText}>오늘 만날 수 있어요</Text>
        <Switch
          testID="switch-can-meet" value={canMeet} onValueChange={v => { haptic.select(); setCanMeet(v); }} disabled={saving} accessibilityLabel="오늘 만날 수 있어요"
          trackColor={{ false: colors.border.strong, true: colors.text.primary }} thumbColor={white} ios_backgroundColor={colors.border.strong}
        />
      </View>
      {failed && <SaveFailed />}
      <Button testID="btn-mood-save" label={`${partner.name}에게 보이기`} onPress={save} loading={saving} />
      <View style={styles.week}>
        <Text style={styles.label}>지난 7일</Text>
        {[me, partner].map(person => <WeekDots key={person.uid} person={person} days={days} moods={week[person.uid] ?? []} styles={styles} />)}
        <View style={styles.dots}>
          <View style={styles.dotLead} />
          {days.map(d => <Text key={d} style={[styles.dotCell, styles.weekday]}>{d === today ? '오늘' : weekdayOf(d)}</Text>)}
        </View>
      </View>
    </Sheet>
  );
}

const DOT: Record<Mood, number> = { great: space[5], good: space[4], okay: space[3], bad: space[2] };

/** 기분을 크기로 나타낸 점 7개. 안 적은 날은 작은 빈 점 */
function WeekDots({ person, days, moods, styles }: { person: Member; days: string[]; moods: MoodCheck[]; styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.dots} testID={`week-${person.uid}`}>
      <View style={styles.dotLead}><Avatar person={person} size="sm" /></View>
      {days.map(d => {
        const mood = moods.find(m => m.date === d)?.mood;
        const width = mood ? DOT[mood] : space[1];
        return (
          <View key={d} style={styles.dotCell} accessible accessibilityLabel={`${weekdayOf(d)}요일 ${mood ? moodLabel(mood) : '안 적음'}`}>
            <View style={[{ width, height: width, borderRadius: radius.pill }, mood ? styles.dot : styles.dotNone]} />
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  memo:     { ...typography.title3, lineHeight: undefined, color: colors.text.primary, minHeight: size.row, borderBottomWidth: 1, borderBottomColor: colors.border.strong },
  count:    { ...typography.tiny, color: colors.text.muted, alignSelf: 'flex-end', marginTop: space[1] },
  chips:    { flexDirection: 'row', gap: space[2] },
  meet:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: size.touch },
  meetText: { ...typography.body, color: colors.text.primary },
  week:     { gap: space[2], paddingTop: space[4], borderTopWidth: hairline, borderTopColor: colors.border.subtle },
  label:    { ...typography.label, color: colors.text.muted },
  dots:     { flexDirection: 'row', alignItems: 'center', minHeight: size.avatar.sm },
  dotLead:  { width: size.thumb },
  dotCell:  { flex: 1, alignItems: 'center', textAlign: 'center' },
  weekday:  { ...typography.tiny, color: colors.text.muted },
  dot:      { backgroundColor: colors.text.secondary },
  dotNone:  { backgroundColor: colors.border.strong },
});
