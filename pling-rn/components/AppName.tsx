import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolate, interpolateColor, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { APP_NAME } from '@/theme/config';
import { useTheme } from '@/theme/ThemeProvider';
import { EASE } from '@/theme/easings';

/* Gradient app-name logo. Tapping it replays an easter egg: each letter of
   "Pling!" jumps up in sequence (~9px, 80ms stagger) cycling the current
   theme's sunset accents; the "!" lands last with a bigger jump + a 1.0→1.3
   scale pop. Whole run finishes under 700ms (bang starts at 5·80=400ms, ~290ms long).
   At rest the letters read as a gradient by sampling theme.grad[0]→grad[1] across the word. */

const FS = 36;
const STAGGER = 80;
const WORD = APP_NAME.split('');           // ['P','l','i','n','g']
const LAST = WORD.length;                   // index of the "!"

function hexToRgb(h: string): [number, number, number] {
  let s = h.replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lerpHex(a: string, b: string, t: number): string {
  const x = hexToRgb(a), y = hexToRgb(b);
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return '#' + c.map((v) => ('0' + v.toString(16)).slice(-2)).join('');
}

export function AppName() {
  const { theme } = useTheme();
  const [trigger, setTrigger] = useState(0);

  // idle auto-bounce — replays the jump every once in a while on its own
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const delay = 90000 + Math.random() * 150000; // random 1.5–4 min
      id = setTimeout(() => { setTrigger((t) => t + 1); schedule(); }, delay);
    };
    schedule();
    return () => clearTimeout(id);
  }, []);

  return (
    <Pressable onPress={() => setTrigger((t) => t + 1)} hitSlop={8}>
      <View style={st.row}>
        {WORD.map((ch, i) => (
          <Letter key={i} ch={ch} idx={i} trigger={trigger}
            rest={lerpHex(theme.grad[0], theme.grad[1], WORD.length > 1 ? i / (WORD.length - 1) : 0)}
            theme={theme} />
        ))}
        <Letter ch="!" idx={LAST} trigger={trigger} rest={theme.accent2} theme={theme} bang />
      </View>
    </Pressable>
  );
}

function Letter({ ch, idx, trigger, rest, theme, bang }: {
  ch: string; idx: number; trigger: number; rest: string;
  theme: { grad: readonly [string, string]; accent: string }; bang?: boolean;
}) {
  const p = useSharedValue(0);

  // replay on every press (trigger bump). 0→1→0: peak at the top of the jump.
  const onTrigger = () => {
    const half = bang ? 145 : 140;
    p.value = 0;
    p.value = withDelay(idx * STAGGER, withSequence(
      withTiming(1, { duration: half, easing: EASE }),
      withTiming(0, { duration: half, easing: EASE }),
    ));
  };
  // run the effect when `trigger` changes (skip initial 0)
  useTriggered(trigger, onTrigger);

  const style = useAnimatedStyle(() => {
    const ty = interpolate(p.value, [0, 1], [0, bang ? -13 : -9]);
    const scale = bang ? interpolate(p.value, [0, 1], [1, 1.3]) : 1;
    const color = interpolateColor(p.value, [0, 0.4, 0.7, 1], [rest, theme.grad[0], theme.accent, theme.grad[1]]);
    return { transform: [{ translateY: ty }, { scale }], color };
  });

  return <Animated.Text style={[st.ltr, style]}>{ch}</Animated.Text>;
}

/* tiny effect helper — fires the callback whenever `n` changes, not on mount */
function useTriggered(n: number, fn: () => void) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    fn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', height: 48 },
  ltr: { fontSize: FS, fontWeight: '800', letterSpacing: -0.5, lineHeight: FS + 4 },
});
