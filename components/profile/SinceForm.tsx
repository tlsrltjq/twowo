import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { setSince } from '../../core/couple/since';
import { useMembers } from '../../core/members';
import { daysBetween, toKSTYMD } from '../../core/utils/date';
import { useTodayKST } from '../../core/utils/useToday';
import { Button } from '../../design-system/Button';
import { haptic } from '../../design-system/haptics';
import { SaveFailed } from '../../design-system/LoadFailed';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { space, typography } from '../../design-system/tokens';
import { DatePicker } from '../DatePicker';
import { useSubmit } from '../useSubmit';

/** 사귄 날 고르기. 가입 네 번째 단계와 설정이 함께 쓴다. 고르면 며칠째인지 바로 보여 준다. */
export function SinceForm({ heading, onSaved }: { heading?: string; onSaved: () => void }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { couple } = useMembers();
  const today = useTodayKST();
  const saved = couple?.anniversaryDate ? toKSTYMD(couple.anniversaryDate) : null;
  const [picked, setPicked] = useState<string | null>(null);
  const { busy: saving, failed, submit } = useSubmit('since');
  const day = picked ?? saved;

  const save = () => { if (couple && day) void submit(() => setSince(couple.id, day), onSaved); };

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={styles.body}>
        {heading !== undefined && <Text style={styles.heading}>{heading}</Text>}
        <DatePicker testID="picker-since" value={day ?? today} max={today} onChange={ymd => { haptic.select(); setPicked(ymd); }} />
        <Text style={styles.days} testID="since-days">{day ? `${daysBetween(day, today) + 1}일째` : '날짜를 골라 주세요'}</Text>
      </ScrollView>
      <View style={styles.footer}>
        {failed && <SaveFailed />}
        <Button testID="btn-since-save" label="저장" onPress={save} loading={saving} disabled={!day || (picked === null && saved !== null)} />
      </View>
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  fill:    { flex: 1 },
  body:    { padding: space[5], gap: space[4] },
  heading: { ...typography.title2, color: colors.text.primary },
  days:    { ...typography.title2, color: colors.text.primary, textAlign: 'center' },
  footer:  { padding: space[5], gap: space[2] },
});
