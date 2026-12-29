import { router } from 'expo-router';
import { History } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useSubmit } from '../../components/useSubmit';
import { useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { Button } from '../../design-system/Button';
import { IconButton } from '../../design-system/IconButton';
import { LoadFailed, SaveFailed } from '../../design-system/LoadFailed';
import { SafeArea } from '../../design-system/SafeArea';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { Sheet } from '../../design-system/Sheet';
import { Skeleton } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { size, space, typography } from '../../design-system/tokens';
import { Board } from './Board';
import { CellSheet } from './CellSheet';
import { BingoBoard, Boards, CELLS, DEFAULT_BINGO_ITEMS, newBoardId, startBoard, subscribeBoards } from './index';
import { useCells } from './useCells';

const make = (previous?: string) => router.push({ pathname: '/(features)/bingo-new', params: previous ? { previous } : {} });

/** 데이트 빙고. 둘이 함께 채우는 판 하나를 보여 준다. */
export default function BingoScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const width = useWindowDimensions().width - space[5] * 2;
  const coupleId = useAuthStore(s => s.coupleId);
  const boards = useLive<Boards>(coupleId && `bingo:${coupleId}`, (next, fail) => subscribeBoards(coupleId!, next, fail));
  const current = boards.data?.current;

  return (
    <SafeArea testID="screen-bingo" style={styles.screen} edges={['top']}>
      <ScreenHeader title="데이트 빙고" onBack={() => router.back()} right={<IconButton icon={History} label="지난 판" onPress={() => router.push('/(features)/bingo-history')} testID="btn-history" />} />
      {/* handled: 칸 시트에 자판이 떠 있을 때 첫 누름을 이 스크롤이 가져가지 않게 한다 */}
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {boards.failed ? <LoadFailed onRetry={boards.retry} />
          : current === undefined ? <><Skeleton width={width / 2} height={typography.title1.lineHeight} /><Skeleton width={width} height={width} /></>
          : current === null ? <NoBoard width={width} styles={styles} />
          : <Playing key={current.id} board={current} width={width} styles={styles} />}
      </ScrollView>
    </SafeArea>
  );
}

/** 판이 없을 때: 기본 항목으로 채운 판을 미리 보여 준다. */
function NoBoard({ width, styles }: { width: number; styles: Styles }) {
  const coupleId = useAuthStore(s => s.coupleId);
  const [id] = useState(newBoardId);
  const { submit, busy, failed } = useSubmit('bingo-start');
  const cells = useMemo(() => DEFAULT_BINGO_ITEMS.map(text => ({ text, done: false, photo: null, saving: false })), []);
  return (
    <>
      <Text style={styles.count}>같이 해 볼 것 25가지</Text>
      <Board cells={cells} width={width} onPress={() => { if (!busy) make(); }} />
      {failed && <SaveFailed />}
      <View style={styles.buttons}>
        <Button label="이대로 시작" onPress={() => { void submit(() => startBoard(coupleId!, DEFAULT_BINGO_ITEMS, null, id)); }} loading={busy} testID="btn-start-default" />
        <Button label="고쳐서 시작" variant="secondary" onPress={() => make()} disabled={busy} testID="btn-edit-start" />
      </View>
    </>
  );
}

function Playing({ board, width, styles }: { board: BingoBoard; width: number; styles: Styles }) {
  const { me } = useMembers();
  const { cells, checked, lines, failed, check, uncheck } = useCells(board, me.uid);
  const [open, setOpen] = useState<number | null>(null);
  const full = checked === CELLS;
  return (
    <>
      <View>
        <Text style={styles.count} testID="bingo-count">{[`${checked} / ${CELLS}`, lines > 0 && `${lines}줄 완성`].filter(Boolean).join(' · ')}</Text>
        {full && <Text style={styles.full}>25칸을 다 채웠어요</Text>}
      </View>
      {failed && <SaveFailed message="저장하지 못했어요" />}
      <Board cells={cells} width={width} onPress={setOpen} selected={open} />
      {full ? <Button label="새 판 만들기" onPress={() => make(board.id)} testID="btn-new-board" />
        : <Pressable onPress={() => make(board.id)} accessibilityRole="button" style={styles.quiet} testID="btn-new-board"><Text style={styles.quietText}>새 판 만들기</Text></Pressable>}

      <Sheet visible={open !== null} onClose={() => setOpen(null)} testID="sheet-cell">
        {open !== null && <CellSheet key={open} board={board} index={open} cell={cells[open]!} onCheck={photo => check(open, photo)} onUncheck={() => uncheck(open)} onClose={() => setOpen(null)} />}
      </Sheet>
    </>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:    { flex: 1, backgroundColor: colors.bg.base },
  body:      { paddingHorizontal: space[5], paddingTop: space[2], paddingBottom: space[12], gap: space[4] },
  count:     { ...typography.title1, color: colors.text.primary },
  full:      { ...typography.body, color: colors.text.secondary },
  buttons:   { gap: space[2] },
  quiet:     { minHeight: size.touch, justifyContent: 'center', alignSelf: 'flex-start' },
  quietText: { ...typography.caption, color: colors.text.muted },
});
