import * as Location from 'expo-location';
import { doc, setDoc, serverTimestamp } from '@/lib/firebase';
import { db } from '@/lib/firebase';

export type Geo = { lat: number; lng: number };

/* Raw coordinates live in users/{uid}/loc/current — NOT the open user doc — so strangers can't read
   your GPS. The loc subdoc is rule-gated to you + friends in your shareLocationWith list. */
export async function writeMyLocation(uid: string, geo: Geo, place?: string) {
  await setDoc(doc(db, 'users', uid, 'loc', 'current'), { geo, location: place ?? null, updatedAt: serverTimestamp() }, { merge: true });
}
export async function clearMyLocation(uid: string) {
  await setDoc(doc(db, 'users', uid, 'loc', 'current'), { geo: null, location: null }, { merge: true });
}

/* Ask permission + read the device's current location, reverse-geocoded to a short place
   label. Returns null if permission denied or unavailable. Only called when the user
   opts into location sharing. */
export async function getDeviceLocation(): Promise<{ place: string; city: string; geo: Geo } | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const { latitude, longitude } = pos.coords;
    let place = '';   // street/POI + city — used for presence ("where am I")
    let city = '';    // city only — used for the public Discover anchor (don't leak exact address)
    try {
      const g = await Location.reverseGeocodeAsync({ latitude, longitude });
      const a = g[0];
      place = a ? [a.name, a.city].filter(Boolean).join(', ') : '';
      city = a ? (a.city || a.subregion || a.region || '') : '';
    } catch { /* reverse-geocode is best-effort */ }
    return { place, city, geo: { lat: latitude, lng: longitude } };
  } catch {
    return null;
  }
}

/* Unrounded great-circle distance in miles. */
function distMiPrecise(a: Geo, b: Geo): number {
  const R = 3958.8;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la = (a.lat * Math.PI) / 180;
  const lb = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.asin(Math.sqrt(h));
}

/* Great-circle distance in miles, rounded to 0.1 (display). */
export function distanceMiles(a: Geo, b: Geo): number {
  return Math.round(distMiPrecise(a, b) * 10) / 10;
}

// --- straight-line ETA / arrival (no routing API — distance ÷ blended speed) ---
const AVG_SPEED_MPH = 12;   // blended walk / bike / short campus drive — tune as needed
const DETOUR_FACTOR = 1.3;  // straight-line → real-path fudge
const ARRIVE_MI = 0.05;     // ≈ 80 m of the venue → counted as "here"

/** Straight-line ETA in minutes from `from` to the venue `to` (clamped to ≥1). */
export function straightLineEta(from: Geo, to: Geo): number {
  return Math.max(1, Math.round((distMiPrecise(from, to) * DETOUR_FACTOR / AVG_SPEED_MPH) * 60));
}
/** Within the arrival radius of the venue? */
export function hasArrived(from: Geo, to: Geo): boolean {
  return distMiPrecise(from, to) <= ARRIVE_MI;
}

/** Forward-geocode a place string ("Adriatico's", "100 N High St") → coords, or null. Best-effort. */
export async function geocodePlace(place: string): Promise<Geo | null> {
  const q = (place ?? '').trim();
  if (!q) return null;
  try {
    const r = await Location.geocodeAsync(q);
    const a = r[0];
    return a ? { lat: a.latitude, lng: a.longitude } : null;
  } catch {
    return null;
  }
}
