import { ReactNode, useEffect, useRef, useState } from 'react';
import { LayoutAnimation, Modal, Platform, Pressable, StyleSheet, Text, UIManager, View } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { SHEET, EASE, D } from '@/theme/easings';
import { NOTIFS } from '@/data/mock';
import { USE_FIREBASE } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { acceptFriendRequest, dismissPling, sendPling, markAllRead } from '@/lib/hooks/usePlings';
import { useMe, useMyPlings } from '@/lib/live';
import { onMockNotifs, type MockNotif } from '@/lib/feed';
import { setRsvp, startHangout, declineHangout } from '@/lib/hooks/useHangouts';
import { fireLinkUp } from '@/lib/linkup';
import type { Pling, Rsvp } from '@/lib/types';

const AP = Animated.createAnimatedComponent(Pressable);

const initialsOf = (n: string) => n.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'ME';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// Past-tense chip label per action.
const PAST: Record<string, string> = { Reply: 'Replied', Join: 'Joined', Add: 'Added', Start: 'Started' };
// Toast verb per action (Join fires directly; Add handled by Accept).
const TOAST: Record<string, string> = { Join: '🎉 Joined' };

// Normalized notification item (mock NOTIFS or live plings).
type Item = { id: string; e: string; t: string; m: string; a: string; pling?: Pling };
// Per-item local state: done + result (drives the chip); pending = callable in flight.
type ItemState = { done: boolean; result?: 'added' | 'declined' | 'accepted' | 'going' | 'maybe'; pending?: boolean };

const first = (t: string) => t.split(' ')[0]; // first token of the bold name
// Only friend requests stay pinned through "mark all read" (they need an explicit Accept/Decline
// and there's nowhere else to action them). Everything else — invites, replies, receipts — clears.
const isPinned = (a: string) => a === 'Add';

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

/* Per-notification animated wrapper — flies up + fades out when clearing=true. */
function AnimatedItem({ clearing, delay, children }: { clearing: boolean; delay: number; children: ReactNode }) {
  const ty = useSharedValue(0);
  const op = useSharedValue(1);
  useEffect(() => {
    if (clearing) {
      ty.value = withDelay(delay, withTiming(-160, { duration: 380, easing: Easing.in(Easing.quad) }));
      op.value = withDelay(delay, withTiming(0, { duration: 300, easing: Easing.out(Easing.quad) }));
    } else {
      ty.value = 0;
      op.value = 1;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearing]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }], opacity: op.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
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
  const [clearing, setClearing] = useState(false);
  const clearBtnScale = useSharedValue(1);
  const clearBtnStyle = useAnimatedStyle(() => ({ transform: [{ scale: clearBtnScale.value }] }));
  const { theme } = useTheme();

  // Per-item state keyed by stable id (survives list reordering / live updates).
  const [states, setStates] = useState<Record<string, ItemState>>({});
  const stOf = (id: string) => states[id] ?? { done: false };

  // Live plings when the backend is on, else the mock feed.
  const { uid } = useAuth();
  const { me } = useMe();
  const live = useMyPlings();
  // The live stream is UNREAD-ONLY (read optimization in live.tsx) — marking a pling read
  // removes it from the snapshot instantly. Items actioned this bell session are kept in a
  // local cache so their ✓ chip stays visible until the dropdown closes; on reopen they're
  // gone (they're read server-side). New plings (read:false) always come through.
  const doneCache = useRef<Map<string, Item>>(new Map());
  useEffect(() => { if (!visible) doneCache.current.clear(); }, [visible]);

  // mock-mode extras pushed cross-screen (e.g. a group proposal) land above the seed feed
  const [hubNotifs, setHubNotifs] = useState<MockNotif[]>([]);
  useEffect(() => { if (!USE_FIREBASE) return onMockNotifs(setHubNotifs); }, []);

  const liveItems: Item[] = cleared
    ? []
    : USE_FIREBASE && uid
      ? live
          // hide seeded demo_* plings (invites/requests) when "Fake dev data" is OFF
          .filter((p) => (me?.devData ? true : !p.id.startsWith('demo_')))
          // freshness: availability plings ("X is free for 30m") expire — drop them once past their window
          .filter((p) => !p.expiresAt || p.expiresAt.toMillis() > Date.now())
          .map((p) => ({ id: p.id, e: p.emoji, t: p.text, m: ago(p.createdAt), a: p.action ?? '', pling: p }))
      : [
          ...hubNotifs.map((n) => ({ id: n.id, e: n.e, t: n.t, m: n.m, a: n.a })), // stable id from feed.ts — index keys break when new notifs unshift
          ...NOTIFS.map((n, i) => ({ id: `mock${i}`, e: n.e, t: n.t, m: n.m, a: n.a })),
        ];
  const liveIds = new Set(liveItems.map((it) => it.id));
  const items: Item[] = [...liveItems, ...[...doneCache.current.values()].filter((c) => !liveIds.has(c.id))];
  // remember any item actioned this session (render-time ref write is fine — no re-render needed)
  items.forEach((it) => { if (stOf(it.id).done) doneCache.current.set(it.id, it); });

  // unread = not locally actioned AND (mock: always) (live: pling.read is false)
  const pending = items.filter((it) => !stOf(it.id).done && !it.pling?.read).length;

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

  // Friend request: Accept writes the mutual edge (live) + chip; Decline drops it.
  // Live success UI waits for the callable — httpsCallable has no offline queue, so an
  // optimistic "✓ Added" would lie when the network is down and no edge was written.
  // While the callable is in flight the row is `pending`: both buttons are inert (double-tap
  // would re-invoke the function after its batch deleted the pling → spurious not-found
  // failure toast; Decline mid-flight could delete the request the server just accepted),
  // and the row is pre-cached so the unread-snapshot's server-delete (which often arrives
  // BEFORE the https response) can't unmount it out from under the pending state.
  function onAccept(it: Item) {
    const s = stOf(it.id);
    if (s.done || s.pending) return;
    if (USE_FIREBASE && uid && it.pling) {
      doneCache.current.set(it.id, it);
      setItem(it.id, { pending: true });
      acceptFriendRequest(uid, it.pling)
        .then(() => { setItem(it.id, { pending: false, done: true, result: 'added' }); showToast(`✅ Added ${first(it.t)}`); })
        .catch(() => { doneCache.current.delete(it.id); setItem(it.id, { pending: false }); showToast(`Couldn't add ${first(it.t)} — check connection`); });
      return;
    }
    setItem(it.id, { done: true, result: 'added' });
    showToast(`✅ Added ${first(it.t)}`);
  }
  function onDecline(it: Item) {
    const s = stOf(it.id);
    if (s.done || s.pending) return;
    if (USE_FIREBASE && uid && it.pling) dismissPling(it.id).catch(() => {});
    setItem(it.id, { done: true, result: 'declined' });
  }

  /* Accepting a ping is a link-up: show the celebration locally for the accepter, and send a
     `Yes` receipt back to the original sender so THEIR LinkUpHost (live 'Yes' trigger) fires too.
     In mock mode only the local celebration runs (no backend send). */
  function celebrate(it: Item, activity: string) {
    const myName = me?.name ?? 'Me';
    const sender = it.pling?.fromName ?? first(it.t);
    const payload = {
      sub: `You linked up with ${sender.split(' ')[0]}`,
      initials: [initialsOf(myName), initialsOf(sender)],
      pillEmoji: it.e || '🎉',
      pillText: activity,
    };
    if (USE_FIREBASE && uid && it.pling) {
      sendPling({
        toUid: it.pling.fromUid, fromUid: uid, fromName: myName,
        emoji: it.e || '🎉', text: `${myName} is in · ${activity}`,
        action: 'Yes', activity, hangoutId: it.pling.hangoutId,
      }).catch(() => {});
    }
    // iOS shows only ONE Modal at a time. The bell dropdown is itself a Modal, so we must
    // close it BEFORE presenting the LinkUp Modal — otherwise the celebration never appears.
    onClose();
    setTimeout(() => fireLinkUp(payload), 360); // after the bell Modal finishes dismissing
  }

  /* Plan / hangout invite → quiet RSVP (Yes / Maybe / No). Writes your answer to the hangout doc and
     marks the pling read — NO celebration, NO pling back to anyone. Plans are passive headcount, not a
     live broadcast: answering must not notify the host or the rest of the group. */
  function onInviteRsvp(it: Item, choice: Rsvp) {
    if (stOf(it.id).done) return;
    if (USE_FIREBASE && uid && it.pling?.hangoutId) {
      setRsvp(it.pling.hangoutId, uid, choice).catch(() => {});
      markAllRead([it.id]).catch(() => {});
    }
    setItem(it.id, { done: true, result: choice === 'cant' ? 'declined' : choice });
  }
  /* Day-of "Start hangout" (from the scheduled reminder) → any going member flips the plan live; every
     going member's Live Activity then fires. Quiet — no celebration. */
  function onStartFromNotif(it: Item) {
    if (stOf(it.id).done) return;
    if (USE_FIREBASE && uid && it.pling?.hangoutId) startHangout(it.pling.hangoutId, uid).catch(() => {});
    markAllRead([it.id]).catch(() => {});
    fire(it.id, '⚡ Started', first(it.t));
  }
  // Generic action fallback (non-invite, non-reply, non-request actions) — just a confirm toast.
  function onAction(it: Item) {
    if (stOf(it.id).done) return;
    fire(it.id, TOAST[it.a] || 'Done', first(it.t));
  }
  // Decline a reply ping → send a quiet "can't make it" back to the sender (no celebration).
  function replyDeclineLive(it: Item) {
    if (!(USE_FIREBASE && uid && it.pling)) return;
    const myName = me?.name ?? 'Someone';
    sendPling({ toUid: it.pling.fromUid, fromUid: uid, fromName: myName, emoji: '💬', text: `${myName}: can't make it`, action: null, activity: "can't make it" }).catch(() => {});
    markAllRead([it.id]).catch(() => {});
  }
  // Reply pling → Accept (green) / Decline (red), shown inline (no extra tap).
  function onReplyAccept(it: Item) {
    celebrate(it, "I'm in ✅");
    markAllRead([it.id]).catch(() => {});
    setItem(it.id, { done: true, result: 'accepted' });
    showToast(`✅ Accepted · ${first(it.t)}`);
  }
  function onReplyDecline(it: Item) {
    replyDeclineLive(it);
    setItem(it.id, { done: true, result: 'declined' });
  }
  /* Spontaneous hangout REQUEST → Accept starts it (state→live ⇒ Live Activity on BOTH phones) and
     celebrates (also pings the host a 'Yes' receipt). Decline drops you from the guest list + quietly
     tells the host you can't — no celebration, no broadcast to anyone else. */
  function onRequestAccept(it: Item) {
    if (stOf(it.id).done) return;
    if (USE_FIREBASE && uid && it.pling?.hangoutId) startHangout(it.pling.hangoutId, uid).catch(() => {});
    celebrate(it, it.pling?.activity || 'Heading out now'); // sends Yes receipt to host + local LinkUp
    markAllRead([it.id]).catch(() => {});
    setItem(it.id, { done: true, result: 'accepted' });
  }
  function onRequestDecline(it: Item) {
    if (stOf(it.id).done) return;
    if (USE_FIREBASE && uid && it.pling) {
      if (it.pling.hangoutId) declineHangout(it.pling.hangoutId, uid).catch(() => {});
      const myName = me?.name ?? 'Someone';
      sendPling({ toUid: it.pling.fromUid, fromUid: uid, fromName: myName, emoji: '🙅', text: `${myName} can't hang right now`, action: null, activity: 'declined' }).catch(() => {});
      markAllRead([it.id]).catch(() => {});
    }
    setItem(it.id, { done: true, result: 'declined' });
  }
  function fire(id: string, verb: string, detail: string) {
    if (stOf(id).done) return;
    setItem(id, { done: true });
    showToast(`${verb} ${detail}`);
  }
  function clearAll() {
    if (clearing) return;
    // Button pulse: grow then snap back.
    clearBtnScale.value = withSequence(
      withTiming(1.22, { duration: 130, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: 220, easing: Easing.inOut(Easing.quad) }),
    );
    // Items fly up staggered. Wait for last item animation to finish, then do data clear.
    const nonPinned = items.filter((it) => !isPinned(it.a));
    const lastDelay = nonPinned.length > 0 ? (nonPinned.length - 1) * 60 : 0;
    setClearing(true);
    setTimeout(() => {
      setClearing(false);
      // Live: only mark the unread plings read (zeroes the badge). Do NOT set `cleared` — that
      // permanently blanked the feed and blocked every future incoming pling.
      if (USE_FIREBASE && uid) {
        markAllRead(live.filter((p) => !isPinned(p.action ?? '') && !p.read).map((p) => p.id)).catch(() => {});
      } else {
        setCleared(true);
      }
    }, lastDelay + 420); // wait for stagger + animation duration
  }

  return (
    <>
      <Pressable style={[st.bell, { shadowColor: theme.accent }]} onPress={onOpen}>
        <Ionicons name="notifications-outline" size={22} color={theme.accent} />
        {pending > 0 && <View style={st.badge}><Text style={st.badgeTxt}>{pending}</Text></View>}
      </Pressable>
      {mounted && (
        <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
          <AP style={[st.scrim, scrim]} onPress={onClose} />
          <Animated.View style={[st.card, { top: topInset + 56 }, card]} onLayout={(e) => { cw.value = e.nativeEvent.layout.width; ch.value = e.nativeEvent.layout.height; }}>
            <View style={st.head}><Text style={st.headT}>NEW PLINGS</Text><AP onPress={clearAll}><Animated.View style={clearBtnStyle}><Text style={[st.clear, { color: theme.accent }]}>Mark all read</Text></Animated.View></AP></View>
            {items.length === 0 && <Text style={st.empty}>All caught up 🎉</Text>}
            {items.map((it, idx) => {
              const s = stOf(it.id);
              const isReq = it.a === 'Add';
              // Invite/nudge plings use a "Title · detail" text — render the detail as a
              // muted second line so hangout invites read as a clean two-line card.
              const [tMain, ...tRest] = it.t.split(' · ');
              const tSub = tRest.join(' · ');
              // Pinned friend requests don't fly away — only non-pinned items clear.
              const itemClearing = clearing && !isPinned(it.a);
              const nonPinnedIdx = items.slice(0, idx).filter((x) => !isPinned(x.a)).length;
              return (
                <AnimatedItem key={it.id} clearing={itemClearing} delay={nonPinnedIdx * 60}>
                <View style={[st.item, { shadowColor: theme.accent }, s.done && st.itemDone]}>
                  <View style={st.row}>
                    <View style={[st.emoji, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 19 }}>{it.e}</Text></View>
                    <View style={{ flex: 1 }}>
                      <Text style={st.tx}>{tMain}</Text>
                      {!!tSub && <Text style={st.txSub}>{tSub}</Text>}
                      {!!it.m && <Text style={st.time}>{it.m}</Text>}
                    </View>
                    {s.done ? (
                      <View style={[st.done, s.result === 'maybe' && st.doneAmber, s.result === 'declined' && st.doneGray]}>
                        <Text style={[st.doneTxt, s.result === 'maybe' && st.doneTxtAmber, s.result === 'declined' && st.doneTxtGray]}>
                          {s.result === 'declined' ? "✕ Can't" : s.result === 'maybe' ? '✓ Maybe' : s.result === 'going' ? '✓ Going' : s.result === 'accepted' ? '✓ Accepted' : `✓ ${PAST[it.a] || 'Done'}`}
                        </Text>
                      </View>
                    ) : isReq ? (
                      <View style={[st.reqBtns, s.pending && { opacity: 0.45 }]}>
                        <Pressable style={st.declineBtn} disabled={s.pending} onPress={() => onDecline(it)}><Text style={st.declineTxt}>Decline</Text></Pressable>
                        <Pressable style={[st.btn, { backgroundColor: theme.accent }]} disabled={s.pending} onPress={() => onAccept(it)}><Text style={st.btnTxt}>{s.pending ? 'Adding…' : 'Accept'}</Text></Pressable>
                      </View>
                    ) : it.a === 'Reply' || it.a === 'Request' ? (
                      // Reply ping (you free?) + spontaneous hangout Request both = Accept / Decline.
                      <View style={st.reqBtns}>
                        <Pressable style={st.btnRed} onPress={() => (it.a === 'Request' ? onRequestDecline(it) : onReplyDecline(it))}><Text style={st.btnTxt}>Decline</Text></Pressable>
                        <Pressable style={st.btnGreen} onPress={() => (it.a === 'Request' ? onRequestAccept(it) : onReplyAccept(it))}><Text style={st.btnTxt}>Accept</Text></Pressable>
                      </View>
                    ) : it.a === 'Join' ? (
                      // Plan/hangout invite → quiet RSVP for headcount (no broadcast).
                      <View style={st.rsvpRow}>
                        <Pressable style={[st.rsvpBtn, { backgroundColor: '#ff3b30' }]} onPress={() => onInviteRsvp(it, 'cant')}><Text style={st.btnTxt}>No</Text></Pressable>
                        <Pressable style={[st.rsvpBtn, { backgroundColor: '#c98a00' }]} onPress={() => onInviteRsvp(it, 'maybe')}><Text style={st.btnTxt}>Maybe</Text></Pressable>
                        <Pressable style={[st.rsvpBtn, { backgroundColor: colors.free }]} onPress={() => onInviteRsvp(it, 'going')}><Text style={st.btnTxt}>Yes</Text></Pressable>
                      </View>
                    ) : it.a === 'Start' ? (
                      // Day-of reminder → press to start the hangout (fires the Live Activity for all going).
                      <Pressable style={[st.btn, { backgroundColor: theme.accent }]} onPress={() => onStartFromNotif(it)}>
                        <Text style={st.btnTxt}>Start</Text>
                      </Pressable>
                    ) : it.a && it.a !== 'Yes' ? (
                      <Pressable style={[st.btn, { backgroundColor: theme.accent }]} onPress={() => onAction(it)}>
                        <Text style={st.btnTxt}>{it.a}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
                </AnimatedItem>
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
  bell: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#e1457e', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  badge: { position: 'absolute', top: -6, right: -9, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: '#ff3b30', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: 'rgba(255,255,255,0.92)' },
  badgeTxt: { color: '#fff', fontSize: 10, fontWeight: '700' },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(36, 27, 38,0.32)' },
  card: { position: 'absolute', left: 16, right: 16, backgroundColor: colors.appBg, borderRadius: 22, padding: 14, shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 50, shadowOffset: { width: 0, height: 22 }, elevation: 24 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 4, marginTop: 4, marginBottom: 11 },
  headT: { fontSize: 13, fontWeight: '800', color: colors.textGray, letterSpacing: 0.4 },
  clear: { fontSize: 12, fontWeight: '700', color: colors.accent },
  item: { backgroundColor: '#fff', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 13, marginBottom: 9, shadowColor: '#e1457e', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 3 } },
  itemDone: { opacity: 0.7 },
  row: { flexDirection: 'row', alignItems: 'center', columnGap: 12 },
  emoji: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(224, 90, 132,0.1)', alignItems: 'center', justifyContent: 'center' },
  tx: { fontSize: 13.5, color: colors.textDark, lineHeight: 18, fontWeight: '600' },
  txSub: { fontSize: 12.5, color: colors.textGray, marginTop: 1, lineHeight: 16 },
  time: { fontSize: 11.5, color: colors.textGray, marginTop: 2 },
  btn: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 15 },
  btnGreen: { backgroundColor: colors.free, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 15 },
  btnRed: { backgroundColor: '#ff3b30', borderRadius: 11, paddingVertical: 8, paddingHorizontal: 15 },
  btnTxt: { color: '#fff', fontWeight: '700', fontSize: 13 },
  // invite RSVP trio (No / Maybe / Yes) — compact so all three fit beside the text
  rsvpRow: { flexDirection: 'row', alignItems: 'center', columnGap: 6 },
  rsvpBtn: { borderRadius: 11, paddingVertical: 8, paddingHorizontal: 12 },
  // friend-request Accept / Decline pair
  reqBtns: { flexDirection: 'row', alignItems: 'center', columnGap: 7 },
  declineBtn: { backgroundColor: '#f6eef1', borderRadius: 11, paddingVertical: 8, paddingHorizontal: 13 },
  declineTxt: { color: colors.textGray, fontWeight: '700', fontSize: 13 },
  done: { backgroundColor: 'rgba(32, 201, 151,0.12)', borderRadius: 11, paddingVertical: 8, paddingHorizontal: 14 },
  doneTxt: { fontSize: 13, fontWeight: '700', color: colors.free },
  doneGray: { backgroundColor: '#f6eef1' },
  doneTxtGray: { color: colors.textGray },
  doneAmber: { backgroundColor: 'rgba(255,204,51,0.2)' },
  doneTxtAmber: { color: '#c98a00' },
  // self-contained confirmation toast for ping actions (above the notif card)
  toast: { position: 'absolute', left: 24, right: 24, bottom: 120, backgroundColor: '#241b26', paddingVertical: 13, paddingHorizontal: 18, borderRadius: 14, shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 30 },
  toastTxt: { color: '#fff', fontSize: 14, fontWeight: '600', textAlign: 'center' },
  empty: { textAlign: 'center', color: colors.textGray, fontSize: 13, padding: 18 },
});
