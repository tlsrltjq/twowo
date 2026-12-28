import { Image, ImageStyle, StyleProp } from 'react-native';

import { AlbumEntry } from '../../core/album';
import { PhotoImage } from '../../core/photos/PhotoImage';
import { useColors } from '../../design-system/ThemeContext';

/** 사진 목록의 작은 사진. 작은 사진이 없는 옛 기록은 큰 사진을 읽어 그린다. */
export function AlbumThumb({ entry, style }: { entry: AlbumEntry; style: StyleProp<ImageStyle> }) {
  const colors = useColors();
  const back = { backgroundColor: colors.bg.subtle };
  return entry.thumb ? <Image source={{ uri: entry.thumb }} style={[back, style]} /> : <PhotoImage source={entry.ref} style={[back, style]} />;
}
