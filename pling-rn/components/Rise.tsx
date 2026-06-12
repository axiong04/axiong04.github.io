import { ReactNode, useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { EASE, D } from '@/theme/easings';

/* `.anim` rise entrance: opacity 0→1 + translateY 12→0 over 500ms ease, staggered by `delay`.
   Replays every time the screen regains tab focus — expo-router keeps tabs mounted, so a
   mount-only animation would play once per session. While blurred the screen isn't visible,
   so resetting to 0 is invisible; on refocus the stagger runs again. */
export function Rise({ delay = 0, duration = D.rise, children, style }: { delay?: number; duration?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = useSharedValue(0);
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) { p.value = 0; return; }
    p.value = 0;
    p.value = withDelay(delay, withTiming(1, { duration, easing: EASE }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused]);
  const s = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: 12 * (1 - p.value) }] }));
  return <Animated.View style={[style, s]}>{children}</Animated.View>;
}

/* Container fadeUp (feed-list): opacity 0→1 + translateY 8→0 over 280ms ease. Re-runs by `replayKey`. */
export function FadeUp({ replayKey, children, style }: { replayKey: string | number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = 0;
    p.value = withTiming(1, { duration: D.fadeUp, easing: EASE });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayKey]);
  const s = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: 8 * (1 - p.value) }] }));
  return <Animated.View style={[style, s]}>{children}</Animated.View>;
}
