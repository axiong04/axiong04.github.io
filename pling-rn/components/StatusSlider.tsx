import { useEffect, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, withRepeat, withSequence, withDelay, runOnJS, type SharedValue } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme/ThemeProvider';
import { KNOB as KNOB_EASE, EASE, EASE_OUT, D } from '@/theme/easings';

const KNOB = 56;
const PAD = 5;

/* Exact port of the prototype slide-to-set control:
   track h66, knob 56 inset 5, fill width 56+x, knob settle 320ms bezier(0.34,1.4,0.5,1),
   no transition while dragging, midpoint flip, track-tap toggles, pulsing hint arrows. */
export function StatusSlider({ available, onChange, progress }: { available: boolean; onChange: (v: boolean) => void; progress?: SharedValue<number> }) {
  const { theme } = useTheme();
  const [trackW, setTrackW] = useState(0);
  const x = useSharedValue(0);          // knob translateX 0..maxX
  const maxX = useSharedValue(0);
  const start = useSharedValue(0);
  const dragging = useSharedValue(false);
  const av = useSharedValue(available ? 1 : 0); // arrow rotate driver
  // Drag progress 0(busy)..1(available) for the hero card background. Tracks the finger in real
  // time during a drag; on release animates to the nearest end over 300ms ease-out — independent
  // of the knob's springy settle, so the card eases cleanly to its end color.
  const setProg = (v: number) => { 'worklet'; if (progress) progress.value = v; };
  const animProg = (to: number) => { 'worklet'; if (progress) progress.value = withTiming(to, { duration: 300, easing: EASE_OUT }); };

  function onLayout(e: LayoutChangeEvent) {
    const w = e.nativeEvent.layout.width;
    setTrackW(w);
    const mx = Math.max(0, w - KNOB - PAD * 2);
    maxX.value = mx;
    if (!dragging.value) { x.value = available ? mx : 0; setProg(available ? 1 : 0); }
  }

  // Sync the knob to `available` (initial load, auto-off, tap). Derive the max travel from trackW
  // (deterministic state) rather than the maxX shared value — `available` can flip to true (a fast
  // me-doc load) before onLayout has written maxX.value, which previously slid the knob to 0/busy
  // even though the status is Available ("slider in busy position on open"). Gate on trackW so we
  // never animate before the width is known.
  useEffect(() => {
    av.value = withTiming(available ? 1 : 0, { duration: D.knobStroke, easing: EASE });
    if (trackW <= 0 || dragging.value) return;
    const mx = Math.max(0, trackW - KNOB - PAD * 2);
    x.value = withTiming(available ? mx : 0, { duration: D.knobSettle, easing: KNOB_EASE });
    animProg(available ? 1 : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available, trackW]);

  const pan = Gesture.Pan()
    .onBegin(() => { dragging.value = true; start.value = x.value; })
    .onUpdate((e) => {
      x.value = Math.min(Math.max(0, start.value + e.translationX), maxX.value);
      setProg(maxX.value > 0 ? x.value / maxX.value : 0); // real-time, follows the finger
    })
    .onEnd(() => {
      const toAvail = x.value > maxX.value / 2;
      x.value = withTiming(toAvail ? maxX.value : 0, { duration: D.knobSettle, easing: KNOB_EASE });
      av.value = withTiming(toAvail ? 1 : 0, { duration: D.knobStroke, easing: EASE });
      animProg(toAvail ? 1 : 0); // 300ms ease-out to the nearest end
      runOnJS(onChange)(toAvail);
    })
    .onFinalize(() => { dragging.value = false; }); // always clears — even if Pan loses the Race to a Tap (onEnd wouldn't fire)
  // Tap toggles from the knob's current side and drives the settle animation itself. Don't lean on
  // the effect: after a tap, onBegin may leave `dragging` true until onFinalize, which would make
  // the effect's `if (!dragging.value)` skip the knob glide (the reported "tap doesn't animate" bug).
  const tap = Gesture.Tap().onEnd(() => {
    dragging.value = false;
    const toAvail = x.value < maxX.value / 2; // knob on the left (busy) → go available
    x.value = withTiming(toAvail ? maxX.value : 0, { duration: D.knobSettle, easing: KNOB_EASE });
    av.value = withTiming(toAvail ? 1 : 0, { duration: D.knobStroke, easing: EASE });
    animProg(toAvail ? 1 : 0);
    runOnJS(onChange)(toAvail);
  });

  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const fillStyle = useAnimatedStyle(() => ({ width: KNOB + x.value }));
  const arrowStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${av.value * 180}deg` }] }));

  return (
    <GestureDetector gesture={Gesture.Race(pan, tap)}>
      <View style={styles.track} onLayout={onLayout}>
        <Animated.View style={[styles.fill, fillStyle]} />
        {/* hint swaps instantly with state (no CSS transition in source) */}
        {available ? (
          <View style={[styles.hint, styles.hintLeft]}>
            <PulseArrows dir="left" />
            <Text style={styles.hintTxt}>Slide to be busy</Text>
          </View>
        ) : (
          <View style={[styles.hint, styles.hintRight]}>
            <Text style={styles.hintTxt}>Slide to be free</Text>
            <PulseArrows dir="right" />
          </View>
        )}
        <Animated.View style={[styles.knob, knobStyle]}>
          <Animated.View style={arrowStyle}>
            <Ionicons name="arrow-forward" size={24} color={theme.accent} />
          </Animated.View>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

/* three ››› chevrons, each pulsing opacity 0.3↔1 over 1.4s, staggered 0/200/400ms */
function PulseArrows({ dir }: { dir: 'left' | 'right' }) {
  const ch = dir === 'right' ? '›' : '‹';
  return (
    <View style={styles.arrows}>
      {[0, 200, 400].map((d) => <PulseChar key={d} delay={d} ch={ch} />)}
    </View>
  );
}
function PulseChar({ delay, ch }: { delay: number; ch: string }) {
  const o = useSharedValue(0.3);
  useEffect(() => {
    o.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 700, easing: EASE }), withTiming(0.3, { duration: 700, easing: EASE })), -1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const s = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.Text style={[styles.arrowChar, s]}>{ch}</Animated.Text>;
}

const styles = StyleSheet.create({
  track: { height: 66, borderRadius: 33, backgroundColor: 'rgba(255,255,255,0.16)', justifyContent: 'center', overflow: 'hidden', marginBottom: 13 },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 33 },
  hint: { position: 'absolute', top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 4 },
  hintRight: { left: 0, right: 0 },
  hintLeft: { left: 0, right: 0 },
  hintTxt: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.8)', letterSpacing: 0.3 },
  arrows: { flexDirection: 'row', columnGap: 5 },
  arrowChar: { color: 'rgba(255,255,255,0.85)', fontSize: 16, fontWeight: '700' },
  knob: { position: 'absolute', top: 5, left: 5, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
});
