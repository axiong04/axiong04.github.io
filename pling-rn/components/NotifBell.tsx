import { useEffect, useRef, useState } from 'react';
import { LayoutAnimation, Modal, Platform, Pressable, StyleSheet, Text, TextInput, UIManager, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme/tokens';
import { SHEET, EASE, D } from '@/theme/easings';
import { NOTIFS } from '@/data/mock';
import { USE_FIREBASE } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { usePlings, acceptFriendRequest, dismissPling } from '@/lib/hooks/usePlings';
import type { Pling } from '@/lib/types';

const AP = Animated.createAnimatedComponent(Pressable);

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// Past-tense chip label per action.
const PAST: Record<string, string> = { Reply: 'Replied', Join: 'Joined', Add: 'Added' };
// Toast verb per action (Join fires directly; Add handled by Accept).
const TOAST: Record<string, string> = { Join: '🎉 Joined' };

// Normalized notification item (mock NOTIFS or live plings).
type Item = { id: string; e: string; t: string; m: string; a: string; pling?: Pling };
// Per-item local state: done + result (for the chip) + (for Reply) expansion mode.
type ItemState = { done: boolean; result?: 'added' | 'declined'; mode?: 'pills' | 'custom' };

const first = (t: string) => t.split(' ')[0]; // first token of the bold name

// Relative time from a Firestore Timestamp.
function ago(ts: any): string {
  try {
    const ms = ts?.toMillis?.();
    if (!ms) return 'now';
    const s = Math.max(0, (Date.now() - ms) / 1000);
    if (s < 60) return 'now';
    const m = Math.floor(s / 60);
    if (m < 60) return `${m} min ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  } catch { return 'now'; }
}

/* Global notification bell + dropdown — shared across tabs.
   Card: scale 0.96→1 + translateY -12→0 + fade over 260ms (sheet bezier); scrim 250ms. */
export function NotifBell({ topInset }: { topInset: number }) {
  const [open, setOpen] = useState(false);
  return (
    <Dropdown visible={open} onClose={() => setOpen(false)} onOpen={() => setOpen(true)} topInset={topInset} />
  );
}

function Dropdown({ visible, onClose, onOpen, topInset }: { visible: boolean; onClose: () => void; onOpen: () => void; topInset: number }) {
  const [mounted, setMounted] = useState(visible);
  const [cleared, setCleared] = useState(false);

  // Live plings when the backend is on, else the mock feed.
  const { uid } = useAuth();
  const live = usePlings(USE_FIREBASE ? uid : null);
  const items: Item[] = cleared
    ? []
    : USE_FIREBASE && uid
      ? live.map((p) => ({ id: p.id, e: p.emoji, t: p.text, m: ago(p.createdAt), a: p.action ?? '', pling: p }))
      : NOTIFS.map((n, i) => ({ id: `mock${i}`, e: n.e, t: n.t, m: n.m, a: n.a }));

  // Per-item state keyed by stable id (survives list reordering / live updates).
  const [states, setStates] = useState<Record<string, ItemState>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const stOf = (id: string) => states[id] ?? { done: false };
  const pending = items.filter((it) => !stOf(it.id).done).length;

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

  // Self-contained toast (absolute, fades in/out, auto-hides ~1.8s).
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const tp = useSharedValue(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastStyle = useAnimatedStyle(() => ({ opacity: tp.value, transform: [{ translateY: 10 * (1 - tp.value) }] }));
  function showToast(msg: string) {
    setToastMsg(msg);
    tp.value = withTiming(1, { duration: D.toast, easing: EASE });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => { tp.value = withTiming(0, { duration: D.toast, easing: EASE }); }, 1800);
  }
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  function setItem(id: string, patch: Partial<ItemState>) {
    LayoutAnimation.configureNext(LayoutAnimation.create(280, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity));
    setStates((prev) => ({ ...prev, [id]: { ...(prev[id] ?? { done: false }), ...patch } }));
  }
  function setDraft(id: string, v: string) {
    setDrafts((prev) => ({ ...prev, [id]: v }));
  }

  // Friend request: Accept writes the mutual edge (live) + chip; Decline drops it.
  function onAccept(it: Item) {
    if (stOf(it.id).done) return;
    if (USE_FIREBASE && uid && it.pling) acceptFriendRequest(uid, it.pling).catch(() => {});
    setItem(it.id, { done: true, result: 'added', mode: undefined });
    showToast(`✅ Added ${first(it.t)}`);
  }
  function onDecline(it: Item) {
    if (stOf(it.id).done) return;
    if (USE_FIREBASE && uid && it.pling) dismissPling(it.id).catch(() => {});
    setItem(it.id, { done: true, result: 'declined', mode: undefined });
  }

  /* Reply → inline quick-choices; Join → confirm directly. No in-app chat (CLAUDE.md):
     a real build wires the choice to iMessage / the activity; here we confirm the pling. */
  function onAction(it: Item) {
    if (stOf(it.id).done) return;
    if (it.a === 'Reply') setItem(it.id, { mode: 'pills' });
    else fire(it.id, TOAST[it.a] || 'Done', first(it.t));
  }
  function onPill(it: Item, act: 'coffee' | 'study' | 'custom') {
    if (act === 'custom') { setItem(it.id, { mode: 'custom' }); return; }
    const label = act === 'coffee' ? 'coffee ☕' : 'study sesh 📚';
    fire(it.id, '💬 Plinged', `${first(it.t)} · ${label}`);
  }
  function sendCustom(it: Item) {
    const v = (drafts[it.id] ?? '').trim();
    fire(it.id, '💬 Plinged', `${first(it.t)}${v ? ' · ' + v : ''}`);
  }
  function fire(id: string, verb: string, detail: string) {
    if (stOf(id).done) return;
    setItem(id, { done: true, mode: undefined });
    showToast(`${verb} ${detail}`);
  }
  function clearAll() {
    LayoutAnimation.configureNext(LayoutAnimation.create(280, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity));
    setCleared(true);
  }

  return (
    <>
      <Pressable style={st.bell} onPress={onOpen}>
        <Ionicons name="notifications-outline" size={22} color={colors.accent} />
        {pending > 0 && <View style={st.badge}><Text style={st.badgeTxt}>{pending}</Text></View>}
      </Pressable>
      {mounted && (
        <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
          <AP style={[st.scrim, scrim]} onPress={onClose} />
          <Animated.View style={[st.card, { top: topInset + 56 }, card]} onLayout={(e) => { cw.value = e.nativeEvent.layout.width; ch.value = e.nativeEvent.layout.height; }}>
            <View style={st.head}><Text style={st.headT}>NEW PLINGS</Text><Pressable onPress={clearAll}><Text style={st.clear}>Mark all read</Text></Pressable></View>
            {items.length === 0 && <Text style={st.empty}>All caught up 🎉</Text>}
            {items.map((it) => {
              const s = stOf(it.id);
              const isReq = it.a === 'Add';
              return (
                <View key={it.id} style={[st.item, s.done && st.itemDone]}>
                  <View style={st.row}>
                    <View style={st.emoji}><Text style={{ fontSize: 19 }}>{it.e}</Text></View>
                    <View style={{ flex: 1 }}><Text style={st.tx}>{it.t}</Text>{!!it.m && <Text style={st.time}>{it.m}</Text>}</View>
                    {s.done ? (
                      <View style={[st.done, s.result === 'declined' && st.doneGray]}>
                        <Text style={[st.doneTxt, s.result === 'declined' && st.doneTxtGray]}>
                          {s.result === 'declined' ? '✕ Declined' : `✓ ${PAST[it.a] || 'Done'}`}
                        </Text>
                      </View>
                    ) : s.mode ? null : isReq ? (
                      <View style={st.reqBtns}>
                        <Pressable style={st.declineBtn} onPress={() => onDecline(it)}><Text style={st.declineTxt}>Decline</Text></Pressable>
                        <Pressable style={st.btn} onPress={() => onAccept(it)}><Text style={st.btnTxt}>Accept</Text></Pressable>
                      </View>
                    ) : (
                      <Pressable style={st.btn} onPress={() => onAction(it)}>
                        <Text style={st.btnTxt}>{it.a}</Text>
                      </Pressable>
                    )}
                  </View>
                  {!s.done && s.mode === 'pills' && (
                    <View style={st.reply}>
                      <Pressable style={st.pill} onPress={() => onPill(it, 'coffee')}><Text style={st.pillTxt}>☕ Coffee?</Text></Pressable>
                      <Pressable style={st.pill} onPress={() => onPill(it, 'study')}><Text style={st.pillTxt}>📚 Study?</Text></Pressable>
                      <Pressable style={[st.pill, st.pillCustom]} onPress={() => onPill(it, 'custom')}><Text style={[st.pillTxt, st.pillCustomTxt]}>✏️ Custom</Text></Pressable>
                    </View>
                  )}
                  {!s.done && s.mode === 'custom' && (
                    <View style={st.reply}>
                      <TextInput
                        style={st.input}
                        placeholder="What do you want to do? (e.g., take a walk)"
                        placeholderTextColor={colors.textGray}
                        value={drafts[it.id] ?? ''}
                        onChangeText={(v) => setDraft(it.id, v)}
                        onSubmitEditing={() => sendCustom(it)}
                        returnKeyType="send"
                        autoFocus
                      />
                      <Pressable style={st.send} onPress={() => sendCustom(it)}><Text style={st.sendTxt}>Send ⚡</Text></Pressable>
                    </View>
                  )}
                </View>
              );
            })}
          </Animated.View>
          {toastMsg !== null && (
            <Animated.View pointerEvents="none" style={[st.toast, toastStyle]}>
              <Text style={st.toastTxt}>{toastMsg}</Text>
            </Animated.View>
          )}
        </Modal>
      )}
    </>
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
  item: { backgroundColor: '#fff', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 13, marginBottom: 9, shadowColor: '#5b61e8', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 3 } },
  itemDone: { opacity: 0.7 },
  row: { flexDirection: 'row', alignItems: 'center', columnGap: 12 },
  emoji: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(91,97,232,0.1)', alignItems: 'center', justifyContent: 'center' },
  tx: { fontSize: 13.5, color: colors.textDark, lineHeight: 18 },
  time: { fontSize: 11.5, color: colors.textGray, marginTop: 2 },
  btn: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 15 },
  btnTxt: { color: '#fff', fontWeight: '700', fontSize: 13 },
  // friend-request Accept / Decline pair
  reqBtns: { flexDirection: 'row', alignItems: 'center', columnGap: 7 },
  declineBtn: { backgroundColor: '#f0f1f6', borderRadius: 11, paddingVertical: 8, paddingHorizontal: 13 },
  declineTxt: { color: colors.textGray, fontWeight: '700', fontSize: 13 },
  done: { backgroundColor: 'rgba(34,197,94,0.12)', borderRadius: 11, paddingVertical: 8, paddingHorizontal: 14 },
  doneTxt: { fontSize: 13, fontWeight: '700', color: colors.free },
  doneGray: { backgroundColor: '#f0f1f6' },
  doneTxtGray: { color: colors.textGray },
  // inline quick-reply expansion (pills → custom input)
  reply: { flexDirection: 'row', alignItems: 'center', columnGap: 8, marginTop: 12 },
  pill: { backgroundColor: '#f0f1f6', borderRadius: 12, paddingVertical: 9, paddingHorizontal: 13 },
  pillTxt: { fontSize: 13, fontWeight: '600', color: colors.textDark },
  pillCustom: { backgroundColor: 'rgba(91,97,232,0.1)' },
  pillCustomTxt: { color: colors.accent },
  input: { flex: 1, minWidth: 0, backgroundColor: '#f0f1f6', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 13, fontSize: 13.5, color: colors.textDark },
  send: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14 },
  sendTxt: { fontSize: 13, fontWeight: '700', color: '#fff' },
  // self-contained confirmation toast for ping actions (above the notif card)
  toast: { position: 'absolute', left: 24, right: 24, bottom: 120, backgroundColor: '#1d1f2b', paddingVertical: 13, paddingHorizontal: 18, borderRadius: 14, shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 30 },
  toastTxt: { color: '#fff', fontSize: 14, fontWeight: '600', textAlign: 'center' },
  empty: { textAlign: 'center', color: colors.textGray, fontSize: 13, padding: 18 },
});
