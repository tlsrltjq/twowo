import { useCallback, useEffect, useState } from 'react';
import { ImageResizeMode, ImageStyle, StyleProp, View, ViewStyle } from 'react-native';

import { Picture } from '../../design-system/Picture';
import { useAuthStore } from '../stores/auth.store';
import { useBackOnline } from '../utils/useOffline';
import { readyPhotoUri, resolvePhotoUri } from './index';

export interface LoadedPhoto {
  /** 바로 그릴 수 있는 주소. 읽는 중이거나 읽지 못했으면 null */
  uri: string | null;
  failed: boolean;
  retry: () => void;
}

/** fsphoto 참조·data URL·http URL 을 이미지 주소로 바꿔 준다. 읽는 중과 읽지 못함을 구분하고, 끊겨서 읽지 못한 것은 이어지면 다시 읽는다. */
export function usePhoto(source: string | null | undefined): LoadedPhoto {
  const uid = useAuthStore(s => s.user?.uid);
  const coupleId = useAuthStore(s => s.coupleId);
  const isRef = source?.startsWith('fsphoto:') ?? false;
  const allowed = Boolean(uid && coupleId) && (!isRef || source!.startsWith(`fsphoto:${coupleId}/`));
  // 계정이나 커플이 바뀌면 이전에 읽은 사진을 쓰지 않는다.
  const key = JSON.stringify([uid, coupleId, source]);
  const [state, setState] = useState(() => ({ key, uri: allowed ? readyPhotoUri(source) : null, failed: false }));
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(n => n + 1), []);

  useEffect(() => {
    if (!allowed || !source) return;
    let alive = true;
    const settle = (uri: string | null) => { if (alive) setState({ key, uri, failed: uri === null }); };
    setState(prev => (prev.key === key && !prev.failed ? prev : { key, uri: readyPhotoUri(source), failed: false }));
    resolvePhotoUri(source).then(settle).catch((e) => {
      console.error('[photos] 사진을 불러오지 못했어요', e);
      settle(null);
    });
    return () => { alive = false; };
  }, [source, key, allowed, attempt]);

  const current = allowed && state.key === key;
  const failed = current && state.failed;
  useBackOnline(() => { if (failed) retry(); });
  return { uri: current ? state.uri : null, failed, retry };
}

export function usePhotoUri(source: string | null | undefined): string | null {
  return usePhoto(source).uri;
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
  return <Picture source={{ uri }} style={style} resizeMode={resizeMode} />;
}
