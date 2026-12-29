import { ImageStyle, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { usePhoto } from '../core/photos/PhotoImage';
import { Picture } from '../design-system/Picture';
import { useColors } from '../design-system/ThemeContext';

/** 큰 사진. 오기 전에는 작은 사진을 흐리게, 그것도 없으면 같은 크기의 회색 자리를 둔다. */
export function LargePhoto({ source, thumb, style }: { source: string | null; thumb?: string | null; style: StyleProp<ImageStyle> }) {
  const colors = useColors();
  const { uri } = usePhoto(source);
  // 두 장을 겹친다. 한 장의 주소만 바꾸면 흐리게 하는 일이 늦게 끝나 큰 사진을 덮을 때가 있다.
  return (
    <View style={[styles.box, { backgroundColor: colors.bg.subtle }, style as StyleProp<ViewStyle>]}>
      {thumb && <Picture source={{ uri: thumb }} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={4} />}
      {uri && <Picture source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
    </View>
  );
}

const styles = StyleSheet.create({ box: { overflow: 'hidden' } });
