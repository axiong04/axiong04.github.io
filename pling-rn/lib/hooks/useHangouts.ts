import {
  collection, doc, updateDoc, addDoc,
  deleteDoc, arrayUnion, arrayRemove, serverTimestamp,
} from '@/lib/firebase';
import { httpsCallable } from '@/lib/firebase';
import { db, functions } from '@/lib/firebase';
import { logEvent } from '@/lib/events';
import { geocodePlace } from '@/lib/location';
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

/** A member writes their own straight-line ETA / arrival to a hangout (drives the Live Activity). */
export async function setArrival(hangoutId: string, uid: string, eta: number, arrived: boolean) {
  await updateDoc(doc(db, 'hangouts', hangoutId), {
    [`arrivals.${uid}`]: { eta, arrived, at: serverTimestamp() },
  });
}

/** Host pins/updates the announcement note on a hangout. */
export async function updateHangoutNote(hangoutId: string, note: string) {
  await updateDoc(doc(db, 'hangouts', hangoutId), { note });
}

export async function addMember(hangoutId: string, uid: string) {
  await updateDoc(doc(db, 'hangouts', hangoutId), { members: arrayUnion(uid) });
  logEvent(uid, 'hangout_joined', { hangoutId });
}

/** Flip a hangout LIVE → the Live Activity fires on every going member's device. Any member may call
    it (#1); idempotent by convention — callers guard on `state !== 'live'` so a second presser just
    rides their own going RSVP. Also stamps the starter as going so they're counted + see their LA. */
export async function startHangout(hangoutId: string, uid: string) {
  await updateDoc(doc(db, 'hangouts', hangoutId), {
    state: 'live', startedBy: uid, startedAt: serverTimestamp(), [`rsvps.${uid}`]: 'going',
  });
  logEvent(uid, 'hangout_started', { hangoutId });
}

/** End a live hangout (host, or auto-end past its duration) → every member's LA ends. */
export async function endHangout(hangoutId: string, uid?: string) {
  await updateDoc(doc(db, 'hangouts', hangoutId), { state: 'ended', endedAt: serverTimestamp() });
  if (uid) logEvent(uid, 'hangout_ended', { hangoutId });
}

/** Decline a spontaneous hangout REQUEST — drop yourself from the guest list + mark your RSVP 'cant'.
    (The "X declined" ping back to the host is sent from the notification UI, which knows the sender.) */
export async function declineHangout(hangoutId: string, uid: string) {
  await updateDoc(doc(db, 'hangouts', hangoutId), { members: arrayRemove(uid), [`rsvps.${uid}`]: 'cant' });
}

/** Hop into an already-LIVE hangout (a "maybe"/late decider tapping Join now) → become 'going' so your
    own Live Activity fires. (The "X joined" heads-up to the going crew is sent from the calling UI.) */
export async function joinLiveHangout(hangoutId: string, uid: string) {
  await updateDoc(doc(db, 'hangouts', hangoutId), { members: arrayUnion(uid), [`rsvps.${uid}`]: 'going' });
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

export async function createHangout(host: string, data: Omit<Hangout, 'id' | 'hostId' | 'createdAt' | 'rsvps' | 'members' | 'state'> & { members?: string[]; state?: Hangout['state'] }) {
  // Firestore rejects ANY object containing `undefined` and aborts the whole write —
  // strip optional fields (groupName, note) that weren't supplied.
  const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) as Record<string, any>;
  // Geocode the venue so members can compute ETA / arrival (best-effort; fine if it fails → no ETA).
  if (clean.geo === undefined && typeof clean.place === 'string' && clean.place.trim()) {
    const geo = await geocodePlace(clean.place);
    if (geo) clean.geo = geo;
  }
  const ref = await addDoc(collection(db, 'hangouts'), {
    ...clean,
    hostId: host,
    members: [host, ...(data.members ?? [])],
    rsvps: { [host]: 'going' },
    state: data.state ?? 'open', // plans collect RSVPs; a spontaneous ping passes 'pending'
    createdAt: serverTimestamp(),
  });
  logEvent(host, 'hangout_created', { hangoutId: ref.id, activity: data.title, place: data.place, withUids: data.members });
  return ref;
}
