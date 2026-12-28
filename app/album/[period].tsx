import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PhotoViewer } from '../../components/PhotoViewer';
import { AlbumThumb } from '../../components/us/AlbumThumb';
import { DELETE_BY_SOURCE } from '../../components/us/deleteAlbumPhoto';
import { AlbumCursor, AlbumEntry, countAlbum, getAlbumPage } from '../../core/album';
import { parsePeriod } from '../../core/album/periods';
import { usePages } from '../../core/firestore-hooks';
import { useAuthStore } from '../../core/stores/auth.store';
import { formatDayLong } from '../../core/utils/date';
import { steadily } from '../../core/utils/firestore';
import { useTodayKST } from '../../core/utils/useToday';
import { EmptyState } from '../../design-system/EmptyState';
import { LoadFailed } from '../../design-system/LoadFailed';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { Skeleton } from '../../design-system/Skeleton';
import { Spinner } from '../../design-system/Spinner';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, space, typography } from '../../design-system/tokens';

const PER_PAGE = 30;
const COLUMNS = 3;
const GAP = space[1];

/** 날짜마다 한 묶음, 묶음 안에서는 세 장씩 한 줄 */
function sectionsOf(entries: AlbumEntry[]): { date: string; data: AlbumEntry[][] }[] {
  const byDate = new Map<string, AlbumEntry[]>();
  for (const entry of entries) byDate.set(entry.date, [...(byDate.get(entry.date) ?? []), entry]);
  return [...byDate].map(([date, photos]) => ({
    date, data: Array.from({ length: Math.ceil(photos.length / COLUMNS) }, (_, i) => photos.slice(i * COLUMNS, (i + 1) * COLUMNS)),
  }));
}

/** 우리 탭에서 고른 한 주 또는 한 달의 사진을 날짜별로 */
export default function AlbumScreen() {
  const { period: id } = useLocalSearchParams<{ period: string }>();
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const coupleId = useAuthStore(s => s.coupleId);
  const today = useTodayKST();
  const period = useMemo(() => parsePeriod(id ?? '', today), [id, today]);
  const pages = usePages<AlbumEntry, AlbumCursor>(coupleId && period ? `album:${coupleId}:${period.id}` : null, async cursor => {
    const page = await getAlbumPage(coupleId!, period!, PER_PAGE, cursor);
    return { items: page.entries, next: page.cursor };
  });
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [viewing, setViewing] = useState<string | null>(null);
  const [counted, setCounted] = useState(0);
  const entries = useMemo(() => pages.items.filter(e => !removed.has(e.id)), [pages.items, removed]);
  const sections = useMemo(() => sectionsOf(entries), [entries]);
  const side = Math.floor((width - space[5] * 2 - GAP * (COLUMNS - 1)) / COLUMNS);
  const box = { width: side, height: side };

  // 나눠 읽으므로 전체 장수는 따로 센다. 세지 못하면 읽어 둔 장수로 보인다.
  useEffect(() => {
    if (!coupleId || !period) return;
    let alive = true;
    steadily(() => countAlbum(coupleId, period)).then(n => { if (alive) setCounted(n); }).catch(() => {});
    return () => { alive = false; };
  }, [coupleId, period]);

  const remove = async (photoId: string) => {
    const entry = entries.find(e => e.id === photoId);
    if (!entry) return;
    await DELETE_BY_SOURCE[entry.source](entry);
    setRemoved(prev => new Set(prev).add(photoId));
  };

  return (
    <SafeAreaView testID="screen-album" style={styles.screen} edges={['top']}>
      <ScreenHeader title={period?.label ?? '사진'} onBack={() => router.back()} />
      {pages.loading ? (
        <View style={styles.waiting}>{Array.from({ length: 9 }, (_, i) => <Skeleton key={i} width={side} height={side} />)}</View>
      ) : (
        <SectionList
          sections={sections} keyExtractor={row => row[0]!.id} contentContainerStyle={styles.body} stickySectionHeadersEnabled={false}
          onEndReached={pages.loadMore} onEndReachedThreshold={0.6}
          renderSectionHeader={({ section }) => <Text style={styles.date} accessibilityRole="header">{formatDayLong(section.date, today)}</Text>}
          renderItem={({ item: row }) => (
            <View style={styles.line}>
              {row.map(entry => (
                <Pressable key={entry.id} testID={`album-photo-${entry.id}`} onPress={() => setViewing(entry.id)} accessibilityRole="imagebutton" accessibilityLabel={`${formatDayLong(entry.date, today)} 사진`}>
                  <AlbumThumb entry={entry} style={[box, styles.photo]} />
                </Pressable>
              ))}
            </View>
          )}
          ListEmptyComponent={pages.failed ? null : <EmptyState title="이 기간에는 사진이 없어요" inset={false} />}
          ListFooterComponent={pages.failed ? <LoadFailed onRetry={pages.retry} /> : pages.more ? <Spinner /> : null}
        />
      )}
      <PhotoViewer
        photos={entries.map(e => ({ id: e.id, source: e.ref, thumb: e.thumb, by: e.by, at: e.createdAt }))} startId={viewing} onClose={() => setViewing(null)} total={counted - removed.size} onNearEnd={pages.loadMore}
        onDelete={photo => remove(photo.id)}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:  { flex: 1, backgroundColor: colors.bg.base },
  body:    { paddingHorizontal: space[5], paddingBottom: space[10] },
  waiting: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, paddingHorizontal: space[5], paddingTop: space[5] },
  date:    { ...typography.label, color: colors.text.secondary, paddingTop: space[5], paddingBottom: space[2] },
  line:    { flexDirection: 'row', gap: GAP, marginBottom: GAP },
  photo:   { borderRadius: radius.lg },
});
