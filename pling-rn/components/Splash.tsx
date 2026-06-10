import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolateColor, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { APP_NAME } from '@/theme/config';
import { useTheme } from '@/theme/ThemeProvider';
import { colors } from '@/theme/tokens';

/* Boot splash. The "Pling!" wordmark bounces letter-by-letter on a continuous loop (same easter-egg
   motion as AppName, but never-ending) while the app waits for auth + the user doc to load — so the
   user sees one stable screen instead of auth/onboarding frames flashing past before settling. */

const FS = 52;
const WORD = (APP_NAME + '!').split('');     // ['P','l','i','n','g','!']
const GAP = 2.4;                              // trailing pause (in letter-steps) before the wave restarts
const STEP_MS = 150;                          // time the wave takes to advance one letter

function hexToRgb(h: string): [number, number, number] {
  let s = h.replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lerpHex(a: string, b: string, t: number): string {
  const x = hexToRgb(a), y = hexToRgb(b);
  return '#' + x.map((v, i) => ('0' + Math.round(v + (y[i] - v) * t).toString(16)).slice(-2)).join('');
}

export function Splash() {
  const { theme } = useTheme();
  // single linear driver sweeping 0..(N+GAP) forever; each letter peaks as the wave passes its index.
  const t = useSharedValue(0);
  const span = WORD.length + GAP;
  useEffect(() => {
    t.value = 0;
    t.value = withRepeat(withTiming(span, { duration: span * STEP_MS, easing: Easing.linear }), -1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={[st.fill, { backgroundColor: colors.appBg }]}>
      <View style={st.row}>
        {WORD.map((ch, i) => (
          <Letter key={i} ch={ch} idx={i} t={t}
            rest={i === WORD.length - 1 ? theme.accent2 : lerpHex(theme.grad[0], theme.grad[1], i / (WORD.length - 2))}
            theme={theme} bang={ch === '!'} />
        ))}
      </View>
    </View>
  );
}

function Letter({ ch, idx, t, rest, theme, bang }: {
  ch: string; idx: number; t: { value: number }; rest: string;
  theme: { grad: readonly [string, string]; accent: string }; bang?: boolean;
}) {
  const style = useAnimatedStyle(() => {
    const phase = t.value - idx;                 // >0 once the wave reaches this letter
    const h = phase > 0 && phase < 1 ? Math.sin(phase * Math.PI) : 0; // 0→1→0 arc
    const ty = h * (bang ? -22 : -16);
    const scale = bang ? 1 + 0.3 * h : 1 + 0.06 * h;
    const color = interpolateColor(h, [0, 0.5, 1], [rest, theme.grad[0], theme.accent]);
    return { transform: [{ translateY: ty }, { scale }], color };
  });
  return <Animated.Text style={[st.ltr, style]}>{ch}</Animated.Text>;
}

const st = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-end', height: FS + 28 },
  ltr: { fontSize: FS, fontWeight: '800', letterSpacing: -0.5, lineHeight: FS + 6 },
});
