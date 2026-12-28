import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useSubmit } from '../../components/useSubmit';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { iGa } from '../../core/utils/josa';
import { Avatar, AvatarPair } from '../../design-system/Avatar';
import { Button } from '../../design-system/Button';
import { haptic } from '../../design-system/haptics';
import { SaveFailed } from '../../design-system/LoadFailed';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, size, space, typography } from '../../design-system/tokens';
import { DateCandidate, decidedId, drawOne, startNewRound, titleIn, VoteSession } from './index';

interface ResultProps {
  round: VoteSession;
  candidates: DateCandidate[];
  /** 이 결과를 보는 동안 새로 시작된 고르기 */
  open: VoteSession | null;
  /** 방금 공개된 결과를 처음 보는 중 */
  celebrate: boolean;
  onClose: () => void;
}

/** 두 사람의 선택. 같으면 일정으로 이어 주고, 다르면 둘로 다시 고르거나 하나를 뽑는다. */
export function Result({ round, candidates, open, celebrate, onClose }: ResultProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId)!;
  const { me, partner } = useMembers();
  const again = useSubmit('round');
  const draw = useSubmit('draw');
  const picks = [partner, me].map(person => ({ person, id: round.choices[person.uid] })).filter((p): p is { person: typeof me; id: string } => p.id !== undefined);
  const decided = decidedId(round);
  const same = decided !== null && round.drawnId === null;
  const title = decided && titleIn(round, decided, candidates);
  const busy = again.busy || draw.busy;
  // 내가 다시 시작하는 중이면 답이 오기 전에도 새 고르기가 보인다. 상대가 시작한 것이 아니다.
  const next = again.busy || again.failed ? null : open;
  // "이 둘로 다시"는 두 후보가 모두 남아 있어야 한다.
  const both = picks.every(p => candidates.some(c => c.id === p.id));

  useEffect(() => { if (celebrate && same) haptic.success(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- 처음 보는 순간에 한 번만 울린다

  return (
    <ScrollView contentContainerStyle={styles.body} testID="vote-result">
      {same ? (
        <View style={styles.match}>
          <AvatarPair people={[me, partner]} size="lg" />
          <Text style={styles.caption}>둘 다 좋아</Text>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
        </View>
      ) : (
        <>
          <Text style={styles.lead} accessibilityRole="header">{decided ? '하나를 뽑았어요' : '서로 다르게 골랐어요'}</Text>
          <View style={styles.pair}>
            {picks.map(({ person, id }) => (
              <View key={person.uid} style={[styles.card, decided === id && styles.cardOn, decided !== null && decided !== id && styles.cardOff]} testID={`pick-${person.uid}`} accessible accessibilityLabel={[person.uid === me.uid ? '나' : person.name, titleIn(round, id, candidates), decided === id && '이번엔 여기'].filter(Boolean).join(', ')}>
                <Avatar person={person} size="md" />
                <Text style={styles.cardTitle}>{titleIn(round, id, candidates)}</Text>
                {decided === id && <Text style={styles.here}>이번엔 여기</Text>}
              </View>
            ))}
          </View>
        </>
      )}

      <View style={styles.actions}>
        {(again.failed || draw.failed) && <SaveFailed />}
        {decided ? (
          <Button testID="btn-make-event" size="lg" label="일정으로 만들기" onPress={() => router.push({ pathname: '/event/new', params: { title: title!, type: 'date' } })} />
        ) : !next && (
          <>
            {both && <Button testID="btn-again" size="lg" label="이 둘로 다시" loading={again.busy} disabled={busy} onPress={() => { void again.submit(() => startNewRound(coupleId, me.uid, picks.map(p => p.id)), onClose); }} />}
            <Button testID="btn-draw" size="lg" label="하나 뽑아 주기" variant={both ? 'secondary' : 'primary'} loading={draw.busy} disabled={busy} onPress={() => { void draw.submit(() => drawOne(round.id)); }} />
          </>
        )}
        {next && (
          <>
            <Text style={styles.next}>{iGa(partner.name)} 고르기를 새로 시작했어요</Text>
            <Button testID="btn-next-round" size="lg" label="고르러 가기" variant={decided ? 'secondary' : 'primary'} onPress={onClose} />
          </>
        )}
        {!next && <Pressable testID="btn-to-list" onPress={onClose} disabled={busy} accessibilityRole="button" style={styles.toList}><Text style={styles.toListText}>후보 목록으로</Text></Pressable>}
      </View>
    </ScrollView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  body:       { paddingHorizontal: space[5], paddingTop: space[8], paddingBottom: space[10], gap: space[8] },
  match:      { alignItems: 'center', gap: space[2], paddingVertical: space[6] },
  caption:    { ...typography.body, color: colors.text.secondary, paddingTop: space[3] },
  title:      { ...typography.title1, color: colors.text.primary, textAlign: 'center' },
  lead:       { ...typography.title3, color: colors.text.primary },
  pair:       { flexDirection: 'row', gap: space[3] },
  card:       { flex: 1, alignItems: 'center', gap: space[2], padding: space[4], borderRadius: radius.xl, borderWidth: 1.5, borderColor: colors.border.subtle },
  cardOn:     { borderColor: colors.accent.primary },
  cardOff:    { opacity: 0.5 },
  cardTitle:  { ...typography.bodyBold, color: colors.text.primary, textAlign: 'center' },
  here:       { ...typography.caption, color: colors.accent.ink },
  actions:    { gap: space[3] },
  next:       { ...typography.caption, color: colors.text.secondary, textAlign: 'center' },
  toList:     { minHeight: size.touch, alignItems: 'center', justifyContent: 'center' },
  toListText: { ...typography.caption, color: colors.text.secondary },
});
