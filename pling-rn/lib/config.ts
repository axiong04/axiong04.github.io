/* Master switch for the data layer.
   false  -> screens use data/mock.ts + local useState (runs with zero backend).
   true   -> screens use the Firestore hooks (lib/hooks/*). Requires:
             1) real Firebase config in lib/firebase.ts (or app.json extra.firebase)
             2) Auth enabled + a signed-in user
             3) seeded data (see scripts/seed.ts / INTEGRATION.md)
   Flip to true only after those are done. */
export const USE_FIREBASE = false ;

/* Presence layer source. false -> status/online come from the Firestore user doc (original path).
   true  -> presence reads come from RTDB (lib/presence) + onDisconnect offline; writes go to BOTH
            (dual-write), so flipping this back to false instantly reverts reads to Firestore with no
            data loss. Requires RTDB enabled + a dev build (@react-native-firebase/database). */
export const USE_RTDB_PRESENCE = false;

/** Working app name (per CLAUDE.md: keep it in one constant so a rename is trivial). */
export const APP_NAME = 'Pling';

/** Random hangout share code — replaces the old 4-char time-derived code (predictable + brute-able).
    6 chars from an unambiguous alphabet (no 0/O/1/I/L) → ~10^9 space; joinByCode is also rate-limited. */
export function makeJoinCode(len = 6): string {
  const ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < len; i++) s += ALPH[Math.floor(Math.random() * ALPH.length)];
  return s;
}

/** parse a duration label like "45 min" / "1 hr" into minutes (null = open-ended) */
export function durToMins(label: string): number | null {
  if (/turn it off/i.test(label)) return null;
  const h = label.match(/(\d+)\s*hr/);
  const m = label.match(/(\d+)\s*min/);
  if (!h && !m) return null;
  return (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0);
}
