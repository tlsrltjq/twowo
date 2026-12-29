import * as Clipboard from 'expo-clipboard';
import { ArrowDown, Camera } from 'lucide-react-native';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Keyboard, NativeScrollEvent, NativeSyntheticEvent, Pressable, StyleSheet, View } from 'react-native';

import { PhotoViewer, ViewerPhoto } from '../../components/PhotoViewer';
import { useNote } from '../../components/useNote';
import { useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { choosePhotos, PickedPhoto } from '../../core/photos/pick';
import { useAuthStore } from '../../core/stores/auth.store';
import { useOffline } from '../../core/utils/useOffline';
import { useTodayKST } from '../../core/utils/useToday';
import { AboveKeyboard } from '../../design-system/AboveKeyboard';
import { Avatar } from '../../design-system/Avatar';
import { Composer } from '../../design-system/Composer';
import { haptic } from '../../design-system/haptics';
import { IconButton } from '../../design-system/IconButton';
import { LoadFailed } from '../../design-system/LoadFailed';
import { OfflineStrip } from '../../design-system/OfflineStrip';
import { SafeArea } from '../../design-system/SafeArea';
import { Skeleton } from '../../design-system/Skeleton';
import { Spinner } from '../../design-system/Spinner';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, shadow, size, space, typography } from '../../design-system/tokens';
import { Message, pinMessage, subscribeMessage, subscribeReadUpTo, TEXT_MAX } from './index';
import { MessageRow, OutgoingRow } from './MessageRow';
import { MessageSheet } from './MessageSheet';
import { PinnedLine } from './PinnedLine';
import { buildRows, ChatRow } from './rows';
import { useChatMessages } from './useChatMessages';
import { Outgoing, useOutbox } from './useOutbox';

/** 한 번에 고를 수 있는 사진 */
const PHOTOS_AT_ONCE = 10;
/** 이만큼 올려 보고 있으면 맨 아래에 있지 않은 것으로 본다 */
const AWAY = 120;
/** 얼마나 올라가 있든 (네이티브가 int 로 받아 더 큰 수는 쓸 수 없다) */
const ANYWHERE = 1_000_000;
/** 목록이 맨 아래로 내려가는 데 0.3초쯤 걸린다. 느린 폰까지 넉넉하게 */
const GLIDE_MS = 600;
const LIT_MS = 1600;

type Item = { key: string; row: ChatRow } | { key: string; outgoing: Outgoing; first: boolean; last: boolean };

/** 두 사람의 대화. status 는 머리말의 오늘 한 줄로, 다른 기능의 값이라 탭 화면이 넘겨준다. */
export default function ChatScreen({ status = null }: { status?: string | null }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const uid = useAuthStore(s => s.user?.uid ?? null);
  const coupleId = useAuthStore(s => s.coupleId);
  const { me, partner, couple, loading: membersLoading } = useMembers();
  const offline = useOffline();
  const today = useTodayKST();

  const chat = useChatMessages(coupleId);
  const { items: outgoing, sendText, sendPhotos, resend, drop } = useOutbox(coupleId, uid, chat.messages);
  const readUpTo = useLive<Date | null>(coupleId && partner.uid ? `chat:${coupleId}:read:${partner.uid}` : null, (next, fail) => subscribeReadUpTo(coupleId!, partner.uid, next, fail)).data ?? null;
  const pinnedId = couple?.pinnedMessageId ?? null;
  const pinned = useLive<Message | null>(coupleId && pinnedId ? `chat:${coupleId}:pinned:${pinnedId}` : null, (next, fail) => subscribeMessage(coupleId!, pinnedId!, next, fail)).data ?? null;

  const rows = useMemo(() => buildRows(chat.messages, { me: uid ?? '', today, readUpTo, whole: !chat.hasMore }), [chat.messages, chat.hasMore, uid, today, readUpTo]);
  const data = useMemo<Item[]>(() => [
    // 같은 상태로 이어진 사진은 한 묶음이다(최신순이라 다음 칸이 더 앞의 것)
    ...outgoing.map((o, i) => ({ key: o.id, outgoing: o, first: outgoing[i + 1]?.status !== o.status, last: outgoing[i - 1]?.status !== o.status })),
    ...rows.map(row => ({ key: row.message.id, row })),
  ], [outgoing, rows]);
  const photos = useMemo<ViewerPhoto[]>(() => chat.messages.filter(m => m.imageUrl)
    .map(m => ({ id: m.id, source: m.imageUrl!, thumb: m.thumb ?? null, by: m.senderId, at: m.createdAt })).reverse(), [chat.messages]);

  const list = useRef<FlatList<Item>>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ message: Message; whole: boolean } | null>(null);
  const [note, tell] = useNote();

  // ── 맨 아래에 있지 않을 때 ──
  const [away, setAway] = useState(false);
  const [fresh, setFresh] = useState(false);
  // 맨 아래로 내려가기 시작한 때. 새 줄이 끼어들면 목록은 그 높이만큼 밀렸다가 내려가는데,
  // 그동안은 위에 있어도 올려 보는 것이 아니다. 손으로 잡으면 거기서 끝난다.
  const glide = useRef(0);
  const onGrab = useCallback(() => { glide.current = 0; }, []);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { y } = e.nativeEvent.contentOffset;
    setAway(y > AWAY && Date.now() - glide.current >= GLIDE_MS);
    if (y <= AWAY) setFresh(false);
  }, []);
  const goDown = useCallback((animated: boolean) => {
    glide.current = Date.now();
    setAway(false);
    list.current?.scrollToOffset({ offset: 0, animated });
  }, []);
  const bottom = data[0]?.key;
  const lastBottom = useRef(bottom);
  useLayoutEffect(() => {
    if (bottom === lastBottom.current) return;
    lastBottom.current = bottom;
    if (!away) glide.current = Date.now();
  }, [bottom, away]);
  // 올려 보다가 보내면 그 말이 목록에 오른 뒤에 맨 아래로 바로 옮긴다. 맨 아래에 있었으면 목록이 스스로 내려간다.
  // 먼저 옮기거나 미끄러져 가면, 가는 사이에 끼어든 줄의 높이만큼 모자라게 멈춰 보낸 말이 반쯤 가려진다.
  const follow = useRef<string | null>(null);
  useEffect(() => {
    if (follow.current === null || !data.some(item => item.key === follow.current)) return;
    follow.current = null;
    if (away) goDown(false);
  }, [data, away, goDown]);
  const newest = chat.messages[0];
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!newest) return;
    if (seen.current !== null && seen.current !== newest.id && newest.senderId !== uid && away) setFresh(true);
    seen.current = newest.id;
  }, [newest, uid, away]);

  // ── 고정한 말로 가기 ──
  const [going, setGoing] = useState(false);
  const [target, setTarget] = useState<string | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const tries = useRef(0);
  const jump = useCallback((index: number, animated: boolean) => { glide.current = 0; list.current?.scrollToIndex({ index, viewPosition: 0.5, animated }); }, []);
  useEffect(() => {
    const index = target === null ? -1 : data.findIndex(item => item.key === target);
    if (index < 0) return;
    setTarget(null);
    setLit(target);
    tries.current = 8;
    jump(index, true);
  }, [target, data, jump]);
  // 아직 그려 보지 않은 자리는 높이를 몰라 바로 갈 수 없다. 어림잡아 옮긴 뒤 그려지면 다시 맞춘다.
  const onFar = useCallback(({ index, averageItemLength }: { index: number; averageItemLength: number }) => {
    list.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
    if (tries.current-- > 0) setTimeout(() => jump(index, false), 60);
  }, [jump]);
  useEffect(() => {
    if (lit === null) return;
    const timer = setTimeout(() => setLit(null), LIT_MS);
    return () => clearTimeout(timer);
  }, [lit]);
  const goToPinned = async (message: Message) => {
    setGoing(true);
    try {
      if (await chat.reach(message)) setTarget(message.id);
      else setMenu({ message, whole: true });
    } catch (error) {
      console.error('[chat] 고정한 말', error);
      tell('그 말까지 불러오지 못했어요');
    } finally { setGoing(false); }
  };

  // ── 말 하나에 하는 일 ──
  const openMenu = useCallback((message: Message) => { Keyboard.dismiss(); setMenu({ message, whole: false }); }, []);
  const failed = (what: string, text: string) => (error: unknown) => { console.error(`[chat] ${what}`, error); haptic.warning(); tell(text); };
  const act = (work: (message: Message) => void) => () => { const message = menu?.message; setMenu(null); if (message) work(message); };
  const heart = act(message => {
    haptic.light();
    chat.toggleHeart(message, uid!).catch(failed('하트', '하트를 저장하지 못했어요'));
  });
  const copy = act(message => { void Clipboard.setStringAsync(message.text).then(() => tell('복사했어요')); });
  const pin = act(message => { pinMessage(coupleId!, message.id === pinnedId ? null : message.id).catch(failed('고정', '고정을 바꾸지 못했어요')); });

  // ── 보내기 ──
  const say = useCallback((text: string) => { follow.current = sendText(text); }, [sendText]);
  const showPhotos = useCallback((picked: PickedPhoto[]) => { if (picked.length > 0) follow.current = sendPhotos(picked); }, [sendPhotos]);

  const renderItem = useCallback(({ item }: { item: Item }) => ('row' in item
    ? <MessageRow row={item.row} name={partner.name} offline={offline} lit={item.key === lit} onMenu={openMenu} onPhoto={setViewing} />
    : <OutgoingRow item={item.outgoing} first={item.first} last={item.last} onResend={resend} onDrop={drop} />
  ), [partner.name, offline, lit, openMenu, resend, drop]);

  return (
    <SafeArea testID="screen-chat" style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        {membersLoading ? <Skeleton width={size.avatar.md} height={size.avatar.md} style={styles.round} /> : <Avatar person={partner} />}
        <View style={styles.fill}>
          {membersLoading ? <Skeleton width="30%" /> : <Text style={styles.name} numberOfLines={1} accessibilityRole="header">{partner.name}</Text>}
          {status !== null && <Text style={styles.status} numberOfLines={1} testID="chat-status">{status}</Text>}
        </View>
      </View>
      <OfflineStrip />
      {pinned && <PinnedLine message={pinned} busy={going} onPress={() => { void goToPinned(pinned); }} onMenu={() => openMenu(pinned)} />}

      <AboveKeyboard style={styles.fill}>
        <View style={styles.fill}>
          {data.length > 0 ? (
            <FlatList
              ref={list} testID="chat-list" data={data} renderItem={renderItem} inverted
              contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
              onScroll={onScroll} scrollEventThrottle={32} onScrollBeginDrag={onGrab} onScrollToIndexFailed={onFar}
              // 올려 보는 동안 새 말이 와도 보던 자리를 지킨다. 맨 아래에 있었으면 새 말로 내려간다.
              // 사진이 잇달아 와서 다 내려가기 전에 또 밀려도, 얼마나 밀렸든 끝까지 내려간다.
              maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: away ? AWAY : ANYWHERE }}
              onEndReached={chat.loadOlder} onEndReachedThreshold={0.5}
              ListFooterComponent={chat.partial && offline ? <Text style={styles.partial} testID="chat-partial">인터넷에 연결되면 이전 대화를 불러올게요</Text>
                : chat.partial || chat.older === 'loading' ? <View style={styles.older}><Spinner /></View>
                : chat.older === 'failed' ? <LoadFailed message="이전 대화를 불러오지 못했어요" onRetry={chat.retryOlder} testID="older-failed" /> : null}
            />
          ) : chat.status === 'loading' ? <Waiting styles={styles} /> : (
            <View style={styles.center}>
              {chat.status === 'ready' && (
                <>
                  <Avatar person={partner} size="lg" />
                  <Text style={styles.empty} testID="chat-empty">{partner.name}에게 첫 마디를 건네 볼까요</Text>
                </>
              )}
              {chat.status === 'offline' && <Text style={styles.empty} testID="chat-offline">인터넷에 연결되면 대화를 불러올게요</Text>}
              {chat.status === 'error' && <LoadFailed message="대화를 불러오지 못했어요" onRetry={chat.retry} testID="chat-failed" />}
            </View>
          )}

          {away && (
            <Pressable testID="btn-latest" onPress={() => goDown(true)} accessibilityRole="button" accessibilityLabel={fresh ? '새 메시지 보기' : '맨 아래로'} style={[styles.latest, fresh ? styles.latestNew : styles.latestQuiet]}>
              {fresh && <Text style={styles.latestText}>새 메시지</Text>}
              <ArrowDown size={size.icon.sm} color={fresh ? colors.text.inverse : colors.text.primary} strokeWidth={2} />
            </Pressable>
          )}
          {note !== null && <View style={styles.note} pointerEvents="none"><Text style={styles.noteText} testID="chat-note">{note}</Text></View>}
        </View>
        <Say onText={say} onPhotos={showPhotos} />
      </AboveKeyboard>

      <MessageSheet
        message={menu?.message ?? null} whole={menu?.whole ?? false} from={menu?.message.senderId === uid ? me.name : partner.name} today={today}
        hearted={uid !== null && (menu?.message.hearts.includes(uid) ?? false)} pinned={menu !== null && menu.message.id === pinnedId}
        onClose={() => setMenu(null)} onHeart={heart} onCopy={copy} onPin={pin}
      />
      <PhotoViewer photos={photos} startId={viewing} onClose={() => setViewing(null)} total={chat.hasMore ? null : photos.length} />
    </SafeArea>
  );
}

/** 아래에 고정한 입력. 적는 동안 대화 목록까지 다시 그리지 않게 따로 둔다. */
function Say({ onText, onPhotos }: { onText: (text: string) => void; onPhotos: (picked: PickedPhoto[]) => void }) {
  const [text, setText] = useState('');
  // 다시 그려지기 전에 두 번 눌러도 한 번만 보낸다
  const draft = useRef('');
  const change = (next: string) => { draft.current = next; setText(next); };
  const send = () => {
    const said = draft.current.trim();
    if (said === '') return;
    change('');
    onText(said);
  };
  const pick = async () => { onPhotos(await choosePhotos(PHOTOS_AT_ONCE)); };
  return (
    <Composer
      testID="chat" value={text} onChange={change} onSubmit={send} placeholder="메시지" submitLabel="보내기" maxLength={TEXT_MAX} overTabs
      left={<IconButton icon={Camera} label="사진 보내기" onPress={() => { void pick(); }} testID="btn-chat-photo" />}
    />
  );
}

const GHOSTS: [width: `${number}%`, mine: boolean][] = [['52%', false], ['36%', false], ['44%', true], ['60%', false], ['30%', true]];

/** 첫 대화가 오기 전: 말풍선 모양의 회색 자리 */
function Waiting({ styles }: { styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.waiting} testID="chat-loading">
      {GHOSTS.map(([width, mine], i) => <Skeleton key={i} width={width} height={size.thumb} style={mine ? styles.ghostMine : styles.ghost} />)}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:      { flex: 1, backgroundColor: colors.bg.base },
  fill:        { flex: 1 },
  header:      { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: size.row, paddingHorizontal: space[5], paddingBottom: space[2], borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  round:       { borderRadius: radius.pill },
  name:        { ...typography.title3, color: colors.text.primary },
  status:      { ...typography.caption, color: colors.text.muted },
  list:        { paddingHorizontal: space[4], paddingVertical: space[2] },
  older:       { alignItems: 'center', paddingVertical: space[3] },
  partial:     { ...typography.caption, color: colors.text.muted, textAlign: 'center', paddingVertical: space[3] },
  center:      { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], paddingHorizontal: space[5] },
  empty:       { ...typography.body, color: colors.text.secondary, textAlign: 'center' },
  waiting:     { flex: 1, justifyContent: 'flex-end', gap: space[2], paddingHorizontal: space[4], paddingBottom: space[4] },
  ghost:       { borderRadius: radius.xl },
  ghostMine:   { borderRadius: radius.xl, alignSelf: 'flex-end' },
  latest:      { position: 'absolute', bottom: space[3], alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[1], minWidth: size.touch, height: size.touch, borderRadius: radius.pill, ...shadow.md },
  latestNew:   { backgroundColor: colors.accent.primary, paddingHorizontal: space[4] },
  latestQuiet: { backgroundColor: colors.bg.surface, borderWidth: hairline, borderColor: colors.border.strong },
  latestText:  { ...typography.caption, color: colors.text.inverse },
  // 내 말풍선과 헷갈리지 않게 위쪽에 밝은 색으로 둔다
  note:        { position: 'absolute', top: space[3], alignSelf: 'center', backgroundColor: colors.bg.surface, borderRadius: radius.pill, borderWidth: hairline, borderColor: colors.border.strong, paddingHorizontal: space[4], paddingVertical: space[2], ...shadow.md },
  noteText:    { ...typography.caption, color: colors.text.primary },
});
