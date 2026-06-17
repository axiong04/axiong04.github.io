# Pling — Firebase setup (Phase 6)

Everything that can be done in code is done. This is the **manual checklist** to take the
app live (Firestore + Auth). Until you finish it, leave `USE_FIREBASE = false` and the app
runs entirely on mock data (`data/mock.ts`) — no backend needed.

## What's already wired (code-complete)
- `lib/firebase.ts` — init **gated** behind `USE_FIREBASE` (mock mode never touches Firebase → runs on Expo Go).
- `lib/types.ts` — Firestore document model (UserDoc / Friend / Hangout / Group / GroupEvent / Pling).
- `firestore.rules` — security rules (presence readable by signed-in users, **hangouts private/invite-only**, groups members-only, plings recipient-only).
- `firebase.json` + `firestore.indexes.json` — deploy config (incl. the `plings` composite index).
- Hooks: `useAuth`, `useMyStatus` (read+write your status), `useFriends` (two-stage presence listener), `useGroups`, `useHangouts` (+ `setRsvp`/`addMember`/`createHangout`/`deleteHangout`).
- **Live data wired:** Home status (read/write) + the **friends list** on Home & Friends (`lib/adapters.ts` maps Firestore → the mock UI shape; falls back to mock when `USE_FIREBASE` is off).
- `app/auth.tsx` — **Phone/SMS sign-in is the primary path** (wired with `expo-firebase-recaptcha` +
  `signInWithPhoneNumber` → code confirm → onboarding). Email/password kept as a fallback toggle.
  (Deps `expo-firebase-recaptcha` + `react-native-webview` already installed.)
  - **Web phone sign-in wired too**: native uses the recaptcha *modal*; web (`Platform.OS==='web'`)
    uses Firebase's DOM `RecaptchaVerifier` bound to a `#recaptcha-container` div, built lazily on
    "Send code". Web also needs your domain under **Auth → Settings → Authorized domains** (add
    `localhost` for dev).
- **Profile onboarding** — after first sign-in (no profile yet) a "Set up profile" step collects
  **name + avatar color** (initials-only avatars, no photo upload → zero-budget) and writes
  `users/{uid}` (`name`, `initials`, `avatarColor`). Existing users skip straight to the app.
- **Add a friend by phone (request → accept)** — `addFriendByPhone(myUid, phone)` (lib/hooks/useFriends)
  looks up the user by `phone` and creates an **'Add' pling** (friend request) addressed to them
  (not an auto-add). It lands in their **"New Plings"** feed (the bell dropdown, `NotifBell`) with
  **Accept / Decline**:
  - **Accept** → `acceptFriendRequest` (lib/hooks/usePlings) writes the **mutual** friend edge + deletes
    the request → both sides see each other live.
  - **Decline** → `dismissPling` deletes the request.
  - Wired to the Friends screen "Add by phone number" box (shows "Request sent to …").
  - Needs the updated `firestore.rules`: a peer may add **themselves** to your friends list
    (reciprocal edge), and the **recipient may delete** their own plings (accept/decline/dismiss).
- **New Plings feed** — `usePlings(uid)` listens `plings where toUid==you orderBy createdAt desc`
  (composite index already declared). `NotifBell` renders live plings when `USE_FIREBASE`, else the
  mock feed. Friend requests (`action:'Add'`) get Accept/Decline; Reply/Join keep their existing UI.
- `lib/seed.ts` — one-tap demo seed (12 friends, 3 circles, 2 hangouts, plings), matching the prototype.
- **Seed button:** Settings → Account → "Seed demo data (dev)" (only shows when `USE_FIREBASE` is true & signed in).

## ☐ Manual steps (do these once)

1. **Tooling**
   ```bash
   npm i -g firebase-tools
   firebase login
   ```

2. **Firebase project + web config.** `app.json` → `expo.extra.firebase` currently points at a
   project (`pling-bb7d3`). Either confirm that's yours, or create your own:
   Firebase console → *Add project* → *Add app → Web* → copy the `firebaseConfig` and paste each
   field into `app.json` → `expo.extra.firebase` (apiKey / authDomain / projectId / storageBucket /
   messagingSenderId / appId).  ← **PLACEHOLDER: paste your real config here.**

3. **Enable Auth.** Console → *Authentication → Get started → Sign-in method* →
   enable **Phone** (this is the primary sign-in). Optionally also enable **Email/Password** (the
   fallback toggle on the sign-in screen). For Phone testing without burning SMS, add a
   *Phone numbers for testing* entry (number + fixed code) under the Phone provider.
   - **Web only:** *Authentication → Settings → Authorized domains* → add `localhost` (dev) and your
     deployed domain. Phone reCAPTCHA on web rejects unlisted domains.

4. **Create Firestore.** Console → *Firestore Database → Create database* → *Production mode* →
   pick a region.

5. **Deploy rules + indexes** (from `pling-rn/`):
   ```bash
   firebase use <your-project-id>     # or: firebase use --add
   firebase deploy --only firestore:rules,firestore:indexes
   ```

6. **Flip the switch.** `lib/config.ts` → `export const USE_FIREBASE = true;`

7. **Run + sign in.** `npm run ios` (or Expo Go on a phone) → the app routes to **/auth** →
   **Phone** tab → enter your number → type the SMS code (or your test code). First sign-in creates
   your `users/{uid}` doc. (Email tab is the fallback.)

8. **Seed demo data.** In the app: Settings (gear) → Account → **"Seed demo data (dev)"**.
   Now Home/Friends show the 12 live demo friends + your status writes live. Delete the seed
   button before shipping.

## §Phone auth (PRIMARY — already wired)
`app/auth.tsx` is fully wired for phone/SMS: enter number → `signInWithPhoneNumber` (invisible
reCAPTCHA via `expo-firebase-recaptcha`) → enter the 6-digit code → `confirmation.confirm()` →
first sign-in creates the `users/{uid}` doc. You only need to:
1. Console → Authentication → Sign-in method → enable **Phone** (and add a *test number + code*
   to avoid real SMS while developing — free SMS cap is **10k/month**).
2. Runs on **device / Expo Go** (native reCAPTCHA modal) **and web** (DOM `RecaptchaVerifier`,
   already branched by `Platform.OS`). For web, add your domain under Auth → Settings →
   Authorized domains (see step 3).
3. Email/password is the fallback toggle on the same screen if you'd rather defer SMS entirely.

## Live-wiring status (USE_FIREBASE swaps mock ↔ live per screen)
- ✅ **Home status** (`useMyStatus`), **Friends list** (`useFriends`), **Add-friend request/accept**
  (`addFriendByPhone` + `usePlings`), **New Plings** (`usePlings`).
- ✅ **Sign out** — `signOut(auth)` → `useAuth` clears uid → `_layout` redirects to `/auth`.
- ✅ **Favorites** — persisted on `users/{uid}.favorites` (`useFavorites` + `toggleFavorite`). Star in
  ProfileSheet writes; Home/Friends pin + badge read it live.
- ✅ **Circles** (`groups.tsx`) — `useGroups` + `useUsers` (member uid→profile) + `useGroupEvents`
  (open group's subcollection). Event RSVP (`setEventRsvp`), create group (`createGroup`), propose
  event (`proposeEvent`) write live.
- ✅ **Plans** (`plans.tsx`) — `useHangouts` + `useUsers`; RSVP (`setRsvp`), delete (`deleteHangout`),
  create (`createHangout`) write live.
- ⚠️ **Partial — invite-by-contact**: live *create group* and *create plan* are **host-only** (the
  invite-picker still lists mock candidates). Binding the picker to live friends + resolving picks →
  uids is a follow-up UX pass. Others join via the share code / future invite flow.
- ☐ **Distance**: still hardcoded — needs `expo-location` (device GPS) → not started.
- Reply/Join plings still confirm locally — intentional (no in-app chat per CLAUDE.md).

## Data model (collections)
```
users/{uid}                        UserDoc (name, phone, initials, status, freeUntil, location, shareLocationWith)
users/{uid}/friends/{friendUid}    edge { since }
groups/{id}                        Group (name, emoji, members[uid], heat[7][4])
groups/{id}/events/{eid}           GroupEvent (emoji, title, place, when, rsvps{uid:rsvp})
hangouts/{id}                      Hangout (hostId, title, members[uid], rsvps, code, …)  — PRIVATE
plings/{id}                        Pling (toUid, fromUid, emoji, text, action, read, createdAt)
```

---

## Full backend pass — what's now live (supersedes the ⚠️/☐ items above)
All of these are wired in code (`USE_FIREBASE` gated, `tsc` clean):
- ✅ **Plings actually send** — `sendPling` / `markPlingRead` / `markAllRead` (lib/hooks/usePlings).
  Profile "Pling" sends a real pling; NotifBell Reply replies to the sender, Join adds you to the
  hangout (`hangoutId` on the pling), Mark-all-read persists.
- ✅ **Invites add members** — create-plan / create-group / start-a-hangout resolve the picked friends
  to uids (`uidsByInitials`) and pass them as `members`; invitees get a Join pling.
- ✅ **Friend removal** (`removeFriend`) + **per-friend location sharing** (`toggleShareLocationWith`).
- ✅ **Status auto-expiry** — flips you to Busy when the free timer ends (useMyStatus effect).
- ✅ **Routines persist** — `users/{uid}/routines` (`useRoutines` + CRUD).
- ✅ **Settings persist** — `notificationPrefs` / `privacy` / `calendarSync` + display name on the user doc.
- ✅ **Device location** — `lib/location.ts` (expo-location): Privacy "Share location" writes
  `location` + `geo`; real distance computed in `lib/adapters.ts`.
- ✅ **Join-by-code** — Plans "Join by code" → `joinByCode` callable function.
- ✅ **Push** — `lib/push.ts` registers an Expo token on sign-in; the `sendPlingPush` function pushes
  on every new pling.

## ☐ NEW manual steps for the full backend
0. **Enable Realtime Database** (console → Build → Realtime Database → Create). It hosts the **presence
   layer** (`/presence/{uid}` = status / freeUntil / online), moved off Firestore so per-read costs
   don't hit the 50k/day cap. **Copy the DB URL it shows** (region-dependent) into
   `app.json` → `expo.extra.firebase.databaseURL` (default placeholder is
   `https://pling-bb7d3-default-rtdb.firebaseio.com`). Deploy its rules:
   ```bash
   firebase deploy --only database
   ```
   `database.rules.json`: presence is world-readable to signed-in users (status is non-sensitive),
   self-write only. Needs the native `@react-native-firebase/database` (dev build, like the rest).
   **Turn it on:** set `USE_RTDB_PRESENCE = true` in `lib/config.ts` and rebuild. Then status / online
   live in RTDB (not the Firestore user doc) + `onDisconnect` gives real offline. Flip back to `false`
   to revert to the Firestore path (each build is one mode; the flag is compile-time).
1. **Enable Blaze** (Firebase console → Upgrade). Cloud Functions + Storage require it. Set a budget
   alert. (Push + join-by-code need functions.) Low volume stays within the free tier.
2. **Functions deps + deploy** (from `pling-rn/`):
   ```bash
   cd functions && npm install && cd ..
   firebase deploy --only functions,firestore:rules,firestore:indexes
   ```
   Functions: `sendPlingPush` (push on new pling), `joinByCode`/`joinGroupByCode` (callables),
   `onHangoutCreated` (invite fan-out — `Request` for spontaneous, `Join` for plans), and
   `dayOfReminders` (scheduled 09:00 — sends a `Start` pling to going members of plans starting today;
   needs the `hangouts(state, startAt)` composite index in `firestore.indexes.json`).
   Test first with `firebase emulators:start --only functions`.

   **Hangout lifecycle (`state`):** the Live Activity fires off `hangout.state === 'live'`, NOT the
   clock. `open` (plan collecting RSVPs) → `live` (someone pressed Start / accepted a spontaneous
   Request) → `ended` (host ended, or auto-ended past its duration). Any member may flip `state` to
   `live`/`ended` (rules allow it); the core fields stay locked.
3. **Dev build for push** — Expo Go can't receive push or register a token. Build a dev client:
   ```bash
   npx expo run:ios     # or: eas build --profile development
   ```
   Location (expo-location) works in Expo Go; only push needs the dev build.
4. **Permissions** — `app.json` already declares the location + notification plugins and iOS/Android
   permission strings. On first location-share toggle / sign-in the OS prompts.

## New collections / fields
```
users/{uid}.notificationPrefs {plings,nudges,sounds,quiet}
users/{uid}.privacy {location,active,receipts}
users/{uid}.calendarSync, .pushTokens[], .geo {lat,lng}
users/{uid}/routines/{id}          RoutineData {emoji,name,when,days[],friends[],on}
plings/{id}.hangoutId, .activity   (Join target / Reply activity)
```
