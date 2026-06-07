import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
// @ts-ignore - getReactNativePersistence is exported at runtime by firebase/auth
import { initializeAuth, getAuth, getReactNativePersistence, type Auth } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

/* PASTE your config here, or put it in app.json -> expo.extra.firebase.
   Firebase console -> Project settings -> Your apps -> Web app -> SDK config. */
const fromExtra = (Constants.expoConfig?.extra as any)?.firebase ?? {};
const firebaseConfig = {
  apiKey: fromExtra.apiKey || 'YOUR_API_KEY',
  authDomain: fromExtra.authDomain || 'YOUR_PROJECT.firebaseapp.com',
  projectId: fromExtra.projectId || 'YOUR_PROJECT',
  storageBucket: fromExtra.storageBucket || 'YOUR_PROJECT.appspot.com',
  messagingSenderId: fromExtra.messagingSenderId || '000000000000',
  appId: fromExtra.appId || '1:000000000000:web:xxxxxxxx',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// Native needs AsyncStorage persistence; web uses default. initializeAuth must run once.
let auth: Auth;
if (Platform.OS === 'web') {
  auth = getAuth(app);
} else {
  try {
    auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch {
    auth = getAuth(app); // already initialized (fast refresh)
  }
}

export { auth };
export const db = getFirestore(app);
