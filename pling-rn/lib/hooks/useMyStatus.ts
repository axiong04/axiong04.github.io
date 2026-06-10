import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { logEvent } from '@/lib/events';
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
    logEvent(uid, status === 'free' ? 'status_free' : 'status_busy', { durationMins: freeForMins });
  }

  /** Merge-write arbitrary fields on your user doc (settings, name, geo, …). */
  async function setUserField(patch: Partial<UserDoc>) {
    if (!uid) return;
    await setDoc(doc(db, 'users', uid), patch, { merge: true });
  }

  // Auto-expire: when the free window ends, flip yourself to busy once (keeps presence honest).
  useEffect(() => {
    if (!uid || !me || me.status !== 'free' || !me.freeUntil) return;
    const ms = me.freeUntil.toMillis() - Date.now();
    if (ms <= 0) { setStatus('busy', null).catch(() => {}); return; }
    const t = setTimeout(() => setStatus('busy', null).catch(() => {}), Math.min(ms, 2_147_000_000));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, me?.status, me?.freeUntil?.toMillis?.()]);

  return { me, meReady, setStatus, setUserField };
}
