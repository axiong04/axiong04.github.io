/* Static demo data for the UI build. Mirrors the prototype.
   Swap for Firestore hooks in the functionality phase. */
import { Timestamp } from '@/lib/firebase';
import type { Availability, Rsvp, UserDoc, HangoutHistory } from '@/lib/types';

/* Past hangouts for the history / "run it back" surfaces in mock mode (USE_FIREBASE=false). */
export const MOCK_HISTORY: HangoutHistory[] = [
  { id: 'h_pickup', emoji: '🏀', title: 'Pickup at RPAC', place: 'RPAC Gym', durationMins: 120,
    people: [{ uid: 'JM', initials: 'JM', name: 'Jacob Miller', avatarColor: 'blue' }, { uid: 'DF', initials: 'DF', name: 'Daniel Foster', avatarColor: 'slate' }],
    hour: 16, minute: 0, endedAt: Timestamp.fromMillis(Date.now() - 2 * 86400_000) },
  { id: 'h_coffee', emoji: '☕', title: 'Coffee run', place: 'Caffe Apropos', durationMins: 60,
    people: [{ uid: 'AT', initials: 'AT', name: 'Ashley Turner', avatarColor: 'rose' }],
    hour: 10, minute: 30, endedAt: Timestamp.fromMillis(Date.now() - 5 * 86400_000) },
  { id: 'h_dinner', emoji: '🍜', title: 'Late dinner', place: 'Kenny Rd', durationMins: 120,
    people: [{ uid: 'EC', initials: 'EC', name: 'Emily Carter', avatarColor: 'amber' }, { uid: 'MB', initials: 'MB', name: 'Michael Brooks', avatarColor: 'teal' }],
    hour: 20, minute: 0, endedAt: Timestamp.fromMillis(Date.now() - 9 * 86400_000) },
];

/* Your own profile in mock mode (USE_FIREBASE=false). With no backend there's no `me` doc, so the
   profile sheet / "You" card would render empty (e.g. an all-free schedule). This gives the demo a
   populated self: a varied 7×6 schedule (f free / m partly / b full), interests, bio, banner. */
export const MOCK_ME: UserDoc = {
  uid: 'me', name: 'You', username: 'you', phone: '+16145550100', initials: 'ME',
  avatarColor: 'sunset', status: 'free', freeUntil: null, location: null, shareLocationWith: [],
  bio: 'Gooning major · always down for gooning or boba',
  interests: ['Coffee', 'Gym', 'Gaming', 'Study'],
  banner: 'sunset',
  // Early·Morn·Noon·Aft·Eve·Night  (b class/work blocks, m partial, f free)
  schedule: ['fbbmff', 'ffbbmf', 'fbmffb', 'ffbbfm', 'fbfmff', 'ffffmb', 'mffbff'],
};

export type MockFriend = {
  id: string; name: string; initials: string; status: Availability;
  avatarColor?: string; // gradient key (theme/tokens AVATAR_GRADIENTS)
  avatarUri?: string;   // uploaded photo URL (overrides the initials avatar)
  phone?: string;       // E.164, from the friend edge (live) — drives Message/Call/FaceTime
  loc: string; timer: string; locShared: boolean;
  dist: number;     // miles to you (arbitrary)
  freeMins: number; // remaining free minutes; 9999 if not free (sort key)
  rec: number;      // recommended rank (asc)
  fav?: boolean;    // starred favorite — pinned to top + star badge
  week: string[]; // 7 rows x 6 chars: f free / m partly / b full
  banner?: string; interests?: string[]; bio?: string; // from the friend's user doc → ProfileSheet
};

export const FRIENDS: MockFriend[] = [
  { id: 'hy', name: 'Emily Carter', initials: 'EC', status: 'free', loc: 'Thompson Library', timer: 'free 30m', locShared: true,
    dist: 0.3, freeMins: 30, rec: 1, fav: true, week: ['bbbbff', 'bbmmff', 'ffbbbm', 'bbbbff', 'fffffm', 'mmfffb', 'bbfffb'] },
  { id: 'nl', name: 'Jacob Miller', initials: 'JM', status: 'free', loc: 'RPAC Gym', timer: 'free 1h', locShared: false,
    dist: 0.8, freeMins: 60, rec: 2, week: ['ffffbb', 'ffmmbf', 'bbbbff', 'ffffmb', 'ffbbff', 'ffffff', 'bbbbmf'] },
  { id: 'ag', name: 'Michael Brooks', initials: 'MB', status: 'busy', loc: 'Class until 3:30', timer: 'away', locShared: false,
    dist: 1.2, freeMins: 9999, rec: 4, week: ['bbbbmf', 'bbbbff', 'mmbbbf', 'bbffff', 'bbbbmf', 'ffffbb', 'bbffmb'] },
  { id: 'sc', name: 'Ashley Turner', initials: 'AT', status: 'free', loc: 'Caffe Apropos', timer: 'free 15m', locShared: true,
    dist: 0.4, freeMins: 15, rec: 3, fav: true, week: ['ffbbbf', 'ffmmbf', 'bbfffb', 'ffbbmf', 'ffffbb', 'mmfffb', 'bbfffm'] },
  { id: 'je', name: 'Daniel Foster', initials: 'DF', status: 'busy', loc: 'Studying · Hagerty', timer: 'away', locShared: false,
    dist: 0.6, freeMins: 9999, rec: 5, week: ['bbbbff', 'bbmmbf', 'ffbbbm', 'bbbbff', 'ffffmb', 'mmfffb', 'bbfffb'] },
  { id: 'tw', name: 'Sarah Bennett', initials: 'SB', status: 'offline', loc: 'Offline', timer: '', locShared: false,
    dist: 2.1, freeMins: 9999, rec: 6, week: ['bbbbbb', 'bbbbbm', 'bbbbbb', 'bbbbmb', 'bbbbbb', 'bbmmbb', 'bbbbbb'] },
];

/* extra friends that only appear in the all-friends search lists */
export const SEARCH_FRIENDS: { initials: string; name: string; sub: string; free: boolean; dist: number; freeMins: number; rec: number }[] = [
  { initials: 'EC', name: 'Emily Carter', sub: 'free 30m', free: true, dist: 0.3, freeMins: 30, rec: 1 },
  { initials: 'JM', name: 'Jacob Miller', sub: 'free 1h', free: true, dist: 0.8, freeMins: 60, rec: 2 },
  { initials: 'MB', name: 'Michael Brooks', sub: 'in class · until 3:30', free: false, dist: 1.2, freeMins: 9999, rec: 5 },
  { initials: 'AT', name: 'Ashley Turner', sub: 'free 15m', free: true, dist: 0.4, freeMins: 15, rec: 4 },
  { initials: 'DF', name: 'Daniel Foster', sub: 'studying · Hagerty', free: false, dist: 0.6, freeMins: 9999, rec: 6 },
  { initials: 'SB', name: 'Sarah Bennett', sub: 'offline', free: false, dist: 2.1, freeMins: 9999, rec: 7 },
  { initials: 'OP', name: 'Olivia Parker', sub: 'offline', free: false, dist: 3.4, freeMins: 9999, rec: 8 },
  { initials: 'EW', name: 'Ethan Ward', sub: 'free 45m', free: true, dist: 0.9, freeMins: 45, rec: 3 },
  { initials: 'TH', name: 'Tyler Hughes', sub: 'offline', free: false, dist: 1.7, freeMins: 9999, rec: 9 },
];

/* "Suggested to invite" — distant friends nudged on the Plans dashboard */
export const SUGGESTED_INVITE: { initials: string; name: string; sub: string }[] = [
  { initials: 'TH', name: 'Tyler Hughes', sub: '2 wks quiet' },
  { initials: 'SB', name: 'Sarah B.', sub: '10 days' },
  { initials: 'EW', name: 'Ethan W.', sub: 'new here' },
  { initials: 'OP', name: 'Olivia P.', sub: '3 wks' },
  { initials: 'DF', name: 'Daniel F.', sub: '1 wk' },
];

/* RSVP unions derive from the canonical lib/types Rsvp — one source of truth,
   no `as Rsvp` casts at screen boundaries. */
export type You = Rsvp | 'invited' | 'host';
export type MockHangout = {
  id: string; emoji: string; title: string; host: string; hostI: string;
  place: string; when: string; dur: string; going: string[]; you: You;
  group?: string; // present when the plan came from a group proposal
  faces?: { i: string; uri?: string; color?: string }[]; // crew avatars (photo or initials)
};

/* Every solo-invite pling in NOTIFS has a matching invite row here (notif ↔ invites-tab
   parity): Ashley's coffee ping → id 6, Jacob's pickup ping → id 3 (invited, undecided). */
export const HANGOUTS: MockHangout[] = [
  { id: '1', emoji: '☕', title: 'Coffee run', host: 'Emily Carter', hostI: 'EC', place: 'Berry Café', when: 'Now', dur: '1 hr', going: ['EC', 'AT'], you: 'invited' },
  { id: '2', emoji: '🍜', title: 'Late dinner', host: 'Michael Brooks', hostI: 'MB', place: 'Kenny Rd', when: 'Today · 8:00 PM', dur: '2 hr', going: ['MB', 'SB'], you: 'invited' },
  { id: '3', emoji: '🏀', title: 'Pickup at RPAC', host: 'Jacob Miller', hostI: 'JM', place: 'RPAC Gym', when: 'Now', dur: '2 hr', going: ['JM', 'DF'], you: 'invited' },
  { id: '4', emoji: '🎮', title: 'Smash night', host: 'You', hostI: 'ME', place: 'Your place', when: 'Now', dur: 'Open', going: ['DF', 'SB'], you: 'host' },
  { id: '5', emoji: '🥪', title: 'Union lunch', host: 'Ashley Turner', hostI: 'AT', place: 'The Union', when: 'Now', dur: '45 min', going: ['AT'], you: 'cant' },
  { id: '6', emoji: '☕', title: 'Coffee with Ashley', host: 'Ashley Turner', hostI: 'AT', place: 'Caffe Apropos', when: 'Now', dur: '30 min', going: ['AT'], you: 'invited' },
];

export const NAMES: Record<string, string> = {
  EC: 'Emily Carter', JM: 'Jacob Miller', MB: 'Michael Brooks', AT: 'Ashley Turner', DF: 'Daniel Foster', SB: 'Sarah Bennett', ME: 'You',
  OP: 'Olivia Parker', EW: 'Ethan Ward', TH: 'Tyler Hughes',
};

export type MockEvent = { id: string; emoji: string; title: string; place: string; time: string; going: string[]; maybe: string[]; cant: string[]; me: You | null; hangoutId?: string };
export type MockGroup = { id: string; name: string; emoji: string; members: { i: string; n: string; s: Availability; st: string; uri?: string; color?: string }[]; best: string; heat: number[][]; events: MockEvent[]; code?: string };

export const GROUPS: MockGroup[] = [
  {
    id: 'gym', name: 'Lifting Monkeys', emoji: '🏋️',
    members: [
      { i: 'JM', n: 'Jacob Miller', s: 'free', st: 'free · RPAC Gym' },
      { i: 'MB', n: 'Michael Brooks', s: 'busy', st: 'in class · until 3:30' },
      { i: 'AT', n: 'Ashley Turner', s: 'free', st: 'free for 15 min' },
    ],
    best: '✨ Best: weekday evenings & Sat afternoon',
    heat: [[0, 0, 1, 2, 3, 1], [0, 1, 1, 1, 3, 0], [0, 0, 1, 1, 2, 2], [0, 0, 0, 2, 3, 1], [0, 0, 1, 1, 3, 1], [1, 2, 2, 3, 2, 0], [0, 0, 1, 1, 2, 0]],
    events: [{ id: 'e1', emoji: '🏀', title: 'Pickup at RPAC', place: 'RPAC Gym', time: 'Today · 4:00 PM', going: ['JM'], maybe: ['AT'], cant: [], me: null }],
  },
  {
    id: 'study', name: 'Study Squad', emoji: '📚',
    members: [
      { i: 'EC', n: 'Emily Carter', s: 'free', st: 'free · Thompson Library' },
      { i: 'AT', n: 'Ashley Turner', s: 'free', st: 'free for 15 min' },
      { i: 'DF', n: 'Daniel Foster', s: 'busy', st: 'studying · Hagerty' },
      { i: 'MB', n: 'Michael Brooks', s: 'busy', st: 'in class' },
    ],
    best: '✨ Best: Tue & Thu afternoons',
    heat: [[0, 0, 1, 1, 0, 0], [1, 1, 2, 4, 1, 0], [0, 0, 1, 1, 0, 0], [1, 1, 2, 4, 2, 0], [0, 0, 2, 1, 1, 0], [0, 0, 0, 1, 1, 0], [0, 1, 2, 2, 2, 0]],
    events: [{ id: 'e2', emoji: '📚', title: 'Midterm cram session', place: 'Thompson Library', time: 'Thu · 2:00 PM', going: ['EC', 'AT'], maybe: ['DF'], cant: [], me: null }],
  },
  {
    id: 'roomies', name: 'Roommates', emoji: '🏠',
    members: [
      { i: 'SB', n: 'Sarah Bennett', s: 'offline', st: 'offline' },
      { i: 'MB', n: 'Michael Brooks', s: 'busy', st: 'in class' },
    ],
    best: '✨ Best: weeknights',
    heat: [[0, 0, 0, 1, 2, 2], [0, 0, 0, 1, 2, 2], [0, 0, 1, 0, 2, 1], [0, 0, 0, 1, 2, 2], [0, 0, 0, 1, 1, 1], [1, 1, 1, 2, 2, 2], [1, 1, 1, 1, 2, 1]],
    events: [{ id: 'e3', emoji: '🍜', title: 'Grocery + dinner', place: 'Kroger', time: 'Sun · 6:00 PM', going: ['SB'], maybe: [], cant: ['MB'], me: null }],
  },
];

/* friend directory for the create-group picker */
export const GROUP_DIR = [
  { i: 'EC', n: 'Emily Carter' }, { i: 'JM', n: 'Jacob Miller' }, { i: 'MB', n: 'Michael Brooks' },
  { i: 'AT', n: 'Ashley Turner' }, { i: 'DF', n: 'Daniel Foster' }, { i: 'SB', n: 'Sarah Bennett' },
];

export type MockRoutine = { id: string; emoji: string; name: string; when: string; days: number[]; friends: string[]; on: boolean; slots?: number[]; start?: string; end?: string };
export const ROUTINES: MockRoutine[] = [
  { id: 'r1', emoji: '🏋️', name: 'Morning gym', when: '7:00 – 8:00 AM', days: [0, 2, 4], friends: ['JM', 'MB'], on: true },
  { id: 'r2', emoji: '📚', name: 'Library study block', when: '2:00 – 4:00 PM', days: [1, 3, 6], friends: ['EC', 'AT', 'DF'], on: true },
  { id: 'r3', emoji: '🍜', name: 'Friday dinner', when: '6:30 PM', days: [4], friends: ['SB', 'MB'], on: false },
];

/* ---- Plans dashboard model (long-lead coordination) ---- */
export type PlanStatus = Rsvp | 'invited';
export type PlanPerson = { i: string; name: string; st: PlanStatus; circle: string; me?: boolean; avatarUri?: string; avatarColor?: string };
/* Self-detection on plan people. Live rows carry an explicit `me` flag — a friend's real
   initials can legitimately be 'ME' (e.g. Mary Evans) and must NOT read as you. Mock rows
   predate the flag and fall back to the 'ME' sentinel. */
export const isMeP = (x: PlanPerson) => x.me ?? x.i === 'ME';
export type HangoutState = 'open' | 'pending' | 'live' | 'ended';
export type MockPlan = {
  id: string; emoji: string; name: string; when: string; loc: string;
  invited: string[]; going: number; maybe: number;
  mine?: boolean; day: number; note?: string; code?: string; people: PlanPerson[];
  startMs?: number; durationMins?: number | null; // real start time + duration → live countdown
  state?: HangoutState; startedBy?: string; // lifecycle — drives the Start/Live UI (see Hangout.state)
  iArrived?: boolean; // have I tapped "I'm here"? (drives the On-my-way / I'm-here arrival CTAs)
};

export const PLANS: MockPlan[] = [
  { id: 'p0', emoji: '🎮', name: 'Smash night', when: 'Tonight · 8:00 PM', loc: 'My place', invited: ['ME', 'JM', 'DF'], going: 3, maybe: 1, mine: true, day: 0,
    note: 'BYO controller. Pizza at 8:30 — Venmo me $6.',
    people: [
      { i: 'ME', name: 'You', st: 'going', circle: 'Host' },
      { i: 'JM', name: 'Jacob Miller', st: 'going', circle: 'Lifting Monkeys' },
      { i: 'DF', name: 'Daniel Foster', st: 'going', circle: 'Individual Friend' },
      { i: 'SB', name: 'Sarah Bennett', st: 'maybe', circle: 'Individual Friend' },
      { i: 'AT', name: 'Ashley Turner', st: 'invited', circle: 'Study Crew' },
      { i: 'MB', name: 'Michael Brooks', st: 'cant', circle: 'Lifting Monkeys' },
    ] },
  { id: 'p1', emoji: '🍽️', name: 'Birthday dinner', when: 'Fri · 7:00 PM', loc: 'Marshall', invited: ['EC', 'JM', 'AT', 'MB', 'SB'], going: 4, maybe: 2, day: 5,
    people: [
      { i: 'ME', name: 'You', st: 'going', circle: 'You' },
      { i: 'EC', name: 'Emily Carter', st: 'going', circle: 'Individual Friend' },
      { i: 'JM', name: 'Jacob Miller', st: 'going', circle: 'Lifting Monkeys' },
      { i: 'AT', name: 'Ashley Turner', st: 'going', circle: 'Study Crew' },
      { i: 'MB', name: 'Michael Brooks', st: 'going', circle: 'Lifting Monkeys' },
      { i: 'SB', name: 'Sarah Bennett', st: 'maybe', circle: 'Individual Friend' },
      { i: 'OP', name: 'Olivia Parker', st: 'maybe', circle: 'Individual Friend' },
      { i: 'DF', name: 'Daniel Foster', st: 'invited', circle: 'Study Crew' },
    ] },
  { id: 'p2', emoji: '🎬', name: 'Movie night', when: 'Sat · 9:00 PM', loc: 'Union Theater', invited: ['JM', 'DF', 'AT'], going: 3, maybe: 1, day: 6,
    people: [
      { i: 'ME', name: 'You', st: 'maybe', circle: 'You' },
      { i: 'JM', name: 'Jacob Miller', st: 'going', circle: 'Lifting Monkeys' },
      { i: 'DF', name: 'Daniel Foster', st: 'going', circle: 'Individual Friend' },
      { i: 'AT', name: 'Ashley Turner', st: 'going', circle: 'Study Crew' },
      { i: 'SB', name: 'Sarah Bennett', st: 'maybe', circle: 'Individual Friend' },
      { i: 'EC', name: 'Emily Carter', st: 'invited', circle: 'Individual Friend' },
    ] },
  { id: 'p3', emoji: '🏀', name: 'Weekend pickup', when: 'Sun · 2:00 PM', loc: 'RPAC Court 3', invited: ['JM', 'MB', 'OP', 'DF'], going: 5, maybe: 0, day: 7,
    people: [
      { i: 'ME', name: 'You', st: 'invited', circle: 'You' },
      { i: 'JM', name: 'Jacob Miller', st: 'going', circle: 'Lifting Monkeys' },
      { i: 'MB', name: 'Michael Brooks', st: 'going', circle: 'Lifting Monkeys' },
      { i: 'OP', name: 'Olivia Parker', st: 'going', circle: 'Individual Friend' },
      { i: 'DF', name: 'Daniel Foster', st: 'going', circle: 'Individual Friend' },
      { i: 'EC', name: 'Emily Carter', st: 'going', circle: 'Individual Friend' },
      { i: 'AT', name: 'Ashley Turner', st: 'invited', circle: 'Study Crew' },
    ] },
];

/* quick cross-circle invite pills on the create-plan sheet */
export const INVITE_PILLS = [
  { label: 'Tyler H.', near: true },
  { label: 'Sarah B.', near: true },
  { label: 'Ethan W.', near: true },
  { label: 'Lifting Monkeys', near: false },
  { label: 'Study Crew', near: false },
];

/* Group quick-invite suggestions for the hangout pickers (Home + Plans). Sourced from GROUPS so the
   suggestion chips, the invite search, and the crew/member expansion all agree on one roster. */
export type InviteGroup = { name: string; emoji: string; members: string[] };
export const INVITE_GROUPS: InviteGroup[] = GROUPS.map((g) => ({
  name: g.name, emoji: g.emoji, members: g.members.map((m) => m.i),
}));
/* group name → member initials (invitee/crew expansion). */
export const GROUP_MEMBERS: Record<string, string[]> = Object.fromEntries(
  INVITE_GROUPS.map((g) => [g.name, g.members]),
);

/* A group event is JUST a plan where every group member is invited — no other difference. Map each
   group event to a Plans-tab plan with the full roster so Circles → Groups events sync into
   Plans / Upcoming. RSVPs carry over per-member; you (ME) take your event RSVP (default invited). */
export function groupEventToPlan(e: MockEvent, g: MockGroup): MockPlan {
  const rsvpOf = (i: string): PlanStatus =>
    e.going.includes(i) ? 'going' : e.maybe.includes(i) ? 'maybe' : e.cant.includes(i) ? 'cant' : 'invited';
  const meSt: PlanStatus = e.me === 'host' || e.me === 'going' ? 'going' : e.me === 'maybe' ? 'maybe' : e.me === 'cant' ? 'cant' : 'invited';
  const dayOf = (when: string): number => {
    const t = when.split(/[ ·]/)[0];
    if (/today/i.test(t)) return 0;
    if (/tomorrow/i.test(t)) return 1;
    const idx = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].findIndex((d) => t.startsWith(d));
    return idx >= 0 ? idx + 2 : 5;
  };
  const people: PlanPerson[] = [
    { i: 'ME', name: 'You', st: meSt, circle: g.name },
    ...g.members.map((m) => ({ i: m.i, name: m.n, st: rsvpOf(m.i), circle: g.name })),
  ];
  return {
    id: `ge_${g.id}_${e.id}`, emoji: e.emoji, name: e.title, when: e.time, loc: e.place,
    invited: ['ME', ...g.members.map((m) => m.i)],
    going: people.filter((p) => p.st === 'going').length,
    maybe: people.filter((p) => p.st === 'maybe').length,
    mine: false, day: dayOf(e.time), people,
  };
}
/* Seeded group events, flattened to Plans-tab plans (every member invited). */
export const GROUP_EVENT_PLANS: MockPlan[] = GROUPS.flatMap((g) => g.events.map((e) => groupEventToPlan(e, g)));

/* ---- Friends screen: rows + profile records (profile.js parity) ---- */
export type FriendRow = { name: string; initials: string; phone: string; locOn: boolean; fav?: boolean; avatarColor?: string; avatarUri?: string; uid?: string };
export const FRIEND_ROWS: FriendRow[] = [
  { name: 'Emily Carter', initials: 'EC', phone: '+1 614 555 0182', locOn: true, fav: true, avatarColor: 'indigo' },
  { name: 'Jacob Miller', initials: 'JM', phone: '+1 614 555 0147', locOn: false, avatarColor: 'blue' },
  { name: 'Michael Brooks', initials: 'MB', phone: '+1 614 555 0193', locOn: false, avatarColor: 'slate' },
  { name: 'Ashley Turner', initials: 'AT', phone: '+1 614 555 0166', locOn: true, fav: true, avatarColor: 'rose' },
  { name: 'Daniel Foster', initials: 'DF', phone: '+1 614 555 0120', locOn: false, avatarColor: 'teal' },
  { name: 'Sarah Bennett', initials: 'SB', phone: '+1 614 555 0108', locOn: false, avatarColor: 'violet' },
  { name: 'Kayla Yeung', initials: 'KY', phone: '+1 614 555 0201', locOn: true, avatarColor: 'fuchsia' },
  { name: 'Grace Nguyen', initials: 'GN', phone: '+1 614 555 0214', locOn: false, avatarColor: 'amber' },
  { name: 'Jisoo Park', initials: 'JP', phone: '+1 614 555 0228', locOn: true, avatarColor: 'violet' },
  { name: 'Camila Reyes', initials: 'CR', phone: '+1 614 555 0233', locOn: false, avatarColor: 'rose' },
  { name: 'Diego Morales', initials: 'DM', phone: '+1 614 555 0247', locOn: false, avatarColor: 'blue' },
  { name: 'Kevin Zhang', initials: 'KZ', phone: '+1 614 555 0255', locOn: false, avatarColor: 'slate' },
];

export type Profile = { status: Availability; statusText: string; loc: string; week: string[]; photoUri?: string; username?: string; phone?: string; banner?: string; interests?: string[]; bio?: string };
export const PROFILES: Record<string, Profile> = {
  'Emily Carter': { status: 'free', statusText: 'Free for 30 min', loc: 'Thompson Library', week: ['bbbbff', 'bbmmff', 'ffbbbm', 'bbbbff', 'fffffm', 'mmfffb', 'bbfffb'], banner: 'ocean', interests: ['Study', 'Coffee', 'Reading'], bio: 'Pre-med & library gremlin. Always down for a coffee break.' },
  'Jacob Miller': { status: 'free', statusText: 'Free for 1 hr', loc: 'RPAC Gym', week: ['ffffbb', 'ffmmbf', 'bbbbff', 'ffffmb', 'ffbbff', 'ffffff', 'bbbbmf'], banner: 'rose', interests: ['Gym', 'Basketball', 'Food'], bio: 'Lifting heavy, eating heavier. Hoop after 5?' },
  'Michael Brooks': { status: 'busy', statusText: 'In class until 3:30', loc: 'Hitchcock Hall', week: ['bbbbmf', 'bbbbff', 'mmbbbf', 'bbffff', 'bbbbmf', 'ffffbb', 'bbffmb'], banner: 'violet', interests: ['Gaming', 'Movies', 'Boba'], bio: 'CS major. Ranked grind by night.' },
  'Ashley Turner': { status: 'free', statusText: 'Free for 15 min', loc: 'Caffe Apropos', week: ['ffbbbf', 'ffmmbf', 'bbfffb', 'ffbbmf', 'ffffbb', 'mmfffb', 'bbfffm'], banner: 'peach', interests: ['Coffee', 'Thrifting', 'Art'], bio: 'Caffeine-powered. Thrift trips always welcome.' },
  'Daniel Foster': { status: 'busy', statusText: 'Studying · do not disturb', loc: 'Hagerty Hall', week: ['bbbbff', 'bbmmbf', 'ffbbbm', 'bbbbff', 'ffffmb', 'mmfffb', 'bbfffb'], banner: 'sunset', interests: ['Study', 'Running', 'Photography'], bio: 'Econ. Morning runner. Heads-down during finals.' },
  'Sarah Bennett': { status: 'offline', statusText: 'Offline', loc: 'Last seen 2h ago', week: ['bbbbbb', 'bbbbbm', 'bbbbbb', 'bbbbmb', 'bbbbbb', 'bbmmbb', 'bbbbbb'], banner: 'ocean', interests: ['Yoga', 'Reading', 'Cooking'], bio: 'Slow mornings and good books.' },
  'Kayla Yeung': { status: 'free', statusText: 'Free for 45 min', loc: 'Caffe Apropos', week: ['ffbbff', 'ffffbm', 'bbfffb', 'ffffmf', 'ffbbff', 'mmfffb', 'bbfffm'], banner: 'rose', interests: ['Boba', 'Dance', 'Movies'], bio: 'Boba enthusiast. Will dance anywhere.' },
  'Grace Nguyen': { status: 'busy', statusText: 'In lab until 5', loc: 'Caldwell Lab', week: ['bbbbmf', 'bbffbf', 'mmbbbf', 'bbbbff', 'ffbbmb', 'ffffbb', 'bbbbmf'], banner: 'violet', interests: ['Study', 'Climbing', 'Coffee'], bio: 'Bio research by day, climbing gym by night.' },
  'Jisoo Park': { status: 'free', statusText: 'Free · no timer', loc: 'Oxley Hall', week: ['ffffbf', 'ffmmff', 'bbfffb', 'ffbbff', 'ffffbb', 'fffffb', 'mmfffb'], banner: 'peach', interests: ['Live music', 'Art', 'Coffee'], bio: 'Design student. Always at a show.' },
  'Camila Reyes': { status: 'free', statusText: 'Free for 20 min', loc: 'Sullivant Hall', week: ['ffbbbf', 'ffffbm', 'bbfffm', 'ffbbbf', 'ffffbb', 'mmfffb', 'bbfffb'], banner: 'ocean', interests: ['Soccer', 'Food', 'Photography'], bio: 'Soccer and tacos, in that order.' },
  'Diego Morales': { status: 'busy', statusText: 'At work until 6', loc: 'Hudson St', week: ['bbbbmf', 'bbbbff', 'mmbbbf', 'bbbbmf', 'bbbbff', 'ffbbbb', 'bbffmb'], banner: 'sunset', interests: ['Gym', 'Gaming', 'Food'], bio: 'Work hard, queue harder.' },
  'Kevin Zhang': { status: 'offline', statusText: 'Offline', loc: 'Last seen 1h ago', week: ['bbbbbb', 'bbbbmb', 'bbbbbb', 'bbbbbm', 'bbbbbb', 'bbmmbb', 'bbbbbb'], banner: 'violet', interests: ['Gaming', 'Study', 'Boba'], bio: 'AFK. Probably in lab.' },
};

/* notifications (shared bell) */
export const NOTIFS = [
  { e: '👋', t: 'Nora Whitfield wants to be friends', m: 'just now', a: 'Add' },
  { e: '⚡', t: 'Daniel Foster wants to hang · Coffee now', m: '1 min ago', a: 'Request' },
  { e: '🎮', t: 'Smash night is today — ready to start?', m: '1 min ago', a: 'Start' },
  { e: '👋', t: 'Emily Carter plinged you — free for 30 min', m: '2 min ago', a: 'Reply' },
  { e: '☕', t: 'Ashley Turner wants to grab coffee', m: '8 min ago', a: 'Join' },
  { e: '🏀', t: 'Jacob Miller started a pickup game at RPAC', m: '15 min ago', a: 'Join' },
];
