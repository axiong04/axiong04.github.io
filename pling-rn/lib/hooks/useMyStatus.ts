import { useEffect, useState } from 'react';
import { doc, onSnapshot, updateDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { UserDoc, Availability } from '@/lib/types';

/** Your own user doc + a setter that writes status changes live. */
export function useMyStatus(uid: string | null) {
  const [me, setMe] = useState<UserDoc | null>(null);

  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, 'users', uid), (snap) => {
      setMe(snap.exists() ? ({ uid, ...snap.data() } as UserDoc) : null);
    });
  }, [uid]);

  async function setStatus(status: Availability, freeForMins: number | null) {
    if (!uid) return;
    const freeUntil =
      status === 'free' && freeForMins
        ? Timestamp.fromMillis(Date.now() + freeForMins * 60_000)
        : null;
    await updateDoc(doc(db, 'users', uid), { status, freeUntil, updatedAt: serverTimestamp() });
  }

  return { me, setStatus };
}
