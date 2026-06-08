# Pling — HTML → React Native migration plan

The **HTML prototype (repo root)** is the design source of truth. This doc tracks
rebuilding the RN screens to match it. Strategy: **build off the existing skeleton**
(Expo Router, theme tokens, `components/ui`, `StatusSlider`, Firebase layer, deps) and
**rebuild the screen bodies + nav + mock data**. Mock-first — `USE_FIREBASE=false`
stays until UI parity is done. Verify each screen on `npm run web`.

Canonical naming: **Circles** (RN keeps it; HTML Groups tab renamed to Circles to match).

## Phases

### Phase 0 — Foundations ✅ DONE
- `theme/tokens.ts`: added status accents (mutedOrange `#c98a00`, mutedRed `#d9534f`, purpleBorder `#DCD6F7`, greenGlow).
- `app/(tabs)/_layout.tsx`: **4 tabs — Home · Circles · Plans · Friends** (Home leftmost); Plans = calendar icon; **Schedule tab removed** (moves into Home → Settings → Schedule).
- `schedule.tsx` moved out of routes → `app/_schedule-legacy.tsx.bak` (kept for routine-editor markup reference in Phase 1).
- `data/mock.ts` (additive — old exports kept so stale screens still build):
  - friends gained `dist` / `freeMins` / `rec`
  - `SEARCH_FRIENDS` (9, for all-friends search lists), `SUGGESTED_INVITE` (5)
  - `PLANS` dashboard model (`mine`, `day`, `note`, `people[]` rosters w/ circle), `INVITE_PILLS`
- Fixed a pre-existing `TextInput` import crash in `groups.tsx`.

### Phase 1 — Home (`index.tsx` + Settings) ✅ DONE (exact-parity pass)
Rebuilt against `PARITY_SPECS/00-foundation.md` + `01-home.md` with exact CSS easings/durations.
New shared primitives (reusable by every later screen):
- `theme/easings.ts` — exact `Easing.bezier` for ease / sheet(0.32,0.72,0,1) / knob(0.34,1.4,0.5,1) / toggle(0.4,1.3,0.5,1) / bubble(0.22,1,0.36,1) + a `D` duration table.
- `components/AnimatedSheet.tsx` — hand-rolled bottom sheet in a `Modal` (animationType none): panel `translateY 110%→0` over its own duration + sheet bezier, scrim on a SEPARATE shorter timing. `variant='base'` (#eef0fb, r32, 400/320ms) | `'chooser'` (#fff, r28, 360/300ms). (RNW fix: scrim+panel anchored directly to the Modal root, not a `flex:1` wrapper.)
- `components/Toggle.tsx` — 46×27 track, 22px knob, 19px travel, knob overshoot bezier 300ms, track color fade 300ms.
- `components/StatusSlider.tsx` (rewritten) — KNOB=56/PAD=5, track h66, fill 56+x, knob settle 320ms bezier(0.34,1.4,0.5,1), no-transition-while-dragging, midpoint flip, track-tap toggle, pulsing hint arrows (1.4s, staggered).
- `components/HeroBubbles.tsx` — 3 bubbles glide 800ms bezier(0.22,1,0.36,1), staggered 0/50/100.
- `components/Rise.tsx` — `.anim` rise (500ms ease, runs once) + `FadeUp` container (280ms) + `riseMenu` 180ms variant.

Home wires: hero two-gradient crossfade (500ms) + animated shadowColor + bubbles; exact slider; live countdown (`setInterval` 1000, parse/format, auto-off→Busy); Friends/Invites segmented (FadeUp on switch, rise-once rows); FRIENDS sort chip + 180ms rise menu + distance rows; counter; invites RSVP; FAB; chooser→create form (icons row, chips, WHO'S-COMING pills+green-glow+search-all+sort+distance, Custom); toast (250ms in/out, 2200 visible); 5-view Settings (`SetSlide` 280ms translateX 26→0, exact `Toggle`s, routines); animated notif dropdown (260ms card / 250ms scrim). Typecheck clean; chooser sheet + full-scrim slide verified on web.

**Known minor deviations — mostly RESOLVED in Phase 5 (see below):**
- ~~App-name flat color~~ → **gradient** (Phase 5).
- ~~Tab bar = expo-router default~~ → **custom blurred SVG nav** (Phase 5).
- ~~Hero bubble blur-pulse omitted; notif center-scale; photo-picker stubbed~~ → **all done** (Phase 5).
- Still open: Create-form "Create" button sits at end of scroll (sheet body is a ScrollView) rather than CSS `position:sticky`. Name-edit is a live `TextInput` (no prompt needed).

### Phase 1 — Home (`index.tsx` + Settings) — original outline
Status slider + duration sheet + live countdown · **Friends / Invites** segmented (no Recent) ·
**FRIENDS sort row** (Recommended / Distance / Time free) above the "N friends free" counter ·
friend rows with **distance** · profile sheet (actions + weekly grid) ·
**Start-a-hangout**: chooser sheet (Suggested + category grid + **Custom** outlined) → detailed form
(single-row icons, WHEN/HOW-LONG chips, **WHO'S COMING** pills + search-all w/ distance+sort, sticky Create) ·
global **notification bell** ·
**Settings** as a category menu → Account (profile photo + editable name) / Schedule (calendar sync + recurring routines, ported from `_schedule-legacy.bak`) / Notifications / Privacy.

### Phase 2 — Plans (`plans.tsx`) ✅ DONE (exact-parity, built as page #4 — final)
Rebuilt from `PARITY_SPECS/04-plans.md`. Dashboard: "Plans" + bell, **SUGGESTED-TO-INVITE** horizontal
carousel (5 chips, avatar-corner "+"→"✓" badge), **YOU'RE HOSTING** + **UPCOMING** sections sorted
(not-responded first, then by day), `.anim` rise on the first 3 elements (FAB 50 / label 100 / carousel 120).
`UpCard`: emoji icon, text col (name/when/loc), **top-right user-RSVP badge** (host/going/maybe/cant +
**pulsing Respond** via animated shadow), bottom faces(5)+more + colored Going·Maybe readout; mine cards
get the green accent border. Solid-accent **+ Plan Activity FAB**.
**Event Detail modal** = full-screen `Modal` (translateY 100%→0 @400ms sheet bezier): back chevron,
icon/title/when, **linkable location** (→ Linking maps), host pill *or* attendee **YOUR-RSVP segmented
control** (green/orange/red, muted-unselected), **3-way tabs** Going/Maybe/Invited w/ live counts, roster
rows (`FadeInDown` evRowIn, keyed by tab+id, circle-source pills, ME row highlighted), host-only tools
(⚡ Nudge w/ done-state, pinboard `TextInput` + Save, Delete via `Alert.alert`). `setMyRsvp` jumps the tab
so ME animates into its new list + re-sorts the dashboard.
**Create-plan sheet** via `AnimatedSheet`: 5 icons + custom tile, ⚡ suggestion-autofill banner, THE
MOVE/WHERE side-by-side, WHO'S COMING pills (green-glow near) + Search-all (sort + distance + Add), WHEN +
**⚡ Auto-choose best time** ("Checking schedules…" 650ms → picks a window), Create. Toast (250ms, 2200 visible).
`mock.ts` PLANS already carried the exact 4-plan seed. Typecheck clean (0 project errors); dashboard verified
pixel-exact on web (modal/sheet verified by construction — synthetic web clicks don't drive RN press; real touch does).

> **All 4 pages migrated to exact parity.** Remaining: the global polish items below (Phase 5) + Firebase (Phase 6).
Coordination dashboard: **+ Plan Activity** FAB · Suggested-to-invite carousel ·
**You're Hosting / Upcoming** sorted (not-responded → date) cards with top-right **RSVP badge** + headcount ·
create sheet (THE MOVE / WHERE side-by-side, ⚡ AI-suggestion autofill, WHO'S COMING pills + carousel + search-all, ⚡ Auto-choose best time, custom icon) ·
**Event Detail modal** (3-way RSVP splitter, circle-source pills, host-only tools: Nudge / Pinboard / Delete, attendee RSVP control).

### Phase 3 — Circles (`groups.tsx`) ✅ DONE (exact-parity, built as page #3)
Rebuilt from `PARITY_SPECS/03-circles.md`. Dashboard: "Circles" + bell, YOUR GROUPS, group cards
(emoji icon, name, members, **active-now/idle** badge = members `s==='free'`, overlapping faces +N,
chev), exact rise stagger (`120 + i*40`), solid-accent **Create FAB**. **Workspace** = full-screen
slide-over in a `Modal` (translateX `SCREEN_W→0` @340ms `Easing.bezier(0.32,0.72,0,1)`, covers the
tab bar): roster rows (avatar/name/status/dot), **BEST TIMES heatmap** (flex grid, cells
`#EEF0FB`/`rgba(91,97,232,0.42)`/`rgba(91,97,232,0.95)`+★ ring where `v>=members`, legend), EVENTS
(gradient Propose btn, event cards w/ "📍 place · 🕑 time", colored count strip, RSVP buttons —
Going permanently purple + ring when chosen, Maybe/Can't sel yellow/red — and 3 named roster rows).
Create-group sheet (name + friend picker w/ Add→Added✓) and Propose-event sheet (emoji row,
location, best-time slots computed from heat, Propose) via `AnimatedSheet`. `mock.ts` GROUPS fixed to
the exact 3-group seed (Lifting Monkeys / Study Squad / Roommates) + `GROUP_DIR`. Typecheck clean
(0 project errors); verified on web incl. the slide-over workspace + heatmap.
List with **active-now / idle** badge (no Auto-Pling), 16px gaps, bottom **Create** FAB ·
workspace (roster, purple heatmap, events RSVP, propose + best-time) · create-group sheet.

### Phase 4 — Friends (`friends.tsx`) ✅ DONE (exact-parity, built as page #2)
Rebuilt from `PARITY_SPECS/02-friends.md`. New shared components:
- `components/NotifBell.tsx` — global bell + dropdown (card scale 0.96→1 + ty −12→0 + fade 260ms / scrim 250ms), `Mark all read` clears. Reusable on every tab.
- `components/ProfileSheet.tsx` — profile bottom sheet via `AnimatedSheet`: 86px gradient avatar + status dot, Message/Call/FaceTime (Linking sms:/tel:/facetime:), LOCATION card, weekly availability grid (free `#22C55E` / maybe `rgba(255,204,51,0.5)` / busy `#e7e9f3`, 5-col, exact), Pling button (free only, "Pling <First>").
- `data/mock.ts` gained `FRIEND_ROWS` (name/initials/phone/locOn), `PROFILES` (status/text/loc/week), and the canonical `NOTIFS` (de-duped).
Friends screen: page-title + bell; add-by-phone bar (gradient +); REQUESTS + Colin Ma dashed invite (✕/Add); YOUR FRIENDS · N; instant name-substring search + "No friends match"; 6 rows (avatar + name + phone + per-row Location `Toggle`, default Helen/Shashank ON) — toggle is a sibling Pressable so it doesn't open the profile; row tap → ProfileSheet. Exact `.anim` rise stagger (50/80/100/120/130, rows 160→360 +40). Typecheck clean; list verified pixel-exact on web (profile-sheet open confirmed by construction — synthetic web clicks don't drive RN's press responder, real touch does).

### Phase 5 — Global polish ✅ DONE (audited)
Added deps: `react-native-svg`, `expo-blur`, `expo-image-picker`, `@react-native-masked-view/masked-view`.
- **Custom frosted SVG tab bar** (`components/TabBar.tsx`, wired via `_layout.tsx` `tabBar` prop): `BlurView(20)` + `rgba(255,255,255,0.92)` tint + hairline, `minHeight:92` + bottom safe-inset, `space-around`. Exact `react-native-svg` icon paths (home / Circles 4-rect grid / plans calendar / friends), **strokeWidth 2→2.2 on active**, 5px accent **nav-dot**, label 10.5/600 `#9094a6`→`#5b61e8`. Per-route active state confirmed (Home + Circles).
- **Gradient app-name** (`components/AppName.tsx`, `theme/config.ts` `APP_NAME`): `react-native-svg` `<Text>` with `linearGradient` `#5b61e8`→`#8a6ff0` at **120°** (`y2 = 0.577·w`), `letterSpacing −0.5`, trailing **`!` solid `#8a6ff0`** via a second `TSpan`. (MaskedView was tried first — it doesn't apply the mask on react-native-web; SVG renders identically web+native.) Width is a font-metric estimate so the rename rule holds.
- **Hero bubble blur-pulse** (`components/HeroBubbles.tsx`): the CSS `bubBlur` (blur 0→4→0 @0.8s) has no cheap RN equivalent → opacity-soften (`1→~0.5→1`) + tiny scale over the 800ms glide, `withSequence`, fires on every toggle, skips first mount.
- **Notif card `transform-origin: top-right`** (both `NotifBell.tsx` and Home `NotifDropdown`): pivot via onLayout w/h — `tx=(1−s)·w/2`, `ty=−(1−s)·h/2`, plus the −12 entrance; scrim now an independent 250ms value reaching full opacity (two-speed pair).
- **Real image picker** (`index.tsx` Account + `ui.tsx` `Avatar uri` + `app.json` plugin): `expo-image-picker` v17 — permission request, `launchImageLibraryAsync`, picked uri shown in a circular `Image`.

Verified: `tsc` 0 errors; web screenshots (tab bar, gradient name). **Adversarial 5-agent parity audit** run against the HTML source → bubble-pulse + image-picker rated EXACT; tab-bar/app-name/notif deviations all fixed (nav height, SVG letterSpacing + 120° angle + solid `!`, scrim two-speed). Native-only paths (MaskedView avoided; iOS photo permission; on-device blur/safe-inset) not screenshot-verified here (simctl unavailable) but typecheck-clean and built on proven patterns.

### Phase 7 — HTML feature changes → RN ✅ DONE
Second migration pass, porting all the post-Phase-5 HTML changes (per `../RN_VS_HTML.md`). Data layer done by hand; screens/components fanned out via a Workflow (parallel, one file each), then verified.
- **`data/mock.ts`** (spine): renamed all 9 people to American names + initials (Emily Carter/EC, Jacob Miller/JM, Michael Brooks/MB, Ashley Turner/AT, Daniel Foster/DF, Sarah Bennett/SB, Tyler Hughes/TH, Olivia Parker/OP, Ethan Ward/EW); **+6 friends** (Kayla Yeung, Grace Nguyen, Jisoo Park, Camila Reyes, Diego Morales, Kevin Zhang → 12 total in FRIEND_ROWS + PROFILES); added `fav?: boolean` (Emily Carter, Ashley Turner); localized Ashley (Caffe Apropos · 0.4 mi); NAMES/GROUPS/PLANS/NOTIFS all renamed.
- **Home `index.tsx`**: uses shared `<NotifBell/>` (dropped inline dropdown); quick-friends **capped to 4 + "See all friends →"** (→ Friends tab); favorites **pinned on top** of the sort (all modes) + gold ★ badge in rows; **Start-a-hangout FAB hidden while Busy, bounces up (withSpring) when Available**.
- **`friends.tsx`**: 12 friends, favorites pinned + ★ badge, request card → Tyler Hughes.
- **`components/ProfileSheet.tsx`** (rewritten): status + location **one line**, **icon-only 52px** contact row, heatmap body, **Pling = bottom-pinned FAB** (via new `AnimatedSheet` `footer` prop), **favorite star toggle** top-right (`react-native-svg`, gray outline → gold #FFC233 + grow/spin via `withSequence`/`withTiming`; star is an `AnimatedSheet` `overlay`).
- **`components/NotifBell.tsx`**: Join/Add confirm (chip + toast + badge), **Reply → inline pills** (Coffee/Study/Custom) → custom TextInput + Send.
- **`components/AnimatedSheet.tsx`**: added optional `footer` (pinned, outside scroll) + `overlay` (absolute) props — backward compatible.
Verified: `tsc` 0 errors; web-checked Home / Friends / Circles / Plans (names, stars, pins, caps) + opened ProfileSheet (new layout + gold star) + NotifBell (Reply pills + Join). `groups.tsx`/`plans.tsx` were already data-driven (no hardcoded names).

### Phase 6 — Firebase ✅ DONE (code) — manual console steps remain
Full guide: **`FIREBASE_SETUP.md`**. Everything codable is in:
- **Backend** (was scaffolded, now complete/verified): `lib/types.ts` (doc model), `firestore.rules`
  (presence read-if-signed-in, **hangouts private/invite-only**, groups members-only, plings recipient-only),
  **`firebase.json` + `firestore.indexes.json`** (new — deploy config incl. plings composite index),
  hooks `useAuth`/`useMyStatus`/`useFriends`/`useGroups`/`useHangouts` (+ mutations).
- **Live wiring**: Home status read/write (`useMyStatus`, already gated) + **friends list on Home & Friends**
  now use `useFriends` when `USE_FIREBASE`, else mock — via **`lib/adapters.ts`** (Firestore `Friend` →
  mock UI shape; UI-only fields dist/rec/week/fav defaulted, documented TODO).
- **`lib/seed.ts`** rewritten (12 friends + 3 circles + 2 hangouts + plings, American names).
- **`app/auth.tsx`**: **Phone/SMS sign-in is the primary path** — fully wired via
  `expo-firebase-recaptcha` + `signInWithPhoneNumber` → code confirm → creates user doc (Email is the
  fallback toggle). Guards to a friendly message when `USE_FIREBASE=false` (recaptcha needs an inited app).
  Deps `expo-firebase-recaptcha` + `react-native-webview` installed. (Web sign-in needs the DOM
  `RecaptchaVerifier`; native/Expo Go is the target.)
- **Seed trigger**: Settings → Account → "Seed demo data (dev)" (shows only when `USE_FIREBASE` && signed in).
- `tsc` 0 errors; **mock mode (`USE_FIREBASE=false`) still runs unchanged** (verified on web).
- `USE_FIREBASE` left **false** on purpose — flipping it is step 6 of the manual checklist (after creating
  the Firebase project, enabling Auth/Firestore, deploying rules, signing up + seeding).

**Remaining (manual / documented next-steps in `FIREBASE_SETUP.md`):** create/confirm Firebase project +
paste config, enable Email auth + Firestore, `firebase deploy --only firestore:rules,firestore:indexes`,
sign up + seed, flip `USE_FIREBASE`. Optional live wiring with ready hooks: Circles (`useGroups`),
Plans/Invites (`useHangouts`), Plings listener, persisted favorites, real sign-out.

## Notes
- Pre-existing type debt in `components/ui.tsx` (web `userSelect`) and `lib/firebase.ts`
  (async-storage types) is non-blocking at runtime; cleared during ui-primitive polish / Phase 6.
- See `../RN_VS_HTML.md` for the full HTML change log this plan is catching up to.
