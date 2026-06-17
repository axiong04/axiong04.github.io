/* Map live Firestore docs → the mock-shaped objects the UI screens already render,
   so flipping USE_FIREBASE swaps the data source without rewriting the screens.
   Fields Firestore doesn't store (distance, recommended-rank, weekly grid, favorite)
   are UI-only — defaulted here. TODO (later): persist favorites in a
   users/{uid}/favorites subcollection and a real distance from device location. */
import type { Friend, Hangout, Group, GroupEvent, Rsvp } from '@/lib/types';
import type { MockFriend, FriendRow, MockPlan, PlanStatus, MockGroup, MockEvent, MockHangout, You, Profile } from '@/data/mock';
import type { MiniUser } from '@/lib/hooks/useUsers';
import { distanceMiles, type Geo } from '@/lib/location';
import { heatFromSchedules, FREE_GRID, SLOT_COUNT, SLOT_LABELS_LONG } from '@/lib/schedule';

function freeMinsOf(f: Friend): number {
  if (f.status !== 'free' || !f.freeUntil) return 9999;
  return Math.max(0, Math.round((f.freeUntil.toMillis() - Date.now()) / 60_000));
}

function timerOf(f: Friend): string {
  if (f.status === 'offline') return '';
  if (f.status === 'busy') return 'away';
  if (!f.freeUntil) return 'free';
  const m = freeMinsOf(f);
  return m >= 60 ? `free ${Math.round(m / 60)}h` : `free ${m}m`;
}

/** Firestore Friend → Home "Your circle" row (MockFriend). myGeo enables real distance. */
export function friendToMock(f: Friend, i: number, favSet?: Set<string>, myGeo?: Geo): MockFriend {
  return {
    id: f.uid,
    name: f.name,
    initials: f.initials,
    avatarColor: f.avatarColor,
    avatarUri: f.photoURL,
    phone: f.phone,
    status: f.status,
    loc: f.location ?? 'Location off',
    timer: timerOf(f),
    locShared: f.location != null,
    dist: myGeo && f.geo ? distanceMiles(myGeo, f.geo) : 0,
    freeMins: freeMinsOf(f),
    rec: recScore(f.status, i), // "Recommended" = free first, then busy, then offline
    fav: favSet ? favSet.has(f.uid) : false,
    week: f.schedule ?? FREE_GRID(),
    banner: f.banner, interests: f.interests, bio: f.bio,
  };
}

/** Firestore Friend → Friends-tab management row (FriendRow). */
export function friendToRow(f: Friend, favSet?: Set<string>): FriendRow {
  return { uid: f.uid, name: f.name, initials: f.initials, avatarColor: f.avatarColor, avatarUri: f.photoURL, phone: f.phone ?? '', locOn: f.location != null, fav: favSet ? favSet.has(f.uid) : false };
}

/* A friend as an invite-picker row. `id` is the uid in live mode (so selections ARE uids),
   or the initials in mock mode (decorative). Shape is a superset of the mock SEARCH_FRIENDS row.
   `schedule` carries the weekly grid so a picker can compute a real shared free time. */
export type InvitePerson = { id: string; name: string; initials: string; sub: string; free: boolean; avatarColor?: string; avatarUri?: string; dist: number; freeMins: number; rec: number; schedule?: string[] };

/** Rank for the "Recommended" sort: free first, then busy, then offline (stable within group). */
function recScore(status: Friend['status'], i: number): number {
  return (status === 'free' ? 0 : status === 'busy' ? 1 : 2) * 1000 + i;
}

export function friendsToInvite(friends: Friend[], myGeo?: Geo): InvitePerson[] {
  return friends.map((f, i) => {
    const mins = f.freeUntil ? Math.max(0, Math.round((f.freeUntil.toMillis() - Date.now()) / 60_000)) : null;
    const free = f.status === 'free';
    const sub = free
      ? (mins != null ? (mins >= 60 ? `free ${Math.round(mins / 60)}h` : `free ${mins}m`) : 'free')
      : f.status === 'busy' ? 'busy' : 'offline';
    return {
      id: f.uid, name: f.name, initials: f.initials, sub, free, avatarColor: f.avatarColor, avatarUri: f.photoURL,
      dist: myGeo && f.geo ? distanceMiles(myGeo, f.geo) : 0,
      freeMins: free ? (mins ?? 9999) : 9999,
      rec: recScore(f.status, i), schedule: f.schedule,
    };
  });
}

const statusLabel = (status: Friend['status'], free: string) =>
  status === 'free' ? free : status === 'busy' ? 'Busy' : 'Offline';

/** Build the ProfileSheet's data from a Home circle row (live friends aren't in mock PROFILES). */
export function profileFromMock(f: MockFriend): Profile {
  const free = f.timer ? f.timer.replace(/^free /i, 'Free ') : 'Free now';
  return { status: f.status, statusText: statusLabel(f.status, free), loc: f.loc, week: f.week, photoUri: f.avatarUri, phone: f.phone, banner: f.banner, interests: f.interests, bio: f.bio };
}

/** Build the ProfileSheet's data from a raw Firestore Friend (Friends tab). */
export function profileFromFriend(f: Friend): Profile {
  const mins = f.freeUntil ? Math.max(0, Math.round((f.freeUntil.toMillis() - Date.now()) / 60_000)) : null;
  const free = mins != null ? `Free ${mins >= 60 ? Math.round(mins / 60) + 'h' : mins + 'm'}` : 'Free now';
  return { status: f.status, statusText: statusLabel(f.status, free), loc: f.location ?? 'Location off', week: f.schedule ?? FREE_GRID(), photoUri: f.photoURL, username: f.username, phone: f.phone, banner: f.banner, interests: f.interests, bio: f.bio };
}

/** Resolve a list of friend initials → their uids using the live friend list. Skips
    initials with no matching friend (e.g. mock-only suggestions). For invite pickers. */
export function uidsByInitials(friends: Friend[], initials: string[]): string[] {
  const m = new Map(friends.map((f) => [f.initials, f.uid]));
  return initials.map((i) => m.get(i)).filter((x): x is string => !!x);
}

type U = Map<string, MiniUser>;
const initialsOf = (u: U, uid: string) => u.get(uid)?.initials ?? '??';
const firstOf = (u: U, uid: string) => (u.get(uid)?.name ?? 'Friend').split(' ')[0];

/* ---- Plans (Hangout → MockPlan) ---- */
export function hangoutToPlan(h: Hangout, users: U, myUid: string): MockPlan {
  const going = h.members.filter((m) => h.rsvps[m] === 'going').length;
  const maybe = h.members.filter((m) => h.rsvps[m] === 'maybe').length;
  return {
    id: h.id, emoji: h.emoji, name: h.title, when: h.when, loc: h.place,
    invited: h.members.map((m) => initialsOf(users, m)),
    going, maybe, mine: h.hostId === myUid, day: 0, note: h.note ?? '', code: h.code,
    startMs: h.startAt?.toMillis(), durationMins: h.durationMins,
    state: h.state ?? 'open', startedBy: h.startedBy,
    iArrived: h.arrivals?.[myUid]?.arrived ?? false,
    people: h.members.map((m) => {
      const isMe = m === myUid;
      const r = h.rsvps[m];
      // No RSVP yet = undecided ("invited"), for me too. Being invited/added must NOT auto-count as
      // going — plans are passive headcount; you only count once you explicitly answer.
      const st: PlanStatus = (r as PlanStatus) ?? 'invited';
      const u = users.get(m);
      return { i: isMe ? 'ME' : initialsOf(users, m), name: isMe ? 'You' : (u?.name ?? 'Friend'), st, circle: '', me: isMe, avatarUri: isMe ? undefined : u?.photoURL, avatarColor: u?.avatarColor };
    }),
  };
}

/* ---- Home invites feed (Hangout → MockHangout) ---- */
export function hangoutToHome(h: Hangout, users: U, myUid: string): MockHangout {
  const host = users.get(h.hostId);
  const you: You = h.hostId === myUid ? 'host' : ((h.rsvps[myUid] as You) ?? 'invited');
  const going = h.members.filter((m) => m !== myUid && h.rsvps[m] === 'going').map((m) => initialsOf(users, m));
  // crew faces (host first, then going members) with photo + color for the overlapping stack
  const faceUids = [...new Set([h.hostId, ...h.members.filter((m) => h.rsvps[m] === 'going')])];
  const faces = faceUids.map((m) => ({ i: initialsOf(users, m), uri: users.get(m)?.photoURL, color: users.get(m)?.avatarColor }));
  return {
    id: h.id, emoji: h.emoji, title: h.title,
    host: (host?.name ?? 'Friend').split(' ')[0], hostI: host?.initials ?? '??',
    place: h.place, when: h.when, dur: '', going, you, group: h.groupName, faces,
  };
}

/* ---- Circles (Group → MockGroup; events resolved separately) ---- */
export function groupToMock(g: Group, users: U, events: MockEvent[] = []): MockGroup {
  // best-times heat = aggregate of member weekly schedules (live), not the stored field
  const heat = heatFromSchedules(g.members.map((m) => users.get(m)?.schedule));
  // surface the single fullest slot as the "best time" hint
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  let best = { d: -1, s: -1, n: -1 };
  for (let d = 0; d < 7; d++) for (let s = 0; s < SLOT_COUNT; s++) if (heat[d][s] > best.n) best = { d, s, n: heat[d][s] };
  const bestLabel = best.n > 0
    ? `✨ Best time ${DAYS[best.d]} ${SLOT_LABELS_LONG[best.s]} · ${best.n} free`
    : '✨ Add routines to surface best times';
  return {
    id: g.id, name: g.name, emoji: g.emoji, code: g.code,
    members: g.members.map((m) => {
      const u = users.get(m);
      return { i: u?.initials ?? '??', n: u?.name ?? 'Friend', s: u?.status ?? 'offline', st: u?.statusText ?? 'No status yet', uri: u?.photoURL, color: u?.avatarColor };
    }),
    best: bestLabel,
    heat,
    events,
  };
}

export function eventToMock(e: GroupEvent, users: U, myUid: string): MockEvent {
  const pick = (r: Rsvp) => Object.entries(e.rsvps ?? {}).filter(([u, v]) => v === r && u !== myUid).map(([u]) => firstOf(users, u));
  const mine = (e.rsvps ?? {})[myUid];
  return {
    id: e.id, emoji: e.emoji, title: e.title, place: e.place, time: e.when,
    going: pick('going'), maybe: pick('maybe'), cant: pick('cant'),
    me: mine ?? null,
    hangoutId: e.hangoutId, // carried so the workspace RSVP can mirror to the Plans copy
  };
}
