import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useMe, useMyFriends, useMyHangouts } from '@/lib/live';
import { useAuth } from '@/lib/hooks/useAuth';
import { USE_FIREBASE } from '@/lib/config';
import { hangoutEndMs } from '@/lib/hangoutTime';
import { setRsvp, setArrival } from '@/lib/hooks/useHangouts';
import { getDeviceLocation, straightLineEta, hasArrived } from '@/lib/location';
import {
  buildHangoutPayload, startHangoutLiveActivity, updateHangoutLiveActivity,
  endHangoutLiveActivity, takePendingHangoutAction,
} from '@/lib/liveActivity';

/* Drives the iOS hangout Live Activity (Lock Screen + Dynamic Island): starts one when a hangout
   you're in is happening right now, keeps it updated as people arrive, ends it when it's over.
   Also: writes YOUR straight-line ETA/arrival to the active hangout, and applies the
   "I'm here" / "Can't make it" the Live Activity buttons left while the app was closed.
   Renders nothing. iOS-only; no-ops on web / Android / Expo Go / no native module. */
export function LiveActivitySync() {
  const { uid } = useAuth();
  const { me } = useMe();
  const friends = useMyFriends();
  const hangouts = useMyHangouts();
  const activeIdRef = useRef<string | null>(null);

  // the hangout happening right now (started, not yet ended)
  const now = Date.now();
  const active = hangouts.find((h) => {
    const s = h.startAt?.toMillis();
    return s != null && now >= s && now < hangoutEndMs(s, h.durationMins);
  }) ?? null;

  // --- write MY ETA / arrival while the active hangout has a geocoded venue ---
  useEffect(() => {
    if (!USE_FIREBASE || !uid || !active?.geo || !active.members?.includes(uid)) return;
    const venue = active.geo;
    const id = active.id;
    let alive = true;
    const ping = async () => {
      const loc = await getDeviceLocation();
      if (!alive || !loc) return;
      const arrived = hasArrived(loc.geo, venue);
      setArrival(id, uid, arrived ? 0 : straightLineEta(loc.geo, venue), arrived).catch(() => {});
    };
    ping();
    const t = setInterval(ping, 90_000); // GPS is costly — 90s while a hangout is live is plenty
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') ping(); });
    return () => { alive = false; clearInterval(t); sub.remove(); };
  }, [active?.id, active?.geo?.lat, active?.geo?.lng, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- start / update / end the Live Activity from the aggregated arrivals ---
  useEffect(() => {
    if (!USE_FIREBASE) return; // hangouts are live-only
    if (!active) {
      if (activeIdRef.current) { endHangoutLiveActivity(activeIdRef.current); activeIdRef.current = null; }
      return;
    }
    // resolve each member's initials + avatar color from the friend list (+ me)
    const dir = new Map<string, { initials: string; avatarColor?: string }>();
    if (me?.uid) dir.set(me.uid, { initials: me.initials, avatarColor: me.avatarColor });
    for (const f of friends) dir.set(f.uid, { initials: f.initials, avatarColor: f.avatarColor });

    // the card is about the OTHERS coming, so exclude myself from the here / on-the-way lists
    const members = (active.members ?? []).filter((m) => m !== uid);
    const arr = active.arrivals ?? {};
    // here = arrived; on the way = going-but-not-arrived (with ETA if we have it), soonest first
    const here = members.filter((m) => arr[m]?.arrived).map((m) => dir.get(m) ?? { initials: '?' });
    const onTheWay = members
      .filter((m) => !arr[m]?.arrived && (active.rsvps?.[m] === 'going' || arr[m]))
      .map((m) => ({ ...(dir.get(m) ?? { initials: '?' }), etaMinutes: arr[m]?.eta ?? null }))
      .sort((a, b) => (a.etaMinutes ?? 9999) - (b.etaMinutes ?? 9999));

    const payload = buildHangoutPayload({
      hangoutId: active.id, title: `${active.emoji} ${active.title}`.trim(), here, onTheWay,
    });
    if (activeIdRef.current === active.id) updateHangoutLiveActivity(payload);
    else { startHangoutLiveActivity(payload); activeIdRef.current = active.id; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, active ? JSON.stringify(active.rsvps) : '', active ? JSON.stringify(active.arrivals) : '', friends, me?.uid]);

  // --- foreground: apply a button tap the Live Activity left while the app was closed ---
  useEffect(() => {
    const apply = () => {
      const a = takePendingHangoutAction();
      if (!a || !USE_FIREBASE || !uid) return;
      if (a.action === 'cant') { setRsvp(a.id, uid, 'cant').catch(() => {}); endHangoutLiveActivity(a.id); }
      else setRsvp(a.id, uid, 'going').catch(() => {});
    };
    apply();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') apply(); });
    return () => sub.remove();
  }, [uid]);

  return null;
}
