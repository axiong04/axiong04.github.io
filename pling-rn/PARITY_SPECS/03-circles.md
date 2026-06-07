# Circles (Groups) — Pixel & Timing Parity Spec

Source of truth:
- `/Users/wd/Documents/GitHub/pling_v0/groups.html` (markup + page-specific `<style>` + all JS)
- `/Users/wd/Documents/GitHub/pling_v0/groups-data.js` (`window.PLING_GROUPS` seed data)
- `/Users/wd/Documents/GitHub/pling_v0/styles.css` (shared tokens + base classes: `.phone`, `.screen`, `.status-bar`, `.notch`, `.header`, `.page-title`, `.gear`, `.content`, `.section-label`, `.avatar`, `.f-dot`, `.toggle`, `.nav`, `.home-bar`, `.bottom-pad`, `.anim`/`rise`, `.sheet`, `.sheet-scrim`, `.sheet-handle`, `.header-right` + notif classes)
- `/Users/wd/Documents/GitHub/pling_v0/nav.js` (bottom nav render, injected into `#nav`)
- `/Users/wd/Documents/GitHub/pling_v0/notif.js` (bell + dropdown injected into `#headerRight`)

Goal: recreate this screen in RN (Expo, Reanimated 4, expo-router) **indistinguishable** from the HTML. Every number below is quoted verbatim from source. When a property isn't restated for a child, it inherits the parent/base class value.

---

## 0. Design tokens (`:root` in styles.css)

```
--bg-page:    #0a0a0f   (page behind the phone frame — not used inside screen)
--app-bg:     #eef0fb   (screen + workspace + sheet background; lavender)
--card-white: #ffffff
--grad-start: #7c83f0
--grad-end:   #6a6fe8
--accent:     #5b61e8
--free:       #22C55E   (green; availability ONLY)
--color-free: #22C55E   (alias)
--busy:       #ffcc33   (yellow)
--offline:    #c2c6d6
--text-dark:  #1d1f2b
--text-gray:  #9094a6
--shadow:     rgba(91, 97, 232, 0.12)
```

Global reset: `* { margin:0; padding:0; box-sizing:border-box; -webkit-font-smoothing:antialiased; }`
Font stack: `'SF Pro Display', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`. In RN use San Francisco (iOS system) / set a global default; weights are critical (see below).

> **Font-weight note:** the HTML leans on weights 600/700/800 heavily. iOS RN maps these to system font weights fine, but Android needs explicit `fontFamily` per weight or it caps at "bold". Bundle SF Pro or an Inter substitute with `100..900` to keep 800 distinct from 700.

> **Color meaning rule (from CSS comments):** green (`--free`) is reserved for availability only. RSVP "Going" is purple (`--accent`), NOT green. Don't "fix" this.

---

## 1. Device frame & screen (shared chrome)

These wrap every screen; included for completeness. In RN you render a full-screen SafeAreaView, not the `.phone` bezel — but the **`.screen` radius (46px) and overflow:hidden** matter because the workspace, sheets, and scrims clip to it.

### `.phone`
- `position:relative; width:390px; height:844px;`
- `background:#c4cad8; border-radius:58px; padding:12px;`
- `box-shadow: 0 0 0 2px #aeb4c6, 0 40px 80px rgba(0,0,0,0.6);`

### `.notch`
- `position:absolute; top:12px; left:50%; transform:translateX(-50%);`
- `width:126px; height:34px; background:#c4cad8; border-radius:0 0 20px 20px; z-index:20;`

### `.screen`
- `position:relative; width:100%; height:100%; background:#eef0fb; border-radius:46px; overflow:hidden; display:flex; flex-direction:column;`
- **Children that are `position:absolute; inset:0` (`.ws`, `.sheet-scrim`, `.notif-scrim`) and `border-radius:46px` clip to this.** RN: the root screen container needs `overflow:'hidden'` and `borderRadius:46` ONLY if you keep the bezel mock; on a real device use `overflow:'hidden'` without the radius.

### `.status-bar` (appears twice: once on dashboard, once inside `.ws`)
- `display:flex; justify-content:space-between; align-items:center;`
- `padding:16px 30px 4px; font-size:14px; font-weight:600; color:#1d1f2b; flex-shrink:0;`
- `.icons { display:flex; gap:6px; align-items:center; }`
- Left span text: `15:28`. Right: three inline SVGs (cellular bars, wifi, battery) with fills `#1d1f2b`. Exact SVG geometry in source lines 141–143; reproduce as static assets or `react-native-svg`.
- RN: replace with the real OS status bar / `expo-status-bar`. If you keep the mock, hardcode `15:28` + the 3 SVGs.

### `.home-bar`
- `position:absolute; bottom:8px; left:50%; transform:translateX(-50%); width:134px; height:5px; background:#1d1f2b; border-radius:3px; opacity:0.85; z-index:15;`

---

## 2. LAYOUT TREE (Circles screen)

```
.screen (col, overflow hidden, bg #eef0fb)
├── .status-bar (dashboard copy)
├── .header                         ← sticky-ish top row (flex-shrink:0)
│   ├── .page-title  "Circles"
│   └── #headerRight (.header-right) ← notif.js injects .gear.bell here
├── .content (flex:1, overflow-y:auto, pad 6px 22px 0)
│   ├── .section-label.anim  "YOUR GROUPS"   (inline: animation-delay:0.05s; margin-top:8px)
│   ├── #groupList                            ← renderGroups() fills
│   │   └── .group-card.anim  × N  (inline: animation-delay: 0.12 + idx*0.04 s)
│   │       ├── .gc-top (row, gap12, mb12)
│   │       │   ├── .gc-icon  (emoji)
│   │       │   ├── <div flex:1>
│   │       │   │   ├── .gc-name
│   │       │   │   └── .gc-meta  "{n} members"
│   │       │   └── .gc-active  (badge; .idle variant if 0 free)
│   │       │       ├── .blip
│   │       │       └── text "{k} active now" | "Idle"
│   │       └── .gc-bottom (row, space-between)
│   │           ├── .gc-faces (overlapping avatars + .more)
│   │           └── .gc-chev  "›"
│   └── .bottom-pad (inline height:150px)
├── button.create-group-btn  "+ Create a Group"   ← absolute, OVER content, under .ws/sheets
├── .ws #wsView (workspace; absolute inset:0; translateX(100%) until .open)
│   ├── .status-bar (workspace copy)
│   ├── .ws-header (row, gap12, pad 14px 22px 10px)
│   │   ├── .ws-back  (chevron-left svg)
│   │   └── <div> { .ws-title #wsTitle, .ws-sub #wsSub }
│   └── .ws-content (flex:1, overflow-y:auto, pad 6px 22px 0)
│       ├── .section-label "MEMBERS" (inline margin-top:8px)
│       ├── #wsRoster  → .gm-row × members
│       │   ├── .avatar (initials)
│       │   ├── .gm-info { .gm-name, .gm-sub(.free?) }
│       │   └── .f-dot.{free|busy|offline}
│       ├── .section-label "BEST TIMES TO MEET"
│       ├── .hm-card
│       │   ├── .hm-best #wsBest  (g.best text)
│       │   ├── #wsHeat → .hm-grid (32px + 4 cols)
│       │   │   ├── row0: empty cell + 4 × .hm-head (MORN AFT EVE NIGHT)
│       │   │   └── rows1-7: .hm-day + 4 × .hm-cell.{hm-0|hm-some|hm-all}(★)
│       │   └── .hm-legend → 3 × .hm-leg (.sw + label)
│       ├── .section-label "EVENTS"
│       ├── button.propose-btn  "+ Propose Group Event"
│       ├── #wsEvents → .ev-card × events (or .empty-plans)
│       │   ├── .ev-top { .ev-icon(emoji), <div flex:1>{ .ev-title, .ev-meta } }
│       │   ├── .ev-roster (counts: cnt-go · cnt-mb · cnt-no)
│       │   ├── .rsvp (3 × .rsvp-btn going/maybe/cant)
│       │   └── .ev-names (3 × .evn-row { .evn-tag, .evn-list })
│       └── .bottom-pad (default 110px)
├── .nav #nav (absolute bottom, blur)        ← nav.js fills
├── .sheet-scrim #cgScrim
├── .sheet #cgSheet (create-group)
│   ├── .sheet-handle
│   ├── title "Create a group"
│   ├── .sheet-label "GROUP NAME"
│   ├── input.cg-input #cgName
│   ├── .sheet-label "ADD FRIENDS"
│   ├── input.cg-input #cgSearch (inline margin-bottom:10px)
│   ├── #cgFriends → .cg-frow × DIR { .avatar, .nm, button.cg-add }
│   └── button.sheet-cta "Create group"
├── .sheet-scrim #peScrim
├── .sheet #peSheet (propose-event)
│   ├── .sheet-handle
│   ├── title "Propose an event"
│   ├── .sheet-label "ACTIVITY"
│   ├── input.cg-input #peName
│   ├── .pe-emojis (inline margin-top:9px) → 6 × .pe-emoji (first has .sel)
│   ├── .sheet-label "LOCATION"
│   ├── input.cg-input #peLoc
│   ├── .sheet-label "WHEN · ✨ BEST TIMES (EVERYONE FREE)"
│   ├── .pe-best #peBest → .pe-slot × slots | .pe-best-empty
│   ├── input.cg-input #peTime
│   └── button.sheet-cta "Propose to group"
└── .home-bar
```

> **Stacking order (z-index):** content/header z:auto < `.create-group-btn` z:20 < `.ws` z:30 < `.nav` z:10 (NOTE: nav z is **10**, BELOW the workspace z:30 — so when the workspace is open it covers the nav; the workspace has its own full-height layout and no nav). `.sheet-scrim` z:40, `.sheet` z:41. `.notif-scrim` z:50, `.notif-card` z:51. So sheets sit above the workspace; the notif dropdown sits above everything.

---

## 3. VISUAL TOKENS per element

### Header
**`.header`**: `display:flex; justify-content:space-between; align-items:center; padding:14px 26px 10px; flex-shrink:0;`
**`.page-title`** ("Circles"): `font-size:28px; font-weight:800; letter-spacing:-0.5px; color:#1d1f2b;`
**`.header-right`**: `display:flex; align-items:center; gap:10px; flex-shrink:0;`

**`.gear.bell`** (injected by notif.js): inherits `.gear`:
- `width:42px; height:42px; border-radius:14px; background:#fff;`
- `display:flex; align-items:center; justify-content:center;`
- `box-shadow:0 4px 14px rgba(91,97,232,0.12);` (`var(--shadow)`)
- `transition:transform 0.2s; flex-shrink:0;`
- `:active { transform:scale(0.92); }`
- Contains bell SVG (22×22, stroke `#5b61e8`, stroke-width 2) wrapped in `.nav-ic` with `.nav-badge#bellBadge` showing count "3".

**`.nav-badge`**: `position:absolute; top:-6px; right:-9px; min-width:16px; height:16px; padding:0 4px; background:#ff3b30; color:#fff; font-size:10px; font-weight:700; line-height:1; border-radius:8px; display:flex; align-items:center; justify-content:center; box-shadow:0 0 0 2px rgba(255,255,255,0.92);`

### Content container
**`.content`**: `flex:1; overflow-y:auto; padding:6px 22px 0;` scrollbar hidden.

**`.section-label`**: `font-size:14px; font-weight:700; color:#9094a6; margin:24px 4px 12px; letter-spacing:0.2px;`
(The first one "YOUR GROUPS" overrides with inline `margin-top:8px`; "MEMBERS" inside ws also `margin-top:8px`.) Text is rendered as-is (already uppercase in markup). No `text-transform`.

### Group card
**`.group-card`**:
- `background:#fff; border-radius:20px; padding:16px; margin-bottom:16px;`
- `box-shadow:0 4px 16px rgba(91,97,232,0.06);`
- `cursor:pointer; transition:transform 0.15s;`
- `:active { transform:scale(0.99); }`

**`.gc-top`**: `display:flex; align-items:center; gap:12px; margin-bottom:12px;`
**`.gc-icon`**: `width:46px; height:46px; border-radius:14px; background:rgba(91,97,232,0.1); display:flex; align-items:center; justify-content:center; font-size:23px; flex-shrink:0;`
**`.gc-name`**: `font-size:16.5px; font-weight:700; color:#1d1f2b;`
**`.gc-meta`**: `font-size:12.5px; color:#9094a6; margin-top:1px;`

**`.gc-active`** (active badge): `align-self:flex-start; display:inline-flex; align-items:center; gap:5px; font-size:11px; font-weight:700; color:#22C55E; background:rgba(52,199,89,0.12); padding:4px 9px; border-radius:9px; flex-shrink:0; white-space:nowrap;`
**`.gc-active .blip`**: `width:6px; height:6px; border-radius:50%; background:#22C55E;`
**`.gc-active.idle`**: `color:#9094a6; background:#f0f1f6;` and `.idle .blip { background:#c2c6d6; }` (`--offline`)

**`.gc-bottom`**: `display:flex; align-items:center; justify-content:space-between;`
**`.gc-faces`**: `display:flex; align-items:center;`
**`.gc-faces .avatar`** (override of base `.avatar`): `width:30px; height:30px; font-size:11px; margin-left:-8px; border:2px solid #fff;` and `:first-child { margin-left:0; }` (so avatars overlap 8px; first flush).
**`.gc-faces .more`** ("+N" pill): `width:30px; height:30px; border-radius:50%; background:#eceef6; color:#9094a6; font-size:11px; font-weight:700; display:flex; align-items:center; justify-content:center; margin-left:-8px; border:2px solid #fff;`
**`.gc-chev`** ("›"): `color:#9094a6; font-size:20px;`

**Base `.avatar`** (used in faces, roster, sheets): `width:44px; height:44px; border-radius:50%; flex-shrink:0; display:flex; align-items:center; justify-content:center; font-size:16px; font-weight:700; color:#fff; background:linear-gradient(140deg, #7c83f0, #6a6fe8);`
→ In faces it's resized to 30×30; in `.cg-frow` to 36×36 / 12.5px.

### Create FAB
**`.create-group-btn`**:
- `position:absolute; bottom:100px; left:22px; right:22px; z-index:20;`
- `background:#5b61e8 (var(--accent)); color:#fff; border:none; border-radius:18px; padding:16px;`
- `font-size:16px; font-weight:800; letter-spacing:-0.2px; cursor:pointer; font-family:inherit;`
- `box-shadow:0 12px 30px rgba(91,97,232,0.5); transition:transform 0.15s;`
- `:active { transform:scale(0.98); }`
- Solid accent (NOT gradient — distinct from `.propose-btn`/`.sheet-cta` which ARE gradient).

### Workspace
**`.ws`**: `position:absolute; inset:0; background:#eef0fb; border-radius:46px; display:flex; flex-direction:column; z-index:30; transform:translateX(100%); transition:transform 0.34s cubic-bezier(0.32,0.72,0,1);`
**`.ws.open`**: `transform:translateX(0);`
**`.ws-header`**: `display:flex; align-items:center; gap:12px; padding:14px 22px 10px; flex-shrink:0;`
**`.ws-back`**: `width:40px; height:40px; border-radius:13px; background:#fff; display:flex; align-items:center; justify-content:center; box-shadow:0 4px 14px rgba(91,97,232,0.08); cursor:pointer; flex-shrink:0; transition:transform 0.15s;` `:active{transform:scale(0.92);}` Contains chevron-left SVG (20×20, stroke `#5b61e8`, stroke-width 2.4, round caps/joins, path `M15 18l-6-6 6-6`).
**`.ws-title`**: `font-size:22px; font-weight:800; color:#1d1f2b; letter-spacing:-0.4px;`
**`.ws-sub`**: `font-size:12.5px; color:#9094a6; margin-top:1px;` (text: `"{n} members · {k} free now"`)
**`.ws-content`**: `flex:1; overflow-y:auto; padding:6px 22px 0;` scrollbar hidden.

### Roster row
**`.gm-row`**: `display:flex; align-items:center; gap:13px; background:#fff; border-radius:16px; padding:11px 14px; margin-bottom:8px; box-shadow:0 4px 14px rgba(91,97,232,0.05);`
**`.gm-info`**: `flex:1; min-width:0;`
**`.gm-name`**: `font-size:14.5px; font-weight:600; color:#1d1f2b;`
**`.gm-sub`**: `font-size:12px; color:#9094a6; margin-top:1px;`
**`.gm-sub.free`**: `color:#22C55E; font-weight:600;` (applied when `m.s==='free'`)
**`.f-dot`** (shared): `width:13px; height:13px; border-radius:50%; flex-shrink:0;` variants: `.free{background:#22C55E}`, `.busy{background:#ffcc33}`, `.offline{background:#c2c6d6}`.

### Heatmap card
**`.hm-card`**: `background:#fff; border-radius:18px; padding:15px; box-shadow:0 4px 16px rgba(91,97,232,0.06);`
**`.hm-best`**: `font-size:13px; font-weight:700; color:#5b61e8; margin-bottom:12px;`
**`.hm-grid`**: `display:grid; grid-template-columns:32px repeat(4,1fr); gap:5px; align-items:center;`
**`.hm-head`** (column headers): `font-size:9px; font-weight:700; color:#9094a6; text-align:center; letter-spacing:0.3px;` (text already uppercased in JS: `c.toUpperCase()` → MORN AFT EVE NIGHT)
**`.hm-day`** (row label): `font-size:11px; font-weight:700; color:#1d1f2b;`
**`.hm-cell`**: `height:28px; border-radius:8px; display:flex; align-items:center; justify-content:center; font-size:11px; color:#fff;`
- `.hm-0  { background:#EEF0FB; }`
- `.hm-some { background:rgba(91,97,232,0.42); }`
- `.hm-all { background:rgba(91,97,232,0.95); box-shadow:0 0 0 2px rgba(91,97,232,0.25); }` (the "everyone free" cells; contain a ★)
**`.hm-legend`**: `display:flex; gap:14px; justify-content:center; margin-top:12px;`
**`.hm-leg`**: `display:flex; align-items:center; gap:6px; font-size:11px; font-weight:600; color:#9094a6;`
**`.hm-leg .sw`**: `width:12px; height:12px; border-radius:4px;` (3 swatches: `#EEF0FB`, `rgba(91,97,232,0.42)`, `rgba(91,97,232,0.95)`; third label is "★ Everyone")

### Events
**`.propose-btn`**: `width:100%; background:linear-gradient(140deg, #7c83f0, #6a6fe8); border:none; color:#fff; border-radius:16px; padding:15px; font-size:15px; font-weight:700; cursor:pointer; font-family:inherit; margin-bottom:12px; box-shadow:0 10px 24px rgba(106,111,232,0.3); transition:transform 0.15s;` `:active{transform:scale(0.98);}`
**`.ev-card`**: `background:#fff; border-radius:20px; padding:16px; margin-bottom:10px; box-shadow:0 4px 16px rgba(91,97,232,0.06);`
**`.ev-top`**: `display:flex; align-items:center; gap:12px; margin-bottom:12px;`
**`.ev-icon`**: `width:44px; height:44px; border-radius:14px; background:rgba(91,97,232,0.1); display:flex; align-items:center; justify-content:center; font-size:22px; flex-shrink:0;`
**`.ev-title`**: `font-size:16px; font-weight:700; color:#1d1f2b;`
**`.ev-meta`**: `font-size:12.5px; color:#9094a6; margin-top:2px;` (text: `"📍 {loc} · 🕑 {time}"`)
**`.ev-roster`** (count strip): `font-size:12.5px; font-weight:700; margin:2px 2px 11px; color:#9094a6;`
- `.cnt-go { color:#22C55E; }`  `.cnt-mb { color:#c98a00; }`  `.cnt-no { color:#9094a6; }`
- (NB: `.ev-roster` selector exists twice in CSS — line 92 with `font-weight:700` and the role described; both identical-intent. Use the values here.)

**`.rsvp`**: `display:flex; gap:8px;`
**`.rsvp-btn`** (base): `flex:1; border:1.5px solid #e3e5ee; background:#fff; border-radius:12px; padding:10px 4px; font-size:13.5px; font-weight:700; color:#9094a6; cursor:pointer; font-family:inherit; transition:all 0.15s;` `:active{transform:scale(0.95);}`
- `.rsvp-btn.going` (ALWAYS, not just selected): `background:#5b61e8; border-color:#5b61e8; color:#fff;` (the Going button is permanently purple-filled)
- `.rsvp-btn.going.sel` (when YOU chose going): adds `box-shadow:0 0 0 2.5px rgba(91,97,232,0.3);`
- `.rsvp-btn.maybe.sel`: `background:#ffcc33 (var(--busy)); border-color:#ffcc33; color:#5b4b00;`
- `.rsvp-btn.cant.sel`: `background:#ff5a5a; border-color:#ff5a5a; color:#fff;`
- Unselected maybe/cant keep base look (white, gray text, `#e3e5ee` border).

**`.ev-names`**: `margin-top:12px; display:flex; flex-direction:column; gap:7px;`
**`.evn-row`**: `display:flex; align-items:center; gap:9px;`
**`.evn-tag`**: `font-size:10.5px; font-weight:700; padding:3px 0; border-radius:7px; flex-shrink:0; width:52px; text-align:center;`
- `.evn-tag.go { color:#22C55E; background:rgba(34,197,94,0.14); }`
- `.evn-tag.mb { color:#c98a00; background:rgba(255,204,51,0.2); }`
- `.evn-tag.no { color:#9094a6; background:#f0f1f6; }`
**`.evn-list`**: `font-size:13px; color:#1d1f2b; font-weight:500; min-width:0;`
**`.evn-list.empty`**: `color:#9094a6; font-weight:400;` (when text === "—")

**Empty-events state** (`#wsEvents` when no events): inline `<div class="empty-plans" style="text-align:center;color:#9094a6;font-size:13px;padding:6px 0">No events yet — propose one</div>`

### Bottom nav (`nav.js`)
**`.nav`**: `position:absolute; bottom:0; left:0; right:0; height:92px; background:rgba(255,255,255,0.92); backdrop-filter:blur(20px); -webkit-backdrop-filter:blur(20px); border-top:1px solid rgba(0,0,0,0.04); display:flex; justify-content:space-around; align-items:flex-start; padding:14px 12px 0; z-index:10;`
**`.nav-item`**: `display:flex; flex-direction:column; align-items:center; gap:5px; color:#9094a6; font-size:10.5px; font-weight:600; cursor:pointer; flex:1; transition:color 0.2s; text-decoration:none;`
**`.nav-item svg`**: `width:24px; height:24px;`
**`.nav-item.active`**: `color:#5b61e8;`
**`.nav-item .nav-dot`**: `width:5px; height:5px; border-radius:50%; background:transparent; margin-top:1px;` `.active .nav-dot { background:#5b61e8; }`
- Tabs/order (from nav.js): **Home · Circles · Plans · Friends** (4 tabs). `Circles` = `groups.html` is the **active** tab here → its label/icon get `#5b61e8` + filled dot, stroke-width `2.2` (inactive `2`). Icons are inline SVG paths in nav.js ICONS map (`groups` = four rounded rects forming a 2×2 grid).

> The HTML once had 5 tabs (Routines/Pings); nav.js now renders **4**. CLAUDE.md still describes 5 — defer to nav.js (4) for parity with this build.

---

## 4. ANIMATIONS (@keyframes + per-element usage)

### `@keyframes rise` (the only keyframe; styles.css:239)
```
@keyframes rise { to { opacity:1; transform:translateY(0); } }
```
Implicit start frame = the element's `.anim` base state.

**`.anim`** base: `opacity:0; transform:translateY(12px); animation:rise 0.5s forwards;`
- duration **500ms**, timing-function **default `ease`** (none specified → CSS `ease` = `cubic-bezier(0.25,0.1,0.25,1)`), delay per-element via inline style, `fill-mode:forwards`, iteration 1.

**Elements using `.anim` on this screen + stagger delays:**
| Element | `animation-delay` |
|---|---|
| `.section-label.anim` "YOUR GROUPS" | `0.05s` (50ms) |
| `.group-card.anim` (idx 0) | `0.12s` (120ms) |
| `.group-card.anim` (idx 1) | `0.16s` (160ms) |
| `.group-card.anim` (idx 2) | `0.20s` (200ms) |
| `.group-card.anim` (idx n) | `(0.12 + n*0.04)s` |

So each card enters 40ms after the previous, starting 120ms after mount. Formula from JS: `animation-delay:${0.12 + idx * 0.04}s`.

> Cards added later via `createGroup()` → `renderGroups()` re-render the whole list, so ALL cards replay their rise on creation (the new innerHTML reattaches `.anim`). Match this: when the groups array changes, the FlatList items should re-mount with the entrance.

### `rise` reused for sort-menu (NOT on this screen)
`.sort-menu.open { animation:rise 0.18s forwards; }` — sort chip is a Home feature, not present in groups.html. Ignore.

### Workspace content does NOT animate-in
`.ws-content` children have no `.anim` class → they appear instantly when the workspace slides in. Only the **slide** (transition, §5) animates. Don't add stagger inside the workspace.

---

## 5. TRANSITIONS (every element)

| Element | property | duration | timing-function | delay |
|---|---|---|---|---|
| `.create-group-btn` | transform | 0.15s | (default `ease`) | 0 |
| `.group-card` | transform | 0.15s | ease | 0 |
| `.ws` | **transform (translateX)** | **0.34s** | **cubic-bezier(0.32,0.72,0,1)** | 0 |
| `.ws-back` | transform | 0.15s | ease | 0 |
| `.gear`/`.bell` | transform | 0.2s | ease | 0 |
| `.propose-btn` | transform | 0.15s | ease | 0 |
| `.rsvp-btn` | **all** | 0.15s | ease | 0 |
| `.cg-add` | background, color | 0.2s | ease | 0 |
| `.pe-slot` | border-color, background | 0.15s | ease | 0 |
| `.nav-item` | color | 0.2s | ease | 0 |
| `.sheet-scrim` | opacity | **0.32s** | **ease** | 0 |
| `.sheet` | **transform (translateY)** | **0.4s** | **cubic-bezier(0.32,0.72,0,1)** | 0 |
| `.notif-scrim` | opacity | 0.25s | ease | 0 |
| `.notif-card` | transform, opacity | 0.26s | cubic-bezier(0.32,0.72,0,1) / 0.26s | 0 |
| `.friend` (base, unused here) | transform | 0.18s | ease | 0 |
| `.toggle` / `.toggle::after` (base, unused here) | background 0.3s ease / transform 0.3s cubic-bezier(0.4,1.3,0.5,1) | — | — |

**Key transitions for this screen:**

1. **Workspace slide** (`.ws`): off-screen `translateX(100%)` → `translateX(0)` on `.open`. **340ms, `cubic-bezier(0.32,0.72,0,1)`** (iOS-style decel). Reverse on close (remove `.open`).
2. **Sheet slide** (`.sheet`, both cgSheet & peSheet): `translateY(110%)` → `translateY(0)`. **400ms, `cubic-bezier(0.32,0.72,0,1)`**. Base `.sheet`: `border-radius:32px 32px 46px 46px; padding:8px 22px 30px; max-height:90%; overflow-y:auto; box-shadow:0 -20px 50px rgba(0,0,0,0.2); z-index:41; background:#eef0fb;`
3. **Scrim fade** (`.sheet-scrim`): `opacity 0→1`, **320ms ease**. Base: `position:absolute; inset:0; background:rgba(20,18,40,0.42); border-radius:46px; pointer-events none→auto on open; z-index:40.`
4. **RSVP button restyle** (`.rsvp-btn transition:all 0.15s`): when `.sel`/class changes, bg/border/color/shadow crossfade over 150ms.
5. **`.cg-add` Add→Added** (background+color 200ms): `#5b61e8`/`#fff` ↔ `#e9ecf5`/`#22C55E` (green check text). Note this is the only place green appears on a non-availability control — it's an "added/confirmed" check, allowed.
6. **`.pe-slot` select** (border-color+background 150ms): `rgba(91,97,232,0.09)` bg + transparent 1.5px border → `.sel` `rgba(91,97,232,0.16)` bg + `#5b61e8` border.

`.sheet-handle`: `width:40px; height:5px; border-radius:3px; background:#d3d6e6; margin:8px auto 16px;` (no animation; static grab handle).

---

## 6. JS INTERACTIONS (handlers, state, timing constants)

> **No timers, intervals, countdowns, toasts, or setTimeout anywhere in groups.html.** Times like "free for 15 min" / "Today · 4:00 PM" are **static strings** in `groups-data.js` (`m.st`, `e.time`) — there is no live tick. (Contrast Home screen which does countdown.) So there are NO interval constants to port here. The "countdown" mentioned in the global product spec lives on Home; Circles shows static status text.

### State
- `GROUPS = window.PLING_GROUPS` (mutable object keyed by id: `gym`, `study`, `roomies`, plus runtime `g<n>`).
- `nextEventId = 100` (monotonic; used for BOTH new group ids `'g'+id` AND new event ids — same counter, post-increment).
- `curGroup = null` (id of open workspace).
- `peEmoji = '🏀'` (selected propose-event emoji).
- `DIR` = 6-entry friend directory for the create-group picker: HY Helen Yan, NL Nik Lako, AG Ansh Gupta, SC Shashank Chanomulu, JE Jeffery Epstein, TW Tara Whitfield.

### Dashboard render — `renderGroups()`
- Iterates `Object.keys(GROUPS)` with index `idx`.
- `activeCount = members.filter(m => m.s==='free').length`.
- Badge: if `activeCount>0` → `.gc-active` "`{activeCount} active now`"; else `.gc-active.idle` "Idle".
- Faces: `avatarsHtml(members.map(m=>m.i), 4)` — show first **4** initials as `.avatar`; if `members.length>4` append `.more` "`+{length-4}`".
- Inline `animation-delay: 0.12 + idx*0.04 s`.
- `onclick="openWorkspace('{id}')"`.

### `avatarsHtml(list, max)`
`shown = list.slice(0,max)` → N `.avatar` divs; if `list.length>max` append `.more` `+{list.length-max}`.

### Open/close workspace
- `openWorkspace(id)`: set `curGroup=id`, `renderWorkspace()`, add `.open` to `#wsView`. **No timing constant** — pure class toggle; the 340ms slide is the CSS transition.
- `closeWorkspace()`: remove `.open` from `#wsView`. (curGroup stays set; harmless.)

### `renderWorkspace()`
- `#wsTitle` = `g.name`. `#wsSub` = `"{members.length} members · {freeNow} free now"` (freeNow = count `s==='free'`).
- `#wsRoster` = members → `.gm-row` (avatar initials, name, `.gm-sub` with `.free` class iff `m.s==='free'`, text `m.st`; `.f-dot.{m.s}`).
- `#wsBest` = `g.best`.
- `#wsHeat` = `renderHeat(g.heat, members.length)`.
- `renderEvents()`.

### `renderHeat(heat, total)`
- `days=['Mon'..'Sun']`, `cols=['Morn','Aft','Eve','Night']`.
- Builds `.hm-grid`: leading empty `<div>` then 4 `.hm-head` (`c.toUpperCase()`).
- For each of 7 rows: `.hm-day` label + 4 cells. Cell value `v=heat[r][c]`.
  - class: `v===0 → 'hm-0'`, else `v>=total → 'hm-all'`, else `'hm-some'`.
  - content: `★` iff `v>=total`, else empty.
- `total` = current member count → "everyone free" cells (★) recompute if membership changes. New groups start all-zero heat → all `hm-0`.

### `renderEvents()`
- If `!g.events.length`: render `.empty-plans` "No events yet — propose one".
- `nameOf(i)`: find member by initials → first name (`n.split(' ')[0]`); fallback to initials.
- `namesFor(arr, mine)`: map ids→first names; if `mine` push `'You'`; join with `', '`; empty → `'—'`.
- Per event:
  - `going = e.going.length + (e.me==='going'?1:0)` (same for maybe/cant) — **your own RSVP is counted into the totals AND your name appears via the `mine` flag.**
  - `sel(c)` adds `' sel'` to the button whose choice === `e.me`.
  - Roster strip: `{going} going · {maybe} maybe · {cant} can't` (colored spans).
  - 3 RSVP buttons; the "going" button always has `.going` class (permanent purple), plus `.sel` if chosen.
  - 3 `.evn-row` name lists: Going(`e.going`, mine=me==='going'), Maybe, Can't. `.evn-list.empty` when text === '—'.

### `rsvp(eventId, choice)`
- Find event; **toggle**: `e.me = (e.me===choice) ? null : choice;` (re-tapping the active choice clears it).
- `renderEvents()` re-renders that group's events (full innerHTML rebuild). The `.rsvp-btn transition:all 0.15s` makes the new selected styles crossfade.

### Create-group sheet
- `openCreate()`: clear `#cgName`/`#cgSearch`, `renderCgFriends()`, add `.open` to `#cgScrim` + `#cgSheet`, set `#cgSheet.scrollTop=0`.
- `closeCreate()`: remove `.open` from both.
- `renderCgFriends()`: `DIR` → `.cg-frow` (data-i, data-name; avatar, `.nm` name, `.cg-add` "Add").
- `toggleCg(btn)`: `on=btn.classList.toggle('added')`; text → `on ? 'Added ✓' : 'Add'`.
- `filterCg()` (on `#cgSearch` input): lowercase trimmed query; each `.cg-frow` `style.display = name.includes(q) ? '' : 'none'`. (Substring, case-insensitive; instant, no debounce.)
- `createGroup()`:
  - `name = #cgName.value.trim() || 'New Group'`.
  - `picked` = rows whose `.cg-add` has class `added` → `{i, n}`.
  - `id = 'g' + (nextEventId++)` (so first new group = `g100`, and `nextEventId` becomes 101).
  - New group object: `emoji:'✨'`, members = picked mapped to `{i, n, s:'offline', st:'no status yet'}`, `best:'✨ Sync calendars to see best times'`, `heat = 7×4 zeros`, `events:[]`.
  - `renderGroups()` (replays all card entrances), `closeCreate()`.

### Propose-event sheet
- `findBestSlots(g)`: scan heat; for r in 0..6, c in 0..3: if `g.heat[r][c] >= total && total>0` push `"{day} {col}"` where cols use **lowercase long names** `['morning','afternoon','evening','night']`. Return first **6**.
- `renderBestSlots()`: into `#peBest`. If slots → `.pe-slot` buttons (`onclick="pickSlot(this,'{s}')"`). Else `.pe-best-empty` "No fully-free blocks yet — type a time below."
- `pickSlot(el,label)`: clear `.sel` from all `.pe-slot`, add to clicked, set `#peTime.value=label`.
- `openPropose()`: clear `#peName`/`#peLoc`/`#peTime`, `renderBestSlots()`, add `.open` to `#peScrim`+`#peSheet`, scrollTop=0.
- `closePropose()`: remove `.open` from both.
- `pickPe(el,e)`: clear `.sel` from all `.pe-emoji`, add to clicked, set `peEmoji=e`. (Default selected = 🏀, the first emoji has `.sel` in markup.)
- `createEvent()`:
  - `g.events.unshift({ id: nextEventId++, emoji:peEmoji, title: #peName||'New event', loc: #peLoc||'TBD', time: #peTime||'TBD', going:[], maybe:[], cant:[], me:'going' })` — **proposer auto-RSVPs Going.**
  - `renderEvents()`, `closePropose()`.
  - (Note `nextEventId` shared with group ids — proposing after creating a group continues the counter.)

### Notifications (notif.js, shared)
- Bell click → `open()`: add `.open` to `#notifScrim`+`#notifCard`. Scrim click → `close()`. "Mark all read" → `NOTIFS.length=0; render()` (badge hides, shows "All caught up 🎉").
- Badge text = `NOTIFS.length` (3 seeded). No timers.

> **No `setTimeout`, `setInterval`, segmented-control de-anim trick, knob math, or countdown formatting on this screen.** (Those belong to Home's slider/timer.) If your shared component library carries them, they're simply unused here.

---

## 7. SEED DATA (groups-data.js) — render exactly

```
gym  "Lifting Monkeys" 🏋️  best:"✨ Best: weekday evenings & Sat afternoon"
  NL Nik Lako          free  "free · RPAC Gym"
  AG Ansh Gupta        busy  "in class · until 3:30"
  SC Shashank Chanomulu free "free for 15 min"
  heat: [[0,0,2,1],[0,1,3,0],[0,0,1,2],[0,0,3,3],[0,0,3,1],[1,2,3,0],[0,0,3,0]]   (total 3 → ★ where v>=3)
  events:[{id:1 🏀 "Pickup at RPAC" loc:"RPAC Gym" time:"Today · 4:00 PM" going:[NL] maybe:[SC] cant:[] me:null}]
  → dashboard badge "2 active now" (NL,SC free)

study "Study Squad" 📚  best:"✨ Best: Tue & Thu afternoons"
  HY Helen Yan         free  "free · Thompson Library"
  SC Shashank Chanomulu free "free for 15 min"
  JE Jeffery Epstein   busy  "studying · Hagerty"
  AG Ansh Gupta        busy  "in class"
  heat: [[0,1,0,0],[1,4,1,0],[0,1,0,0],[1,4,2,0],[0,2,1,0],[0,0,1,0],[0,3,2,0]]  (total 4 → ★ at Tue-Aft & Thu-Aft = the 4s)
  events:[{id:3 📚 "Midterm cram session" loc:"Thompson Library" time:"Thu · 2:00 PM" going:[HY,SC] maybe:[JE] cant:[] me:null}]
  → badge "2 active now"

roomies "Roommates" 🏠  best:"✨ Best: weeknights"
  TW Tara Whitfield    offline "offline"
  AG Ansh Gupta        busy    "in class"
  heat: [[0,0,2,2],[0,0,1,2],[0,0,2,1],[0,0,2,2],[0,0,1,1],[1,1,2,2],[1,1,2,1]]  (total 2 → ★ where v>=2)
  events:[{id:2 🍜 "Grocery + dinner" loc:"Kroger" time:"Sun · 6:00 PM" going:[TW] maybe:[] cant:[AG] me:null}]
  → badge "Idle" (0 free)
```
All 3 groups have ≤4 members so no `.more` "+N" appears in dashboard faces with the seed data; the `.more` path only triggers for groups with >4 members.

---

## 8. RN PORT NOTES (Reanimated 4 / Expo / expo-router recipes)

### Easing equivalents
- `cubic-bezier(0.32,0.72,0,1)` → `Easing.bezier(0.32, 0.72, 0, 1)`. Used by: workspace slide, both sheets, notif card.
- CSS default `ease` → `Easing.bezier(0.25, 0.1, 0.25, 1)` (matches `Easing.ease` ≈; use the explicit bezier to be exact). Used by scrim fade, all `transform:scale` actives, nav color, rsvp/cg-add/pe-slot, `.anim` rise.

### Entrance (`.anim` rise) — staggered cards
```ts
// per card index i (and 0.05s for the YOUR GROUPS label)
const delay = 120 + i * 40;           // ms; label uses 50
const op = useSharedValue(0); const ty = useSharedValue(12);
useEffect(() => {
  op.value = withDelay(delay, withTiming(1, { duration: 500, easing: Easing.bezier(0.25,0.1,0.25,1) }));
  ty.value = withDelay(delay, withTiming(0, { duration: 500, easing: Easing.bezier(0.25,0.1,0.25,1) }));
}, []);
// style: { opacity: op, transform: [{ translateY: ty }] }
```
Or Reanimated layout animations: `FadeInDown.duration(500).delay(120 + i*40)` (FadeInDown's default offset is larger than 12px — override with `.withInitialValues({ transform:[{translateY:12}] })` to match exactly). **Gotcha:** when `createGroup()` adds a card, the whole list re-renders and replays. With a FlatList, key items by group id and let new items mount with the entering animation; existing items should NOT replay unless you intentionally re-key (the HTML DOES replay all — to match, re-key the whole list on group-set change, or accept only-new-replays as a near-imperceptible diff). The label "YOUR GROUPS" only animates once on mount.

### Workspace (`.ws`) — full-screen slide-over
Best modeled as an expo-router screen OR an absolutely-positioned overlay inside the Circles screen. The HTML uses an in-place overlay (`position:absolute; inset:0; z-index:30`) with `translateX`.
```ts
const x = useSharedValue(SCREEN_W);          // start off right edge
const open = () => x.value = withTiming(0,        { duration: 340, easing: Easing.bezier(0.32,0.72,0,1) });
const close = () => x.value = withTiming(SCREEN_W,{ duration: 340, easing: Easing.bezier(0.32,0.72,0,1) });
// style: { transform: [{ translateX: x }] }
```
- Use `translateX(100%)` semantics → translate by the **screen width** (not 390 hardcoded). The `.ws` covers the nav (its z:30 > nav z:10), so the nav is hidden while open — replicate by NOT rendering the tab bar inside the workspace, or letting the overlay sit above it.
- If you make it an expo-router stack screen instead, set a custom `cardStyleInterpolator`/transition with `duration:340` and the same bezier so the system push matches; otherwise the default iOS push (≈350ms, different curve) will look subtly off.
- `.ws-content` children have **no entrance** — render statically; do not add `FadeIn` inside the workspace.

### Bottom sheets (`.sheet` + `.sheet-scrim`) — create-group & propose-event
Two sheets; only one open at a time. They slide from bottom over everything (z:41), above the workspace.
```ts
// sheet: translateY from 110% of sheet height → 0
const ty = useSharedValue(SHEET_H * 1.1);
const op = useSharedValue(0); // scrim
function present() {
  op.value = withTiming(1, { duration: 320, easing: Easing.bezier(0.25,0.1,0.25,1) });          // scrim 320ms ease
  ty.value = withTiming(0, { duration: 400, easing: Easing.bezier(0.32,0.72,0,1) });             // sheet 400ms
}
function dismiss() {
  op.value = withTiming(0, { duration: 320, easing: Easing.bezier(0.25,0.1,0.25,1) });
  ty.value = withTiming(SHEET_H * 1.1, { duration: 400, easing: Easing.bezier(0.32,0.72,0,1) });
}
```
- **Don't use `react-native` `Modal`'s built-in `animationType="slide"`** — its timing (≈300ms, platform curve) won't match 400ms + this bezier. Use a custom absolute overlay + Reanimated, or `@gorhom/bottom-sheet` with `animationConfigs = { duration: 400, easing: Easing.bezier(0.32,0.72,0,1) }` and a separate scrim opacity at 320ms.
- Sheet visuals: `borderTopLeftRadius:32, borderTopRightRadius:32` (bottom corners 46 only matter inside the bezel clip — on device the sheet bottom is off-screen, use 0). `backgroundColor:'#eef0fb'`, `paddingTop:8, paddingHorizontal:22, paddingBottom:30`, `maxHeight:'90%'`, internal `ScrollView` (hidden scrollbar via `showsVerticalScrollIndicator={false}`), `shadow` upward (`shadowOffset:{0,-20}, shadowRadius:50, shadowOpacity ~0.2`).
- Scrim: `rgba(20,18,40,0.42)`, `pointerEvents` off when closed (Reanimated: gate with `pointerEvents` derived from open state). Tap scrim → dismiss.
- On present, reset scroll to top and clear inputs (matches `openCreate`/`openPropose`).

### Active-press scale (`:active { transform:scale(...) }`)
Wrap tappables in `Pressable` and animate scale on `onPressIn/onPressOut` with `withTiming(target, {duration:150})` (or 200 for `.gear`). Targets: FAB 0.98, group-card 0.99, ws-back 0.92, gear 0.92, propose-btn 0.98, rsvp-btn 0.95, sheet-cta 0.98 (`.sheet-pling` base 0.98). Reanimated 4: a `useAnimatedStyle` scale shared value toggled in press handlers; or `react-native-gesture-handler` + `Pressable`'s `style` callback with a spring is acceptable but the HTML uses a flat 150ms ease, so prefer `withTiming(.., {duration:150, easing:Easing.ease})`.

### RSVP toggle restyle (`transition:all 0.15s`)
Drive button bg/border/text color with `withTiming(.., {duration:150})` on a 0→1 progress per state, interpolating colors with `interpolateColor`. Because "Going" is permanently purple and only gains a 2.5px ring when selected, model selection ring as an animated `shadow`/`outline` (RN has no box-shadow spread → use a wrapping bordered View or `react-native-shadow-2`; simplest: an absolutely-positioned 2.5px-inset border View that fades in). Maybe/Can't selected states swap to yellow `#ffcc33`(text `#5b4b00`) / red `#ff5a5a`(text `#fff`).

### Heatmap grid (`.hm-grid`)
CSS grid `32px repeat(4,1fr)` gap 5px. RN has no grid — build with flex rows:
- Header row: a 32px spacer + 4 flex:1 cells (MORN/AFT/EVE/NIGHT, `.hm-head`).
- 7 data rows: 32px `.hm-day` label + 4 flex:1 `.hm-cell` (height 28, radius 8, gap 5 via `marginRight`/`gap` on the row, `alignItems:'center'`).
- Cell bg by class: `#EEF0FB` / `rgba(91,97,232,0.42)` / `rgba(91,97,232,0.95)`. `hm-all` adds a 2px outer ring `rgba(91,97,232,0.25)` → emulate with `borderWidth:2, borderColor:'rgba(91,97,232,0.25)'` (note CSS box-shadow ring sits OUTSIDE the box; a border sits inside and shrinks content 2px — to be exact, wrap the cell in a 2px-padded ring View, or accept the inside-border approximation). ★ centered, white, 11px.
- Use `gap` (RN 0.71+) on rows/columns to match the 5px grid gap cleanly.

### Overlapping avatar faces (`.gc-faces`)
`marginLeft:-8` on each avatar after the first; first `marginLeft:0`; each `borderWidth:2, borderColor:'#fff'`; 30×30 circle, gradient bg (use `expo-linear-gradient` 140deg → start `{x:0,y:0}` end approx `{x:1,y:1}`; exact 140° vector: `start:{x:0.0,y:0.17}, end:{x:1.0,y:0.83}` for a 140° from-top diagonal, or simpler `{x:0,y:0}→{x:1,y:1}` which reads identically at this size). `.more` is `#eceef6` bg, gray text, same ring.

### Gradients (expo-linear-gradient)
- Avatar/`.sheet-cta`/`.propose-btn`: `linear-gradient(140deg, #7c83f0, #6a6fe8)` → `colors={['#7c83f0','#6a6fe8']}` with a 140° vector. 140° in CSS = direction pointing 140° clockwise from 12 o'clock → maps to `start:{x:0.12, y:0}, end:{x:0.88, y:1}` approximately; for these short buttons `start:{x:0,y:0} end:{x:1,y:1}` is visually indistinguishable.
- `.app-name` gradient `120deg, #5b61e8, #8a6ff0` is Home only (not used; page uses solid `.page-title`).

### Bottom nav (`.nav`)
`height:92`, `rgba(255,255,255,0.92)` with `backdrop-filter:blur(20px)` → use `expo-blur` `<BlurView intensity≈20 tint="light">` with a translucent white overlay, `borderTopWidth:1, borderTopColor:'rgba(0,0,0,0.04)'`, `paddingTop:14, paddingHorizontal:12`, items `justify-content:space-around align-items:flex-start`. Active tab "Circles" → `#5b61e8` color, stroke-width 2.2 on its SVG, filled 5px dot; inactive `#9094a6`, stroke 2, transparent dot. Icons via `react-native-svg` from nav.js paths. With expo-router this is the `Tabs` bar — supply a custom `tabBarBackground={() => <BlurView .../>}` and `tabBarStyle={{ height:92, ... }}`.
**Gotcha (sticky footer):** the FAB sits at `bottom:100px` (z:20) which clears the 92px nav + ~8px gap. In RN, place the FAB absolutely with `bottom: 100 + insets.bottom` is NOT what HTML does — HTML uses a fixed 100px from the screen bottom. Keep it at a constant offset above the tab bar; the `.bottom-pad` height:150 in the scroll content reserves space so the last card clears both FAB and nav. Replicate that 150px scroll padding.

### Status bar / home indicator
Use `expo-status-bar` (dark content) and the OS home indicator; drop the mock `15:28` SVGs and `.home-bar` on real devices. If keeping a bezel preview, hardcode them.

### Notifications dropdown (notif.js)
Bell in header-right opens `.notif-card` (top:62 right/left:16) with `transform: translateY(-12) scale(0.96) opacity 0 → translateY(0) scale(1) opacity 1`, **260ms `cubic-bezier(0.32,0.72,0,1)`**, transform-origin top-right; scrim 250ms ease `rgba(20,18,40,0.32)`. Badge "3". Reanimated: combine translateY + scale + opacity in one `withTiming(.., {duration:260, easing:Easing.bezier(0.32,0.72,0,1)})`; set `transformOrigin` is unavailable in RN — fake top-right origin by translating during scale, or accept center-origin (subtle).

---

## 9. Naming
"Pling"/"Circles" strings: page title is "Circles"; nav label "Circles"; tab key still `groups`/`groups.html`. Per CLAUDE.md keep the product name in one constant; don't hardcode "Pling" in component names.
