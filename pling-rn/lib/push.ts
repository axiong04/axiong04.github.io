import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { useRouter, type Router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, setDoc, arrayUnion, arrayRemove } from '@/lib/firebase';
import { db } from '@/lib/firebase';

/* Foreground notifications still surface a banner. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

/* Push tokens live in users/{uid}/private/push (NOT the open user doc) so they can't be harvested
   by any signed-in user — an Expo token alone is enough to spam that device. Self + Functions only. */
const TOKEN_KEY = 'pling_push_token';

/* Register this device for push and store its Expo token. No-ops on simulators / Expo Go (real push
   needs a dev build) and when permission is denied. Caches the token so sign-out can remove it. */
export async function registerPush(uid: string) {
  try {
    if (!Device.isDevice) return;
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return;
    if (Platform.OS === 'android') {
      // NEW channel ids — Android freezes a channel's sound at creation, so swapping the asset means a
      // new channel ('pling-v2'). 'pling-muted' (LOW = no sound) is where pushes route when Sounds is off.
      await Notifications.setNotificationChannelAsync('pling-v2', {
        name: 'Plings', importance: Notifications.AndroidImportance.DEFAULT, sound: 'pling.wav',
      });
      await Notifications.setNotificationChannelAsync('pling-muted', {
        name: 'Plings (no sound)', importance: Notifications.AndroidImportance.LOW,
      });
    }
    const projectId = Constants.expoConfig?.extra?.eas?.projectId
      ?? (Constants.expoConfig as { projectId?: string } | null)?.projectId;
    if (!projectId) return; // no EAS project configured — token fetch would fail silently
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await AsyncStorage.setItem(TOKEN_KEY, token).catch(() => {});
    await setDoc(doc(db, 'users', uid, 'private', 'push'), { tokens: arrayUnion(token) }, { merge: true });
  } catch {
    /* push is best-effort; never block the app */
  }
}

export type PlingNavData = { plingId?: string; action?: string | null; hangoutId?: string | null };

/** Map a tapped notification's `data` → an in-app route. Invites / requests / starts open the hangout
    in Plans (which reads the `open` param); friend requests land on Home (bell + Friends/Invites feed). */
export function routeForNotification(data: PlingNavData | null | undefined): { pathname: string; params?: Record<string, string> } | null {
  if (!data) return null;
  const action = data.action ?? null;
  const hangoutId = data.hangoutId ?? undefined;
  if ((action === 'Request' || action === 'Join' || action === 'Start') && hangoutId) {
    // (tabs) is a single pager route now — the host forwards tab+open to the Plans screen.
    return { pathname: '/(tabs)', params: { tab: 'plans', open: hangoutId } };
  }
  if (action === 'Add') return { pathname: '/(tabs)' };
  return null;
}

/* Route notification taps — both background/foreground taps AND cold start (app launched from a tap).
   Mount once near the nav root; `enabled` holds routing until signed-in + past the splash so the push
   lands on a mounted route instead of the default tab. */
export function useNotificationRouting(enabled: boolean) {
  const router = useRouter();
  const coldHandled = useRef(false);
  useEffect(() => {
    if (!enabled) return;
    const go = (data: PlingNavData | undefined) => {
      const r = routeForNotification(data);
      if (r) router.push(r as Parameters<Router['push']>[0]);
    };
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      go(resp.notification.request.content.data as PlingNavData);
    });
    Notifications.getLastNotificationResponseAsync()
      .then((resp) => { if (resp && !coldHandled.current) { coldHandled.current = true; go(resp.notification.request.content.data as PlingNavData); } })
      .catch(() => {});
    return () => sub.remove();
  }, [enabled, router]);
}

/* Remove THIS device's token before sign-out so the next person to use the phone doesn't receive the
   previous account's notifications (and stale tokens don't pile up). */
export async function unregisterPush(uid: string) {
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    if (!token) return;
    await setDoc(doc(db, 'users', uid, 'private', 'push'), { tokens: arrayRemove(token) }, { merge: true });
    await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
  } catch {
    /* best-effort */
  }
}
