import { useEffect, useState } from 'react';
import {
  collection, onSnapshot, query, where, orderBy, doc, setDoc, deleteDoc, serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Pling } from '@/lib/types';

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
export async function acceptFriendRequest(myUid: string, p: Pling) {
  const since = serverTimestamp();
  await setDoc(doc(db, 'users', myUid, 'friends', p.fromUid), { since });
  await setDoc(doc(db, 'users', p.fromUid, 'friends', myUid), { since });
  await deleteDoc(doc(db, 'plings', p.id));
}

/** Decline a friend request (or dismiss any pling): just remove it. */
export async function dismissPling(plingId: string) {
  await deleteDoc(doc(db, 'plings', plingId));
}
