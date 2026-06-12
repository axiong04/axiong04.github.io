# Pling — Overnight Autonomous Run Brief

You are a senior engineer working a single long unsupervised session on the Pling codebase. No human is awake. You own the judgment calls. Work carefully, leave everything reviewable, and write down what you did and why.

---

## 0. Context — what you're working on

**Pling** is a presence app for close college friend groups: flip your status to *Available* ("free for 45 min"), your circle sees it live with a countdown, spontaneous hangouts happen without the "you free?" texting. Deliberately narrow — **no chat** (iMessage wins), **no social feed / followers / likes**. The one exception is the **Discover** tab: a nearby-events board (one auto-expiring post per user, interest = one tap) that exists as the future monetization surface.

**Lifecycle stage:** active "still building," pre-scale, target users are tight 10–20-person college friend groups (built on phone contacts). Treat retention/habit-loop quality as more important than feature count.

**Repo layout**
- `pling-rn/` — the real app (Expo / React Native). **This is where you work.**
- Repo root `*.html` (`index.html`, `app.html`, `plans.html`, `groups.html`, `friends.html`, `discover.html`, `plings.html`, …) — the **HTML prototype = design source of truth**. Match its look when building UI. `RN_VS_HTML.md` tracks divergence.

**Tech stack (verified)**
- Expo SDK 54, React Native 0.81.5, React 19.1, `expo-router` (typed routes, file-based), `react-native-reanimated` 4.
- Firebase JS SDK v10: Firestore + Auth (phone) + Functions + Storage. Project `pling-bb7d3`, **Blaze billing is on** (Cloud Functions live).
- **`USE_FIREBASE = true`** in `pling-rn/lib/config.ts` — the app currently runs against **live Firestore**. A mock path (`data/mock.ts` + `lib/feed.ts` pub/sub) still exists behind the flag for offline/web preview. **Every screen must keep working in BOTH modes.**

**Architecture you must understand before touching anything**
- `pling-rn/lib/live.tsx` — the heart. ONE root-mounted Firestore listener per resource (`MeProvider`, `PlingsProvider`, `FriendsProvider`, `HangoutsProvider`, `GroupsProvider`, `UsersProvider`), shared via context (`useMe`, `useMyFriends`, `useMyHangouts`, `useMyGroups`, `useMyPlings`, `useUsers`). Read-cost guards are load-bearing: **background-pause** (`BACKGROUND_GRACE_MS = 20s` → detach all listeners), **`PRESENCE_CAP = 40`** live friend listeners with overflow fetched once, **`limit(30)`** on every collection query, unread-only pling stream. Do not naively add `onSnapshot` calls in screens — that re-bills the same query per mounted tab (expo-router keeps all tabs mounted).
- `pling-rn/functions/src/index.ts` — Cloud Functions: `sendPlingPush` (pling → Expo push), `onHangoutCreated` (server-side invite fan-out so an app-close mid-loop can't drop invites), `joinByCode` + `joinGroupByCode` (members-only collections → admin lookup), `requestFriendByPhone`, `acceptFriend` (writes both edges + denormalizes phone), `matchContacts` (contact sync), `capBilling` (**hard kill switch — disables billing if budget exceeded; DO NOT TOUCH**), `precheckSignup` (daily SMS cap 800).
- `pling-rn/lib/adapters.ts` — maps live Firestore docs → the mock-shaped objects screens render. `hangoutToPlan`, `hangoutToHome`, `groupToMock`, `friendToMock`, `eventToMock`. This is how flipping `USE_FIREBASE` swaps the data source without rewriting screens.
- Tabs: **Home** `app/(tabs)/index.tsx` (status hero + circle + Upcoming/Friends feed + start-a-hangout + settings), **Circles** `app/(tabs)/circles.tsx` → `components/panes/FriendsPane.tsx` + `components/panes/GroupsPane.tsx`, **Plans** `app/(tabs)/plans.tsx`, **Discover** `app/(tabs)/discover.tsx`. `components/NotifBell.tsx` is a bell + dropdown on every tab, not a tab.

**Invariants you must never break** (from `pling-rn/CLAUDE.md`)
1. Green = **availability only**. `colors.free` (teal) is never themed, never reused for RSVP/other state.
2. Hangouts are **private, invite-only** (members-only Firestore reads).
3. Location is **off by default, per-friend** (`shareLocationWith`, raw geo gated in `users/{uid}/loc/current`, never on the open user doc).
4. **No chat. No social feed** beyond the single-post Discover board. If a feature drifts toward either, stop and write it down instead of building it.
5. App name lives in a constant for trivial rename. (Note: it currently appears in **both** `theme/config.ts` and `lib/config.ts` as `APP_NAME` — flag/consolidate if you touch it.)

---

## 1. Operating rules

- **Keep `npx tsc --noEmit` clean at all times.** Run it after every change. Run from `pling-rn/` (and `pling-rn/functions/` separately if you touch functions). If a fix can't be made type-clean, **revert it** and log why.
- **Preserve dual-mode.** Any change to a screen or hook must work with `USE_FIREBASE` both true and false. Mock-mode uses initials as ids; live-mode uses uids — respect that split (see `inviteList` patterns).
- **Commit in small, logical, reviewable chunks** on a branch (NOT `main`). One concern per commit, clear messages. End commit messages with the project's `Co-Authored-By` trailer. Do not force-push, do not rewrite history.
- **Do NOT deploy Cloud Functions or Firestore rules** unless a bug fix strictly requires it AND you've reasoned through the security implication in writing. If you do deploy, note it loudly in the report. Default: leave function changes committed-but-undeployed for human review.
- **Never run destructive Firestore operations** (mass deletes, writes to real user docs). The only seeding path is `lib/seed.ts` against a dev account. Do not touch `capBilling` or billing config.
- **Verify before you "fix."** Many items in §2 are *candidates* surfaced by static review — several may be non-bugs (e.g. a "cross-user throttle" in a per-device client is a non-issue). For each, first reason about whether it can actually occur, write a one-line repro hypothesis, then fix only if real. Log the rejects too.
- Match surrounding code style. Match the HTML prototype for any UI. Keep changes minimal and surgical — no large refactors without writing down the rationale first.

---

## 2. Goal A — Bug hunt (edge cases & non-obvious flows)

The happy paths work. Hunt the **corners**: race conditions, silent `catch(() => {})` swallows, listener leaks, null/undefined on optional fields, modal-stacking, timezone, mock/live id mismatches, permission-revoked-mid-session. Below are **prioritized candidate leads** from a static audit — confirm each against the code before acting.

**High-confidence — investigate first**
1. **Routine listener leak** — `lib/hooks/useRoutines.ts` `useRoutines()`: the `useEffect` with the `onSnapshot` appears to have **no cleanup return**, leaking a Firestore listener on unmount/uid-change. Confirm and add the unsubscribe return.
2. **Auth splash never clears if backend is slow/down** — `app/_layout.tsx` holds `<Splash>` while `loading || (uid && !meReady)`. No timeout. If `meReady` never arrives (network), the user is stuck on splash forever. Add a timeout fallback / error state.
3. **Discover feed goes silently stale on city change** — `lib/hooks/useDiscover.ts` `useDiscoverFeed` `refresh()` has `catch { /* keep last feed */ }`. Move to a new city and every geohash query fails → user keeps seeing the old city's posts with no indication. Surface a stale/error state.
4. **NotifBell unread-only stream can swallow a pling** — `components/NotifBell.tsx` + `lib/live.tsx` `PlingsProvider` stream `where('read','==',false)`. A pling marked read on another device disappears from the bell with no history. Decide whether that's acceptable or needs a recent-read fallback.
5. **Push registration silent no-op** — `lib/push.ts`: silent `return` if `projectId` missing (user believes push is on but it isn't), and a stale token is left in the user doc if `unregister` fails (old device keeps getting pings). Add logging + best-effort cleanup.

**Medium — confirm reproducibility**
6. **Auto-expiry timer clamp** — `lib/live.tsx` `MeProvider` auto-expire effect clamps `setTimeout` to ~24 days; a far-future or malformed `freeUntil` could expire late or never. Verify the clamp + re-arm logic.
7. **Discover identity AsyncStorage race** — `app/(tabs)/discover.tsx`: identities loaded from storage vs. the `me`-sync effect can overwrite custom org edits if `me` arrives first. The "return prev when unchanged" guard may be insufficient.
8. **Contacts "add all" silent partial failure** — `components/panes/FriendsPane.tsx`: sequential `addFriendByPhone` loop with no per-item error handling; some show "Sent ✓", some don't, no explanation. Also confirm the optimistic `cxAdded` rollback runs when the call *throws* (vs returns `{ok:false}`).
9. **Username / phoneIndex claim races** — `app/auth.tsx`: check-then-write on `usernameIndex`, and a `phoneIndex` `merge:true` write on every sign-in. Rules are the real guard — verify the rules actually enforce it and the client degrades gracefully on a denied write.
10. **LinkUp single-subscriber model** — `lib/linkup.ts` holds ONE listener; if two hosts ever subscribe the first is silently dropped. Confirm only `LinkUpHost` mounts it; otherwise switch to a Set (see `lib/feed.ts` for the pattern).
11. **Mock/live id-space mismatches** — audit every screen that does `.find(p => p.name === …)` or mixes `u1/u2` vs `p0/p1` ids. (One such bug in Home's Upcoming cards was just fixed by aligning `UPCOMING_MOCK` ids to `homePlans` + seeding `HOME_EXTRA_PLANS` — look for siblings.)

**Lower — note, fix if cheap**
12. Timezone: `lib/schedule.ts` `nowDaySlot()` and `lib/events.ts` dow/hour are client-clock-based — fine for one campus, a latent bug if the user base ever spans timezones. Note for later.
13. `components/ProfileSheet.tsx` SMS/Call/FaceTime show "No number yet" in mock (no phone on mock profiles) — consider hiding the buttons when `!data.phone`.
14. `components/AnimatedSheet.tsx` height measured once — stale when keyboard shows; panel can clip.
15. `lib/photo.ts` re-encodes 3× in a quality loop — slow on large images; consider binary search.
16. Several `catch(() => {})` across `lib/location.ts`, `lib/seed.ts`, `usePlings.markAllRead` — decide case-by-case which deserve a user-facing toast vs. genuinely-ignorable.

For each confirmed bug: write a failing-scenario note, apply the minimal fix, keep tsc clean, commit. For each rejected candidate: one line on why it can't occur.

---

## 3. Goal B — Strategic direction (analysis, do NOT build)

Write a section in the report proposing **2–3 directions** the app could take next, each with: the bet, why it fits college students + the current code, the smallest first step, and the main risk. Anchor each in what's actually built. Starting theses (refine or replace with your own reasoning):

- **B1 — Double down on the "free right now" dopamine loop.** The core asset is live presence + the countdown (`index.tsx` `fmtCountdown`, `MeProvider` auto-expiry) + push (`sendPlingPush`). Make *being free* feel alive: lock-screen Live Activity countdown, a "Jacob is free for 30m, 0.4mi away" proximity push, one-tap "I'm down" replies. The habit is the product; everything else is scaffolding. Risk: notification fatigue — needs the quiet-hours/prefs already in `notificationPrefs`.
- **B2 — Discover as the campus/org growth + revenue wedge.** It's already the designated monetization surface (`discover.tsx`, `useDiscover`, geohash feed, one-post-per-user). Lean into verified org accounts (the `asId` posting-identity system already exists), sponsored/promoted events, RSVP-with-cap, "what's on tonight." This is the only piece that scales past a 20-person circle and the only plausible money. Risk: drifts toward a social feed — hold the one-post/auto-expiry/one-tap-interest line.
- **B3 — Make group coordination the killer utility.** `groupToMock` already computes a live best-times heatmap from member schedules (`heatFromSchedules`) and it's underused. Turn it into auto-scheduling ("propose the slot where 6/8 are free"), recurring group events, and attendance streaks from the co-attendance graph already in `lib/events.ts` (`withUids`). Risk: schedule data is sparse — needs the routines/calendar-sync funnel to be frictionless first.

---

## 4. Goal C — Feature ideas (grounded, propose + optionally prototype the cheapest)

Propose **5–10** concrete features, each referencing the real files it builds on, with a rough effort estimate. If time remains after the bug hunt, you may prototype **only the single lowest-risk, highest-clarity one** behind the existing patterns (and clearly mark it WIP). Seed list:

1. **Lock-screen / Live Activity countdown** — extend the `index.tsx` countdown + `lib/push.ts`. iOS Live Activity for "Free for 23:14 left." (Needs a dev build; note that.)
2. **"Free near you" proximity ping** — a Cloud Function on a friend's status→free transition that checks `shareLocationWith` + distance (`lib/location.ts distanceMiles`) and sends a `sendPlingPush`. Pure backend extension of existing infra.
3. **Routine-driven auto-propose for groups** — `GroupsPane` `ProposeSheet` already surfaces best slots via `heatFromSchedules`; auto-generate the recurring weekly event at the fullest slot.
4. **Interested → instant hangout bridge** — tapping "interested" on a `discoverPost` (`setInterested`) optionally spins up a lightweight `createHangout` with the interested users. Connects `discover.tsx` ↔ `useHangouts`.
5. **Co-attendance streaks / "you + Emily, 4 weeks running"** — read-only aggregation over the existing `lib/events.ts` log (`hangout_joined`, `rsvp`, `withUids`). No new write path. High retention, low risk.
6. **Weekly recap card ("Wrapped")** — aggregate `events.ts` logs into "you were free 6h, hung out 3× this week." Retention surface, reuses logged data.
7. **Pling templates + emoji quick-react** — `ProfileSheet` `doPling` activities → saved templates; quick-react row in `NotifBell` items.
8. **Contact-sync as a first-run step** — `FriendsPane` `findContactsOnPling` + `matchContacts` already exist; make seeding the friend graph a polished onboarding moment. This is the network-effect lever for a contacts-based app.
9. **Proactive "you're usually free now" nudge** — `schedule.ts isBusyNow` + calendar sync; suggest flipping to Available when the schedule says you're typically free.
10. **Close-friends inner ring** — `favorites` already on the user doc; give favorites louder/faster notifications and top-of-circle pinning (partly done — extend).
11. **Discover map view** — cluster `discoverPost` pins around the `anchor`; reuse the geohash data already fetched.

---

## 5. Deliverables & output format

Write a single report at **`/Users/wd/Documents/GitHub/pling_v0/OVERNIGHT_REPORT.md`** with these sections:
- **Summary** — what you did, commit-by-commit, top line.
- **Bugs fixed** — each with: file:line, the scenario it broke, the fix, how you verified (tsc + reasoning). 
- **Candidates rejected** — each with one line on why it's a non-bug.
- **Bugs found but NOT fixed** — anything risky/ambiguous left for human review, with your recommendation.
- **Strategic directions** (Goal B) — 2–3, as specified.
- **Feature proposals** (Goal C) — 5–10, grounded, with effort estimates; mark any you prototyped as WIP.
- **Open questions for the human** — decisions you couldn't make alone.

Keep all work on a branch. Leave `tsc` clean. Leave functions/rules committed-but-undeployed unless a fix forced a deploy (and if so, say so in bold).

---

## 6. Stop condition

Stop and finalize when **any** of these is true:
- You have triaged the entire §2 candidate list (each either fixed-and-committed or rejected-with-reason), written the strategy section, and written the feature section — i.e. all three goals are delivered in `OVERNIGHT_REPORT.md`; **or**
- You hit your time/token budget; **or**
- You reach a state where the next step needs a human decision you've documented and cannot safely default.

Before stopping, in all cases: run `npx tsc --noEmit` (must be clean — if not, revert to the last clean commit), ensure everything is committed on the branch, and finish the report. Do **not** merge to `main`, do **not** push, do **not** deploy. Surface anything you were unsure about in "Open questions for the human." A clean, well-documented, partially-complete run beats a sprawling, untested, broken one.
