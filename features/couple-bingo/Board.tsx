import { Check } from 'lucide-react-native';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { LargePhoto } from '../../components/LargePhoto';
import { Picture } from '../../design-system/Picture';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, scrim, size, space, typography, white } from '../../design-system/tokens';
import { CELLS, checkLines, getBingoCells } from './checkLines';

export interface Cell {
  text: string;
  done: boolean;
  photo: { source: string; thumb: string | null } | null;
  /** 저장하는 중. 끝날 때까지 다시 누를 수 없다. */
  saving: boolean;
}

/** 완성한 줄에 든 칸 */
const inLines = (cells: Cell[]) => getBingoCells(checkLines(Object.fromEntries(cells.flatMap((cell, i) => (cell.done ? [[i, true]] : [])))));

const SIDE = 5;
const GAP = space[1];
const rows = Array.from({ length: SIDE }, (_, row) => Array.from({ length: SIDE }, (__, col) => row * SIDE + col));

interface BoardProps {
  cells: Cell[];
  /** 판의 너비. 높이도 같다. */
  width: number;
  onPress: (index: number) => void;
  selected?: number | null;
}

/** 5x5 판. 사진을 붙인 칸은 사진으로 채우고, 완성한 줄은 진하게 칠한다. */
export function Board({ cells, width, onPress, selected = null }: BoardProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const side = Math.floor((width - GAP * (SIDE - 1)) / SIDE);
  const strong = inLines(cells);
  return (
    <View style={styles.board} testID="bingo-board">
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map(i => <Square key={i} index={i} cell={cells[i]!} strong={strong.has(i)} selected={selected === i} side={side} onPress={onPress} styles={styles} colors={colors} />)}
        </View>
      ))}
    </View>
  );
}

interface SquareProps { index: number; cell: Cell; strong: boolean; selected: boolean; side: number; onPress: (index: number) => void; styles: Styles; colors: Colors }

function Square({ index, cell, strong, selected, side, onPress, styles, colors }: SquareProps) {
  const { text, done, photo, saving } = cell;
  const fill = { width: side, height: side };
  return (
    <Pressable
      testID={`cell-${index}`} onPress={() => onPress(index)} disabled={saving} accessibilityRole="button" accessibilityState={{ selected, busy: saving }}
      accessibilityLabel={`${text || '빈칸'}${done ? `, 했어요${photo ? ', 사진 있음' : ''}${strong ? ', 완성한 줄' : ''}` : ''}`}
      style={({ pressed }) => [styles.square, fill, text === '' && styles.blank, pressed && styles.pressed]}
    >
      {done && <Animated.View key={strong ? 'strong' : 'done'} entering={FadeIn.duration(200)} style={[StyleSheet.absoluteFill, strong ? styles.strong : styles.done]} testID={strong ? `strong-${index}` : `done-${index}`} />}
      {photo ? (
        photo.thumb ? <Picture source={{ uri: photo.thumb }} style={fill} testID={`cell-photo-${index}`} /> : <LargePhoto source={photo.source} style={fill} />
      ) : <Text tight style={[styles.text, strong && styles.textStrong]} numberOfLines={4}>{text}</Text>}
      {done && !photo && <View style={styles.check}><Check size={size.icon.sm - space[1]} color={strong ? colors.text.inverse : colors.text.secondary} strokeWidth={2.5} /></View>}
      {(selected || (strong && photo)) && <View style={[StyleSheet.absoluteFill, styles.ring, selected && strong && styles.ringOnStrong]} />}
      {saving && photo && <View style={[StyleSheet.absoluteFill, styles.saving]}><ActivityIndicator size="small" color={white} /></View>}
    </Pressable>
  );
}

/** 지난 판 목록에 쓰는 작은 판. 스물다섯 칸을 모두 그린다. */
export function MiniBoard({ cells }: { cells: Cell[] }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const strong = inLines(cells);
  return (
    <View style={styles.mini}>
      {rows.map((row, r) => (
        <View key={r} style={styles.miniRow}>
          {row.map(i => <View key={i} testID="mini-cell" style={[styles.miniCell, cells[i]?.done && styles.miniDone, strong.has(i) && styles.strong]} />)}
        </View>
      ))}
    </View>
  );
}

export const EMPTY_ITEMS: string[] = Array.from({ length: CELLS }, () => '');

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (colors: Colors) => StyleSheet.create({
  board:      { gap: GAP, alignSelf: 'center' },
  row:        { flexDirection: 'row', gap: GAP },
  // borderWidth 0: 점선이 사라진 칸을 Android 가 통째로 잘라 내지 않게 한다(FRONTEND_RULES).
  square:     { borderRadius: radius.md, borderWidth: 0, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg.subtle },
  blank:      { backgroundColor: colors.bg.base, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border.strong },
  pressed:    { opacity: 0.6 },
  done:       { backgroundColor: colors.border.strong },
  strong:     { backgroundColor: colors.text.primary },
  text:       { ...typography.tiny, color: colors.text.primary, textAlign: 'center', paddingHorizontal: space[1] },
  textStrong: { color: colors.text.inverse },
  check:      { position: 'absolute', right: space[1], bottom: space[1] },
  ring:       { borderRadius: radius.md, borderWidth: 2, borderColor: colors.text.primary },
  ringOnStrong: { borderWidth: 3, borderColor: colors.text.muted },
  saving:     { alignItems: 'center', justifyContent: 'center', backgroundColor: scrim.soft },
  mini:       { gap: 2 },
  miniRow:    { flexDirection: 'row', gap: 2 },
  miniCell:   { width: size.icon.sm - 2, height: size.icon.sm - 2, borderRadius: 2, backgroundColor: colors.bg.subtle },
  miniDone:   { backgroundColor: colors.text.muted },
});
