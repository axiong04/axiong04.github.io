import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { USE_FIREBASE } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { registerPush, useNotificationRouting } from '@/lib/push';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { LiveProvider, useMe } from '@/lib/live';
import { LinkUpHost } from '@/components/LinkUpModal';
import { WidgetSync } from '@/components/WidgetSync';
import { LiveActivitySync } from '@/components/LiveActivitySync';
import { HistoryArchiver } from '@/components/HistoryArchiver';
import { Splash } from '@/components/Splash';

function RootNav() {
  const { uid, loading } = useAuth();
  const { me, meReady } = useMe();
  const segments = useSegments();
  const router = useRouter();
  const inAuth = segments[0] === 'auth';

  /* Auth gate (backend only) — the single source of truth for routing. Redirect via effect,
     NOT by returning <Redirect> (which gates every route incl. /auth and loops replaceState).
     CRITICAL: never decide onboarding-vs-app until the user doc has loaded (`meReady`), else a
     complete, already-signed-in user flickers onto the onboarding screen on cold start (the doc
     hadn't arrived yet) and only fixes on reload. All three cases handled here so /auth never
     gets stuck showing onboarding to a complete user. */
  useEffect(() => {
    if (!USE_FIREBASE || loading) return;
    if (!uid) { if (!inAuth) router.replace('/auth'); return; }
    if (!meReady) return; // wait for the doc
    const complete = !!(me?.name && me?.avatarColor);
    if (!complete && !inAuth) router.replace('/auth');        // needs onboarding
    else if (complete && inAuth) router.replace('/(tabs)');   // done → into the app
  }, [uid, loading, inAuth, meReady, me?.name, me?.avatarColor]);

  // Register this device for push once signed in (no-op in Expo Go / on simulators).
  useEffect(() => {
    if (USE_FIREBASE && uid) registerPush(uid);
  }, [uid]);

  // Route notification taps (cold start + background) → the relevant hangout / screen. Gated until
  // signed-in + the user doc is ready so the push lands on a mounted route, not the default tab.
  useNotificationRouting(USE_FIREBASE && !!uid && meReady);

  // Hold the animated splash until auth AND the user doc have resolved. Without this, once
  // `loading` clears but `meReady` hasn't, the Stack renders the restored route and the redirect
  // effect bounces it — flashing auth/onboarding frames before settling. Gating here keeps one
  // stable screen until routing is decided. (uid null → only waits on `loading`, lands on /auth.)
  const booting = USE_FIREBASE && (loading || (!!uid && !meReady));
  if (booting) return <Splash />;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="auth" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <StatusBar style="dark" />
          <LiveProvider>
            <RootNav />
            <LinkUpHost />
            <WidgetSync />
            <LiveActivitySync />
            <HistoryArchiver />
          </LiveProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
