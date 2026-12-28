import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { eulReul } from '../../core/utils/josa';
import { Row } from '../../design-system/Row';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { typography } from '../../design-system/tokens';
import { subscribeOpenRound, VoteSession } from '../../features/date-decision';

/** 달력과 목록 사이의 "어디 갈까" 한 줄. 내가 고를 차례일 때만 코랄이다. 고르는 중이 아니면 들어가는 문이 된다. */
export function VoteLine() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const { me, partner } = useMembers();
  // 오늘 탭과 같은 쿼리다. 읽지 못해도 들어가는 줄은 남긴다.
  const { data: round } = useLive<VoteSession | null>(coupleId && `open-round:${coupleId}`, (next, fail) => subscribeOpenRound(coupleId!, next, fail));
  const mine = round != null && !(me.uid in round.choices);
  const state = !round ? '함께 고르기' : mine ? '내 차례' : `${eulReul(partner.name)} 기다리는 중`;
  return (
    <Row
      testID="vote-line" title="어디 갈까" dot={mine} chevron last onPress={() => router.push('/(features)/vote')} accessibilityLabel={`어디 갈까, ${state}`}
      right={<Text style={[styles.state, mine && styles.mine]}>{state}</Text>}
    />
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  state: { ...typography.caption, color: colors.text.muted },
  mine:  { color: colors.accent.ink, fontFamily: typography.bodyBold.fontFamily, fontWeight: typography.bodyBold.fontWeight },
});
