/* Map live Firestore docs → the mock-shaped objects the UI screens already render,
   so flipping USE_FIREBASE swaps the data source without rewriting the screens.
   Fields Firestore doesn't store (distance, recommended-rank, weekly grid, favorite)
   are UI-only — defaulted here. TODO (later): persist favorites in a
   users/{uid}/favorites subcollection and a real distance from device location. */
import type { Friend, Hangout, Group, GroupEvent, Rsvp } from '@/lib/types';
import type { MockFriend, FriendRow, MockPlan, PlanStatus, MockGroup, MockEvent, You } from '@/data/mock';
import type { MiniUser } from '@/lib/hooks/useUsers';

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

/** Firestore Friend → Home "Your circle" row (MockFriend). */
export function friendToMock(f: Friend, i: number, favSet?: Set<string>): MockFriend {
  return {
    id: f.uid,
    name: f.name,
    initials: f.initials,
    avatarColor: f.avatarColor,
    status: f.status,
    loc: f.location ?? 'Location off',
    timer: timerOf(f),
    locShared: f.location != null,
    dist: 0,                 // UI-only: needs device location
    freeMins: freeMinsOf(f),
    rec: i + 1,              // UI-only: server has no ranking yet
    fav: favSet ? favSet.has(f.uid) : false,
    week: ['bbbb', 'bbbb', 'bbbb', 'bbbb', 'bbbb', 'bbbb', 'bbbb'], // UI-only
  };
}

/** Firestore Friend → Friends-tab management row (FriendRow). */
export function friendToRow(f: Friend, favSet?: Set<string>): FriendRow {
  return { uid: f.uid, name: f.name, initials: f.initials, avatarColor: f.avatarColor, phone: '', locOn: f.location != null, fav: favSet ? favSet.has(f.uid) : false };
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
  return {
    id: g.id, name: g.name, emoji: g.emoji,
    members: g.members.map((m) => {
      const u = users.get(m);
      return { i: u?.initials ?? '??', n: u?.name ?? 'Friend', s: u?.status ?? 'offline', st: u?.statusText ?? 'No status yet' };
    }),
    best: '✨ Sync calendars to surface best times',
    heat: g.heat,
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
