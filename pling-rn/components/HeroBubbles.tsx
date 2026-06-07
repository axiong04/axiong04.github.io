import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { BUBBLE, D } from '@/theme/easings';

/* 3 translucent background bubbles that glide between the Busy and Available layouts
   over 800ms cubic-bezier(0.22,1,0.36,1), staggered 0/50/100ms.

   Blur-pulse: HTML fires `.moving { animation: bubBlur 0.8s }` on every slide
   (@keyframes bubBlur: filter blur 0 → 4px → 0). Native RN has no cheap blur-on-view,
   so we approximate the transient soften with an opacity dip (1 → ~0.5 → 1) over the same
   800ms, synced to the glide — reads as the bubble briefly smearing as it moves.
   On web, react-native-svg/RNW could do `filter` but we keep one cross-platform path. */
const BUBBLES = [
  { base: { width: 168, height: 168, top: -54, right: -46 }, to: { tx: 30, ty: 20, s: 1.05 }, delay: 0 },
  { base: { width: 104, height: 104, bottom: -44, left: -24 }, to: { tx: 60, ty: -14, s: 1.08 }, delay: 50 },
  { base: { width: 60, height: 60, top: 32, left: 120 }, to: { tx: 46, ty: 16, s: 0.92 }, delay: 100 },
];

export function HeroBubbles({ available }: { available: boolean }) {
  return <>{BUBBLES.map((b, i) => <Bubble key={i} b={b} available={available} />)}</>;
}

function Bubble({ b, available }: { b: (typeof BUBBLES)[number]; available: boolean }) {
  const p = useSharedValue(available ? 1 : 0);
  const blur = useSharedValue(0); // 0 = sharp, 1 = mid-glide soften
  const first = useRef(true);
  useEffect(() => {
    p.value = withDelay(b.delay, withTiming(available ? 1 : 0, { duration: D.bubble, easing: BUBBLE }));
    if (first.current) { first.current = false; return; } // no pulse on initial mount
    // one-shot soften: up over the first half of the glide, back to sharp over the second
    blur.value = withSequence(
      withTiming(1, { duration: D.bubble / 2, easing: BUBBLE }),
      withTiming(0, { duration: D.bubble / 2, easing: BUBBLE }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available]);
  const s = useAnimatedStyle(() => ({
    opacity: 1 - blur.value * 0.5,
    transform: [
      { translateX: p.value * b.to.tx },
      { translateY: p.value * b.to.ty },
      // a hair of extra scale at the soften peak sells the "blur smear" on native
      { scale: (1 + p.value * (b.to.s - 1)) * (1 + blur.value * 0.04) },
    ],
  }));
  return <Animated.View pointerEvents="none" style={[st.bubble, b.base, s]} />;
}

const st = StyleSheet.create({
  bubble: { position: 'absolute', borderRadius: 9999, backgroundColor: 'rgba(255,255,255,0.12)', zIndex: 0 },
});
