import { useEffect, useState } from 'react';
import {
  collection, onSnapshot, query, where, orderBy, doc, setDoc, addDoc, updateDoc, deleteDoc, serverTimestamp,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '@/lib/firebase';
import { logEvent } from '@/lib/events';
import type { Pling } from '@/lib/types';

/* Fields a sender supplies; the rest (read/createdAt) are stamped here. */
export type NewPling = {
  toUid: string; fromUid: string; fromName: string;
  emoji: string; text: string; action: Pling['action'];
  hangoutId?: string; activity?: string;
};

/* Plings = the "New Plings" notification feed. Live docs in plings/{id} addressed to you
   (toUid == your uid). Friend requests are plings with action 'Add' — Accept writes the
   mutual friend edge, Decline just drops the pling. Other actions (Reply/Join) are handled
   in the UI (no in-app chat per CLAUDE.md). */
export function usePlings(uid: string | null) {
  const [plings, setPlings] = useState<Pling[]>([]);
  useEffect(() => {
    if (!uid) { setPlings([]); return; }
    const q = query(
      collection(db, 'plings'),
      where('toUid', '==', uid),
      orderBy('createdAt', 'desc'),
    );
    return onSnapshot(q, (snap) => {
      setPlings(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Pling, 'id'>) })));
    });
  }, [uid]);
  return plings;
}

/** Accept a friend-request pling: write the mutual edge, then drop the request. */
/* Accept via the acceptFriend Cloud Function — it writes BOTH friend edges + deletes the pling
   server-side after verifying the request is addressed to you. The client can no longer write a
   peer's friends list directly (that allowed forced, non-consensual friendship). */
export async function acceptFriendRequest(myUid: string, p: Pling) {
  await httpsCallable(functions, 'acceptFriend')({ plingId: p.id });
  logEvent(myUid, 'friend_added', { withUids: [p.fromUid] });
}

/** Decline a friend request (or dismiss any pling): just remove it. */
export async function dismissPling(plingId: string) {
  await deleteDoc(doc(db, 'plings', plingId));
}

/** Send a pling to someone — lands in their feed (and push, via the Cloud Function). */
export async function sendPling(p: NewPling) {
  const data: any = { ...p, read: false, createdAt: serverTimestamp() };
  if (data.hangoutId === undefined) delete data.hangoutId;
  if (data.activity === undefined) delete data.activity;
  await addDoc(collection(db, 'plings'), data);
  // 'Yes' plings are acceptance receipts; everything else is an outbound ping.
  logEvent(p.fromUid, p.action === 'Yes' ? 'pling_accepted' : 'pling_sent', { withUids: [p.toUid], activity: p.activity, hangoutId: p.hangoutId });
}

/** Mark a pling read (recipient-only per rules). */
export async function markPlingRead(plingId: string) {
  await updateDoc(doc(db, 'plings', plingId), { read: true });
}

/** Mark several plings read; ignores individual failures. */
export async function markAllRead(plingIds: string[]) {
  await Promise.all(plingIds.map((id) => markPlingRead(id).catch(() => {})));
}
