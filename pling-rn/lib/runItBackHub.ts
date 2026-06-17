/* Tiny event hub for "run it back" — re-launch a past hangout, prefilling the Home start-a-hangout
   form. The form lives in the Home screen (always mounted), so both surfaces fire one shared action:
     · Home's RECENT tiles call runItBack(record) directly (already on Home).
     · Plans' "Run it back" navigates to Home (focuses its Modal VC) then calls runItBack(record).
   Mirrors lib/settingsHub.ts / lib/linkup.ts. */
import type { HangoutHistory } from '@/lib/types';

let listener: ((record: HangoutHistory) => void) | null = null;

/** Home registers here (single subscriber). Returns an unsubscribe. */
export function onRunItBack(fn: (record: HangoutHistory) => void): () => void {
  listener = fn;
  return () => { if (listener === fn) listener = null; };
}

/** Re-launch a past hangout (no-op if Home isn't mounted yet). */
export function runItBack(record: HangoutHistory) { listener?.(record); }
