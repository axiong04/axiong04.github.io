import type { Timestamp } from '@/lib/firebase';

export type Availability = 'free' | 'busy' | 'offline';
export type Rsvp = 'going' | 'maybe' | 'cant';

export interface UserDoc {
  uid: string;
  name: string;
  /** unique @handle chosen at signup (lowercase, [a-z0-9_]) */
  username?: string;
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
  /** short self-description shown on your profile */
  bio?: string;
  /** curated interest tags (lib/interests CURATED) — power Discover "For You" + activity suggestions */
  interests?: string[];
  /** profile banner gradient key (lib/interests BANNER_GRADIENTS) */
  banner?: string;
  /** dev-only: demo data is currently seeded for this account */
  devData?: boolean;
  /** Expo push tokens for this user's devices */
  pushTokens?: string[];
  /* NOTE: raw geo deliberately does NOT live on this doc. The user doc is readable by any
     signed-in user (so group/hangout co-members can render names + schedules); coordinates
     live only in users/{uid}/loc/current, which rules gate per-friend via shareLocationWith. */
}

export interface Friend {
  uid: string;
  name: string;
  username?: string;
  /** E.164 number, denormalized onto your friend edge by the acceptFriend function
      (drives Message / Call / FaceTime on the profile sheet). Absent on older edges. */
  phone?: string;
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
  when: string; // human display label ("Today · 7:30 PM"); startAt is the machine-readable time
  startAt?: Timestamp; // real start time — drives the live countdown + auto-expiry (absent on legacy/seed)
  durationMins: number | null; // null = open-ended
  members: string[]; // uids on the guest list (private — invite only)
  rsvps: Record<string, Rsvp>; // uid -> response
  code: string; // private share code
  note?: string; // host announcement / pinned note for attendees
  groupName?: string; // set when proposed from a group — Invites feed shows "via {group}"
  /** venue coordinates (geocoded from `place` at create time) — drives per-member ETA + arrival */
  geo?: { lat: number; lng: number };
  /** per-member arrival state; each member writes ONLY their own key (straight-line ETA from their
      device location to `geo`). Powers the Live Activity's "here" vs "on the way · N min". */
  arrivals?: Record<string, { eta: number; arrived: boolean; at: Timestamp }>;
  createdAt: Timestamp;
}

/* Discover: public nearby events, one active post per user (doc id == authorId),
   auto-expiring when the event starts (expiresAt + Firestore TTL policy). */
export interface DiscoverPost {
  postId: string;
  authorId: string;
  /** denormalized author display (avoids a user-doc read per card) */
  authorName: string;
  authorInitials: string;
  authorColor?: string;
  /** posting identity (personal or org) used for this post — lets an identity edit relabel it */
  asId?: string;
  /** poster contact link (Instagram / GroupMe / website), shown in the poster profile sheet */
  link?: string | null;
  textContent: string;
  imageUrl: string | null;
  /** event category — one of Social / Eats / Sports / Study / Other */
  category: string;
  /** human place label ("the Oval", "100 N High St") — tappable, opens maps */
  place?: string;
  createdAt: Timestamp;
  expiresAt: Timestamp; // the event start time; post expires when the event begins (max 7 days out)
  interestedUsers: string[];
  location: { lat: number; lng: number; geohash: string };
}

export interface GroupEvent {
  id: string;
  emoji: string;
  title: string;
  place: string;
  when: string;
  rsvps: Record<string, Rsvp>;
  /** the hangout doc this proposal fanned out to (Plans/Home mirror) — RSVPs are mirrored
      there so the group card and the Plans card never contradict */
  hangoutId?: string;
}

export interface Group {
  id: string;
  name: string;
  emoji: string;
  members: string[]; // uids
  code?: string; // short share code for join-by-code (absent on legacy groups)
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
