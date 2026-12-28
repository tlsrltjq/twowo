import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { EventPhoto } from '../../core/memory';
import { usePhoto } from '../../core/photos/PhotoImage';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, scrim, space, typography, white } from '../../design-system/tokens';

/** 상세 맨 위의 큰 사진(4:3). 옆으로 넘기고, 누르면 사진 보기로 간다. photos 는 대표 사진부터. */
export function EventCover({ photos, onOpen }: { photos: EventPhoto[]; onOpen: (id: string) => void }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const box = { width, height: Math.round(width * 0.75) };
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList<EventPhoto>>(null);
  const first = photos[0]?.id;

  // 대표 사진을 바꾸면 그 사진으로 돌아간다.
  useEffect(() => { list.current?.scrollToOffset({ offset: 0, animated: false }); setIndex(0); }, [first]);

  return (
    <View style={box}>
      <FlatList
        ref={list} testID="event-cover" data={photos} keyExtractor={p => p.id} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        initialNumToRender={1} windowSize={3} getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onScroll={e => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))} scrollEventThrottle={32}
        renderItem={({ item, index: at }) => (
          <Pressable testID={`event-cover-${item.id}`} onPress={() => onOpen(item.id)} accessibilityRole="imagebutton" accessibilityLabel={`사진 ${at + 1}, 크게 보기`}>
            <Large photo={item} style={[box, styles.photo]} />
          </Pressable>
        )}
      />
      {photos.length > 1 && (
        <View style={styles.count} pointerEvents="none"><Text style={styles.countText} testID="event-cover-count">{Math.min(index, photos.length - 1) + 1} / {photos.length}</Text></View>
      )}
    </View>
  );
}

function Large({ photo, style }: { photo: EventPhoto; style: object[] }) {
  const { uri } = usePhoto(photo.originalUrl);
  const source = uri ?? photo.thumbUrl;
  return source ? <Image source={{ uri: source }} style={style} resizeMode="cover" blurRadius={uri ? 0 : 4} /> : <View style={style} />;
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  photo:     { backgroundColor: colors.bg.subtle },
  count:     { position: 'absolute', right: space[4], bottom: space[4], borderRadius: radius.pill, paddingHorizontal: space[3], paddingVertical: space[1], backgroundColor: scrim.strong },
  countText: { ...typography.tiny, color: white },
});
