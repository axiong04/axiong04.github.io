import { useEffect, useState } from 'react';
import {
  collection, onSnapshot, doc, addDoc, updateDoc, arrayRemove,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '@/lib/firebase';
import { logEvent } from '@/lib/events';
import { makeJoinCode } from '@/lib/config';
import type { Group, GroupEvent, Rsvp } from '@/lib/types';

/* The groups LISTENER lives in lib/live.tsx (useMyGroups) — one root-mounted, background-paused
   stream. Events of the OPEN group still stream from here (bounded: one group at a time). */

/** Live events of one group (the open workspace). */
export function useGroupEvents(groupId: string | null) {
  const [events, setEvents] = useState<GroupEvent[]>([]);
  useEffect(() => {
    if (!groupId) { setEvents([]); return; }
    return onSnapshot(collection(db, 'groups', groupId, 'events'), (snap) => {
      setEvents(snap.docs.map((d) => ({ id: d.id, ...d.data() } as GroupEvent)));
    });
  }, [groupId]);
  return events;
}

/* NOTE: no `heat` field. Firestore rejects nested arrays (array-of-arrays) and aborts the
   whole write — that silent failure is why created groups never appeared in the console.
   Best-times heat is derived live from member schedules in groupToMock, never stored. */
export async function createGroup(name: string, emoji: string, memberUids: string[]) {
  const ref = await addDoc(collection(db, 'groups'), { name, emoji, members: memberUids, code: makeJoinCode() });
  logEvent(memberUids[0], 'group_created', { withUids: memberUids.slice(1) }); // creator is first uid
  return ref;
}

/** Leave a group — removes your own uid from members (rules allow member self-removal). */
export async function leaveGroup(groupId: string, uid: string) {
  await updateDoc(doc(db, 'groups', groupId), { members: arrayRemove(uid) });
  logEvent(uid, 'group_left', { groupId });
}

/* Join a group by its share code. Group read is members-only, so this goes through a callable
   Cloud Function (admin SDK) that looks up the code and adds you — same path as hangout joinByCode. */
export async function joinGroupByCode(code: string): Promise<{ id: string; name: string }> {
  const fn = httpsCallable(functions, 'joinGroupByCode');
  const res = await fn({ code });
  return res.data as { id: string; name: string };
}

export async function proposeEvent(groupId: string, ev: Omit<GroupEvent, 'id'>) {
  const ref = await addDoc(collection(db, 'groups', groupId, 'events'), ev);
  const host = Object.keys(ev.rsvps ?? {})[0]; // proposer is the first (going) rsvp
  logEvent(host, 'event_proposed', { activity: ev.title, place: ev.place });
  return ref;
}

export async function setEventRsvp(groupId: string, eventId: string, uid: string, choice: Rsvp) {
  await updateDoc(doc(db, 'groups', groupId, 'events', eventId), { [`rsvps.${uid}`]: choice });
  logEvent(uid, 'event_rsvp', { choice });
}
