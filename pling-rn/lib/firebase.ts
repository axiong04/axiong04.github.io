import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeFirestore, getFirestore, type Firestore } from 'firebase/firestore';
import { getFunctions, type Functions } from 'firebase/functions';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
// @ts-ignore - getReactNativePersistence is exported at runtime by firebase/auth
import { initializeAuth, getAuth, getReactNativePersistence, type Auth } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { USE_FIREBASE } from './config';

/* PASTE your config here, or put it in app.json -> expo.extra.firebase.
   Firebase console -> Project settings -> Your apps -> Web app -> SDK config. */
type FirebaseExtra = Partial<Record<'apiKey' | 'authDomain' | 'projectId' | 'storageBucket' | 'messagingSenderId' | 'appId' | 'measurementId', string>>;
const fromExtra: FirebaseExtra = (Constants.expoConfig?.extra as { firebase?: FirebaseExtra } | undefined)?.firebase ?? {};
export const firebaseConfig = {
  apiKey: fromExtra.apiKey || 'YOUR_API_KEY',
  authDomain: fromExtra.authDomain || 'YOUR_PROJECT.firebaseapp.com',
  projectId: fromExtra.projectId || 'YOUR_PROJECT',
  storageBucket: fromExtra.storageBucket || 'YOUR_PROJECT.appspot.com',
  messagingSenderId: fromExtra.messagingSenderId || '000000000000',
  appId: fromExtra.appId || '1:000000000000:web:xxxxxxxx',
};

/* Only touch Firebase when the backend is ENABLED. In mock mode (USE_FIREBASE=false, the
   default) we never call initializeApp/initializeAuth/getFirestore — this is what keeps the
   demo runnable on Expo Go. The RN Firebase auth component otherwise throws
   "Component auth has not been registered yet" the moment this module is imported, which
   cascades into expo-router "missing default export" errors for every route that (transitively)
   imports a hook. */
let _auth: Auth | null = null;
let _db: Firestore | null = null;
let _functions: Functions | null = null;
let _storage: FirebaseStorage | null = null;

if (USE_FIREBASE) {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  if (Platform.OS === 'web') {
    _auth = getAuth(app);
  } else {
    // Native needs AsyncStorage persistence; initializeAuth must run exactly once.
    try {
      _auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
    } catch {
      _auth = getAuth(app); // already initialized (fast refresh)
    }
  }
  /* RN / Expo Go: the default WebChannel (WebSocket) transport often stalls — onSnapshot
     listeners don't deliver updates until an app reload forces a reconnect (plings, status,
     etc. appear late). Forcing long-polling makes realtime listeners fire reliably on device.
     initializeFirestore must run exactly once; fall back to getFirestore on fast refresh. */
  if (Platform.OS === 'web') {
    _db = getFirestore(app);
  } else {
    try {
      _db = initializeFirestore(app, { experimentalForceLongPolling: true });
    } catch {
      _db = getFirestore(app); // already initialized (fast refresh)
    }
  }
  _functions = getFunctions(app);
  _storage = getStorage(app);
}

/* Exported as non-null for the hooks' call sites — those code paths only run when
   USE_FIREBASE is true (and the hooks/screens guard on `uid`, which is null in mock mode). */
export const auth = _auth as Auth;
export const db = _db as Firestore;
export const functions = _functions as Functions;
export const storage = _storage as FirebaseStorage;
