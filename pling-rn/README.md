# Pling — React Native (Expo)

Port of the HTML prototype (`../`) to Expo + expo-router + Firebase.

## Run
```bash
cd pling-rn
npm install
npx expo start         # press i for iOS simulator, or scan QR with Expo Go
```
First run: `npx expo install --fix` to align native deps with the installed Expo SDK.

## Structure
```
app/(tabs)/        screens — index=Home, friends, plans, groups, schedule
app/(tabs)/_layout tab bar (Friends·Groups·Home·Plans·Schedule, Home initial)
components/         StatusSlider, ScreenStub (more to come)
theme/tokens.ts    colors/radius/shadow from the prototype's styles.css
lib/firebase.ts    Firebase init (fill config or app.json extra.firebase)
lib/types.ts       Hangout / Group / Friend / Pling + youState()
lib/hooks/         useAuth, useMyStatus, useFriends, useHangouts, useGroups (onSnapshot)
firestore.rules    private-hangout + member-scoped security
```

## Firebase setup
1. Create a Firebase project, add a **Web app**, copy config.
2. Paste into `lib/firebase.ts` or add to `app.json`:
   ```json
   "extra": { "firebase": { "apiKey": "...", "authDomain": "...", "projectId": "...", "appId": "..." } }
   ```
3. Enable **Firestore** + an **Auth** provider (start with Email; switch to Phone before launch — SMS cap 10k/mo).
4. Deploy rules: `firebase deploy --only firestore:rules`.

## Migration status
- [x] Scaffold: router, tabs, theme, StatusSlider (Reanimated)
- [x] Data layer (ready, not yet wired): types, firebase, hooks, rules
- [x] **All screens — full UI + local interactivity on static mock data** (`data/mock.ts`):
  - Home: slider, duration sheet, Friends/Recent segmented, notif bell + dropdown
  - Friends: search, list, location toggles, profile sheet (weekly grid)
  - Plans: Now/Upcoming segmented, invite + RSVP cards, detail sheet, create sheet, toast
  - Groups: list → workspace (roster + purple heatmap + event RSVP + propose)
  - Schedule: calendar banner, routines (toggle/edit/delete), add/manage sheet
- [x] All create/manage flows fleshed out (create hangout, create group, propose w/ best-time, full routine form)
- [x] Functionality layer wired behind a flag (`lib/config.ts` `USE_FIREBASE`, default **false** = mock):
  - Home branches mock ↔ Firestore (`useAuth`/`useMyStatus`/`useFriends`) — reference impl
  - `app/auth.tsx` email sign-in + creates user doc
  - `lib/seed.ts` demo seeder; `INTEGRATION.md` = go-live steps + per-screen swap recipe
- [ ] Flip `USE_FIREBASE=true` + wire remaining screens (Friends/Plans/Groups/Schedule) per INTEGRATION.md
- [ ] Native: contacts import, calendar sync, push plings

> Default runs 100% offline on mock. Going live = paste Firebase config, flip the
> flag, follow `INTEGRATION.md`. Home is already wired as the copy-paste pattern.

## Data model (Firestore)
- `users/{uid}` — status, freeUntil, location, shareLocationWith[]; subcol `friends/{uid}`
- `hangouts/{id}` — hostId, members[], rsvps{uid:status}, private (members-only reads)
- `groups/{id}` — members[], heat[7][4]; subcol `events/{id}`
- `plings/{id}` — toUid, fromUid, text, action, read

Animations (whoosh/ripple/slider) are Reanimated, not CSS. Sheets use `@gorhom/bottom-sheet`.
