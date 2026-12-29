import { router } from 'expo-router';
import { AlignLeft, Bookmark, Check, ExternalLink, Gift, Link2, Plus, Undo2, Wallet } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Linking, StyleSheet, View } from 'react-native';

import { keepPhoto } from '../../components/form/PhotoSlot';
import { RecordActions } from '../../components/records/RecordActions';
import { RecordForm } from '../../components/records/RecordForm';
import { RecordPhoto } from '../../components/records/RecordPhoto';
import { useRecordSheet } from '../../components/records/useRecordSheet';
import { useSubmit } from '../../components/useSubmit';
import { useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { showAlert } from '../../core/utils/alert';
import { addDaysYMD, daysBetween, getAnniversaryMarkers, toKSTYMD } from '../../core/utils/date';
import { iGa } from '../../core/utils/josa';
import { useTodayKST } from '../../core/utils/useToday';
import { EmptyState } from '../../design-system/EmptyState';
import { haptic } from '../../design-system/haptics';
import { IconButton } from '../../design-system/IconButton';
import { LoadFailed, SaveFailed } from '../../design-system/LoadFailed';
import { Picture } from '../../design-system/Picture';
import { Row } from '../../design-system/Row';
import { SafeArea } from '../../design-system/SafeArea';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { SectionHeader } from '../../design-system/SectionHeader';
import { Segment } from '../../design-system/Segment';
import { Sheet } from '../../design-system/Sheet';
import { SheetAction } from '../../design-system/SheetAction';
import { SkeletonBlock } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, size, space, typography } from '../../design-system/tokens';
import { deleteWish, newWishId, saveWish, setHold, setReceived, subscribeHolds, subscribeWishes, Wish, wishSchema } from './index';

type Whose = 'partner' | 'me';
const NONE: string[] = [];
const openLink = (link: string) => { Linking.openURL(link).catch(() => showAlert('링크를 열지 못했어요')); };

/** '11월에 받음'. 올해가 아니면 연도를 붙이고, 언제인지 모르면 '받음' */
const receivedText = ({ receivedAt }: Wish, today: string) => {
  if (!receivedAt) return '받음';
  const [year, month] = toKSTYMD(receivedAt).split('-');
  return `${year === today.slice(0, 4) ? '' : `${year}년 `}${Number(month)}월에 받음`;
};

/** '1주년까지 18일'. 사귄 날을 정하지 않았으면 null */
function untilNext(since: string | null, today: string): string | null {
  const next = since && getAnniversaryMarkers(since, today, addDaysYMD(today, 366)).sort((a, b) => a.dateString.localeCompare(b.dateString))[0];
  if (!next) return null;
  const days = daysBetween(today, next.dateString);
  return days === 0 ? `오늘은 ${next.label}이에요` : `${next.label}까지 ${days}일`;
}

/** 선물 위시리스트. 상대 목록에서는 몰래 찜하고, 내 목록에서는 받은 것을 표시한다. */
export default function GiftWishlistScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const today = useTodayKST();
  const { me, partner, couple, since } = useMembers();
  const [whose, setWhose] = useState<Whose>('partner');
  const live = useLive<Wish[]>(coupleId && `wishes:${coupleId}`, (next, fail) => subscribeWishes(coupleId!, next, fail));
  const wishes = live.data;
  const holding = useLive<string[]>(coupleId && me.uid ? `holds:${coupleId}:${me.uid}` : null, (next, fail) => subscribeHolds(coupleId!, me.uid, next, fail));
  // 상대가 지운 위시의 찜은 여기서 빠진다.
  const held = useMemo(() => (holding.data ?? NONE).filter(id => wishes?.some(w => w.id === id)), [holding.data, wishes]);
  const { mode, id, view, add, edit, close, onForm, sheet } = useRecordSheet(wishes?.map(w => w.id));
  const shown = wishes?.find(w => w.id === id);
  const hold = useSubmit('wish-hold', { quiet: true });
  const [asked, setAsked] = useState<{ id: string; on: boolean } | null>(null);
  /** 누르면 찜하게 되는지. 저장하지 못했다고 한 뒤에는 뒤집지 않고 하려던 대로 다시 한다. 놓아 준 저장이 나중에 닿을 수 있기 때문이다. */
  const willHold = (wish: Wish) => (hold.failed && asked?.id === wish.id ? asked.on : !held.includes(wish.id));
  const toggleHold = (wish: Wish) => {
    const on = willHold(wish);
    haptic.select(); setAsked({ id: wish.id, on });
    void hold.submit(() => setHold(coupleId!, me.uid, held, wish.id, on));
  };

  const list = wishes?.filter(w => (whose === 'me' ? w.addedBy === me.uid : w.addedBy !== me.uid));
  const wanted = list?.filter(w => !w.received) ?? [];
  const got = list?.filter(w => w.received) ?? [];
  const rows: (Wish | 'got')[] = got.length > 0 ? [...wanted, 'got', ...got] : wanted;
  const next = untilNext(couple?.anniversaryDate ? since : null, today);

  return (
    <SafeArea testID="screen-gift-wishlist" style={styles.screen} edges={['top']}>
      <ScreenHeader title="선물 위시리스트" onBack={() => router.back()} right={wishes && <IconButton icon={Plus} label="갖고 싶은 것 적기" onPress={() => { setWhose('me'); add(); }} testID="btn-add" />} />
      <View style={styles.top}>
        <Segment testID="whose" value={whose} onChange={setWhose} options={[{ id: 'partner', label: partner.name, name: `${partner.name}의 목록` }, { id: 'me', label: me.name, name: '내 목록' }]} />
        {whose === 'partner' && next && <Text style={styles.next} testID="next-day">{next}</Text>}
      </View>
      {live.failed ? <View style={styles.pad}><LoadFailed onRetry={live.retry} /></View>
        : !wishes ? <View style={styles.pad}><SkeletonBlock lines={5} /></View>
        : (
          <FlatList
            data={rows} keyExtractor={row => (row === 'got' ? row : row.id)} contentContainerStyle={styles.pad}
            ListHeaderComponent={hold.failed ? <SaveFailed /> : null}
            ListEmptyComponent={whose === 'partner' ? <EmptyState title={`${iGa(partner.name)} 아직 적은 게 없어요`} inset={false} />
              : <EmptyState title={`갖고 싶은 걸 적어 두면 ${iGa(partner.name)} 볼 수 있어요`} action={{ label: '적어 두기', onPress: () => add() }} inset={false} />}
            renderItem={({ item, index }) => {
              if (item === 'got') return <View style={styles.got}><SectionHeader title="받은 것" /></View>;
              const kept = whose === 'partner' && held.includes(item.id);
              const sub = item.received ? receivedText(item, today) : kept ? `찜해 둠 · ${partner.name}에게는 안 보여요`
                : [item.priceRange, item.link && '링크 있음'].filter(Boolean).join(' · ') || item.memo;
              return (
                <View style={[styles.wish, index !== rows.length - 1 && rows[index + 1] !== 'got' && styles.line]}>
                  <View style={styles.grow}>
                    <Row
                      testID={`wish-${item.id}`} title={item.name} {...(sub ? { sub } : {})} dim={item.received} onPress={() => view(item.id)} last
                      left={item.thumb ? <Picture source={{ uri: item.thumb }} style={styles.thumb} /> : <View style={[styles.thumb, styles.none]}><Gift size={size.icon.md} color={colors.text.muted} strokeWidth={1.8} /></View>}
                    />
                  </View>
                  {whose === 'partner' && !item.received && (
                    <IconButton icon={Bookmark} filled={kept} label={`${item.name} ${willHold(item) ? '찜하기' : '찜 풀기'}`} onPress={() => toggleHold(item)} disabled={holding.data === undefined || hold.busy} color={kept ? colors.text.primary : colors.text.muted} testID={`hold-${item.id}`} />
                  )}
                </View>
              );
            }}
          />
        )}

      <Sheet {...sheet} testID="sheet-wish">
        {mode === 'form' ? <WishForm key={id ?? 'new'} wish={shown} onSaved={close} onForm={onForm} /> : shown && (
          <>
            {shown.photoUrl && <RecordPhoto photo={{ id: shown.id, source: shown.photoUrl, thumb: shown.thumb, by: shown.addedBy }} />}
            <View>
              <Text style={styles.heading} accessibilityRole="header">{shown.name}</Text>
              <Text style={styles.price}>{[shown.priceRange, shown.received && receivedText(shown, today)].filter(Boolean).join(' · ')}</Text>
            </View>
            {shown.memo && <Text style={styles.memo}>{shown.memo}</Text>}
            <View>
              {shown.link && <SheetAction icon={ExternalLink} label="링크 열기" onPress={() => openLink(shown.link!)} testID="btn-link" />}
              {shown.addedBy === me.uid ? (
                <>
                  <ReceivedAction wish={shown} onDone={close} />
                  <RecordActions question="이 위시를 지울까요?" {...(shown.photoUrl ? { note: '사진도 함께 지워져요' } : {})} onEdit={edit} onDelete={() => deleteWish(shown.id)} onDeleted={close} />
                </>
              ) : !shown.received && (
                <SheetAction
                  icon={Bookmark} label={willHold(shown) ? `찜하기 (${partner.name}에게는 안 보여요)` : '찜 풀기'} testID="btn-hold"
                  onPress={() => toggleHold(shown)} disabled={holding.data === undefined} busy={hold.busy}
                />
              )}
              {hold.failed && <SaveFailed />}
            </View>
          </>
        )}
      </Sheet>
    </SafeArea>
  );
}

/** 내 목록에서 받았다고 표시하거나 되돌린다. 서버가 받아 주지 않으면 원래대로 돌아가고 시트는 남는다. */
function ReceivedAction({ wish, onDone }: { wish: Wish; onDone: () => void }) {
  const { submit, busy, failed } = useSubmit('wish-received');
  // 저장하는 동안 목록은 먼저 바뀌지만 버튼의 말은 끝날 때까지 그대로 둔다. 저장하지 못했을 때도 두어, 다시 누르면 하려던 대로 다시 저장한다.
  const [was, setWas] = useState(wish.received);
  if (!busy && !failed && was !== wish.received) setWas(wish.received);
  return (
    <>
      <SheetAction
        icon={was ? Undo2 : Check} label={was ? '아직 못 받았어요' : '받았어요'} busy={busy} testID="btn-received"
        onPress={() => { void submit(() => setReceived(wish.id, !was), onDone); }}
      />
      {failed && <SaveFailed />}
    </>
  );
}

function WishForm({ wish, onSaved, onForm }: { wish: Wish | undefined; onSaved: () => void; onForm: (state: { dirty: boolean; busy: boolean }) => void }) {
  const coupleId = useAuthStore(s => s.coupleId);
  const { me } = useMembers();
  const [{ id, editing }] = useState(() => ({ id: wish?.id ?? newWishId(), editing: wish !== undefined }));
  return (
    <RecordForm
      heading={editing ? '고치기' : '갖고 싶은 것 적기'} schema={wishSchema} onSaved={onSaved} onForm={onForm}
      initial={{ name: wish?.name ?? '', priceRange: wish?.priceRange ?? '', link: wish?.link ?? '', memo: wish?.memo ?? '' }}
      title={{ name: 'name', label: '이름', placeholder: '무엇을 갖고 싶어요?', maxLength: 60 }} photo={keepPhoto(wish)}
      lines={[
        { name: 'priceRange', icon: Wallet, label: '가격대', maxLength: 30 },
        { name: 'link', icon: Link2, label: '링크', keyboardType: 'url' },
        { name: 'memo', icon: AlignLeft, label: '메모', placeholder: '메모 (색, 크기)', maxLength: 100, multiline: true },
      ]}
      required={['name']}
      onSave={(values, photo, changed) => saveWish(coupleId!, me.uid, id, values, photo, editing ? changed : null)}
    />
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:  { flex: 1, backgroundColor: colors.bg.base },
  top:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3], paddingHorizontal: space[5], paddingVertical: space[2] },
  next:    { ...typography.caption, color: colors.text.secondary },
  pad:     { paddingHorizontal: space[5], paddingBottom: space[12] },
  wish:    { flexDirection: 'row', alignItems: 'center' },
  line:    { borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  grow:    { flex: 1 },
  thumb:   { width: size.thumb, height: size.thumb, borderRadius: radius.md, backgroundColor: colors.bg.subtle },
  none:    { alignItems: 'center', justifyContent: 'center' },
  got:     { paddingTop: space[8] },
  heading: { ...typography.title2, color: colors.text.primary },
  price:   { ...typography.caption, color: colors.text.muted },
  memo:    { ...typography.body, color: colors.text.primary },
});
