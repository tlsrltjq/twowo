import { router } from 'expo-router';
import { AlignLeft, Clock, Link2, Music, Plus, UserRound } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Linking, StyleSheet, View } from 'react-native';

import { RecordActions } from '../../components/records/RecordActions';
import { RecordBy } from '../../components/records/RecordBy';
import { RecordForm } from '../../components/records/RecordForm';
import { useRecordSheet } from '../../components/records/useRecordSheet';
import { useGrowing } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { showAlert } from '../../core/utils/alert';
import { iGa } from '../../core/utils/josa';
import { Avatar } from '../../design-system/Avatar';
import { Button } from '../../design-system/Button';
import { EmptyState } from '../../design-system/EmptyState';
import { IconButton } from '../../design-system/IconButton';
import { LoadFailed } from '../../design-system/LoadFailed';
import { Row } from '../../design-system/Row';
import { SafeArea } from '../../design-system/SafeArea';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { Sheet } from '../../design-system/Sheet';
import { SkeletonBlock } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, size, space, typography } from '../../design-system/tokens';
import { countSongs, deleteSong, listenAt, newSongId, saveSong, Song, songSchema, subscribeSongs } from './index';

const STEP = 60;
const openSong = (song: Song) => { Linking.openURL(listenAt(song)).catch(() => showAlert('열지 못했어요')); };

/** 플레이리스트. 나중에 넣은 노래가 위에 오고, 맨 위의 노래만 메모를 펼쳐 둔다. */
export default function OurPlaylistScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const { me, partner } = useMembers();
  const list = useGrowing<Song>(coupleId && `songs:${coupleId}`, STEP, (count, next, fail) => subscribeSongs(coupleId!, count, next, fail), () => countSongs(coupleId!));
  const songs = list.data;
  const { mode, id, view, add, edit, close, onForm, sheet } = useRecordSheet(songs?.map(s => s.id));
  const shown = songs?.find(s => s.id === id);

  return (
    <SafeArea testID="screen-playlist" style={styles.screen} edges={['top']}>
      <ScreenHeader
        title="플레이리스트" {...(list.total ? { sub: `${list.total}곡` } : {})} onBack={() => router.back()}
        right={songs && <IconButton icon={Plus} label="노래 넣기" onPress={() => add()} testID="btn-add" />}
      />
      {list.failed ? <View style={styles.pad}><LoadFailed onRetry={list.retry} /></View>
        : !songs ? <View style={styles.pad}><SkeletonBlock lines={5} /></View>
        : (
          <FlatList
            data={songs} keyExtractor={s => s.id} contentContainerStyle={styles.list} onEndReached={list.loadMore} onEndReachedThreshold={0.5}
            ListEmptyComponent={<EmptyState title="같이 듣던 노래를 하나 적어 볼까요" action={{ label: '노래 넣기', onPress: () => add() }} inset={false} />}
            renderItem={({ item, index }) => {
              const who = [me, partner].find(m => m.uid === item.addedBy);
              const memo = index === 0 ? item.memo : null;
              const sub = [item.artist, item.period].filter(Boolean).join(' · ');
              return (
                <View style={memo !== null && styles.line}>
                  <Row
                    testID={`song-${item.id}`} title={item.title} sub={sub} onPress={() => view(item.id)} last={memo !== null || index === songs.length - 1}
                    left={<View style={styles.note}><Music size={size.icon.md} color={colors.text.muted} strokeWidth={1.8} /></View>}
                    right={who && <Avatar person={who} size="sm" />} accessibilityLabel={[item.title, sub, who && `${who.name} 추가`].filter(Boolean).join(', ')}
                  />
                  {memo && <Text style={styles.memo} testID="newest-memo">{memo}</Text>}
                </View>
              );
            }}
          />
        )}

      <Sheet {...sheet} testID="sheet-song">
        {mode === 'form' ? <SongForm key={id ?? 'new'} song={shown} onSaved={close} onForm={onForm} /> : shown && (
          <>
            <View>
              <Text style={styles.heading} accessibilityRole="header">{shown.title}</Text>
              <Text style={styles.artist}>{[shown.artist, shown.period].filter(Boolean).join(' · ')}</Text>
            </View>
            {shown.memo && <Text style={styles.body}>{shown.memo}</Text>}
            <RecordBy uid={shown.addedBy} say={name => `${iGa(name)} 넣었어요`} />
            <Button label={shown.link ? '듣기' : '유튜브에서 찾아 듣기'} onPress={() => openSong(shown)} testID="btn-listen" />
            <View><RecordActions question="이 노래를 지울까요?" onEdit={edit} onDelete={() => deleteSong(shown.id)} onDeleted={close} /></View>
          </>
        )}
      </Sheet>
    </SafeArea>
  );
}

function SongForm({ song, onSaved, onForm }: { song: Song | undefined; onSaved: () => void; onForm: (state: { dirty: boolean; busy: boolean }) => void }) {
  const coupleId = useAuthStore(s => s.coupleId);
  const { me } = useMembers();
  const [{ id, editing }] = useState(() => ({ id: song?.id ?? newSongId(), editing: song !== undefined }));
  return (
    <RecordForm
      heading={editing ? '고치기' : '노래 넣기'} schema={songSchema} onSaved={onSaved} onForm={onForm}
      initial={{ title: song?.title ?? '', artist: song?.artist ?? '', period: song?.period ?? '', link: song?.link ?? '', memo: song?.memo ?? '' }}
      title={{ name: 'title', label: '제목', placeholder: '노래 제목', maxLength: 80 }}
      lines={[
        { name: 'artist', icon: UserRound, label: '아티스트', maxLength: 60 },
        { name: 'period', icon: Clock, label: '듣던 때', placeholder: '듣던 때 (연애 초반, 여름 여행)', maxLength: 30 },
        { name: 'link', icon: Link2, label: '링크', placeholder: '링크 (비우면 유튜브에서 찾아요)', keyboardType: 'url' },
        { name: 'memo', icon: AlignLeft, label: '메모', maxLength: 100, multiline: true },
      ]}
      required={['title', 'artist']}
      onSave={(values, _photo, changed) => saveSong(coupleId!, me.uid, id, values, editing ? changed : null)}
    />
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:  { flex: 1, backgroundColor: colors.bg.base },
  pad:     { paddingHorizontal: space[5], paddingTop: space[3] },
  list:    { paddingHorizontal: space[5], paddingBottom: space[12] },
  line:    { borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  note:    { width: size.thumb, height: size.thumb, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg.subtle },
  memo:    { ...typography.caption, color: colors.text.secondary, paddingLeft: size.thumb + space[3], paddingBottom: space[3] },
  heading: { ...typography.title2, color: colors.text.primary },
  artist:  { ...typography.caption, color: colors.text.muted },
  body:    { ...typography.body, color: colors.text.primary },
});
