import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import Constants from 'expo-constants';

/* Config comes from app.json -> expo.extra.firebase, or fill inline for a quick start.
   Get these from Firebase console -> Project settings -> Your apps (Web app). */
const fromExtra = (Constants.expoConfig?.extra as any)?.firebase ?? {};

const firebaseConfig = {
  apiKey: fromExtra.apiKey ?? 'YOUR_API_KEY',
  authDomain: fromExtra.authDomain ?? 'pling-xxxxx.firebaseapp.com',
  projectId: fromExtra.projectId ?? 'pling-xxxxx',
  storageBucket: fromExtra.storageBucket ?? 'pling-xxxxx.appspot.com',
  messagingSenderId: fromExtra.messagingSenderId ?? '000000000000',
  appId: fromExtra.appId ?? '1:000000000000:web:xxxxxxxx',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const auth = getAuth(app);
// NOTE: phone-auth on bare RN needs a reCAPTCHA/APN setup; for Expo Go start with
// email auth or expo-firebase-recaptcha. Swap to phone before launch (SMS cost cap: 10k/mo).
