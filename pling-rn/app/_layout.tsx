import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { USE_FIREBASE } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { useMyStatus } from '@/lib/hooks/useMyStatus';
import { registerPush } from '@/lib/push';
import { colors } from '@/theme/tokens';

function RootNav() {
  const { uid, loading } = useAuth();
  const { me, meReady } = useMyStatus(USE_FIREBASE ? uid : null);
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

  if (USE_FIREBASE && loading) return <View style={{ flex: 1, backgroundColor: colors.appBg }} />;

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
        <StatusBar style="dark" />
        <RootNav />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
