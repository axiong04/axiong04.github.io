/* Runtime accent-theme system (mirrors the web prototype's theme engine).
   A theme overrides the *accent* family only — accent, the 2-stop brand gradient,
   and the wordmark's 2nd stop. The semantic `free` teal, busy yellow, etc. live in
   tokens.ts and are NEVER themed. Selection persists under the shared 'pling_theme'
   key so it survives restarts. Consume via useTheme(); the static `colors` token
   still holds the Sunset defaults for anything not yet wired to the hook. */
import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeKey = 'sunset' | 'berry' | 'lagoon' | 'watermelon' | 'citrus' | 'graphite';
/* grad = brand AVAILABLE gradient (two distinct colors, wide hue). busy = BUSY card gradient.
   Both hardcoded per theme — no derivation. */
export type ThemeDef = { key: ThemeKey; name: string; accent: string; grad: readonly [string, string]; accent2: string; busy: readonly [string, string] };

export const THEMES: Record<ThemeKey, ThemeDef> = {
  sunset:     { key: 'sunset',     name: 'Sunset',     accent: '#e1457e', grad: ['#ff8a5c', '#9a5cf0'], accent2: '#a96cf0', busy: ['#3d2b8f', '#5b4acd'] },
  berry:      { key: 'berry',      name: 'Berry',      accent: '#6366f1', grad: ['#f472b6', '#6366f1'], accent2: '#f472b6', busy: ['#2d1b6b', '#4a1a5c'] },
  lagoon:     { key: 'lagoon',     name: 'Lagoon',     accent: '#a855f7', grad: ['#22d3ee', '#a855f7'], accent2: '#22d3ee', busy: ['#1a1a6b', '#2d1b8f'] },
  watermelon: { key: 'watermelon', name: 'Watermelon', accent: '#fb7185', grad: ['#fb7185', '#34d399'], accent2: '#34d399', busy: ['#1a4a3a', '#0f3a2a'] },
  citrus:     { key: 'citrus',     name: 'Citrus Pop', accent: '#ec4899', grad: ['#fbbf24', '#ec4899'], accent2: '#fbbf24', busy: ['#4a1a4a', '#2d0f3a'] },
  graphite:   { key: 'graphite',   name: 'Graphite',   accent: '#475569', grad: ['#64748b', '#334155'], accent2: '#94a3b8', busy: ['#1a2a3a', '#0f1a2a'] },
};
export const THEME_ORDER: ThemeKey[] = ['sunset', 'berry', 'lagoon', 'watermelon', 'citrus', 'graphite'];

export type Saved = ThemeKey | { custom: string };
export type ResolvedTheme = {
  key: ThemeKey | 'custom';
  accent: string;
  accentRgb: string;                 // "r, g, b" — for faint accent tints: `rgba(${accentRgb}, 0.1)`
  grad: readonly [string, string];   // brand gradient = AVAILABLE status card
  accent2: string;
  busy: readonly [string, string];   // BUSY status card
  availShadow: string;               // rgba — hero shadow when available
  busyShadow: string;                // rgba — hero shadow when busy
};

function hexToRgb(h: string): [number, number, number] {
  let s = h.replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function toHex(rgb: number[]): string {
  return '#' + rgb.map((c) => ('0' + Math.max(0, Math.min(255, Math.round(c))).toString(16)).slice(-2)).join('');
}
function lighten(hex: string, amt: number): string {
  return toHex(hexToRgb(hex).map((c) => c + (255 - c) * amt));
}
function rgba(hex: string, a: number): string {
  return `rgba(${hexToRgb(hex).join(', ')}, ${a})`;
}

export function resolveTheme(saved: Saved): ResolvedTheme {
  if (saved && typeof saved === 'object' && 'custom' in saved) {
    const c = saved.custom;
    const busy: [string, string] = [lighten(c, 0.42), lighten(c, 0.66)];
    return { key: 'custom', accent: c, accentRgb: hexToRgb(c).join(', '), grad: [lighten(c, 0.28), c], accent2: lighten(c, 0.22), busy, availShadow: rgba(c, 0.4), busyShadow: rgba(busy[0], 0.42) };
  }
  const t = THEMES[saved as ThemeKey] || THEMES.sunset;
  return { key: t.key, accent: t.accent, accentRgb: hexToRgb(t.accent).join(', '), grad: t.grad, accent2: t.accent2, busy: t.busy, availShadow: rgba(t.accent, 0.4), busyShadow: rgba(t.busy[0], 0.42) };
}

type Ctx = { theme: ResolvedTheme; saved: Saved; setTheme: (s: Saved) => void };
const ThemeCtx = createContext<Ctx>({ theme: resolveTheme('sunset'), saved: 'sunset', setTheme: () => {} });

export function useTheme() { return useContext(ThemeCtx); }

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [saved, setSaved] = useState<Saved>('sunset');

  useEffect(() => {
    AsyncStorage.getItem('pling_theme')
      .then((v) => { if (v) { try { setSaved(JSON.parse(v)); } catch {} } })
      .catch(() => {});
  }, []);

  const setTheme = useCallback((s: Saved) => {
    setSaved(s);
    AsyncStorage.setItem('pling_theme', JSON.stringify(s)).catch(() => {});
  }, []);

  const theme = useMemo(() => resolveTheme(saved), [saved]);
  const value = useMemo(() => ({ theme, saved, setTheme }), [theme, saved, setTheme]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}
