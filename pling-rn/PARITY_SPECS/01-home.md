# Home Screen — Pixel-and-Timing-Exact Parity Spec

Source of truth: `/Users/wd/Documents/GitHub/pling_v0/index.html` (1449 lines) + `/Users/wd/Documents/GitHub/pling_v0/styles.css` (420 lines) + injected `nav.js` (bottom nav) + `notif.js` (bell + dropdown). Every number below is quoted verbatim from those files. Target: React Native (Expo, Reanimated 4, expo-router) indistinguishable from the HTML.

## 0. Design tokens (`:root`, styles.css 2–16)

```
--bg-page:    #0a0a0f   (phone bezel page bg — not used in RN device)
--app-bg:     #eef0fb   (screen background, sheet bg, notif card bg)
--card-white: #ffffff
--grad-start: #7c83f0
--grad-end:   #6a6fe8
--accent:     #5b61e8
--free:       #22C55E   (green — availability ONLY)
--color-free: #22C55E   (alias)
--busy:       #ffcc33   (yellow)
--offline:    #c2c6d6   (gray)
--text-dark:  #1d1f2b
--text-gray:  #9094a6
--shadow:     rgba(91, 97, 232, 0.12)
```
Font family: `'SF Pro Display', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`. All `box-sizing: border-box`, `-webkit-font-smoothing: antialiased`, margins/padding reset to 0. In RN, all sizes below are px == dp (use them directly).

Device frame (HTML only; the `.phone`/`.notch`/`.status-bar`/`.home-bar` chrome is the simulated phone — in real RN it is the OS, so SKIP the bezel, but keep the in-app status bar style if you mock it): `.screen` is `width:100%; height:100%; background:#eef0fb; border-radius:46px; overflow:hidden; flex-direction:column`. The 46px radius is what the scrims/backdrops inherit (`border-radius:46px` on full-bleed overlays) — in RN a full-screen overlay has no rounded corners, drop the 46px.

---

## 1. LAYOUT TREE (top → bottom)

```
SafeArea / screen (flex column, bg #eef0fb)
├─ status-bar            (mock; skip in RN or use real StatusBar)
├─ header                (flex row, space-between, align center; padding 14px 26px 10px; flex-shrink:0)
│  ├─ app-name "Pling" + .bang "!"
│  └─ header-right #headerRight (flex row, align center, gap 10px, flex-shrink:0)
│     ├─ gear  .gear (settings)            ← static in HTML
│     └─ bell  .gear.bell (#bellBtn)       ← injected by notif.js at runtime, AFTER gear
│        └─ nav-ic > BELL svg + nav-badge (#bellBadge, red count)
├─ content              (flex:1; overflow-y:auto; padding 6px 22px 0)   ← THE SCROLLVIEW
│  ├─ hero .anim #hero  (status card; animation-delay 0.05s)
│  │  ├─ hero-bubble b1 / b2 / b3 (absolute, z0)
│  │  ├─ hero-top (flex row, space-between, align flex-start, margin-bottom 11px)
│  │  │  └─ div > hero-label "Your status" + hero-status > #heroStatus "Busy"
│  │  ├─ slide-track #track (h66, relative, overflow hidden)
│  │  │  ├─ slide-fill #fill (absolute left/top/bottom, w58)
│  │  │  ├─ slide-hint.right #hintRight ("Slide to be free" + arrows ›››)
│  │  │  ├─ slide-hint.left  #hintLeft  (arrows ‹‹‹ + "Slide to be busy", opacity 0)
│  │  │  └─ slide-knob #knob (absolute, 56×56, z3, arrow svg)
│  │  └─ duration (flex row, align stretch, gap10)
│  │     └─ duration-pill (onclick openDur) > #durText "Free for 45 min" + chev ▾
│  ├─ feed-head .anim (animation-delay 0.10s; margin 24px 4px 12px)
│  │  └─ segmented #seg (width:100%) > seg-btn.active "Friends" / seg-btn "Invites" (each flex:1)
│  ├─ #invitesList .feed-list (display:none initially; filled by renderInvites())
│  └─ #friendList .feed-list
│     ├─ sort-row (margin 2px 2px 12px)
│     │  ├─ section-label "FRIENDS"
│     │  └─ sort-chip #homeSortChip > #homeSortLabel "Recommended" + tri ▾ + sort-menu(3 opts)
│     ├─ counter-card
│     │  ├─ counter-left > big "3 friends free" + sub "right now · good time to link up"
│     │  └─ counter-faces (3 avatars HY NL SC)
│     ├─ friend.anim ×6   (each: f-dot + f-info[f-name,f-loc] + f-timer)   delays 0.16→0.36
│     └─ (friend rows carry data-dist / data-free / data-rec for sorting)
│  └─ bottom-pad (height:150px)   ← inline override of the 110px default
├─ start-hangout button  (absolute; bottom 100px; left/right 22px; z20)   FAB "+ Start a hangout"
├─ nav #nav              (absolute bottom 0; injected by nav.js; 4 tabs)
├─ start-backdrop #startBackdrop  (absolute inset 0; z55)
├─ start-sheet #startSheet         (absolute bottom 0; z56; chooser)
├─ sheet-scrim #chScrim            (z40)
├─ sheet #chSheet                  (z41; detailed create form)
├─ toast #toast                    (absolute bottom 108px; z60)
├─ sheet-scrim #durScrim + sheet #durSheet      (duration picker)
├─ sheet-scrim #setScrim + sheet #setSheet      (settings, 5 sub-views)
├─ sheet-scrim #rtScrim  + sheet #rtSheet       (routine editor)
├─ home-bar             (mock; skip in RN)
└─ (runtime) notif-scrim #notifScrim + notif-card #notifCard  (injected by notif.js)
```

### Header (styles.css 73–106, 388)
- `.header`: `display:flex; justify-content:space-between; align-items:center; padding:14px 26px 10px; flex-shrink:0`.
- `.app-name`: `font-size:30px; font-weight:800; letter-spacing:-0.5px`. Gradient TEXT: `background:linear-gradient(120deg, var(--accent), #8a6ff0)` clipped to text (transparent fill). RN: use `MaskedView` over a `LinearGradient` (colors `['#5b61e8','#8a6ff0']`, 120deg → start `{x:0,y:1}` end `{x:1,y:0}` approx), or a `expo-linear-gradient` masked text.
- `.app-name .bang` ("!"): solid `#8a6ff0` (NOT gradient) — render the "!" as a separate solid-color Text concatenated after the gradient "Pling".
- `.header-right`: `display:flex; align-items:center; gap:10px; flex-shrink:0`.
- `.gear` (and `.bell` reuses it): `width:42px; height:42px; border-radius:14px; background:#fff; flex center; box-shadow:0 4px 14px rgba(91,97,232,0.12); cursor:pointer; transition:transform 0.2s; flex-shrink:0`. `:active { transform:scale(0.92) }`. Gear svg 22×22, stroke `#5b61e8`, stroke-width 2.
- Bell (notif.js): same `.gear` box. Inner `nav-ic` (position relative inline-flex) wraps a 22×22 bell svg (stroke `#5b61e8` width 2) + `.nav-badge` showing count `3`.
- `.nav-badge` (styles.css 213–225): `position:absolute; top:-6px; right:-9px; min-width:16px; height:16px; padding:0 4px; background:#ff3b30; color:#fff; font-size:10px; font-weight:700; line-height:1; border-radius:8px; flex center; box-shadow:0 0 0 2px rgba(255,255,255,0.92)` (the white ring → emulate with a 2px white border in RN). Badge text = `NOTIFS.length` (3); hidden when 0 (`display:none`).

### Content scroll (styles.css 108–113)
`.content { flex:1; overflow-y:auto; padding:6px 22px 0 }`, scrollbar hidden. → RN `ScrollView` with `contentContainerStyle={{ paddingTop:6, paddingHorizontal:22 }}`, `showsVerticalScrollIndicator={false}`. Note the bottom 150px pad spacer instead of bottom padding.

---

## 2. HERO STATUS CARD

### 2.1 `.hero` (index.html 10–19)
- `background: linear-gradient(140deg, #7c83f0, #6a6fe8)` (grad-start→grad-end). 140deg CSS → RN LinearGradient: `colors={['#7c83f0','#6a6fe8']}`, for 140deg use `start={{x:0,y:0}} end={{x:0.74,y:0.83}}` (approx; 140° measured clockwise-from-top → vector). 
- `border-radius:26px; padding:22px 20px; color:#fff; position:relative; overflow:hidden`.
- `box-shadow: 0 16px 36px rgba(106,111,232,0.4)`.
- `transition: background 0.5s ease, box-shadow 0.5s ease` — when toggling to Available the bg+shadow CROSSFADE over 500ms.

### 2.2 `.hero.available` (index.html 20–23)
- `background: linear-gradient(140deg, #43c96f, #2faf5c)` (green). 
- `box-shadow: 0 16px 36px rgba(52,199,89,0.4)`.
- RN: cannot animate gradient stops directly. Recipe: stack TWO absolute-fill LinearGradients (busy purple + available green) inside the hero; animate the green one's `opacity` 0→1 with `withTiming(500, Easing.ease)`. Animate the card's `shadowColor`/`shadowOpacity` separately, or accept the shadow swap on the same 500ms timing.

### 2.3 Background bubbles (index.html 26–44)
`.hero-bubble`: `position:absolute; border-radius:50%; background:rgba(255,255,255,0.12); pointer-events:none; z-index:0; will-change:transform,filter; transition:transform 0.8s cubic-bezier(0.22,1,0.36,1), background 0.5s ease`.

Base (Busy) positions:
| bubble | width | height | top | right | bottom | left | transition-delay |
|--------|-------|--------|-----|-------|--------|------|-----------------|
| b1 | 168 | 168 | -54 | -46 | — | — | 0s |
| b2 | 104 | 104 | — | — | -44 | -24 | 0.05s |
| b3 | 60 | 60 | 32 | — | — | 120 | 0.10s |

Available transforms (applied via `.hero.available .bN`):
| bubble | transform |
|--------|-----------|
| b1 | `translate(30px, 20px) scale(1.05)` |
| b2 | `translate(60px, -14px) scale(1.08)` |
| b3 | `translate(46px, 16px) scale(0.92)` |

- Each bubble GLIDES to the new layout over `0.8s cubic-bezier(0.22,1,0.36,1)`, staggered 0 / 0.05s / 0.1s.
- Motion blur pulse: `.hero-bubble.moving { animation: bubBlur 0.8s ease }`, `@keyframes bubBlur { 0%,100%{filter:blur(0)} 50%{filter:blur(4px)} }`. The `.moving` class is added by JS (`pulseBubbles()`) every settle, with a reflow to replay (see §5).
- RN recipe: each bubble = `Animated.View` with `translateX/translateY/scale` shared values. On settle: `translateX = withDelay(delayMs, withTiming(target, {duration:800, easing:Easing.bezier(0.22,1,0.36,1)}))` (and Y, scale). Delays: b1=0, b2=50, b3=100 ms. Blur: RN has no per-view animated blur cheaply — approximate with a brief `opacity` dip (e.g. `withSequence(withTiming(0.5,{duration:400}), withTiming(1,{duration:400}))`) or an `expo-blur` overlay toggled for 800ms; or skip (low risk, bubbles are subtle).

### 2.4 Hero content (index.html 46–50)
- `.hero-top, .slide-track, .duration { position:relative; z-index:1 }` (above bubbles).
- `.hero-top`: `flex row; justify-content:space-between; align-items:flex-start; margin-bottom:11px`.
- `.hero-label` "Your status": `font-size:12px; opacity:0.85; font-weight:500; margin-bottom:2px`.
- `.hero-status` (wraps `#heroStatus` "Busy"→"Available"): `font-size:25px; font-weight:700; letter-spacing:-0.4px`.

### 2.5 StatusSlider (index.html 52–105) — CRITICAL

**Track** `.slide-track #track`: `position:relative; height:66px; background:rgba(255,255,255,0.16); border-radius:33px; margin-bottom:13px; overflow:hidden; user-select:none; touch-action:none`.

**Fill** `.slide-fill #fill`: `position:absolute; top:0; left:0; bottom:0; width:58px; background:rgba(255,255,255,0.22); border-radius:33px; transition:width 0.05s linear`. Width tracks the knob (see math).

**Hint right** `.slide-hint.right #hintRight`: `position:absolute; top:0; right:0; bottom:0; display:flex; align-items:center; padding-right:24px; font-size:14px; font-weight:600; color:rgba(255,255,255,0.8); letter-spacing:0.3px; gap:4px`. Content: `Slide to be free` + `.arrows` (›››).

**Hint left** `.slide-hint.left #hintLeft`: overrides to `right:auto; left:0; padding-right:0; padding-left:24px; opacity:0`. Content: `.arrows` (‹‹‹) + `Slide to be busy`.

Hint visibility swap (index.html 81–82):
- Busy state: right hint opacity 1, left hint opacity 0.
- `.hero.available .slide-hint.right { opacity:0 }` and `.hero.available .slide-hint.left { opacity:1 }`.
- NOTE: hint opacity has NO explicit transition declared, so it snaps instantly on class toggle (the only animated thing is the knob `left`). RN: toggle opacity with `withTiming(0/1,{duration:0})` or just a state-driven instant swap — but to feel identical, keep it instant.

**Knob** `.slide-knob #knob` (index.html 84–99): `position:absolute; top:5px; left:5px; width:56px; height:56px; background:#fff; border-radius:50%; flex center; box-shadow:0 4px 12px rgba(0,0,0,0.22); cursor:grab; z-index:3; transition:left 0.32s cubic-bezier(0.34,1.4,0.5,1)`.
- `.slide-knob.dragging { transition:none }` — while dragging, NO transition (knob follows finger 1:1). On release, the 0.32s spring-y bezier eases knob to its settled left.
- Knob svg (22×22, stroke-width 2.4, arrow path `M5 12h14M13 6l6 6-6 6`): `stroke:var(--accent)` (#5b61e8); `transition:stroke 0.3s, transform 0.3s`.
- `.hero.available .slide-knob svg { stroke:var(--free) (#22C55E); transform:rotate(180deg) }` — arrow turns green and flips to point left, over 0.3s.

**Arrows** `.arrows { display:flex; gap:1px }`, `.arrows span { animation:pulse 1.4s infinite }`, child2 delay 0.2s, child3 delay 0.4s. `@keyframes pulse { 0%,100%{opacity:0.3} 50%{opacity:1} }`. RN: 3 chevron Texts, each `opacity = withRepeat(withSequence(withTiming(1,{duration:700}), withTiming(0.3,{duration:700})), -1)` with `withDelay(0/200/400)` start offset. (pulse is symmetric 0.3→1→0.3 over 1.4s.)

#### Knob math (index.html 908–916)
```
KNOB = 56, PAD = 5
maxX()  = track.clientWidth - KNOB - PAD*2      // = trackWidth - 56 - 10
setKnob(x): x = clamp(x, 0, maxX());
            knob.left = (PAD + x) px             // 5 .. 5+maxX
            fill.width = (KNOB + x) px           // 58? no — 56+x; (CSS base width 58 is overwritten)
```
NOTE: fill default CSS width is 58px but `setKnob` overwrites it to `KNOB + x = 56 + x`. So at rest-busy (x=0) fill width is set to 56px by JS once a drag/settle occurs; the static 58 only shows before first interaction. Match `56 + x`.

#### Drag handlers (index.html 989–1022)
- `pointerDown`: `dragging=true`, add `.dragging` (kills transition), `preventDefault`.
- `pointerMove`: if dragging, `x = clientX - track.left - KNOB/2`, `setKnob(x)` (no animate → instant, fill follows via its own 0.05s linear).
- `pointerUp`: `dragging=false`, `x = clientX - track.left - KNOB/2`, `settle(x > maxX()/2)` — **midpoint flip**: released past half → Available, else Busy.
- `track` click (not on knob): `settle(!available)` — tapping the track toggles.

#### `settle(toAvailable)` (index.html 929–945)
```
available = toAvailable
knob.remove('dragging')          // re-enables left transition (0.32s bezier)
pulseBubbles()                   // blur replay on bubbles
if toAvailable:
    hero.add('available'); heroStatus='Available'; setKnob(maxX(), true); startTimer()
else:
    hero.remove('available'); heroStatus='Busy'; setKnob(0, true); stopTimer()
    durText = durLabel           // restore planned label
```

**RN slider recipe:** Track width is dynamic (measure via `onLayout`). `maxX = trackW - 66`. Use a `Gesture.Pan()` on the knob (`useAnimatedStyle` → `left: PAD + x`). During pan set `dragging.value=true` (transition off → drive `left` directly from gesture, no spring). On end: `dragging=false`, compute `settle = x > maxX/2`, then `x.value = withTiming(settle?maxX:0, {duration:320, easing:Easing.bezier(0.34,1.4,0.5,1)})`. Fill width = `56 + x` (derived). The bezier `(0.34,1.4,0.5,1)` has a control point >1 → overshoot; `Easing.bezier` handles it, or use `withSpring` tuned to overshoot ~small. Track tap = `Gesture.Tap()` → toggle. Arrow stroke color + rotate(180) animate over 300ms (`withTiming(duration:300)`), use `Easing` default ease.

### 2.6 Duration pill + countdown (index.html 107–118, 412–417, 947–987)
`.duration { display:flex; align-items:stretch; gap:10px }`.
`.duration-pill`: `flex:1.5; background:rgba(255,255,255,0.16); border-radius:13px; padding:10px 14px; flex row space-between align center; font-size:13px; font-weight:500; cursor:pointer; white-space:nowrap`. `.chev` opacity 0.7, font-size 12px. Tap → `event.stopPropagation(); openDur()` (stopPropagation so it doesn't trigger the track/settle).

**State + timer logic:**
```
durTimer=null, durLeft=0, durTotal=2700 (seconds; null = open-ended), durLabel='Free for 45 min'

parseDurSecs(str):
    h = /(\d+)\s*hr/  ; m = /(\d+)\s*min/
    if !h && !m → return null          // unparseable → open-ended
    return (h? +h[1]*3600:0) + (m? +m[1]*60:0)

fmtCountdown(s):
    hh=floor(s/3600), mm=floor((s%3600)/60), ss=s%60, p=n=>pad2(n)
    return hh>0 ? `${hh}:${p(mm)}:${p(ss)}` : `${mm}:${p(ss)}`

setDuration(label, secs): durLabel=label; durTotal=secs;
    if available → startTimer()  else → durText=durLabel

stopTimer(): clearInterval(durTimer); durTimer=null

startTimer():
    stopTimer()
    if durTotal==null → durText='Available · no timer'; return
    durLeft=durTotal; durText=`Free · ${fmtCountdown(durLeft)} left`
    durTimer = setInterval(() => {
        durLeft--
        if durLeft<=0 { stopTimer(); settle(false); return }   // AUTO-OFF flips to Busy
        durText=`Free · ${fmtCountdown(durLeft)} left`
    }, 1000)
```
Pill text states: Busy → `durLabel` (e.g. "Free for 45 min"). Available+timed → `Free · 29:58 left` (counts down each 1000ms). Available+open → `Available · no timer`. Auto-off at 0 → `settle(false)` reverts to Busy + restores durLabel.

**RN:** `useEffect` with `setInterval(…,1000)` keyed on `available`; clear on unmount/Busy. Keep ticking even if app backgrounds? HTML uses wall-clock-naive setInterval (drifts on background). Match by recomputing from a stored end timestamp on foreground if you want robustness, but for parity a plain 1000ms interval is faithful.

---

## 3. SEGMENTED CONTROL + DE-ANIM TRICK

### Segmented (index.html 145–154, 420–425)
`.feed-head { flex row; align-items:center; justify-content:space-between; gap:10px; margin:24px 4px 12px }`.
`.segmented { display:inline-flex; background:#e6e8f5; border-radius:13px; padding:3px; gap:3px }` (here `width:100%` inline).
`.seg-btn`: `border:none; background:transparent; font-size:13.5px; font-weight:700; color:var(--text-gray); padding:7px 18px; border-radius:10px; cursor:pointer; transition:color 0.2s, background 0.2s, box-shadow 0.2s` (each `flex:1`).
`.seg-btn.active`: `background:#fff; color:var(--accent); box-shadow:0 2px 8px rgba(91,97,232,0.16)`.

### `setSeg(seg)` (index.html 1054–1064)
- Toggle `.active` on the matching button.
- Show matching list (`friendList` / `invitesList`) via `display`, hide the other.
- If `invites` → `renderInvites()` first.
- Then `deAnim(shown); reanim(shown)`.

### feed-list entrance (index.html 157–158)
`.feed-list { animation: fadeUp 0.28s ease both }`, `@keyframes fadeUp { from{opacity:0; transform:translateY(8px)} to{opacity:1; transform:translateY(0)} }`. So each time a list becomes visible the whole list fades up 8px over 280ms ease.

### The de-anim / re-anim trick (index.html 1067–1079) — IMPORTANT
The friend rows use one-shot `.anim` (rise, see §4) that ends at opacity 1. But CSS one-shot animations RE-RUN (back to opacity:0) if the element is hidden then re-shown. Fix:
```
deAnim(el): for each .anim child: remove 'anim' class; style.animation='none'; opacity='1'; transform='none'  // freeze visible
reanim(el): el.remove('feed-list'); void el.offsetWidth (reflow); el.add('feed-list')  // replays the 280ms fadeUp on the container only
```
So: child rows are frozen-visible (their stagger only plays on the very first paint), and the CONTAINER replays the 280ms `fadeUp` on each tab switch.
**RN port:** This trick is a CSS-replay hack. In RN: run the per-row staggered `rise` ONCE on first mount only (guard with a ref). On tab switch, animate the whole list container with a fadeUp (`opacity 0→1`, `translateY 8→0`, `withTiming(280, Easing.ease)`) and render rows already-visible. Do NOT re-stagger rows on switch.

---

## 4. ENTRANCE ANIMATION (`.anim` rise)

`.anim { opacity:0; transform:translateY(12px); animation:rise 0.5s forwards }` (styles.css 238–239).
`@keyframes rise { to { opacity:1; transform:translateY(0) } }`.
Elements with `.anim` and their `animation-delay` (inline):
| element | delay |
|---------|-------|
| `#hero` | 0.05s |
| `.feed-head` | 0.10s |
| friend Helen Yan | 0.16s |
| friend Nik Lako | 0.20s |
| friend Ansh Gupta | 0.24s |
| friend Shashank | 0.28s |
| friend Jeffery | 0.32s |
| friend Tara | 0.36s |

Each: from `{opacity:0, translateY(12px)}` to `{opacity:1, translateY(0)}` over 500ms, `forwards` fill, default `ease` timing, staggered by the delay.
**RN:** on mount, each = `opacity:withDelay(delayMs, withTiming(1,{duration:500}))`, `translateY:withDelay(delayMs, withTiming(0,{duration:500}))`, start values opacity 0 / translateY 12. Run ONCE (see de-anim note). Easing default = `Easing.ease` (CSS `ease` = `cubic-bezier(0.25,0.1,0.25,1)` → `Easing.bezier(0.25,0.1,0.25,1)`).

---

## 5. FRIEND LIST + SORTING

### Sort row + chip (styles.css 241–276)
`.sort-row { flex row; align-items:center; justify-content:space-between; margin:24px 4px 12px }` (here inline `margin:2px 2px 12px`).
`.section-label`: `font-size:14px; font-weight:700; color:var(--text-gray); letter-spacing:0.2px` (margin reset to 0 in sort-row).
`.sort-chip`: `position:relative; inline-flex; align-items:center; gap:5px; font-size:12.5px; font-weight:700; color:var(--accent); background:rgba(91,97,232,0.09); padding:6px 11px; border-radius:11px; cursor:pointer; user-select:none; letter-spacing:0.1px`.
`.sort-chip .tri { font-size:9px; transition:transform 0.2s }`; `.sort-chip.open .tri { transform:rotate(180deg) }` (▾ flips over 200ms).
`.sort-menu`: `position:absolute; top:calc(100% + 6px); right:0; background:#fff; border-radius:14px; padding:6px; box-shadow:0 12px 32px rgba(91,97,232,0.20); z-index:30; min-width:158px; display:none`. `.sort-menu.open { display:block; animation:rise 0.18s forwards }` (the 12px-rise reused, 180ms).
`.sort-opt`: `padding:9px 12px; border-radius:9px; font-size:13.5px; font-weight:600; color:var(--text-dark); flex row space-between`. `:active { background:rgba(91,97,232,0.06) }`. `.sort-opt.sel { color:var(--accent); background:rgba(91,97,232,0.09) }`. `.tick` opacity 0 → `.sel .tick` opacity 1.
3 options: Recommended (sel by default) / Distance / Time free.

### Sort logic (index.html 1181–1217)
```
SORT_CFG = { home:{list:'friendList', sel:'.friend'}, chs:{list:'chFriendList', sel:'.pa-frow'} }
SORT_LABEL = { rec:'Recommended', dist:'Distance', time:'Time free' }
applySort(scope,mode): re-sort rows by
   dist → data-dist ascending
   time → data-free ascending
   rec  → data-rec  ascending
   (reorders DOM via appendChild)
toggleSort: opens/closes the chip's menu; closes any other open chip first.
pickSort(scope,mode,el): mark opt .sel, set label text, applySort, close menu.
document click outside .sort-chip → close all open chips.
On load: <script>applySort('home','rec')</script> runs once (index.html 1447).
```
**RN:** keep `friends` array in state; sort comparator by `dist`/`free`/`rec` numeric ascending; menu is a small absolute dropdown (animate in with the 180ms rise = opacity 0→1 + translateY 12→0). Tri rotate 180 over 200ms.

### Friend data (data-* attrs; index.html 448–476)
| name | dist | free (min) | rec | dot | loc | timer |
|------|------|-----|-----|-----|-----|-------|
| Helen Yan | 0.3 | 30 | 1 | free | Thompson Library · 0.3 mi | free 30m |
| Nik Lako | 0.8 | 60 | 2 | free | RPAC Gym · 0.8 mi | free 1h |
| Ansh Gupta | 1.2 | 9999 | 4 | busy | Class until 3:30 · 1.2 mi | away |
| Shashank Chanomulu | 6800 | 15 | 3 | free | Hunza Valley, Pakistan · 6800 mi | free 15m |
| Jeffery Epstein | 0.6 | 9999 | 5 | busy | Studying · Hagerty · 0.6 mi | away |
| Tara Whitfield | 2.1 | 9999 | 6 | offline | Offline · 2.1 mi | (no timer) |
(`9999` = "no free time" sentinel so they sort last by time.) Each row `onclick=openProfile('Name')` (profile.js — out of scope for this screen, covered in profile spec).

### Friend row (styles.css 122–148)
`.friend { background:#fff; border-radius:20px; padding:14px 16px; flex row align-center gap14; margin-bottom:12px; box-shadow:0 4px 16px rgba(91,97,232,0.06); transition:transform 0.18s; cursor:pointer }`. `:active { transform:scale(0.985) }`.
`.f-dot { width:13px; height:13px; border-radius:50%; flex-shrink:0 }`; `.free`→#22C55E, `.busy`→#ffcc33, `.offline`→#c2c6d6.
`.f-info { flex:1; min-width:0 }`; `.f-name { font-size:16px; font-weight:600; color:#1d1f2b }`; `.f-loc { font-size:13px; color:#9094a6; margin-top:1px }`. `.f-loc .dist { color:#5b61e8; font-weight:600 }`.
`.f-timer { font-size:12px; font-weight:600; color:#22C55E; background:rgba(52,199,89,0.1); padding:5px 10px; border-radius:10px; flex-shrink:0 }`. `.f-timer.away { color:#9094a6; background:#f0f1f6 }`.

### Counter card (index.html 159–170, 441–447)
`.counter-card { flex row align-center space-between gap12; background:rgba(255,255,255,0.72); border:1px solid rgba(91,97,232,0.08); border-radius:22px; padding:15px 18px; box-shadow:0 4px 16px rgba(91,97,232,0.06); margin-bottom:12px }`.
`.big { font-size:20px; font-weight:800; letter-spacing:-0.4px; color:var(--accent); white-space:nowrap }` "3 friends free".
`.sub { font-size:12.5px; font-weight:500; color:var(--accent); opacity:0.62; margin-top:2px }` "right now · good time to link up".
`.counter-faces { display:flex; flex-shrink:0 }`; `.avatar` here: `width:32px; height:32px; font-size:11.5px; border:2.5px solid #f4f5fc; margin-left:-9px; background:rgba(91,97,232,0.14); color:var(--accent); flex center; border-radius:50%; font-weight:700`. First avatar `margin-left:0`. (Overlapping stack HY/NL/SC.)
Base `.avatar` (styles.css 151–158) used elsewhere: `44×44; border-radius:50%; font-size:16px; font-weight:700; color:#fff; background:linear-gradient(140deg,#7c83f0,#6a6fe8)` — but counter/inv/joiner avatars override size/border/color as above.

---

## 6. FAB "Start a hangout" (index.html 171–173, 483)
`.start-hangout { position:absolute; bottom:100px; left:22px; right:22px; background:var(--accent); color:#fff; border:none; border-radius:18px; padding:16px; font-size:16px; font-weight:700; cursor:pointer; box-shadow:0 12px 30px rgba(91,97,232,0.5); z-index:20; transition:transform 0.15s }`. `:active { transform:scale(0.98) }`. Tap → `openStart()`.
RN: absolute-positioned button above the bottom nav (nav height 92, FAB bottom 100). `onPressIn/Out` → scale 0.98 (`withTiming(150)`).

---

## 7. START-A-HANGOUT CHOOSER (bottom sheet) (index.html 237–257, 487–506, 1141–1160)

### Backdrop `.start-backdrop #startBackdrop`
`position:absolute; inset:0; background:rgba(20,18,40,0.4); border-radius:46px; opacity:0; pointer-events:none; transition:opacity 0.3s; z-index:55`. `.show { opacity:1; pointer-events:auto }`. Tap → `closeStart()`.

### Sheet `.start-sheet #startSheet`
`position:absolute; left:0; right:0; bottom:0; width:100%; background:#fff; border-top-left-radius:28px; border-top-right-radius:28px; box-shadow:0 -16px 40px rgba(0,0,0,0.18); transform:translateY(100%); transition:transform 0.36s cubic-bezier(0.32,0.72,0,1); z-index:56; padding:4px 22px 22px`. `.show { transform:translateY(0) }`.
- **Slide-in: 360ms, `cubic-bezier(0.32,0.72,0,1)`** (the iOS-sheet easing). Backdrop fades 300ms.
`.start-handle { width:40px; height:5px; border-radius:3px; background:#d3d6e6; margin:8px auto 16px }`.

### Suggestion banner `.sugg-banner`
`flex row align-center gap12; background:rgba(91,97,232,0.08); border:1.5px solid rgba(91,97,232,0.28); border-radius:18px; padding:14px 16px`. `.t1` "⚡ SUGGESTED": `font-size:11px; font-weight:700; color:var(--accent); letter-spacing:0.4px`. `.t2` "RPAC Gym": `font-size:16px; font-weight:800; color:var(--text-dark); margin-top:1px`. `.sugg-send` (→ button): `width:42px; height:42px; border-radius:50%; background:var(--accent); color:#fff; font-size:20px; box-shadow:0 6px 16px rgba(91,97,232,0.3)`; `:active { transform:scale(0.92) }`. Tap → `quickSend()` → `closeStart(); flash('Plinged RPAC Gym to your circle ⚡')`.

### Category divider + grid
`.cat-divider { text-align:center; font-size:12px; font-weight:600; color:var(--text-gray); margin:12px 0 10px }` "Or choose a category".
`.cat-grid { display:grid; grid-template-columns:1fr 1fr; gap:10px }`.
`.cat-btn { background:#f4f5fa; border:none; border-radius:16px; padding:18px 12px; font-size:15px; font-weight:700; color:var(--text-dark); flex row align-center gap10 justify-center; transition:transform 0.15s }`. `.e` font-size 22px. `:active { transform:scale(0.97) }`.
4 buttons: 🍔 Food / ☕ Coffee / 📚 Study / 🎮 Games → `pickCat(emoji,name)`.
`.cat-custom { width:100%; margin-top:10px; background:#fff; border:1.5px solid #DCD6F7; border-radius:16px; padding:18px 12px; font-size:15px; font-weight:700; flex row align-center gap10 justify-center; transition:transform 0.15s, border-color 0.2s }` "✏️ Custom" → `openCustom()`.

### Chooser JS
`openStart()`: add `.show` to backdrop + sheet. `closeStart()`: remove. `pickCat(emoji,name)`: closeStart, set `chEmoji`, mark matching `.ch-emoji.sel`, `openCreate()`, set chName=name. `openCustom()`: closeStart, select first emoji (☕), chEmoji='☕', openCreate, blank chName.

**RN:** `Modal` or absolute overlay. Animate `translateY` of sheet from `sheetHeight`→0 with `withTiming(360,{easing:Easing.bezier(0.32,0.72,0,1)})`; backdrop opacity 0→1 `withTiming(300)`. On close reverse. Cat grid = 2-col View with flex rows.

---

## 8. CREATE-HANGOUT DETAILED FORM (`.sheet #chSheet`) (index.html 195–235, 508–577, 1162–1255)

### Sheet container (`#chSheet`)
Uses base `.sheet` (styles.css 291–303) PLUS overrides (index.html 231–234):
- base: `position:absolute; left:0; right:0; bottom:0; background:var(--app-bg); border-radius:32px 32px 46px 46px; padding:8px 22px 30px; max-height:90%; overflow-y:auto; transform:translateY(110%); transition:transform 0.4s cubic-bezier(0.32,0.72,0,1); z-index:41; box-shadow:0 -20px 50px rgba(0,0,0,0.2)`. `.open { transform:translateY(0) }`.
- `#chSheet` override: `max-height:96%; min-height:70%; display:flex; flex-direction:column`. `#chScroll { overflow-y:auto; flex:1 }` (inner scroll). Footer sticky (below).
- **NOTE the sheet slide is 400ms (`0.4s`) here vs 360ms for the chooser** — keep them distinct.

### Scrim `.sheet-scrim #chScrim`
`position:absolute; inset:0; background:rgba(20,18,40,0.42); border-radius:46px; opacity:0; pointer-events:none; transition:opacity 0.32s ease; z-index:40`. `.open { opacity:1; pointer-events:auto }`.

### Handle + title
`.sheet-handle { width:40px; height:5px; border-radius:3px; background:#d3d6e6; margin:8px auto 16px }`. `.ch-title { font-size:20px; font-weight:800; color:#1d1f2b; text-align:center; margin-bottom:6px }` "Start a hangout".

### Labels + inputs
`.ch-label { font-size:12px; font-weight:700; color:var(--text-gray); letter-spacing:0.3px; margin:16px 2px 8px }` (uppercase content). `.ch-input { width:100%; border:none; background:#fff; border-radius:13px; padding:13px 15px; font-size:15px; color:#1d1f2b; box-shadow:0 3px 12px rgba(91,97,232,0.05) }`.

### Emoji row (single row, index.html 199–202, 515–522)
`.ch-acts { display:flex; gap:8px }`. `.ch-emoji { flex:1; height:50px; border-radius:14px; background:#fff; flex center; font-size:22px; border:1.5px solid transparent; box-shadow:0 3px 12px rgba(91,97,232,0.05); transition:border-color 0.15s, background 0.15s }`. `.sel { border-color:var(--accent); background:rgba(91,97,232,0.07) }`. 6 emojis: ☕(sel) 🏀 🍜 📚 🎮 ✨ → `pickCh('emoji',this,e)`.

### Name/place inputs
`#chName` placeholder "Name it (e.g. Coffee run)" maxlength 28, margin-top 9px. `#chPlace` placeholder "Add a place" maxlength 32.

### When / How long chips
`.ch-chips { display:flex; gap:8px }`. `.ch-chip { flex:1; text-align:center; background:#fff; border:1.5px solid transparent; border-radius:12px; padding:10px 4px; font-size:13px; font-weight:600; color:#1d1f2b; box-shadow:0 3px 12px rgba(91,97,232,0.05) }`. `.sel { border-color:var(--accent); background:rgba(91,97,232,0.07); color:var(--accent) }`.
- When `#chWhen`: Now(sel) / +30 min / +1 hr.
- Dur `#chDur`: 30 min / 1 hr(sel) / 2 hr.
`pickCh(kind,el,val)`: clear sibling `.sel`, add to el; set `chEmoji`/`chWhen`/`chDur`.

### WHO'S COMING — pills (index.html 207–226, 538–546)
`.pa-chips { display:flex; flex-wrap:wrap; gap:7px }`. `.pa-pill { inline-flex align-center gap5; background:#fff; border:1.5px solid #e7e9f3; color:#1d1f2b; border-radius:11px; padding:7px 11px; font-size:12.5px; font-weight:700; transition:background 0.2s, color 0.2s, border-color 0.2s, box-shadow 0.2s }`. `::before { content:'+'; font-weight:800; color:var(--accent) }`.
`.pa-pill.on { background:var(--accent); border-color:var(--accent); color:#fff; box-shadow:none }`; `.on::before { content:'✓'; color:#fff }` (the +/✓ swap).
`.pa-pill.near { border-color:rgba(34,197,94,0.45); box-shadow:0 0 0 2px rgba(34,197,94,0.16), 0 2px 8px rgba(34,197,94,0.14) }` — **green glow** ring for nearby friends. 3 `.near` pills (Colin M., Tara W., Priya N.) + 2 plain (Lifting Monkeys, Study Crew). Each `onclick=this.classList.toggle('on')`.
**RN:** pill renders "+"/"✓" prefix Text by `on` state; `near` = 2px green border ring + green shadow. Toggle bg/text/border with `withTiming(200)`.

### Search-all friends (index.html 214–226, 546–572)
`.pa-allbtn { width:100%; margin-top:13px; background:#fff; color:var(--accent); border:1.5px solid var(--accent); border-radius:14px; padding:15px; font-size:15px; font-weight:800; transition:background 0.2s, transform 0.15s }`. `:active { background:rgba(91,97,232,0.07); transform:scale(0.99) }`. Text toggles "Search all friends" ↔ "Close friend search".
`chToggleAll()`: show/hide `#chAllWrap`, swap btn text, focus `#chSearch` when opening.
`#chAllWrap` (display:none default): search input + sort-row (ALL FRIENDS + sort-chip `chs` scope) + `#chFriendList` (9 `.pa-frow` rows) + `#chNoMatch` "No friends match".
`.pa-frow { flex row align-center gap11; background:#fff; border:1px solid #eef0f7; border-radius:14px; padding:9px 12px; margin-bottom:8px }`. `.avatar` here 38×38 font 13px. `.who .n { font-size:14.5px; font-weight:600 }`; `.who .s { font-size:12px; color:var(--text-gray); margin-top:1px }`; `.s.free { color:var(--free); font-weight:600 }`. `.frow-dist { color:var(--text-gray); font-weight:500 }`.
`.pa-addb { background:var(--accent); color:#fff; border-radius:10px; padding:7px 14px; font-size:13px; font-weight:700; transition:transform 0.15s, background 0.2s, color 0.2s }`. `:active { scale(0.93) }`. `.added { background:#e9ecf5; color:var(--free) }`.
`chFilter()`: case-insensitive substring match on `data-name`; toggle row display; show `#chNoMatch` if 0.
`chAdd(btn)`: toggle `.added`; text "Add" ↔ "Added ✓"; if added → `flash('Inviting '+name)`.
9 chFriendList rows (index.html 561–569) with data-name/dist/free/rec — Helen Yan, Nik Lako, Ansh Gupta, Shashank, Jeffery, Tara, Marco Diaz(3.4/9999/8), Priya Nair(0.9/45/3), Colin Ma(1.7/9999/9).

### Sticky footer (index.html 230–235, 574–576)
`.ch-footer { position:sticky; bottom:0; background:var(--app-bg); padding:12px 0 4px; margin-top:6px; box-shadow:0 -10px 16px -8px rgba(238,240,251,0.9) }`. `.ch-create { width:100%; background:var(--accent); color:#fff; border-radius:16px; padding:15px; font-size:16px; font-weight:700; box-shadow:0 10px 24px rgba(91,97,232,0.32) }` "Create hangout" → `createHangout()`.
**RN gotcha:** `position:sticky` has no RN equivalent. Implement the sheet as a flex column where `#chScroll` is `flex:1` ScrollView and the footer is a sibling View pinned at the bottom (so it stays put while content scrolls). The `0 -10px 16px -8px` shadow = a soft top shadow on the footer.

### Create JS
`openCreate()`: add `.open` to scrim+sheet; `chScroll.scrollTop=0`. `closeCreate()`: remove.
`createHangout()`: name = chName||'Hangout'; place = chPlace||'TBD'; `HANGOUTS.unshift({id:'h'+Date.now(), emoji:chEmoji, title, host:'You', place, when:chWhen.toLowerCase(), going:['ME'], you:'host'})`; clear inputs; closeCreate; `setSeg('invites')`; `flash('Hangout created 🎉')`. State defaults: `chEmoji='☕', chWhen='Now', chDur='1 hr'`.

---

## 9. INVITES FEED (index.html 175–194, 1081–1139)

Rendered into `#invitesList` by `renderInvites()`. Cards:
`.inv-card { background:#fff; border-radius:18px; padding:14px; margin-bottom:12px; box-shadow:0 4px 16px rgba(91,97,232,0.06) }`. `.dim { opacity:0.58 }` (for "cant").
`.inv-top { flex row align-center gap12 }`. `.inv-icon { width:42px; height:42px; border-radius:13px; background:rgba(91,97,232,0.1); flex center; font-size:21px; flex-shrink:0 }`. `.inv-title { font-size:15.5px; font-weight:700; color:#1d1f2b }`. `.inv-sub { font-size:12.5px; color:var(--text-gray); margin-top:1px }`. `.inv-titlerow { flex row align-center gap8 }`.
`.inv-pill { font-size:10px; font-weight:700; padding:3px 8px; border-radius:7px; flex-shrink:0 }`; variants: `.going{color:#22C55E;background:rgba(34,197,94,0.14)}` `.maybe{color:#c98a00;background:rgba(255,204,51,0.2)}` `.cant{color:#e23b3b;background:rgba(255,90,90,0.14)}` `.host{color:var(--accent);background:rgba(91,97,232,0.12)}`.
`.inv-faces { flex row; margin-top:8px }`; `.avatar` here 28×28 font 10.5px, margin-left -8px, border 2px solid #fff (first margin-left 0).
`.inv-rsvp { flex row gap8; margin-top:11px }`. `.inv-btn { flex:1; border:1.5px solid #e3e5ee; background:#fff; border-radius:11px; padding:9px 4px; font-size:13px; font-weight:700; color:var(--text-gray) }`. Selected: `.going.sel{bg accent,#fff}` `.maybe.sel{bg #ffcc33,#5b4b00}` `.cant.sel{bg #ff5a5a,#fff}`.

### Data + render
```
RANK = { host:0, going:1, maybe:2, cant:3, invited:9 }
HANGOUTS (5 seed): 
  1 ☕ Coffee run / Helen / Berry Café / now / [HY,SC] / invited
  2 🍜 Late dinner / Ansh / Kenny Rd / today 8pm / [AG,TW] / invited
  3 🏀 Pickup at RPAC / Nik / RPAC Gym / now / [NL,JE] / maybe
  4 🎮 Smash night / You / Your place / now / [JE,TW] / host
  5 🥪 Union lunch / Shashank / The Union / now / [SC] / cant
renderInvites(): split invited vs live(sorted by RANK asc).
   section "INVITES" (invited cards: title+sub+RSVP 3 buttons no sel)
   section "HAPPENING NOW" (live cards: titlerow+pill, sub, faces, RSVP unless host)
setRsvp(id,choice): remove 'ME' from going; if going push 'ME'; you=choice; renderInvites();
   toast: if going&&prev=='cant' → 'Pinged {host} — you're in 🎉'; else if prev=='invited' → 'Replied · {you're in|choice}'
```
RN: keep HANGOUTS in state, two `FlatList`/`map` sections, RSVP buttons mutate state.

---

## 10. TOAST (index.html 259–260, 1090–1094)
`.toast { position:absolute; bottom:108px; left:50%; transform:translateX(-50%) translateY(16px); background:var(--text-dark); color:#fff; font-size:13px; font-weight:600; padding:11px 18px; border-radius:14px; opacity:0; pointer-events:none; transition:opacity 0.25s, transform 0.25s; z-index:60; max-width:80%; text-align:center; box-shadow:0 10px 30px rgba(0,0,0,0.25) }`. `.show { opacity:1; transform:translateX(-50%) translateY(0) }`.
`flash(msg)`: set text, add `.show`, `clearTimeout(t._t)`; `t._t=setTimeout(()=>remove .show, 2200)` — **visible 2200ms** then fades out over 250ms. Slides up 16px + fades in over 250ms.
RN: shared `opacity`+`translateY` (16→0). On flash: `opacity=withTiming(1,250)`, `translateY=withTiming(0,250)`; after 2200ms `withTiming(0,250)` both. Cancel prior timeout on re-flash.

---

## 11. DURATION PICKER SHEET (`#durSheet`) (index.html 121–143, 582–599, 1024–1051)
Uses base `.sheet` (400ms `cubic-bezier(0.32,0.72,0,1)` slide, scrim 320ms) + `#durScrim`.
`.dur-title { font-size:20px; font-weight:800; color:#1d1f2b; text-align:center; margin-bottom:16px; letter-spacing:-0.3px }` "How long are you free?".
`.dur-opt { flex row align-center space-between; background:#fff; border-radius:14px; padding:15px 16px; margin-bottom:8px; font-size:15.5px; font-weight:600; color:#1d1f2b; box-shadow:0 3px 12px rgba(91,97,232,0.05); transition:transform 0.12s }`. `:active { transform:scale(0.985) }`. `.ck { color:var(--accent); opacity:0; font-size:15px }`; `.sel { color:var(--accent) }`; `.sel .ck { opacity:1 }`.
6 options: 15 min / 30 min / 45 min(sel) / 1 hr / 2 hr / "Until I turn it off"(openEnded).
`.dur-custom { flex; gap:10px; margin-top:4px }`; input flex:1 (placeholder "Custom — e.g. 90 min", maxlength 18); button bg accent, border-radius 12px, padding 0 18px, font 14px/700 "Set".
JS: `openDur/closeDur` add/remove `.open`; `pickDur(val,openEnded)`: setDurSel, `setDuration(openEnded?'Until I turn it off',null : 'Free for '+val, parseDurSecs(val))`, closeDur. `pickCustomDur()`: read trimmed value, setDurSel(null), `setDuration('Free for '+v, parseDurSecs(v))` (unparseable → open-ended), clear, close.

---

## 12. SETTINGS SHEET (`#setSheet`) — multi-category (index.html 262–303, 601–803, 1258–1291)
Uses base `.sheet` (400ms slide) + `#setScrim`. `openSettings()`: add `.open` to scrim+sheet, `setShowView('setMain')`. `closeSettings()`: remove.

### Sliding sub-views
`.set-view { display:none }`; `.set-view.active { display:block; animation:setSlideIn 0.28s cubic-bezier(0.32,0.72,0,1) }`. `@keyframes setSlideIn { from{opacity:0; transform:translateX(26px)} to{opacity:1; transform:none} }` — each view slides in 26px from the right over 280ms with the iOS easing.
`setShowView(id)`: remove `.active` from all `.set-view`, add to target, `scrollTop=0`.
5 views: `setMain` (menu), `setAccount`, `setSchedule`, `setNotif`, `setPrivacy`.
**RN:** render the active view with an entrance: `opacity 0→1` + `translateX 26→0`, `withTiming(280,{easing:Easing.bezier(0.32,0.72,0,1)})`. Back arrow → switch active view (no reverse anim in HTML; forward-only slide each time).

### Main menu
`.set-title { font-size:22px; font-weight:800; color:#1d1f2b; text-align:center; margin-bottom:4px; letter-spacing:-0.4px }`. `.set-menu { flex column; gap:10px; margin-top:16px }`. `.set-menurow { flex row align-center gap14; background:#fff; border-radius:16px; padding:15px 16px; box-shadow:0 4px 16px rgba(91,97,232,0.06); transition:transform 0.15s }` `:active{scale(0.99)}`. `.set-mi { 42×42; border-radius:12px; background:rgba(91,97,232,0.1); flex center; font-size:20px }`. `.set-mt .a { font-size:15.5px; font-weight:700; color:#1d1f2b }`; `.set-mt .b { font-size:12.5px; color:var(--text-gray); margin-top:1px }`. `.set-mchev { color:var(--text-gray); font-size:20px }` "›".
4 rows: 👤 Account / 📅 Schedule & Availability / 🔔 Notifications / 🔒 Privacy.

### Sub-view header
`.set-head { flex row align-center gap12; margin-bottom:4px }`. `.set-head .set-title { margin:0; text-align:left; flex:1 }`. `.set-back { 38×38; border-radius:12px; background:#f4f5fa; flex center; transition:transform 0.15s, background 0.2s }` `:active { scale(0.9); background:#e9ebf5 }`; back svg 20×20 chevron-left (stroke #5b61e8 width 2.4) → `setShowView('setMain')`.

### Account view (index.html 718–747)
`.acct-head { flex column align-center; margin:8px 0 4px }`. `.acct-avatar { position:relative; 88×88; border-radius:50%; background:linear-gradient(140deg,#7c83f0,#6a6fe8); background-size:cover; background-position:center; color:#fff; font-size:30px; font-weight:700; flex center; box-shadow:0 10px 26px rgba(106,111,232,0.4) }` showing initials "ME". `.acct-cam { position:absolute; bottom:-2px; right:-2px; 30×30; border-radius:50%; background:var(--accent); border:3px solid var(--app-bg); flex center }` (camera svg 15×15). `.acct-change { margin-top:11px; background:none; color:var(--accent); font-size:14px; font-weight:700 }` `:active{opacity:0.6}`.
Then `.cal-banner` rows: Display name (val #acctName "You", tap → `editName()` prompt), Phone number "+1 (614) 555-0142". `.set-signout { width:100%; margin-top:16px; background:#fff; color:#ff3b30; border-radius:16px; padding:15px; font-size:15px; font-weight:700; box-shadow:0 3px 12px rgba(255,59,48,0.1) }` `:active{scale(0.98)}`.
`changePhoto(input)`: set avatar `background-image`, hide initials, `flash('Profile photo updated 📸')`. `editName()`: `prompt`, update name+initials (first letters of words, max 2, upper), `flash('Name updated')`. RN: ImagePicker + a modal/Alert.prompt.

### cal-banner (shared row, index.html 265–273)
`.cal-banner { flex row align-center gap12; background:#fff; border-radius:18px; padding:14px 16px; box-shadow:0 4px 16px rgba(91,97,232,0.06); margin-top:8px }`. `.cal-icon { 42×42; border-radius:12px; background:rgba(91,97,232,0.1); flex center; font-size:20px }`. `.cal-txt .t { font-size:15px; font-weight:600; color:#1d1f2b }`; `.cal-txt .s { font-size:12.5px; color:var(--text-gray); margin-top:1px }`. `.val { font-size:13px; font-weight:600; color:var(--text-gray); flex-shrink:0 }`.

### Toggle switch (styles.css 160–181)
`.toggle { width:46px; height:27px; background:var(--offline); border-radius:14px; position:relative; transition:background 0.3s }`. `.on { background:var(--free) }`. Knob `::after { top:2.5px; left:2.5px; 22×22; border-radius:50%; background:#fff; transition:transform 0.3s cubic-bezier(0.4,1.3,0.5,1); box-shadow:0 2px 5px rgba(0,0,0,0.25) }`. `.on::after { transform:translateX(19px) }`.
**RN:** track bg `withTiming(300)` gray↔green; knob `translateX 0→19` with `Easing.bezier(0.4,1.3,0.5,1)` (overshoot) over 300ms. Used in Schedule(cal on), Notif(Plings/Nudges/Quiet on, Sounds off), Privacy(location off, active/read on), and each routine card.

### Schedule view (index.html 632–716)
cal-banner "Calendar synced / Auto-sets you busy during classes" + toggle ON. `.set-label { font-size:12.5px; font-weight:700; color:var(--text-gray); letter-spacing:0.3px; margin:22px 2px 10px }` "RECURRING ROUTINES". Then `#routineList` with 3 `.routine` cards + `.add-routine` "+ New routine".
`.routine { background:#fff; border-radius:20px; padding:16px; margin-bottom:10px; box-shadow:0 4px 16px rgba(91,97,232,0.06); transition:transform 0.15s }` `:active{scale(0.99)}`. `.r-top { flex row align-center gap12; margin-bottom:12px }`. `.r-icon { 46×46; border-radius:14px; flex center; font-size:23px; background:rgba(91,97,232,0.1) }`. `.r-title { font-size:16px; font-weight:700 }`; `.r-when { font-size:13px; color:var(--text-gray); margin-top:1px }`. `.r-bottom { flex row align-center space-between }`. `.days { flex; gap:5px }`; `.day { 26×26; border-radius:8px; flex center; font-size:11px; font-weight:700; background:#f0f1f6; color:var(--text-gray) }`; `.day.on { background:var(--accent); color:#fff }`. `.r-joiners .avatar { 28×28; font-size:10.5px; margin-left:-8px; border:2px solid #fff }`.
`.add-routine { width:100%; background:rgba(255,255,255,0.55); border:1.5px dashed var(--offline); color:var(--accent); border-radius:18px; padding:16px; font-size:15px; font-weight:600; transition:transform 0.15s }` `:active{scale(0.98)}`.
3 routine cards: 🏋️ Morning gym 7:00–8:00 AM days M/W/F (data-days 0,2,4) joiners NL,AG (on); 📚 Library study block 2:00–4:00 PM days T/T/S (1,3,6) HY,SC,JE (on); 🍜 Friday dinner 6:30 PM day F (4) TW,AG (off).

### Notifications view: 4 cal-banner rows ⚡Plings(on) 👋Nudges(on) 🔊Sounds(off) 🌙Quiet hours(on).
### Privacy view: 3 cal-banner rows 📍Share location(off) 🟢Show active(on) 👁️Read receipts(on).

---

## 13. ROUTINE EDITOR SHEET (`#rtSheet`) (index.html 321–358, 805–893, 1293–1442)
Uses base `.sheet` + `#rtScrim`. `showRtSheet/closeRoutine` add/remove `.open` + scrollTop 0.
`.rt-title { font-size:22px; font-weight:800; text-align:center; margin-bottom:4px; letter-spacing:-0.4px }`; `.rt-sub { font-size:13.5px; color:var(--text-gray); text-align:center }`. Title/sub differ by mode: add → "Add to schedule"/"Upload your classes, or add a routine"; edit → "Manage routine"/"Edit the details or delete it".
`#rtAddOnly` (hidden in edit mode): CLASS SCHEDULE label + `.rt-upload` (gradient card 140deg grad-start→end, box-shadow `0 10px 24px rgba(106,111,232,0.32)`, 📤 + text + chev) + hidden file input + `.rt-or` divider "OR ADD A ROUTINE" (`::before/::after` 1px lines).
`.rt-label { font-size:12.5px; font-weight:700; color:var(--text-gray); letter-spacing:0.3px; margin:18px 2px 9px }`. `.rt-input { width:100%; background:#fff; border-radius:14px; padding:14px 16px; font-size:15px; box-shadow:0 3px 12px rgba(91,97,232,0.05) }`.
`.rt-emojis { flex; gap:8px; flex-wrap:wrap }`; `.rt-emoji { 46×46; border-radius:14px; background:#fff; flex center; font-size:22px; border:1.5px solid transparent; box-shadow:0 3px 12px rgba(91,97,232,0.05); transition:border-color 0.15s, background 0.15s }`; `.sel { border-color:accent; background:rgba(91,97,232,0.07) }`. 7 emojis 🏋️(sel) 📚 🏃 ☕ 🍜 🎮 ✨.
`.rt-times { flex; gap:10px; align-items:center }` (two `type=time` inputs + sep "→", default 07:00/08:00). `.rt-days { flex; gap:6px }`; `.rt-day { flex:1; text-align:center; padding:10px 0; border-radius:11px; background:#fff; font-size:13px; font-weight:700; border:1.5px solid transparent; box-shadow:…; transition:background 0.15s, color 0.15s }`; `.on { background:accent; color:#fff }`. 7 day cells M(on) T W(on) T F(on) S S.
`#rtFriends`: 6 `.rt-frow` (flex row gap12; bg#fff; border-radius16; padding 11px 13px; shadow `0 4px 14px rgba(91,97,232,0.05)`). avatar 38×38/13px. `.nm .a` 14.5px/600; `.nm .b` 12px/600 color free; `.b.muted` color gray. `.rt-add-btn` (accent, border-radius11, padding 8px 16px, 13.5px/700) `:active{scale(0.93)}`; `.added { background:#e9ecf5; color:free }`.
`.rt-save { width:100%; margin-top:22px; background:linear-gradient(140deg,grad-start,grad-end); color:#fff; border-radius:18px; padding:16px; font-size:16px; font-weight:700; box-shadow:0 10px 24px rgba(106,111,232,0.35) }` `:active{scale(0.98)}`. `.rt-delete { margin-top:10px; background:#fff; color:#ff3b30; border-radius:16px; padding:15px; box-shadow:0 3px 12px rgba(255,59,48,0.1) }` (hidden in add mode).
JS: `openRoutine` (add mode), `openEditRoutine(card)` (edit, reads data-*), `fillForm/readForm`, `pickEmoji`, `toggleAdd`, `filterRtFriends`, `onUpload` (shows 🪄 parsing msg), `fmt12` (24h→12h AM/PM), `saveRoutine` (edit in place or append new card via renderRoutine), `deleteRoutine` (remove card). DAY_LABELS=['M','T','W','T','F','S','S'].

---

## 14. BOTTOM NAV (`#nav`, nav.js) (styles.css 185–225)
`.nav { position:absolute; bottom:0; left:0; right:0; height:92px; background:rgba(255,255,255,0.92); backdrop-filter:blur(20px); border-top:1px solid rgba(0,0,0,0.04); flex row justify-content:space-around align-items:flex-start; padding:14px 12px 0; z-index:10 }`. **Frosted glass** = `expo-blur` `<BlurView intensity≈20 tint="light">` with a 0.92-white overlay.
`.nav-item { flex column align-center gap5; color:var(--text-gray); font-size:10.5px; font-weight:600; flex:1; transition:color 0.2s; text-decoration:none }`. svg 24×24. `.active { color:var(--accent) }`. `.nav-dot { 5×5; border-radius:50%; background:transparent; margin-top:1px }`; `.active .nav-dot { background:accent }`.
4 tabs (nav.js ITEMS): **Home** (index.html, active here) · **Circles** (groups.html, key 'groups') · **Plans** (plans.html) · **Friends** (friends.html). Active tab inferred from URL; stroke-width 2.2 active vs 2 inactive. (CLAUDE.md mentions 5 tabs incl Routines/Pings, but the SHIPPED nav.js has 4: Home/Circles/Plans/Friends — match the code, not the doc.) Icons are inline SVG paths per key (home = house path, etc.). RN: `expo-router` tabs; render the same 4, highlight Home.

---

## 15. NOTIFICATIONS BELL DROPDOWN (notif.js + styles.css 387–420)
Injected at runtime into `#headerRight` (bell AFTER gear) + scrim/card appended to `.screen`.
`.notif-scrim { position:absolute; inset:0; background:rgba(20,18,40,0.32); border-radius:46px; opacity:0; pointer-events:none; transition:opacity 0.25s; z-index:50 }` `.open{opacity:1}`.
`.notif-card { position:absolute; top:62px; right:16px; left:16px; background:var(--app-bg); border-radius:22px; padding:14px; box-shadow:0 22px 50px rgba(0,0,0,0.22); z-index:51; transform-origin:top right; transform:translateY(-12px) scale(0.96); opacity:0; pointer-events:none; transition:transform 0.26s cubic-bezier(0.32,0.72,0,1), opacity 0.26s }`. `.open { transform:translateY(0) scale(1); opacity:1 }`.
- **Open anim: 260ms, scale 0.96→1 + translateY -12→0 + fade, origin top-right** (`cubic-bezier(0.32,0.72,0,1)`).
`.notif-head { flex row align-center space-between; margin:4px 4px 11px }`; `.t` "NEW PLINGS" 13px/800 gray ls0.4; `.clear` "Mark all read" 12px/700 accent.
`.notif-item { flex row align-center gap12; background:#fff; border-radius:16px; padding:12px 13px; margin-bottom:9px; box-shadow:0 3px 12px rgba(91,97,232,0.05) }`. `.notif-emoji { 40×40; border-radius:50%; background:rgba(91,97,232,0.1); flex center; font-size:19px }`. `.notif-tx { font-size:13.5px; color:#1d1f2b; line-height:1.3 }` (`b`→700). `.notif-time { font-size:11.5px; color:var(--text-gray); margin-top:2px }`. `.notif-btn { background:accent; color:#fff; border-radius:11px; padding:8px 15px; font-size:13px; font-weight:700 }` `:active{scale(0.93)}`.
3 NOTIFS: 👋 Helen plinged (2 min ago / Reply) · ☕ Shashank coffee (8 min / Join) · 🏀 Nik pickup (15 min / Join). Bell badge = count (3). `Mark all read` → `NOTIFS.length=0`, re-render (badge hides, empty "All caught up 🎉").
RN: bell tap → animate card in (260ms bezier, origin top-right via `transformOrigin` or pivot), scrim fade 250ms.

---

## 16. TIMING CONSTANT INDEX (all in ms unless noted)

| What | Duration | Easing / fn | Delay |
|------|----------|-------------|-------|
| Hero bg/shadow crossfade | 500 | ease | 0 |
| Bubble glide | 800 | cubic-bezier(0.22,1,0.36,1) | b1 0 / b2 50 / b3 100 |
| Bubble blur pulse (bubBlur) | 800 | ease (0→4px→0 blur) | per-bubble (same trans-delay) |
| Knob settle (left) | 320 | cubic-bezier(0.34,1.4,0.5,1) (overshoot) | 0 |
| Knob during drag | 0 (none) | — | — |
| Fill width follow | 50 | linear | 0 |
| Knob svg stroke+rotate | 300 | default (ease) | 0 |
| Arrows pulse | 1400 (loop) | ease, 0.3→1→0.3 | 0/200/400 |
| Countdown tick | setInterval 1000 | — | — |
| Auto-off | at durLeft≤0 | settle(false) | — |
| feed-list fadeUp | 280 | ease (translateY 8→0) | 0 |
| .anim rise | 500 | ease (translateY 12→0) | per-element 50–360 |
| sort-menu rise | 180 | ease | 0 |
| sort tri rotate | 200 | default | 0 |
| seg-btn color/bg/shadow | 200 | default | 0 |
| friend :active scale | 180 | default | — |
| Chooser sheet slide | 360 | cubic-bezier(0.32,0.72,0,1) | 0 |
| Chooser backdrop fade | 300 | default | 0 |
| Create/Dur/Set/Routine sheet slide | 400 | cubic-bezier(0.32,0.72,0,1) | 0 |
| Create/Set/Dur scrim fade | 320 | ease | 0 |
| set-view setSlideIn | 280 | cubic-bezier(0.32,0.72,0,1) (translateX 26→0) | 0 |
| Toast in/out | 250 | default (translateY 16→0) | visible 2200 |
| Toggle track bg | 300 | default | 0 |
| Toggle knob translateX | 300 | cubic-bezier(0.4,1.3,0.5,1) (overshoot 0→19) | 0 |
| Notif card open | 260 | cubic-bezier(0.32,0.72,0,1) (scale 0.96→1, ty -12→0) | 0 |
| Notif scrim fade | 250 | default | 0 |
| Gear/bell :active scale | 200→0.92 | default | — |
| Generic btn :active scale | 150 | default | — |

**CSS `ease` / "default" both = `cubic-bezier(0.25,0.1,0.25,1)`** → `Easing.bezier(0.25,0.1,0.25,1)` (or `Easing.inOut(Easing.quad)` close enough). `linear` → `Easing.linear`.

---

## 17. RN PORT GOTCHAS (consolidated)
1. **Animated gradient (hero):** cannot tween gradient stops. Stack two LinearGradients, crossfade opacity over 500ms. Same for shadowColor (animate shadowOpacity or swap).
2. **Slider:** measure track width (`onLayout`) → `maxX = w - 66` (KNOB 56 + PAD*2 10). Drive `left` from `Gesture.Pan` translation during drag (no animation), then `withTiming(320, Easing.bezier(0.34,1.4,0.5,1))` to 0 or maxX on release; midpoint flip at `maxX/2`. Fill width derived `56 + x`. The overshoot bezier needs `Easing.bezier` (control >1 is fine).
3. **Overshoot beziers** (knob 0.34,1.4… and toggle 0.4,1.3…): use `Easing.bezier` not `withSpring` to match exactly; springs won't reproduce the exact curve.
4. **De-anim trick:** run row `rise` stagger ONCE (mount, guarded by ref). On tab switch animate only the list CONTAINER fadeUp (280ms), rows already visible. Never re-stagger.
5. **Sticky footer (create sheet):** no `position:sticky`. Make sheet a flex column: scrollable body `flex:1` + fixed footer View pinned bottom. The `0 -10px 16px -8px` shadow = subtle top shadow on footer.
6. **Sheet slide timings differ** (360 chooser, 400 create/dur/set/routine, 260 notif) — don't unify them; keep each.
7. **Frosted nav:** `expo-blur` BlurView (intensity ~20, light) under a 0.92 white layer. iOS blur looks right; Android blur is weaker — may need a higher intensity or solid fallback.
8. **Countdown setInterval(1000):** plain interval drifts when backgrounded (matches HTML). For robustness store an end-timestamp and recompute on foreground, but plain interval is faithful to the source.
9. **Scrim radius:** HTML scrims carry `border-radius:46px` (matching the simulated screen). In a real RN full-screen overlay there's no rounded screen — set radius 0.
10. **stopPropagation on duration pill:** the pill tap calls `event.stopPropagation()` before `openDur()` so it doesn't bubble to the track toggle. In RN, just don't nest the pill inside the track's pressable; they're separate views, so no conflict — but ensure the track Tap gesture doesn't cover the pill.
11. **Toast/FAB/nav z-order:** FAB z20, nav z10, sheets z40-56, backdrop z55, toast z60, notif z50/51. Render order in RN's overlay stack must respect this (toast above everything).
12. **`.bang` solid color:** split "Pling" (gradient) + "!" (solid #8a6ff0) into two Text nodes.
