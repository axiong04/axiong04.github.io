/* Design tokens ported from the prototype's styles.css :root.
   Green (`free`) means availability ONLY — keep that invariant. */
export const colors = {
  bgPage: '#0a0a0f',
  appBg: '#fbeef1',
  cardWhite: '#fffaf6',
  gradStart: '#ff8a5c',
  gradEnd: '#9a5cf0',
  accent: '#e1457e',
  free: '#20C997', // availability/free ONLY (warm teal)
  busy: '#ffcc33',
  offline: '#cbbfc8',
  textDark: '#241b26',
  textGray: '#71636c',
  // status accents (RSVP / availability readouts)
  mutedOrange: '#c98a00', // "maybe"
  mutedRed: '#d9534f',    // "can't"
  greenGlow: 'rgba(32,201,151,0.45)',
  purpleBorder: '#f3d9e4', // light-purple outline (Custom button etc.)
  // gradients — busy = cool blue-purple, available (free) = warm sunset
  heroGradient: ['#B47CE0', '#E0A6E6'] as const,
  heroGradientFree: ['#ff8a5c', '#9a5cf0'] as const,
} as const;

/* Avatar gradient palette (initials-only avatars). Keys persisted on the user doc
   (UserDoc.avatarColor). NO availability-green here — green means "free" only.
   Warm-sunset: every ramp stays on-palette yet stays visually distinct so
   initials avatars remain tell-apart-able. Keys unchanged; values warmed. */
export const AVATAR_GRADIENTS: Record<string, readonly [string, string]> = {
  indigo: ['#ff8a5c', '#9a5cf0'],   // coral → violet (brand default)
  violet: ['#a96cf0', '#7a4fd0'],   // pink-violet → deep violet
  blue: ['#ff8a5c', '#e1457e'],     // coral → rose
  teal: ['#ffb27a', '#ff7a9c'],     // peach → warm pink
  rose: ['#f5a3b9', '#e1457e'],     // pink → rose
  amber: ['#fbbf24', '#f59e0b'],    // amber (already warm)
  slate: ['#cbbfc8', '#71636c'],    // warm gray
  fuchsia: ['#f48fd0', '#b6379e'],  // warm magenta
};
export const AVATAR_KEYS = Object.keys(AVATAR_GRADIENTS);
export function gradForColor(key?: string): readonly [string, string] {
  return (key && AVATAR_GRADIENTS[key]) || AVATAR_GRADIENTS.indigo;
}
