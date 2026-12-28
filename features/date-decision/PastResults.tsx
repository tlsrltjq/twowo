import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePages } from '../../core/firestore-hooks';
import { useAuthStore } from '../../core/stores/auth.store';
import { formatDayLong, toKSTYMD } from '../../core/utils/date';
import { useTodayKST } from '../../core/utils/useToday';
import { LoadFailed } from '../../design-system/LoadFailed';
import { Row } from '../../design-system/Row';
import { Sheet } from '../../design-system/Sheet';
import { SkeletonBlock } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { typography } from '../../design-system/tokens';
import { DateCandidate, decidedId, getVoteHistory, resultLine, VoteSession } from './index';

/** 지난 결과 목록. 최근 것부터 서른 개까지 */
export function PastResults({ visible, onClose, candidates }: { visible: boolean; onClose: () => void; candidates: DateCandidate[] }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const today = useTodayKST();
  const past = usePages<VoteSession, never>(visible && coupleId ? `vote-history:${coupleId}` : null, async () => ({ items: await getVoteHistory(coupleId!), next: null }));
  const how = (round: VoteSession) => (round.drawnId ? '하나를 뽑았어요' : decidedId(round) ? '둘 다 좋아' : '서로 달랐어요');

  return (
    <Sheet visible={visible} onClose={onClose} title="지난 결과" testID="past-results">
      {past.failed ? <LoadFailed onRetry={past.retry} /> : past.loading ? <SkeletonBlock lines={3} />
        : past.items.length === 0 ? <Text style={styles.empty}>아직 결과가 없어요</Text> : (
          <View>
            {past.items.map((round, i) => (
              <Row key={round.id} title={resultLine(round, candidates)} sub={how(round)} right={round.revealedAt ? formatDayLong(toKSTYMD(round.revealedAt), today) : ''} last={i === past.items.length - 1} testID={`past-${round.id}`} />
            ))}
          </View>
        )}
    </Sheet>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({ empty: { ...typography.body, color: colors.text.secondary } });
