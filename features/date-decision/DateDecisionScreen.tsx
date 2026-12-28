import { router } from 'expo-router';
import { History } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { IconButton } from '../../design-system/IconButton';
import { LoadFailed } from '../../design-system/LoadFailed';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { SkeletonBlock } from '../../design-system/Skeleton';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { space } from '../../design-system/tokens';
import { CandidateList } from './CandidateList';
import { Choosing } from './Choosing';
import { DateCandidate, newCandidateId, subscribeCandidates, subscribeLastResult, subscribeOpenRound, VoteSession } from './index';
import { PastResults } from './PastResults';
import { Result } from './Result';
import { useSeenResult } from './useSeenResult';

/** 어디 갈까. 언제 들어와도 지금 상태가 나온다: 아직 못 본 결과, 고르는 중, 후보 목록. */
export default function DateDecisionScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const { me } = useMembers();
  const candidates = useLive<DateCandidate[]>(coupleId && `candidates:${coupleId}`, (next, fail) => subscribeCandidates(coupleId!, next, fail));
  const open = useLive<VoteSession | null>(coupleId && `open-round:${coupleId}`, (next, fail) => subscribeOpenRound(coupleId!, next, fail));
  const last = useLive<VoteSession | null>(coupleId && `last-result:${coupleId}`, (next, fail) => subscribeLastResult(coupleId!, next, fail));
  const { isNew, see } = useSeenResult(me.uid);
  /** 보고 있는 결과. 상대가 새로 시작해도 내가 닫을 때까지 남는다. */
  const [viewing, setViewing] = useState<string | null>(null);
  const [past, setPast] = useState(false);
  /** 적던 후보. 상대가 고르기를 시작해 목록이 사라져도 남는다. 보내기를 다시 눌러도 둘 생기지 않게 ID 를 먼저 정해 둔다. */
  const [draft, setDraft] = useState(() => ({ id: newCandidateId(), text: '' }));

  const fresh = last.data != null && isNew(last.data);
  const result = last.data && (viewing === last.data.id || fresh) ? last.data : null;
  useEffect(() => { if (fresh) { setViewing(last.data!.id); see(last.data!); } }, [fresh, last.data, see]);

  const list = candidates.data;
  // 결과를 읽지 못한 것은 고르는 일을 막지 않는다. 지난 결과 줄만 나오지 않는다.
  const failed = candidates.failed || open.failed;
  const ready = list !== undefined && open.data !== undefined && (last.data !== undefined || last.failed);

  return (
    <SafeAreaView testID="screen-date-decision" style={styles.screen} edges={['top']}>
      <ScreenHeader
        title="어디 갈까" onBack={() => router.back()}
        right={last.data && !open.data ? <IconButton icon={History} label="지난 결과" onPress={() => setPast(true)} testID="btn-past-results" /> : undefined}
      />
      {failed ? <View style={styles.body}><LoadFailed onRetry={() => { candidates.retry(); open.retry(); }} /></View>
        : !ready ? <View style={styles.body}><SkeletonBlock lines={4} /></View>
        : result ? <Result key={result.id} round={result} candidates={list} open={open.data ?? null} celebrate={fresh} onClose={() => setViewing(null)} />
        : open.data ? <Choosing key={open.data.id} round={open.data} candidates={list} />
        : <CandidateList candidates={list} draft={draft} onDraft={setDraft} last={last.data ?? null} onOpenLast={() => setViewing(last.data!.id)} />}
      <PastResults visible={past} onClose={() => setPast(false)} candidates={list ?? []} />
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg.base },
  body:   { paddingHorizontal: space[5], paddingTop: space[3] },
});
