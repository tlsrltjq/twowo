import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { EventPhoto } from '../../core/memory';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, scrim, space, typography, white } from '../../design-system/tokens';
import { LargePhoto } from '../LargePhoto';
import { useStayOnPage } from '../useStayOnPage';

/** 상세 맨 위의 큰 사진(4:3). 옆으로 넘기고, 누르면 사진 보기로 간다. photos 는 대표 사진부터. */
export function EventCover({ photos, onOpen }: { photos: EventPhoto[]; onOpen: (id: string) => void }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const box = { width, height: Math.round(width * 0.75) };
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList<EventPhoto>>(null);
  const first = photos[0]?.id;

  useStayOnPage(list, index, photos.length, width);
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
            <LargePhoto source={item.originalUrl} thumb={item.thumbUrl} style={box} />
          </Pressable>
        )}
      />
      {photos.length > 1 && (
        <View style={styles.count} pointerEvents="none"><Text tight style={styles.countText} testID="event-cover-count">{Math.min(index, photos.length - 1) + 1} / {photos.length}</Text></View>
      )}
    </View>
  );
}

const makeStyles = (_colors: Colors) => StyleSheet.create({
  count:     { position: 'absolute', right: space[4], bottom: space[4], borderRadius: radius.pill, paddingHorizontal: space[3], paddingVertical: space[1], backgroundColor: scrim.strong },
  countText: { ...typography.tiny, color: white },
});
