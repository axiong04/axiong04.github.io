import { requireOptionalNativeModule } from 'expo-modules-core';
import { getDeviceLocation, straightLineEta, type Geo } from '@/lib/location';
import { setArrival } from '@/lib/hooks/useHangouts';

/* One-shot route ETA for the "On my way" flow. MapKit (native, free) computes a walking ETA, falling
   back to driving when it's > 35 min — see modules/pling-widget. There is NO continuous tracking: the
   device location is read ONCE at the tap, the ETA is computed ONCE, and every screen counts down from
   the stored (eta + timestamp) without re-reading or recomputing. */
type Native = { walkingEtaMinutes(fromLat: number, fromLng: number, toLat: number, toLng: number): Promise<number | null> };
const native = requireOptionalNativeModule<Native>('PlingWidget');

/** MapKit route ETA (minutes) from → venue, or null on web/Android/Expo Go/no route. */
export async function routeEtaMinutes(from: Geo, to: Geo): Promise<number | null> {
  if (!native) return null;
  try { return await native.walkingEtaMinutes(from.lat, from.lng, to.lat, to.lng); } catch { return null; }
}

/** "On my way": read location ONCE, compute a route ETA, and store it (+ a server timestamp) on the
    member's arrival entry. Falls back to a straight-line estimate if MapKit can't route (still a soft
    hint). Returns the ETA used, or null if location was denied. */
export async function markOnMyWay(hangoutId: string, uid: string, venue: Geo): Promise<number | null> {
  const loc = await getDeviceLocation(); // single foreground read at the tap — never background/continuous
  if (!loc) return null;
  const eta = (await routeEtaMinutes(loc.geo, venue)) ?? straightLineEta(loc.geo, venue);
  await setArrival(hangoutId, uid, eta, false); // arrived=false; setArrival stamps `at` = serverTimestamp
  return eta;
}
