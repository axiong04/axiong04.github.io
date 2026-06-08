import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { UserDoc, Availability } from '@/lib/types';

/** Your own user doc + a setter that writes status changes live.
 *  `meReady` = the first snapshot has arrived (so `me === null` means "no doc", not "loading"). */
export function useMyStatus(uid: string | null) {
  const [me, setMe] = useState<UserDoc | null>(null);
  const [meReady, setMeReady] = useState(false);

  useEffect(() => {
    setMeReady(false);
    if (!uid) { setMe(null); return; }
    return onSnapshot(doc(db, 'users', uid), (snap) => {
      setMe(snap.exists() ? ({ uid, ...snap.data() } as UserDoc) : null);
      setMeReady(true);
    });
  }, [uid]);

  async function setStatus(status: Availability, freeForMins: number | null) {
    if (!uid) return;
    const freeUntil =
      status === 'free' && freeForMins
        ? Timestamp.fromMillis(Date.now() + freeForMins * 60_000)
        : null;
    // merge: create-or-update (never throws "no document to update")
    await setDoc(doc(db, 'users', uid), { status, freeUntil, updatedAt: serverTimestamp() }, { merge: true });
  }

  return { me, meReady, setStatus };
}
