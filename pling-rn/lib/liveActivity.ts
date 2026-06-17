/* Bridge to the iOS hangout Live Activity (Lock Screen + Dynamic Island), backed by the local native
   module `PlingWidget` (modules/pling-widget). No-ops on web / Android / Expo Go / iOS < 16.2 / when
   the user has Live Activities disabled.

   DATA NOTE: the app has no per-person arrival / ETA tracking yet, so for now "on the way" = the
   hangout's RSVP-'going' members (no ETA → no ring fill), and "here" stays 0 until arrival tracking
   (location) lands. The rendering already supports both. */
import { requireOptionalNativeModule } from 'expo-modules-core';
import { gradForColor } from '@/theme/tokens';

type Native = {
  startHangoutActivity(json: string): Promise<string | null>; // AsyncFunction (awaits the dedup end)
  updateHangoutActivity(json: string): void;
  endHangoutActivity(hangoutId: string): void;
  getPendingHangoutAction(): string | null;
  clearPendingHangoutAction(): void;
};
const native = requireOptionalNativeModule<Native>('PlingWidget');

export type MyState = 'idle' | 'onway' | 'here';
export type LiveMember = { initial: string; name?: string; colorA: string; colorB: string; etaMinutes: number | null };
export type LivePayload = {
  title: string;
  hangoutId: string;
  place?: string;        // venue short name — 1-on-1 subline ("heading to Berry Café")
  hereCount: number;     // arrived (green)
  onTheWayCount: number; // tapped "On my way" (amber)
  totalCount: number;    // ring baseline = here + on-the-way + no-reply remainder
  members: LiveMember[]; // the OTHER members' avatars (capped, then "+N")
  overflow: number;
  myState: MyState;      // my own status — drives the buttons + the 1-on-1 your-status row
  staleEpoch?: number;   // secs since 1970 the card's data goes stale (hangout end); omit = never
  etaDeadlineEpoch?: number; // secs since 1970 — aggregate "everyone here by" deadline (longest ETA)
};
export type PendingHangoutAction = { id: string; action: 'here' | 'cant' | 'onway'; atEpoch: number };

const MAX_AVATARS = 3; // avatars shown before "+N" (spec: cap ~3 visible)

type Person = { initials: string; name?: string; avatarColor?: string; etaMinutes?: number | null };

/** Build the activity payload. `crew` = the OTHER members (avatars, capped at MAX_AVATARS → "+N");
    hereCount/onTheWayCount/totalCount drive the status counts + the ring arcs (green = here, amber =
    on-the-way, gray = the no-reply remainder). `myState` drives the buttons + the 1-on-1 your-status row. */
export function buildHangoutPayload(args: {
  hangoutId: string;
  title: string;
  place?: string;
  crew: Person[];
  hereCount: number;
  onTheWayCount: number;
  totalCount: number;
  myState: MyState;
  endsAtMs?: number;      // hangout end → card stale date (closed-app card doesn't freeze fresh forever)
  etaDeadlineMs?: number; // aggregate "everyone here by" deadline (ms) → SwiftUI loose countdown
}): LivePayload {
  const shown: LiveMember[] = args.crew.slice(0, MAX_AVATARS).map((m) => {
    const [colorA, colorB] = gradForColor(m.avatarColor);
    return { initial: (m.initials || '?').slice(0, 2), name: m.name, colorA, colorB, etaMinutes: m.etaMinutes ?? null };
  });
  return {
    title: args.title,
    hangoutId: args.hangoutId,
    place: args.place,
    hereCount: args.hereCount,
    onTheWayCount: args.onTheWayCount,
    totalCount: args.totalCount,
    members: shown,
    overflow: Math.max(0, args.crew.length - shown.length),
    myState: args.myState,
    staleEpoch: args.endsAtMs != null ? Math.round(args.endsAtMs / 1000) : undefined,
    etaDeadlineEpoch: args.etaDeadlineMs != null ? Math.round(args.etaDeadlineMs / 1000) : undefined,
  };
}

/** Start (or restart) the Live Activity. Best-effort — never throws into the app. */
export function startHangoutLiveActivity(p: LivePayload): void {
  if (!native) return;
  // AsyncFunction now → fire-and-forget; swallow both sync throws and the (never-rejecting) promise.
  try { void Promise.resolve(native.startHangoutActivity(JSON.stringify(p))).catch(() => {}); } catch { /* */ }
}
export function updateHangoutLiveActivity(p: LivePayload): void {
  if (!native) return;
  try { native.updateHangoutActivity(JSON.stringify(p)); } catch { /* */ }
}
export function endHangoutLiveActivity(hangoutId: string): void {
  if (!native) return;
  try { native.endHangoutActivity(hangoutId); } catch { /* */ }
}

/** Pull (and clear) an "I'm here" / "Can't make it" the Live Activity buttons left while closed. */
export function takePendingHangoutAction(): PendingHangoutAction | null {
  if (!native) return null;
  try {
    const raw = native.getPendingHangoutAction();
    if (!raw) return null;
    native.clearPendingHangoutAction();
    const a = JSON.parse(raw) as PendingHangoutAction;
    return (a.action === 'here' || a.action === 'cant' || a.action === 'onway') && a.id ? a : null;
  } catch {
    return null;
  }
}
