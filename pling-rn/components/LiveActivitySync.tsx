import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useMe, useMyFriends, useMyHangouts } from '@/lib/live';
import { useAuth } from '@/lib/hooks/useAuth';
import { USE_FIREBASE } from '@/lib/config';
import { hangoutEndMs } from '@/lib/hangoutTime';
import { setRsvp, setArrival, endHangout } from '@/lib/hooks/useHangouts';
import { markOnMyWay } from '@/lib/eta';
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

  // The LA runs for an explicitly-STARTED hangout you're attending — state-driven, NOT clock-driven.
  // Someone pressed Start / accepted a ping → state flips to 'live'; you see it only if you're going.
  const active = hangouts.find((h) =>
    h.state === 'live' && !!uid && (h.members?.includes(uid) ?? false) && h.rsvps?.[uid] === 'going',
  ) ?? null;

  // Auto-end: a live hangout past its duration is over — flip it to 'ended' (idempotent; any member's
  // client may do it). Open-ended hangouts (no duration) never auto-end. The start/update/end effect
  // below then tears the LA down when `active` clears.
  useEffect(() => {
    if (!USE_FIREBASE || !active || active.state !== 'live') return;
    const s = active.startAt?.toMillis();
    if (s == null || active.durationMins == null) return;
    const end = hangoutEndMs(s, active.durationMins);
    if (Date.now() >= end) { endHangout(active.id).catch(() => {}); return; }
    const t = setTimeout(() => { endHangout(active.id).catch(() => {}); }, end - Date.now());
    return () => clearTimeout(t);
  }, [active?.id, active?.state, active?.startAt, active?.durationMins]); // eslint-disable-line react-hooks/exhaustive-deps

  // ETA is now PUSHED once when a member taps "On my way" (lib/eta.markOnMyWay → single location read +
  // MapKit route). No continuous GPS loop here — each device just counts down from the stored deadline.

  // --- start / update / end the Live Activity from the aggregated arrivals ---
  useEffect(() => {
    if (!USE_FIREBASE) return; // hangouts are live-only
    if (!active) {
      if (activeIdRef.current) { endHangoutLiveActivity(activeIdRef.current); activeIdRef.current = null; }
      return;
    }
    // resolve each member's initials + first name + avatar color from the friend list (+ me)
    const dir = new Map<string, { initials: string; name?: string; avatarColor?: string }>();
    if (me?.uid) dir.set(me.uid, { initials: me.initials, name: me.name, avatarColor: me.avatarColor });
    for (const f of friends) dir.set(f.uid, { initials: f.initials, name: f.name, avatarColor: f.avatarColor });

    // The card is about the OTHER members coming — exclude myself. "Going" = RSVP'd going OR has arrival data.
    const arr = active.arrivals ?? {};
    const others = (active.members ?? []).filter((m) => m !== uid && (active.rsvps?.[m] === 'going' || arr[m]));
    // crew avatars (here first, then soonest ETA), each carrying first name + ETA for the 1-on-1 line
    const crew = others
      .map((m) => ({
        initials: dir.get(m)?.initials ?? '?',
        name: dir.get(m)?.name?.split(' ')[0],
        avatarColor: dir.get(m)?.avatarColor,
        etaMinutes: arr[m]?.arrived ? null : (arr[m]?.eta ?? null),
      }))
      .sort((a, b) => (a.etaMinutes ?? 9999) - (b.etaMinutes ?? 9999));

    const hereCount = others.filter((m) => arr[m]?.arrived).length;                          // green
    const onTheWayCount = others.filter((m) => !arr[m]?.arrived && arr[m]?.eta != null).length; // amber (tapped On my way)
    const totalCount = others.length;                                                         // ring baseline (gray = remainder)

    // my own status → buttons + the 1-on-1 your-status row
    const meArr = uid ? arr[uid] : undefined;
    const myState: 'idle' | 'onway' | 'here' = meArr?.arrived ? 'here' : meArr?.eta != null ? 'onway' : 'idle';

    // Aggregate "everyone here by" deadline = the LONGEST outstanding amber ETA (at + eta). Each device
    // renders a loose "~X min" countdown from this; arrivals drop out as they tap "I'm here".
    const deadlines = others
      .filter((m) => !arr[m]?.arrived && arr[m]?.eta != null && arr[m]?.at)
      .map((m) => arr[m]!.at.toMillis() + arr[m]!.eta * 60_000);
    const etaDeadlineMs = deadlines.length ? Math.max(...deadlines) : undefined;

    const startMs = active.startAt?.toMillis();
    const payload = buildHangoutPayload({
      hangoutId: active.id, title: `${active.emoji} ${active.title}`.trim(), place: active.place,
      crew, hereCount, onTheWayCount, totalCount, myState,
      endsAtMs: startMs != null ? hangoutEndMs(startMs, active.durationMins) : undefined,
      etaDeadlineMs,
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
      // "On my way" → going + compute a one-shot ETA (single location read + MapKit) on next foreground.
      else if (a.action === 'onway') {
        setRsvp(a.id, uid, 'going').catch(() => {});
        const h = hangouts.find((x) => x.id === a.id);
        if (h?.geo) markOnMyWay(a.id, uid, h.geo).catch(() => {});
      }
      // "I'm here" → going AND arrived, so the presser lands in the card's "here" bucket (not just RSVP).
      else { setRsvp(a.id, uid, 'going').catch(() => {}); setArrival(a.id, uid, 0, true).catch(() => {}); }
    };
    apply();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') apply(); });
    return () => sub.remove();
  }, [uid, hangouts]);

  return null;
}
