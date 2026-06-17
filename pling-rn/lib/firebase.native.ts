/* NATIVE Firebase entry (iOS/Android) — @react-native-firebase modular API.
   Metro resolves this in place of firebase.ts on native; the two expose an IDENTICAL surface
   (`db/auth/functions/storage` + modular functions) so every call site imports SDK-agnostically
   from '@/lib/firebase'. RNFirebase auto-initializes the default app from the native config
   (GoogleService-Info.plist / google-services.json) at startup — no firebaseConfig/initializeApp
   here. Gives native disk persistence (offline cache) + reliable on-device phone auth (APNs),
   neither of which the JS SDK can do on a device.
   KEEP THE RE-EXPORT LIST IN SYNC WITH firebase.ts.

   EXPO GO NOTE: the @react-native-firebase packages bind to native modules (RNFBAppModule, …) that
   only exist in a dev build / standalone app, NOT in Expo Go. A top-level `import` of them throws
   "Native module RNFBAppModule not found" at module-eval time — before any flag is read — which
   also breaks every route that transitively imports this file (the "missing default export" warns).
   So we LAZILY `require` them, gated on USE_FIREBASE. With USE_FIREBASE=false the native packages are
   never loaded, and the app runs in Expo Go on mock data. Live native Firebase needs a dev build. */
import { USE_FIREBASE } from './config';
import type { FirebaseAuthTypes } from '@react-native-firebase/auth'; // type-only → erased, no native access

// Pull every modular fn/class we re-export into one map — but only when actually using Firebase, so
// Expo Go (mock mode) never requires the native packages. Keys don't collide across the 5 packages.
const M: any = {};
if (USE_FIREBASE) {
  Object.assign(
    M,
    require('@react-native-firebase/app'),
    require('@react-native-firebase/firestore'),
    require('@react-native-firebase/auth'),
    require('@react-native-firebase/functions'),
    require('@react-native-firebase/storage'),
  );
}
// RTDB kept in a SEPARATE map: @react-native-firebase/database also exports `ref` (+ `get`,
// `serverTimestamp`), which would clobber storage's `ref` in M. Pull its fns off D instead.
const D: any = {};
if (USE_FIREBASE) Object.assign(D, require('@react-native-firebase/database'));

/* Pure-JS fallbacks for mock mode (USE_FIREBASE=false). The native RNFB packages aren't loaded in
   Expo Go, so their Timestamp / FieldValue helpers are absent — but mock data (e.g. MOCK_DISCOVER)
   constructs Timestamps AT MODULE LOAD. Without these, `Timestamp.fromMillis` is a call on undefined,
   the importing route throws, and its tab silently disappears. These shims mirror the slice of the
   Firestore API the app uses to BUILD data (not to run DB ops), so mock screens render on a device
   exactly like they do on web (where the JS SDK always provides the real classes). */
class ShimTimestamp {
  constructor(public seconds: number, public nanoseconds: number) {}
  static now() { return ShimTimestamp.fromMillis(Date.now()); }
  static fromMillis(ms: number) { return new ShimTimestamp(Math.floor(ms / 1000), (ms % 1000) * 1e6); }
  static fromDate(d: Date) { return ShimTimestamp.fromMillis(d.getTime()); }
  toMillis() { return this.seconds * 1000 + Math.round(this.nanoseconds / 1e6); }
  toDate() { return new Date(this.toMillis()); }
}

// firebaseConfig is web-only (JS SDK reCAPTCHA). Native reads native config files; export a stub so
// the shared import in auth.tsx still resolves.
export const firebaseConfig = {} as Record<string, string>;

// Singletons (null in mock mode — no call site touches them when USE_FIREBASE is false).
const app = USE_FIREBASE ? M.getApp() : null;
export const db = (app ? M.getFirestore(app) : null) as any;
export const auth = (app ? M.getAuth(app) : null) as any;
export const functions = (app ? M.getFunctions(app) : null) as any;
export const storage = (app ? M.getStorage(app) : null) as any;
export const rtdb = (app ? D.getDatabase(app) : null) as any; // presence DB (native disk-cached)
// Offline persistence for presence — must be set once, before any other RTDB op (module load is ideal).
if (rtdb) { try { rtdb.setPersistenceEnabled(true); } catch { /* already set / unsupported */ } }

// Modular surface — runtime bindings off M (undefined in mock mode; never invoked there).
// KEEP IN SYNC with firebase.ts.
export const getFirestore = M.getFirestore;
export const collection = M.collection;
export const collectionGroup = M.collectionGroup;
export const doc = M.doc;
export const onSnapshot = M.onSnapshot;
export const getDoc = M.getDoc;
export const getDocs = M.getDocs;
export const setDoc = M.setDoc;
export const updateDoc = M.updateDoc;
export const addDoc = M.addDoc;
export const deleteDoc = M.deleteDoc;
export const query = M.query;
export const where = M.where;
export const orderBy = M.orderBy;
export const limit = M.limit;
export const startAfter = M.startAfter;
export const startAt = M.startAt;
export const endAt = M.endAt;
export const documentId = M.documentId;
// Data-construction helpers: real RNFB in live mode, pure-JS fallbacks in mock so module-load mock
// data (and any non-gated runtime use) works on a device without the native packages.
export const serverTimestamp = USE_FIREBASE ? M.serverTimestamp : () => ShimTimestamp.now();
export const arrayUnion = USE_FIREBASE ? M.arrayUnion : (...v: any[]) => v;
export const arrayRemove = USE_FIREBASE ? M.arrayRemove : (...v: any[]) => v;
export const increment = USE_FIREBASE ? M.increment : (n: number) => n;
export const deleteField = USE_FIREBASE ? M.deleteField : () => undefined;
export const writeBatch = M.writeBatch;
export const Timestamp = (USE_FIREBASE ? M.Timestamp : ShimTimestamp) as any;
export const getAuth = M.getAuth;
export const signInWithPhoneNumber = M.signInWithPhoneNumber;
export const onAuthStateChanged = M.onAuthStateChanged;
export const signOut = M.signOut;
export const getFunctions = M.getFunctions;
export const httpsCallable = M.httpsCallable;
export const getStorage = M.getStorage;
export const ref = M.ref;
export const uploadBytes = M.uploadBytes;
export const getDownloadURL = M.getDownloadURL;
// RTDB (presence) surface — off D, prefixed to mirror firebase.ts. KEEP IN SYNC.
export const getDatabase = D.getDatabase;
export const rtdbRef = D.ref;
export const rtdbOnValue = D.onValue;
export const rtdbUpdate = D.update;
export const rtdbSet = D.set;
export const rtdbRemove = D.remove;
export const rtdbOnDisconnect = D.onDisconnect;
export const rtdbGet = D.get;
export const rtdbServerTimestamp = D.serverTimestamp;

// Type aliases matching firebase.ts's exported type names (RNFirebase namespaces).
export type User = FirebaseAuthTypes.User;
export type ConfirmationResult = FirebaseAuthTypes.ConfirmationResult;
