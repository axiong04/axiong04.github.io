/* Bridge to the iOS hangout Live Activity (Lock Screen + Dynamic Island), backed by the local native
   module `PlingWidget` (modules/pling-widget). No-ops on web / Android / Expo Go / iOS < 16.2 / when
   the user has Live Activities disabled.

   DATA NOTE: the app has no per-person arrival / ETA tracking yet, so for now "on the way" = the
   hangout's RSVP-'going' members (no ETA → no ring fill), and "here" stays 0 until arrival tracking
   (location) lands. The rendering already supports both. */
import { requireOptionalNativeModule } from 'expo-modules-core';
import { gradForColor } from '@/theme/tokens';

type Native = {
  startHangoutActivity(json: string): string | null;
  updateHangoutActivity(json: string): void;
  endHangoutActivity(hangoutId: string): void;
  getPendingHangoutAction(): string | null;
  clearPendingHangoutAction(): void;
};
const native = requireOptionalNativeModule<Native>('PlingWidget');

export type LiveMember = { initial: string; colorA: string; colorB: string; etaMinutes: number | null };
export type LivePayload = {
  title: string;
  hangoutId: string;
  hereCount: number;
  onTheWayCount: number;
  members: LiveMember[]; // the on-the-way people (first few shown with rings)
  overflow: number;      // on-the-way people beyond those shown
};
export type PendingHangoutAction = { id: string; action: 'here' | 'cant'; atEpoch: number };

const MAX_RINGS = 3; // avatars shown before "+N"

type Person = { initials: string; avatarColor?: string; etaMinutes?: number | null };

/** Build the activity payload from a hangout's here / on-the-way people. Only on-the-way people who
    have a real ETA get a ring (a null ETA would render as a full "arrived" ring); everyone else is
    still counted in onTheWayCount and the "+N" overflow. */
export function buildHangoutPayload(args: {
  hangoutId: string;
  title: string;
  here: Person[];
  onTheWay: Person[];
}): LivePayload {
  const withEta = args.onTheWay.filter((m) => m.etaMinutes != null);
  const shown: LiveMember[] = withEta.slice(0, MAX_RINGS).map((m) => {
    const [colorA, colorB] = gradForColor(m.avatarColor);
    return { initial: (m.initials || '?').slice(0, 2), colorA, colorB, etaMinutes: m.etaMinutes ?? null };
  });
  return {
    title: args.title,
    hangoutId: args.hangoutId,
    hereCount: args.here.length,
    onTheWayCount: args.onTheWay.length,
    members: shown,
    overflow: Math.max(0, args.onTheWay.length - shown.length),
  };
}

/** Start (or restart) the Live Activity. Best-effort — never throws into the app. */
export function startHangoutLiveActivity(p: LivePayload): void {
  if (!native) return;
  try { native.startHangoutActivity(JSON.stringify(p)); } catch { /* never disrupt the app */ }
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
    return (a.action === 'here' || a.action === 'cant') && a.id ? a : null;
  } catch {
    return null;
  }
}
