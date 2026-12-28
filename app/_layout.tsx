import '../core/config/firebase';

import NetInfo from '@react-native-community/netinfo';
import * as Sentry from '@sentry/react-native';
import { useFonts } from 'expo-font';
import { Stack, useNavigationContainerRef, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { EventReminders } from '../components/EventReminders';
import { watchAuthSession } from '../core/auth/session';
import { subscribeCouple } from '../core/couple';
import { MembersProvider } from '../core/members';
import { watchPhotoCacheSession } from '../core/photos/sessionCache';
import { useAuthStore } from '../core/stores/auth.store';
import { useThemeStore } from '../core/stores/theme.store';
import { ThemeProvider } from '../design-system/ThemeContext';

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

NetInfo.configure({
  reachabilityUrl: 'https://clients3.google.com/generate_204',
  reachabilityTest: async (response) => response.status === 204,
  reachabilityShortTimeout: 5000,
  reachabilityLongTimeout: 60000,
  reachabilityRequestTimeout: 5000,
});

function RootLayout() {
  const ref = useNavigationContainerRef();
  const router = useRouter();
  const [loaded] = useFonts({
    'Pretendard-Regular':  require('../assets/fonts/Pretendard-Regular.otf'),
    'Pretendard-Medium':   require('../assets/fonts/Pretendard-Medium.otf'),
    'Pretendard-SemiBold': require('../assets/fonts/Pretendard-SemiBold.otf'),
    'Pretendard-Bold':     require('../assets/fonts/Pretendard-Bold.otf'),
  });

  const { coupleId, setCoupleId } = useAuthStore();
  const isDark = useThemeStore(s => s.isDark);

  useEffect(watchPhotoCacheSession, []);

  useEffect(() => {
    if (!coupleId) return;
    return subscribeCouple(coupleId, (couple) => {
      if (useAuthStore.getState().coupleId !== coupleId) return;
      if (couple.status === 'disconnected') {
        setCoupleId(null);
        if (!useAuthStore.getState().deletingAccount && !useAuthStore.getState().accountDeletionPending) {
          router.replace('/(auth)/couple-connect');
        }
      }
    });
  }, [coupleId, setCoupleId, router]);

  useEffect(() => watchAuthSession(() => router.replace('/danger-zone')), [router]);

  useEffect(() => {
    if (ref) routingInstrumentation.registerNavigationContainer(ref);
  }, [ref]);

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  return (
    <ThemeProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <MembersProvider>
        <Stack screenOptions={{ headerShown: false }} ref={ref}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(features)" />
          <Stack.Screen name="event/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="event/[id]" />
          <Stack.Screen name="event/edit/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="legal/[slug]" />
          <Stack.Screen name="danger-zone" />
        </Stack>
        <EventReminders />
        </MembersProvider>
      </GestureHandlerRootView>
    </ThemeProvider>
  );
}

export default Sentry.wrap(RootLayout);
