import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { storage } from '@/lib/firebase';

const AVATAR_PX = 512; // avatars render at 44–88px; 512 is plenty and stays crisp on retina

/* Upload a locally-picked image to Firebase Storage at avatars/{uid} and return its public
   download URL (stored on the user doc as photoURL, so it persists + is visible to friends).
   Downscales to ~512px first: a 1–3 MB phone photo becomes ~20–50 KB, which keeps Storage and
   per-view download bandwidth tiny. storage.rules caps uploads at 5 MB as a server-side backstop. */
export async function uploadAvatar(uid: string, uri: string): Promise<string> {
  const out = await manipulateAsync(uri, [{ resize: { width: AVATAR_PX } }], { compress: 0.8, format: SaveFormat.JPEG });
  const res = await fetch(out.uri);
  const blob = await res.blob();
  const r = ref(storage, `avatars/${uid}.jpg`);
  await uploadBytes(r, blob, { contentType: 'image/jpeg' });
  return getDownloadURL(r);
}
