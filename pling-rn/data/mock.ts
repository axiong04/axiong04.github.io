/* Static demo data for the UI build. Mirrors the prototype.
   Swap for Firestore hooks in the functionality phase. */
import type { Availability } from '@/lib/types';

export type MockFriend = {
  id: string; name: string; initials: string; status: Availability;
  loc: string; timer: string; locShared: boolean;
  week: string[]; // 7 rows x 4 chars: f/m/b
};

export const FRIENDS: MockFriend[] = [
  { id: 'hy', name: 'Helen Yan', initials: 'HY', status: 'free', loc: 'Thompson Library', timer: 'free 30m', locShared: true,
    week: ['bbff', 'bmff', 'fbbm', 'bbff', 'fffm', 'mffb', 'bffb'] },
  { id: 'nl', name: 'Nik Lako', initials: 'NL', status: 'free', loc: 'RPAC Gym', timer: 'free 1h', locShared: false,
    week: ['ffbb', 'fmbf', 'bbff', 'ffmb', 'fbff', 'ffff', 'bbmf'] },
  { id: 'ag', name: 'Ansh Gupta', initials: 'AG', status: 'busy', loc: 'Class until 3:30', timer: 'away', locShared: false,
    week: ['bbmf', 'bbff', 'mbbf', 'bfff', 'bbmf', 'ffbb', 'bfmb'] },
  { id: 'sc', name: 'Shashank Chanomulu', initials: 'SC', status: 'free', loc: 'Hunza Valley', timer: 'free 15m', locShared: true,
    week: ['fbbf', 'fmbf', 'bffb', 'fbmf', 'ffbb', 'mffb', 'bffm'] },
  { id: 'je', name: 'Jeffery Epstein', initials: 'JE', status: 'busy', loc: 'Studying · Hagerty', timer: 'away', locShared: false,
    week: ['bbff', 'bmbf', 'fbbm', 'bbff', 'ffmb', 'mffb', 'bffb'] },
  { id: 'tw', name: 'Tara Whitfield', initials: 'TW', status: 'offline', loc: 'Offline', timer: '', locShared: false,
    week: ['bbbb', 'bbbm', 'bbbb', 'bbmb', 'bbbb', 'bmbb', 'bbbb'] },
];

export const RECENT = [
  { emoji: '🟢', text: 'Ansh Gupta is free now', time: '1 hr ago' },
  { emoji: '☕', text: 'Shashank wants to grab coffee', time: '8 min ago' },
  { emoji: '🏀', text: 'Nik started a pickup game at RPAC', time: '15 min ago' },
  { emoji: '👤', text: 'Colin Ma joined Pling from your contacts', time: 'Yesterday' },
];

export const NOTIFS = [
  { emoji: '👋', text: 'Helen Yan plinged you — free for 30 min', time: '2 min ago', action: 'Reply' },
  { emoji: '☕', text: 'Shashank wants to grab coffee', time: '8 min ago', action: 'Join' },
  { emoji: '🏀', text: 'Nik started a pickup game at RPAC', time: '15 min ago', action: 'Join' },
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
      { i: 'HY', n: 'Helen Yan', s: 'free', st: 'free · Library' },
      { i: 'SC', n: 'Shashank Chanomulu', s: 'free', st: 'free 15 min' },
      { i: 'JE', n: 'Jeffery Epstein', s: 'busy', st: 'studying' },
      { i: 'AG', n: 'Ansh Gupta', s: 'busy', st: 'in class' },
    ],
    best: '✨ Best: Tue & Thu afternoons',
    heat: [[0, 1, 0, 0], [1, 4, 1, 0], [0, 1, 0, 0], [1, 4, 2, 0], [0, 2, 1, 0], [0, 0, 1, 0], [0, 3, 2, 0]],
    events: [{ id: 'e2', emoji: '📚', title: 'Midterm cram', place: 'Thompson Library', time: 'Thu · 2:00 PM', going: ['HY', 'SC'], maybe: ['JE'], cant: [], me: null }],
  },
];

export type MockRoutine = { id: string; emoji: string; name: string; when: string; days: number[]; friends: string[]; on: boolean };
export const ROUTINES: MockRoutine[] = [
  { id: 'r1', emoji: '🏋️', name: 'Morning gym', when: '7:00 – 8:00 AM', days: [0, 2, 4], friends: ['NL', 'AG'], on: true },
  { id: 'r2', emoji: '📚', name: 'Library study block', when: '2:00 – 4:00 PM', days: [1, 3, 6], friends: ['HY', 'SC', 'JE'], on: true },
  { id: 'r3', emoji: '🍜', name: 'Friday dinner', when: '6:30 PM', days: [4], friends: ['TW', 'AG'], on: false },
];
