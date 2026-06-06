# Going live (functionality phase)

The app runs **fully on mock data + local state** right now (`USE_FIREBASE = false`
in `lib/config.ts`). Every screen and flow works offline. To switch to real,
real-time Firestore:

## 1. Firebase project
- Create a project, add a **Web app**, copy config into `lib/firebase.ts`
  (or `app.json` → `expo.extra.firebase`).
- Enable **Firestore** and an **Auth** provider (Email to start; Phone before launch).
- Deploy rules: `firebase deploy --only firestore:rules` (file: `firestore.rules`).

## 2. Auth gate
Add to `app/_layout.tsx` so signed-out users hit the login screen when live:
```tsx
import { USE_FIREBASE } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { Redirect } from 'expo-router';
// inside RootLayout, before <Stack>:
const { uid, loading } = useAuth();
if (USE_FIREBASE && !loading && !uid) return <Redirect href="/auth" />;
```
`app/auth.tsx` already creates the user's `users/{uid}` doc on sign-up.

## 3. Flip the flag
`lib/config.ts` → `export const USE_FIREBASE = true;`

## 4. Per-screen swap (mock → hook)
Home is **already wired** as the reference (`app/(tabs)/index.tsx` — branches on
`USE_FIREBASE`). Do the same on the others:

| Screen | Replace | With |
|--------|---------|------|
| Friends | `FRIENDS` | `useFriends(uid)` |
| Plans | `useState(HANGOUTS)` | `useHangouts(uid)` + `setRsvp`/`addMember`/`leaveHangout`/`deleteHangout`/`createHangout` from `lib/hooks/useHangouts` |
| Groups | `useState(GROUPS)` | `useGroups(uid)` + event writes (`groups/{id}/events`) |
| Schedule | `useState(ROUTINES)` | a `routines` subcollection under the user (add `useRoutines`) |

Pattern (copy from Home):
```tsx
const { uid } = useAuth();
const data = USE_FIREBASE ? useHangouts(uid) : localMockState;
const onAction = (...) => USE_FIREBASE ? firestoreWrite(...) : setLocalState(...);
```

## 5. Seed demo data (optional, for testing)
`lib/seed.ts` exports `seedDemo(uid)` — writes a couple of friends, a hangout, and
a group for the signed-in user. Call it once from a temporary dev button, then
remove. (Production data comes from real users + contacts import.)

## Data model (Firestore)
- `users/{uid}` — status, freeUntil, location, shareLocationWith[]; subcol `friends/{uid}`
- `hangouts/{id}` — hostId, members[] (private — members-only reads), rsvps{uid:status}
- `groups/{id}` — members[], heat[7][4]; subcol `events/{id}`
- `plings/{id}` — toUid, fromUid, text, action, read

## Native (after data layer)
- `expo-contacts` → friend discovery by phone number
- `expo-calendar` → real availability for Schedule + Group heatmaps
- `expo-notifications` → push plings
