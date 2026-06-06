import { useState } from 'react';
import { StyleSheet, Text, View, LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  runOnJS,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme/tokens';

const KNOB = 60;
const PAD = 6;

type Props = { available: boolean; onChange: (v: boolean) => void };

/* Port of the prototype's slide-to-set control. Drag or tap the knob across;
   crossing the midpoint flips Busy <-> Available. */
export function StatusSlider({ available, onChange }: Props) {
  const [trackW, setTrackW] = useState(0);
  const maxX = Math.max(0, trackW - KNOB - PAD * 2);
  const x = useSharedValue(available ? maxX : 0);
  const start = useSharedValue(0);

  function onLayout(e: LayoutChangeEvent) {
    const w = e.nativeEvent.layout.width;
    setTrackW(w);
    x.value = available ? Math.max(0, w - KNOB - PAD * 2) : 0;
  }

  const settle = (toAvailable: boolean) => {
    'worklet';
    x.value = withSpring(toAvailable ? maxX : 0, { damping: 18, stiffness: 180 });
    runOnJS(onChange)(toAvailable);
  };

  const pan = Gesture.Pan()
    .onBegin(() => {
      start.value = x.value;
    })
    .onUpdate((e) => {
      const nx = start.value + e.translationX;
      x.value = Math.min(Math.max(0, nx), maxX);
    })
    .onEnd(() => {
      settle(x.value > maxX / 2);
    });

  const tap = Gesture.Tap().onEnd(() => settle(!available));

  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const fillStyle = useAnimatedStyle(() => ({ width: KNOB + x.value }));

  return (
    <GestureDetector gesture={Gesture.Race(pan, tap)}>
      <View style={styles.track} onLayout={onLayout}>
        <Animated.View style={[styles.fill, fillStyle]} />
        <Text style={[styles.hint, available && styles.hintHidden]}>
          {available ? '‹‹‹ Slide to be busy' : 'Slide to be free ›››'}
        </Text>
        <Animated.View style={[styles.knob, knobStyle]}>
          <Ionicons
            name={available ? 'arrow-back' : 'arrow-forward'}
            size={24}
            color={available ? colors.free : colors.accent}
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.16)',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 36,
  },
  hint: {
    textAlign: 'center',
    color: 'rgba(255,255,255,0.8)',
    fontSize: 15,
    fontWeight: '600',
  },
  hintHidden: { opacity: 0.9 },
  knob: {
    position: 'absolute',
    left: PAD,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
});
