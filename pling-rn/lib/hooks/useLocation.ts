import { useEffect, useRef } from 'react';
import * as Location from 'expo-location';
import type { Geo } from '@/lib/location';

/* Minimum move (metres) before we re-write the user's geo. 125m is well above the
   ~50–150m error radius of Accuracy.Balanced (wifi/cell triangulation), so sensor
   drift alone won't trigger a spurious update. On a college campus 125m ≈ crossing
   one building — a genuinely new position worth broadcasting. */
const DISTANCE_INTERVAL_M = 125;

/**
 * When `enabled` is true:
 *  1. Reads last-known cached position immediately (zero radio cost).
 *  2. Starts a watchPositionAsync listener that fires only after the user moves
 *     DISTANCE_INTERVAL_M metres — Accuracy.Balanced uses wifi/cell, not the GPS
 *     chip, so battery impact is minimal.
 *  3. Reverse-geocodes each fix to a short place label (best-effort; empty string on fail).
 *  4. Calls onUpdate(geo, place) for both the initial snap and every subsequent move.
 *
 * Permission is NOT re-requested here — callers must call requestForegroundPermissionsAsync
 * (via getDeviceLocation) before enabling. If permission is missing, the hook is a no-op.
 *
 * The watch pauses when the app is backgrounded and resumes on foreground — fine for
 * this use case; staleness while backgrounded is acceptable.
 */
export function useLocationWatch(
  enabled: boolean,
  onUpdate: (geo: Geo, place: string) => void,
) {
  // Ref so the watch callback always calls the latest onUpdate without restarting the
  // subscription on every render (avoids the location permission dialog re-triggering).
  const cbRef = useRef(onUpdate);
  useEffect(() => { cbRef.current = onUpdate; });

  useEffect(() => {
    if (!enabled) return;

    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;

    async function revGeo(lat: number, lng: number): Promise<string> {
      try {
        const g = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
        const a = g[0];
        return a ? [a.name, a.city].filter(Boolean).join(', ') : '';
      } catch {
        return '';
      }
    }

    async function start() {
      // Don't re-prompt — just skip if permission was denied.
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted' || cancelled) return;

      // Initial snap: prefer cheap cached position (up to 10 min old, ≤500m accuracy).
      try {
        const cached = await Location.getLastKnownPositionAsync({ maxAge: 600_000, requiredAccuracy: 500 });
        if (cached && !cancelled) {
          const { latitude: lat, longitude: lng } = cached.coords;
          cbRef.current({ lat, lng }, await revGeo(lat, lng));
        }
      } catch { /* no cached position — watch will provide the first fix */ }

      if (cancelled) return;

      // Watch: only fires after DISTANCE_INTERVAL_M metres of real movement.
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, distanceInterval: DISTANCE_INTERVAL_M },
        async (loc) => {
          const { latitude: lat, longitude: lng } = loc.coords;
          cbRef.current({ lat, lng }, await revGeo(lat, lng));
        },
      );
    }

    start().catch(() => { /* permission denied or location unavailable — silent */ });

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [enabled]); // restarts only when location sharing is toggled on/off
}
