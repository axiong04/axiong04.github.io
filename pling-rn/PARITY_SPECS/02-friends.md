# Friends Screen — Pixel-and-Timing-Exact Parity Spec

Source of truth (read in full, values quoted verbatim):
- `/Users/wd/Documents/GitHub/pling_v0/friends.html` — page markup + Friends-only inline `<style>` + `filterFriends()` script.
- `/Users/wd/Documents/GitHub/pling_v0/styles.css` — shared tokens, friend rows, avatar, toggle, profile sheet, nav, `.anim` rise, sort chip/menu, notif dropdown.
- `/Users/wd/Documents/GitHub/pling_v0/profile.js` — `FRIENDS` data, `openProfile`/`closeProfile`, `renderWeek`, `initials`, sort helpers.
- `/Users/wd/Documents/GitHub/pling_v0/nav.js` — bottom nav (renders into `#nav`).
- `/Users/wd/Documents/GitHub/pling_v0/notif.js` — bell + notification dropdown (renders into `#headerRight`).

Target: React Native (Expo, Reanimated 4, expo-router) indistinguishable from the HTML.

> IMPORTANT SCOPE NOTES on what is actually present vs. the prompt's checklist:
> - **Friend rows on THIS page do NOT have a status dot or a timer.** They have: `avatar` (initials) + `f-info` (name + phone number) + a per-friend **Location toggle** (`.loc-toggle-wrap`). The `f-dot`/`f-timer`/sort-chip/sort-menu CSS exists in `styles.css` but is **used by Home (`index.html`), not by `friends.html`.** They are documented here in a clearly-marked "Inherited but unused on Friends" section so the engineer knows not to render them, but understands the shared stylesheet.
> - **There is no search "filter behavior" beyond a plain substring name match** (`filterFriends()`), and **no sort menu, no distance, no carousels** on this page. The sort cycle (`cycleSort`) lives in `profile.js` but is never wired on Friends.
> - The **profile bottom sheet** (avatar / Message·Call·FaceTime / Location card / weekly grid / Pling button) IS opened from this page via `onclick="openProfile(...)"` and is fully specced below.

---

## 0. Design tokens (`:root`, styles.css lines 2–16)

```
--bg-page:    #0a0a0f          (page outside phone; irrelevant on device)
--app-bg:     #eef0fb          (screen bg, sheet bg)
--card-white: #ffffff
--grad-start: #7c83f0
--grad-end:   #6a6fe8
--accent:     #5b61e8
--free:       #22C55E          (green; also --color-free)
--busy:       #ffcc33
--offline:    #c2c6d6
--text-dark:  #1d1f2b
--text-gray:  #9094a6
--shadow:     rgba(91, 97, 232, 0.12)
```

Global reset (line 18): `* { margin:0; padding:0; box-sizing:border-box; -webkit-font-smoothing:antialiased; }`. RN is already border-box and has no inherited margins, so no action needed — but be aware all paddings below are content-box-exclusive in RN's model already (border-box only matters for elements with explicit width + padding; flagged where it bites).

Font stack (line 21): `'SF Pro Display', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`. On iOS this resolves to the system font (San Francisco). In RN use the platform default (`System`) — do not bundle a custom font unless matching Android, where you should ship SF Pro Display or accept Roboto.

---

## 1. LAYOUT TREE (top → bottom)

The on-device root is `.screen` (the `.phone`/`.notch`/bezel is just the browser mockup frame — **do not build it in RN**; the device chrome is the real status bar / home indicator). Everything below lives inside `.screen`.

### 1.1 `.screen` (styles.css 40–49) — the app root
- `position: relative` (anchor for all `position:absolute` children: nav, home-bar, sheet, scrim, notif card).
- `width:100%; height:100%`
- `background: var(--app-bg)` = `#eef0fb`
- `border-radius: 46px` — on real device this is the screen; in RN the root `View` fills the safe area, no radius needed unless you reproduce the mock frame. **The `46px` radius matters for the scrim/sheet** (they reference it), see §6/§7.
- `overflow: hidden`
- `display: flex; flex-direction: column`

Children in order: `.status-bar` (mock only), `.header`, `.content` (scroll), `.nav` (absolute), `.home-bar` (absolute, mock only).

### 1.2 `.status-bar` (styles.css 51–61) — MOCK ONLY, do not build
The HTML status bar (`15:28`, signal/wifi/battery SVGs) is the simulated iOS status bar. On a real device the OS draws this. **Skip in RN**; let `SafeAreaView`/`expo-status-bar` handle it. (Spec retained for completeness: `padding:16px 30px 4px; font-size:14px; font-weight:600; color:#1d1f2b; flex-shrink:0; .icons{gap:6px}`.)

### 1.3 `.header` (styles.css 73–79)
- `display:flex; justify-content:space-between; align-items:center`
- `padding: 14px 26px 10px` (top 14, right 26, bottom 10, left 26)
- `flex-shrink:0`
- Children:
  - **`.page-title`** = `"Friends"` (styles.css 90–95): `font-size:28px; font-weight:800; letter-spacing:-0.5px; color:#1d1f2b`.
  - **`.header-right` `#headerRight`** (styles.css 388): `display:flex; align-items:center; gap:10px; flex-shrink:0`. Populated by `notif.js` with a single **bell button** (see §8). No gear/settings on this page.

### 1.4 `.content` (styles.css 108–113) — the scroll region (→ RN `ScrollView`)
- `flex:1`
- `overflow-y:auto` (vertical scroll)
- `padding: 6px 22px 0` (top 6, sides 22, bottom 0)
- Scrollbar hidden (`::-webkit-scrollbar{display:none}`) → RN `showsVerticalScrollIndicator={false}`.

Direct children, in DOM order (each `.anim` has its own `animation-delay`, see §3):

| # | Element | class(es) + inline | delay |
|---|---------|--------------------|-------|
| 1 | Add-by-phone bar | `.add-bar .anim` | `0.05s` |
| 2 | "REQUESTS" label | `.section-label .anim` `style="margin-top:14px"` | `0.08s` |
| 3 | Invite row (Colin Ma) | `.invite .anim` | `0.10s` |
| 4 | "YOUR FRIENDS · 6" label | `.section-label .anim` | `0.12s` |
| 5 | Search input `#frSearch` | `.fr-search .anim` | `0.13s` |
| 6 | `#circleList` (6 friend rows) | each row `.friend .anim` | `0.16/0.20/0.24/0.28/0.32/0.36s` |
| 7 | `#frNoMatch` empty msg | `.fr-empty` (`display:none`) | (no anim) |
| 8 | `.bottom-pad` spacer | — | (no anim) |

#### 1.4.1 `.add-bar` (friends.html 10–17)
- `display:flex; gap:10px; align-items:center`
- `background: var(--card-white)` = `#fff`
- `border-radius:16px`
- `padding: 6px 6px 6px 16px` (T6 R6 B6 **L16**)
- `box-shadow: 0 4px 16px rgba(91, 97, 232, 0.06)`
- `margin-bottom:6px`
- Children:
  - **`input[type=tel]`** (friends.html 18–24): `flex:1; border:none; outline:none; font-size:15px; color:#1d1f2b; background:transparent; font-family:inherit`. Placeholder `"Add by phone number"`, placeholder color `var(--text-gray)` `#9094a6`.
  - **`.add-btn`** (friends.html 25–34): the `+` button.
    - `background: linear-gradient(140deg, #7c83f0, #6a6fe8)`
    - `color:#fff; border:none`
    - `width:40px; height:40px; border-radius:12px`
    - `font-size:24px; font-weight:400; line-height:1`
    - `flex-shrink:0`
    - `display:flex; align-items:center; justify-content:center`
    - text content: literal `+`
    - `transition: transform 0.18s` ; `:active { transform: scale(0.92) }` (§4, §5).

#### 1.4.2 `.section-label` (styles.css 115–120)
- `font-size:14px; font-weight:700; color:var(--text-gray)` `#9094a6`
- `margin: 24px 4px 12px` (T24 R4 B12 L4)
- `letter-spacing:0.2px`
- **First instance ("REQUESTS")** overrides top margin inline: `margin-top:14px` (so effective margin `14px 4px 12px`).
- **Second instance** = `"YOUR FRIENDS · 6"` (uses the default `24px` top). The `· 6` is a literal middot count, hardcoded in HTML — keep dynamic in RN (`YOUR FRIENDS · ${friends.length}`).

#### 1.4.3 `.invite` row (friends.html 40–49 + 98–105)
- `display:flex; align-items:center; gap:14px`
- `background: rgba(255,255,255,0.55)` (translucent — over `#eef0fb` this reads as a pale lavender card)
- `border: 1.5px dashed var(--offline)` = `1.5px dashed #c2c6d6`
- `border-radius:20px`
- `padding: 14px 16px`
- `margin-bottom:10px`
- Children:
  - **`.avatar`** "CM" — see §1.4.5 avatar spec. `.invite .avatar` uses the shared avatar (gradient bg).
  - **`.f-info`** → `.f-name` "Colin Ma" (color overridden to `var(--text-dark)` by `.invite .f-name`, friends.html 48) + `.f-loc` "From your contacts".
  - **`.invite-btns`** (friends.html 49): `display:flex; gap:8px; flex-shrink:0`. Two `.pill-btn`:
    - **`.pill-btn.decline`** text `✕` (friends.html 58): `background:#f0f1f6; color:var(--text-gray)`.
    - **`.pill-btn.accept`** text `Add` (friends.html 57): `background:var(--accent)` `#5b61e8`; `color:#fff`.
    - Shared `.pill-btn` (50–55): `border:none; border-radius:11px; padding:8px 14px; font-size:13px; font-weight:600; cursor:pointer; font-family:inherit; transition: transform 0.15s`. `:active{ transform:scale(0.94) }`.
- Note: the invite row has **no onclick** in the markup — buttons are visual placeholders (no handler wired). In RN render the buttons but they can be no-ops / future-wired (match HTML which does nothing).

#### 1.4.4 `.fr-search` input `#frSearch` (friends.html 60–67)
- `width:100%; border:none; outline:none`
- `background: var(--card-white)` `#fff`
- `border-radius:14px`
- `padding: 13px 16px`
- `font-size:15px; font-family:inherit; color:#1d1f2b`
- `box-shadow: 0 4px 16px rgba(91,97,232,0.06)`
- `margin-bottom:4px`
- Placeholder = literal `"🔍  Search your friends"` (magnifier emoji + **two spaces** + text), placeholder color `#9094a6`.
- `oninput="filterFriends()"` (§5.1).

#### 1.4.5 `.friend` row (styles.css 123–132, friends.html 111–140)
Six rows in `#circleList`. Each:
- `background: var(--card-white)` `#fff`
- `border-radius:20px`
- `padding: 14px 16px`
- `display:flex; align-items:center; gap:14px`
- `margin-bottom:12px`
- `box-shadow: 0 4px 16px rgba(91, 97, 232, 0.06)`
- `transition: transform 0.18s` ; `cursor:pointer` (styles.css 279)
- `:active { transform: scale(0.985) }` (styles.css 132)
- `onclick="openProfile('<Name>')"` → opens sheet (§7).

Children:
1. **`.avatar`** (styles.css 151–158): initials, e.g. `HY`.
   - `width:44px; height:44px; border-radius:50%`
   - `flex-shrink:0`
   - `display:flex; align-items:center; justify-content:center`
   - `font-size:16px; font-weight:700; color:#fff`
   - `background: linear-gradient(140deg, #7c83f0, #6a6fe8)`
2. **`.f-info`** (styles.css 138): `flex:1; min-width:0` (the `min-width:0` lets long names ellipsize — see Shashank). Contains:
   - **`.f-name`** (139): `font-size:16px; font-weight:600; color:#1d1f2b`. (No truncation rule in CSS — text wraps by default; in RN add `numberOfLines={1}` only if you want to match an ellipsized look, but **HTML wraps**, so default RN wrapping with `flexShrink:1` is closer. Long name "Shashank Chanomulu" wraps in HTML.)
   - **`.f-loc`** (140): `font-size:13px; color:#9094a6; margin-top:1px`. Here it's the phone number, e.g. `+1 614 555 0182`.
3. **`.loc-toggle-wrap`** (friends.html 37–38): per-friend Location toggle.
   - `display:flex; flex-direction:column; align-items:center; gap:3px; flex-shrink:0`
   - Children:
     - **`.toggle`** (styles.css 160–181) — the switch (see §2/§4 for exact toggle spec). `onclick="event.stopPropagation(); this.classList.toggle('on')"` — toggling does NOT open the profile (stopPropagation). **State is purely local per row**, no persistence.
     - **`.lbl`** span text `"Location"` (friends.html 38): `font-size:9.5px; font-weight:600; color:var(--text-gray); letter-spacing:0.2px`.

**Default toggle states (per friend, friends.html — DEFAULT OFF except where `.on` is present):**

| Row | Name | onclick name | Avatar | Phone (`.f-loc`) | delay | Toggle |
|-----|------|--------------|--------|------------------|-------|--------|
| 1 | Helen Yan | `Helen Yan` | HY | +1 614 555 0182 | 0.16s | **ON** (`.toggle.on`) |
| 2 | Nik Lako | `Nik Lako` | NL | +1 614 555 0147 | 0.20s | off |
| 3 | Ansh Gupta | `Ansh Gupta` | AG | +1 614 555 0193 | 0.24s | off |
| 4 | Shashank Chanomulu | `Shashank Chanomulu` | SC | +1 614 555 0166 | 0.28s | **ON** |
| 5 | Jeffery Epstein | `Jeffery Epstein` | JE | +1 614 555 0120 | 0.32s | off |
| 6 | Tara Whitfield | `Tara Whitfield` | TW | +1 614 555 0108 | 0.36s | off |

> The CLAUDE.md product rule says location is "default off, per friend." The mockup seeds two rows ON (Helen, Shashank) for demo. Replicate the seeded states exactly for pixel parity; the *behavior* (tap toggles only that row, doesn't open profile) is the load-bearing part.

#### 1.4.6 `#frNoMatch` `.fr-empty` (friends.html 68, 142)
- `text-align:center; font-size:13px; color:var(--text-gray); padding:16px`
- Text `"No friends match"`. `display:none` initially; shown when search yields 0 (§5.1).

#### 1.4.7 `.bottom-pad` (styles.css 183)
- `height:110px` — spacer so the last friend clears the 92px nav. Reproduce as a `View{height:110}` (or `contentContainerStyle` paddingBottom 110) at the end of the scroll.

### 1.5 `.nav` (styles.css 186–209) — frosted bottom nav, absolute
- `position:absolute; bottom:0; left:0; right:0`
- `height:92px`
- `background: rgba(255,255,255,0.92)`
- `backdrop-filter: blur(20px)` (+ `-webkit-`) → RN: `expo-blur` `<BlurView intensity≈20–25 tint="light">` with a `rgba(255,255,255,0.92)` overlay, OR a solid `rgba(255,255,255,0.97)` fallback.
- `border-top: 1px solid rgba(0,0,0,0.04)`
- `display:flex; justify-content:space-around; align-items:flex-start`
- `padding: 14px 12px 0`
- `z-index:10`
- Rendered by `nav.js`. **4 tabs** in order: Home, Circles (`groups`), Plans, **Friends (active here)**.
  - `.nav-item` (198–205): `display:flex; flex-direction:column; align-items:center; gap:5px; color:var(--text-gray); font-size:10.5px; font-weight:600; flex:1; transition:color 0.2s; text-decoration:none`.
  - `.nav-item svg`: `width:24px; height:24px`. Active stroke-width `2.2`, inactive `2` (nav.js line 27). `stroke="currentColor"`, `fill:none`, `stroke-linecap/linejoin:round`.
  - `.nav-item.active` (207): `color:var(--accent)` `#5b61e8`.
  - `.nav-dot` (208–209): `width:5px; height:5px; border-radius:50%; background:transparent; margin-top:1px`; active → `background:var(--accent)`.
  - Labels: Home / Circles / Plans / **Friends**. (nav.js ITEMS: `groups` key → label `"Circles"`.)
  - Icon paths (nav.js 4–8), each in a 24×24 viewBox:
    - **friends** (active): `<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16.5 5.2a3 3 0 0 1 0 5.6M19 19.5c0-2.5-1.3-4.3-3.2-5"/>`
    - **home**: `<path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V9.5z"/>`
    - **groups**: four rounded rects `<rect x="3" y="3" width="8" height="8" rx="2.2"/><rect x="13" y="3".../><rect x="3" y="13".../><rect x="13" y="13".../>`
    - **plans**: `<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9h18"/><path d="M8 2.5v4M16 2.5v4"/>`
  - Active detection (nav.js): `it.href === cur`, where `cur` = current filename. On Friends, `friends.html` is active. In expo-router, map by route name.

### 1.6 `.home-bar` (styles.css 227–236) — MOCK ONLY
The iOS home indicator. On real device the OS draws it. **Skip in RN.** (Spec: `position:absolute; bottom:8px; left:50%; translateX(-50%); width:134px; height:5px; background:#1d1f2b; border-radius:3px; opacity:0.85; z-index:15`.)

---

## 2. VISUAL TOKENS — the Location toggle (critical micro-component)

`.toggle` (styles.css 160–181). Used in each friend row.
- Track: `width:46px; height:27px; background:var(--offline)` `#c2c6d6`; `border-radius:14px`; `position:relative; flex-shrink:0; cursor:pointer`.
- `.toggle.on` → track `background:var(--free)` `#22C55E`.
- Knob `::after`: `position:absolute; top:2.5px; left:2.5px; width:22px; height:22px; border-radius:50%; background:#fff; box-shadow:0 2px 5px rgba(0,0,0,0.25)`.
- `.toggle.on::after` → `transform: translateX(19px)`.
- **Knob math:** track 46 − knob 22 − 2.5 (left inset) − 2.5 (right inset) = **19px** travel. RN: render a 22×22 absolute knob at `left:2.5, top:2.5`; animate `translateX` 0 ↔ 19.

Transitions on the toggle (§4): track `transition: background 0.3s`; knob `transition: transform 0.3s cubic-bezier(0.4,1.3,0.5,1)` (a **bouncy/overshoot** cubic — the knob overshoots then settles).

---

## 3. ANIMATIONS — `@keyframes` and the `.anim` entrance stagger

### 3.1 `@keyframes rise` (styles.css 238–239)
```css
.anim { opacity: 0; transform: translateY(12px); animation: rise 0.5s forwards; }
@keyframes rise { to { opacity: 1; transform: translateY(0); } }
```
- **Two frames only:** implicit from (`opacity:0`, `translateY(12px)`) → `to` (`opacity:1`, `translateY(0)`).
- Per `.anim` element: `animation: rise 0.5s forwards` → **duration 500ms, fill-mode forwards, iteration 1**.
- **Timing-function: NOT specified → CSS default `ease`** = `cubic-bezier(0.25, 0.1, 0.25, 1)`. (No `ease-in`/`ease-out` declared, so it's the plain `ease`.)
- **animation-delay per element (inline `style="animation-delay:..."`):**

| Element | delay (ms) |
|---------|-----------|
| `.add-bar` | 50 |
| REQUESTS label | 80 |
| `.invite` (Colin) | 100 |
| YOUR FRIENDS label | 120 |
| `.fr-search` | 130 |
| Friend row 1 (Helen) | 160 |
| Friend row 2 (Nik) | 200 |
| Friend row 3 (Ansh) | 240 |
| Friend row 4 (Shashank) | 280 |
| Friend row 5 (Jeffery) | 320 |
| Friend row 6 (Tara) | 360 |

Friend rows step by **+40ms each** (160→360). Header items step 50→80→100→120→130 (irregular, copy exactly).

### 3.2 `@keyframes rise` reuse — sort-menu & notif (context)
- `.sort-menu.open` reuses `rise` at `0.18s` (styles.css 266) — **not used on Friends** (no sort menu here).
- The notif dropdown does NOT use `rise`; it has its own transition (§8).

### 3.3 Profile-sheet "animation" is via **transition**, not keyframes — see §4/§7.

---

## 4. TRANSITIONS (every element with a CSS `transition`)

| Element | property | duration | timing-function | delay |
|---------|----------|----------|-----------------|-------|
| `.add-btn` (friends.html 32) | `transform` | **0.18s** | (default `ease`) | 0 |
| `.pill-btn` (friends.html 54) | `transform` | **0.15s** | ease | 0 |
| `.friend` (styles.css 130) | `transform` | **0.18s** | ease | 0 |
| `.gear`/`.bell` (styles.css 103) | `transform` | **0.2s** | ease | 0 |
| `.toggle` track (styles.css 168) | `background` | **0.3s** | ease | 0 |
| `.toggle::after` knob (styles.css 178) | `transform` | **0.3s** | **cubic-bezier(0.4, 1.3, 0.5, 1)** (overshoot) | 0 |
| `.nav-item` (styles.css 204) | `color` | **0.2s** | ease | 0 |
| `.sheet-scrim` (styles.css 288) | `opacity` | **0.32s** | **ease** | 0 |
| `.sheet` (styles.css 299) | `transform` | **0.4s** | **cubic-bezier(0.32, 0.72, 0, 1)** | 0 |
| `.act-btn` (styles.css 331) | `transform` | **0.15s** | ease | 0 |
| `.sheet-pling` (styles.css 368) | `transform` | **0.15s** | ease | 0 |
| `.notif-scrim` (styles.css 394) | `opacity` | **0.25s** | ease | 0 |
| `.notif-card` (styles.css 402) | `transform` 0.26s `cubic-bezier(0.32,0.72,0,1)` + `opacity` 0.26s | 0.26s | cubic-bezier(0.32,0.72,0,1) / ease for opacity | 0 |
| `.sort-chip .tri` (styles.css 257) | `transform` | 0.2s | ease | 0 | *(Home only)* |

**Key sheet values to nail (these are the "feel"):**
- **Sheet slide:** `transform: translateY(110%) → translateY(0)`, `0.4s cubic-bezier(0.32, 0.72, 0, 1)`. The `110%` start is **110% of the sheet's own height** (so it's fully off-screen plus 10%). Close animates the reverse (same duration/curve, since the class is removed and the transition applies both ways).
- **Scrim fade:** `opacity 0→1`, `0.32s ease`. Scrim slightly faster than sheet → scrim is nearly opaque before the sheet finishes rising.
- **Toggle knob:** `transform 0.3s cubic-bezier(0.4,1.3,0.5,1)` — the `1.3` y2 means **overshoot past the end then settle** (springy).

---

## 5. JS INTERACTIONS — every handler, every constant

### 5.1 Search filter — `filterFriends()` (friends.html 152–164)
Trigger: `oninput` on `#frSearch` (fires every keystroke).
```js
function filterFriends() {
  const q = frSearch.value.trim().toLowerCase();
  let shown = 0;
  document.querySelectorAll('#circleList .friend').forEach(row => {
    const name = row.querySelector('.f-name').textContent.toLowerCase();
    const match = name.includes(q);          // substring match on NAME only
    row.style.display = match ? '' : 'none';
    if (match) shown++;
  });
  frNoMatch.style.display = shown ? 'none' : '';   // show empty msg iff 0 matches
}
```
- Matches **name only** (not phone number), `String.includes` (substring, case-insensitive, trimmed).
- Empty query (`""`) → `includes("")` is true for all → all shown.
- Hidden rows use `display:none` (removed from layout, no animation). In RN: filter the data array and re-render; show `<Text>No friends match</Text>` when `filtered.length === 0`.
- **No debounce, no timers.** Instant on each keystroke.

### 5.2 Per-row Location toggle (friends.html inline on `.toggle`)
`onclick="event.stopPropagation(); this.classList.toggle('on')"`
- `stopPropagation()` prevents the parent `.friend` `onclick="openProfile(...)"` from firing.
- Toggles `.on` class on **that one `.toggle`** only → flips track color (0.3s) + knob translateX (0.3s overshoot).
- **No state stored, no callback.** RN: local `useState(boolean)` per row seeded from §1.4.5 defaults; in the toggle's `onPress`, flip state and **do not** propagate to the row's `onPress` (use a separate `Pressable` that swallows the event — wrap the toggle in its own `Pressable` and don't put it inside the row's press target, or stop bubbling).

### 5.3 Row tap → open profile (`.friend onclick="openProfile('<Name>')"`)
Calls `openProfile(name)` from `profile.js`.

### 5.4 `openProfile(name)` (profile.js 112–135)
```
data = FRIENDS[name]; if (!data) return;
buildSheet();                              // lazily creates sheet DOM once
pfAvatar.textContent = initials(name);     // e.g. "Helen Yan" -> "HY"
pfName.textContent   = name;
pfStatus.innerHTML   = `<span class="dot ${data.status}"></span> ${data.statusText}`;
pfLoc.textContent    = data.loc;
pfSchedule.innerHTML = renderWeek(data.week);
// Pling button: shown only if status==='free', label = "Pling " + first name
if (data.status === 'free') { pfPling.textContent = `Pling ${name.split(/[ .]/)[0]}`; pfPling.style.display=''; }
else                        { pfPling.style.display='none'; }
profileScrim.classList.add('open');        // fade in (0.32s)
profileSheet.classList.add('open');        // slide up (0.4s)
```
- **`initials(name)`** (profile.js 37–41): strip non `[A-Za-z .]`, split on space/dot, take first letter of first two parts, uppercase. `"Shashank Chanomulu"`→`SC`, `"Jeffery Epstein"`→`JE`.
- **`buildSheet()`** is idempotent (guards on `#profileSheet`). In RN just render one sheet component controlled by state.
- **Pling first-name parse:** `name.split(/[ .]/)[0]` → `"Helen Yan"`→`"Helen"`, button text `"Pling Helen"`.

#### `FRIENDS` data (profile.js 8–35) — drives the sheet
`week` = 7 strings (Mon→Sun), each 4 chars (Morn/Aft/Eve/Night), char ∈ {f=free, m=maybe, b=busy}.

| name (key) | status | statusText | loc | week (Mon→Sun) |
|------------|--------|------------|-----|----------------|
| Helen Yan | free | "Free for 30 min" | Thompson Library | bbff, bmff, fbbm, bbff, fffm, mffb, bffb |
| Nik Lako | free | "Free for 1 hr" | RPAC Gym | ffbb, fmbf, bbff, ffmb, fbff, ffff, bbmf |
| Ansh Gupta | busy | "In class until 3:30" | Hitchcock Hall | bbmf, bbff, mbbf, bfff, bbmf, ffbb, bfmb |
| Shashank Chanomulu | free | "Free for 15 min" | Hunza Valley, Pakistan | fbbf, fmbf, bffb, fbmf, ffbb, mffb, bffm |
| J.E. (aliased to "Jeffery Epstein") | busy | "Studying · do not disturb" | Hagerty Hall | bbff, bmbf, fbbm, bbff, ffmb, mffb, bffb |
| Tara Whitfield | offline | "Offline" | Last seen 2h ago | bbbb, bbbm, bbbb, bbmb, bbbb, bmbb, bbbb |

> Alias: `FRIENDS['Jeffery Epstein'] = FRIENDS['J.E.']` (profile.js 35). Friend row uses "Jeffery Epstein"; resolves to the same record.
> **Pling button visibility:** free → shown (Helen, Nik, Shashank). busy/offline → hidden (Ansh, Jeffery, Tara). So tapping Tara opens a sheet with NO Pling button.

### 5.5 `closeProfile()` (profile.js 137–142)
Removes `.open` from scrim + sheet → reverse transitions. Triggered by **tapping the scrim** (`scrim.addEventListener('click', closeProfile)`, profile.js 48). **No swipe-to-dismiss, no handle drag** in the source (the `.sheet-handle` is purely decorative). RN: `Modal`/scrim `onPress` → close; optionally add drag for native feel but HTML has none.

### 5.6 No countdown timers / setInterval / setTimeout / toast on this page
`friends.html` + `profile.js` (as used here) contain **no `setInterval`, no `setTimeout`, no countdown tick, no toast**. The `.f-timer` countdown logic and sort cycling exist only for Home. (The prompt's "countdown formatting / dur parsing / toast duration / segmented de-anim" do not apply to Friends — there is no timer/segment/toast on this screen. `freeMins()` regex parsing in profile.js is Home-only.)

---

## 6. PROFILE SHEET — full visual spec (§1 covered triggers; here are exact styles)

Built by `buildSheet()` (profile.js 43–89) and appended to `.screen`.

### 6.1 `.sheet-scrim` (styles.css 282–290)
- `position:absolute; inset:0` (covers whole screen)
- `background: rgba(20,18,40,0.42)`
- `border-radius:46px` (matches `.screen` corners)
- `opacity:0; pointer-events:none` → `.open`: `opacity:1; pointer-events:auto`
- `transition: opacity 0.32s ease`
- `z-index:40`

### 6.2 `.sheet` (styles.css 291–304)
- `position:absolute; left:0; right:0; bottom:0`
- `background: var(--app-bg)` `#eef0fb`
- `border-radius: 32px 32px 46px 46px` (top corners 32, bottom corners 46 to hug the screen radius)
- `padding: 8px 22px 30px`
- `max-height: 90%` ; `overflow-y:auto` (scrollbar hidden)
- `transform: translateY(110%)` → `.open`: `translateY(0)`
- `transition: transform 0.4s cubic-bezier(0.32, 0.72, 0, 1)`
- `z-index:41`
- `box-shadow: 0 -20px 50px rgba(0,0,0,0.2)`

### 6.3 `.sheet-handle` (styles.css 305)
`width:40px; height:5px; border-radius:3px; background:#d3d6e6; margin:8px auto 16px`. Decorative only.

### 6.4 `.sheet-head` (styles.css 307) — `flex column; align-items:center; text-align:center`
- **`.sheet-avatar`** (308–314): `width:86px; height:86px; border-radius:50%; background:linear-gradient(140deg,#7c83f0,#6a6fe8); color:#fff; font-size:30px; font-weight:700; flex center; box-shadow:0 10px 26px rgba(106,111,232,0.4)`. Text = initials.
- **`.sheet-name`** (315): `font-size:23px; font-weight:800; color:#1d1f2b; margin-top:12px; letter-spacing:-0.4px`.
- **`.sheet-status`** (316–320): `flex; align-items:center; gap:7px; font-size:14px; font-weight:600; color:#9094a6; margin-top:5px`. Contains `.dot` (`width:9px;height:9px;border-radius:50%`) colored by status (`.free`#22C55E / `.busy`#ffcc33 / `.offline`#c2c6d6) + statusText.

### 6.5 `.sheet-actions` (styles.css 323) — `flex; justify-content:center; gap:16px; margin:22px 0 4px`
Three `.act` columns (styles.css 324: `flex column; align-items:center; gap:7px; cursor:pointer`):
- **`.act-btn`** (325–333): `width:60px; height:60px; border-radius:20px; background:#fff; box-shadow:0 6px 18px rgba(91,97,232,0.12); flex center; transition:transform 0.15s`. `.act:active .act-btn { transform:scale(0.92) }`. SVG `width:26px;height:26px`.
- **`.act-lbl`** (334): `font-size:11.5px; font-weight:600; color:#9094a6`.
- The three actions (profile.js 60–79), each `onclick="alert(...)"` placeholder:
  1. **Message** — SVG stroke `#5b61e8` (accent), speech-bubble path: `M21 11.5a8.4 8.4 0 0 1-8.5 8.5 8.6 8.6 0 0 1-3.9-.9L3 21l1.9-5.1A8.4 8.4 0 0 1 4 11.5 8.4 8.4 0 0 1 12.5 3 8.4 8.4 0 0 1 21 11.5z`. `stroke-width:2; linecap/linejoin:round; fill:none`.
  2. **Call** — SVG stroke `#34c759` (green), phone-handset path `M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 ...` (full path in profile.js line 69).
  3. **FaceTime** — SVG stroke `#5b61e8`, video-camera: `<rect x="2" y="5.5" width="14" height="13" rx="3"/><path d="M16 10l5.4-3.1a.6.6 0 0 1 .9.5v9.2a.6.6 0 0 1-.9.5L16 14z"/>`.
- In RN, wire `Message`→`Linking.openURL('sms:')`, `Call`→`tel:`, `FaceTime`→`facetime:` later (HTML uses `alert()` placeholders — match by no-op/Alert for now).

### 6.6 `.sheet-section` labels (styles.css 336)
`font-size:13px; font-weight:700; color:#9094a6; margin:26px 2px 12px; letter-spacing:0.3px`. Two: `"LOCATION"` and `"THIS WEEK"`.

### 6.7 `.info-card` (LOCATION card) (styles.css 338–345)
- `flex; align-items:center; gap:12px; background:#fff; border-radius:16px; padding:13px 15px; box-shadow:0 4px 14px rgba(91,97,232,0.05); margin-bottom:8px`
- `.ic` (📍 emoji): `font-size:18px; flex-shrink:0`
- `.tx`: `font-size:14px; font-weight:500; color:#1d1f2b` — content = `data.loc`.

### 6.8 Weekly availability grid — `renderWeek()` (profile.js 91–110) + `.wk-*` (styles.css 372–385)
HTML structure:
```
<div class="wk-grid">
  <div></div>                 // empty corner (col 1, the 32px day-label column)
  <div class="wk-head">MORN</div><div class="wk-head">AFT</div>
  <div class="wk-head">EVE</div><div class="wk-head">NIGHT</div>
  // then for each of 7 days:
  <div class="wk-day">Mon</div> <div class="wk-cell free|maybe|busy"></div> ×4
  ...Sun
</div>
<div class="wk-legend"> Busy / Maybe / Free swatches </div>
```
- **`.wk-grid`** (373): `display:grid; grid-template-columns: 32px repeat(4, 1fr); gap:6px; align-items:center`. → RN: a 5-column layout; first column fixed `32px`, the other 4 flex equally. Build with rows of `flexDirection:row`, day label `width:32px`, then 4 cells each `flex:1`, `gap:6` (or marginRight 6 on first 4).
- **`.wk-head`** (374): `font-size:9.5px; font-weight:700; color:#9094a6; text-align:center; letter-spacing:0.3px`. Text uppercased in JS (`MORN/AFT/EVE/NIGHT`).
- **`.wk-day`** (375): `font-size:11.5px; font-weight:700; color:#1d1f2b`. Text `Mon..Sun`.
- **`.wk-cell`** (376): `height:30px; border-radius:9px`. **Cell colors (load-bearing):**
  - `.wk-cell.busy` → `background:#e7e9f3` (pale lavender-gray)
  - `.wk-cell.maybe` → `background: rgba(255, 204, 51, 0.5)` (50% busy-yellow)
  - `.wk-cell.free` → `background: var(--free)` `#22C55E`
  - Default fallback in JS: unknown char → `busy` (`cls[char] || 'busy'`).
- **`.wk-legend`** (380): `flex; gap:16px; justify-content:center; margin-top:14px`. Three `.wk-leg` (381): `flex; align-items:center; gap:6px; font-size:11.5px; font-weight:600; color:#9094a6`, each with `.sw` swatch `width:13px;height:13px;border-radius:4px` colored busy/maybe/free as above. Labels: `Busy`, `Maybe`, `Free`.

> **Color mapping for the grid is the critical parity item** — note `maybe` is **`rgba(255,204,51,0.5)`** (semi-transparent over the `#eef0fb` sheet bg), NOT a flat color. In RN render the cell at `rgba(255,204,51,0.5)` over the sheet's `#eef0fb` so it blends identically (or precompute the blend `≈#f4ddae` if you put it on a white sub-card — but the sheet bg is `#eef0fb`, so the blended result differs; **use the rgba directly**).

### 6.9 `.sheet-pling` button (styles.css 362–370)
- `width:100%; margin-top:18px; background:linear-gradient(140deg,#7c83f0,#6a6fe8); color:#fff; border:none; border-radius:18px; padding:16px; font-size:16px; font-weight:700; box-shadow:0 10px 24px rgba(106,111,232,0.35); transition:transform 0.15s`. `:active{transform:scale(0.98)}`.
- Text `Pling <FirstName>`. **Hidden when status ≠ free** (profile.js 126–131).

---

## 7. THE 140° GRADIENT (appears on add-btn, avatar, sheet-avatar, sheet-pling)

`linear-gradient(140deg, #7c83f0, #6a6fe8)`. CSS `140deg` = direction the gradient points (0deg = up, clockwise). For `expo-linear-gradient`, convert: CSS-angle θ → `start`/`end`.
- 140° → start `{x: 0.0357, y: 0.0}`-ish; simplest accurate recipe: `start={{x:0.17,y:0}} end={{x:0.83,y:1}}` is a common 140°≈ approximation, but for **exactness** use the formula: for angle A (deg), gradient line vector = `(sin A, -cos A)`. 140° → `sin140=0.643, -cos140=0.766`. Normalize to a 0..1 box centered at 0.5:
  - `start = {x: 0.5 - 0.643*0.5, y: 0.5 + 0.766*0.5}` = `{x:0.1785, y:0.883}`
  - `end   = {x: 0.5 + 0.643*0.5, y: 0.5 - 0.766*0.5}` = `{x:0.8215, y:0.117}`
- Stops: `#7c83f0` at 0%, `#6a6fe8` at 100% (`colors={['#7c83f0','#6a6fe8']}`, default even).

The accent name-gradient on the app title (`linear-gradient(120deg, #5b61e8, #8a6ff0)` via background-clip) is **not used on Friends** (Friends uses a flat `.page-title`).

---

## 8. NOTIFICATION BELL + DROPDOWN (notif.js, rendered into header-right)

### 8.1 Bell button (`.gear .bell`, styles.css `.gear` 96–106)
`width:42px; height:42px; border-radius:14px; background:#fff; flex center; box-shadow:0 4px 14px var(--shadow); transition:transform 0.2s`. `:active{scale(0.92)}`. Contains BELL svg (stroke `#5b61e8`, 22×22) + `.nav-badge`.
- **`.nav-badge`** (styles.css 213–225): `position:absolute; top:-6px; right:-9px; min-width:16px; height:16px; padding:0 4px; background:#ff3b30; color:#fff; font-size:10px; font-weight:700; line-height:1; border-radius:8px; flex center; box-shadow:0 0 0 2px rgba(255,255,255,0.92)`. Text = `NOTIFS.length` = **3** initially.

### 8.2 `.notif-scrim` (styles.css 390–395)
`position:absolute; inset:0; background:rgba(20,18,40,0.32); border-radius:46px; opacity:0→1; transition:opacity 0.25s; z-index:50; pointer-events toggled with .open`.

### 8.3 `.notif-card` dropdown (styles.css 396–404)
- `position:absolute; top:62px; right:16px; left:16px; background:#eef0fb; border-radius:22px; padding:14px; box-shadow:0 22px 50px rgba(0,0,0,0.22); z-index:51`
- `transform-origin: top right`
- closed: `transform: translateY(-12px) scale(0.96); opacity:0; pointer-events:none`
- `.open`: `transform: translateY(0) scale(1); opacity:1`
- `transition: transform 0.26s cubic-bezier(0.32,0.72,0,1), opacity 0.26s`
- Header `.notif-head`: `"NEW PLINGS"` + `"Mark all read"` (accent, clears list). Items `.notif-item` (emoji circle + text + action button). Empty state `.notif-empty` "All caught up 🎉".
- **Interactions** (notif.js): bell click → open; scrim click → close; "Mark all read" → `NOTIFS.length=0; render()` (badge hides, empty shows). 3 seed notifs (👋 Helen / ☕ Shashank / 🏀 Nik).

This bell/dropdown is **shared across all tabs**; on Friends it's the only thing in `header-right`.

---

## 9. RN PORT NOTES (Reanimated 4 / expo-router recipes)

### 9.1 Entrance stagger (`.anim` rise)
- Per element: `opacity 0→1`, `translateY 12→0`, **duration 500ms, easing = `Easing.bezier(0.25, 0.1, 0.25, 1)` (CSS `ease`)**, with the **delay** values from §3.1.
- Reanimated: `entering={FadeInDown.duration(500).delay(D).easing(Easing.bezier(0.25,0.1,0.25,1))}` — but `FadeInDown` default offset isn't 12; use a custom entering or `useSharedValue` + `withDelay(D, withTiming(1, {duration:500, easing}))`. For exact 12px: build a custom `Animated.View` with `opacity` and `translateY` shared values, init to `0`/`12`, animate to `1`/`0` on mount with `withDelay`.
- Delays (ms): add-bar 50, REQUESTS 80, invite 100, YOUR FRIENDS 120, search 130, friends 160/200/240/280/320/360.
- **Gotcha:** the HTML staggers fire on every page mount. With expo-router, re-running the entrance on focus (not just first mount) matches the web reload behavior; decide per UX (web replays on navigation back since it's a full reload).

### 9.2 Friend-row press (`scale 0.985`, 0.18s) & buttons
- Use `Pressable` + Reanimated `useAnimatedStyle` scale, or `Pressable` with `style={({pressed})=>...}`. For the exact spring-free feel use `withTiming(pressed?0.985:1, {duration:180})`. add-btn → 0.92/180ms; pill-btn / act-btn / sheet-pling → 0.94|0.92|0.98 at 150ms; gear/bell → 0.92/200ms.

### 9.3 Location toggle (track 0.3s color + knob 0.3s overshoot)
- Track color: `withTiming(on ? '#22C55E' : '#c2c6d6', {duration:300})` via `interpolateColor`.
- Knob: `translateX` 0↔19 with **the overshoot curve `cubic-bezier(0.4,1.3,0.5,1)`**: `withTiming(on?19:0, {duration:300, easing:Easing.bezier(0.4,1.3,0.5,1)})`. (A spring is tempting but the source is a fixed 300ms cubic with overshoot — match the bezier, not a spring, for exactness.) Knob 22×22, absolute `left:2.5, top:2.5`, track 46×27 radius 14, shadow `0 2px 5px rgba(0,0,0,0.25)`.
- **Gotcha — event isolation:** the toggle must NOT trigger the row's open-profile press. Put the toggle in its own `Pressable` that is a sibling (not descendant) of the row's touch target, OR render the row content (avatar+info) inside one inner `Pressable` for `openProfile` and the toggle as a separate `Pressable`; RN press bubbling differs from DOM. The HTML relies on `stopPropagation()` — in RN, separate press targets are cleaner than trying to stop bubbling.

### 9.4 Profile bottom sheet (THE trickiest)
- **Slide:** `translateY` from `sheetHeight*1.1` → `0`, `withTiming(..., {duration:400, easing:Easing.bezier(0.32,0.72,0,1)})`. Use `onLayout` to measure sheet height (the `110%` is relative to the sheet's own height). Close = reverse with same config; then unmount after it settles.
- **Scrim:** `opacity` 0→1 `withTiming({duration:320, easing:Easing.ease})` (CSS `ease` ≈ `Easing.inOut(Easing.quad)` is close; for exactness use `Easing.bezier(0.25,0.1,0.25,1)`). Scrim (320ms) finishes before sheet (400ms) — keep the durations distinct.
- Implement with `react-native-reanimated` directly (not RN `Modal`'s built-in slide, whose timing you can't match). Wrap in a portal/absolute View over `.screen`. If using `Modal`, set `animationType="none"` and drive the slide yourself, else the 300ms platform slide will fight your 400ms curve. Bottom radius `32 32 46 46`; on Android, per-corner radii are supported; bottom 46 matches the screen — if you don't reproduce the device frame, bottom corners can be 0 (they're flush to the bottom edge).
- **No drag-to-dismiss in source** — tap scrim closes. Add a `Gesture.Pan` only if you want native polish (not required for parity).

### 9.5 Weekly grid
- Static grid, no animation. 5 columns: `width:32` day col + 4× `flex:1`, `gap:6`. Cells `height:30, borderRadius:9`. Colors: busy `#e7e9f3`, maybe `rgba(255,204,51,0.5)`, free `#22C55E`. **Render `maybe` as the literal rgba over the sheet's `#eef0fb` bg** (cells sit directly on the sheet bg, not a white card) so blending matches. Heads `MORN/AFT/EVE/NIGHT` 9.5px/700/#9094a6; days `Mon..Sun` 11.5px/700/#1d1f2b.

### 9.6 Search
- Controlled `TextInput`, `onChangeText` → `setQuery`. Filter `friends.filter(f => f.name.toLowerCase().includes(query.trim().toLowerCase()))`. No debounce (match instant web). Empty → "No friends match" centered (13px, #9094a6, padding 16). Placeholder `"🔍  Search your friends"` (two spaces), placeholderTextColor `#9094a6`. Input: bg #fff, radius 14, padding `13px 16px`, font 15, shadow `0 4px 16px rgba(91,97,232,0.06)`.

### 9.7 Sticky footer / nav
- `.nav` is `position:absolute; bottom:0` and the content has `bottom-pad:110px`. In RN, render the nav as an absolutely-positioned `BlurView` overlay (`expo-blur`, `intensity≈22, tint="light"`, plus `rgba(255,255,255,0.92)` overlay) above a `ScrollView` whose `contentContainerStyle` has `paddingBottom: 110`. Nav height 92, `borderTopWidth:1, borderTopColor:'rgba(0,0,0,0.04)'`, `paddingTop:14, paddingHorizontal:12`. Active = Friends (accent #5b61e8 text + filled nav-dot, stroke-width 2.2); others gray #9094a6 stroke-width 2.
- **Gotcha:** RN `backdrop-filter` doesn't exist; you must use `BlurView`. If blur is too costly, a solid `rgba(255,255,255,0.97)` is an acceptable near-match against the light lavender bg.

### 9.8 Notif dropdown
- Same scale/translate transition as web: card `transform-origin: top right`, closed `translateY(-12) scale(0.96) opacity 0` → open `translateY(0) scale(1) opacity 1`, `withTiming(duration:260, easing:Easing.bezier(0.32,0.72,0,1))`; scrim opacity 0→1 over 250ms. Position `top:62, left:16, right:16`. Badge `#ff3b30`, white 2px ring.

---

## 10. "Inherited but UNUSED on Friends" (do not render on this screen)
These CSS rules exist in `styles.css` but the Friends markup never uses them; they belong to Home (`index.html`):
- `.f-dot` / `.f-dot.free|busy|offline` (status dot) — Friends rows show an **avatar**, not a dot.
- `.f-timer` / `.f-timer.away` (countdown pill) — no timer on Friends.
- `.sort-row`, `.sort-chip`, `.sort-menu`, `.sort-opt` and `cycleSort`/`sortFriends` (profile.js) — no sort UI on Friends.
- `.app-name`, `.gear` as a settings gear — Friends uses `.page-title` + the bell only.

---

## 11. EXACT VALUE QUICK-REFERENCE (copy table)

| Property | Value |
|---|---|
| screen bg / sheet bg | `#eef0fb` |
| card white | `#ffffff` |
| 140° gradient | `#7c83f0 → #6a6fe8` |
| accent | `#5b61e8` |
| free/green | `#22C55E` |
| busy/yellow | `#ffcc33` |
| offline/gray | `#c2c6d6` |
| text dark | `#1d1f2b` |
| text gray | `#9094a6` |
| card shadow (rows/search) | `0 4px 16px rgba(91,97,232,0.06)` |
| avatar | 44×44, radius 50%, font 16/700 #fff |
| sheet-avatar | 86×86, font 30/700, shadow `0 10px 26px rgba(106,111,232,0.4)` |
| toggle track | 46×27 r14; off `#c2c6d6` / on `#22C55E` |
| toggle knob | 22×22 r50%, left/top 2.5, travel 19, shadow `0 2px 5px rgba(0,0,0,0.25)` |
| friend row | bg #fff, r20, pad `14 16`, gap 14, mb 12 |
| section label | 14/700 #9094a6, ls 0.2, margin `24 4 12` |
| rise anim | 500ms `ease` (`cubic-bezier(.25,.1,.25,1)`), translateY 12→0, opacity 0→1 |
| friend delays | 160,200,240,280,320,360 ms (+40 step) |
| header delays | add-bar 50, REQUESTS 80, invite 100, YOURFRIENDS 120, search 130 |
| sheet slide | `translateY 110%→0`, 400ms `cubic-bezier(.32,.72,0,1)` |
| scrim fade | opacity 0→1, 320ms ease |
| toggle anims | track bg 300ms; knob transform 300ms `cubic-bezier(.4,1.3,.5,1)` |
| press scales | add-btn .92/180 · pill .94/150 · friend .985/180 · gear .92/200 · act .92/150 · pling .98/150 |
| wk-cell colors | busy `#e7e9f3` · maybe `rgba(255,204,51,0.5)` · free `#22C55E` |
| nav | h92, bg `rgba(255,255,255,0.92)` + blur 20, borderTop `1px rgba(0,0,0,0.04)` |
| bottom-pad | 110px |

End of spec.
