/* Master switch for the data layer.
   false  -> screens use data/mock.ts + local useState (runs with zero backend).
   true   -> screens use the Firestore hooks (lib/hooks/*). Requires:
             1) real Firebase config in lib/firebase.ts (or app.json extra.firebase)
             2) Auth enabled + a signed-in user
             3) seeded data (see scripts/seed.ts / INTEGRATION.md)
   Flip to true only after those are done. */
export const USE_FIREBASE = false;

/** parse a duration label like "45 min" / "1 hr" into minutes (null = open-ended) */
export function durToMins(label: string): number | null {
  if (/turn it off/i.test(label)) return null;
  const h = label.match(/(\d+)\s*hr/);
  const m = label.match(/(\d+)\s*min/);
  if (!h && !m) return null;
  return (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0);
}
