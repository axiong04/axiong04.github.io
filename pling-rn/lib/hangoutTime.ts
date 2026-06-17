/* Hangout timing — countdown + auto-expiry, all derived from a real start timestamp (`startAt`).
   Hangouts created before startAt existed (or seeded demo ones) have no start → they never auto-
   expire and show no countdown (the static `when` label still renders). */

const DEFAULT_DUR_MINS = 120; // assume 2h for open-ended (durationMins === null) hangouts
const GRACE_MS = 2 * 60 * 60_000; // auto-delete TWO hours AFTER the hangout finishes

export function hangoutEndMs(startMs: number, durationMins: number | null): number {
  return startMs + (durationMins ?? DEFAULT_DUR_MINS) * 60_000;
}

/** True once the hangout has been finished for over two hours → safe to delete. Legacy (no start) never expires. */
export function isHangoutExpired(startMs: number | null | undefined, durationMins: number | null, now = Date.now()): boolean {
  if (startMs == null) return false;
  return now >= hangoutEndMs(startMs, durationMins) + GRACE_MS;
}

/** True once the hangout's end time has passed (no grace) — the point we archive it to history.
    Still within the delete-grace, so it remains in the live list while every member's client archives. */
export function isHangoutEnded(startMs: number | null | undefined, durationMins: number | null, now = Date.now()): boolean {
  if (startMs == null) return false;
  return now >= hangoutEndMs(startMs, durationMins);
}

function fmtGap(mins: number): string {
  if (mins >= 1440) { const d = Math.round(mins / 1440); return `${d}d`; }
  if (mins >= 60) { const h = Math.floor(mins / 60), m = mins % 60; return m ? `${h}h ${m}m` : `${h}h`; }
  return `${Math.max(1, mins)}m`;
}

/** Live label: "in 2h 15m" before start, "happening now" / "ends in 40m" during, "ended" after.
    Empty string when there's no start timestamp (legacy hangout). */
export function hangoutCountdown(startMs: number | null | undefined, durationMins: number | null, now = Date.now()): string {
  if (startMs == null) return '';
  if (now < startMs) return `in ${fmtGap(Math.round((startMs - now) / 60_000))}`;
  const endMs = hangoutEndMs(startMs, durationMins);
  if (now < endMs) {
    const left = Math.round((endMs - now) / 60_000);
    return left <= 1 ? 'happening now' : `ends in ${fmtGap(left)}`;
  }
  return 'ended';
}
