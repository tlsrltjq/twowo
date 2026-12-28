import { router, useIsFocused } from 'expo-router';
import { Shuffle } from 'lucide-react-native';
import { ReactNode, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSubmit } from '../../components/useSubmit';
import { useGrowing, useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { formatDay, toKSTYMD } from '../../core/utils/date';
import { iGa } from '../../core/utils/josa';
import { useTodayKST } from '../../core/utils/useToday';
import { Composer } from '../../design-system/Composer';
import { haptic } from '../../design-system/haptics';
import { LoadFailed } from '../../design-system/LoadFailed';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { Segment } from '../../design-system/Segment';
import { SkeletonBlock } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, size, space, typography } from '../../design-system/tokens';
import { addCompliment, Compliment, COMPLIMENT_MAX, countCompliments, drawCompliment, newComplimentId, Side, subscribeCompliments, subscribeUnreadCompliments } from './index';
import { useTop } from './useTop';

const STEP = 30;
const NONE: Compliment[] = [];

/** 칭찬 저금통. 맨 위에 하나를 크게 두고, 아래에 받은 것과 넣은 것을 쌓는다. */
export default function ComplimentJarScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const today = useTodayKST();
  const { me, partner } = useMembers();
  const focused = useIsFocused();
  const [side, setSide] = useState<Side>('received');
  const base = coupleId && me.uid ? `compliments:${coupleId}:${me.uid}` : null;
  const useSide = (which: Side) => useGrowing<Compliment>(
    base && `${base}:${which}`, STEP, (count, next, fail) => subscribeCompliments(coupleId!, me.uid, which, count, next, fail), () => countCompliments(coupleId!, me.uid, which),
  );
  const lists = { received: useSide('received'), sent: useSide('sent') };
  const unread = useLive<Compliment[]>(base && `${base}:unread`, (next, fail) => subscribeUnreadCompliments(coupleId!, me.uid, next, fail));
  const top = useTop(unread.failed ? NONE : unread.data, lists.received.data?.[0], focused);
  const list = lists[side];
  // 아직 안 연 칭찬은 맨 위에서 하나씩 열어 본다. 목록에서 글이 먼저 보이지 않게 뺀다.
  const rows = list.data?.filter(c => side === 'sent' || c.readAt !== null || c.id === top.item?.id);
  const sorting = side === 'received' && !unread.data && !unread.failed; // 무엇이 안 읽은 것인지 아직 모름
  const when = (c: Compliment) => formatDay(toKSTYMD(c.createdAt), today);

  const [text, setText] = useState('');
  const send = useSubmit('compliment');
  /** 같은 글을 다시 보내면 같은 ID 를 쓴다. 답이 끊긴 뒤 다시 눌러도 하나만 들어간다. */
  const draft = useRef<{ text: string; id: string } | null>(null);
  const put = () => {
    if (draft.current?.text !== text) draft.current = { text, id: newComplimentId() };
    const { id } = draft.current;
    void send.submit(() => addCompliment(coupleId!, me.uid, partner.uid, text, id), () => { draft.current = null; setText(''); });
  };

  const draw = useSubmit('compliment-draw', { quiet: true });
  const drawOne = () => { haptic.light(); void draw.submit(async () => { const found = await drawCompliment(coupleId!, me.uid, top.item?.id ?? null); if (found) top.show(found); }); };

  return (
    <SafeAreaView testID="screen-compliment-jar" style={styles.screen} edges={['top']}>
      <ScreenHeader title="칭찬 저금통" onBack={() => router.back()} />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          data={rows ?? []} keyExtractor={c => c.id} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
          onEndReached={list.loadMore} onEndReachedThreshold={0.5}
          ListHeaderComponent={
            <View style={styles.header}>
              {lists.received.failed ? <LoadFailed onRetry={lists.received.retry} testID="top-failed" />
                : !lists.received.data || (!unread.data && !unread.failed) ? <SkeletonBlock lines={3} />
                : !top.item ? <View style={styles.top}><Text style={styles.empty}>아직 비어 있어요. 먼저 하나 넣어 볼까요</Text></View>
                : (
                  <View style={styles.top} testID="top">
                    <Animated.View key={top.item.id} entering={FadeIn.duration(200)} style={styles.topBody}>
                      <View style={styles.by}>
                        {top.fresh && <View style={styles.dot} testID="top-new" />}
                        <Text style={[styles.byText, top.fresh && styles.new]}>{top.fresh ? `${iGa(partner.name)} 새로 넣었어요` : `${partner.name} · ${when(top.item)}`}</Text>
                      </View>
                      <Text style={styles.big} testID="top-text">{top.item.text}</Text>
                    </Animated.View>
                    {top.waiting.length > 0 ? <TextButton testID="btn-next" label={top.fresh ? `${top.waiting.length}개 더 있어요` : `새 칭찬이 ${top.waiting.length}개 있어요`} onPress={() => top.show(top.waiting[0]!)} styles={styles} />
                      : (lists.received.total ?? 0) > 1 && (
                        <TextButton
                          testID="btn-draw" label="하나 꺼내 보기" onPress={drawOne} disabled={draw.busy} styles={styles}
                          icon={draw.busy ? <ActivityIndicator size="small" color={colors.text.muted} /> : <Shuffle size={size.icon.sm} color={colors.text.secondary} strokeWidth={1.8} />}
                        />
                      )}
                    {draw.failed && <Text style={styles.failed}>꺼내지 못했어요. 다시 눌러 주세요</Text>}
                  </View>
                )}
              <View style={styles.tabs}>
                <Segment
                  testID="side" value={side} onChange={setSide}
                  options={[{ id: 'received', label: ['받은', lists.received.total].filter(v => v !== undefined).join(' ') }, { id: 'sent', label: ['넣은', lists.sent.total].filter(v => v !== undefined).join(' ') }]}
                />
              </View>
            </View>
          }
          ListEmptyComponent={
            list.failed ? (side === 'sent' ? <LoadFailed onRetry={list.retry} /> : null) // 받은 것을 못 읽었다는 말은 맨 위에 있다
              : !rows || sorting ? <SkeletonBlock lines={3} />
              : top.waiting.length > 0 ? null
              : <Text style={styles.none}>{side === 'received' ? '받은 칭찬이 여기에 쌓여요' : `${partner.name}에게 넣은 칭찬이 여기에 쌓여요`}</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.item} testID={`compliment-${item.id}`}>
              <Text style={styles.text}>{item.text}</Text>
              <Text style={styles.when}>{[when(item), side === 'sent' && item.readAt && '읽음'].filter(Boolean).join(' · ')}</Text>
            </View>
          )}
        />
        <Composer
          testID="compliment" value={text} onChange={setText} onSubmit={put} placeholder={`${partner.name}에게 칭찬 넣기`} submitLabel="칭찬 넣기" maxLength={COMPLIMENT_MAX}
          busy={send.busy} failed={send.failed ? '넣지 못했어요. 다시 눌러 주세요' : null}
          above={lists.sent.data?.length === 0 ? <Text style={styles.notice} testID="notice">넣으면 꺼낼 수 없어요</Text> : undefined}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function TextButton({ label, icon, onPress, disabled = false, styles, testID }: { label: string; icon?: ReactNode; onPress: () => void; disabled?: boolean; styles: Styles; testID: string }) {
  return (
    <Pressable testID={testID} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
      {icon}
      <Text style={styles.moreText}>{label}</Text>
    </Pressable>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:   { flex: 1, backgroundColor: colors.bg.base },
  fill:     { flex: 1 },
  list:     { paddingHorizontal: space[5], paddingBottom: space[6] },
  header:   { paddingTop: space[2] },
  top:      { backgroundColor: colors.bg.subtle, borderRadius: radius.xl, paddingHorizontal: space[5], paddingTop: space[5], paddingBottom: space[2] },
  topBody:  { gap: space[2], paddingBottom: space[2] },
  by:       { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  dot:      { width: size.dot, height: size.dot, borderRadius: radius.pill, backgroundColor: colors.accent.primary },
  byText:   { ...typography.caption, color: colors.text.muted },
  new:      { color: colors.accent.ink },
  big:      { ...typography.title3, color: colors.text.primary },
  empty:    { ...typography.body, color: colors.text.secondary, paddingBottom: space[3] },
  more:     { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: size.touch, alignSelf: 'flex-start' },
  moreText: { ...typography.caption, color: colors.text.secondary },
  pressed:  { opacity: 0.6 },
  failed:   { ...typography.caption, color: colors.status.danger, paddingBottom: space[3] },
  tabs:     { flexDirection: 'row', paddingTop: space[6], paddingBottom: space[2] },
  none:     { ...typography.body, color: colors.text.secondary, paddingVertical: space[4] },
  item:     { paddingVertical: space[4], gap: space[1], borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  text:     { ...typography.body, color: colors.text.primary },
  when:     { ...typography.label, fontFamily: typography.body.fontFamily, fontWeight: typography.body.fontWeight, color: colors.text.muted },
  notice:   { ...typography.caption, color: colors.text.muted },
});
