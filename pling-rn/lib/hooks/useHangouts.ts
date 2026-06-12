import {
  collection, doc, updateDoc, addDoc,
  deleteDoc, arrayUnion, arrayRemove, serverTimestamp,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '@/lib/firebase';
import { logEvent } from '@/lib/events';
import type { Hangout, Rsvp } from '@/lib/types';

/* Join a private hangout by its share code. Read is members-only, so this goes through a
   callable Cloud Function (admin SDK) that looks up the code and adds you as a member. */
export async function joinHangoutByCode(code: string): Promise<{ id: string; title: string }> {
  const fn = httpsCallable(functions, 'joinByCode');
  const res = await fn({ code });
  return res.data as { id: string; title: string };
}

/* The hangouts LISTENER lives in lib/live.tsx (useMyHangouts) — one root-mounted stream shared
   by Home + Plans. Don't add a per-screen onSnapshot here; expo-router keeps tabs mounted, so a
   hook-level listener gets duplicated and doubles the Firestore read bill. */

export async function setRsvp(hangoutId: string, uid: string, choice: Rsvp) {
  await updateDoc(doc(db, 'hangouts', hangoutId), { [`rsvps.${uid}`]: choice });
  logEvent(uid, 'rsvp', { hangoutId, choice });
}

/** Host pins/updates the announcement note on a hangout. */
export async function updateHangoutNote(hangoutId: string, note: string) {
  await updateDoc(doc(db, 'hangouts', hangoutId), { note });
}

export async function addMember(hangoutId: string, uid: string) {
  await updateDoc(doc(db, 'hangouts', hangoutId), { members: arrayUnion(uid) });
  logEvent(uid, 'hangout_joined', { hangoutId });
}

export async function leaveHangout(hangoutId: string, uid: string) {
  await updateDoc(doc(db, 'hangouts', hangoutId), {
    members: arrayRemove(uid),
    [`rsvps.${uid}`]: 'cant',
  });
}

export async function deleteHangout(hangoutId: string) {
  await deleteDoc(doc(db, 'hangouts', hangoutId));
}

export async function createHangout(host: string, data: Omit<Hangout, 'id' | 'hostId' | 'createdAt' | 'rsvps' | 'members'> & { members?: string[] }) {
  // Firestore rejects ANY object containing `undefined` and aborts the whole write —
  // strip optional fields (groupName, note) that weren't supplied.
  const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
  const ref = await addDoc(collection(db, 'hangouts'), {
    ...clean,
    hostId: host,
    members: [host, ...(data.members ?? [])],
    rsvps: { [host]: 'going' },
    createdAt: serverTimestamp(),
  });
  logEvent(host, 'hangout_created', { hangoutId: ref.id, activity: data.title, place: data.place, withUids: data.members });
  return ref;
}
