import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { LargePhoto } from '../../components/LargePhoto';
import { RecordActions } from '../../components/records/RecordActions';
import { RecordBy } from '../../components/records/RecordBy';
import { RecordPhoto } from '../../components/records/RecordPhoto';
import { useRecordSheet } from '../../components/records/useRecordSheet';
import { useGrowing } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { formatDayLong } from '../../core/utils/date';
import { iGa } from '../../core/utils/josa';
import { useTodayKST } from '../../core/utils/useToday';
import { Button } from '../../design-system/Button';
import { IconButton } from '../../design-system/IconButton';
import { LoadFailed } from '../../design-system/LoadFailed';
import { Picture } from '../../design-system/Picture';
import { SafeArea } from '../../design-system/SafeArea';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { Sheet } from '../../design-system/Sheet';
import { SkeletonBlock } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, size, space, typography } from '../../design-system/tokens';
import { dayOfUs, deleteMoment, FirstMoment, subscribeMoments } from './index';
import { MomentDraft, MomentForm } from './MomentForm';

const STEP = 40;
const FIRST = '처음 만난 날';
const yearOf = (ymd: string) => ymd.slice(0, 4);

/** 처음 한 것들. 새것이 위에 오는 연표로 그린다. */
export default function FirstMomentsScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const today = useTodayKST();
  const { me, couple, since } = useMembers();
  const base = couple?.anniversaryDate ? since : null;
  const list = useGrowing<FirstMoment>(coupleId && `moments:${coupleId}`, STEP, (count, next, fail) => subscribeMoments(coupleId!, count, next, fail));
  const items = list.data;
  const { mode, id, prefill, view, add, edit, close, onForm, sheet } = useRecordSheet<MomentDraft>(items?.map(m => m.id));
  const shown = items?.find(m => m.id === id);
  /** 크게 보여 줄 사진 하나: 사진이 있는 것 가운데 가장 최근 것 */
  const large = items?.find(m => m.photoUrl)?.id;
  const when = (date: string, from: string) => [formatDayLong(date, from), dayOfUs(date, base)].filter(Boolean).join(' · ');

  return (
    <SafeArea testID="screen-first-moments" style={styles.screen} edges={['top']}>
      <ScreenHeader title="처음 한 것들" onBack={() => router.back()} right={items && <IconButton icon={Plus} label="처음 남기기" onPress={() => add()} testID="btn-add" />} />
      {list.failed ? <View style={styles.pad}><LoadFailed onRetry={list.retry} /></View>
        : !items ? <View style={styles.pad}><SkeletonBlock lines={5} /></View>
        : (
          <FlatList
            data={items} keyExtractor={m => m.id} contentContainerStyle={styles.list} onEndReached={list.loadMore} onEndReachedThreshold={0.5}
            renderItem={({ item, index }) => {
              const year = yearOf(item.date);
              return (
                <Moment
                  moment={item} when={when(item.date, item.date)} large={item.id === large} onPress={() => view(item.id)} styles={styles}
                  year={year !== yearOf(items[index - 1]?.date ?? today) ? year : null} first={index === 0} last={index === items.length - 1 && !list.more}
                />
              );
            }}
            ListEmptyComponent={
              <View style={styles.item} testID="first-dot">
                <View style={[styles.dot, styles.hollow]} />
                <Text style={[styles.title, styles.quiet]}>{FIRST}</Text>
                {base && <Text style={styles.when}>{formatDayLong(base, today)}</Text>}
                <View style={styles.start}><Button label="여기서부터 적어 볼까요" size="sm" variant="secondary" onPress={() => add({ title: FIRST, date: base ?? today })} testID="btn-start" /></View>
              </View>
            }
          />
        )}

      <Sheet {...sheet} testID="sheet-moment">
        {mode === 'form' ? <MomentForm key={id ?? 'new'} moment={shown} draft={prefill} onSaved={close} onForm={onForm} /> : shown && (
          <>
            {shown.photoUrl && <RecordPhoto photo={{ id: shown.id, source: shown.photoUrl, thumb: shown.thumb }} />}
            <View style={styles.texts}>
              <Text style={styles.heading} accessibilityRole="header">{shown.title}</Text>
              <Text style={styles.when}>{when(shown.date, today)}</Text>
            </View>
            {shown.memo && <Text style={styles.memo}>{shown.memo}</Text>}
            <RecordBy uid={shown.addedBy} say={name => `${iGa(name)} 적었어요`} />
            <View>
              <RecordActions
                question="이 기록을 지울까요?" {...(shown.photoUrl ? { note: '사진도 함께 지워져요' } : {})}
                onEdit={edit} onDelete={shown.addedBy === me.uid ? () => deleteMoment(shown.id) : undefined} onDeleted={close}
              />
            </View>
          </>
        )}
      </Sheet>
    </SafeArea>
  );
}

interface MomentProps { moment: FirstMoment; when: string; large: boolean; year: string | null; first: boolean; last: boolean; onPress: () => void; styles: Styles }

function Moment({ moment, when, large, year, first, last, onPress, styles }: MomentProps) {
  const width = useWindowDimensions().width - space[5] * 2 - RAIL;
  const wide = { width, height: Math.round((width * 9) / 16), borderRadius: radius.lg };
  return (
    <View>
      {year && <View style={styles.yearRow}>{!first && <View style={styles.rail} />}<Text style={styles.year} accessibilityRole="header">{year}년</Text></View>}
      <Pressable testID={`moment-${moment.id}`} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${moment.title}, ${when}`} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
        {(!first || !!year) && <View style={[styles.rail, styles.above]} />}
        {!last && <View style={[styles.rail, styles.below]} />}
        <View style={styles.dot} />
        <View style={styles.line}>
          <View style={styles.texts}>
            <Text style={styles.title}>{moment.title}</Text>
            <Text style={styles.when}>{when}</Text>
          </View>
          {moment.photoUrl && !large && (moment.thumb ? <Picture source={{ uri: moment.thumb }} style={styles.thumb} testID={`thumb-${moment.id}`} /> : <LargePhoto source={moment.photoUrl} style={styles.thumb} />)}
        </View>
        {moment.memo && <Text style={styles.memo} numberOfLines={2}>{moment.memo}</Text>}
        {large && <LargePhoto source={moment.photoUrl} thumb={moment.thumb} style={wide} />}
      </Pressable>
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;
const RAIL = space[8];
const DOT = space[2] + 1;
/** 점의 가운데: 줄의 위 여백 + 제목 한 줄의 반 */
const DOT_Y = space[3] + typography.bodyBold.lineHeight / 2;

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:  { flex: 1, backgroundColor: colors.bg.base },
  pad:     { paddingHorizontal: space[5], paddingTop: space[3] },
  list:    { paddingHorizontal: space[5], paddingTop: space[2], paddingBottom: space[12] },
  item:    { paddingLeft: RAIL, paddingVertical: space[3], gap: space[2] },
  pressed: { opacity: 0.6 },
  rail:    { position: 'absolute', left: (DOT - hairline) / 2, top: 0, bottom: 0, width: hairline * 2, backgroundColor: colors.border.strong },
  above:   { bottom: 'auto', height: DOT_Y },
  below:   { top: DOT_Y },
  dot:     { position: 'absolute', left: 0, top: DOT_Y - DOT / 2, width: DOT, height: DOT, borderRadius: radius.pill, backgroundColor: colors.text.primary },
  hollow:  { backgroundColor: colors.bg.base, borderWidth: 1.5, borderColor: colors.text.muted },
  yearRow: { paddingLeft: RAIL, paddingTop: space[4], paddingBottom: space[1] },
  year:    { ...typography.label, color: colors.text.muted },
  line:    { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  texts:   { flexShrink: 1, flexGrow: 1 },
  title:   { ...typography.bodyBold, color: colors.text.primary },
  quiet:   { color: colors.text.secondary },
  when:    { ...typography.caption, color: colors.text.muted },
  memo:    { ...typography.body, color: colors.text.secondary },
  thumb:   { width: size.thumb, height: size.thumb, borderRadius: radius.md, backgroundColor: colors.bg.subtle },
  start:   { alignSelf: 'flex-start', paddingTop: space[2] },
  heading: { ...typography.title2, color: colors.text.primary },
});
