import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLive, usePages } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { formatDay, toKSTYMD } from '../../core/utils/date';
import { useTodayKST } from '../../core/utils/useToday';
import { LoadFailed } from '../../design-system/LoadFailed';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { Sheet } from '../../design-system/Sheet';
import { SkeletonBlock } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, space, typography } from '../../design-system/tokens';
import { Board, Cell, MiniBoard } from './Board';
import { CellDetail } from './CellSheet';
import { BingoBoard, BoardCursor, Boards, CELLS, checkLines, getPastBoards, subscribeBoards } from './index';
import { useSavedCells } from './useCells';

const SIZE = 10;
const plain = (board: BingoBoard): Cell[] => board.items.map((text, i) => ({ text, done: i in board.checkedItems, photo: null, saving: false }));

/** 지난 판. 작은 판을 누르면 큰 판이 올라오고, 칸마다 누가 언제 했는지와 사진을 본다. */
export default function BingoHistoryScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const today = useTodayKST();
  const coupleId = useAuthStore(s => s.coupleId);
  const { me, partner } = useMembers();
  const active = useLive<Boards>(coupleId && `bingo:${coupleId}`, (next, fail) => subscribeBoards(coupleId!, next, fail));
  const past = usePages<BingoBoard, BoardCursor>(coupleId && `bingo-past:${coupleId}`, cursor => getPastBoards(coupleId!, SIZE, cursor));
  const [open, setOpen] = useState<BingoBoard | null>(null);
  const boards = [...(active.data?.others ?? []), ...past.items];

  const when = ({ startedAt, completedAt }: BingoBoard) => {
    const [from, to] = [startedAt, completedAt].map(at => at && formatDay(toKSTYMD(at), today));
    return !from ? to ?? '지난 판' : !to ? `${from}부터` : from === to ? from : `${from} - ${to}`;
  };
  const about = (board: BingoBoard) => {
    const lines = checkLines(board.checkedItems).length;
    const owner = board.boardType === 'personal' && [me, partner].find(m => m.uid === board.ownerUid);
    return [owner && `${owner.name}의 개인 판`, `${Object.keys(board.checkedItems).length} / ${CELLS}`, lines > 0 && `${lines}줄 완성`].filter(Boolean).join(' · ');
  };

  return (
    <SafeAreaView testID="screen-bingo-history" style={styles.screen} edges={['top']}>
      <ScreenHeader title="지난 판" onBack={() => router.back()} />
      <FlatList
        data={past.loading && past.items.length === 0 ? [] : boards} keyExtractor={b => b.id} contentContainerStyle={styles.list} onEndReached={past.loadMore} onEndReachedThreshold={0.5}
        renderItem={({ item }) => (
          <Pressable testID={`board-${item.id}`} onPress={() => setOpen(item)} accessibilityRole="button" accessibilityLabel={`${when(item)}, ${about(item)}`} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
            <MiniBoard cells={plain(item)} />
            <View style={styles.texts}>
              <Text style={styles.title}>{when(item)}</Text>
              <Text style={styles.sub}>{about(item)}</Text>
            </View>
          </Pressable>
        )}
        ListEmptyComponent={past.failed ? null : past.loading ? <SkeletonBlock lines={4} /> : <Text style={styles.empty}>아직 끝낸 판이 없어요</Text>}
        ListFooterComponent={past.failed ? <LoadFailed onRetry={past.retry} /> : past.more && past.items.length > 0 ? <ActivityIndicator color={colors.text.muted} style={styles.more} /> : null}
      />
      <Sheet visible={open !== null} onClose={() => setOpen(null)} title={open ? when(open) : ''} testID="sheet-board">
        {open && <BigBoard key={open.id} board={open} about={about(open)} styles={styles} />}
      </Sheet>
    </SafeAreaView>
  );
}

function BigBoard({ board, about, styles }: { board: BingoBoard; about: string; styles: Styles }) {
  const width = useWindowDimensions().width - space[5] * 2;
  const cells = useSavedCells(board);
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <>
      <Text style={styles.sub}>{about}</Text>
      <Board cells={cells} width={width} onPress={setPicked} selected={picked} />
      {picked === null ? <Text style={styles.sub}>칸을 누르면 누가 언제 했는지 볼 수 있어요</Text> : <CellDetail board={board} index={picked} cell={cells[picked]!} />}
    </>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:  { flex: 1, backgroundColor: colors.bg.base },
  list:    { paddingHorizontal: space[5], paddingTop: space[2], paddingBottom: space[12] },
  item:    { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingVertical: space[4], borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  pressed: { opacity: 0.6 },
  texts:   { flex: 1 },
  title:   { ...typography.body, color: colors.text.primary },
  sub:     { ...typography.caption, color: colors.text.muted },
  empty:   { ...typography.body, color: colors.text.secondary, paddingVertical: space[4] },
  more:    { paddingVertical: space[4] },
});
