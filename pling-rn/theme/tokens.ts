/* Design tokens ported from the prototype's styles.css :root.
   Green (`free`) means availability ONLY — keep that invariant. */
export const colors = {
  bgPage: '#0a0a0f',
  appBg: '#eef0fb',
  cardWhite: '#ffffff',
  gradStart: '#7c83f0',
  gradEnd: '#6a6fe8',
  accent: '#5b61e8',
  free: '#22c55e', // availability/free ONLY
  busy: '#ffcc33',
  offline: '#c2c6d6',
  textDark: '#1d1f2b',
  textGray: '#9094a6',
  // status accents (RSVP / availability readouts)
  mutedOrange: '#c98a00', // "maybe"
  mutedRed: '#d9534f',    // "can't"
  greenGlow: 'rgba(34,197,94,0.45)',
  purpleBorder: '#DCD6F7', // light-purple outline (Custom button etc.)
  // gradients
  heroGradient: ['#7c83f0', '#6a6fe8'] as const,
  heroGradientFree: ['#43c96f', '#2faf5c'] as const,
} as const;

export const radius = {
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  card: 28,
  pill: 36,
} as const;

export const spacing = { xs: 6, sm: 10, md: 14, lg: 18, xl: 22 } as const;

export const shadow = {
  card: {
    shadowColor: '#5b61e8',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  hero: {
    shadowColor: '#6a6fe8',
    shadowOpacity: 0.4,
    shadowRadius: 36,
    shadowOffset: { width: 0, height: 16 },
    elevation: 8,
  },
} as const;

export const font = {
  // RN has no global font-family; set per-Text or via a custom font later.
  weightBold: '700' as const,
  weightHeavy: '800' as const,
};
