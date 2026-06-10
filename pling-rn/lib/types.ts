import type { Timestamp } from 'firebase/firestore';

export type Availability = 'free' | 'busy' | 'offline';
export type Rsvp = 'going' | 'maybe' | 'cant';

export interface UserDoc {
  uid: string;
  name: string;
  phone: string;
  initials: string;
  /** avatar gradient key (theme/tokens AVATAR_GRADIENTS); fallback when no photo */
  avatarColor?: string;
  /** uploaded profile photo (Firebase Storage download URL); overrides the initials avatar */
  photoURL?: string;
  status: Availability;
  freeUntil: Timestamp | null; // when the free window ends; null = open/none
  location: string | null;
  /** friend uids allowed to see your location */
  shareLocationWith: string[];
  /** friend uids you've starred (pinned to top + star badge) */
  favorites?: string[];
  /** persisted settings */
  notificationPrefs?: { plings: boolean; nudges: boolean; sounds: boolean; quiet: boolean };
  privacy?: { location: boolean; active: boolean; receipts: boolean };
  calendarSync?: boolean;
  /** weekly availability grid: 7 rows (Mon→Sun) × 4 chars (Morn/Aft/Eve/Night), f|b. Derived from routines. */
  schedule?: string[];
  /** dev-only: demo data is currently seeded for this account */
  devData?: boolean;
  /** Expo push tokens for this user's devices */
  pushTokens?: string[];
  /** device coordinates (written only when location sharing is on) */
  geo?: { lat: number; lng: number };
}

export interface Friend {
  uid: string;
  name: string;
  initials: string;
  avatarColor?: string;
  photoURL?: string;
  status: Availability;
  location: string | null; // null if not shared with you
  geo?: { lat: number; lng: number }; // only when they share location with you
  schedule?: string[]; // weekly availability grid (7×4 f|b)
  freeUntil: Timestamp | null;
}

export interface Hangout {
  id: string;
  hostId: string;
  emoji: string;
  title: string;
  place: string;
  when: string; // 'now' | ISO-ish display string; refine later
  durationMins: number | null; // null = open-ended
  members: string[]; // uids on the guest list (private — invite only)
  rsvps: Record<string, Rsvp>; // uid -> response
  code: string; // private share code
  note?: string; // host announcement / pinned note for attendees
  createdAt: Timestamp;
}

export interface GroupEvent {
  id: string;
  emoji: string;
  title: string;
  place: string;
  when: string;
  rsvps: Record<string, Rsvp>;
}

export interface Group {
  id: string;
  name: string;
  emoji: string;
  members: string[]; // uids
  /** UI-only: derived live from member schedules (groupToMock). Never stored — Firestore
      rejects nested arrays — so it's absent on live Group docs. */
  heat?: number[][];
}

export interface Pling {
  id: string;
  toUid: string;
  fromUid: string;
  fromName: string;
  emoji: string;
  text: string;
  /** 'Yes' = acceptance receipt sent back to the original sender (drives the link-up screen) */
  action: 'Reply' | 'Join' | 'Add' | 'Yes' | null;
  /** for Join plings — the hangout to join on accept */
  hangoutId?: string;
  /** chosen activity label (e.g. "coffee ☕") for Reply plings */
  activity?: string;
  read: boolean;
  createdAt: Timestamp;
}
