import { useEffect, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { useAttempt } from '../../components/useAttempt';
import { useSubmit } from '../../components/useSubmit';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { Avatar } from '../../design-system/Avatar';
import { Button } from '../../design-system/Button';
import { Chip } from '../../design-system/Chip';
import { Composer } from '../../design-system/Composer';
import { haptic } from '../../design-system/haptics';
import { SaveFailed } from '../../design-system/LoadFailed';
import { Row } from '../../design-system/Row';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, size, space, typography } from '../../design-system/tokens';
import { addCandidate, DateCandidate, newCandidateId, removeCandidate, resultLine, startNewRound, TITLE_MAX, VoteSession } from './index';

const EXAMPLES = ['방탈출', '전시회', '한강 산책', '보드게임 카페', '빵집 투어', '영화관'];

interface Draft { id: string; text: string }

interface CandidateListProps {
  candidates: DateCandidate[];
  draft: Draft;
  onDraft: (draft: Draft) => void;
  last: VoteSession | null;
  onOpenLast: () => void;
}

/** 고르기 전: 후보를 모으고, 둘이 되면 시작한다. 왼쪽으로 밀면 하나씩 지운다. */
export function CandidateList({ candidates, draft, onDraft, last, onOpenLast }: CandidateListProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId)!;
  const { me, partner } = useMembers();
  const add = useSubmit('candidate');
  const start = useSubmit('round');
  const attempt = useAttempt();
  const [eraseFailed, setEraseFailed] = useState(false);

  const write = (text: string) => onDraft({ ...draft, text });
  const title = draft.text.trim();
  // 방금 보낸 것은 답이 오기 전에도 목록에 있다. 그것과 겹친다고 하지 않는다.
  const already = candidates.some(c => c.title === title && c.id !== draft.id);
  // 저장하지 못했다고 한 후보가 뒤늦게 닿았으면 끝난 것이다. 그사이 고쳐 적은 글은 다음 후보가 된다.
  const landed = add.busy ? undefined : candidates.find(c => c.id === draft.id && !c.pending);
  useEffect(() => {
    if (!landed) return;
    add.clear();
    onDraft({ id: newCandidateId(), text: landed.title === title ? '' : draft.text });
  }, [landed?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- 닿은 순간에 한 번만 본다
  const enough = candidates.length > 1;
  const send = () => {
    if (title && !already) void add.submit(() => addCandidate(coupleId, me.uid, title, draft.id), () => onDraft({ id: newCandidateId(), text: '' }));
  };
  // 지운 줄은 답이 오기 전에 사라지므로, 앞의 답을 기다리지 않고 다음 것도 지운다.
  const erase = (id: string) => {
    haptic.warning(); setEraseFailed(false);
    attempt(() => removeCandidate(id)).catch(error => { console.error('[candidate-delete] 지우지 못했어요', error); setEraseFailed(true); });
  };

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FlatList
        testID="candidate-list" data={candidates} keyExtractor={c => c.id} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.pad}>
            {last && <Row testID="last-result" title="지난 결과" right={resultLine(last, candidates)} chevron onPress={onOpenLast} />}
            {eraseFailed && <SaveFailed message="지우지 못했어요. 다시 눌러 주세요" />}
          </View>
        }
        ListEmptyComponent={
          <View style={[styles.pad, styles.empty]}>
            <Text style={styles.emptyText}>가고 싶은 곳을 적어 주세요</Text>
            <View style={styles.examples}>{EXAMPLES.map(name => <Chip key={name} label={name} onPress={() => write(name)} testID={`example-${name}`} />)}</View>
          </View>
        }
        renderItem={({ item }) => (
          <Candidate
            item={item} person={item.createdBy === me.uid ? me : item.createdBy === partner.uid ? partner : null} styles={styles}
            onDelete={() => erase(item.id)}
          />
        )}
      />
      <Composer
        testID="candidate" value={draft.text} onChange={text => { write(text.replace(/\n/g, '')); add.clear(); }} onSubmit={send} placeholder="가고 싶은 곳" maxLength={TITLE_MAX} submitLabel="후보에 넣기"
        busy={add.busy} failed={already && title ? '이미 적어 둔 곳이에요' : add.failed ? '저장하지 못했어요. 다시 눌러 주세요' : null}
        above={candidates.length > 0 && (
          <View style={styles.start}>
            {start.failed && <SaveFailed message="시작하지 못했어요. 다시 눌러 주세요" />}
            {!enough && <Text style={styles.hint}>후보가 둘은 있어야 해요</Text>}
            <Button testID="btn-start-round" label="고르기 시작" disabled={!enough} loading={start.busy} onPress={() => { void start.submit(() => startNewRound(coupleId, me.uid)); }} />
          </View>
        )}
      />
    </KeyboardAvoidingView>
  );
}

function Candidate({ item, person, styles, onDelete }: { item: DateCandidate; person: ReturnType<typeof useMembers>['me'] | null; styles: Styles; onDelete: () => void }) {
  return (
    <ReanimatedSwipeable
      friction={1.5} rightThreshold={size.touch} overshootRight={false}
      renderRightActions={() => (
        <Pressable testID={`candidate-delete-${item.id}`} onPress={onDelete} accessibilityRole="button" accessibilityLabel={`${item.title} 지우기`} style={styles.erase}><Text style={styles.eraseText}>지우기</Text></Pressable>
      )}
    >
      {/* 밀 수 없는 사람도 지울 수 있게 화면 읽기의 동작 메뉴에 넣는다 */}
      <View
        style={styles.row} testID={`candidate-${item.id}`} accessible accessibilityLabel={[item.title, person && `${person.name} 후보`].filter(Boolean).join(', ')}
        accessibilityActions={[{ name: 'delete', label: '지우기' }]} onAccessibilityAction={onDelete}
      >
        <Text style={styles.rowText}>{item.title}</Text>
        {person && <Avatar person={person} size="sm" />}
      </View>
    </ReanimatedSwipeable>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (colors: Colors) => StyleSheet.create({
  fill:      { flex: 1 },
  list:      { paddingBottom: space[5] },
  pad:       { paddingHorizontal: space[5] },
  empty:     { paddingTop: space[8], gap: space[4] },
  emptyText: { ...typography.body, color: colors.text.secondary },
  examples:  { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  row:       { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: size.row, marginHorizontal: space[5], borderBottomWidth: hairline, borderBottomColor: colors.border.subtle, backgroundColor: colors.bg.base },
  rowText:   { ...typography.body, color: colors.text.primary, flex: 1, paddingVertical: space[2] },
  erase:     { width: size.touch * 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.status.danger },
  eraseText: { ...typography.bodyBold, color: colors.text.inverse },
  start:     { gap: space[2], paddingBottom: space[1] },
  hint:      { ...typography.caption, color: colors.text.muted, textAlign: 'center' },
});
