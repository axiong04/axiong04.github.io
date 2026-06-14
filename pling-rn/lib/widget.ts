/* Bridge to the iOS home-screen widget. Mirrors the user's presence (status + own countdown + free
   friends) into the shared App Group container the widget reads, and drains status flips the widget
   made while the app was closed. Backed by the local native module `PlingWidget`
   (modules/pling-widget). No-ops on web / Android / Expo Go / any binary without the module. */
import { requireOptionalNativeModule } from 'expo-modules-core';
import { gradForColor } from '@/theme/tokens';
import type { Friend, UserDoc } from '@/lib/types';

type PlingWidgetNative = {
  setPresence(json: string): void;
  reload(): void;
  getPendingToggle(): string | null;
  clearPendingToggle(): void;
};

const native = requireOptionalNativeModule<PlingWidgetNative>('PlingWidget');

export type WidgetPendingToggle = { status: 'available' | 'busy'; atEpoch: number };

const epoch = (ts: { toMillis(): number } | null | undefined): number | null =>
  ts ? Math.round(ts.toMillis() / 1000) : null;

/** Build the JSON the widget decodes from the current me-doc + friend list. Only free friends, with
    their avatar gradient resolved to two hex stops + free-until in epoch seconds. */
export function buildWidgetPayload(me: UserDoc | null, friends: Friend[]) {
  const free = friends.filter((f) => f.status === 'free');
  return {
    status: me?.status === 'free' ? 'available' : 'busy',
    freeUntilEpoch: epoch(me?.freeUntil),
    friends: free.map((f) => {
      const [colorA, colorB] = gradForColor(f.avatarColor);
      return { id: f.uid, name: f.name, initials: f.initials, colorA, colorB, freeUntilEpoch: epoch(f.freeUntil) };
    }),
  };
}

/** Write presence into the shared container + refresh the widget. Best-effort. */
export function syncWidget(me: UserDoc | null, friends: Friend[]): void {
  if (!native) return;
  try {
    native.setPresence(JSON.stringify(buildWidgetPayload(me, friends)));
    native.reload();
  } catch {
    /* widget sync must never disrupt the app */
  }
}

/** Pull (and clear) a status flip the widget's App Intent left while the app was backgrounded. */
export function takeWidgetPendingToggle(): WidgetPendingToggle | null {
  if (!native) return null;
  try {
    const raw = native.getPendingToggle();
    if (!raw) return null;
    native.clearPendingToggle();
    const t = JSON.parse(raw) as WidgetPendingToggle;
    return t.status === 'available' || t.status === 'busy' ? t : null;
  } catch {
    return null;
  }
}
