import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { Eraser, Shuffle } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';

import { useClose } from '../../components/useCloseWhenDone';
import { useModalOffset } from '../../components/useModalOffset';
import { useSubmit } from '../../components/useSubmit';
import { useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { showAlert } from '../../core/utils/alert';
import { iGa } from '../../core/utils/josa';
import { AboveKeyboard } from '../../design-system/AboveKeyboard';
import { haptic } from '../../design-system/haptics';
import { HeaderButton } from '../../design-system/HeaderButton';
import { SaveFailed } from '../../design-system/LoadFailed';
import { SafeArea } from '../../design-system/SafeArea';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { SheetAction } from '../../design-system/SheetAction';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, size, space, textScale, typography } from '../../design-system/tokens';
import { useBottomInset } from '../../design-system/useBottomInset';
import { Board, EMPTY_ITEMS } from './Board';
import { Boards, DEFAULT_BINGO_ITEMS, ITEM_MAX, newBoardId, startBoard, subscribeBoards } from './index';

const shuffled = (items: string[]) => items.map(text => ({ text, at: Math.random() })).sort((a, b) => a.at - b.at).map(({ text }) => text);
/** 이 칸 다음의 빈칸. 끝까지 없으면 앞에서부터 찾는다. */
const nextBlank = (items: string[], from: number) => [...items.keys()].map(i => (from + 1 + i) % items.length).find(i => i !== from && items[i]!.trim() === '') ?? null;

/** 판 만들기(BR-3/8). 기본 항목이 채워진 판에서 칸을 눌러 고친다. */
export default function BoardMakerScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const bottom = useBottomInset(space[2]);
  const { onLayout, keyboardVerticalOffset } = useModalOffset();
  const { width } = useWindowDimensions();
  const navigation = useNavigation();
  const coupleId = useAuthStore(s => s.coupleId);
  const { partner } = useMembers();
  /** 만들기 시작할 때의 판. 새 판을 시작하면 지난 판으로 넘어간다. */
  const { previous = null } = useLocalSearchParams<{ previous?: string }>();
  const boards = useLive<Boards>(coupleId && `bingo:${coupleId}`, (next, fail) => subscribeBoards(coupleId!, next, fail));
  const [id] = useState(newBoardId);
  const [items, setItems] = useState(DEFAULT_BINGO_ITEMS);
  const [selected, setSelected] = useState<number | null>(null);
  const [started, setStarted] = useState(false);
  const { submit, busy, failed } = useSubmit('bingo-start');
  // 시작하지 못했다고 한 판이 뒤늦게 닿았으면 시작한 것이다. 다시 누르게 두면 그사이 상대가 채운 칸이 지워진다.
  const landed = !busy && boards.data?.current?.id === id && !boards.data.current.pending;
  const over = started || landed;
  const scroll = useRef<ScrollView>(null);
  const heights = useRef({ view: 0, board: 0 });
  const cells = useMemo(() => items.map(text => ({ text, done: false, photo: null, saving: false })), [items]);
  const blanks = items.filter(text => text.trim() === '').length;

  useClose(over ? 1 : 0);
  usePreventRemove(!over && items.some((text, i) => text !== DEFAULT_BINGO_ITEMS[i]), ({ data }) => {
    if (busy) return;
    showAlert('만들던 판을 버릴까요?', undefined, [
      { text: '계속 만들기', style: 'cancel' },
      { text: '버리기', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const start = () => {
    Keyboard.dismiss(); setSelected(null);
    const now = boards.data?.current?.id ?? null;
    const go = () => { void submit(() => startBoard(coupleId!, items, now ?? previous, id), () => setStarted(true)); };
    if (now === null || now === previous || now === id) { go(); return; }
    showAlert(`${iGa(partner.name)} 먼저 새 판을 시작했어요`, '이 판으로 시작하면 그 판은 지난 판으로 넘어가요', [{ text: '그만두기', style: 'cancel' }, { text: '이 판으로 시작', onPress: go }]);
  };
  const pick = (index: number | null) => {
    setSelected(index);
    if (index === null) Keyboard.dismiss();
  };
  const write = (text: string) => setItems(all => all.map((old, i) => (i === selected ? text : old)));
  const clear = () => showAlert('스물다섯 칸을 모두 비울까요?', undefined, [
    { text: '그만두기', style: 'cancel' },
    { text: '비우기', style: 'destructive', onPress: () => { setItems(EMPTY_ITEMS); setSelected(0); } },
  ]);
  /** 아래 줄을 고를 때 키보드에 가리지 않게 한다 */
  const reveal = () => { if (selected !== null) scroll.current?.scrollTo({ y: selected < 15 ? 0 : Math.max(0, heights.current.board - heights.current.view + space[4]), animated: true }); };
  useEffect(reveal, [selected]);

  return (
    <SafeArea testID="screen-bingo-new" style={styles.screen} edges={['top']} onLayout={onLayout}>
      <ScreenHeader
        title="판 만들기" close onBack={() => { if (!busy) router.back(); }}
        right={<HeaderButton label="시작" onPress={start} busy={busy} disabled={blanks > 0 || boards.data === undefined || busy} testID="btn-start" />}
      />
      <AboveKeyboard style={styles.fill} offset={keyboardVerticalOffset}>
        <ScrollView ref={scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" onLayout={e => { heights.current.view = e.nativeEvent.layout.height; reveal(); }}>
          {failed && <SaveFailed />}
          <View onLayout={e => { heights.current.board = e.nativeEvent.layout.height; }}>
            <Board cells={cells} width={width - space[5] * 2} onPress={i => { if (!busy) pick(i); }} selected={selected} />
          </View>
          <Text style={styles.note} testID="maker-note">{blanks > 0 ? `빈칸이 ${blanks}개 남았어요` : previous ? '시작하면 지금 판은 지난 판으로 넘어가요' : '칸을 눌러 고칠 수 있어요'}</Text>
          <View>
            <SheetAction icon={Shuffle} label="섞기" onPress={() => { haptic.select(); setItems(shuffled); }} disabled={busy} testID="btn-shuffle" />
            <SheetAction icon={Eraser} label="비우기" onPress={clear} disabled={busy || blanks === items.length} testID="btn-clear" />
          </View>
        </ScrollView>
        {selected !== null && (
          <View style={[styles.bar, { paddingBottom: Platform.OS === 'ios' ? space[2] : bottom }]}>
            <TextInput
              maxFontSizeMultiplier={textScale.body} testID="input-cell" value={items[selected]!} onChangeText={write} maxLength={ITEM_MAX} autoFocus placeholder="함께 해 볼 것" placeholderTextColor={colors.text.muted} accessibilityLabel={`${selected + 1}번째 칸`}
              returnKeyType={nextBlank(items, selected) === null ? 'done' : 'next'} submitBehavior="submit" onSubmitEditing={() => pick(nextBlank(items, selected))} style={styles.input}
            />
            <Text style={styles.count}>{items[selected]!.length}/{ITEM_MAX}</Text>
            <HeaderButton label="완료" onPress={() => pick(null)} testID="btn-cell-done" />
          </View>
        )}
      </AboveKeyboard>
    </SafeArea>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg.base },
  fill:   { flex: 1 },
  body:   { paddingHorizontal: space[5], paddingTop: space[2], paddingBottom: space[8], gap: space[4] },
  note:   { ...typography.caption, color: colors.text.secondary },
  bar:    { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingLeft: space[4], paddingTop: space[2], borderTopWidth: hairline, borderTopColor: colors.border.subtle, backgroundColor: colors.bg.base },
  input:  { ...typography.body, lineHeight: undefined, flex: 1, minHeight: size.touch, color: colors.text.primary, backgroundColor: colors.bg.subtle, borderRadius: radius.xl, paddingHorizontal: space[4] },
  count:  { ...typography.tiny, color: colors.text.muted },
});
