import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme/tokens';
import { SHEET, EASE, D } from '@/theme/easings';
import { NOTIFS } from '@/data/mock';

const AP = Animated.createAnimatedComponent(Pressable);

/* Global notification bell + dropdown — shared across tabs.
   Card: scale 0.96→1 + translateY -12→0 + fade over 260ms (sheet bezier); scrim 250ms. */
export function NotifBell({ topInset }: { topInset: number }) {
  const [open, setOpen] = useState(false);
  const [cleared, setCleared] = useState(false);
  const list = cleared ? [] : NOTIFS;
  return (
    <>
      <Pressable style={st.bell} onPress={() => setOpen(true)}>
        <Ionicons name="notifications-outline" size={22} color={colors.accent} />
        {list.length > 0 && <View style={st.badge}><Text style={st.badgeTxt}>{list.length}</Text></View>}
      </Pressable>
      <Dropdown visible={open} onClose={() => setOpen(false)} topInset={topInset} list={list} onClear={() => setCleared(true)} />
    </>
  );
}

function Dropdown({ visible, onClose, topInset, list, onClear }: { visible: boolean; onClose: () => void; topInset: number; list: typeof NOTIFS; onClear: () => void }) {
  const [mounted, setMounted] = useState(visible);
  const p = useSharedValue(0);
  const sp = useSharedValue(0);
  const cw = useSharedValue(0);
  const ch = useSharedValue(0);
  useEffect(() => {
    if (visible) { setMounted(true); sp.value = withTiming(1, { duration: D.notifScrim, easing: EASE }); p.value = withTiming(1, { duration: D.notifCard, easing: SHEET }); }
    else if (mounted) { sp.value = withTiming(0, { duration: D.notifScrim, easing: EASE }); p.value = withTiming(0, { duration: D.notifCard, easing: SHEET }, (f) => f && runOnJS(setMounted)(false)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const scrim = useAnimatedStyle(() => ({ opacity: sp.value }));
  // transform-origin: top right — shift right by (1-s)·w/2 and up by (1-s)·h/2 so the
  // top-right corner stays pinned under the bell as the card scales 0.96→1.
  const card = useAnimatedStyle(() => {
    const k = 1 - p.value; // 1 at closed, 0 at open
    return { opacity: p.value, transform: [{ translateX: 0.02 * k * cw.value }, { translateY: -0.02 * k * ch.value - 12 * k }, { scale: 0.96 + 0.04 * p.value }] };
  });
  if (!mounted) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <AP style={[st.scrim, scrim]} onPress={onClose} />
      <Animated.View style={[st.card, { top: topInset + 56 }, card]} onLayout={(e) => { cw.value = e.nativeEvent.layout.width; ch.value = e.nativeEvent.layout.height; }}>
        <View style={st.head}><Text style={st.headT}>NEW PLINGS</Text><Pressable onPress={onClear}><Text style={st.clear}>Mark all read</Text></Pressable></View>
        {list.length === 0 && <Text style={st.empty}>All caught up 🎉</Text>}
        {list.map((n, i) => (
          <View key={i} style={st.item}>
            <View style={st.emoji}><Text style={{ fontSize: 19 }}>{n.e}</Text></View>
            <View style={{ flex: 1 }}><Text style={st.tx}>{n.t}</Text><Text style={st.time}>{n.m}</Text></View>
            <View style={st.btn}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{n.a}</Text></View>
          </View>
        ))}
      </Animated.View>
    </Modal>
  );
}

const st = StyleSheet.create({
  bell: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#5b61e8', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  badge: { position: 'absolute', top: -6, right: -9, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: '#ff3b30', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: 'rgba(255,255,255,0.92)' },
  badgeTxt: { color: '#fff', fontSize: 10, fontWeight: '700' },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,18,40,0.32)' },
  card: { position: 'absolute', left: 16, right: 16, backgroundColor: colors.appBg, borderRadius: 22, padding: 14, shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 50, shadowOffset: { width: 0, height: 22 }, elevation: 24 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 4, marginTop: 4, marginBottom: 11 },
  headT: { fontSize: 13, fontWeight: '800', color: colors.textGray, letterSpacing: 0.4 },
  clear: { fontSize: 12, fontWeight: '700', color: colors.accent },
  item: { flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 13, marginBottom: 9, shadowColor: '#5b61e8', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 3 } },
  emoji: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(91,97,232,0.1)', alignItems: 'center', justifyContent: 'center' },
  tx: { fontSize: 13.5, color: colors.textDark, lineHeight: 18 },
  time: { fontSize: 11.5, color: colors.textGray, marginTop: 2 },
  btn: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 15 },
  empty: { textAlign: 'center', color: colors.textGray, fontSize: 13, padding: 18 },
});
