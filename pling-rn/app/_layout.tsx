import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Stack, Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { USE_FIREBASE } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { colors } from '@/theme/tokens';

function RootNav() {
  const { uid, loading } = useAuth();

  // Auth gate only matters when the backend is on. Default (mock) renders the app.
  if (USE_FIREBASE && loading) return <View style={{ flex: 1, backgroundColor: colors.appBg }} />;
  if (USE_FIREBASE && !uid) return <Redirect href="/auth" />;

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
