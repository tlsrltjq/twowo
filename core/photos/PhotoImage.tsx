import { useEffect, useState } from 'react';
import { Image, ImageResizeMode, ImageStyle, StyleProp, View, ViewStyle } from 'react-native';

import { useAuthStore } from '../stores/auth.store';
import { resolvePhotoUri } from './index';

/** fsphoto 참조·data URL·http URL 을 이미지 주소로 바꿔 준다. 푸는 동안·실패 시 null. */
export function usePhotoUri(source: string | null | undefined): string | null {
  const uid = useAuthStore(s => s.user?.uid);
  const coupleId = useAuthStore(s => s.coupleId);
  const session = JSON.stringify([uid, coupleId]);
  const allowed = Boolean(uid && coupleId) && (!source?.startsWith('fsphoto:') || source.startsWith(`fsphoto:${coupleId}/`));
  const [resolved, setResolved] = useState<{ source: typeof source; session: string; uri: string | null }>(() => ({
    source, session, uri: allowed && source && !source.startsWith('fsphoto:') ? source : null,
  }));

  useEffect(() => {
    let alive = true;
    if (!allowed) return;
    resolvePhotoUri(source)
      .then(uri => { if (alive) setResolved({ source, session, uri }); })
      .catch((e) => {
        console.error('[photos] 사진을 불러오지 못했어요', e);
        if (alive) setResolved({ source, session, uri: null });
      });
    return () => { alive = false; };
  }, [source, session, allowed]);

  return allowed && resolved.source === source && resolved.session === session ? resolved.uri : null;
}

/** 사진 참조를 그대로 받아 그린다. 아직 못 불러왔으면 같은 크기의 빈 칸(placeholderStyle)을 둔다. */
export function PhotoImage({
  source, style, resizeMode = 'cover', placeholderStyle,
}: {
  source: string | null | undefined;
  style?: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;
  placeholderStyle?: StyleProp<ViewStyle>;
}) {
  const uri = usePhotoUri(source);
  if (!uri) return <View style={[style as StyleProp<ViewStyle>, placeholderStyle]} />;
  return <Image source={{ uri }} style={style} resizeMode={resizeMode} />;
}
