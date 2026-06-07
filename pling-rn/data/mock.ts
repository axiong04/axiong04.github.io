/* Static demo data for the UI build. Mirrors the prototype.
   Swap for Firestore hooks in the functionality phase. */
import type { Availability } from '@/lib/types';

export type MockFriend = {
  id: string; name: string; initials: string; status: Availability;
  loc: string; timer: string; locShared: boolean;
  dist: number;     // miles to you (arbitrary)
  freeMins: number; // remaining free minutes; 9999 if not free (sort key)
  rec: number;      // recommended rank (asc)
  week: string[]; // 7 rows x 4 chars: f/m/b
};

export const FRIENDS: MockFriend[] = [
  { id: 'hy', name: 'Helen Yan', initials: 'HY', status: 'free', loc: 'Thompson Library', timer: 'free 30m', locShared: true,
    dist: 0.3, freeMins: 30, rec: 1, week: ['bbff', 'bmff', 'fbbm', 'bbff', 'fffm', 'mffb', 'bffb'] },
  { id: 'nl', name: 'Nik Lako', initials: 'NL', status: 'free', loc: 'RPAC Gym', timer: 'free 1h', locShared: false,
    dist: 0.8, freeMins: 60, rec: 2, week: ['ffbb', 'fmbf', 'bbff', 'ffmb', 'fbff', 'ffff', 'bbmf'] },
  { id: 'ag', name: 'Ansh Gupta', initials: 'AG', status: 'busy', loc: 'Class until 3:30', timer: 'away', locShared: false,
    dist: 1.2, freeMins: 9999, rec: 4, week: ['bbmf', 'bbff', 'mbbf', 'bfff', 'bbmf', 'ffbb', 'bfmb'] },
  { id: 'sc', name: 'Shashank Chanomulu', initials: 'SC', status: 'free', loc: 'Hunza Valley', timer: 'free 15m', locShared: true,
    dist: 6800, freeMins: 15, rec: 3, week: ['fbbf', 'fmbf', 'bffb', 'fbmf', 'ffbb', 'mffb', 'bffm'] },
  { id: 'je', name: 'Jeffery Epstein', initials: 'JE', status: 'busy', loc: 'Studying · Hagerty', timer: 'away', locShared: false,
    dist: 0.6, freeMins: 9999, rec: 5, week: ['bbff', 'bmbf', 'fbbm', 'bbff', 'ffmb', 'mffb', 'bffb'] },
  { id: 'tw', name: 'Tara Whitfield', initials: 'TW', status: 'offline', loc: 'Offline', timer: '', locShared: false,
    dist: 2.1, freeMins: 9999, rec: 6, week: ['bbbb', 'bbbm', 'bbbb', 'bbmb', 'bbbb', 'bmbb', 'bbbb'] },
];

/* extra friends that only appear in the all-friends search lists */
export const SEARCH_FRIENDS: { initials: string; name: string; sub: string; free: boolean; dist: number; freeMins: number; rec: number }[] = [
  { initials: 'HY', name: 'Helen Yan', sub: 'free 30m', free: true, dist: 0.3, freeMins: 30, rec: 1 },
  { initials: 'NL', name: 'Nik Lako', sub: 'free 1h', free: true, dist: 0.8, freeMins: 60, rec: 2 },
  { initials: 'AG', name: 'Ansh Gupta', sub: 'in class · until 3:30', free: false, dist: 1.2, freeMins: 9999, rec: 5 },
  { initials: 'SC', name: 'Shashank Chanomulu', sub: 'free 15m', free: true, dist: 6800, freeMins: 15, rec: 4 },
  { initials: 'JE', name: 'Jeffery Epstein', sub: 'studying · Hagerty', free: false, dist: 0.6, freeMins: 9999, rec: 6 },
  { initials: 'TW', name: 'Tara Whitfield', sub: 'offline', free: false, dist: 2.1, freeMins: 9999, rec: 7 },
  { initials: 'MD', name: 'Marco Diaz', sub: 'offline', free: false, dist: 3.4, freeMins: 9999, rec: 8 },
  { initials: 'PN', name: 'Priya Nair', sub: 'free 45m', free: true, dist: 0.9, freeMins: 45, rec: 3 },
  { initials: 'CM', name: 'Colin Ma', sub: 'offline', free: false, dist: 1.7, freeMins: 9999, rec: 9 },
];

/* "Suggested to invite" — distant friends nudged on the Plans dashboard */
export const SUGGESTED_INVITE: { initials: string; name: string; sub: string }[] = [
  { initials: 'CM', name: 'Colin Ma', sub: '2 wks quiet' },
  { initials: 'TW', name: 'Tara W.', sub: '10 days' },
  { initials: 'PN', name: 'Priya N.', sub: 'new here' },
  { initials: 'MD', name: 'Marco D.', sub: '3 wks' },
  { initials: 'JE', name: 'Jeffery E.', sub: '1 wk' },
];

export const RECENT = [
  { emoji: '🟢', text: 'Ansh Gupta is free now', time: '1 hr ago' },
  { emoji: '☕', text: 'Shashank wants to grab coffee', time: '8 min ago' },
  { emoji: '🏀', text: 'Nik started a pickup game at RPAC', time: '15 min ago' },
  { emoji: '👤', text: 'Colin Ma joined Pling from your contacts', time: 'Yesterday' },
];

export type You = 'invited' | 'going' | 'maybe' | 'cant' | 'host';
export type MockHangout = {
  id: string; emoji: string; title: string; host: string; hostI: string;
  place: string; when: string; dur: string; going: string[]; you: You;
};

export const HANGOUTS: MockHangout[] = [
  { id: '1', emoji: '☕', title: 'Coffee run', host: 'Helen Yan', hostI: 'HY', place: 'Berry Café', when: 'Now', dur: '1 hr', going: ['HY', 'SC'], you: 'invited' },
  { id: '2', emoji: '🍜', title: 'Late dinner', host: 'Ansh Gupta', hostI: 'AG', place: 'Kenny Rd', when: 'Today · 8:00 PM', dur: '2 hr', going: ['AG', 'TW'], you: 'invited' },
  { id: '3', emoji: '🏀', title: 'Pickup at RPAC', host: 'Nik Lako', hostI: 'NL', place: 'RPAC Gym', when: 'Now', dur: '2 hr', going: ['NL', 'JE'], you: 'maybe' },
  { id: '4', emoji: '🎮', title: 'Smash night', host: 'You', hostI: 'ME', place: 'Your place', when: 'Now', dur: 'Open', going: ['JE', 'TW'], you: 'host' },
  { id: '5', emoji: '🥪', title: 'Union lunch', host: 'Shashank Chanomulu', hostI: 'SC', place: 'The Union', when: 'Now', dur: '45 min', going: ['SC'], you: 'cant' },
];

export const NAMES: Record<string, string> = {
  HY: 'Helen Yan', NL: 'Nik Lako', AG: 'Ansh Gupta', SC: 'Shashank Chanomulu', JE: 'Jeffery Epstein', TW: 'Tara Whitfield', ME: 'You',
};

export type MockEvent = { id: string; emoji: string; title: string; place: string; time: string; going: string[]; maybe: string[]; cant: string[]; me: You | null };
export type MockGroup = { id: string; name: string; emoji: string; members: { i: string; n: string; s: Availability; st: string }[]; best: string; heat: number[][]; events: MockEvent[] };

export const GROUPS: MockGroup[] = [
  {
    id: 'gym', name: 'Lifting Monkeys', emoji: '🏋️',
    members: [
      { i: 'NL', n: 'Nik Lako', s: 'free', st: 'free · RPAC Gym' },
      { i: 'AG', n: 'Ansh Gupta', s: 'busy', st: 'in class · until 3:30' },
      { i: 'SC', n: 'Shashank Chanomulu', s: 'free', st: 'free for 15 min' },
    ],
    best: '✨ Best: weekday evenings & Sat afternoon',
    heat: [[0, 0, 2, 1], [0, 1, 3, 0], [0, 0, 1, 2], [0, 0, 3, 3], [0, 0, 3, 1], [1, 2, 3, 0], [0, 0, 3, 0]],
    events: [{ id: 'e1', emoji: '🏀', title: 'Pickup at RPAC', place: 'RPAC Gym', time: 'Today · 4:00 PM', going: ['NL'], maybe: ['SC'], cant: [], me: null }],
  },
  {
    id: 'study', name: 'Study Squad', emoji: '📚',
    members: [
      { i: 'HY', n: 'Helen Yan', s: 'free', st: 'free · Thompson Library' },
      { i: 'SC', n: 'Shashank Chanomulu', s: 'free', st: 'free for 15 min' },
      { i: 'JE', n: 'Jeffery Epstein', s: 'busy', st: 'studying · Hagerty' },
      { i: 'AG', n: 'Ansh Gupta', s: 'busy', st: 'in class' },
    ],
    best: '✨ Best: Tue & Thu afternoons',
    heat: [[0, 1, 0, 0], [1, 4, 1, 0], [0, 1, 0, 0], [1, 4, 2, 0], [0, 2, 1, 0], [0, 0, 1, 0], [0, 3, 2, 0]],
    events: [{ id: 'e2', emoji: '📚', title: 'Midterm cram session', place: 'Thompson Library', time: 'Thu · 2:00 PM', going: ['HY', 'SC'], maybe: ['JE'], cant: [], me: null }],
  },
  {
    id: 'roomies', name: 'Roommates', emoji: '🏠',
    members: [
      { i: 'TW', n: 'Tara Whitfield', s: 'offline', st: 'offline' },
      { i: 'AG', n: 'Ansh Gupta', s: 'busy', st: 'in class' },
    ],
    best: '✨ Best: weeknights',
    heat: [[0, 0, 2, 2], [0, 0, 1, 2], [0, 0, 2, 1], [0, 0, 2, 2], [0, 0, 1, 1], [1, 1, 2, 2], [1, 1, 2, 1]],
    events: [{ id: 'e3', emoji: '🍜', title: 'Grocery + dinner', place: 'Kroger', time: 'Sun · 6:00 PM', going: ['TW'], maybe: [], cant: ['AG'], me: null }],
  },
];

/* friend directory for the create-group picker */
export const GROUP_DIR = [
  { i: 'HY', n: 'Helen Yan' }, { i: 'NL', n: 'Nik Lako' }, { i: 'AG', n: 'Ansh Gupta' },
  { i: 'SC', n: 'Shashank Chanomulu' }, { i: 'JE', n: 'Jeffery Epstein' }, { i: 'TW', n: 'Tara Whitfield' },
];

export type MockRoutine = { id: string; emoji: string; name: string; when: string; days: number[]; friends: string[]; on: boolean };
export const ROUTINES: MockRoutine[] = [
  { id: 'r1', emoji: '🏋️', name: 'Morning gym', when: '7:00 – 8:00 AM', days: [0, 2, 4], friends: ['NL', 'AG'], on: true },
  { id: 'r2', emoji: '📚', name: 'Library study block', when: '2:00 – 4:00 PM', days: [1, 3, 6], friends: ['HY', 'SC', 'JE'], on: true },
  { id: 'r3', emoji: '🍜', name: 'Friday dinner', when: '6:30 PM', days: [4], friends: ['TW', 'AG'], on: false },
];

/* ---- Plans dashboard model (long-lead coordination) ---- */
export type PlanStatus = 'going' | 'maybe' | 'invited' | 'cant';
export type PlanPerson = { i: string; name: string; st: PlanStatus; circle: string };
export type MockPlan = {
  id: string; emoji: string; name: string; when: string; loc: string;
  invited: string[]; going: number; maybe: number;
  mine?: boolean; day: number; note?: string; people: PlanPerson[];
};

export const PLANS: MockPlan[] = [
  { id: 'p0', emoji: '🎮', name: 'Smash night', when: 'Tonight · 8:00 PM', loc: 'My place', invited: ['ME', 'NL', 'JE'], going: 3, maybe: 1, mine: true, day: 0,
    note: 'BYO controller. Pizza at 8:30 — Venmo me $6.',
    people: [
      { i: 'ME', name: 'You', st: 'going', circle: 'Host' },
      { i: 'NL', name: 'Nik Lako', st: 'going', circle: 'Lifting Monkeys' },
      { i: 'JE', name: 'Jeffery Epstein', st: 'going', circle: 'Individual Friend' },
      { i: 'TW', name: 'Tara Whitfield', st: 'maybe', circle: 'Individual Friend' },
      { i: 'SC', name: 'Shashank Chanomulu', st: 'invited', circle: 'Study Crew' },
      { i: 'AG', name: 'Ansh Gupta', st: 'cant', circle: 'Lifting Monkeys' },
    ] },
  { id: 'p1', emoji: '🍽️', name: 'Birthday dinner', when: 'Fri · 7:00 PM', loc: 'Marshall', invited: ['HY', 'NL', 'SC', 'AG', 'TW'], going: 4, maybe: 2, day: 5,
    people: [
      { i: 'ME', name: 'You', st: 'going', circle: 'You' },
      { i: 'HY', name: 'Helen Yan', st: 'going', circle: 'Individual Friend' },
      { i: 'NL', name: 'Nik Lako', st: 'going', circle: 'Lifting Monkeys' },
      { i: 'SC', name: 'Shashank Chanomulu', st: 'going', circle: 'Study Crew' },
      { i: 'AG', name: 'Ansh Gupta', st: 'going', circle: 'Lifting Monkeys' },
      { i: 'TW', name: 'Tara Whitfield', st: 'maybe', circle: 'Individual Friend' },
      { i: 'MD', name: 'Marco Diaz', st: 'maybe', circle: 'Individual Friend' },
      { i: 'JE', name: 'Jeffery Epstein', st: 'invited', circle: 'Study Crew' },
    ] },
  { id: 'p2', emoji: '🎬', name: 'Movie night', when: 'Sat · 9:00 PM', loc: 'Union Theater', invited: ['NL', 'JE', 'SC'], going: 3, maybe: 1, day: 6,
    people: [
      { i: 'ME', name: 'You', st: 'maybe', circle: 'You' },
      { i: 'NL', name: 'Nik Lako', st: 'going', circle: 'Lifting Monkeys' },
      { i: 'JE', name: 'Jeffery Epstein', st: 'going', circle: 'Individual Friend' },
      { i: 'SC', name: 'Shashank Chanomulu', st: 'going', circle: 'Study Crew' },
      { i: 'TW', name: 'Tara Whitfield', st: 'maybe', circle: 'Individual Friend' },
      { i: 'HY', name: 'Helen Yan', st: 'invited', circle: 'Individual Friend' },
    ] },
  { id: 'p3', emoji: '🏀', name: 'Weekend pickup', when: 'Sun · 2:00 PM', loc: 'RPAC Court 3', invited: ['NL', 'AG', 'MD', 'JE'], going: 5, maybe: 0, day: 7,
    people: [
      { i: 'ME', name: 'You', st: 'invited', circle: 'You' },
      { i: 'NL', name: 'Nik Lako', st: 'going', circle: 'Lifting Monkeys' },
      { i: 'AG', name: 'Ansh Gupta', st: 'going', circle: 'Lifting Monkeys' },
      { i: 'MD', name: 'Marco Diaz', st: 'going', circle: 'Individual Friend' },
      { i: 'JE', name: 'Jeffery Epstein', st: 'going', circle: 'Individual Friend' },
      { i: 'HY', name: 'Helen Yan', st: 'going', circle: 'Individual Friend' },
      { i: 'SC', name: 'Shashank Chanomulu', st: 'invited', circle: 'Study Crew' },
    ] },
];

/* quick cross-circle invite pills on the create-plan sheet */
export const INVITE_PILLS = [
  { label: 'Colin M.', near: true },
  { label: 'Tara W.', near: true },
  { label: 'Priya N.', near: true },
  { label: 'Lifting Monkeys', near: false },
  { label: 'Study Crew', near: false },
];

/* ---- Friends screen: rows + profile records (profile.js parity) ---- */
export type FriendRow = { name: string; initials: string; phone: string; locOn: boolean };
export const FRIEND_ROWS: FriendRow[] = [
  { name: 'Helen Yan', initials: 'HY', phone: '+1 614 555 0182', locOn: true },
  { name: 'Nik Lako', initials: 'NL', phone: '+1 614 555 0147', locOn: false },
  { name: 'Ansh Gupta', initials: 'AG', phone: '+1 614 555 0193', locOn: false },
  { name: 'Shashank Chanomulu', initials: 'SC', phone: '+1 614 555 0166', locOn: true },
  { name: 'Jeffery Epstein', initials: 'JE', phone: '+1 614 555 0120', locOn: false },
  { name: 'Tara Whitfield', initials: 'TW', phone: '+1 614 555 0108', locOn: false },
];

export type Profile = { status: Availability; statusText: string; loc: string; week: string[] };
export const PROFILES: Record<string, Profile> = {
  'Helen Yan': { status: 'free', statusText: 'Free for 30 min', loc: 'Thompson Library', week: ['bbff', 'bmff', 'fbbm', 'bbff', 'fffm', 'mffb', 'bffb'] },
  'Nik Lako': { status: 'free', statusText: 'Free for 1 hr', loc: 'RPAC Gym', week: ['ffbb', 'fmbf', 'bbff', 'ffmb', 'fbff', 'ffff', 'bbmf'] },
  'Ansh Gupta': { status: 'busy', statusText: 'In class until 3:30', loc: 'Hitchcock Hall', week: ['bbmf', 'bbff', 'mbbf', 'bfff', 'bbmf', 'ffbb', 'bfmb'] },
  'Shashank Chanomulu': { status: 'free', statusText: 'Free for 15 min', loc: 'Hunza Valley, Pakistan', week: ['fbbf', 'fmbf', 'bffb', 'fbmf', 'ffbb', 'mffb', 'bffm'] },
  'Jeffery Epstein': { status: 'busy', statusText: 'Studying · do not disturb', loc: 'Hagerty Hall', week: ['bbff', 'bmbf', 'fbbm', 'bbff', 'ffmb', 'mffb', 'bffb'] },
  'Tara Whitfield': { status: 'offline', statusText: 'Offline', loc: 'Last seen 2h ago', week: ['bbbb', 'bbbm', 'bbbb', 'bbmb', 'bbbb', 'bmbb', 'bbbb'] },
};

/* notifications (shared bell) */
export const NOTIFS = [
  { e: '👋', t: 'Helen Yan plinged you — free for 30 min', m: '2 min ago', a: 'Reply' },
  { e: '☕', t: 'Shashank wants to grab coffee', m: '8 min ago', a: 'Join' },
  { e: '🏀', t: 'Nik started a pickup game at RPAC', m: '15 min ago', a: 'Join' },
];
