import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { interpolate, interpolateColor, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { colors } from '@/theme/tokens';
import { TOGGLE, EASE, D } from '@/theme/easings';

/* Generic switch — 46×27 track, 22px knob, 19px travel.
   Track color fades over 300ms (ease); knob slides 300ms with overshoot bezier(0.4,1.3,0.5,1). */
export function Toggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const knob = useSharedValue(on ? 1 : 0);   // overshoot driver
  const track = useSharedValue(on ? 1 : 0);  // color driver (plain ease)

  useEffect(() => {
    knob.value = withTiming(on ? 1 : 0, { duration: D.toggleKnob, easing: TOGGLE });
    track.value = withTiming(on ? 1 : 0, { duration: D.toggleTrack, easing: EASE });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(track.value, [0, 1], [colors.offline, colors.free]),
  }));
  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(knob.value, [0, 1], [0, 19]) }],
  }));

  return (
    <Pressable onPress={onToggle} hitSlop={6}>
      <Animated.View style={[st.track, trackStyle]}>
        <Animated.View style={[st.knob, knobStyle]} />
      </Animated.View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  track: { width: 46, height: 27, borderRadius: 14, justifyContent: 'center' },
  knob: { position: 'absolute', top: 2.5, left: 2.5, width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
});
