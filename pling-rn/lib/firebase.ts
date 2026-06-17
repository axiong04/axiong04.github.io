/* WEB / default Firebase entry (Firebase JS SDK v10).
   Native (iOS/Android) resolves firebase.native.ts instead — Metro prefers the .native.ts file.
   Both expose the SAME modular surface (`db/auth/functions/storage` + the modular functions),
   so every call site imports SDK-agnostically from '@/lib/firebase' and works on both platforms.
   tsc type-checks app call sites against THIS file (it doesn't understand the .native suffix). */
import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeFirestore, getFirestore, type Firestore } from 'firebase/firestore';
import { getDatabase, type Database } from 'firebase/database';
import { getFunctions, type Functions } from 'firebase/functions';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
// @ts-ignore - getReactNativePersistence is exported at runtime by firebase/auth
import { initializeAuth, getAuth, getReactNativePersistence, type Auth } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { USE_FIREBASE } from './config';

type FirebaseExtra = Partial<Record<'apiKey' | 'authDomain' | 'projectId' | 'storageBucket' | 'messagingSenderId' | 'appId' | 'measurementId' | 'databaseURL', string>>;
const fromExtra: FirebaseExtra = (Constants.expoConfig?.extra as { firebase?: FirebaseExtra } | undefined)?.firebase ?? {};
export const firebaseConfig = {
  apiKey: fromExtra.apiKey || 'YOUR_API_KEY',
  authDomain: fromExtra.authDomain || 'YOUR_PROJECT.firebaseapp.com',
  projectId: fromExtra.projectId || 'YOUR_PROJECT',
  storageBucket: fromExtra.storageBucket || 'YOUR_PROJECT.appspot.com',
  messagingSenderId: fromExtra.messagingSenderId || '000000000000',
  appId: fromExtra.appId || '1:000000000000:web:xxxxxxxx',
  // RTDB (presence layer). Only used once the URL is set in app.json extra.firebase.databaseURL.
  databaseURL: fromExtra.databaseURL || 'https://YOUR_PROJECT-default-rtdb.firebaseio.com',
};

let _auth: Auth | null = null;
let _db: Firestore | null = null;
let _rtdb: Database | null = null;
let _functions: Functions | null = null;
let _storage: FirebaseStorage | null = null;

if (USE_FIREBASE) {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  if (Platform.OS === 'web') {
    _auth = getAuth(app);
  } else {
    try {
      _auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
    } catch {
      _auth = getAuth(app);
    }
  }
  if (Platform.OS === 'web') {
    _db = getFirestore(app);
  } else {
    try {
      _db = initializeFirestore(app, { experimentalForceLongPolling: true });
    } catch {
      _db = getFirestore(app);
    }
  }
  _functions = getFunctions(app);
  _storage = getStorage(app);
  try { _rtdb = getDatabase(app); } catch { _rtdb = null; } // presence DB; null until databaseURL is set
}

export const auth = _auth as Auth;
export const db = _db as Firestore;
export const rtdb = _rtdb as Database;
export const functions = _functions as Functions;
export const storage = _storage as FirebaseStorage;

/* SDK-agnostic surface — every modular function + type the app uses, re-exported so call sites
   import from '@/lib/firebase' (not 'firebase/firestore'). firebase.native.ts mirrors this exact
   list against @react-native-firebase. KEEP THE TWO IN SYNC. */
export {
  getFirestore, collection, collectionGroup, doc, onSnapshot,
  getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc,
  query, where, orderBy, limit, startAfter, startAt, endAt, documentId,
  serverTimestamp, arrayUnion, arrayRemove, increment, deleteField,
  writeBatch, Timestamp,
} from 'firebase/firestore';
// RTDB (presence) surface — prefixed `rtdb*` to avoid colliding with Firestore/Storage names
// (`ref`, `serverTimestamp`, `get` exist in both). KEEP IN SYNC with firebase.native.ts.
export {
  getDatabase,
  ref as rtdbRef, onValue as rtdbOnValue, update as rtdbUpdate, set as rtdbSet,
  remove as rtdbRemove, onDisconnect as rtdbOnDisconnect, get as rtdbGet,
  serverTimestamp as rtdbServerTimestamp,
} from 'firebase/database';
export { getAuth, signInWithPhoneNumber, onAuthStateChanged, signOut } from 'firebase/auth';
export type { User, ConfirmationResult } from 'firebase/auth';
export { getFunctions, httpsCallable } from 'firebase/functions';
export { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
