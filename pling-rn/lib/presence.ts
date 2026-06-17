import { rtdb, rtdbRef, rtdbOnValue, rtdbUpdate, rtdbOnDisconnect, rtdbServerTimestamp } from '@/lib/firebase';
import type { Availability } from '@/lib/types';

/* Realtime presence layer (RTDB), separate from Firestore.

   WHY RTDB: presence (status / freeUntil / online) is the app's highest-churn data. Firestore bills
   per document read — every friend's status flip is a read per listener, which blows past the 50k/day
   free cap fast. RTDB is billed by bandwidth (tiny JSON), not per-op, and gives real `onDisconnect`
   offline detection. So presence moves here; profile/hangouts/plans/plings stay on Firestore.

   One RTDB socket multiplexes all the per-friend listeners (the free-tier 100-connection cap = 100
   concurrent USERS, not listeners). Nothing here runs until P2/P3 wires it into live.tsx.

   NATIVE ONLY in live mode — @react-native-firebase/database needs a dev build (like the rest of
   RNFirebase). No-ops would throw if called without `rtdb`, so callers gate on USE_FIREBASE. */

export type Presence = { status: Availability; freeUntil: number | null; online: boolean; updatedAt?: number };

const PRESENCE_CAP = 40; // mirror live.tsx — cap the number of live child listeners
const path = (uid: string) => `presence/${uid}`;

/** Mark me online + register auto-offline on socket drop (onDisconnect). Call on sign-in / foreground. */
export async function goOnline(uid: string): Promise<void> {
  const r = rtdbRef(rtdb, path(uid));
  // Register the disconnect handler FIRST so a drop between the two writes still flips us offline.
  await rtdbOnDisconnect(r).update({ online: false, updatedAt: rtdbServerTimestamp() });
  await rtdbUpdate(r, { online: true, updatedAt: rtdbServerTimestamp() });
}

/** Explicitly mark offline (e.g. on app background) — onDisconnect still covers a hard kill. */
export async function goOffline(uid: string): Promise<void> {
  await rtdbUpdate(rtdbRef(rtdb, path(uid)), { online: false, updatedAt: rtdbServerTimestamp() });
}

/** Write my availability — the high-churn presence write (RTDB, not the Firestore user doc). */
export async function setPresenceStatus(uid: string, status: Availability, freeUntilMs: number | null): Promise<void> {
  await rtdbUpdate(rtdbRef(rtdb, path(uid)), { status, freeUntil: freeUntilMs, updatedAt: rtdbServerTimestamp() });
}

/** Live-watch presence for a set of uids → uid→Presence map. Returns an unsubscribe. */
export function watchPresence(uids: string[], cb: (map: Map<string, Presence>) => void, cap = PRESENCE_CAP): () => void {
  const map = new Map<string, Presence>();
  const subs = uids.slice(0, cap).map((uid) =>
    rtdbOnValue(rtdbRef(rtdb, path(uid)), (snap: any) => {
      const v = (snap.val() ?? null) as Partial<Presence> | null;
      map.set(uid, {
        status: (v?.status ?? 'offline') as Availability,
        freeUntil: v?.freeUntil ?? null,
        online: !!v?.online,
        updatedAt: v?.updatedAt,
      });
      cb(new Map(map));
    }),
  );
  return () => subs.forEach((u) => { try { u(); } catch { /* */ } });
}
