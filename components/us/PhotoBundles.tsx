import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { AlbumEntry, countAlbum, subscribeAlbum } from '../../core/album';
import { backfillAlbum } from '../../core/album/backfill';
import { Bundle, getPastBundles } from '../../core/album/bundles';
import { Period, thisWeek } from '../../core/album/periods';
import { useLive } from '../../core/firestore-hooks';
import { steadily } from '../../core/utils/firestore';
import { useBackOnline } from '../../core/utils/useOffline';
import { LoadFailed } from '../../design-system/LoadFailed';
import { Skeleton } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, scrim, size, space, typography, white } from '../../design-system/tokens';
import { AlbumThumb } from './AlbumThumb';

/** 이번 주에 크게 보여 주는 장수. 넘치면 "+N" */
const SHOWN = 3;
const PAST_PER_PAGE = 6;
const openPeriod = (period: Period) => router.push({ pathname: '/album/[period]', params: { period: period.id } });

/** 주마다 모이는 사진. 이번 주는 크게, 지난 묶음은 아래에 한 줄로. */
export function PhotoBundles({ coupleId, today }: { coupleId: string; today: string }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const week = useMemo(() => thisWeek(today), [today]);
  const live = useLive<AlbumEntry[]>(`album:${coupleId}:${week.id}`, (next, fail) => subscribeAlbum(coupleId, week, SHOWN, next, fail));
  const recent = live.data ?? [];
  const [total, setTotal] = useState(0);
  const [past, setPast] = useState<{ bundles: Bundle[]; next: string | null } | null>(null);
  const [pastFailed, setPastFailed] = useState(false);
  const [filled, setFilled] = useState(0);

  // 석 장이 찼을 때만 몇 장이 더 있는지 센다. 보이는 석 장 밖에서 늘고 준 것은 구독에 오지 않으므로 탭에 돌아올 때마다 다시 센다.
  const full = recent.length === SHOWN;
  const count = useCallback(() => {
    if (!full) return;
    let alive = true;
    steadily(() => countAlbum(coupleId, week)).then(n => { if (alive) setTotal(n); }).catch(() => {});
    return () => { alive = false; };
  }, [coupleId, week, full, live.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(count);
  useBackOnline(count);

  // 사진 목록이 생기기 전에 올린 사진을 한 번 채운 뒤 다시 읽는다.
  useEffect(() => {
    backfillAlbum(coupleId).then(added => { if (added > 0) setFilled(n => n + 1); }).catch(error => console.warn('[album] 지난 사진을 채우지 못했어요', error));
  }, [coupleId]);

  const loadPast = useCallback(() => {
    let alive = true;
    steadily(() => getPastBundles(coupleId, today, PAST_PER_PAGE))
      .then(result => { if (alive) { setPast(result); setPastFailed(false); } })
      .catch(error => { console.warn('[album] 지난 묶음을 읽지 못했어요', error); if (alive) setPastFailed(true); });
    return () => { alive = false; };
  }, [coupleId, today, filled]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(loadPast);
  useBackOnline(loadPast);

  const loadMore = async () => {
    if (!past?.next) return;
    const cursor = past.next;
    setPast(prev => prev && { ...prev, next: null }); // 읽는 동안 다시 부르지 않게 한다
    try {
      const more = await steadily(() => getPastBundles(coupleId, today, PAST_PER_PAGE, cursor));
      setPast(prev => prev && { bundles: [...prev.bundles, ...more.bundles], next: more.next });
    } catch { setPast(prev => prev && { ...prev, next: cursor }); }
  };

  if (live.failed) return <LoadFailed onRetry={live.retry} testID="album-failed" />;
  if (live.data === undefined || (recent.length === 0 && past === null && !pastFailed)) return <Skeleton style={styles.skeleton} />;
  if (recent.length === 0 && past?.bundles.length === 0) {
    return (
      <View style={styles.none} testID="album-none">
        <View style={styles.week}>
          <View style={[styles.big, styles.dashed]} />
          <View style={styles.side}><View style={[styles.small, styles.dashed]} /><View style={[styles.small, styles.dashed]} /></View>
        </View>
        <Text style={styles.noneText}>사진을 올리면 주마다 여기 모여요</Text>
      </View>
    );
  }

  const extra = full ? total - SHOWN : 0;
  return (
    <View style={styles.wrap}>
      {recent.length > 0 && (
        <Pressable testID="album-week" onPress={() => openPeriod(week)} accessibilityRole="button" accessibilityLabel={`이번 주 사진 ${Math.max(total, recent.length)}장`}>
          <Text style={styles.label}>이번 주</Text>
          <View style={styles.week}>
            <AlbumThumb entry={recent[0]!} style={styles.big} />
            {recent.length > 1 && (
              <View style={styles.side}>
                <AlbumThumb entry={recent[1]!} style={styles.small} />
                {recent[2] ? (
                  <View style={styles.small}>
                    <AlbumThumb entry={recent[2]} style={StyleSheet.absoluteFill} />
                    {extra > 0 && <View style={styles.more}><Text tight style={styles.moreText} testID="album-more">+{extra}</Text></View>}
                  </View>
                ) : <View style={styles.small} />}
              </View>
            )}
          </View>
        </Pressable>
      )}
      {pastFailed && !past ? <LoadFailed onRetry={() => { loadPast(); }} testID="past-failed" /> : past && past.bundles.length > 0 && (
        <FlatList
          testID="album-past" horizontal data={past.bundles} keyExtractor={b => b.period.id} showsHorizontalScrollIndicator={false}
          style={styles.pastList} contentContainerStyle={styles.past} onEndReached={() => { void loadMore(); }}
          renderItem={({ item }) => (
            <Pressable onPress={() => openPeriod(item.period)} accessibilityRole="button" accessibilityLabel={`${item.period.label} 사진`} testID={`album-${item.period.id}`}>
              <AlbumThumb entry={item.cover} style={styles.pastPhoto} />
              <Text tight style={styles.pastLabel}>{item.period.label}</Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const PAST = size.thumb * 2 + space[4];

const makeStyles = (colors: Colors) => StyleSheet.create({
  wrap:      { gap: space[4] },
  skeleton:  { height: size.cover, borderRadius: radius.lg },
  label:     { ...typography.label, color: colors.text.secondary, paddingBottom: space[2] },
  week:      { flexDirection: 'row', gap: space[1], height: size.cover },
  big:       { flex: 2, borderRadius: radius.lg },
  side:      { flex: 1, gap: space[1] },
  small:     { flex: 1, borderRadius: radius.lg, overflow: 'hidden' },
  dashed:    { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border.strong },
  more:      { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: scrim.soft },
  moreText:  { ...typography.title3, color: white },
  none:      { gap: space[3] },
  noneText:  { ...typography.caption, color: colors.text.muted, textAlign: 'center' },
  pastList:  { marginHorizontal: -space[5] },
  past:      { paddingHorizontal: space[5], gap: space[2] },
  pastPhoto: { width: PAST, height: PAST, borderRadius: radius.lg },
  pastLabel: { ...typography.tiny, color: colors.text.secondary, paddingTop: space[1] },
});
