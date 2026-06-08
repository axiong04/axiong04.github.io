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
  // signed in but never finished onboarding (no name/avatar yet)
  const needsOnboard = !!uid && meReady && !(me?.name && me?.avatarColor);

  /* Auth gate (backend only). Redirect via effect — NOT by returning <Redirect> from the
     layout, which gates EVERY route including /auth and loops replaceState. Push to /auth when
     signed out OR signed-in-without-a-profile (so onboarding runs there). The reverse
     (complete → tabs) is owned by /auth, which routes in after writing users/{uid}. */
  useEffect(() => {
    if (!USE_FIREBASE || loading) return;
    if ((!uid || needsOnboard) && !inAuth) router.replace('/auth');
  }, [uid, loading, inAuth, needsOnboard]);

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
