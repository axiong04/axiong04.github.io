import { useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { KNOB, EASE, D } from '@/theme/easings';
import { USE_FIREBASE } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { dismissPling } from '@/lib/hooks/usePlings';
import { useMe, useMyPlings } from '@/lib/live';
import { onLinkUp, fireLinkUp, type LinkUpPayload } from '@/lib/linkup';

const AP = Animated.createAnimatedComponent(Pressable);
const GS = { x: 0, y: 0 };
const GE = { x: 1, y: 1 };

const initialsOf = (n: string) =>
  n.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'ME';

/* "You're linking up" celebration. Mounted ONCE in app/_layout.
   Two triggers:
   1. fireLinkUp(payload) from anywhere (mock demo: accepting in the bell).
   2. Live: an incoming action:'Yes' pling (the acceptance receipt the recipient
      sends back). Shown ONLY while the app is foregrounded — the pling is then
      consumed so the bell doesn't re-show it. If the app is backgrounded the
      pling is left untouched: the push notification + bell entry stand in. */
export function LinkUpHost() {
  const { theme } = useTheme();
  const [payload, setPayload] = useState<LinkUpPayload | null>(null);

  // ---- trigger 1: direct fires ----
  useEffect(() => onLinkUp(setPayload), []);

  // ---- trigger 2: live 'Yes' plings ----
  const { uid } = useAuth();
  const { me } = useMe();
  const plings = useMyPlings();
  const seen = useRef<Set<string>>(new Set());
  const loaded = useRef(false); // skip the initial snapshot — only react to NEW acceptances
  useEffect(() => {
    if (!USE_FIREBASE || !uid) return;
    if (!loaded.current) {
      plings.forEach((p) => seen.current.add(p.id));
      loaded.current = true;
      return;
    }
    for (const p of plings) {
      if (seen.current.has(p.id)) continue;
      seen.current.add(p.id);
      if (p.action !== 'Yes') continue;
      if (AppState.currentState !== 'active') continue; // backgrounded → push/bell handle it
      fireLinkUp({
        sub: p.text || `${p.fromName.split(' ')[0]} said yes — heading out now`,
        initials: [initialsOf(me?.name ?? 'Me'), initialsOf(p.fromName)],
        pillEmoji: p.emoji || '🎉',
        pillText: p.activity || 'Heading out · now',
      });
      dismissPling(p.id).catch(() => {}); // consumed by the screen — keep the bell clean
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plings, uid, me?.name]);

  // ---- presentation ----
  const sp = useSharedValue(0);  // scrim
  const cp = useSharedValue(0);  // card pop
  const kp = useSharedValue(0);  // check pop (delayed overshoot)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (payload) {
      setMounted(true);
      sp.value = withTiming(1, { duration: 240, easing: EASE });
      cp.value = 0; cp.value = withTiming(1, { duration: D.sheetBase, easing: KNOB });
      kp.value = 0; kp.value = withDelay(160, withTiming(1, { duration: 380, easing: KNOB }));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(close, 5000); // auto-dismiss after 5s (or tap outside)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function close() {
    if (timer.current) clearTimeout(timer.current);
    sp.value = withTiming(0, { duration: 220, easing: EASE });
    cp.value = withTiming(0, { duration: 220, easing: EASE }, (f) => {
      if (f) { runOnJS(setMounted)(false); runOnJS(setPayload)(null); }
    });
  }

  const scrim = useAnimatedStyle(() => ({ opacity: sp.value }));
  const card = useAnimatedStyle(() => ({ opacity: cp.value, transform: [{ scale: 0.86 + 0.14 * cp.value }, { translateY: 18 * (1 - cp.value) }] }));
  const check = useAnimatedStyle(() => ({ transform: [{ scale: kp.value }] }));

  if (!mounted || !payload) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={close} statusBarTranslucent>
      <AP style={[st.scrim, scrim]} onPress={close}>
        <Animated.View style={[st.card, card]}>
          {/* green = go — semantic free/teal, not the accent */}
          <Animated.View style={[st.check, check]}>
            <Ionicons name="checkmark" size={38} color="#fff" />
          </Animated.View>
          <Text style={st.title}>You're linking up</Text>
          <Text style={st.sub}>{payload.sub}</Text>
          <View style={st.faces}>
            {payload.initials.slice(0, 2).map((i, k) => (
              <LinearGradient key={i + k} colors={theme.grad} start={GS} end={GE} style={[st.face, k > 0 && { marginLeft: -10 }]}>
                <Text style={st.faceTxt}>{i}</Text>
              </LinearGradient>
            ))}
          </View>
        </Animated.View>
      </AP>
    </Modal>
  );
}

const st = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(36, 27, 38, 0.4)', alignItems: 'center', justifyContent: 'center', padding: 34 },
  card: {
    width: '100%', maxWidth: 360, backgroundColor: '#fff', borderRadius: 28,
    paddingVertical: 30, paddingHorizontal: 24, alignItems: 'center',
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 44, shadowOffset: { width: 0, height: 20 }, elevation: 24,
  },
  check: {
    width: 76, height: 76, borderRadius: 38, backgroundColor: colors.free,
    alignItems: 'center', justifyContent: 'center', marginBottom: 18,
    shadowColor: colors.free, shadowOpacity: 0.45, shadowRadius: 22, shadowOffset: { width: 0, height: 8 }, elevation: 10,
  },
  title: { fontSize: 24, fontWeight: '800', color: colors.textDark, letterSpacing: -0.4 },
  sub: { fontSize: 15, color: colors.textGray, marginTop: 7, textAlign: 'center' },
  faces: { flexDirection: 'row', marginTop: 20 },
  face: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: '#fff' },
  faceTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
  pill: { flexDirection: 'row', alignItems: 'center', columnGap: 7, marginTop: 22, borderRadius: 13, paddingVertical: 11, paddingHorizontal: 16, maxWidth: '100%' },
  pillTxt: { fontSize: 14.5, fontWeight: '700', flexShrink: 1 },
});
