import { collection, addDoc, serverTimestamp } from '@/lib/firebase';
import { db } from '@/lib/firebase';
import { USE_FIREBASE } from '@/lib/config';

/* Append-only behavioural event log. The fuel for future habit/preference features — who you
   accept, what activities + times you say yes to, recurring co-attendance. We LOG now and read
   later: heuristics over real signal beat a model trained on nothing (and beat seeded fake data).
   Writes are fire-and-forget — analytics must NEVER disrupt or block a user action. */

export type EventType =
  | 'status_free' | 'status_busy'
  | 'pling_sent' | 'pling_accepted'
  | 'friend_added'
  | 'hangout_created' | 'hangout_joined' | 'hangout_started' | 'hangout_ended' | 'rsvp'
  | 'group_created' | 'group_joined' | 'group_left' | 'event_proposed' | 'event_rsvp';

/* Optional context. dow (0-6) + hour (0-23) are stamped automatically so time-of-day / day-of-week
   habits fall straight out of aggregation. withUids = who the action involved (co-attendance graph). */
export type EventCtx = {
  activity?: string;
  withUids?: string[];
  place?: string;
  geo?: { lat: number; lng: number };
  hangoutId?: string;
  groupId?: string;
  choice?: string;
  durationMins?: number | null;
};

function clean<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

/* Volatile types fire on every toggle — collapse rapid repeats so flipping the status slider a
   few times in a row writes once, not N times. Deliberate discrete actions (pings, RSVPs, joins,
   creates) are NEVER throttled — each is real signal. */
const THROTTLED: ReadonlySet<EventType> = new Set(['status_free', 'status_busy']);
const THROTTLE_MS = 5_000;
const lastFired = new Map<string, number>();

/**
 * Record one behavioural event. No-op in mock mode or without a uid. Swallows all errors —
 * a failed log must never surface to the user or break the action that triggered it.
 */
export async function logEvent(uid: string | null | undefined, type: EventType, ctx: EventCtx = {}): Promise<void> {
  if (!USE_FIREBASE || !uid) return;
  if (THROTTLED.has(type)) {
    const now = Date.now();
    const last = lastFired.get(type) ?? 0;
    if (now - last < THROTTLE_MS) return; // dropped: a near-identical status event just fired
    lastFired.set(type, now);
  }
  try {
    const d = new Date();
    await addDoc(collection(db, 'events'), clean({
      uid, type,
      ...ctx,
      dow: d.getDay(), hour: d.getHours(),
      createdAt: serverTimestamp(),
    } as Record<string, unknown>));
  } catch {
    /* best-effort analytics — intentionally silent */
  }
}
