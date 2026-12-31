import '../core/config/firebase';

import NetInfo from '@react-native-community/netinfo';
import * as Sentry from '@sentry/react-native';
import { useFonts } from 'expo-font';
import { Stack, useNavigationContainerRef } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { LogBox, Platform, Settings } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Crashed } from '../components/Crashed';
import { PhotoSourceSheet } from '../components/PhotoSourceSheet';
import { Reminders } from '../components/Reminders';
import { useOpening, usePlace } from '../core/auth/place';
import { watchAuthSession } from '../core/auth/session';
import { deleteUnfinishedExport, screenTouched } from '../core/export/exportFile';
import { MembersProvider } from '../core/members';
import { watchPhotoCacheSession } from '../core/photos/sessionCache';
import { useDeviceStore, useIsDark } from '../core/stores/device.store';
import { ThemeProvider } from '../design-system/ThemeContext';
import { MealUploadsProvider } from '../features/daily-food/useMealUploads';

// 화면을 자동으로 누를 때(.maestro/parts/open.yaml)와 둘러볼 때(scripts/demo.mjs)는 개발 빌드의 경고 띠를 띄우지 않는다. 아래쪽 버튼을 덮어 누름을 가로챈다.
if (__DEV__ && Platform.OS === 'ios' && Settings.get('quietLogs')) LogBox.ignoreAllLogs();

const routingInstrumentation = Sentry.reactNavigationIntegration();

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  environment: process.env.EXPO_PUBLIC_APP_ENV ?? 'development',
  enabled: process.env.EXPO_PUBLIC_APP_ENV !== 'development',
  ...(process.env.SENTRY_RELEASE ? { release: process.env.SENTRY_RELEASE } : {}),
  ...(process.env.SENTRY_DIST   ? { dist:    process.env.SENTRY_DIST }    : {}),
  integrations: [routingInstrumentation],
  tracesSampleRate: 0.2,
});

SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ fade: true, duration: 200 });

NetInfo.configure({
  reachabilityUrl: 'https://clients3.google.com/generate_204',
  reachabilityTest: async (response) => response.status === 204,
  reachabilityShortTimeout: 5000,
  reachabilityLongTimeout: 60000,
  reachabilityRequestTimeout: 5000,
});

function RootLayout() {
  const ref = useNavigationContainerRef();
  const [fonts] = useFonts({
    'Pretendard-Regular':  require('../assets/fonts/Pretendard-Regular.otf'),
    'Pretendard-Medium':   require('../assets/fonts/Pretendard-Medium.otf'),
    'Pretendard-SemiBold': require('../assets/fonts/Pretendard-SemiBold.otf'),
    'Pretendard-Bold':     require('../assets/fonts/Pretendard-Bold.otf'),
  });

  const place = usePlace();
  const { held, arriving } = useOpening(place);
  const first = arriving ? { animation: 'none' as const } : {};
  const isDark = useIsDark();
  const loaded = useDeviceStore(s => s.ready) && fonts;

  useEffect(watchPhotoCacheSession, []);
  useEffect(() => watchAuthSession(), []);
  useEffect(deleteUnfinishedExport, []);

  useEffect(() => {
    if (ref) routingInstrumentation.registerNavigationContainer(ref);
  }, [ref]);

  useEffect(() => {
    if (loaded && !held) SplashScreen.hideAsync();
  }, [loaded, held]);

  if (!loaded) return null;

  return (
    <ThemeProvider>
      <GestureHandlerRootView style={{ flex: 1 }} onTouchStart={screenTouched}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <MembersProvider>
        <MealUploadsProvider>
        {/* BR-TB3: 상태가 바뀌면 들어갈 수 없게 된 화면은 사라지고, 남은 것이 없으면 들어갈 수 있는 첫 화면이 열린다. 그래서 차례가 중요하다. */}
        <Stack screenOptions={{ headerShown: false }} ref={ref}>
          <Stack.Protected guard={place === null}>
            <Stack.Screen name="index" />
          </Stack.Protected>
          <Stack.Protected guard={place === 'app'}>
            <Stack.Screen name="(tabs)" options={first} />
            <Stack.Screen name="(features)" />
            <Stack.Screen name="event/new" options={{ presentation: 'modal' }} />
            <Stack.Screen name="event/[id]" />
            <Stack.Screen name="event/edit/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen name="album/[period]" />
            <Stack.Screen name="settings/index" />
            <Stack.Screen name="settings/profile" />
            <Stack.Screen name="settings/since" />
            <Stack.Screen name="settings/cover" />
            <Stack.Screen name="settings/features" />
            <Stack.Screen name="settings/password" />
            <Stack.Screen name="settings/about" />
            <Stack.Screen name="settings/disconnect" />
          </Stack.Protected>
          <Stack.Protected guard={place !== null && place !== 'app' && place !== 'deleting'}>
            <Stack.Screen name="(auth)" options={first} />
          </Stack.Protected>
          <Stack.Protected guard={place !== null && place !== 'welcome'}>
            <Stack.Screen name="settings/delete-account" options={place === 'deleting' ? first : {}} />
          </Stack.Protected>
          {/* 가입하다가 열면 그 위에 덮는다. 밀어서 옮기면 적던 칸이 사라져 iOS 가 비밀번호를 저장할지 묻는다. */}
          <Stack.Screen name="legal/[slug]" options={{ presentation: place === 'welcome' ? 'modal' : 'card' }} />
          <Stack.Screen name="+not-found" />
        </Stack>
        <Reminders />
        {Platform.OS === 'android' && <PhotoSourceSheet />}
        </MealUploadsProvider>
        </MembersProvider>
      </GestureHandlerRootView>
    </ThemeProvider>
  );
}

export { Crashed as ErrorBoundary };
export default Sentry.wrap(RootLayout);
