# Pling — HTML ↔ React Native divergence log

**Workflow (current):** the **HTML prototype (repo root)** is the design source of
truth. New UI/UX changes land in HTML first. The RN app (`pling-rn/`) is synced
*after*, using this doc as the to-do list. Every HTML change from now on gets a
line in the **Sync log** at the bottom.

---

## Architecture (these differ by nature — not "out of sync")

| Concern | HTML prototype | React Native (`pling-rn/`) |
|---|---|---|
| Structure | Multi-page: `index/friends/plans/groups/schedule.html` | Expo Router tabs: `app/(tabs)/*.tsx` |
| Shared code | `nav.js`, `notif.js`, `profile.js`, `groups-data.js`, `styles.css` | `components/`, `lib/hooks/`, `theme/tokens.ts` |
| Styling | `styles.css` + per-page `<style>` | StyleSheet + `theme/tokens.ts` |
| Animation | CSS keyframes/transitions | Reanimated + Gesture Handler |
| Sheets | `position:absolute` overlays | `Modal` slide (`components/ui.tsx`) / RN Modal |
| Data | inline arrays + `groups-data.js` | `data/mock.ts` (mock) + `lib/types.ts` |
| Backend | none | Firebase scaffolded behind `USE_FIREBASE` flag (default off) |

---

## Feature parity (as of this doc)

| Area | HTML | RN | In sync? |
|---|---|---|---|
| Nav order | Friends·Groups·Home·Plans·Schedule | Friends·**Circles**·Home·Plans·Schedule | label only |
| **"Groups" name** | **Groups** | **Circles** (renamed) | ❌ HTML still says Groups |
| Home: status slider + duration sheet + timer | ✅ | ✅ | ✅ |
| Home: Friends/Recent segmented | ✅ | ✅ | ✅ |
| Home: **background bubble whoosh** anim | ✅ (6 refs) | ❌ none | ❌ RN missing |
| **Notifications bell** | **global** (all 5 pages via `notif.js`) | **Home only** | ❌ RN: Home only |
| Friends: search + location toggle + profile sheet + weekly grid | ✅ | ✅ | ✅ |
| Plans: Now/Upcoming, invites, RSVP, detail sheet, create | ✅ | ✅ | ✅ |
| Plans: **join-by-code** field | ✅ | ❌ not built | ❌ RN missing |
| Groups/Circles: list, workspace, purple heatmap, RSVP, create, propose+best-time, named roster | ✅ | ✅ | ✅ |
| Schedule: routines, toggle, add/manage form, friend picker, upload-class stub | ✅ | ✅ | ✅ |
| Auth screen / Firebase | ❌ none | ✅ (`app/auth.tsx`, flag-gated) | RN-only (intended) |

### RN has, HTML doesn't (intentional — backend prep)
- `app/auth.tsx` email sign-in + `lib/firebase.ts`, `lib/hooks/*`, `firestore.rules`, `lib/config.ts` flag, `INTEGRATION.md`.

### HTML has, RN doesn't (RN to-do)
- **Global notification bell** on every screen (RN only on Home). RN fix: a shared header-with-bell component, mounted per screen (mirror `notif.js`).
- **Home background bubble whoosh** animation on status toggle. RN fix: Reanimated shared values per bubble in the hero.
- **Plans join-by-code** input. RN fix: add the field + `joinByCode` handler (creates a `going` hangout).
- **Naming:** HTML = Groups; RN = Circles. Pick one as canonical and align (currently RN ahead).

---

## Sync log (append one line per HTML change)
Format: `YYYY-MM-DD — <html change> — RN action: <todo / done>`

- 2026-06-06 — baseline captured (RN renamed Groups→Circles; RN missing global bell, home bubbles, join-by-code) — RN action: pending
- 2026-06-06 — **Home status card condensed** (smaller padding/fonts, slider 72→56px, knob 60→48) — RN action: shrink hero in `app/(tabs)/index.tsx` + StatusSlider KNOB 60→48
- 2026-06-06 — **Plans merged into Home**: counter card ("3 friends free" + bubbles), "+ Start a hangout" btn, segmented **[Friends · Invites · Recent]** (default Friends). Invites = INVITES + HAPPENING NOW feed with inline RSVP; start-hangout sheet + toast all on Home now — RN action: move Plans screen content into Home, add Invites segment, delete standalone Plans
- 2026-06-06 — **Plans tab removed**; nav now **4 tabs: Home · Groups · Schedule · Friends** — RN action: drop `plans.tsx` route + update `(tabs)/_layout.tsx` to 4 tabs (note RN labels Groups as "Circles")
- 2026-06-06 — **Groups Auto-Pling**: each card has "⚡ Auto-Pling" → modal ("Match found! N members free … Auto-proposing: Food at Marketplace" + Confirm & Pling) — RN action: add per-card button + modal in `groups.tsx`

- 2026-06-06 — **Counter card restyled**: solid purple → translucent white; header/subtext/initials → purple; flex space-between (left text column / right avatars+button); added **⚡ Suggest: RPAC Gym** purple pill CTA — RN action: restyle counter card in Home, add suggest button

- 2026-06-06 — **Dynamic primary CTA**: removed Suggest pill from counter card (heading single-line, avatars far right); primary "+ Start a hangout" → **"⚡ Start: RPAC Gym"** (suggestion baked into the one full-width purple CTA) — RN action: mirror counter card cleanup + dynamic Start button label

- 2026-06-06 — **Start-a-hangout bottom sheet (chooser)**: primary button reverted to "+ Start a hangout"; opens a new slide-up sheet (drag-pill, dim backdrop) with a **⚡ Suggested: RPAC Gym** banner + Quick-Send arrow, and a 2-col category grid (Food/Coffee/Study/Games). Category → opens the detailed create form preset; backdrop click closes — RN action: build chooser sheet before the create form (@gorhom/bottom-sheet), suggestion banner + category grid

- 2026-06-06 — **FAB + tethered counter**: "+ Start a hangout" pulled out of flow → floating full-width pill (`position:absolute; bottom:100px`, z-index 20) hovering above the nav; scroll container padded 150px. "3 friends free" counter moved into `#friendList` (first child) so it shows only on the Friends segment, as a header above the presence list — RN action: FAB (absolute over tab bar) + render counter as Friends-list header only
  (note: used `absolute` within the phone-frame, not `fixed` — `fixed` escapes the mockup frame; RN uses real `position:absolute` over the tab bar anyway)

- 2026-06-06 — **Spacing + status scale**: feed cards (counter/friend/invite/recent) → consistent `margin-bottom:12px` (no overlap); status card padding 15/18→22/20, "Busy/Available" 21→25px, slider thumb 48→56px / track 66px (KNOB const 56/PAD 5) — RN action: bump list gaps to 12, enlarge hero + StatusSlider thumb

- 2026-06-06 — **Bugfix**: Home segment toggle (Friends→Invites→Friends) hid all friend cards — re-showing a hidden list restarted the `.anim` entrance stuck at opacity:0. Fixed with `deAnim()` on show (same pattern as Plans) — RN action: ensure RN segment views don't re-trigger one-shot entrance into hidden state

- 2026-06-06 — **Schedule tab → Plans tab swap (architecture)**:
    - **Schedule tab removed.** `schedule.html` deleted. Its config (Calendar-sync banner + Recurring routines list + routine add/edit sheet + class-upload stub) moved verbatim into a **Settings bottom-sheet on Home**, opened by the gear icon (`openSettings()`; gear no longer `alert()`s). All `rt*` routine JS/CSS ported into `index.html`; new-routine now appends into `#routineList`.
    - **Plans is now a dedicated tab** (rebuilt `plans.html`) for FUTURE coordination — distinct from Home's spontaneous "Start a hangout". Contains: page title, solid-purple **+ Plan Activity** CTA → create sheet (emoji/name/when/where, prepends to Upcoming); **Suggested to Invite** horizontal carousel (avatar chips + name + "+" remind button, `toggleSugg`); **Upcoming** card list (`PLANS[]` → `upCard`): emoji, name, when, location, invited initials row, **RSVP headcount readout pill** ("4 Going · 2 Maybe").
    - **Nav → 4 tabs, new order: Home · Groups · Plans · Friends.** `nav.js` ITEMS: dropped `schedule`, added `plans` (calendar icon). Note this RE-ADDS a Plans tab that was earlier merged into Home — Home keeps its spontaneous trigger; Plans tab is the long-lead planner.
    - RN action: (1) delete `schedule.tsx` route, move its content into a Settings modal on Home opened by the gear; (2) build new `plans.tsx` coordination dashboard (+ Plan Activity, Suggested-to-Invite carousel via horizontal FlatList, Upcoming cards w/ RSVP headcount); (3) `(tabs)/_layout.tsx` → Home·Circles·Plans·Friends order, Plans calendar icon. Reconcile: HTML's earlier "Plans merged into Home / 4-tab no-Plans" sync items are now superseded by this.

- 2026-06-06 — **Plans + Plan Activity → floating FAB**: pulled the solid-purple CTA out of `.content` flow into a `position:absolute; bottom:100px` pill above the nav (mirrors Home's `.start-hangout`); list bottom-pad bumped to 150px — RN action: render Plans CTA as absolute FAB over the tab bar, not an in-list button

- 2026-06-06 — **Plans spacing tightened**: section-label margins 24→18 top / 12→10 bottom (first label top 8); carousel padding-bottom 6→2, gap 12→10; sugg-chip padding/avatar/gap shrunk (chip 84→82w, avatar 50→46, padding 11/10) — RN action: match Plans vertical rhythm (smaller section gaps + compact suggest chips)

- 2026-06-06 — **Plans "You're Hosting" category**: Upcoming now splits by `mine` flag — plans you host render in a pinned **YOU'RE HOSTING** section on top (green-accent border + green "● Hosting" pill), rest under **UPCOMING**. `createPlan()` sets `mine:true` so new plans land in Hosting; seeded one hosted demo plan (Smash night). Section labels moved from static HTML into `renderUpcoming()` — RN action: add `mine`/host flag to plan model, group hosted plans first with green Hosting badge

- 2026-06-06 — **Plans suggest-chip fix**: "+" was overlapping the avatar (corner button cutting into circle). Wrapped avatar in `.sugg-av`; "+" now an avatar-corner badge (`top/right:-3px`, 2px white ring, solid accent → green ✓ when added). Chip 82→86w, avatar 46→48, more padding — RN action: render suggest "+" as a badge on the avatar corner, not a chip-corner button

- 2026-06-06 — **Plans carousel gutters aligned**: dropped the `margin:0 -22px` edge-bleed so the Suggested-to-Invite carousel shares the same left/right gutters as the cards below (first chip flush with card edge; trailing chip peeks to signal scroll) — RN action: Plans suggest carousel uses same horizontal padding as the screen content, no edge bleed

- 2026-06-06 — **Home FAB color matched to Plans**: `.start-hangout` gradient → solid `var(--accent)` (shadow `rgba(91,97,232,0.5)`) so both bottom FABs (+ Start a hangout / + Plan Activity) share one flat brand-purple — RN action: Home start-hangout FAB solid accent, not gradient

- 2026-06-06 — **Plans Event Detail modal**: tapping an Upcoming card opens `#eventModal` (slide-up full-screen white, back button top-left). Header: category icon, title, when, **linkable location** (→ Google Maps), green "You're hosting" / purple "You're going" status pill. **3-way RSVP splitter** [Going · Maybe · Invited(+Can't)] with live counts → vertical roster rows (avatar, name, gray **circle-source pill** e.g. "Lifting Monkeys" / "Individual Friend" / "Host"; Can't rows tagged "Can't make it"). **Host-only block** (renders only when `p.mine`): light-purple **⚡ Nudge Pending Invites** button (flashes green ✓ success) + **Host Announcement Pinboard** editable textarea persisted to `p.note`. Plan model gained `people[]` (`{i,name,st,circle}`) and `note`. — RN action: build EventDetail screen/modal (route or RN Modal) with RSVP tab splitter, circle-source pills, conditional host tools (nudge + pinboard note)

- 2026-06-06 — **Event modal delete**: host-only **Delete event** button (red outline, destructive) at bottom of Host Tools → `confirm()` guard, removes plan from `PLANS`, closes modal, re-renders Upcoming, toast — RN action: add host-only delete action to EventDetail with confirm dialog

- 2026-06-06 — **Event modal: interactive YOUR-RSVP control (attendee)**: replaced the static "You're going" badge with an iOS-style segmented pill **[Going · Maybe · Can't]** (light-gray track, white active pill + shadow + purple text). Tapping sets `ME.st`, moves your avatar between the Going/Maybe/Invited(Can't) lists live (rows animate in via `evRowIn`), updates the attendance-tab counts, jumps the active tab to where you landed, and re-syncs the dashboard card. `ME` person now seeded in attendee plans (p1 going, p2 maybe, p3 going; circle "You", row highlighted). Tab/card counts now **derived from `people`** (`countsOf`), not static `going`/`maybe`. Host plans keep the static "You're hosting" pill (no control). — RN action: EventDetail attendee RSVP segmented control bound to current user's roster entry, live list/count moves; derive counts from roster

- 2026-06-06 — **Plans card user-RSVP badge + colored RSVP control**: (1) each Upcoming card now shows a `.user-rsvp-badge` next to the headcount readout reflecting YOUR status — soft-green "• Going", muted-orange "• Maybe", muted-red "• Can't", or a solid-purple **pulsing "• Respond"** when unanswered (tap opens event). Host cards show none. `userStatusOf(p)` reads the ME roster entry; p3 seeded as not-responded (`invited`) for demo. Card avatars capped to 3 + "+N" overflow chip to fit the badge. (2) YOUR-RSVP segmented control labels recolored to match status — Going green / Maybe muted-orange (#c98a00) / Can't muted-red (#d9534f), unselected dimmed (opacity .5), active = white pill (no more purple) — RN action: add per-card user RSVP badge (incl. interactive Respond state) + color the EventDetail RSVP control labels by status

- 2026-06-06 — **Plans card RSVP badge repositioned**: moved the `.user-rsvp-badge` from the bottom row to the card top-right, opposite the title — `.up-head` is now a `space-between` / `align-items:flex-start` flex row wrapping `.up-textcol` (title/time/loc) + badge. Bottom row reset to just avatar stack (left) + headcount pill (right). Respond badge kept compact for a sleek top-right action tag — RN action: Plans card header row = text-col + RSVP badge (space-between); bottom row = faces + headcount only

- 2026-06-06 — **Plans card polish + sort**: (1) Hosting badge moved from inline-by-title into the top-right `.user-rsvp-badge` slot (now `.user-rsvp-badge.host`, green • Hosting) so it shares the same right margin as Going/Maybe/Respond. (2) card avatar cap back to **5** (badge no longer competes for bottom-row width). (3) plans gained a `day` sort key; **Upcoming sorts not-responded ("Respond") first, then by date**; Hosting section sorts by date — RN action: host badge in same top-right slot, 5-avatar cap, sort Upcoming by (unanswered, then date)

- 2026-06-06 — **Plan-an-activity sheet redesign**: (1) dropped the lone ✨ sparkle icon → 5 core category icons (Food/Movie/Basketball/Books/Party) on one even `flex:1` row; added a premium **⚡ SUGGESTED "Smash & Subs at your place"** purple-tint gradient banner that autofills Name/Icon/Where (`applySuggestion`). (2) new **WHO'S COMING?** section below WHERE: horizontal distant-friend avatar carousel (reuses `.sugg-chip` + "+" badge, `paInvite`) + wrap-flex toggle pills (Lifting Monkeys / Study Crew / Helen Yan / Nik Lako) that fill solid purple when active. (3) each form group wrapped in `.pa-group` w/ `margin-bottom:16px`; sheet keeps `max-height:90% + overflow-y:auto` for keyboard-safe scrolling — RN action: rebuild create-plan form (5-icon row + AI suggestion banner autofill, Who's-coming carousel + cross-circle toggle pills, 16px group spacing, scroll-safe)

- 2026-06-06 — **Plan sheet: all-friends search + custom icon**: WHO'S COMING gained a "🔍 Search all friends" toggle revealing a searchable full friend list (`.pa-frow` rows w/ Add toggle, `filterPaFriends`); icon row gained a dashed **custom "+" tile** (`pickCustomIcon` → prompt for any emoji) — RN action: add friend-search picker + custom-emoji option to create form
- 2026-06-06 — **Plan sheet restructure**: reordered to icons+suggestion → **THE MOVE / WHERE side-by-side** (`.pa-duo` two `.pa-field` ~48%) → **WHO'S COMING** (moved up, directly under name/loc) → **WHEN** input + **⚡ Auto-choose best time for this crew** button (`.pa-auto` light-purple tint; `autoTime()` simulates scanning invitees' availability → autofills best common window) → Create plan footer last — RN action: mirror create-form order, side-by-side move/where, smart auto-time button

- 2026-06-06 — **Plan sheet WHO'S COMING unified to pills**: removed the in-sheet avatar carousel; distant best-friends (Colin M./Tara W./Priya N.) now prepended to the single `.pa-chips` flex-wrap grid as `.pa-pill.star` pills with a ⭐ marker (algorithmic nudge, no vertical waste), ahead of group/individual pods; "Search all friends" sits directly under the grid. Tighter vertical rhythm — RN action: drop create-form invite carousel; one wrap-pill list (starred distant friends first), search-all beneath

- 2026-06-06 — **Plan sheet WHO'S COMING tightened**: pills shrunk (padding 7/11, font 12.5, gap 7) and trimmed to **5 recommendations** (3 distant friends + 2 groups) ≈ 2 rows; ⭐ removed → distant-friend pills get a **subtle green glow** (`.pa-pill.near`, green ring+shadow, dropped when selected/purple). "Search all friends" → **outlined** (1.5px accent border, white bg), larger (15px/800, pad 15), emoji removed (label + toggle text) — RN action: compact invite pills (~5), green-glow for recommended, outlined prominent search button

- 2026-06-06 — **Groups feed: Auto-Pling → live active badge**: deleted the `.auto-pling-btn` (+ Auto-Pling modal markup, `.ap-*` CSS, `openAutoPling`/`closeAutoPling`). Each card's top-right now shows a status badge: green-dot **"• N active now"** (N = members with `s==='free'`) or muted-gray **"• Idle"** when none online. Card `margin-bottom` 10→**16** (no shadow overlap); bottom row keeps avatar stack left + a chevron right (button gone) — RN action: replace Circles Auto-Pling button with active-member status badge, 16px card gap. (NOTE: supersedes earlier "Groups Auto-Pling button + modal" sync item — Auto-Pling is now removed.)

- 2026-06-06 — **Home "Start a hangout" detailed form**: `#chSheet` taller (max-height 90→96%, min-height 70%, flex column) with a **sticky `.ch-footer`** (Create only) pinned to the bottom; `#chScroll` scrolls the form. All 6 category icons on one even `flex:1` row (✨ pulled up from wrap). Create button → solid `--accent`. (WHERE stays visible in-flow — the earlier collapsible-toggle idea was moved to the chooser sheet instead, see below.)
- 2026-06-06 — **Chooser sheet: Custom option + taller**: corrected placement — the **✏️ Custom (Choose something else)** button lives on the `#startSheet` chooser (under the Food/Coffee/Study/Games grid), not the detailed form. `.cat-custom` styled identically to the `.cat-btn` category tiles (gray `#f4f5fa` fill, padding 18/12, centered ✏️ + label "Custom"); `openCustom()` closes the chooser and opens the blank detailed create form. Chooser `min-height:52%` for breathing room — RN action: chooser sheet gets a bottom "Custom" entry → blank create form; taller chooser

- 2026-06-06 — **Chooser sheet spacing + Custom outline**: `#startSheet` dropped `min-height` (now hugs content — no dead space); padding `4px 22px 22px` so the **bottom gap matches the 22px side margins**; `.cat-divider` margin 18/12 → 12/10 (closer to suggested card); cat-grid gap 10. Custom button = **white bg + 1.5px `#DCD6F7` (light-purple) outline** contrasting the gray category tiles — RN action: chooser sheet hugs content, equal side/bottom insets, outlined Custom button

- 2026-06-06 — **Groups: Create-a-Group → bottom FAB**: moved the top "+ Create a Group" button to a floating bottom CTA (`position:absolute; bottom:100px; left/right:22; z-index:20`, solid `--accent`, same as Home/Plans FABs); YOUR GROUPS feed now scrolls from the top, bottom-pad 150px — RN action: Circles create button as bottom FAB (solid accent), not top button

- 2026-06-06 — **Distance + 3-way sort on friend lists**: added an arbitrary **distance-to-you** per friend (e.g. "0.3 mi"; Shashank = "6800 mi" 🇵🇰 joke) + `data-dist/free/rec` attrs to all friend rows in 3 lists — Home Friends list (`#friendList .friend`, distance shown purple in the location line), Home Start-a-hangout all-friends search (`#chFriendList .pa-frow`), and Plans create all-friends search (`#paFriendList .pa-frow`, distance gray inline). Each list got a **sort chip dropdown** (reusing styles.css `.sort-chip/.sort-menu`) with **Recommended / Distance / Time free**; generic `applySort(scope,mode)` reorders rows by the data attrs (`rec`/`dist`/`free` asc), `toggleSort`/`pickSort` + outside-click close. Home initial sort now `applySort('home','rec')` (replaced the old `sortFriends('avail')` call; profile.js sorter left intact for friends.html) — RN action: add distance field to friend model + Recommended/Distance/Time-free sort control on Home friends list and both create-form friend searches

- 2026-06-06 — **Settings → multi-category menu**: gear Settings sheet refactored from a single schedule view into a category menu — **👤 Account · 📅 Schedule & Availability · 🔔 Notifications · 🔒 Privacy** (`.set-menurow` cards). Tapping a row slides in its sub-view (`.set-view.active` + `setSlideIn` anim, `setShowView(id)`); each sub-view has a top-left back arrow (`.set-back` → `setShowView('setMain')`). The existing Calendar-sync toggle + RECURRING ROUTINES + New-routine moved verbatim into the **Schedule & Availability** sub-view (routineList/addRoutineBtn ids unchanged, routine editor still wired). Account (name/phone/sign-out), Notifications (Plings/Nudges/Sounds/Quiet-hours toggles), Privacy (Share-location off/Active/Read-receipts) sub-views added, reusing `.cal-banner` toggle rows. `openSettings` resets to main — RN action: Settings as category list → sub-screens (Account/Schedule/Notifications/Privacy), schedule content nested under Schedule

- 2026-06-06 — **Account: profile picture + editable name**: added a profile-photo field at the top of the Account sub-view — 88px gradient avatar (initials "ME") with a camera badge + "Change photo" → hidden `<input type=file accept=image/*>`; `changePhoto()` sets it as the avatar `background-image` and hides the initials. Display-name row is now tap-to-edit (`editName()` → prompt → updates `#acctName` + recomputes avatar initials). Both flash a toast — RN action: Account screen avatar w/ image-picker (expo-image-picker) + inline name edit, recompute initials fallback

- 2026-06-06 — **Home: Recent tab removed**: dropped the **Recent** segment from `[Friends · Invites · Recent]` → now just **Friends · Invites**. Removed the `recentList` markup, the `recent` entry in setSeg's views map, and the dead `.act-row/.act-emoji/.act-*` CSS — RN action: Home segmented control = Friends/Invites only, delete Recent activity feed

- 2026-06-06 — **Home: counter card below sort row**: reordered `#friendList` so the **FRIENDS | Recommended** sort row sits above the "3 friends free" counter card (was counter → sort) — RN action: render Friends header/sort above the free-count card

### Net RN catch-up queue (HTML is ahead)
1. Condense Home status card.
2. Home now hosts: counter + Start-a-hangout (spontaneous) + Friends/Invites/Recent segment + **Settings sheet (gear) with calendar sync + recurring routines** (ported from Schedule).
3. **Nav → 4 tabs: Home·Groups·Plans·Friends** (Schedule tab deleted; Plans re-added as a coordination tab — supersedes earlier "merge Plans into Home / drop Plans tab" items).
4. **New `plans.tsx`**: + Plan Activity, Suggested-to-Invite carousel, Upcoming cards w/ RSVP headcount readout.
5. Delete `schedule.tsx`; fold its routine config into Home's Settings modal.
6. Groups Auto-Pling button + modal.
7. (earlier) global notif bell, home bubble whoosh, join-by-code.
8. Reconcile Groups vs Circles naming.
