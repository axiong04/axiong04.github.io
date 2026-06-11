import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, setDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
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
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default', importance: Notifications.AndroidImportance.DEFAULT,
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
