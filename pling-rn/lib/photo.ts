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

const POST_PX = 1080;               // feed images render full-card width; 1080 is plenty
const POST_MAX_BYTES = 1024 * 1024; // hard 1 MB cap (mirrored server-side in storage.rules)

/* Compress a picked image until it fits under 1 MB, then upload to discover/{uid}.jpg.
   Tries decreasing JPEG quality; throws 'too-large' if even the lowest pass is over the cap
   (storage.rules enforces the same cap server-side, so this can't be bypassed). */
export async function uploadDiscoverImage(uid: string, uri: string): Promise<string> {
  let blob: Blob | null = null;
  for (const quality of [0.7, 0.5, 0.3]) {
    const out = await manipulateAsync(uri, [{ resize: { width: POST_PX } }], { compress: quality, format: SaveFormat.JPEG });
    const b = await (await fetch(out.uri)).blob();
    if (b.size <= POST_MAX_BYTES) { blob = b; break; }
  }
  if (!blob) throw new Error('too-large');
  const r = ref(storage, `discover/${uid}.jpg`);
  await uploadBytes(r, blob, { contentType: 'image/jpeg' });
  return getDownloadURL(r);
}
