import { useEffect, useState } from 'react';
import {
  collection, onSnapshot, query, where, doc, updateDoc, addDoc,
  deleteDoc, arrayUnion, arrayRemove, serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Hangout, Rsvp } from '@/lib/types';

/* Private, invite-only: you only ever query hangouts whose members array
   contains your uid. No discovery of others' hangouts. */
export function useHangouts(uid: string | null) {
  const [hangouts, setHangouts] = useState<Hangout[]>([]);

  useEffect(() => {
    if (!uid) return;
    const q = query(collection(db, 'hangouts'), where('members', 'array-contains', uid));
    return onSnapshot(q, (snap) => {
      setHangouts(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Hangout)));
    });
  }, [uid]);

  return hangouts;
}

export async function setRsvp(hangoutId: string, uid: string, choice: Rsvp) {
  await updateDoc(doc(db, 'hangouts', hangoutId), { [`rsvps.${uid}`]: choice });
}

export async function addMember(hangoutId: string, uid: string) {
  await updateDoc(doc(db, 'hangouts', hangoutId), { members: arrayUnion(uid) });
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
  return addDoc(collection(db, 'hangouts'), {
    ...data,
    hostId: host,
    members: [host, ...(data.members ?? [])],
    rsvps: { [host]: 'going' },
    createdAt: serverTimestamp(),
  });
}
