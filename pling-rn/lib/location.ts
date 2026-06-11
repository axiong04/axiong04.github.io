import * as Location from 'expo-location';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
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

/* Great-circle distance in miles. */
export function distanceMiles(a: Geo, b: Geo): number {
  const R = 3958.8;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la = (a.lat * Math.PI) / 180;
  const lb = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.asin(Math.sqrt(h)) * 10) / 10;
}
