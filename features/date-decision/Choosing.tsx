import { Check } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSubmit } from '../../components/useSubmit';
import { Member, useMembers } from '../../core/members';
import { showAlert } from '../../core/utils/alert';
import { eulReul, euroRo } from '../../core/utils/josa';
import { Avatar } from '../../design-system/Avatar';
import { Button } from '../../design-system/Button';
import { haptic } from '../../design-system/haptics';
import { SaveFailed } from '../../design-system/LoadFailed';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, size, space, typography } from '../../design-system/tokens';
import { cancelRound, castVote, DateCandidate, VoteSession } from './index';

/** 버튼에 이름을 넣을 수 있는 길이 */
const SHORT = 14;

/** 고르는 중. 줄을 눌러 고르고 아래 버튼으로 확정한다. 상대가 이미 골랐으면 확정하는 순간 공개된다. */
export function Choosing({ round, candidates }: { round: VoteSession; candidates: DateCandidate[] }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { me, partner } = useMembers();
  const mine = round.choices[me.uid];
  const theirs = partner.uid in round.choices;
  const [touched, setTouched] = useState<string | null>(null);
  const vote = useSubmit('vote', { quiet: theirs });
  const stop = useSubmit('vote-cancel', { quiet: true });

  const options = round.pool ? candidates.filter(c => round.pool!.includes(c.id)) : candidates;
  const chosen = options.find(c => c.id === (touched ?? mine));
  const settled = chosen !== undefined && chosen.id === mine;
  const busy = vote.busy || stop.busy;
  const name = chosen && (chosen.title.length > SHORT ? '여기로' : euroRo(chosen.title));

  const confirm = () => { if (chosen) void vote.submit(() => castVote(round.id, me.uid, chosen, [me.uid, partner.uid]), () => setTouched(null)); };
  const askToStop = () => showAlert('고르기를 그만둘까요?', '후보는 그대로 남아요', [
    { text: '계속 고르기', style: 'cancel' },
    { text: '그만두기', style: 'destructive', onPress: () => { haptic.warning(); void stop.submit(() => cancelRound(round.id, me.uid)); } },
  ]);

  return (
    <View style={styles.fill}>
      <View style={styles.people}>
        <Person person={partner} label={partner.name} state={theirs ? '골랐어요' : '고르는 중'} done={theirs} styles={styles} colors={colors} testID="vote-partner" />
        <Person person={me} label="나" state={mine ? '골랐어요' : '내 차례'} done={Boolean(mine)} turn={!mine} styles={styles} colors={colors} testID="vote-me" />
      </View>
      <FlatList
        data={options} keyExtractor={c => c.id} contentContainerStyle={styles.list} accessibilityRole="radiogroup"
        ListEmptyComponent={<Text style={styles.empty}>고를 후보가 남아 있지 않아요</Text>}
        renderItem={({ item }) => {
          const on = item.id === chosen?.id;
          const by = item.createdBy === me.uid ? me : item.createdBy === partner.uid ? partner : null;
          return (
            <Pressable
              testID={`option-${item.id}`} disabled={busy} onPress={() => { haptic.select(); setTouched(item.id); vote.clear(); }}
              accessibilityRole="radio" accessibilityState={{ checked: on, disabled: busy }} accessibilityLabel={[item.title, by && `${by.name} 후보`].filter(Boolean).join(', ')} style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={[styles.mark, on && styles.markOn]}>{on && <Check size={size.icon.sm} color={colors.text.inverse} strokeWidth={2.4} />}</View>
              <Text style={[styles.rowText, on && styles.strong]}>{item.title}</Text>
              {by && <Avatar person={by} size="sm" />}
            </Pressable>
          );
        }}
        ListFooterComponent={
          <Pressable testID="btn-stop-round" onPress={askToStop} disabled={busy} accessibilityRole="button" style={styles.stop}><Text style={styles.stopText}>고르기 그만두기</Text></Pressable>
        }
      />
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, space[4]) }]}>
        {vote.failed && <SaveFailed />}
        {stop.failed && <SaveFailed message="그만두지 못했어요. 다시 눌러 주세요" />}
        {settled ? (
          <View style={styles.wait} testID="vote-waiting">
            <Text style={styles.waitText}>{eulReul(partner.name)} 기다리는 중</Text>
            <Text style={styles.hint}>다른 곳을 누르면 바꿀 수 있어요</Text>
          </View>
        ) : <Button testID="btn-vote" size="lg" label={!name ? '하나를 골라 주세요' : mine ? `${name} 바꾸기` : `${name} 고르기`} disabled={!chosen} loading={vote.busy} onPress={confirm} />}
      </View>
    </View>
  );
}

interface PersonProps { person: Member; label: string; state: string; done: boolean; turn?: boolean; styles: Styles; colors: Colors; testID: string }

function Person({ person, label, state, done, turn = false, styles, colors, testID }: PersonProps) {
  return (
    <View style={styles.person} testID={testID} accessible accessibilityLabel={`${label}, ${state}`}>
      <Avatar person={person} size="md" />
      <View style={styles.fill}>
        <Text tight style={styles.name} numberOfLines={1}>{label}</Text>
        <Text tight style={[styles.state, turn && styles.turn]}>{state}</Text>
      </View>
      {done && <Check size={size.icon.md} color={colors.text.primary} strokeWidth={2} />}
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (colors: Colors) => StyleSheet.create({
  fill:     { flex: 1 },
  people:   { flexDirection: 'row', gap: space[3], paddingHorizontal: space[5], paddingTop: space[2], paddingBottom: space[4] },
  person:   { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[3], borderRadius: radius.xl, backgroundColor: colors.bg.subtle },
  name:     { ...typography.bodyBold, color: colors.text.primary },
  state:    { ...typography.caption, color: colors.text.muted },
  turn:     { color: colors.accent.ink, fontFamily: typography.bodyBold.fontFamily, fontWeight: typography.bodyBold.fontWeight },
  list:     { paddingHorizontal: space[5], paddingBottom: space[5] },
  row:      { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: size.row, borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  pressed:  { opacity: 0.6 },
  mark:     { width: space[6], height: space[6], borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.border.strong, alignItems: 'center', justifyContent: 'center' },
  markOn:   { backgroundColor: colors.text.primary, borderColor: colors.text.primary },
  rowText:  { ...typography.body, color: colors.text.primary, flex: 1, paddingVertical: space[2] },
  strong:   { fontFamily: typography.bodyBold.fontFamily, fontWeight: typography.bodyBold.fontWeight },
  empty:    { ...typography.body, color: colors.text.secondary, paddingVertical: space[8] },
  stop:     { minHeight: size.touch, justifyContent: 'center', alignSelf: 'flex-start', marginTop: space[3] },
  stopText: { ...typography.caption, color: colors.text.muted },
  bottom:   { paddingHorizontal: space[5], paddingTop: space[3], gap: space[2], borderTopWidth: hairline, borderTopColor: colors.border.subtle },
  wait:     { minHeight: size.row, alignItems: 'center', justifyContent: 'center' },
  waitText: { ...typography.bodyBold, color: colors.text.primary },
  hint:     { ...typography.caption, color: colors.text.muted },
});
