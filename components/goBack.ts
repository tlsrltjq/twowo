import { Href, router } from 'expo-router';

import { Place, placeOf } from '../core/auth/place';
import { useAuthStore } from '../core/stores/auth.store';

/** 상태마다 첫 화면. '/' 로 보내면 안 된다. 상태를 확인하는 동안에만 열리는 화면이라 아무 일도 일어나지 않는다. */
const FIRST: Record<Place, Href> = {
  welcome: '/(auth)/welcome', profile: '/(auth)/profile', connect: '/(auth)/couple-connect', since: '/(auth)/since', cover: '/(auth)/cover',
  ended: '/(auth)/disconnected', deleting: '/settings/delete-account', app: '/(tabs)',
};

/**
 * 여러 상태에서 열리는 화면(약관, 계정 삭제)의 뒤로.
 * 보는 사이에 상대가 연결을 끊거나 되돌리면 뒤에 있던 화면이 모두 사라진다. 그때는 지금 상태의 첫 화면으로 간다.
 */
export function goBack(): void {
  const place = placeOf(useAuthStore.getState());
  if (router.canGoBack()) router.back();
  else router.replace(place === null ? '/' : FIRST[place]);
}
