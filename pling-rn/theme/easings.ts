import { Easing } from 'react-native-reanimated';

/* Exact CSS easings ported 1:1 from the HTML prototype (see PARITY_SPECS).
   CSS `ease` / unspecified = cubic-bezier(0.25,0.1,0.25,1). */
export const EASE = Easing.bezier(0.25, 0.1, 0.25, 1);        // default / `ease`
export const SHEET = Easing.bezier(0.32, 0.72, 0, 1);        // bottom sheets, notif card, setSlideIn
export const KNOB = Easing.bezier(0.34, 1.4, 0.5, 1);        // status slider knob settle (overshoot)
export const TOGGLE = Easing.bezier(0.4, 1.3, 0.5, 1);       // toggle knob (overshoot)
export const BUBBLE = Easing.bezier(0.22, 1, 0.36, 1);       // hero background bubble glide
export const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);        // CSS `ease-out` — status card bg settle on release

/* Durations (ms) — keep distinct per spec §16 */
export const D = {
  heroCrossfade: 500,
  bubble: 800,
  knobSettle: 320,
  knobStroke: 300,
  rise: 500,
  riseMenu: 180,
  // Page-open entrance — shared across the 4 tabs so Home/Circles/Plans/Discover rise in identically.
  // Lead block (hero / segment / filters) at pgLead, then list items stagger from pgItem by pgGap.
  pgLead: 60,
  pgItem: 120,
  pgGap: 45,
  fadeUp: 280,
  sheetChooser: 360,
  backdropChooser: 300,
  sheetBase: 400,
  scrimBase: 320,
  setSlide: 280,
  toast: 250,
  toastVisible: 2200,
  toggleTrack: 300,
  toggleKnob: 300,
  notifCard: 260,
  notifScrim: 250,
} as const;
