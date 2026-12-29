import { Camera, Pencil, Undo2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { RecordBy } from '../../components/records/RecordBy';
import { RecordPhoto } from '../../components/records/RecordPhoto';
import { useSubmit } from '../../components/useSubmit';
import { choosePhoto, PickedPhoto } from '../../core/photos/pick';
import { showAlert } from '../../core/utils/alert';
import { formatDay, toKSTYMD } from '../../core/utils/date';
import { useTodayKST } from '../../core/utils/useToday';
import { Button } from '../../design-system/Button';
import { SaveFailed } from '../../design-system/LoadFailed';
import { SheetAction } from '../../design-system/SheetAction';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, size, space, textScale, typography } from '../../design-system/tokens';
import type { Cell } from './Board';
import { BingoBoard, ITEM_MAX, nearestLine, renameItem } from './index';

/** 한 칸의 이름, 붙은 사진, 누가 언제 했는지. 지난 판에서도 쓴다. */
export function CellDetail({ board, index, cell }: { board: BingoBoard; index: number; cell: Cell }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const today = useTodayKST();
  const by = board.checkedBy[index];
  return (
    <>
      {cell.photo && <RecordPhoto photo={{ id: `${index}`, source: cell.photo.source, thumb: cell.photo.thumb, by: board.photos[index]?.by ?? null }} />}
      <View style={styles.texts}>
        <Text style={styles.name} accessibilityRole="header">{cell.text}</Text>
        {!cell.done && board.status === 'active' && nearestLine(board.checkedItems, index) && <Text style={styles.hint} testID="nearest-line">{nearestLine(board.checkedItems, index)}</Text>}
      </View>
      {cell.done && by && <RecordBy uid={by.uid} say={name => [name, by.at && formatDay(toKSTYMD(by.at), today)].filter(Boolean).join(' · ')} />}
    </>
  );
}

interface CellSheetProps {
  board: BingoBoard;
  index: number;
  cell: Cell;
  onCheck: (photo: PickedPhoto | null) => void;
  onUncheck: () => void;
  onClose: () => void;
}

/** 칸을 누르면 올라오는 시트의 내용. 안 한 칸은 하거나 고치고, 한 칸은 되돌린다. */
export function CellSheet({ board, index, cell, onCheck, onUncheck, onClose }: CellSheetProps) {
  const [renaming, setRenaming] = useState(false);
  const withPhoto = async () => {
    const photo = await choosePhoto();
    if (photo === null || photo === 'remove') return;
    onCheck(photo);
    onClose();
  };
  const undo = () => { onUncheck(); onClose(); };
  const askUndo = () => {
    if (!cell.photo) { undo(); return; }
    showAlert('되돌릴까요?', '붙인 사진도 함께 지워져요', [{ text: '그만두기', style: 'cancel' }, { text: '되돌리기', style: 'destructive', onPress: undo }]);
  };

  // 고치는 사이 상대가 그 칸을 했으면 고칠 수 없다. 한 칸의 모습으로 바뀐다.
  if (renaming && !cell.done) return <Rename board={board} index={index} text={cell.text} onSaved={onClose} />;
  return (
    <>
      <CellDetail board={board} index={index} cell={cell} />
      {!cell.done && <Button label="했어요" onPress={() => { onCheck(null); onClose(); }} testID="btn-done" />}
      <View>
        <SheetAction icon={Camera} label={!cell.done ? '사진과 함께' : cell.photo ? '사진 바꾸기' : '사진 붙이기'} onPress={() => { void withPhoto(); }} testID="btn-with-photo" />
        {cell.done ? <SheetAction icon={Undo2} label="되돌리기" onPress={askUndo} testID="btn-undo" />
          : <SheetAction icon={Pencil} label="항목 고치기" onPress={() => setRenaming(true)} testID="btn-rename" />}
      </View>
    </>
  );
}

function Rename({ board, index, text: before, onSaved }: { board: BingoBoard; index: number; text: string; onSaved: () => void }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [text, setText] = useState(before);
  const { submit, busy, failed } = useSubmit('bingo-item');
  const over = text.trim().length > ITEM_MAX;
  const save = () => { void submit(() => renameItem(board.id, index, text), onSaved); };
  const ready = text.trim() !== '' && !over && text.trim() !== before;
  return (
    <>
      <View>
        <Text style={styles.hint}>항목 고치기</Text>
        <TextInput
          maxFontSizeMultiplier={textScale.body} testID="input-item" value={text} onChangeText={setText} editable={!busy} autoFocus maxLength={Math.max(ITEM_MAX, before.length)} placeholder="함께 해 볼 것" placeholderTextColor={colors.text.muted}
          accessibilityLabel="항목" returnKeyType="done" onSubmitEditing={() => { if (ready) save(); }} style={styles.input}
        />
        <Text style={[styles.count, over && styles.over]}>{text.trim().length}/{ITEM_MAX}</Text>
      </View>
      {failed && <SaveFailed />}
      <Button label="저장" onPress={save} loading={busy} disabled={!ready} testID="btn-save-item" />
    </>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  texts: { gap: space[1] },
  name:  { ...typography.title2, color: colors.text.primary },
  hint:  { ...typography.caption, color: colors.text.secondary },
  input: { ...typography.title2, lineHeight: undefined, minHeight: size.row, paddingHorizontal: 0, color: colors.text.primary, borderBottomWidth: hairline, borderBottomColor: colors.border.strong },
  count: { ...typography.tiny, color: colors.text.muted, alignSelf: 'flex-end', paddingTop: space[1] },
  over:  { color: colors.status.danger },
});
