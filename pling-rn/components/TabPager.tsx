import { useEffect, useState } from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import HomeScreen from '@/screens/HomeScreen';
import CirclesScreen from '@/screens/CirclesScreen';
import PlansScreen from '@/screens/PlansScreen';
import DiscoverScreen from '@/screens/DiscoverScreen';
import { TabBar } from '@/components/TabBar';
import { onGoTab, setActiveTab, TAB_COUNT } from '@/lib/tabNav';

/* Custom edge-swipe pager — replaces expo-router <Tabs>. All four screens are mounted side-by-side
   in one horizontal strip that translates with the finger (Snapchat-style: you see the current and
   the adjacent screen at once mid-swipe). A half swipe springs back; a past-threshold swipe commits.

   EDGE-ONLY: the pan only starts when the finger goes down within EDGE px of the left/right screen
   edge — so vertical scrolls and in-screen horizontal carousels (Plans ideas, Discover) never get
   hijacked. Direction is decided by the drag, not which edge, so either edge can page either way. */

const SCREENS = [HomeScreen, CirclesScreen, PlansScreen, DiscoverScreen];
const EDGE = 45;                 // px band at each edge where a tab swipe may begin
const COMMIT_FRAC = 0.42;        // fraction of screen width that commits to the next tab
const FLING_V = 800;             // px/s velocity that commits even on a short drag
const SPRING = { damping: 24, stiffness: 220, mass: 0.7 } as const;

export function TabPager({ initialIndex = 0 }: { initialIndex?: number }) {
  const W = Dimensions.get('window').width;
  const [index, setIndex] = useState(initialIndex);
  const tx = useSharedValue(-initialIndex * W);

  // gesture bookkeeping (UI thread)
  const edgeOk = useSharedValue(false);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  // commit to an index: update JS state + publish active tab, spring the strip into place.
  const settle = (i: number) => {
    setIndex(i);
    setActiveTab(i);
    tx.value = withSpring(-i * W, SPRING);
  };

  // external goTab (TabBar taps go direct; cross-tab hub calls land here)
  useEffect(() => onGoTab((i) => { if (i >= 0 && i < TAB_COUNT) settle(i); }), []); // eslint-disable-line react-hooks/exhaustive-deps
  // announce the initial tab once (e.g. Discover refresh if it's the landing tab)
  useEffect(() => { setActiveTab(initialIndex); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pan = Gesture.Pan()
    .manualActivation(true)
    .onTouchesDown((e) => {
      // absoluteX/Y are screen-relative — the strip itself is 4×-wide and translated, so its local
      // x would put the "edge" in the wrong place on every tab but Home.
      const t = e.changedTouches[0];
      startX.value = t.absoluteX;
      startY.value = t.absoluteY;
      edgeOk.value = t.absoluteX < EDGE || t.absoluteX > W - EDGE; // started at a screen edge?
    })
    .onTouchesMove((e, state) => {
      if (!edgeOk.value) { state.fail(); return; }
      const t = e.changedTouches[0];
      const dx = t.absoluteX - startX.value;
      const dy = t.absoluteY - startY.value;
      // activate only on a clearly horizontal intent; bail to let vertical scroll through
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) state.activate();
      else if (Math.abs(dy) > 12) state.fail();
    })
    .onUpdate((e) => {
      let raw = -index * W + e.translationX;
      const min = -(TAB_COUNT - 1) * W;
      const max = 0;
      // rubber-band past the ends
      if (raw > max) raw = max + (raw - max) * 0.3;
      else if (raw < min) raw = min + (raw - min) * 0.3;
      tx.value = raw;
    })
    .onEnd((e) => {
      const thresh = W * COMMIT_FRAC;
      let target = index;
      if ((e.translationX < -thresh || e.velocityX < -FLING_V) && index < TAB_COUNT - 1) target = index + 1;
      else if ((e.translationX > thresh || e.velocityX > FLING_V) && index > 0) target = index - 1;
      runOnJS(settle)(target);
    });

  const stripStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));

  return (
    <View style={st.root}>
      <GestureDetector gesture={pan}>
        <Animated.View style={[st.strip, { width: TAB_COUNT * W }, stripStyle]}>
          {SCREENS.map((Screen, i) => (
            <View key={i} style={{ width: W, height: '100%' }}><Screen /></View>
          ))}
        </Animated.View>
      </GestureDetector>
      <TabBar index={index} onSelect={settle} />
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1 },
  strip: { flex: 1, flexDirection: 'row' },
});
