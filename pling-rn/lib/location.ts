import * as Location from 'expo-location';

export type Geo = { lat: number; lng: number };

/* Ask permission + read the device's current location, reverse-geocoded to a short place
   label. Returns null if permission denied or unavailable. Only called when the user
   opts into location sharing. */
export async function getDeviceLocation(): Promise<{ place: string; geo: Geo } | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const { latitude, longitude } = pos.coords;
    let place = '';
    try {
      const g = await Location.reverseGeocodeAsync({ latitude, longitude });
      const a = g[0];
      place = a ? [a.name, a.city].filter(Boolean).join(', ') : '';
    } catch { /* reverse-geocode is best-effort */ }
    return { place, geo: { lat: latitude, lng: longitude } };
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
