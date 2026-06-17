import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useMe, useMyFriends, useMyHangouts } from '@/lib/live';
import { useAuth } from '@/lib/hooks/useAuth';
import { USE_FIREBASE } from '@/lib/config';
import { isHangoutEnded } from '@/lib/hangoutTime';
import { archiveHangout } from '@/lib/hooks/useHangoutHistory';

/* Archives completed hangouts you attended into YOUR private history before the live doc is deleted.
   Each client writes only its own history (idempotent by hangout id), so no cross-user write / Cloud
   Function is needed. Gates so fizzled plans + no-shows never land in history:
     · "actually happened" = ≥2 'going' RSVPs OR any arrival entry
     · "you attended"      = you RSVP'd going OR you have an arrival entry
   Runs on every hangouts change (the 60s expiry tick re-emits the list) + on foreground. The 2h
   delete-grace leaves the ended hangout in the list long enough for every member to catch it.
   Live-only; no-ops in mock. Mounted once under LiveProvider (alongside LiveActivitySync). */
export function HistoryArchiver() {
  const { uid } = useAuth();
  const { me } = useMe();
  const friends = useMyFriends();
  const hangouts = useMyHangouts();

  useEffect(() => {
    if (!USE_FIREBASE || !uid) return;
    const archiveDue = () => {
      const now = Date.now();
      // resolve attendees' display (initials/name/color) from the friend list (+ me)
      const dir = new Map<string, { initials: string; name?: string; avatarColor?: string }>();
      if (me?.uid) dir.set(me.uid, { initials: me.initials, name: me.name, avatarColor: me.avatarColor });
      for (const f of friends) dir.set(f.uid, { initials: f.initials, name: f.name, avatarColor: f.avatarColor });

      for (const h of hangouts) {
        const s = h.startAt?.toMillis();
        // Ended explicitly (host pressed End / auto-ended) OR past its nominal end time.
        if (h.state !== 'ended' && !isHangoutEnded(s, h.durationMins, now)) continue;
        const going = (h.members ?? []).filter((m) => h.rsvps?.[m] === 'going');
        const arrivalUids = h.arrivals ? Object.keys(h.arrivals) : [];
        const happened = going.length >= 2 || arrivalUids.length > 0;
        const iAttended = h.rsvps?.[uid] === 'going' || !!h.arrivals?.[uid];
        if (!happened || !iAttended) continue;

        const attendees = new Set<string>([...going, ...arrivalUids]);
        attendees.delete(uid); // history stores the OTHERS who came
        const people = [...attendees].map((m) => ({ uid: m, ...(dir.get(m) ?? { initials: '?' }) }));
        const d = s != null ? new Date(s) : new Date();
        archiveHangout(uid, {
          id: h.id, emoji: h.emoji, title: h.title, place: h.place, durationMins: h.durationMins,
          people, hour: d.getHours(), minute: d.getMinutes(),
        }).catch(() => {});
      }
    };
    archiveDue();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') archiveDue(); });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hangouts, friends, me?.uid, uid]);

  return null;
}
