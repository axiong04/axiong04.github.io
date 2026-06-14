/* NATIVE Firebase entry (iOS/Android) — @react-native-firebase modular API.
   Metro resolves this in place of firebase.ts on native; the two expose an IDENTICAL surface
   (`db/auth/functions/storage` + modular functions) so every call site imports SDK-agnostically
   from '@/lib/firebase'. RNFirebase auto-initializes the default app from the native config
   (GoogleService-Info.plist / google-services.json) at startup — no firebaseConfig/initializeApp
   here. Gives native disk persistence (offline cache) + reliable on-device phone auth (APNs),
   neither of which the JS SDK can do on a device.
   KEEP THE RE-EXPORT LIST IN SYNC WITH firebase.ts. */
import { getApp } from '@react-native-firebase/app';
import { getFirestore } from '@react-native-firebase/firestore';
import { getAuth, type FirebaseAuthTypes } from '@react-native-firebase/auth';
import { getFunctions } from '@react-native-firebase/functions';
import { getStorage } from '@react-native-firebase/storage';
import { USE_FIREBASE } from './config';

// firebaseConfig is web-only (JS SDK reCAPTCHA). Native reads native config files; export a stub so
// the shared import in auth.tsx still resolves.
export const firebaseConfig = {} as Record<string, string>;

// Use the SDK's own return types (avoids Firestore-vs-Module mismatch); non-null cast for call sites.
const app = USE_FIREBASE ? getApp() : null;
export const db = (app ? getFirestore(app) : null) as ReturnType<typeof getFirestore>;
export const auth = (app ? getAuth(app) : null) as ReturnType<typeof getAuth>;
export const functions = (app ? getFunctions(app) : null) as ReturnType<typeof getFunctions>;
export const storage = (app ? getStorage(app) : null) as ReturnType<typeof getStorage>;

export {
  getFirestore, collection, collectionGroup, doc, onSnapshot,
  getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc,
  query, where, orderBy, limit, startAfter, startAt, endAt, documentId,
  serverTimestamp, arrayUnion, arrayRemove, increment, deleteField,
  writeBatch, Timestamp,
} from '@react-native-firebase/firestore';
export { getAuth, signInWithPhoneNumber, onAuthStateChanged, signOut } from '@react-native-firebase/auth';
export { getFunctions, httpsCallable } from '@react-native-firebase/functions';
export { getStorage, ref, uploadBytes, getDownloadURL } from '@react-native-firebase/storage';

// Type aliases matching firebase.ts's exported type names (RNFirebase namespaces).
export type User = FirebaseAuthTypes.User;
export type ConfirmationResult = FirebaseAuthTypes.ConfirmationResult;
