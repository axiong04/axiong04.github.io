# Pling — Overnight Run Report (2026-06-12)

Branch: `overnight/bughunt-jun12` (not merged, not pushed, nothing deployed).
`npx tsc --noEmit` clean after every commit. All work in `pling-rn/` unless noted.

---

## Summary

- Triaged all 16 bug candidates from `OVERNIGHT_BRIEF.md` §2 with one independent skeptical verifier per candidate (each read the actual code with instructions to refute the claim). **13 rejected, 3 confirmed real. All 3 fixed.**
- A 3-lens adversarial review (correctness / mock-live parity / UX flow) of the fix diff — every finding independently re-verified — confirmed **4 follow-up issues in my own fixes**; all 4 fixed in a fifth commit (see "Review round" below).
- Strategy (Goal B) and feature proposals (Goal C) written below.
- One **new** bug was discovered during verification (offline cold-start misroute) — left unfixed deliberately, see "Found but not fixed."

Commits (oldest first):

| Commit | What |
|---|---|
| `f6d539c` | Branch base — carried the day-session work (event modal on Home, long-press delete/leave, leave/join groups, audit fixes) + the brief itself. Note: `babel.config.js` contains an externally-made, semantically-neutral reformat that rode along. |
| `074bbb6` | Fix ProfileSheet acting on the wrong friend when display names collide (uid-keyed lookups) |
| `3c7db17` | Distinguish self from a friend with initials 'ME' in plan people rows (`isMeP` flag) |
| `06dd3b9` | Carry friend phone through the Home profile path (SMS/Call/FaceTime dead-ended from Home) |
| `38ef2d0` | Surface friend-accept failure instead of faking "✓ Added" offline |
| `8625219` | Address review findings on the overnight fixes (pending state, doneCache race, ProfileSheet reopen, duplicate keys) |

---

## Bugs fixed

### 1. ProfileSheet could act on the wrong friend (names used as identity) — `074bbb6`
- **Where:** `app/(tabs)/index.tsx` (Home circle rows + ProfileSheet block), `components/panes/FriendsPane.tsx`.
- **Scenario:** live mode, two friends whose user docs both say `name: "Alex"`. Tapping the second Alex resolved every action through `.find(f => f.name === profile)` → first match. The sheet showed the wrong person's status/week, and **Pling / Favorite / Remove friend fired at the wrong uid** — including a destructive remove. FriendsPane also used `key={f.name}` (duplicate React keys).
- **Fix:** profile state now stores the friend **id** (uid live / id-or-name fallback mock); the row is resolved once (`profFriend` / `profRow`) and all callbacks use it. Row key is `f.uid ?? f.name`.
- **Verified:** tsc; mock path traced (mock `FRIENDS` carry ids; `FRIEND_ROWS` fall back to unique seed names; ProfileSheet's internal `PROFILES[name]` mock lookup still receives the name).

### 2. A friend with initials 'ME' read as *you* in event modals — `3c7db17`
- **Where:** `lib/adapters.ts` (`hangoutToPlan`), `data/mock.ts` (`PlanPerson`), `app/(tabs)/plans.tsx`, `app/(tabs)/index.tsx`.
- **Scenario:** live mode, invite a friend whose initials compute to `ME` (e.g. *Mary Evans*). Self-detection was `find(x => x.i === 'ME')` over people rows, so depending on member order the modal showed **her RSVP as yours** (wrong "YOUR RSVP" highlight, wrong "You" row styling/label).
- **Fix:** live-adapted rows carry an explicit `me: boolean`; all self-detection goes through `isMeP()` (`x.me ?? x.i === 'ME'` — sentinel fallback keeps every mock writer working unchanged).
- **Verified:** tsc; checked every `'ME'` site — remaining sentinel writers are mock-only branches gated behind `!USE_FIREBASE`, and `plans.tsx:211`'s `p.i !== 'ME'` member filter is safe because live invitee ids there are uids, never initials.

### 3. Contact buttons dead-ended for every friend opened from Home — `06dd3b9`
- **Where:** `lib/adapters.ts` (`friendToMock`, `profileFromMock`), `data/mock.ts` (`MockFriend`).
- **Scenario:** live mode. `acceptFriend` (Cloud Function) denormalizes both phones onto the friend edges and the Friends-pane path (`profileFromFriend`) surfaces them — but Home built its ProfileSheet data via `friendToMock → profileFromMock`, which dropped `phone`. SMS/Call/FaceTime alerted "No number yet" from Home while working from Circles → Friends for the same friend.
- **Fix:** `phone?: string` on `MockFriend`, threaded through both adapters. The "No number yet" alert remains as the fallback for genuinely phone-less cases (mock profiles, pre-denormalization edges).

### 4. Offline friend-accept showed fake success — `38ef2d0`
- **Where:** `components/NotifBell.tsx` `onAccept`.
- **Scenario:** airplane mode, tap **Accept** on a friend request. `acceptFriendRequest` is an `httpsCallable` (no offline queue) → rejects immediately; the old code swallowed it and unconditionally showed the "✓ Added" chip + toast. No edge written, request still pending, user believes the friend was added.
- **Fix:** in live mode the chip/toast now wait for the callable to resolve; failure shows "Couldn't add — check connection" and the request stays actionable. Mock mode keeps the immediate path. (Decline still optimistically dismisses — it's a Firestore delete, which queues offline, unlike the callable.)

---

## Review round — issues the adversarial review found in my own fixes (`8625219`)

The fix diff was reviewed under three lenses (correctness, mock/live parity, UX flow); each finding was then handed to an independent verifier instructed to refute it. Four survived, all real, all fixed:

1. **Accept had no in-flight state** (made possible by `38ef2d0`). The `done` guard stayed false during the callable round-trip, so on a slow connection a natural second tap re-invoked `acceptFriend` *after* its batch deleted the request pling → `not-found` → a false "Couldn't add — check connection" toast right after the real "✅ Added". Worse, tapping **Decline** mid-flight could delete the request the server had just accepted (contradictory chip states). → Rows now carry `pending`; both buttons disable, Accept shows "Adding…".
2. **The "✓ Added" chip was a race the UI usually lost.** `acceptFriend` deletes the pling server-side *before* the https response returns, and the unread-only snapshot removes the row immediately — `doneCache` only captured rows still rendered when `done` flipped, so the request card often just vanished with no chip. → The row is pre-cached at tap time; on failure the cache entry is dropped so the still-live row resurfaces.
3. **ProfileSheet reopened by itself.** New id-keyed resolution + the 20s background-pause (live providers detach, friends list empties) meant: background the app with a profile open → row lookup nulls → sheet closes → on foreground the row returns and the still-set `profileId` popped the sheet back open. → `profileId` is cleared whenever the open row disappears (also covers friend-removed-while-open).
4. **Duplicate React keys in event-modal people lists** (`key={tab + x.i}`) when you and a real-initials-'ME' friend land in the same RSVP tab — the exact scenario `3c7db17` exists for. → Key now includes the name.

Accepted limitation (documented in the commit): the accept result toast lives inside the dropdown Modal, so closing the bell mid-flight drops the toast. State stays observable (failure → the request row is still there on reopen; success → the friend appears in your circle).

---

## Candidates rejected (13) — why each is a non-bug

Each verdict comes from an independent agent instructed to refute the claim against the real code.

| ID | Claim | Why rejected |
|---|---|---|
| A1 routines leak | `useRoutines` never cleans up its listener | It does — `return onSnapshot(...)` returns the unsubscribe as the effect cleanup. The one-liner was misread. |
| A2 splash stuck | Splash never clears if backend is down | Firestore web SDK raises a bounded from-cache initial snapshot (online-state tracker forces it within ~10s offline), which sets `meReady`. Auth resolves from AsyncStorage. Splash clears. (But see "Found but not fixed" — a different bug surfaced here.) |
| A3 discover stale | Failed fetch shows old city's posts in a new city | The rendered list is a `useMemo` that re-filters the doc map by exact distance to the **current** anchor — cross-city staleness is structurally impossible. Same-anchor last-good-data on a failed refresh is an explicit, commented design choice. |
| A4 bell swallows plings | Unread-only stream loses notifications | Read=true is only ever set by the user's own action, so cross-device disappearance is correct sync. Friend requests are pinned, excluded from mark-all-read, and have a second surface in FriendsPane. >30 unread is a paging window, not loss — docs re-enter as the visible batch clears. |
| A5 push silent no-op | Missing projectId / stale tokens | `app.json` pins `extra.eas.projectId`, so the guard is dead code here. The stale-token path requires a rejected Firestore write *before* signOut — rules permit it while signed in, and offline it queues rather than rejects (signOut is never reached). AsyncStorage token key is only cleared after a successful removal, so the next sign-out retries. |
| A6 expiry clamp | Far-future `freeUntil` flips busy early at ~24 days | Reaching it requires typing a custom duration > 24.85 days AND ~24.85 days of continuous foregrounded JS with zero user-doc changes (every `me` snapshot re-arms the timer from `Date.now()`). Mobile OSes suspend JS timers in background. The clamp is itself the guard against the real overflow bug (`setTimeout` > 2^31−1 fires immediately). |
| A7 identity race | Discover org identities clobbered by me-sync | The me-sync `setIdentities` is functional, only rewrites the `personal && name==='Me'` entry, never writes AsyncStorage, and re-runs after the storage load because `identities` is in its dep array. The code comments document exactly this race and its fix. |
| A8 contacts add-all | Thrown error skips optimistic rollback | `addAllContacts` goes through `addContact`, which rolls back on any not-ok result; `addFriendByPhone` wraps its body in try/catch and always returns a result object — it cannot throw. |
| A9 claim races | username/phone check-then-write races | Non-atomic pre-check is UX only; `firestore.rules` `usernameIndex` update path denies a second claimant (only the owner may touch a handle) and `phoneIndex` create requires `phone == request.auth.token.phone_number`. The loser gets a surfaced error, not silent corruption. |
| A10 linkup single-sub | Second subscriber drops celebrations | Exactly one `onLinkUp` call site exists (`LinkUpHost`, mounted once in the root layout). Single-subscriber is the documented contract. |
| A12 timezone | Wrong day/slot on tz shift | Internally consistent (Mon=0 everywhere) and single-campus by design. A traveling user's routine auto-busy follows device-local time, which is arguably correct behavior. Logged as a multi-campus consideration, not a bug. |
| A14 sheet height | Stale height clips content under keyboard | `onLayout` fires on every size change, not once; `h.value` is only used for the open/close translate, and a `KeyboardAvoidingView` already wraps the panel. |
| A15 photo loop | Triple re-encode is slow | The loop breaks after the first pass when ≤1 MB; pass one resizes to 1080px @ q0.7 (~100–400 KB for normal photos). The 2nd/3rd passes are rare fallbacks. |

---

## Found but NOT fixed (for human review)

1. **Offline cold start misroutes an onboarded user to /auth onboarding.** (Discovered by the A2 verifier.) Offline, the from-cache `users/{uid}` snapshot has `exists() === false` (no disk persistence — the web SDK here uses memory cache), so `me` is null after `meReady`; the redirect effect in `app/_layout.tsx` treats a fully-onboarded user as incomplete and routes them to the onboarding screen until connectivity returns. **Recommendation:** don't band-aid the router — this is properly fixed by pending task #19 (migrate to `@react-native-firebase` with disk cache, or enable the web SDK's `persistentLocalCache`). If a quick mitigation is wanted: only redirect to onboarding when the doc is a **server-confirmed** miss (`!snap.metadata.fromCache`).
2. **`APP_NAME` exists in two places** — `lib/config.ts` and `theme/config.ts`. Rename will silently miss one. One-line consolidation, but it touches the theme module shared by many files, so left for daytime.
3. **Group update rule is broad** — any member can rewrite the whole group doc (name/emoji/members), unlike the tight hangout rules. Fine for trusted circles; tighten before any public growth. Needs a rules deploy → human call.
4. **Legacy groups have no `code`** — join-by-code only works for groups created after today. A tiny backfill script (or "generate code" host button) would close it.

---

## Goal B — Strategic directions

### B1. Own the "free right now" dopamine loop (recommended core bet)
**The bet:** Pling wins if flipping Available reliably produces a hangout within minutes. Everything that shortens *status → push → "I'm down" → meet* compounds the habit.
**Why it fits what's built:** the loop's hard parts already exist — live presence with countdown (`StatusSlider`, `MeProvider` auto-expiry), push (`sendPlingPush`), one-tap replies (`NotifBell` Reply/Join → LinkUp celebration), distance (`shareLocationWith` + `distanceMiles`). What's missing is *amplification*, not plumbing.
**First step:** iOS Live Activity / lock-screen countdown of your own free window + a "X is free near you" push (Cloud Function on status→free transition, gated by `shareLocationWith` and quiet-hours prefs).
**Risk:** notification fatigue → must respect `notificationPrefs.quiet` and rate-limit per-friend pings.

### B2. Discover = the only thing that scales past a 20-person circle (growth + revenue wedge)
**The bet:** the friend graph caps at ~20 by design; campus orgs don't. Discover already has posting identities (`asId` org system in `discover.tsx`), geohash radius feed, structural one-post-per-user, and TTL expiry. Verified org accounts + promoted slots is the obvious monetization, and org events are also the top-of-funnel for new users ("everyone's going to X — get Pling").
**First step:** a lightweight org-verification flag + a "featured" sort boost field; measure interest-tap → attendance conversion via the existing `interestedUsers` array before charging anyone.
**Risk:** feed-drift. The guardrails (one post, auto-expire, one-tap interest, no comments) are the moat — keep them.

### B3. Best-times heatmap → auto-scheduling (utility moat)
**The bet:** the group heatmap (`heatFromSchedules` over member `schedule` grids) is real, differentiated coordination tech that GroupMe/iMessage can't match. Today it's a passive visualization; turn it into "Pling proposes Thursday evening — 6/8 free, tap to confirm."
**Why second-tier:** schedule data is sparse until routines/calendar-sync adoption rises — the funnel (RoutineEditor, `useCalendarSync`) must get more frictionless first, otherwise the heatmap proposes garbage.
**First step:** auto-suggest the fullest slot when opening ProposeSheet (it already ranks slots — promote it from suggestion chips to a one-tap default).

**Sequencing recommendation:** B1 now (it is the retention bet the TestFlight beta must validate), B2 instrumentation in parallel (cheap), B3 after routines adoption is measured.

---

## Goal C — Feature proposals (grounded)

| # | Feature | Builds on | Effort |
|---|---|---|---|
| 1 | **Lock-screen Live Activity countdown** of your free window | `index.tsx` countdown, `MeProvider.freeUntil`; needs dev build + ActivityKit module | M-L |
| 2 | **"X is free near you" push** — server-side, on status→free, distance- and quiet-hours-gated | new Cloud Function next to `sendPlingPush`; `shareLocationWith`, `loc/current`, `notificationPrefs` | M |
| 3 | **One-tap auto-propose best slot** in group ProposeSheet (promote ranked slots to a default CTA) | `GroupsPane.tsx` ProposeSheet `ranked`/`best`, `heatFromSchedules` | S |
| 4 | **Interested → hangout bridge** on Discover ("3 friends interested — make it a plan") | `discoverPosts.interestedUsers` ∩ friend uids → `createHangout` prefill | S-M |
| 5 | **Co-attendance streaks** ("you + Emily, 4 weeks running") | read-only aggregation over `lib/events.ts` log (`hangout_joined`, `rsvp`, `withUids`) | M |
| 6 | **Weekly recap card** (hours free, hangouts made, most-seen friend) | same `events` log; render as a Home card on Sunday night | M |
| 7 | **Contact-sync onboarding step** — `matchContacts` is built but buried in FriendsPane; first-run flow seeding 5+ friends is THE network-effect lever | `lib/contacts.ts`, `FriendsPane` contact section → `app/auth.tsx` post-profile step | S-M |
| 8 | **Pling templates / quick-react** — save frequent activities ("gym?", "coffee?") as one-tap chips | `ProfileSheet` activity chips, `sendPling` | S |
| 9 | **"Usually free now" smart nudge** — local notification suggesting you flip Available when your grid says you're typically free | `schedule.ts isBusyNow` inverse + `expo-notifications` local scheduling | M |
| 10 | **Favorites inner ring** — louder pings + auto-share-location with starred friends | `favorites` on user doc, `toggleFavorite`, `shareLocationWith` | S |
| 11 | **Group code backfill / "generate invite code" button** for legacy groups (closes the gap noted above) | `useGroups.ts`, `GroupsPane` workspace code pill | S |

None were prototyped — the review + report consumed the remaining safe-change budget, and every one of these deserves a daytime design call first (several touch push/permissions).

---

## Open questions for the human

1. Offline cold-start misroute (above): quick `fromCache` mitigation now, or wait for the `@react-native-firebase` persistence migration (task #19)?
2. Tighten the groups update rule before TestFlight? (Any member can currently rewrite the group doc.)
3. `joinGroupByCode` function + the day's leave/join-group work are deployed; the four overnight fixes are client-only (no deploy needed). Merge `overnight/bughunt-jun12` after review?
4. B1 vs B2 emphasis for the TestFlight beta: validate the habit loop only, or also instrument Discover interest-conversion from day one?
