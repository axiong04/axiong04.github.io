# 00 — Foundation: Global System Every Screen Inherits

Pixel-and-timing-exact spec for the shared chrome, tokens, and shared components that
every Pling screen builds on. Source of truth:
- `/Users/wd/Documents/GitHub/pling_v0/styles.css`
- `/Users/wd/Documents/GitHub/pling_v0/nav.js`
- `/Users/wd/Documents/GitHub/pling_v0/notif.js`
- `/Users/wd/Documents/GitHub/pling_v0/profile.js`

All numbers below are quoted verbatim from those files. Where the web uses a feature RN lacks
(CSS gradient text clip, `backdrop-filter`, `::after` pseudo, `::-webkit-scrollbar`), the RN
recipe is given explicitly.

---

## 0. DESIGN TOKENS (`:root`) — exact values

| Token | Value | Used for |
|---|---|---|
| `--bg-page` | `#0a0a0f` | body / outside-phone backdrop (web only) |
| `--app-bg` | `#eef0fb` | screen background, sheet bg, notif-card bg |
| `--card-white` | `#ffffff` | floating cards, gear, friend rows |
| `--grad-start` | `#7c83f0` | avatar/sheet/pling gradient start |
| `--grad-end` | `#6a6fe8` | avatar/sheet/pling gradient end |
| `--accent` | `#5b61e8` | active nav, sort chip, links, notif btn |
| `--free` / `--color-free` | `#22C55E` | green free dot, timer, toggle.on |
| `--busy` | `#ffcc33` | yellow away/in-class dot |
| `--offline` | `#c2c6d6` | gray offline dot, toggle off track, sched bar default |
| `--text-dark` | `#1d1f2b` | primary text, home bar |
| `--text-gray` | `#9094a6` | secondary text, labels, inactive nav |
| `--shadow` | `rgba(91, 97, 232, 0.12)` | gear shadow |

> NOTE: a few rgba shadows hardcode `52,199,89` (the *old* green `#34C759`) instead of the
> token green `#22C55E` (`34,197,94`). The dot fill uses the token (`#22C55E`); the timer/tag
> **backgrounds** use `rgba(52,199,89,0.1)` / `0.12`. Reproduce both exactly — do not unify them.

Global resets: `* { margin:0; padding:0; box-sizing:border-box; -webkit-font-smoothing:antialiased }`.
RN already has zero default margins/border-box-like layout; `antialiased` ≈ default RN text rendering.

Font stack: `'SF Pro Display', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`.
On iOS RN the system font is San Francisco — use default (`undefined` fontFamily) or `System`.
Font weights used across the system: `500, 600, 700, 800`. (RN: map `800` → `'800'`.)

---

## 1. DEVICE FRAME — `.phone` / `.screen` / `.notch` / `.home-bar`

These exist only to fake an iPhone in a browser. **In the real RN app the OS provides the frame;
do NOT render `.phone`, `.notch`, `.status-bar`, or `.home-bar`.** They are documented so the
inner geometry (radii, safe areas) is understood.

### `.phone` (web-only outer shell)
- `position: relative; width: 390px; height: 844px` (iPhone logical size — this is the design viewport).
- `background:#c4cad8; border-radius:58px; padding:12px;`
- `box-shadow: 0 0 0 2px #aeb4c6, 0 40px 80px rgba(0,0,0,0.6);`

### `.screen` (THIS is the RN root canvas)
- `position:relative; width:100%; height:100%;`
- `background: var(--app-bg)` = `#eef0fb`
- `border-radius:46px; overflow:hidden;`
- `display:flex; flex-direction:column;`
- **RN root**: a `flex:1` View, `backgroundColor:'#eef0fb'`, `flexDirection:'column'`.
  The `46px` radius is the device corner; ignore in RN (full-screen). All absolute children
  that reference `border-radius:46px` (scrims, nav corners) only need it because they sit inside
  this rounded clip — in RN they fill the safe-area screen with square corners.

### `.status-bar` (web-only) — `padding:16px 30px 4px; font-size:14px; weight:600; color:#1d1f2b;`
Replace with the real iOS status bar (use `react-native-safe-area-context` top inset).

### `.notch` / `.home-bar` — web-only chrome, skip in RN.
(`.home-bar`: `width:134px; height:5px; background:#1d1f2b; border-radius:3px; opacity:0.85`.)

---

## 2. `.header` — top bar (app name / page title + right cluster)

```
.header {
  display:flex; justify-content:space-between; align-items:center;
  padding:14px 26px 10px;   /* top 14, sides 26, bottom 10 */
  flex-shrink:0;
}
```
- RN: `View { flexDirection:'row', justifyContent:'space-between', alignItems:'center',
  paddingTop:14, paddingHorizontal:26, paddingBottom:10 }`. Place BELOW the safe-area top inset.

### `.app-name` (home logo, gradient text)
- `font-size:30px; font-weight:800; letter-spacing:-0.5px;`
- `background: linear-gradient(120deg, var(--accent), #8a6ff0)` clipped to text
  (`-webkit-background-clip:text; -webkit-text-fill-color:transparent`).
- `.app-name .bang { -webkit-text-fill-color:#8a6ff0 }` — the trailing "!" is solid `#8a6ff0`.
- **RN port**: there is no native gradient-on-text. Use `@react-native-masked-view/masked-view`
  wrapping a `expo-linear-gradient` (`colors:['#5b61e8','#8a6ff0']`, `start:{x:0,y:0}`,
  `end:{x:1,y:0}` ≈ 120deg left→right-ish), masked by a `<Text>`. Simpler acceptable fallback:
  flat `#5b61e8` text with the `!` in `#8a6ff0`. Keep the name in ONE config constant (CLAUDE.md
  rename rule).

### `.page-title` (Friends/Plans/etc. — non-gradient variant)
- `font-size:28px; font-weight:800; letter-spacing:-0.5px; color:#1d1f2b;`

### `.header-right` (right cluster: bell etc.)
- `display:flex; align-items:center; gap:10px; flex-shrink:0;`
- RN: `flexDirection:'row', alignItems:'center', columnGap:10`.

### `.gear` (settings button — and the base class for `.bell`)
- `width:42px; height:42px; border-radius:14px;`
- `background:#fff;`
- `display:flex; center/center;`
- `box-shadow: 0 4px 14px var(--shadow)` = `0 4px 14px rgba(91,97,232,0.12)`
- `transition: transform 0.2s;` → `.gear:active { transform: scale(0.92) }`
- RN: 42×42, `borderRadius:14`, white, shadow `{shadowColor:'#5b61e8', shadowOpacity:0.12,
  shadowRadius:14, shadowOffset:{width:0,height:4}}` (+ `elevation:4` Android). Press scale 0.92
  via `Pressable` + Reanimated `withTiming(0.92,{duration:200})`.

---

## 3. `.content` — scroll body

```
.content { flex:1; overflow-y:auto; padding:6px 22px 0; }
.content::-webkit-scrollbar { display:none; }
```
- `flex:1`, vertical scroll, `padding-top:6px; padding-left/right:22px; padding-bottom:0`.
- Scrollbar hidden.
- **RN**: a `ScrollView`/`FlatList`, `flex:1`, `contentContainerStyle:{ paddingTop:6,
  paddingHorizontal:22 }`, `showsVerticalScrollIndicator={false}`.
- Bottom clearance handled by a spacer (see `.bottom-pad`), not content padding.

### `.section-label`
- `font-size:14px; font-weight:700; color:#9094a6;`
- `margin:24px 4px 12px;` (top 24, sides 4, bottom 12)
- `letter-spacing:0.2px;`

---

## 4. FRIEND / LIST ROW PRIMITIVES

### `.friend` (the standard white card row; also `cursor:pointer` → tappable)
- `background:#fff; border-radius:20px;`
- `padding:14px 16px;`
- `display:flex; align-items:center; gap:14px;`
- `margin-bottom:12px;`
- `box-shadow: 0 4px 16px rgba(91,97,232,0.06);`
- `transition: transform 0.18s;` → `.friend:active { transform: scale(0.985) }`
- RN: `flexDirection:'row', alignItems:'center', columnGap:14, padding:14/16, borderRadius:20`,
  shadow `{color:'#5b61e8',opacity:0.06,radius:16,offset:{0,4}}`. Press scale `0.985`,
  `withTiming(...,{duration:180})`.

### `.f-dot` (status dot, plain filled circle)
- `width:13px; height:13px; border-radius:50%; flex-shrink:0;`
- `.free → #22C55E`, `.busy → #ffcc33`, `.offline → #c2c6d6`.
- RN: 13×13, `borderRadius:6.5`.

### `.f-info` — `flex:1; min-width:0;` (RN: `flex:1`; `min-width:0` not needed, but allow text to shrink).
### `.f-name` — `font-size:16px; weight:600; color:#1d1f2b;`
### `.f-loc` — `font-size:13px; color:#9094a6; margin-top:1px;`

### `.f-timer` (countdown pill on a free friend)
- `font-size:12px; weight:600; color:#22C55E;`
- `background: rgba(52,199,89,0.1);` (note: old-green rgba, intentional)
- `padding:5px 10px; border-radius:10px; flex-shrink:0;`
- `.f-timer.away { color:#9094a6; background:#f0f1f6; }` (gray variant for non-free)

### `.avatar` (used on Friends/Plings rows)
- `width:44px; height:44px; border-radius:50%; flex-shrink:0;`
- `display:flex; center; font-size:16px; weight:700; color:#fff;`
- `background: linear-gradient(140deg, var(--grad-start), var(--grad-end))`
  = `linear-gradient(140deg, #7c83f0, #6a6fe8)`.
- **RN**: `expo-linear-gradient` 44×44 `borderRadius:22`, `colors:['#7c83f0','#6a6fe8']`. For
  140deg (down-right-ish), `start:{x:0,y:0}, end:{x:1,y:1}` is a close visual match; tune to taste.
  Centered initials `<Text>` (16/700/#fff) on top.

---

## 5. GENERIC `.toggle` SWITCH (on white cards)

This is the reusable switch (Auto-off, per-friend location, etc.). NOT the home hero slider.

```
.toggle {
  width:46px; height:27px;
  background: var(--offline);         /* #c2c6d6 OFF */
  border-radius:14px;
  position:relative; flex-shrink:0; cursor:pointer;
  transition: background 0.3s;        /* track color fade */
}
.toggle.on { background: var(--free); }   /* #22C55E ON */
.toggle::after {                      /* the knob */
  content:''; position:absolute;
  top:2.5px; left:2.5px;
  width:22px; height:22px; border-radius:50%;
  background:#fff;
  transition: transform 0.3s cubic-bezier(0.4,1.3,0.5,1);   /* knob slide, overshoot */
  box-shadow: 0 2px 5px rgba(0,0,0,0.25);
}
.toggle.on::after { transform: translateX(19px); }
```

### Exact geometry / timing
- Track: **46 × 27**, radius 14.
- Knob: **22 × 22**, inset `top:2.5 left:2.5`. Travel = `translateX(19px)`.
  (Check: 46 − 22 − 2.5(left) − 2.5(right) = **19** ✓.)
- Track color transition: **`background 0.3s`** (linear/ease default).
- Knob transition: **`transform 0.3s cubic-bezier(0.4,1.3,0.5,1)`** — note the `1.3` y2 →
  springy overshoot past the end then settle.

### RN recipe
- `Pressable` 46×27 track; an `Animated.View` knob 22×22 absolutely at `top:2.5,left:2.5`.
- Knob: `transform:[{translateX: progress}]`, animate `0 → 19` with
  `withTiming(19,{ duration:300, easing: Easing.bezier(0.4,1.3,0.5,1) })`. Reanimated handles the
  >1 overshoot bezier fine (it's a position curve, not clamped).
- Track color: `interpolateColor(progress, [0,19], ['#c2c6d6','#22C55E'])` driven by the same
  `withTiming(...,{duration:300})` (default Easing) — OR a separate progress value if you want the
  knob's bouncy curve to not tint the color. The web tints with plain `0.3s` (linear-ish), knob
  with the bezier; to match exactly, drive color with `Easing.linear`/default and knob with the
  bezier. Knob `box-shadow 0 2px 5px rgba(0,0,0,0.25)`.

---

## 6. `.bottom-pad` — scroll bottom clearance

- `.bottom-pad { height:110px; }` — empty spacer at end of `.content` so the last row clears the
  92px nav + home indicator. RN: render a `View{height:110}` as the FlatList footer / last child,
  OR `contentContainerStyle.paddingBottom = 110 + bottomSafeInset`.

---

## 7. BOTTOM NAV `.nav`

```
.nav {
  position:absolute; bottom:0; left:0; right:0;
  height:92px;
  background: rgba(255,255,255,0.92);
  backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
  border-top:1px solid rgba(0,0,0,0.04);
  display:flex; justify-content:space-around; align-items:flex-start;
  padding:14px 12px 0;
  z-index:10;
}
```
- Pinned bottom, **height 92**, full width.
- Background `rgba(255,255,255,0.92)` + **blur(20px)** frosted glass.
- Top hairline border `1px rgba(0,0,0,0.04)`.
- Row, **`justify-content:space-around`**, items top-aligned (`align-items:flex-start`).
- `padding:14px 12px 0` (top 14, sides 12, bottom 0).
- `z-index:10` (below scrims 40/50/51 and sheet 41, above content).

### `.nav-item`
- `display:flex; flex-direction:column; align-items:center; gap:5px;`
- `color:#9094a6;` (inactive) `font-size:10.5px; font-weight:600;`
- `cursor:pointer; flex:1; text-decoration:none;`
- `transition: color 0.2s;`
- `.nav-item.active { color: var(--accent); }` (#5b61e8)
- `.nav-item svg { width:24px; height:24px; }`

### `.nav-dot` (active indicator under label)
- `.nav-item .nav-dot { width:5px; height:5px; border-radius:50%; background:transparent; margin-top:1px; }`
- `.nav-item.active .nav-dot { background: var(--accent); }`

### NAV CONFIG (`nav.js`) — 4 tabs, **Home is first/left, not center**
Despite the comment "Home sits in the center," `ITEMS` order is:
```
home    → index.html   → "Home"
groups  → groups.html  → "Circles"
plans   → plans.html   → "Plans"
friends → friends.html → "Friends"
```
> Discrepancy to flag: CLAUDE.md design direction says **5 tabs (Home, Friends, Plans, Routines,
> Pings)**; the actual `nav.js` ships **4 tabs (Home, Circles, Plans, Friends)** with Schedule
> folded into Home settings and Pings reachable via the global bell. **Build the 4-tab nav as
> coded** unless told otherwise.

Active detection: `it.href === cur || (it.key==='home' && cur==='index.html')` where
`cur` = lowercased last path segment (empty → `index.html`). RN/expo-router: derive active from
`usePathname()`/segment; Home active on `/` and `/index`.

Active stroke width bump: active icon SVG `stroke-width=2.2`, inactive `2`. **Replicate** —
active icons are slightly bolder, not just recolored.

### Nav icon SVG paths (24×24 viewBox, `fill:none stroke:currentColor`, round caps/joins)
- `friends`: `<circle cx=9 cy=8 r=3.2/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16.5 5.2a3 3 0 0 1 0 5.6M19 19.5c0-2.5-1.3-4.3-3.2-5"/>`
- `plans`: `<rect x=3 y=4.5 width=18 height=16 rx=2.5/><path d="M3 9h18"/><path d="M8 2.5v4M16 2.5v4"/>`
- `home`: `<path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V9.5z"/>`
- `groups` (Circles label, square-grid glyph): four `<rect ... rx=2.2/>` at (3,3),(13,3),(3,13),(13,13) each 8×8.
- RN: `react-native-svg`, `stroke="currentColor"` → pass the active/inactive color; flip
  `strokeWidth` 2↔2.2 on active.

### `.nav-badge` (red exponent count on a nav/bell icon)
```
.nav-ic { position:relative; display:inline-flex; }
.nav-badge {
  position:absolute; top:-6px; right:-9px;
  min-width:16px; height:16px; padding:0 4px;
  background:#ff3b30; color:#fff;
  font-size:10px; font-weight:700; line-height:1;
  border-radius:8px;
  display:flex; center;
  box-shadow: 0 0 0 2px rgba(255,255,255,0.92);  /* white ring matching nav glass */
}
```
- RN: absolute badge offset `top:-6, right:-9`, `minWidth:16, height:16, px:4, borderRadius:8`,
  bg `#ff3b30`, white 2px ring → emulate with `borderWidth:2, borderColor:'rgba(255,255,255,0.92)'`
  (note: border grows the box; tune offsets) OR a wrapping white-ring view.

### RN nav port notes (CRITICAL — sticky footer + blur)
- **Sticky footer gotcha**: in the web the nav is `position:absolute` inside `.screen`, so it
  floats over scroll content. In RN, render the nav OUTSIDE the ScrollView as a sibling pinned to
  the bottom (`position:'absolute', bottom:0,left:0,right:0`) within the screen container, and pad
  scroll content by `.bottom-pad` (110) so nothing hides under it. Add bottom safe-area inset to
  the nav's height/paddingBottom on devices with a home indicator.
- **Blur**: use `expo-blur` `<BlurView intensity≈... tint="light">` with a
  `rgba(255,255,255,0.92)` overlay to match `blur(20px)`. Android blur is weaker — fall back to a
  near-opaque white if needed.
- With expo-router, a custom `<Tabs>` tabBar (`tabBar={props => <CustomNav/>}`) is the clean
  mapping; keep the 92px height + flex `space-around`.

---

## 8. ENTRANCE ANIMATION — `.anim` + `@keyframes rise`

```
.anim { opacity:0; transform: translateY(12px); animation: rise 0.5s forwards; }
@keyframes rise { to { opacity:1; transform: translateY(0); } }
```
- Start: `opacity:0, translateY(12px)`. End (`forwards`/fill): `opacity:1, translateY(0)`.
- Duration **500ms**, no explicit easing → CSS default **`ease`** (`cubic-bezier(0.25,0.1,0.25,1)`),
  iteration 1, fill `forwards`.
- **Stagger**: elements using `.anim` set `animation-delay` inline per-row in each screen's HTML
  (e.g. `style="animation-delay:.05s"`). Those stagger values live in the *individual screen*
  files, NOT here — capture them in each screen's own parity spec. The foundation only defines the
  curve: 500ms, ease, rise-from-12px-with-fade.
- **RN recipe**: on mount, `opacity = withDelay(delayMs, withTiming(1,{duration:500,
  easing:Easing.bezier(0.25,0.1,0.25,1)}))` and `translateY = withDelay(delayMs, withTiming(0,
  {duration:500, easing:Easing.bezier(0.25,0.1,0.25,1)}))`, initial values `0` / `12`. Or
  `Animated.View entering={FadeInDown.duration(500).delay(d).easing(Easing.bezier(0.25,0.1,0.25,1))}`
  with a 12px offset.

> The same `rise` keyframe is reused (shortened to **0.18s**) for the sort-menu open and notif —
> see those sections; same curve, different durations.

---

## 9. SORT CHIP + SORT MENU (Home "Your circle" header)

### `.sort-row` (label + chip on one line)
- `display:flex; align-items:center; justify-content:space-between; margin:24px 4px 12px;`
- `.sort-row .section-label { margin:0; }` (label loses its own margins inside the row)

### `.sort-chip`
- `position:relative; display:inline-flex; align-items:center; gap:5px;`
- `font-size:12.5px; font-weight:700; color:#5b61e8;`
- `background: rgba(91,97,232,0.09); padding:6px 11px; border-radius:11px;`
- `cursor:pointer; user-select:none; letter-spacing:0.1px;`
- `.sort-chip .tri { font-size:9px; transition: transform 0.2s; }` (the ▼ triangle)
- `.sort-chip.open .tri { transform: rotate(180deg); }` — flips on open over **200ms**.

### `.sort-menu` (dropdown)
- `position:absolute; top: calc(100% + 6px); right:0;` (6px gap below chip, right-aligned)
- `background:#fff; border-radius:14px; padding:6px;`
- `box-shadow: 0 12px 32px rgba(91,97,232,0.20);`
- `z-index:30; min-width:158px;`
- `display:none;` → `.sort-menu.open { display:block; animation: rise 0.18s forwards; }`
  (reuses `rise`: fade + 12px rise, **180ms**, ease, forwards).

### `.sort-opt` (each option)
- `padding:9px 12px; border-radius:9px; font-size:13.5px; weight:600; color:#1d1f2b;`
- `display:flex; align-items:center; justify-content:space-between;`
- `:active { background: rgba(91,97,232,0.06); }`
- `.sort-opt.sel { color:#5b61e8; background: rgba(91,97,232,0.09); }`
- `.sort-opt .tick { opacity:0; font-size:12px; }` → `.sel .tick { opacity:1; }` (checkmark shows on selected)

### Sort JS (`profile.js`)
- `STATUS_RANK = { free:0, busy:1, offline:2 }`.
- `statusOf(row)`: reads `.f-dot` class → free 0 / busy 1 / else 2.
- `nameOf(row)`: `.f-name` trimmed text.
- `freeMins(row)`: reads `.f-timer`; if missing or `.away` → `1e9` (sorts last). Else regex
  `(\d+)\s*h` and `(\d+)\s*m`, returns `h*60 + m`. **Countdown text parsing depends on the timer
  string format** (e.g. "45m", "1h 5m").
- `sortFriends(mode)`:
  - `name` → `localeCompare`.
  - `time` → `freeMins(a)-freeMins(b)` then `localeCompare` tiebreak.
  - default `avail` → `statusOf(a)-statusOf(b)` then `freeMins` tiebreak.
  - Reorders by `list.appendChild(r)` (DOM move) and updates `#sortChipLabel` text via map
    `{avail:'Availability', name:'Name', time:'Time left'}`.
- One-tap cycle: `SORT_MODES = ['avail','time','name']`, `cycleSort()` advances
  `sortIdx=(sortIdx+1)%3` and re-sorts. (So the chip can be tap-to-cycle AND/OR open a menu —
  both code paths exist.)
- **RN port**: keep friends in state (array), `sort()` with the same comparators, re-render the
  FlatList. Chip label from the same map. The `1e9` sentinel and h/m regex parse must be preserved
  so ordering matches. Menu open = an absolutely-positioned dropdown animated with the `rise`
  recipe at **180ms**; triangle rotate via `withTiming(180deg,{duration:200})`.

---

## 10. SHARED BOTTOM SHEET — `.sheet-scrim` + `.sheet`

The canonical bottom-sheet used by the profile sheet (profile.js) and reused conceptually
elsewhere. **Memorize these exact transforms/timings — every sheet in the app must match.**

### `.sheet-scrim` (dim backdrop)
```
.sheet-scrim {
  position:absolute; inset:0;
  background: rgba(20,18,40,0.42);
  border-radius:46px;                 /* device corner clip; square in RN */
  opacity:0; pointer-events:none;
  transition: opacity 0.32s ease;
  z-index:40;
}
.sheet-scrim.open { opacity:1; pointer-events:auto; }
```
- Scrim fade: **opacity 0↔1 over 0.32s `ease`**. `pointer-events` gate toggles with `.open`.

### `.sheet` (the panel)
```
.sheet {
  position:absolute; left:0; right:0; bottom:0;
  background: var(--app-bg);          /* #eef0fb */
  border-radius: 32px 32px 46px 46px; /* top corners 32, bottom 46 (matches device) */
  padding: 8px 22px 30px;             /* top 8, sides 22, bottom 30 */
  max-height: 90%;
  overflow-y:auto;
  transform: translateY(110%);        /* hidden below screen */
  transition: transform 0.4s cubic-bezier(0.32, 0.72, 0, 1);
  z-index:41;
  box-shadow: 0 -20px 50px rgba(0,0,0,0.2);
}
.sheet.open { transform: translateY(0); }
.sheet::-webkit-scrollbar { display:none; }
```
- **Slide: `transform translateY(110% → 0)` over `0.4s cubic-bezier(0.32,0.72,0,1)`.** This is the
  iOS-y "out-then-settle" ease. The `110%` (not 100%) hides the box-shadow too.
- Radii: **top corners 32px**, bottom corners 46px (device). In RN use top radius 32, bottom 0
  (full-screen, no device corner).
- `max-height:90%`, internal scroll, scrollbar hidden.
- `box-shadow: 0 -20px 50px rgba(0,0,0,0.2)` (upward shadow).

### `.sheet-handle`
- `width:40px; height:5px; border-radius:3px; background:#d3d6e6; margin:8px auto 16px;`

### RN sheet recipe (do this exactly)
- Mount sheet always; drive a shared `progress` 0→1.
- `translateY`: `interpolate(progress,[0,1],[SHEET_HEIGHT, 0])` (use measured/`'110%'`≈ a value
  past full height incl. shadow). Animate with
  `withTiming(target,{ duration:400, easing: Easing.bezier(0.32,0.72,0,1) })`.
- Scrim opacity: `interpolate(progress,[0,1],[0,1])` with
  `withTiming(...,{duration:320, easing: Easing.ease})` — or just key off the same `progress` but
  the scrim is **320ms** vs sheet **400ms**, so use two separate `withTiming` calls (slightly
  different durations) to match the slight lead/lag.
- `pointerEvents` on scrim toggled by open state (`'none'`→`'auto'`).
- Prefer a custom Reanimated sheet over RN `Modal`'s built-in slide — `Modal`'s default
  presentation animation will NOT match `cubic-bezier(0.32,0.72,0,1)` at 400ms. If using `Modal`,
  set `animationType="none"` and run your own translateY.
- Scroll content inside the sheet: `ScrollView` `showsVerticalScrollIndicator={false}`, capped to
  90% screen height.

---

## 11. PROFILE SHEET CONTENTS (`profile.js`) — built dynamically

`buildSheet()` injects (once) a `.sheet` with id `profileSheet` and a `.sheet-scrim`
`profileScrim`. `openProfile(name)` fills it from the `FRIENDS` map; `closeProfile()` removes
`.open` from both (reverse slide/fade with same timings).

### `FRIENDS` data shape (drives profile + week grid)
Each entry: `{ status:'free'|'busy'|'offline', statusText, loc, week:[7 strings] }`. Each `week[r]`
is a **4-char string**, chars ∈ `f` free / `m` maybe / `b` busy → columns Morn/Aft/Eve/Night.
Aliases: `FRIENDS['Jeffery Epstein'] = FRIENDS['J.E.']` (same person, Home shows `J.E.`).
`initials(name)`: strip non `[A-Za-z .]`, split on space/dot, take first letters of first two parts,
uppercased; fallback `'?'`.

### Sheet head
- `.sheet-head { flex-direction:column; align-items:center; text-align:center; }`
- `.sheet-avatar`: **86×86 circle**, gradient `linear-gradient(140deg,#7c83f0,#6a6fe8)`,
  `color:#fff; font-size:30px; weight:700;` centered initials,
  `box-shadow:0 10px 26px rgba(106,111,232,0.4)`.
- `.sheet-name`: `font-size:23px; weight:800; color:#1d1f2b; margin-top:12px; letter-spacing:-0.4px;`
- `.sheet-status`: row, `gap:7px; font-size:14px; weight:600; color:#9094a6; margin-top:5px;`
  - `.dot` 9×9 circle, color by `.free/.busy/.offline` (same token colors).

### Action buttons `.sheet-actions`
- Row, `justify-content:center; gap:16px; margin:22px 0 4px;`
- `.act`: column, `align-items:center; gap:7px; cursor:pointer;`
- `.act-btn`: **60×60, border-radius:20**, white, `box-shadow:0 6px 18px rgba(91,97,232,0.12)`,
  `transition: transform 0.15s` → `.act:active .act-btn { transform: scale(0.92) }`; `svg 26×26`.
- `.act-lbl`: `font-size:11.5px; weight:600; color:#9094a6;`
- Three actions, all currently `onclick="alert(...)"` placeholders:
  - **Message** — chat-bubble SVG, stroke `#5b61e8`. (wire to `sms:` later)
  - **Call** — phone SVG, stroke `#34c759`. (wire to `tel:` later)
  - **FaceTime** — video SVG, stroke `#5b61e8`. (wire to `facetime:` later)
- RN: replace alerts with `Linking.openURL('sms:'/'tel:'/'facetime:')`. Press scale 0.92 @150ms.

### `.sheet-section` (section heading inside sheet)
- `font-size:13px; weight:700; color:#9094a6; margin:26px 2px 12px; letter-spacing:0.3px;`
- Two used: `LOCATION` and `THIS WEEK`.

### `.info-card` (location row)
- `flex; align-items:center; gap:12px; background:#fff; border-radius:16px; padding:13px 15px;`
- `box-shadow:0 4px 14px rgba(91,97,232,0.05); margin-bottom:8px;`
- `.ic` `font-size:18px` (emoji 📍); `.tx` `font-size:14px; weight:500; color:#1d1f2b;`

### Public schedule rows `.sched-row` (defined in CSS; available for plans/profile)
- `flex; align-items:center; gap:13px; background:#fff; border-radius:16px; padding:12px 15px;
  margin-bottom:8px; box-shadow:0 4px 14px rgba(91,97,232,0.05);`
- `.sched-time` `font-size:13px; weight:700; color:#1d1f2b; width:64px;`
- `.sched-bar` `width:4px; align-self:stretch; border-radius:2px; background:#c2c6d6;`
  (`.free→#22C55E`, `.busy→#ffcc33`)
- `.sched-label` `font-size:14px; weight:500; color:#1d1f2b; flex:1;`
- `.sched-tag` `font-size:10.5px; weight:700; padding:3px 9px; border-radius:8px;`
  - `.free { color:#22C55E; background:rgba(52,199,89,0.12); }`
  - `.busy { color:#b8860b; background:rgba(255,204,51,0.2); }`

### `.sheet-pling` (primary CTA button)
- `width:100%; margin-top:18px;`
- `background: linear-gradient(140deg,#7c83f0,#6a6fe8); color:#fff; border:none; border-radius:18px;`
- `padding:16px; font-size:16px; weight:700;`
- `box-shadow:0 10px 24px rgba(106,111,232,0.35);`
- `transition: transform 0.15s` → `:active { transform: scale(0.98) }`
- Shown only when `data.status === 'free'`; label = `Pling ${firstName}` (firstName =
  `name.split(/[ .]/)[0]`). Hidden (`display:none`) otherwise.
- RN: full-width `expo-linear-gradient` button, press scale 0.98 @150ms.

### WEEKLY AVAILABILITY GRID `.wk-grid` (`renderWeek`)
- `display:grid; grid-template-columns:32px repeat(4,1fr); gap:6px; align-items:center;`
  (first col 32px for day labels, then 4 equal slot columns).
- `.wk-head` (column headers MORN/AFT/EVE/NIGHT): `font-size:9.5px; weight:700; color:#9094a6;
  text-align:center; letter-spacing:0.3px;` (uppercased in JS).
- `.wk-day` (Mon..Sun): `font-size:11.5px; weight:700; color:#1d1f2b;`
- `.wk-cell` `height:30px; border-radius:9px;`
  - `.busy → #e7e9f3` (NOTE: distinct light-lavender, **not** the offline `#c2c6d6`)
  - `.maybe → rgba(255,204,51,0.5)`
  - `.free → #22C55E`
- `renderWeek(week)`: header row = empty corner cell + 4 `MORN/AFT/EVE/NIGHT`; then 7 rows each =
  day label + 4 cells classed by `cls[char]` (`f→free, m→maybe, b→busy`, default busy).
- `.wk-legend` `flex; gap:16px; justify-content:center; margin-top:14px;`
  - `.wk-leg` row `gap:6px; font-size:11.5px; weight:600; color:#9094a6;`
  - `.wk-leg .sw` `13×13; border-radius:4px;` swatches Busy/Maybe/Free with same fills.
- **RN port**: a 5-column grid. Easiest is a `View` with `flexDirection:'row'` per row; day-label
  col fixed `width:32`, each cell `flex:1, height:30, borderRadius:9, marginHorizontal:3`
  (≈gap 6). Header row same with the empty corner.

---

## 12. GLOBAL NOTIFICATIONS (`notif.js`) — bell + dropdown card

Injected into `#headerRight` on every page (so Pings are reachable from any tab). Adds the bell
button + a scrim + a dropdown card to `.screen`.

### `.bell` (reuses `.gear` 42×42 white button) with a `.nav-ic`/`.nav-badge` count
- Bell SVG (22×22, stroke `#5b61e8`, width 2, round): classic bell
  `path M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8z` + clapper `path M13.7 21a2 2 0 0 1-3.4 0`.
- Badge `#bellBadge` shows `NOTIFS.length`; hidden (`display:none`) when 0.

### `.notif-scrim`
```
.notif-scrim {
  position:absolute; inset:0; background: rgba(20,18,40,0.32);
  border-radius:46px; opacity:0; pointer-events:none;
  transition: opacity 0.25s; z-index:50;
}
.notif-scrim.open { opacity:1; pointer-events:auto; }
```
- Lighter scrim than the sheet (`0.32` vs `0.42`), fade **0.25s**.

### `.notif-card` (dropdown from the bell, top-right anchored)
```
.notif-card {
  position:absolute; top:62px; right:16px; left:16px;
  background: var(--app-bg);            /* #eef0fb */
  border-radius:22px; padding:14px;
  box-shadow: 0 22px 50px rgba(0,0,0,0.22); z-index:51;
  transform-origin: top right;
  transform: translateY(-12px) scale(0.96); opacity:0; pointer-events:none;
  transition: transform 0.26s cubic-bezier(0.32,0.72,0,1), opacity 0.26s;
}
.notif-card.open { transform: translateY(0) scale(1); opacity:1; pointer-events:auto; }
```
- **Open animation**: from `translateY(-12px) scale(0.96) opacity:0` → `translateY(0) scale(1)
  opacity:1`, transform **0.26s `cubic-bezier(0.32,0.72,0,1)`** (same sheet bezier), opacity
  **0.26s** (default ease). `transform-origin: top right` (scales out from under the bell).
- Anchored `top:62px`, `left:16/right:16` (full-width minus 16 each side).

### `.notif-head` — `flex; justify-content:space-between; margin:4px 4px 11px;`
- `.t` `font-size:13px; weight:800; color:#9094a6; letter-spacing:0.4px;` → text "NEW PLINGS".
- `.clear` `font-size:12px; weight:700; color:#5b61e8;` → "Mark all read".

### `.notif-item`
- `flex; align-items:center; gap:12px; background:#fff; border-radius:16px; padding:12px 13px;
  margin-bottom:9px; box-shadow:0 3px 12px rgba(91,97,232,0.05);`
- `.notif-emoji` `40×40 circle; background: rgba(91,97,232,0.1); font-size:19px;` centered emoji.
- `.notif-info` `flex:1; min-width:0;`
  - `.notif-tx` `font-size:13.5px; color:#1d1f2b; line-height:1.3;` (`b` → weight 700)
  - `.notif-time` `font-size:11.5px; color:#9094a6; margin-top:2px;`
- `.notif-btn` `background:#5b61e8; color:#fff; border-radius:11px; padding:8px 15px;
  font-size:13px; weight:700;` `:active { transform: scale(0.93) }` (`transition:transform 0.15s`).
- `.notif-empty` `text-align:center; color:#9094a6; font-size:13px; padding:18px;` → "All caught up 🎉".

### Notif data + JS behavior (`notif.js`)
- `NOTIFS` seed (3): 👋 Helen Yan plinged you — free for 30 min / 2 min ago / **Reply**;
  ☕ Shashank Chanomulu wants to grab coffee / 8 min ago / **Join**;
  🏀 Nik Lako started a pickup game at RPAC / 15 min ago / **Join**.
- `render()`: sets badge to `NOTIFS.length`, hides badge + shows `.notif-empty` when 0; rebuilds list HTML.
- `open()` → add `.open` to scrim+card; `close()` → remove. Triggers: `bell click → open`,
  `scrim click → close`. `#notifClear` ("Mark all read") → `NOTIFS.length = 0; render()` (empties list,
  hides badge, shows empty state). **No setTimeout/interval** — notif is purely state-driven; the
  only durations are the CSS transitions above (scrim 0.25s, card 0.26s).
- **RN port**: state array `notifs`; bell badge = `notifs.length` (hidden at 0). Dropdown = an
  absolutely-positioned card animated with `progress`:
  - `opacity: withTiming(1,{duration:260})`,
  - `translateY: interpolate → withTiming(0,{duration:260, easing:Easing.bezier(0.32,0.72,0,1)})` from `-12`,
  - `scale: interpolate → withTiming(1, same 260/bezier)` from `0.96`,
  - set transform anchor to top-right by offsetting (RN has no `transform-origin`; emulate by
    translating before/after scale, or accept center-scale — visually minor at 0.96).
  - Scrim opacity `withTiming(...,{duration:250})`.
  - "Mark all read" → `setNotifs([])`.

---

## 13. TRANSITION / TIMING MASTER TABLE (quick reference)

| Element | Property | Duration | Easing | Notes |
|---|---|---|---|---|
| `.gear` / `.bell` :active | transform | 0.2s | (default) | scale 0.92 |
| `.friend` :active | transform | 0.18s | (default) | scale 0.985 |
| `.nav-item` | color | 0.2s | (default) | active recolor |
| `.toggle` track | background | 0.3s | (default) | offline↔free |
| `.toggle::after` knob | transform | 0.3s | `cubic-bezier(0.4,1.3,0.5,1)` | translateX 19, overshoot |
| `.anim` rise | opacity+transform | 0.5s | ease (`0.25,0.1,0.25,1`) | from y12/op0, fill forwards |
| `.sort-chip .tri` | transform | 0.2s | (default) | rotate 180 on open |
| `.sort-menu.open` | rise (anim) | 0.18s | ease | fade+rise 12px |
| `.sheet-scrim` | opacity | 0.32s | ease | rgba(20,18,40,0.42) |
| `.sheet` | transform | 0.4s | `cubic-bezier(0.32,0.72,0,1)` | translateY 110%→0 |
| `.act-btn` :active | transform | 0.15s | (default) | scale 0.92 |
| `.sheet-pling` :active | transform | 0.15s | (default) | scale 0.98 |
| `.notif-scrim` | opacity | 0.25s | (default) | rgba(20,18,40,0.32) |
| `.notif-card` | transform | 0.26s | `cubic-bezier(0.32,0.72,0,1)` | y-12+scale0.96→0/1 |
| `.notif-card` | opacity | 0.26s | (default) | |
| `.notif-btn` :active | transform | 0.15s | (default) | scale 0.93 |

> "(default)" = CSS transition with no timing-function = **`ease`** = `cubic-bezier(0.25,0.1,0.25,1)`.
> In Reanimated use `Easing.bezier(0.25,0.1,0.25,1)` (≈ `Easing.inOut(Easing.ease)` is close but
> NOT identical — prefer the explicit bezier for parity).

### Bezier → Reanimated cheat
- `ease` → `Easing.bezier(0.25, 0.1, 0.25, 1)`
- toggle knob → `Easing.bezier(0.4, 1.3, 0.5, 1)` (overshoot; keep the >1 control point)
- sheet / notif-card → `Easing.bezier(0.32, 0.72, 0, 1)`

---

## 14. Z-INDEX MAP (stacking, low→high)
| z | element |
|---|---|
| 10 | `.nav` (bottom nav) |
| 15 | `.home-bar` (web only) |
| 20 | `.notch` (web only) |
| 30 | `.sort-menu` |
| 40 | `.sheet-scrim` |
| 41 | `.sheet` |
| 50 | `.notif-scrim` |
| 51 | `.notif-card` |

So a notification dropdown sits above the profile sheet; the sort-menu sits above content but
below sheets. In RN, render overlays in this order (notif card last/top). Use a single
`Modal`/portal stack or absolute siblings ordered to match.

---

## 15. RN PORT — TOP GOTCHAS RECAP
1. **Gradient text** (`.app-name`): needs MaskedView + LinearGradient or a flat-color fallback.
2. **Frosted nav** (`backdrop-filter: blur(20px)`): `expo-blur` BlurView; Android degrades —
   fall back to opaque white. Nav must live outside the ScrollView, pinned bottom, with
   `.bottom-pad`(110)+safe-inset clearance.
3. **Sheet slide must NOT use Modal's default animation** — replicate
   `translateY 110%→0 @400ms cubic-bezier(0.32,0.72,0,1)` and scrim `@320ms` by hand.
4. **Two-speed pairs**: scrim(0.32) vs sheet(0.4); notif scrim(0.25) vs card(0.26) — drive with
   separate `withTiming`s, don't share one progress curve.
5. **Toggle overshoot bezier** has a control point >1 (`0.4,1.3,0.5,1`) — keep it; it's the bounce.
6. **Color rgba mismatch is intentional** — dots use `#22C55E`, but timer/tag/grid-cell
   backgrounds use legacy `rgba(52,199,89,...)` / `#e7e9f3`. Don't "fix" them to match.
7. **Active nav icons get strokeWidth 2.2 vs 2** — bolder, not just recolored.
8. **`transform-origin: top right`** on the notif card has no RN equivalent — emulate or accept
   center scale (negligible at 0.96).
