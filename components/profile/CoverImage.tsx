import { ImageStyle, StyleProp, StyleSheet } from 'react-native';

import type { CoverPhoto } from '../../core/couple/types';
import { usePhotoUri } from '../../core/photos/PhotoImage';
import { Picture } from '../../design-system/Picture';

/** 커버 사진. 기기에 남아 있는 작은 사진을 먼저 그리고, 큰 사진이 오면 그 위에 얹는다. */
export function CoverImage({ cover, style }: { cover: CoverPhoto; style?: StyleProp<ImageStyle> }) {
  const large = usePhotoUri(cover.ref);
  return (
    <>
      <Picture source={{ uri: cover.thumb }} style={[StyleSheet.absoluteFill, style]} resizeMode="cover" blurRadius={large ? 0 : 1} />
      {large && <Picture source={{ uri: large }} style={[StyleSheet.absoluteFill, style]} resizeMode="cover" testID="cover-large" />}
    </>
  );
}
