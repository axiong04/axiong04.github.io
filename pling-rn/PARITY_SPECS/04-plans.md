# Plans Screen — Pixel-and-Timing-Exact Parity Spec

Source of truth: `/Users/wd/Documents/GitHub/pling_v0/plans.html` (inline `<style>` lines 8–382, markup 384–571, JS 572–930) + shared `/Users/wd/Documents/GitHub/pling_v0/styles.css` + injected `/Users/wd/Documents/GitHub/pling_v0/nav.js` + `/Users/wd/Documents/GitHub/pling_v0/notif.js`.

Target: React Native (Expo, Reanimated 4, expo-router). Recreate INDISTINGUISHABLE from the HTML.

---

## 0. DESIGN TOKENS (from `:root`, styles.css 2–16)

| Token | Value |
|---|---|
| `--bg-page` | `#0a0a0f` (phone bezel area only) |
| `--app-bg` | `#eef0fb` (screen background, lavender) |
| `--card-white` | `#ffffff` |
| `--grad-start` | `#7c83f0` (avatar gradient start) |
| `--grad-end` | `#6a6fe8` (avatar gradient end) |
| `--accent` | `#5b61e8` (brand purple) |
| `--free` | `#22C55E` (green — availability ONLY) |
| `--busy` | `#ffcc33` |
| `--offline` | `#c2c6d6` |
| `--text-dark` | `#1d1f2b` |
| `--text-gray` | `#9094a6` |
| `--shadow` | `rgba(91,97,232,0.12)` |

Font stack: `'SF Pro Display', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`. All elements `box-sizing: border-box`, margin/padding reset to 0, `-webkit-font-smoothing: antialiased`. In RN, system font on iOS = SF; sizes below are CSS px = RN dp 1:1.

---

## 1. LAYOUT TREE (outer-to-inner)

Device frame (`.phone` / `.screen`) is the simulator chrome; in RN the `.screen` maps to the full app root. Reproduce the `.screen` only:

```
.screen  (relative, w=100%, h=100%, bg #eef0fb, borderRadius 46, overflow hidden, flexDirection column)
├─ .status-bar  (flex row, justify space-between, align center, padding 16px 30px 4px, fontSize 14, weight 600, color #1d1f2b, flexShrink 0)
│   ├─ <span>15:28</span>
│   └─ .icons (flex row, gap 6, align center) → 3 inline SVGs (signal/wifi/battery)
├─ .header  (flex row, justify space-between, align center, padding 14px 26px 10px, flexShrink 0)
│   ├─ .page-title "Plans" (fontSize 28, weight 800, letterSpacing -0.5, color #1d1f2b)
│   └─ #headerRight (.header-right: flex row, align center, gap 10, flexShrink 0) → injected bell (.gear.bell) by notif.js
├─ .content  (flex:1, overflowY auto [scroll], padding 6px 22px 0)
│   ├─ .section-label.anim "SUGGESTED TO INVITE"  (animation-delay 0.10s)
│   ├─ .carousel.anim #suggCarousel  (animation-delay 0.12s) → 5× .sugg-chip
│   ├─ #upcomingList  (JS-rendered: section-labels + .up-card list)
│   └─ .bottom-pad (height 150)   ← inline style overrides default 110
├─ .plan-primary.anim  (FAB, position absolute, bottom 100, left 22, right 22, z 20, animation-delay 0.05s)
├─ .nav #nav  (injected by nav.js: position absolute, bottom 0, left/right 0, height 92, z 10)
├─ .sheet-scrim #paScrim  (position absolute inset 0, z 40)
├─ .sheet #paSheet  (position absolute left/right 0 bottom 0, z 41) → create-plan form
├─ .toast #toast  (position absolute bottom 108, left 50%, z 60)
├─ .ev-modal #eventModal  (position absolute inset 0, z 70) → event detail full-screen
└─ .home-bar  (position absolute bottom 8, left 50%, w 134 h 5, z 15)
```

### 1a. `.content` scroll region
- `flex: 1; overflowY: auto; padding: 6px 22px 0;` → RN `ScrollView` with `contentContainerStyle` left/right pad 22, top pad 6. Scrollbar hidden (`::-webkit-scrollbar{display:none}` → `showsVerticalScrollIndicator={false}`).
- `.section-label` base (styles.css 115): fontSize 14, weight 700, color `#9094a6`, margin `24px 4px 12px`, letterSpacing 0.2.
- Plans override (plans.html 30–31): `.section-label { margin: 18px 4px 10px; }` and `.content > .section-label:first-child { margin-top: 8px; }`. So the first label ("SUGGESTED TO INVITE") has margin `8px 4px 10px`; subsequent section labels `18px 4px 10px`.
- **Caveat on the JS-injected section labels** ("YOU'RE HOSTING", "UPCOMING"): these live inside `#upcomingList`, which is NOT a direct child of `.content`, so the `:first-child` rule does NOT apply to them. "YOU'RE HOSTING" gets an inline `style="margin-top:8px"` (renderUpcoming, line 689) overriding only top → effective margin `8px 4px 10px`. "UPCOMING" uses the plain plans override `18px 4px 10px`.

### 1b. SUGGESTED TO INVITE carousel (plans.html 34–68, 405–432)
- `.carousel`: flex row, gap 10, `overflow-x: auto`, margin 0, padding `2px 1px 4px`, `scroll-snap-type: x proximity`. Scrollbar hidden. → RN horizontal `FlatList`/`ScrollView`, `horizontal`, `showsHorizontalScrollIndicator={false}`, `contentContainerStyle={{gap:10, paddingVertical: <see note>, paddingHorizontal:1}}`. Note: CSS padding is `2px (top) 1px (horizontal) 4px (bottom)`.
- `.sugg-chip` (5 instances): `flex: 0 0 auto` (no grow/shrink), width 86, bg `#ffffff`, borderRadius 18, padding `13px 8px 11px`, flexDirection column, align center, gap 7, boxShadow `0 4px 16px rgba(91,97,232,0.06)`, `scroll-snap-align: start`.
- `.sugg-av` (wrapper): position relative, flexShrink 0.
- `.avatar` inside sugg-chip: width 48, height 48, fontSize 16. Base `.avatar` (styles.css 151–158): borderRadius 50% (→ 24 radius for 48px), flexShrink 0, flex center, weight 700, color `#fff`, background `linear-gradient(140deg, #7c83f0, #6a6fe8)`.
- `.sugg-add` (the "+" badge, the `<button>`): position absolute, top -3, right -3, width 21, height 21, borderRadius 50% (10.5), bg `#5b61e8`, color `#fff`, border `2px solid #fff`, fontSize 14, lineHeight 1, weight 700, flex center, boxShadow `0 2px 6px rgba(91,97,232,0.4)`, transition `background 0.2s, transform 0.15s`.
  - `.sugg-add.added`: bg `#22C55E`, boxShadow `0 2px 6px rgba(34,197,94,0.4)`; textContent toggles `+` → `✓`.
  - `:active` transform scale(0.85).
- `.sugg-chip .nm`: fontSize 12, weight 600, color `#1d1f2b`, textAlign center, lineHeight 1.15, single-line ellipsis (`white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%`).
- `.sugg-chip .sub`: fontSize 10, color `#9094a6`, marginTop -3.
- 5 chips data: `[CM "Colin Ma" "2 wks quiet"], [TW "Tara W." "10 days"], [PN "Priya N." "new here"], [MD "Marco D." "3 wks"], [JE "Jeffery E." "1 wk"]`. (the `+` handler passes full names: 'Colin Ma','Tara Whitfield','Priya Nair','Marco Diaz','Jeffery Epstein').

### 1c. Upcoming list cards — `.up-card` (plans.html 71–148, JS upCard() 650–673)
Container `#upcomingList` plain block. Each card:
- `.up-card`: bg `#fff`, borderRadius 22, padding 16, marginBottom 12, boxShadow `0 4px 16px rgba(91,97,232,0.06)`, cursor pointer, transition `transform 0.16s`; `:active` scale(0.99).
- `.up-card.mine` (hosted): adds border `1.5px solid rgba(34,197,94,0.35)` and boxShadow `0 4px 16px rgba(34,197,94,0.1)` (overrides base shadow).
- `.up-top`: flex row, align center, gap 13.
  - `.up-icon`: w 48 h 48, borderRadius 15, bg `rgba(91,97,232,0.1)`, flex center, fontSize 23, flexShrink 0. Content = plan emoji.
  - `.up-head`: flex 1, minWidth 0, flexDirection row, align **flex-start**, justify space-between, gap 10.
    - `.up-textcol`: minWidth 0, flex 1.
      - `.up-namerow`: flex row, align center, gap 8. Contains `.up-name`: fontSize 16.5, weight 700, color `#1d1f2b`. (host-pill defined in CSS lines 84–90 but NOT emitted by upCard() — hosting is shown via the top-right badge instead; keep `.host-pill` styles for completeness, unused.)
      - `.up-when`: fontSize 13, weight 600, color `#5b61e8`, marginTop 2.
      - `.up-loc`: fontSize 12.5, color `#9094a6`, marginTop 1.
    - `[user-rsvp-badge]` (top-right, see §1d).
- `.up-bottom`: flex row, align center, justify space-between, gap 8 (note: declared `gap:10` line 105 then re-declared `gap:8` line 114 — **8 wins**, last rule), marginTop 13.
  - `.up-faces`: flex row. Avatars: `.up-faces .avatar` w 30 h 30 fontSize 11, border `2.5px solid #fff`, marginLeft -9 (overlap); first-child marginLeft 0. `.avatar.more` (overflow count): bg `#e6e8f2`, color `#9094a6`, weight 800. Faces = first 5 of `p.invited` (initials strings), then `+N` more chip if >5.
  - `.rsvp-readout`: inline-flex, align center, gap 6, bg `rgba(91,97,232,0.07)`, borderRadius 10, padding `6px 10px`, fontSize 11.5, weight 700, color `#9094a6`, flexShrink 0, nowrap. Inner spans: `.go` color `#22C55E` ("{going} Going"), `.sepdot` color `#c2c6d6` weight 700 ("·"), `.my` color `#c98a00` ("{maybe} Maybe").

### 1d. `.user-rsvp-badge` (top-right per card, CSS 128–146)
- Base: inline-flex, align center, gap 5, fontSize 11.5, weight 800, letterSpacing 0.1, padding `6px 10px`, borderRadius 10, nowrap, flexShrink 0, marginTop 1.
- `::before` = `'•'` fontSize 13 lineHeight 0 (a leading bullet glyph; in RN prepend a `•` Text or use a dot view sized to match — render the bullet inline).
- Variants (class → color / bg / label from JS map 642–647):
  - `.host` → color `#22C55E`, bg `rgba(34,197,94,0.13)`, label "Hosting"
  - `.going` → color `#22C55E`, bg `rgba(34,197,94,0.13)`, label "Going"
  - `.maybe` → color `#c98a00`, bg `rgba(255,204,51,0.2)`, label "Maybe"
  - `.cant` → color `#d9534f`, bg `rgba(217,83,79,0.12)`, label "Can't"
  - `.respond` (not-responded, tappable) → color `#fff`, bg `#5b61e8`, boxShadow `0 4px 12px rgba(91,97,232,0.35)`, cursor pointer, **animation respondPulse 2.4s ease-in-out infinite**; `:active` scale(0.94); label "Respond".

### 1e. Empty state `.up-empty` (CSS 148; renderUpcoming 677)
textAlign center, fontSize 13.5, color `#9094a6`, padding 22, lineHeight 1.5. Text: "No upcoming plans yet.<br>Tap + Plan Activity to start one." (two lines).

### 1f. FAB `.plan-primary` (CSS 12–27, markup 440)
- position absolute, bottom 100, left 22, right 22, z 20.
- bg `#5b61e8`, color `#fff`, no border, borderRadius 18, padding 16, fontSize 16, weight 800, letterSpacing -0.2, boxShadow `0 12px 30px rgba(91,97,232,0.5)`, transition `transform 0.15s`; `:active` scale(0.98). Text "+ Plan Activity". Has `.anim` entrance (delay 0.05s).
- RN: absolute, `bottom: 100` measured from the screen bottom (nav is 92 tall, so FAB floats ~8px above nav top). Keep it a sibling of the ScrollView, NOT inside it (sticky-above-content). It does not scroll.

### 1g. Bottom nav `.nav` (styles.css 186–209; nav.js)
- position absolute, bottom 0, left/right 0, height 92, bg `rgba(255,255,255,0.92)`, `backdrop-filter: blur(20px)`, borderTop `1px solid rgba(0,0,0,0.04)`, flex row, justify space-around, align flex-start, padding `14px 12px 0`, z 10.
- 4 items (order Home · Circles · Plans · Friends), active = "plans". `.nav-item`: flex col, align center, gap 5, color `#9094a6` (active `#5b61e8`), fontSize 10.5, weight 600, flex 1, transition `color 0.2s`. SVG 24×24, stroke-width 2 (active 2.2). `.nav-dot` w5 h5 radius 50%, transparent; active bg `#5b61e8`, marginTop 1.
- RN: frosted blur → `expo-blur` `<BlurView intensity≈20 tint="light">` with a `rgba(255,255,255,0.92)` overlay (BlurView alone won't match the 0.92 white). Use the active "plans" state statically here.

### 1h. `.home-bar` (styles.css 227–236)
position absolute, bottom 8, left 50% translateX(-50%), w 134 h 5, bg `#1d1f2b`, borderRadius 3, opacity 0.85, z 15. (Decorative; omit on real device or render as a non-interactive bar.)

---

## 2. CREATE-PLAN SHEET `.sheet #paSheet` (styles.css 282–305 + plans.html 150–251, markup 444–529)

### 2a. Scrim + sheet container
- `.sheet-scrim`: position absolute inset 0, bg `rgba(20,18,40,0.42)`, borderRadius 46, opacity 0, `pointer-events:none`, transition `opacity 0.32s ease`, z 40. `.open` → opacity 1, pointer-events auto.
- `.sheet`: position absolute left/right 0 bottom 0, bg `#eef0fb` (`--app-bg`), borderRadius `32px 32px 46px 46px` (top corners 32, bottom 46), padding `8px 22px 30px`, maxHeight 90%, overflowY auto, transform `translateY(110%)`, transition `transform 0.4s cubic-bezier(0.32,0.72,0,1)`, z 41, boxShadow `0 -20px 50px rgba(0,0,0,0.2)`. `.open` → translateY(0). Scrollbar hidden.
- `.sheet-handle`: w 40 h 5 borderRadius 3, bg `#d3d6e6`, margin `8px auto 16px`.

### 2b. Sheet header
- `.pa-title` "Plan an activity": fontSize 20, weight 800, color `#1d1f2b`, textAlign center, marginBottom 10.

### 2c. WHAT'S THE PLAN? group (icon row + suggestion banner)
- `.pa-group`: marginBottom 16 (applies to all 4 groups).
- `.pa-label`: fontSize 12, weight 700, color `#9094a6`, letterSpacing 0.3, margin `0 2px 9px`. Text "WHAT'S THE PLAN?".
- `.pa-acts`: flex row, gap 8. Six tiles:
  - `.pa-emoji`: flex 1, height 50, borderRadius 14, bg `#fff`, flex center, fontSize 22, cursor pointer, border `1.5px solid transparent`, boxShadow `0 3px 12px rgba(91,97,232,0.05)`, transition `border-color 0.15s, background 0.15s`.
  - `.pa-emoji.sel`: borderColor `#5b61e8`, bg `rgba(91,97,232,0.07)`.
  - 5 preset emoji: `🍽️`(default sel) `🎬` `🏀` `📚` `🎉`.
  - 6th `.pa-emoji.custom` (id `paCustomIcon`, content `➕`): border `1.5px dashed #c2c6d6`, color `#5b61e8`. `.custom.sel` → border-style solid, borderColor `#5b61e8`.
- `.pa-sugg` (AI banner button): width 100%, flex row, align center, gap 12, margin `11px 0`, padding `13px 15px`, borderRadius 16, background `linear-gradient(135deg, rgba(124,131,240,0.2), rgba(91,97,232,0.1))`, border `1.5px solid rgba(91,97,232,0.28)`, textAlign left, transition `transform 0.15s`; `:active` scale(0.98).
  - `.pa-sugg-ic` `⚡`: fontSize 22, flexShrink 0.
  - `.pa-sugg-tx`: flex col, minWidth 0.
    - `.t1` "SUGGESTED": fontSize 10.5, weight 800, letterSpacing 0.5, color `#5b61e8`.
    - `.t2` "Smash & Subs at your place": fontSize 14.5, weight 700, color `#1d1f2b`, marginTop 1, single-line ellipsis.

### 2d. THE MOVE / WHERE? side-by-side group
- `.pa-duo`: flex row, gap 10. Two `.pa-field` (flex 1, minWidth 0).
- Field 1: `.pa-label` "THE MOVE" + `.pa-input#paName` placeholder "Name it" maxlength 32.
- Field 2: `.pa-label` "WHERE?" + `.pa-input#paWhere` placeholder "Add a place" maxlength 32.
- `.pa-input`: width 100%, no border, outline none, bg `#fff`, borderRadius 13, padding `13px 15px`, fontSize 15, color `#1d1f2b`, boxShadow `0 3px 12px rgba(91,97,232,0.05)`. RN `TextInput`, `maxLength={32}`, `placeholderTextColor` ≈ default gray.

### 2e. WHO'S COMING? group
- `.pa-label` "WHO'S COMING?".
- `.pa-chips`: flex row, **flexWrap wrap**, gap 7.
- `.pa-pill` (5 buttons): inline-flex, align center, gap 5, bg `#fff`, border `1.5px solid #e7e9f3`, color `#1d1f2b`, borderRadius 11, padding `7px 11px`, fontSize 12.5, weight 700, transition `background 0.2s, color 0.2s, border-color 0.2s, box-shadow 0.2s`.
  - `::before` content `'+'` weight 800 color `#5b61e8`.
  - `.pa-pill.on`: bg `#5b61e8`, borderColor `#5b61e8`, color `#fff`, boxShadow none. `.on::before` content `'✓'` color `#fff`.
  - `.pa-pill.near` (distant best friend green glow): borderColor `rgba(34,197,94,0.45)`, boxShadow `0 0 0 2px rgba(34,197,94,0.16), 0 2px 8px rgba(34,197,94,0.14)`.
  - 5 pills: "Colin M."(near), "Tara W."(near), "Priya N."(near), "Lifting Monkeys", "Study Crew". onclick = `this.classList.toggle('on')` (pure local toggle, no toast).
- `.pa-allbtn#paAllBtn` "Search all friends": width 100%, marginTop 13, bg `#fff`, color `#5b61e8`, border `1.5px solid #5b61e8`, borderRadius 14, padding 15, fontSize 15, weight 800, transition `background 0.2s, transform 0.15s`; `:active` bg `rgba(91,97,232,0.07)` scale(0.99). Toggles between "Search all friends" / "Close friend search".
- `.pa-allwrap#paAllWrap` (initially `display:none`): marginTop 10. Contains:
  - `.pa-input#paSearch` placeholder "🔍  Search friends" marginBottom 10 (inline). `oninput` filters.
  - `.sort-row` (inline margin `2px 2px 10px`): flex row, justify space-between, align center. Left `.section-label` (margin 0) "ALL FRIENDS". Right `.sort-chip#paSortChip` (see §2f).
  - `#paFriendList`: 9× `.pa-frow`.
    - `.pa-frow`: flex row, align center, gap 11, bg `#fff`, border `1px solid #eef0f7`, borderRadius 14, padding `9px 12px`, marginBottom 8.
    - `.pa-frow .avatar`: w 38 h 38 fontSize 13.
    - `.who` flex 1 minWidth 0; `.n` fontSize 14.5 weight 600 color `#1d1f2b`; `.s` fontSize 12 color `#9094a6` marginTop 1; `.s.free` color `#22C55E` weight 600.
    - `.frow-dist` (the "· X mi" tail): color `#9094a6` weight 500.
    - `.pa-addb` "Add": bg `#5b61e8`, color `#fff`, no border, borderRadius 10, padding `7px 14px`, fontSize 13, weight 700, flexShrink 0, transition `transform 0.15s, background 0.2s, color 0.2s`; `:active` scale(0.93). `.added` → bg `#e9ecf5`, color `#22C55E`, text "Added ✓".
    - Friend rows (data-name / data-dist / data-free / data-rec):
      | name | dist(mi) | free(min) | rec | status text |
      |---|---|---|---|---|
      | Helen Yan | 0.3 | 30 | 1 | free 30m · 0.3 mi (free) |
      | Nik Lako | 0.8 | 60 | 2 | free 1h · 0.8 mi (free) |
      | Ansh Gupta | 1.2 | 9999 | 5 | in class · until 3:30 · 1.2 mi |
      | Shashank Chanomulu | 6800 | 15 | 4 | free 15m · 6800 mi (free) |
      | Jeffery Epstein | 0.6 | 9999 | 6 | studying · Hagerty · 0.6 mi |
      | Tara Whitfield | 2.1 | 9999 | 7 | offline · 2.1 mi |
      | Marco Diaz | 3.4 | 9999 | 8 | offline · 3.4 mi |
      | Priya Nair | 0.9 | 45 | 3 | free 45m · 0.9 mi (free) |
      | Colin Ma | 1.7 | 9999 | 9 | offline · 1.7 mi |
  - `.pa-nomatch#paNoMatch` (display:none): textAlign center, fontSize 13, color `#9094a6`, padding 14. Text "No friends match".

### 2f. Sort chip + menu (styles.css 247–276)
- `.sort-chip`: position relative, inline-flex, align center, gap 5, fontSize 12.5, weight 700, color `#5b61e8`, bg `rgba(91,97,232,0.09)`, padding `6px 11px`, borderRadius 11, userSelect none, letterSpacing 0.1. Label `#paSortLabel` default "Recommended" + `.tri` `▾` fontSize 9 transition `transform 0.2s`; `.sort-chip.open .tri` rotate 180deg.
- `.sort-menu`: position absolute, top `calc(100% + 6px)`, right 0, bg `#fff`, borderRadius 14, padding 6, boxShadow `0 12px 32px rgba(91,97,232,0.20)`, z 30, minWidth 158, display none. `.open` → display block + `animation: rise 0.18s forwards`.
- `.sort-opt`: padding `9px 12px`, borderRadius 9, fontSize 13.5, weight 600, color `#1d1f2b`, flex row justify space-between; `:active` bg `rgba(91,97,232,0.06)`; `.sel` color `#5b61e8` bg `rgba(91,97,232,0.09)`. `.tick` (`✓`) opacity 0; `.sel .tick` opacity 1.
- Options: Recommended(sel default), Distance, Time free.

### 2g. WHEN? group
- `.pa-label` "WHEN?" + `.pa-input#paWhen` placeholder "e.g. Fri 7:00 PM" maxlength 28.
- `.pa-auto` "⚡ Auto-choose best time": width 100%, marginTop 9, flex row center, gap 8, bg `rgba(91,97,232,0.07)`, border `1.5px solid rgba(91,97,232,0.28)`, color `#5b61e8`, borderRadius 13, padding 12, fontSize 14, weight 700, transition `transform 0.15s, background 0.2s`; `:active` scale(0.98). Inner `<span>` (the ⚡): fontSize 16.

### 2h. Create button
- `.pa-create` "Create plan": width 100%, marginTop 20, bg `#5b61e8`, color `#fff`, no border, borderRadius 16, padding 15, fontSize 16, weight 700, boxShadow `0 10px 24px rgba(91,97,232,0.32)`. Followed by a 10px spacer `<div style="height:10px">`.

---

## 3. TOAST `.toast #toast` (CSS 253–263)
- position absolute, bottom 108, left 50%, transform `translateX(-50%) translateY(16px)`, bg `#1d1f2b`, color `#fff`, fontSize 13, weight 600, padding `11px 18px`, borderRadius 14, opacity 0, pointerEvents none, transition `opacity 0.25s, transform 0.25s`, z 60, maxWidth 80%, textAlign center, boxShadow `0 10px 30px rgba(0,0,0,0.25)`.
- `.show` → opacity 1, transform `translateX(-50%) translateY(0)`.

---

## 4. EVENT DETAIL MODAL `.ev-modal #eventModal` (CSS 265–382, markup 533–567)

### 4a. Container
- `.ev-modal`: position absolute inset 0, bg `#fff`, borderRadius 46, flexDirection column, transform `translateY(100%)`, transition `transform 0.4s cubic-bezier(0.32,0.72,0,1)`, z 70, overflow hidden. `.open` → translateY(0).

### 4b. Top (back arrow)
- `.ev-top`: padding `50px 22px 4px`, flexShrink 0.
- `.ev-back` button: w 40 h 40, borderRadius 13, bg `#f4f5fa`, no border, flex center, color `#1d1f2b`, transition `transform 0.15s, background 0.2s`; `:active` scale(0.9) bg `#e9ebf5`. SVG 22×22, `viewBox 0 0 24 24`, stroke currentColor strokeWidth 2.4, path `M15 6l-6 6 6 6` (left chevron).

### 4c. Scroll body
- `.ev-scroll`: flex 1, overflowY auto, padding `8px 22px 30px`. Scrollbar hidden. → RN `ScrollView`, contentContainer top 8 / horizontal 22 / bottom 30.
- `.ev-iconlg#evIcon`: w 64 h 64, borderRadius 20, bg `rgba(91,97,232,0.1)`, flex center, fontSize 32, marginBottom 12. Content = plan emoji.
- `.ev-title#evTitle`: fontSize 27, weight 800, color `#1d1f2b`, letterSpacing -0.6, lineHeight 1.1.
- `.ev-when#evWhen`: fontSize 15, weight 700, color `#5b61e8`, marginTop 7.
- `.ev-loc#evLoc` (anchor): inline-flex, align center, gap 5, fontSize 14, weight 600, color `#9094a6`, marginTop 4, textDecoration none. `href` set to `https://maps.google.com/?q=<encoded loc>` (RN: `Linking.openURL`). Inner `📍` span + `<u id="evLocText">`: `.ev-loc u` underline, textUnderlineOffset 2.
- `#evMyRsvp` (JS-filled): either host pill OR attendee segmented control (§4d).
- `.ev-tabs#evTabs` (3-way splitter, §4e).
- `#evList` (roster rows, §4f).
- `.ev-host#evHostBlock` (host-only, display:none unless mine, §4g).

### 4d. Your RSVP — host pill vs attendee segmented control
**Host** (`p.mine`): `.ev-statuspill.host` "You're hosting".
- `.ev-statuspill`: inline-flex, align center, gap 6, fontSize 11.5, weight 800, letterSpacing 0.2, padding `5px 11px 5px 9px`, borderRadius 9, marginTop 13. `::before` = a `7px` dot (content '' w7 h7 radius 50%). `.host` → color `#22C55E`, bg `rgba(34,197,94,0.14)`, dot `#22C55E`. (`.att` variant color `#5b61e8` bg `rgba(91,97,232,0.12)` exists but openEvent only emits `.host`; attendees get the segmented control instead.)

**Attendee** (not mine): `.myrsvp-label` "YOUR RSVP" + `.myrsvp` segmented control.
- `.myrsvp-label`: fontSize 11.5, weight 700, color `#9094a6`, letterSpacing 0.3, margin `14px 2px 8px`.
- `.myrsvp`: flex row, bg `#f0f1f6`, borderRadius 13, padding 3, gap 3.
- `.myrsvp-btn` (3): flex 1, no border, bg transparent, fontSize 13.5, weight 700, padding `9px 4px`, borderRadius 10, transition `opacity 0.22s ease, background 0.22s ease, box-shadow 0.22s ease`.
  - color per data-r: `going`→`#22C55E`, `maybe`→`#c98a00`, `cant`→`#d9534f`.
  - `:not(.active)` opacity 0.5 (mute unselected). `.active` bg `#fff` boxShadow `0 2px 8px rgba(0,0,0,0.1)`. `:active` scale(0.97).
  - Labels: Going / Maybe / Can't. Initial `.active` = current user's `me.st` (default 'going').

### 4e. 3-way RSVP splitter `.ev-tabs`
- `.ev-tabs`: flex row, bg `#e6e8f5`, borderRadius 14, padding 3, gap 3, margin `22px 0 14px`.
- `.ev-tab` (3): flex 1, no border, bg transparent, fontSize 13, weight 700, color `#9094a6`, padding `9px 4px`, borderRadius 11, transition `color 0.2s, background 0.2s, box-shadow 0.2s`.
- `.ev-tab.active`: bg `#fff`, color `#5b61e8`, boxShadow `0 2px 8px rgba(91,97,232,0.16)`.
- `.ev-tab .ct` (the count span): opacity 0.6, weight 800.
- Tabs: "Going" (id evCtGoing), "Maybe" (evCtMaybe), "Invited" (data-tab="other", evCtOther). Counts from `countsOf(p)`: going = st==='going'; maybe = st==='maybe'; other = st==='invited' || st==='cant'. Default active tab "going".

### 4f. Roster rows `.ev-row`
- `.ev-row`: flex row, align center, gap 12, bg `#fff`, border `1px solid #eef0f7`, borderRadius 16, padding `11px 13px`, marginBottom 9, **animation: evRowIn 0.26s ease both**.
- `.ev-row.you` (the ME row): borderColor `rgba(91,97,232,0.35)`, bg `rgba(91,97,232,0.04)`.
- `.ev-row .avatar`: w 42 h 42 fontSize 14. Content = initials (`x.i`).
- `.who` flex 1 minWidth 0; `.n` fontSize 15 weight 600 color `#1d1f2b`.
- `.ev-circle-pill`: fontSize 10.5, weight 700, color `#9094a6`, bg `#f0f1f6`, padding `3px 9px`, borderRadius 8, marginTop 3, inline-block. Content = `x.circle` (e.g. "Lifting Monkeys", "Study Crew", "Individual Friend", "Host", "You") — EXCEPT when `x.st==='cant'` the pill text is "Can't make it".
- `.ev-empty`: textAlign center, fontSize 13.5, color `#9094a6`, padding 26. Text "No one here yet." (rendered when filtered list empty).

### 4g. Host-only tools `.ev-host#evHostBlock`
- `.ev-host`: marginTop 26, borderTop `1px solid #eef0f7`, paddingTop 22.
- `.ev-host-label`: fontSize 12, weight 700, color `#9094a6`, letterSpacing 0.3, marginBottom 10. Texts: "HOST TOOLS", "HOST ANNOUNCEMENT PINBOARD" (latter inline `margin-top:4px`).
- `.ev-nudge#evNudge` "⚡ Nudge Pending Invites": width 100%, bg `rgba(91,97,232,0.1)`, color `#5b61e8`, no border, borderRadius 15, padding 14, fontSize 15, weight 800, transition `transform 0.15s, background 0.25s, color 0.25s`; `:active` scale(0.98). `.done` → bg `#22C55E` color `#fff`, text "✓ Nudged pending invites".
- `.ev-pin` marginTop 22:
  - `<textarea#evPinText>`: width 100%, minHeight 84, resize none, border `1.5px solid #e7e9f3`, outline none, bg `#fbfbfe`, borderRadius 15, padding `13px 15px`, fontSize 14.5, lineHeight 1.4, color `#1d1f2b`, transition `border-color 0.2s`; `:focus` borderColor `#5b61e8`. Placeholder "Pin a note for attendees — logistics, what to bring, where to meet…". RN: multiline `TextInput`, `textAlignVertical="top"`.
  - `.ev-pin-save` "Save note": marginTop 10, bg `#5b61e8`, color `#fff`, no border, borderRadius 13, padding `11px 20px`, fontSize 14, weight 700, transition `transform 0.15s`; `:active` scale(0.96).
- `.ev-delete` "Delete event": width 100%, marginTop 22, bg `#fff`, color `#ff3b30`, border `1.5px solid rgba(255,59,48,0.25)`, borderRadius 15, padding 14, fontSize 15, weight 700, transition `transform 0.15s, background 0.2s`; `:active` scale(0.98) bg `rgba(255,59,48,0.06)`.

---

## 5. SEED DATA (PLANS array, plans.html 574–615)

4 plans. Each: `{id, emoji, name, when, loc, invited[], going, maybe, mine?, day, note?, people[]}`.
- p0 🎮 "Smash night" · "Tonight · 8:00 PM" · "My place" · mine:true · day 0 · note "BYO controller. Pizza at 8:30 — Venmo me $6." · 6 people (You=Host going, Nik=going, Jeffery=going, Tara=maybe, Shashank=invited, Ansh=cant).
- p1 🍽️ "Birthday dinner" · "Fri · 7:00 PM" · "Marshall" · day 5 · 8 people (You going, +5 going, Tara/Marco maybe, Jeffery invited).
- p2 🎬 "Movie night" · "Sat · 9:00 PM" · "Union Theater" · day 6 · 6 people (You maybe, 3 going, Tara maybe, Helen invited).
- p3 🏀 "Weekend pickup" · "Sun · 2:00 PM" · "RPAC Court 3" · day 7 · 7 people (You **invited** → badge "Respond" pulsing, 5 going, Shashank invited).

`invited` (the face-pile strings) is separate from `people` (the roster); faces show `invited` initials, counts derive from `people`.

---

## 6. ANIMATIONS — @keyframes (exact frames)

| Name | Frames | Used by |
|---|---|---|
| `rise` (styles.css 239) | `to { opacity:1; transform:translateY(0) }` (from `.anim` base: opacity 0, translateY 12) | `.anim` entrances (0.5s) + `.sort-menu.open` (0.18s) |
| `respondPulse` (plans 145) | `0%,100% { box-shadow: 0 4px 12px rgba(91,97,232,0.32) }` `50% { box-shadow: 0 4px 18px rgba(91,97,232,0.55) }` | `.user-rsvp-badge.respond` |
| `evRowIn` (plans 342) | `from { opacity:0; transform:translateY(7px) }` `to { opacity:1; transform:translateY(0) }` | `.ev-row` |

### 6a. `.anim` entrance (styles.css 238–239)
- Base hidden: `opacity:0; transform:translateY(12px)`. Animation `rise 0.5s forwards` (default ease, fill forwards). Per-element `animation-delay`:
  - `.plan-primary` → **0.05s**
  - `.section-label` (SUGGESTED TO INVITE) → **0.10s**
  - `.carousel#suggCarousel` → **0.12s**
  - (The JS-rendered up-cards and section labels in `#upcomingList` have NO `.anim` class → they appear instantly, no entrance.)

### 6b. `respondPulse`
- 2.4s, `ease-in-out`, infinite. Box-shadow blur 12→18, alpha 0.32→0.55 at mid, back. (Only on a not-responded card, e.g. p3.)

### 6c. `evRowIn`
- 0.26s, `ease`, fill `both`. Each `.ev-row` replays on every `renderEvList()` (innerHTML rebuild) — i.e. on open, tab switch, and RSVP change. In RN replicate by keying rows so they re-mount per render (see §9).

### 6d. `.sort-menu.open`
- `rise 0.18s forwards` (same keyframe: opacity 0→1, translateY 12→0).

---

## 7. TRANSITIONS (property · duration · timing · [delay])

| Element | Properties | Duration | Timing |
|---|---|---|---|
| `.sheet` | transform | 0.4s | `cubic-bezier(0.32,0.72,0,1)` |
| `.sheet-scrim` | opacity | 0.32s | ease |
| `.ev-modal` | transform | 0.4s | `cubic-bezier(0.32,0.72,0,1)` |
| `.toast` | opacity, transform | 0.25s | ease (default) |
| `.plan-primary` | transform | 0.15s | ease |
| `.up-card` | transform | 0.16s | ease |
| `.user-rsvp-badge.respond:active` | transform (scale) | inherits none → instant; relies on `:active` |
| `.sugg-add` | background, transform | 0.2s / 0.15s | ease |
| `.pa-emoji` | border-color, background | 0.15s | ease |
| `.pa-sugg` | transform | 0.15s | ease |
| `.pa-input` | (none) | — | — |
| `.pa-auto` | transform, background | 0.15s / 0.2s | ease |
| `.pa-allbtn` | background, transform | 0.2s / 0.15s | ease |
| `.pa-addb` | transform, background, color | 0.15s / 0.2s / 0.2s | ease |
| `.pa-pill` | background, color, border-color, box-shadow | 0.2s each | ease |
| `.pa-create` | (none beyond active scale via `:active`? — has no transition decl) | — | — |
| `.sort-chip .tri` | transform | 0.2s | ease |
| `.sort-opt:active` | background | — | (instant) |
| `.ev-back` | transform, background | 0.15s / 0.2s | ease |
| `.ev-tab` | color, background, box-shadow | 0.2s each | ease |
| `.myrsvp-btn` | opacity, background, box-shadow | 0.22s each | ease |
| `.ev-nudge` | transform, background, color | 0.15s / 0.25s / 0.25s | ease |
| `.ev-pin textarea` | border-color | 0.2s | ease (on focus) |
| `.ev-pin-save` | transform | 0.15s | ease |
| `.ev-delete` | transform, background | 0.15s / 0.2s | ease |
| (shared toggle, not on this page) `.toggle::after` | transform | 0.3s | `cubic-bezier(0.4,1.3,0.5,1)` |

Active-press scales: `.plan-primary` 0.98, `.up-card` 0.99, `.sugg-add` 0.85, `.pa-auto`/`.pa-sugg` 0.98, `.pa-allbtn` 0.99, `.pa-addb` 0.93, `.user-rsvp-badge.respond` 0.94, `.ev-back` 0.9, `.myrsvp-btn` 0.97, `.ev-nudge`/`.ev-delete` 0.98, `.ev-pin-save` 0.96. (`:active` is instant CSS state; in RN use `Pressable` with `pressed` style or `withTiming` ~80–100ms.)

---

## 8. JS INTERACTIONS — handlers, state, timing constants

All timing literals quoted from source:

1. **`flash(msg)`** (618–622): sets toast text, adds `.show`; `clearTimeout(t._t); t._t = setTimeout(remove '.show', **2200ms**)`. Single shared toast, re-armed on each call (cancel previous timer).

2. **`toggleSugg(btn, name)`** (695–699): toggles `.added`; text `+`↔`✓`; if turned on → `flash('Reminder set to invite ' + name)`.

3. **`openPlan()`** (702–706): scrim+sheet `.open`; `paSheet.scrollTop = 0`. **`closePlan()`** removes `.open`. Scrim onclick closes.

4. **`pickPa(el, e)`** (711–715): clear `.sel` from all `.pa-emoji`, add to clicked; `paEmoji = e` (the emoji char).

5. **`applySuggestion()`** (717–723): `paEmoji='🍽️'`; mark the `🍽️` tile sel (matching by `textContent.trim()`); `paName.value='Smash & Subs'`; `paWhere.value='Your place'`; `flash('Suggestion applied ✨')`.

6. **`pickCustomIcon(el)`** (731–739): `prompt(...)` for an emoji; take **first glyph** via `[...v][0]`; set tile text, clear other sel, add sel, `paEmoji=e`. RN: replace `prompt` with a small input modal/sheet.

7. **`toggleAllFriends()`** (741–747): toggles `#paAllWrap` display; button text "Search all friends"↔"Close friend search"; on open `paSearch.focus()`.

8. **`filterPaFriends()`** (748–757): lowercase trimmed query; show row if `dataset.name.toLowerCase().includes(q)`; toggle `#paNoMatch` if 0 shown. (Substring match on full name.)

9. **`paToggleAdd(btn)`** (758–762): toggle `.added`; text "Add"↔"Added ✓"; if on → `flash('Inviting ' + dataset.name)`.

10. **Sort** (`SORT_LABEL` 764; `applySort` 765–774; `toggleSort` 775–782; `pickSort` 783–791):
    - `applySort(scope, mode)`: re-sorts `.pa-frow` nodes in place by `parseFloat(dataset[attr])` ascending — `dist`→data-dist, `time`→data-free, else `rec`→data-rec — then `appendChild` to reorder.
    - `toggleSort`: `ev.stopPropagation()`; close any other open chip; toggle this one's `.open` on chip + menu.
    - `pickSort`: set `.sel` on chosen opt, update `#paSortLabel`, run `applySort`, close menu.
    - Document-level click (792–794): clicking outside `.sort-chip` closes all open menus.

11. **`autoTime()`** (796–808): `btn.innerHTML='<span>⏳</span> Checking schedules…'`; `setTimeout(..., **650ms**)` then pick `windows[(count of added/on chips) % 4]` from `['Thu · 6:30 PM','Fri · 8:00 PM','Sat · 2:00 PM','Sun · 7:30 PM']`; set `#paWhen.value=pick`; restore button html; `flash('Best window for your crew · '+pick+' ✨')`. Count selector: `.pa-add-btn.added, .sugg-add.added, .pa-addb.added, .pa-pill.on` (note `.pa-add-btn` is a stale selector that matches nothing — only the latter 3 contribute).

12. **`createPlan()`** (809–820): name = trimmed `#paName` or 'New plan'; when = trimmed `#paWhen` or 'TBD'; loc = trimmed `#paWhere` or 'TBD'; `PLANS.unshift({id:'p'+Date.now(), emoji:paEmoji, name, when, loc, invited:['ME'], going:1, maybe:0, mine:true, day:0})`; clear the 3 inputs; `closePlan()`; `renderUpcoming()`; `flash('Plan created 🎉')`. New plan has no `people[]` → counts read 0 Going / 0 Maybe (countsOf returns 0/0/0; readout shows "0 Going · 0 Maybe").

13. **`renderUpcoming()`** (674–692): empty → empty state. Else `mine` = plans with `mine`, sorted by `day ?? 99` asc (stays on top). `others` = non-mine, sorted: **not-responded (`userStatusOf==='none'`) first (0 before 1), then by day**. Emit "YOU'RE HOSTING" (inline marginTop 8) + mine cards; then "UPCOMING" + others cards. `userStatusOf(p)`: mine→'host'; else find ME, if missing or 'invited'→'none', else me.st.

14. **`openEvent(id)`** (825–861): set icon/title/when/loc + maps href. If `p.mine` → `#evMyRsvp` = host statuspill; else → "YOUR RSVP" segmented control with active = me.st (default 'going'). `#evHostBlock` display '' if mine else none; if mine set `#evPinText.value=p.note||''`, reset nudge button. `refreshEvCounts(p)`; `setEvTab('going')`; add `.open` to modal; `ev-scroll.scrollTop=0`.

15. **`closeEvent()`** (862–864): remove `.open`.

16. **`setEvTab(tab)`** (865–869): set `evTab`; toggle `.active` on tabs by `dataset.tab===tab`; `renderEvList()`.

17. **`refreshEvCounts(p)`** (870–875): write `countsOf` numbers into the 3 `.ct` spans.

18. **`renderEvList()`** (876–892): filter people by tab — 'other' tab = `st==='invited'||st==='cant'`, else `st===evTab`. Empty → `.ev-empty`. Each row: tag = (st==='cant' ? "Can't make it" : x.circle); ME → name "You", class `.you`. innerHTML rebuild **replays evRowIn** for every row each call.

19. **`setMyRsvp(choice)`** (894–906): find/create ME in people, set `me.st=choice`; toggle `.active` on `.myrsvp-btn` by data-r; `refreshEvCounts`; **`setEvTab(choice==='cant' ? 'other' : choice)`** (jump active tab to where you landed so your avatar animates into the visible list); `renderUpcoming()` (sync dashboard); flash "Marked Can't make it" / "RSVP updated · Going|Maybe".

20. **`nudgeInvites()`** (907–912): add `.done` to nudge btn, text "✓ Nudged pending invites"; `flash('Nudged everyone who hasn\'t replied ⚡')`; `setTimeout(restore, **2200ms**)`.

21. **`savePinboard()`** (913–918): `p.note = trimmed #evPinText`; `flash('Announcement pinned 📌')`.

22. **`deleteEvent()`** (919–927): `confirm('Delete "name"? This can\'t be undone.')`; if ok → `PLANS = PLANS.filter(...)`; `closeEvent`; `renderUpcoming`; `flash('Event deleted')`. RN: replace `confirm` with `Alert.alert` 2-button.

23. **Initial call**: `renderUpcoming()` runs once on load (929).

**No countdown/setInterval on this page** (Plans is future-coordination; there is no live ticking timer here). The only timers are the 2200ms toast and 2200ms nudge-restore and the 650ms auto-time delay. There is no segmented "de-anim trick" or knob math on Plans (those belong to the Home slider) — the only segmented controls here are CSS-transition button groups (`.myrsvp`, `.ev-tabs`).

---

## 9. RN PORT NOTES (Reanimated 4 / Expo recipes)

**Cubic-bezier → Easing.** `cubic-bezier(0.32,0.72,0,1)` → `Easing.bezier(0.32, 0.72, 0, 1)`. CSS `ease` ≈ `Easing.bezier(0.25, 0.1, 0.25, 1)`. CSS `ease-in-out` ≈ `Easing.inOut(Easing.ease)`.

**Sheet slide (`.sheet`, 0.4s).** Use a `translateY` shared value. Sheet content height is dynamic (maxHeight 90% of screen) — measure on layout, store `H`. Open: `withTiming(0, {duration:400, easing:Easing.bezier(0.32,0.72,0,1)})`; close: `withTiming(H, {duration:400, ...})` then optionally unmount. Scrim opacity: `withTiming(open?1:0, {duration:320, easing:Easing.ease})`. Top corners 32 / bottom 46 → `borderTopLeftRadius/RightRadius:32`, `borderBottomLeftRadius/RightRadius:46`. Reset scrollTop=0 on open via `scrollRef.scrollTo({y:0,animated:false})`. Prefer a custom animated `View` over RN `Modal` so the 400ms bezier matches exactly (RN `Modal`'s `slide` preset is not this curve).

**Event modal (`.ev-modal`, 0.4s, same bezier).** Full-screen absolute View, `translateY` 100%→0 (use measured screen height). Same `Easing.bezier(0.32,0.72,0,1)`, duration 400. borderRadius 46 (rounds inside the device frame). Back chevron is an `Svg` `<Path d="M15 6l-6 6 6 6"/>` strokeWidth 2.4.

**Toast (0.25s).** Absolute, `bottom:108`. Animate opacity 0→1 (`withTiming 250`) AND translateY 16→0 together (`withTiming 250`). Auto-hide: `setTimeout` 2200ms, cancel-and-restart per call (store ref). maxWidth 80% of screen.

**`.anim` rise entrances.** opacity 0→1 + translateY 12→0 over 500ms (linear/ease-out default). Delays: FAB 50ms, "SUGGESTED" label 100ms, carousel 120ms. Use `entering={FadeInDown.duration(500).delay(d)}` (Reanimated layout anim) — FadeInDown's default offset is larger than 12; for exactness use a custom entering or a `useEffect`+`withDelay(d, withTiming(...))` on `opacity` and `translateY:12→0`.

**`respondPulse` (2.4s infinite).** Animate box-shadow → RN can't animate shadow cheaply; approximate with `withRepeat(withTiming(...), -1, true)` driving `shadowRadius` 12→18 / `shadowOpacity` ~0.32→0.55 (iOS) or an underlay glow View's opacity (Android). 2400ms, `Easing.inOut(Easing.ease)`, reverse=true.

**`evRowIn` per-row (0.26s ease, both).** Give each roster row a `key` that includes the active tab + person id so RN remounts rows on tab/RSVP change, and apply `entering={FadeInDown.duration(260).easing(Easing.ease)}` (offset 7). Because `setMyRsvp` jumps the tab, the ME row will re-mount in its new list and animate in — matches HTML.

**Carousels → FlatList.** Suggested-to-invite is a horizontal `FlatList` (`horizontal`, `showsHorizontalScrollIndicator={false}`, `ItemSeparatorComponent` for gap 10 or `contentContainerStyle gap`). The `.sugg-add` "+" badge is an absolutely-positioned `Pressable` at top:-3/right:-3 inside a `position:relative` avatar wrapper; ensure parent has `overflow:visible` (RN default visible, but a clipping ancestor will cut the badge — keep the chip non-clipping).

**Sticky FAB above nav.** FAB and nav must be siblings of the ScrollView at the screen root (absolute), NOT inside scroll content, so they stay pinned. FAB `bottom:100` ≈ floats just above the 92-tall nav. Add bottom content padding (`.bottom-pad` height 150) so the last card clears both.

**Frosted nav.** `expo-blur` `BlurView intensity≈20 tint="light"` + a `rgba(255,255,255,0.92)` overlay to hit the exact translucency; borderTop `1px rgba(0,0,0,0.04)`.

**Sort menu.** Absolute dropdown under the chip (`top: 100%+6`, right 0). Animate with the `rise` keyframe (opacity+translateY 12→0, 180ms). Outside-tap-to-close → a transparent full-screen `Pressable` behind the menu, or `onPress` on a backdrop. Triangle `▾` rotates 180° on open (`withTiming(open?180:0, {duration:200})`).

**Segmented controls (`.myrsvp`, `.ev-tabs`).** No sliding pill in the HTML — the active button simply gets a white bg + shadow via a 0.22s/0.2s opacity+background transition. Easiest faithful port: animate each button's bg color / opacity with `withTiming(220/200)`; unselected `.myrsvp-btn` are opacity 0.5. Per-option text colors are fixed (green/orange/red for myrsvp; gray→accent for ev-tabs).

**Toggle curve (reference).** Shared `.toggle::after` uses `cubic-bezier(0.4,1.3,0.5,1)` (overshoot) over 0.3s and `translateX(19px)` — not used on Plans but note for the Home spec; it implies `withSpring`-like overshoot if reused.

**Press scales.** Wrap pressables; on `pressed` apply the scale from §7 (e.g. 0.98/0.93/0.85) instantly or `withTiming(scale, {duration:90})` for a softer feel; CSS `:active` is effectively instant.

**Maps link.** `.ev-loc` → `Linking.openURL('https://maps.google.com/?q=' + encodeURIComponent(loc))`.

---

## 10. Z-INDEX STACK (bottom→top)
nav 10 · home-bar 15 · plan-primary(FAB) 20 / notch 20 · sort-menu 30 · sheet-scrim 40 · sheet 41 · notif-scrim 50 / notif-card 51 · toast 60 · ev-modal 70. (Event modal sits above everything incl. toast container z60 — but toast is invoked over the modal too; since toast is z60 < ev-modal z70, a flash fired from inside the modal renders BEHIND the modal. Replicate this layering faithfully, or, if undesirable, raise toast above the modal in RN — flag as an intentional HTML quirk.)
