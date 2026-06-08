/* Map live Firestore docs → the mock-shaped objects the UI screens already render,
   so flipping USE_FIREBASE swaps the data source without rewriting the screens.
   Fields Firestore doesn't store (distance, recommended-rank, weekly grid, favorite)
   are UI-only — defaulted here. TODO (later): persist favorites in a
   users/{uid}/favorites subcollection and a real distance from device location. */
import type { Friend, Hangout, Group, GroupEvent, Rsvp } from '@/lib/types';
import type { MockFriend, FriendRow, MockPlan, PlanStatus, MockGroup, MockEvent, You, Profile } from '@/data/mock';
import type { MiniUser } from '@/lib/hooks/useUsers';
import { distanceMiles, type Geo } from '@/lib/location';
import { heatFromSchedules, FREE_GRID } from '@/lib/schedule';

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
    status: f.status,
    loc: f.location ?? 'Location off',
    timer: timerOf(f),
    locShared: f.location != null,
    dist: myGeo && f.geo ? distanceMiles(myGeo, f.geo) : 0,
    freeMins: freeMinsOf(f),
    rec: i + 1,              // UI-only: server has no ranking yet
    fav: favSet ? favSet.has(f.uid) : false,
    week: f.schedule ?? FREE_GRID(),
  };
}

/** Firestore Friend → Friends-tab management row (FriendRow). */
export function friendToRow(f: Friend, favSet?: Set<string>): FriendRow {
  return { uid: f.uid, name: f.name, initials: f.initials, avatarColor: f.avatarColor, phone: '', locOn: f.location != null, fav: favSet ? favSet.has(f.uid) : false };
}

/* A friend as an invite-picker row. `id` is the uid in live mode (so selections ARE uids),
   or the initials in mock mode (decorative). Shape is a superset of the mock SEARCH_FRIENDS row. */
export type InvitePerson = { id: string; name: string; initials: string; sub: string; free: boolean; avatarColor?: string; dist: number; freeMins: number; rec: number };

export function friendsToInvite(friends: Friend[]): InvitePerson[] {
  return friends.map((f, i) => {
    const mins = f.freeUntil ? Math.max(0, Math.round((f.freeUntil.toMillis() - Date.now()) / 60_000)) : null;
    const free = f.status === 'free';
    const sub = free
      ? (mins != null ? (mins >= 60 ? `free ${Math.round(mins / 60)}h` : `free ${mins}m`) : 'free')
      : f.status === 'busy' ? 'busy' : 'offline';
    return { id: f.uid, name: f.name, initials: f.initials, sub, free, avatarColor: f.avatarColor, dist: 0, freeMins: free ? (mins ?? 9999) : 9999, rec: i + 1 };
  });
}

const statusLabel = (status: Friend['status'], free: string) =>
  status === 'free' ? free : status === 'busy' ? 'Busy' : 'Offline';

/** Build the ProfileSheet's data from a Home circle row (live friends aren't in mock PROFILES). */
export function profileFromMock(f: MockFriend): Profile {
  const free = f.timer ? f.timer.replace(/^free /i, 'Free ') : 'Free now';
  return { status: f.status, statusText: statusLabel(f.status, free), loc: f.loc, week: f.week };
}

/** Build the ProfileSheet's data from a raw Firestore Friend (Friends tab). */
export function profileFromFriend(f: Friend): Profile {
  const mins = f.freeUntil ? Math.max(0, Math.round((f.freeUntil.toMillis() - Date.now()) / 60_000)) : null;
  const free = mins != null ? `Free ${mins >= 60 ? Math.round(mins / 60) + 'h' : mins + 'm'}` : 'Free now';
  return { status: f.status, statusText: statusLabel(f.status, free), loc: f.location ?? 'Location off', week: f.schedule ?? FREE_GRID() };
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
    going, maybe, mine: h.hostId === myUid, day: 0,
    people: h.members.map((m) => {
      const isMe = m === myUid;
      const r = h.rsvps[m];
      const st: PlanStatus = (r as PlanStatus) ?? (isMe ? 'going' : 'invited');
      return { i: isMe ? 'ME' : initialsOf(users, m), name: isMe ? 'You' : (users.get(m)?.name ?? 'Friend'), st, circle: '' };
    }),
  };
}

/* ---- Circles (Group → MockGroup; events resolved separately) ---- */
export function groupToMock(g: Group, users: U, events: MockEvent[] = []): MockGroup {
  // best-times heat = aggregate of member weekly schedules (live), not the stored field
  const heat = heatFromSchedules(g.members.map((m) => users.get(m)?.schedule), g.members.length);
  // surface the single fullest slot as the "best time" hint
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const COLS = ['morning', 'afternoon', 'evening', 'night'];
  let best = { d: -1, s: -1, n: -1 };
  for (let d = 0; d < 7; d++) for (let s = 0; s < 4; s++) if (heat[d][s] > best.n) best = { d, s, n: heat[d][s] };
  const bestLabel = best.n >= g.members.length && g.members.length > 0
    ? `✨ Everyone free ${DAYS[best.d]} ${COLS[best.s]}`
    : best.n > 0 ? `${best.n} free ${DAYS[best.d]} ${COLS[best.s]}` : '✨ Add routines to surface best times';
  return {
    id: g.id, name: g.name, emoji: g.emoji,
    members: g.members.map((m) => {
      const u = users.get(m);
      return { i: u?.initials ?? '??', n: u?.name ?? 'Friend', s: u?.status ?? 'offline', st: u?.statusText ?? 'No status yet' };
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
    me: (mine as You) ?? null,
  };
}
