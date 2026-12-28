import { Stack } from 'expo-router';

import { usePlace } from '../../core/auth/place';

/** 시작 흐름. 걸음을 마치면 상태가 바뀌고, 다음 걸음의 화면이 저절로 열린다. */
export default function AuthLayout() {
  const place = usePlace();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={place === 'welcome'}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="signup" />
        <Stack.Screen name="login" />
        <Stack.Screen name="reset" />
      </Stack.Protected>
      <Stack.Protected guard={place === 'profile'}>
        <Stack.Screen name="profile" />
      </Stack.Protected>
      <Stack.Protected guard={place === 'ended'}>
        <Stack.Screen name="disconnected" />
      </Stack.Protected>
      <Stack.Protected guard={place === 'connect' || place === 'ended'}>
        <Stack.Screen name="couple-connect" />
      </Stack.Protected>
      <Stack.Protected guard={place === 'since'}>
        <Stack.Screen name="since" />
      </Stack.Protected>
      <Stack.Protected guard={place === 'cover'}>
        <Stack.Screen name="cover" />
      </Stack.Protected>
    </Stack>
  );
}
