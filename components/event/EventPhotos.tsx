import { Plus, RotateCw, X } from 'lucide-react-native';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { EventPhoto } from '../../core/memory';
import { MAX_PHOTOS } from '../../core/storage';
import { Picture } from '../../design-system/Picture';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { black, radius, scrim, size, space, typography, white } from '../../design-system/tokens';
import { PendingPhoto } from './useEventUploads';

const COLUMNS = 3;
const GAP = space[1];

interface EventPhotosProps {
  photos: EventPhoto[];
  pending: PendingPhoto[];
  onOpen: (id: string) => void;
  onAdd: () => void;
  onRetry: (id: string) => void;
  onDrop: (id: string) => void;
}

/** 일정 사진 격자. 올리는 중인 사진은 흐리게 먼저 나오고, 올리지 못하면 그 칸에서 다시 올리거나 치운다. */
export function EventPhotos({ photos, pending, onOpen, onAdd, onRetry, onDrop }: EventPhotosProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const side = Math.floor((width - space[5] * 2 - GAP * (COLUMNS - 1)) / COLUMNS);
  const box = { width: side, height: side };
  const full = photos.length + pending.length >= MAX_PHOTOS;

  return (
    <View>
      <View style={styles.grid}>
        {photos.map((photo, i) => (
          <Pressable key={photo.id} testID={`event-photo-${photo.id}`} onPress={() => onOpen(photo.id)} accessibilityRole="imagebutton" accessibilityLabel={`사진 ${i + 1}`}>
            {photo.thumbUrl ? <Picture source={{ uri: photo.thumbUrl }} style={[box, styles.cell]} /> : <View style={[box, styles.cell]} />}
          </Pressable>
        ))}
        {pending.map(photo => (
          <View key={photo.id} style={[box, styles.cell]} testID={`pending-${photo.id}`}>
            <Picture source={{ uri: photo.uri }} style={[box, styles.faint]} />
            {photo.failed ? (
              <>
                <Pressable testID={`pending-retry-${photo.id}`} onPress={() => onRetry(photo.id)} accessibilityRole="button" accessibilityLabel="다시 올리기" style={styles.over}>
                  <RotateCw size={size.icon.md} color={white} strokeWidth={1.8} />
                  <Text tight style={styles.overText}>다시 올리기</Text>
                </Pressable>
                <Pressable testID={`pending-drop-${photo.id}`} onPress={() => onDrop(photo.id)} accessibilityRole="button" accessibilityLabel="치우기" style={styles.drop}>
                  <X size={size.icon.sm} color={white} strokeWidth={2} />
                </Pressable>
              </>
            ) : (
              <View style={styles.over} accessible accessibilityLabel="올리는 중">
                <ActivityIndicator size="small" color={white} />
                <Text tight style={styles.overText}>올리는 중</Text>
              </View>
            )}
          </View>
        ))}
        {!full && (
          <Pressable testID="btn-add-photo" onPress={onAdd} accessibilityRole="button" accessibilityLabel="사진 넣기" style={({ pressed }) => [box, styles.add, pressed && styles.pressed]}>
            <Plus size={size.icon.lg} color={colors.text.muted} strokeWidth={1.6} />
          </Pressable>
        )}
      </View>
      {full && <Text style={styles.full} testID="photos-full">{MAX_PHOTOS}장을 다 채웠어요</Text>}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  grid:     { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  cell:     { borderRadius: radius.lg, backgroundColor: colors.bg.subtle, overflow: 'hidden' },
  faint:    { opacity: 0.6 },
  over:     { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: space[1], backgroundColor: scrim.soft },
  overText: { ...typography.tiny, color: white, textShadowColor: black, textShadowRadius: 2 },
  drop:     { position: 'absolute', top: 0, right: 0, width: size.touch, height: size.touch, alignItems: 'flex-end', padding: space[2] },
  add:      { borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border.strong, alignItems: 'center', justifyContent: 'center' },
  pressed:  { opacity: 0.6 },
  full:     { ...typography.caption, color: colors.text.muted, paddingTop: space[3] },
});
