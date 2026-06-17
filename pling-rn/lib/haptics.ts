import * as Haptics from 'expo-haptics';

/* Soft-by-default haptics.

   Gated on the user's `haptics` pref (kept in sync via setHapticsEnabled). The OS gates too: if iOS
   "System Haptics" is off the generators no-op on their own — we can't read that toggle from JS, so we
   lean on the OS for the system gate and use the pref for app-level control.

   Defaults are gentle: selection() for toggles/pickers, light() for ordinary confirmations. The only
   stronger cue is success(), reserved for the slide-to-Available lock-in. Everything is best-effort —
   never throws into the UI, no-ops on web / when disabled. Don't add these to scrolls or minor taps. */
let enabled = true;
export function setHapticsEnabled(on: boolean) { enabled = on; }

/** Toggles, segmented controls, pickers. */
export function selection() { if (enabled) Haptics.selectionAsync().catch(() => {}); }
/** Ordinary consequential confirmations (light tap). */
export function light() { if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); }
/** Reserved: the slide-to-Available lock-in ONLY — the one moment worth a stronger cue. */
export function success() { if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }
