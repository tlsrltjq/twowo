import '../core/config/firebase';

import NetInfo from '@react-native-community/netinfo';
import * as Sentry from '@sentry/react-native';
import { useFonts } from 'expo-font';
import { Stack, useNavigationContainerRef, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { isAccountDeletionPending, subscribeAuthState } from '../core/auth';
import { ensureUserDoc, getConnectedCoupleId, subscribeCouple } from '../core/couple';
import { ensurePermissionAndToken } from '../core/notifications';
import { useAuthStore } from '../core/stores/auth.store';
import { useThemeStore } from '../core/stores/theme.store';
import { OfflineBanner } from '../design-system/OfflineBanner';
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

  const { coupleId, setUser, setCoupleId, setLoading } = useAuthStore();
  const isDark = useThemeStore(s => s.isDark);

  useEffect(() => {
    if (!coupleId) return;
    return subscribeCouple(coupleId, (couple) => {
      if (couple.status === 'disconnected') {
        setCoupleId(null);
        if (!useAuthStore.getState().deletingAccount && !useAuthStore.getState().accountDeletionPending) {
          router.replace('/(auth)/couple-connect');
        }
      }
    });
  }, [coupleId, setCoupleId, router]);

  useEffect(() => {
    const unsub = subscribeAuthState(async (user) => {
      setLoading(true);
      setUser(user);
      try {
        if (user) {
          const pending = await isAccountDeletionPending(user.uid);
          useAuthStore.getState().setAccountDeletionPending(pending);
          if (pending) {
            setCoupleId(null);
            router.replace('/danger-zone');
            return;
          }
          await ensureUserDoc(user.uid, user.displayName ?? '');
          const coupleId = await getConnectedCoupleId(user.uid);
          setCoupleId(coupleId);
          ensurePermissionAndToken(user.uid).catch(() => {});
        } else {
          useAuthStore.getState().setAccountDeletionPending(false);
          setCoupleId(null);
        }
      } catch (e) {
        console.error('[auth] ensureUserDoc/getCoupleId failed:', e);
        if (user) setCoupleId(null);
      } finally {
        setLoading(false);
      }
    });
    return unsub;
  }, [setUser, setCoupleId, setLoading, router]);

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
        <Stack screenOptions={{ headerShown: false }} ref={ref}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(features)" />
          <Stack.Screen name="event/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="event/[id]" />
          <Stack.Screen name="event/edit/[id]" />
          <Stack.Screen name="legal/[slug]" />
          <Stack.Screen name="danger-zone" />
        </Stack>
        <OfflineBanner />
      </GestureHandlerRootView>
    </ThemeProvider>
  );
}

export default Sentry.wrap(RootLayout);
