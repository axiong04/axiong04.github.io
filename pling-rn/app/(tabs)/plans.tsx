import { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, FadeInDown } from 'react-native-reanimated';
import { NotifBell } from '@/components/NotifBell';
import { AnimatedSheet } from '@/components/AnimatedSheet';
import { Rise } from '@/components/Rise';
import { colors, gradForColor } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { SHEET, EASE, D } from '@/theme/easings';
import { PLANS as SEED, SEARCH_FRIENDS, INVITE_PILLS, type MockPlan, type PlanStatus } from '@/data/mock';
import { USE_FIREBASE, makeJoinCode } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { useHangouts, setRsvp as liveSetRsvp, deleteHangout, leaveHangout, createHangout, joinHangoutByCode, updateHangoutNote } from '@/lib/hooks/useHangouts';
import { sendPling } from '@/lib/hooks/usePlings';
import { useMe, useMyFriends, useUsers } from '@/lib/live';
import { hangoutToPlan, friendsToInvite, type InvitePerson } from '@/lib/adapters';
import { heatFromSchedules } from '@/lib/schedule';
import type { Rsvp } from '@/lib/types';

const shortCode = () => Date.now().toString(36).slice(-4).toUpperCase();

const GRAD = ['#ff8a5c', '#9a5cf0'] as const;
const GS = { x: 0, y: 0 };
const GE = { x: 1, y: 1 };
const PA_EMOJIS = ['🍽️', '🎬', '🏀', '📚', '🎉'];
/* Activity Ideas — full-width paged suggestion cards (native-ad shaped: icon ·
   title · time/place · attendees · CTA) so sponsored activities can slot in
   later without a layout change. tag: 'rec' = Recommended, 'spon' = paid unit. */
const ACTIVITY_IDEAS: { emoji: string; title: string; time: string; place: string; faces: string[]; note: string; tag?: 'rec' | 'spon' }[] = [
  { emoji: '☕', title: 'Coffee run', time: 'Today · 3:30 PM', place: 'Berry Café', faces: ['TH', 'SB'], note: 'Tyler + Sarah are down', tag: 'rec' },
  { emoji: '🏀', title: 'Pickup hoops', time: 'Today · 5 PM', place: 'RPAC Courts', faces: ['JM', 'EW'], note: '2 friends free then' },
  { emoji: '🧋', title: 'BOGO boba · Vivi', time: 'Thru Friday', place: 'High St', faces: [], note: '120+ students went this week', tag: 'spon' },
  { emoji: '📚', title: 'Library grind', time: 'Tonight · 7 PM', place: 'Thompson 11th floor', faces: ['AT'], note: "Ashley's already in" },
  { emoji: '🎮', title: 'Game night', time: 'Fri · 9 PM', place: 'Morrill lounge', faces: ['MB', 'SB', 'EW'], note: '+3 down' },
];
type SortMode = 'rec' | 'dist' | 'time';
const SORT_LABEL: Record<SortMode, string> = { rec: 'Recommended', dist: 'Distance', time: 'Time free' };

const countsOf = (p: MockPlan) => ({
  going: (p.people ?? []).filter((x) => x.st === 'going').length,
  maybe: (p.people ?? []).filter((x) => x.st === 'maybe').length,
  other: (p.people ?? []).filter((x) => x.st === 'invited' || x.st === 'cant').length,
});
const userStatusOf = (p: MockPlan): 'host' | 'going' | 'maybe' | 'cant' | 'none' => {
  if (p.mine) return 'host';
  const me = (p.people ?? []).find((x) => x.i === 'ME');
  if (!me || me.st === 'invited') return 'none';
  return me.st as any;
};
const BADGE: Record<string, { cls: 'host' | 'going' | 'maybe' | 'cant' | 'respond'; label: string }> = {
  host: { cls: 'host', label: 'Hosting' }, going: { cls: 'going', label: 'Going' }, maybe: { cls: 'maybe', label: 'Maybe' }, cant: { cls: 'cant', label: "Can't" }, none: { cls: 'respond', label: 'Respond' },
};

export default function Plans() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { uid } = useAuth();
  const friendsRaw = useMyFriends();
  const { me } = useMe();
  // hide seeded demo_* friends when "Fake dev data" is OFF
  const friends = me?.devData ? friendsRaw : friendsRaw.filter((f) => !f.uid.startsWith('demo_'));
  // live friends as invite rows (uid-keyed); mock falls back to the demo lists
  const inviteList: InvitePerson[] = USE_FIREBASE ? friendsToInvite(friends, me?.geo) : SEARCH_FRIENDS.map((f) => ({ id: f.initials, ...f }));
  const [plansLocal, setPlansLocal] = useState<MockPlan[]>(() => SEED.map((p) => ({ ...p, people: p.people?.map((x) => ({ ...x })) })));
  const [evId, setEvId] = useState<string | null>(null);
  const [paOpen, setPaOpen] = useState(false);
  const [paInitial, setPaInitial] = useState<{ emoji: string; name: string; place?: string } | null>(null);
  const [ideaIdx, setIdeaIdx] = useState(0);
  const [ideaW, setIdeaW] = useState(0);   // measured page width for snap + dots
  const [toast, setToast] = useState('');
  const flash = (m: string) => setToast(m);
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const onJoinCode = async () => {
    const c = joinCode.trim().toUpperCase();
    if (!c || joining) return;
    setJoining(true);
    try { const r = await joinHangoutByCode(c); setJoinCode(''); flash(`Joined ${r.title || 'hangout'} 🎉`); }
    catch (e: any) { flash(e?.message ?? 'Could not join'); }
    setJoining(false);
  };

  // Live hangouts when USE_FIREBASE, else mock. Resolve member uids → names/initials.
  // When "Fake dev data" is OFF, hide seeded demo_* hangouts so no demo plans show.
  const liveHangoutsRaw = useHangouts(USE_FIREBASE ? uid : null);
  const liveHangouts = useMemo(
    () => (me?.devData ? liveHangoutsRaw : liveHangoutsRaw.filter((h) => !h.id.startsWith('demo_'))),
    [liveHangoutsRaw, me?.devData],
  );
  const memberUids = useMemo(() => [...new Set(liveHangouts.flatMap((h) => h.members))], [liveHangouts]);
  const users = useUsers(USE_FIREBASE ? memberUids : []);
  const plans = USE_FIREBASE && uid ? liveHangouts.map((h) => hangoutToPlan(h, users, uid)) : plansLocal;

  const evPlan = plans.find((p) => p.id === evId) ?? null;

  const { hosting, upcoming } = useMemo(() => {
    const mine = plans.filter((p) => p.mine).slice().sort((a, b) => (a.day ?? 99) - (b.day ?? 99));
    const others = plans.filter((p) => !p.mine).slice().sort((a, b) => {
      const ra = userStatusOf(a) === 'none' ? 0 : 1, rb = userStatusOf(b) === 'none' ? 0 : 1;
      return ra !== rb ? ra - rb : (a.day ?? 99) - (b.day ?? 99);
    });
    return { hosting: mine, upcoming: others };
  }, [plans]);

  const setRsvp = (planId: string, choice: PlanStatus) => {
    if (USE_FIREBASE && uid) {
      if (choice !== 'invited') liveSetRsvp(planId, uid, choice as Rsvp).catch(() => {});
    } else {
      setPlansLocal((ps) => ps.map((p) => {
        if (p.id !== planId) return p;
        const people = [...(p.people ?? [])];
        const i = people.findIndex((x) => x.i === 'ME');
        if (i >= 0) people[i] = { ...people[i], st: choice };
        else people.unshift({ i: 'ME', name: 'You', st: choice, circle: 'You' });
        return { ...p, people };
      }));
    }
    flash(choice === 'cant' ? "Marked Can't make it" : 'RSVP updated · ' + (choice === 'going' ? 'Going' : 'Maybe'));
  };
  const deletePlan = (planId: string) => {
    if (USE_FIREBASE) deleteHangout(planId).catch(() => {});
    else setPlansLocal((ps) => ps.filter((p) => p.id !== planId));
    setEvId(null); flash('Event deleted');
  };
  // Leave = remove yourself from a hangout you're not hosting.
  const leavePlan = (planId: string) => {
    if (USE_FIREBASE && uid) leaveHangout(planId, uid).catch(() => {});
    else setPlansLocal((ps) => ps.filter((p) => p.id !== planId));
    setEvId(null); flash('Left the event');
  };
  // Nudge = send a Join pling to everyone who hasn't responded yet.
  const nudgePending = (planId: string) => {
    if (USE_FIREBASE && uid) {
      const h = liveHangouts.find((x) => x.id === planId);
      if (h) {
        const myName = me?.name ?? 'Someone';
        const pending = h.members.filter((m) => m !== uid && !h.rsvps[m]);
        pending.forEach((m) => sendPling({ toUid: m, fromUid: uid, fromName: myName, emoji: '⚡', text: `${myName} nudged you · ${h.title}`, action: 'Join', hangoutId: h.id }).catch(() => {}));
        flash(pending.length ? `Nudged ${pending.length} pending ⚡` : 'Everyone already replied');
        return;
      }
    }
    flash("Nudged everyone who hasn't replied ⚡");
  };
  // Persist the host's pinned announcement note.
  const saveNote = (planId: string, note: string) => {
    if (USE_FIREBASE) updateHangoutNote(planId, note).catch(() => {});
    else setPlansLocal((ps) => ps.map((p) => (p.id === planId ? { ...p, note } : p)));
    flash('Announcement pinned 📌');
  };

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <View style={st.header}>
        <Text style={st.pageTitle}>Plans</Text>
        <View style={st.headerRight}><NotifBell topInset={insets.top} /></View>
      </View>

      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        {USE_FIREBASE && (
          <Rise delay={60} style={[st.joinBar, { shadowColor: theme.accent }]}>
            <TextInput style={st.joinInput} placeholder="Join by code" placeholderTextColor={colors.textGray} value={joinCode} onChangeText={setJoinCode} autoCapitalize="characters" maxLength={6} onSubmitEditing={onJoinCode} returnKeyType="go" editable={!joining} />
            <Pressable onPress={onJoinCode} disabled={joining}><View style={[st.joinBtn, { backgroundColor: theme.accent }, joining && { opacity: 0.6 }]}><Text style={st.joinBtnTxt}>Join</Text></View></Pressable>
          </Rise>
        )}
        <Rise delay={100}><Text style={[st.sectionLabel, { marginTop: 8 }]}>Suggested</Text></Rise>
        <Rise delay={120}>
          <View onLayout={(e) => setIdeaW(e.nativeEvent.layout.width)}>
            {ideaW > 0 && (
              <ScrollView
                horizontal showsHorizontalScrollIndicator={false}
                snapToInterval={ideaW + 12} decelerationRate="fast" scrollEventThrottle={16}
                onScroll={(e) => {
                  const i = Math.max(0, Math.min(ACTIVITY_IDEAS.length - 1, Math.round(e.nativeEvent.contentOffset.x / (ideaW + 12))));
                  if (i !== ideaIdx) setIdeaIdx(i);
                }}
                contentContainerStyle={{ gap: 12, paddingVertical: 4 }}
              >
                {ACTIVITY_IDEAS.map((a) => (
                  <Pressable
                    key={a.title}
                    style={[
                      st.ideaCard,
                      { width: ideaW, shadowColor: theme.accent },
                      a.tag === 'rec' && { borderColor: `rgba(${theme.accentRgb}, 0.45)`, shadowOpacity: 0.16, shadowRadius: 20, elevation: 5 },
                    ]}
                    onPress={() => { setPaInitial({ emoji: a.emoji, name: a.title, place: a.place }); setPaOpen(true); }}
                  >
                    {a.tag === 'rec' && (
                      <View style={st.ideaBadge}>
                        <LinearGradient colors={theme.grad} start={GS} end={GE} style={StyleSheet.absoluteFill} />
                        <Text style={st.ideaBadgeTxt}>★ RECOMMENDED</Text>
                      </View>
                    )}
                    {a.tag === 'spon' && (
                      <View style={[st.ideaBadge, st.ideaBadgeSpon]}>
                        <Text style={[st.ideaBadgeTxt, { color: colors.textGray }]}>SPONSORED</Text>
                      </View>
                    )}
                    <View style={[st.ideaIc, { backgroundColor: `rgba(${theme.accentRgb}, 0.09)` }]}><Text style={{ fontSize: 26 }}>{a.emoji}</Text></View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={st.ideaNm} numberOfLines={1}>{a.title}</Text>
                      <Text style={st.ideaMeta} numberOfLines={1}>
                        <Text style={{ color: theme.accent, fontWeight: '700' }}>{a.time}</Text> · {a.place}
                      </Text>
                      <View style={st.ideaFaces}>
                        {a.faces.map((f, i) => (
                          <LinearGradient key={f + i} colors={GRAD} start={GS} end={GE} style={[st.ideaFace, i > 0 && { marginLeft: -7 }]}>
                            <Text style={st.ideaFaceTxt}>{f}</Text>
                          </LinearGradient>
                        ))}
                        <Text style={[st.ideaCnt, a.faces.length === 0 && { marginLeft: 0 }]} numberOfLines={1}>{a.note}</Text>
                      </View>
                    </View>
                    <View style={[st.ideaGo, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}>
                      <Ionicons name="arrow-forward" size={16} color={theme.accent} />
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
          {/* dot pager */}
          <View style={st.ideaDots}>
            {ACTIVITY_IDEAS.map((_, i) => (
              <View key={i} style={[st.ideaDot, { backgroundColor: `rgba(${theme.accentRgb}, 0.22)` }, i === ideaIdx && { width: 18, backgroundColor: theme.accent }]} />
            ))}
          </View>
        </Rise>

        {hosting.length > 0 && <Text style={[st.sectionLabel, { marginTop: 8 }]}>YOU'RE HOSTING</Text>}
        {hosting.map((p) => <UpCard key={p.id} p={p} onOpen={() => setEvId(p.id)} />)}
        {upcoming.length > 0 && <Text style={st.sectionLabel}>UPCOMING</Text>}
        {upcoming.map((p) => <UpCard key={p.id} p={p} onOpen={() => setEvId(p.id)} />)}
        {plans.length === 0 && <Text style={st.empty}>No upcoming plans yet.{'\n'}Tap + Plan Activity to start one.</Text>}

        <View style={{ height: 180 }} />
      </ScrollView>

      <Rise delay={50} style={[st.fab, { bottom: Math.max(80, 58 + insets.bottom) + 14, backgroundColor: theme.accent, shadowColor: theme.accent }]}>
        <Pressable onPress={() => { setPaInitial(null); setPaOpen(true); }}><Text style={st.fabTxt}>+ Plan Activity</Text></Pressable>
      </Rise>

      <Toast msg={toast} onDone={() => setToast('')} bottom={84 + insets.bottom} />

      <CreatePlanSheet visible={paOpen} onClose={() => setPaOpen(false)} flash={flash} friends={inviteList} mySchedule={me?.schedule} initial={paInitial}
        onCreate={(plan) => {
          if (USE_FIREBASE && uid) {
            const members = (plan.people ?? []).filter((p) => p.i !== 'ME').map((p) => p.i); // ids are uids in live
            const myName = me?.name ?? 'Someone';
            createHangout(uid, { emoji: plan.emoji, title: plan.name, place: plan.loc, when: plan.when, durationMins: null, code: shortCode(), members })
              .then((ref) => members.forEach((m) => sendPling({ toUid: m, fromUid: uid, fromName: myName, emoji: plan.emoji, text: `${myName} invited you · ${plan.name}`, action: 'Join', hangoutId: ref.id }).catch(() => {})))
              .catch(() => {});
          } else {
            setPlansLocal((ps) => [{ ...plan, id: 'p' + Date.now() }, ...ps]);
          }
          setPaOpen(false); flash('Plan created 🎉');
        }} />

      <EventModal plan={evPlan} onClose={() => setEvId(null)} onRsvp={setRsvp} onDelete={deletePlan} onLeave={leavePlan} onNudge={nudgePending} onSaveNote={saveNote} flash={flash} topInset={insets.top} />
    </SafeAreaView>
  );
}

/* ---------- Up card ---------- */
function UpCard({ p, onOpen }: { p: MockPlan; onOpen: () => void }) {
  const { theme } = useTheme();
  const c = countsOf(p);
  const status = userStatusOf(p);
  const badge = BADGE[status];
  const faces = p.invited.slice(0, 5);
  const more = p.invited.length - 5;
  return (
    <Pressable style={[st.upCard, { shadowColor: theme.accent }, p.mine && st.upMine]} onPress={onOpen}>
      <View style={st.upTop}>
        <View style={[st.upIcon, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 23 }}>{p.emoji}</Text></View>
        <View style={st.upHead}>
          <View style={st.upTextcol}>
            <Text style={st.upName}>{p.name}</Text>
            <Text style={[st.upWhen, { color: theme.accent }]}>{p.when}</Text>
            <Text style={st.upLoc}>{p.loc}</Text>
          </View>
          {badge.cls === 'respond'
            ? <RespondBadge />
            : <View style={[st.badge, badgeStyle(badge.cls)]}><Text style={[st.badgeDot, { color: badgeColor(badge.cls) }]}>•</Text><Text style={[st.badgeTxt, { color: badgeColor(badge.cls) }]}>{badge.label}</Text></View>}
        </View>
      </View>
      <View style={st.upBottom}>
        <View style={{ flexDirection: 'row' }}>
          {faces.map((i, k) => (
            <LinearGradient key={i + k} colors={GRAD} start={GS} end={GE} style={[st.upFace, k > 0 && { marginLeft: -9 }]}><Text style={st.upFaceTxt}>{i}</Text></LinearGradient>
          ))}
          {more > 0 && <View style={[st.upFaceMore, { marginLeft: -9 }]}><Text style={st.upFaceMoreTxt}>+{more}</Text></View>}
        </View>
        <View style={[st.readout, { backgroundColor: `rgba(${theme.accentRgb}, 0.07)` }]}>
          <Text style={{ color: colors.free, fontWeight: '700', fontSize: 11.5 }}>{c.going} Going</Text>
          <Text style={{ color: colors.offline, fontWeight: '700', fontSize: 11.5 }}> · </Text>
          <Text style={{ color: '#c98a00', fontWeight: '700', fontSize: 11.5 }}>{c.maybe} Maybe</Text>
        </View>
      </View>
    </Pressable>
  );
}
const badgeColor = (cls: string) => cls === 'maybe' ? '#c98a00' : cls === 'cant' ? '#d9534f' : colors.free;
const badgeStyle = (cls: string) => cls === 'maybe' ? { backgroundColor: 'rgba(255,204,51,0.2)' } : cls === 'cant' ? { backgroundColor: 'rgba(217,83,79,0.12)' } : { backgroundColor: 'rgba(32, 201, 151,0.13)' };

function RespondBadge() {
  const { theme } = useTheme();
  const sh = useSharedValue(0);
  useEffect(() => { sh.value = withRepeat(withSequence(withTiming(1, { duration: 1200, easing: EASE }), withTiming(0, { duration: 1200, easing: EASE })), -1); }, []); // eslint-disable-line
  const s = useAnimatedStyle(() => ({ shadowRadius: 12 + sh.value * 6, shadowOpacity: 0.32 + sh.value * 0.23 }));
  return <Animated.View style={[st.badge, { backgroundColor: theme.accent, shadowColor: theme.accent, shadowOffset: { width: 0, height: 4 }, elevation: 6 }, s]}><Text style={[st.badgeDot, { color: '#fff' }]}>•</Text><Text style={[st.badgeTxt, { color: '#fff' }]}>Respond</Text></Animated.View>;
}

/* ---------- Toast ---------- */
function Toast({ msg, onDone, bottom }: { msg: string; onDone: () => void; bottom: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (!msg) return;
    p.value = withTiming(1, { duration: D.toast, easing: EASE });
    const t = setTimeout(() => { p.value = withTiming(0, { duration: D.toast, easing: EASE }, (f) => f && runOnJS(onDone)()); }, D.toastVisible);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msg]);
  const s = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateX: '-50%' as any }, { translateY: 16 * (1 - p.value) }] }));
  if (!msg) return null;
  return <Animated.View pointerEvents="none" style={[st.toast, { bottom }, s]}><Text style={st.toastTxt}>{msg}</Text></Animated.View>;
}

/* ---------- Event detail modal ---------- */
function EventModal({ plan, onClose, onRsvp, onDelete, onLeave, onNudge, onSaveNote, flash, topInset }: { plan: MockPlan | null; onClose: () => void; onRsvp: (id: string, c: PlanStatus) => void; onDelete: (id: string) => void; onLeave: (id: string) => void; onNudge: (id: string) => void; onSaveNote: (id: string, note: string) => void; flash: (m: string) => void; topInset: number }) {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(!!plan);
  const [disp, setDisp] = useState<MockPlan | null>(plan);
  const [tab, setTab] = useState<'going' | 'maybe' | 'other'>('going');
  const [note, setNote] = useState('');
  const [nudged, setNudged] = useState(false);
  const ty = useSharedValue(1);
  useEffect(() => { if (plan) { setDisp(plan); } }, [plan]);
  useEffect(() => {
    if (plan) { setMounted(true); setTab('going'); setNote(plan.note ?? ''); setNudged(false); ty.value = withTiming(0, { duration: D.sheetBase, easing: SHEET }); }
    else if (mounted) { ty.value = withTiming(1, { duration: D.sheetBase, easing: SHEET }, (f) => f && runOnJS(setMounted)(false)); }
    // Gate on the plan IDENTITY, not the object ref: in live mode `plan` is a fresh object
    // every render, so depending on `[plan]` would re-seed note/tab/nudged (clobbering the
    // host's in-progress note) on every background snapshot. Only re-seed when a different
    // plan is actually opened. The `disp` mirror above still tracks live data each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.id]);
  const s = useAnimatedStyle(() => ({ transform: [{ translateY: `${ty.value * 100}%` as any }] }));
  if (!mounted || !disp) return null;
  const p = disp;
  const c = countsOf(p);
  const me = (p.people ?? []).find((x) => x.i === 'ME');
  const myStatus = (me?.st === 'going' || me?.st === 'maybe' || me?.st === 'cant') ? me.st : 'going';
  const list = (p.people ?? []).filter((x) => tab === 'other' ? (x.st === 'invited' || x.st === 'cant') : x.st === tab);

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[st.evModal, { paddingTop: topInset }, s]}>
        <View style={st.evTop}>
          <Pressable style={st.evBack} onPress={onClose}><Ionicons name="chevron-back" size={22} color={colors.textDark} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={st.evScroll} showsVerticalScrollIndicator={false}>
          <View style={[st.evIconLg, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 32 }}>{p.emoji}</Text></View>
          <Text style={st.evTitle}>{p.name}</Text>
          <Text style={[st.evWhen, { color: theme.accent }]}>{p.when}</Text>
          <Pressable style={st.evLoc} onPress={() => Linking.openURL('https://maps.google.com/?q=' + encodeURIComponent(p.loc))}>
            <Text>📍</Text><Text style={st.evLocTxt}>{p.loc}</Text>
          </Pressable>

          {p.mine ? (
            <View style={[st.statuspill, { backgroundColor: 'rgba(32, 201, 151,0.14)' }]}><Text style={[st.statusDot, { color: colors.free }]}>•</Text><Text style={[st.statusTxt, { color: colors.free }]}>You're hosting</Text></View>
          ) : (
            <>
              <Text style={st.myrsvpLabel}>YOUR RSVP</Text>
              <View style={st.myrsvp}>
                {(['going', 'maybe', 'cant'] as const).map((r) => {
                  const active = myStatus === r;
                  const col = r === 'going' ? colors.free : r === 'maybe' ? '#c98a00' : '#d9534f';
                  return (
                    <Pressable key={r} style={[st.myrsvpBtn, active && st.myrsvpActive]} onPress={() => { onRsvp(p.id, r); setTab(r === 'cant' ? 'other' : r); }}>
                      <Text style={{ color: col, fontWeight: '700', fontSize: 13.5, opacity: active ? 1 : 0.5 }}>{r === 'going' ? 'Going' : r === 'maybe' ? 'Maybe' : "Can't"}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          <View style={st.evTabs}>
            {([['going', 'Going', c.going], ['maybe', 'Maybe', c.maybe], ['other', 'Invited', c.other]] as const).map(([key, label, n]) => (
              <Pressable key={key} style={[st.evTab, tab === key && st.evTabActive, tab === key && { shadowColor: theme.accent }]} onPress={() => setTab(key)}>
                <Text style={[st.evTabTxt, tab === key && { color: theme.accent }]}>{label} <Text style={st.evTabCt}>{n}</Text></Text>
              </Pressable>
            ))}
          </View>

          {list.length === 0 ? <Text style={st.evRowEmpty}>No one here yet.</Text>
            : list.map((x) => (
              <Animated.View key={tab + x.i} entering={FadeInDown.duration(260).easing(EASE)} style={[st.evRow, x.i === 'ME' && st.evRowYou, x.i === 'ME' && { borderColor: `rgba(${theme.accentRgb}, 0.35)`, backgroundColor: `rgba(${theme.accentRgb}, 0.04)` }]}>
                <LinearGradient colors={GRAD} start={GS} end={GE} style={st.evAvatar}><Text style={st.evAvatarTxt}>{x.i}</Text></LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={st.evRowN}>{x.i === 'ME' ? 'You' : x.name}</Text>
                  <Text style={st.evCirclePill}>{x.st === 'cant' ? "Can't make it" : x.circle}</Text>
                </View>
              </Animated.View>
            ))}

          {!p.mine && (
            <Pressable style={st.evDelete} onPress={() => Alert.alert('Leave event', `Leave "${p.name}"? You'll be removed from the guest list.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: () => onLeave(p.id) }])}>
              <Text style={st.evDeleteTxt}>Leave event</Text>
            </Pressable>
          )}

          {p.mine && (
            <View style={st.evHost}>
              <Text style={st.evHostLabel}>HOST TOOLS</Text>
              <Pressable style={[st.evNudge, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }, nudged && st.evNudgeDone]} onPress={() => { setNudged(true); onNudge(p.id); setTimeout(() => setNudged(false), 2200); }}>
                <Text style={[st.evNudgeTxt, { color: theme.accent }, nudged && { color: '#fff' }]}>{nudged ? '✓ Nudged pending invites' : '⚡ Nudge Pending Invites'}</Text>
              </Pressable>
              <View style={{ marginTop: 22 }}>
                <Text style={[st.evHostLabel, { marginTop: 4 }]}>HOST ANNOUNCEMENT PINBOARD</Text>
                <TextInput style={st.evPin} multiline textAlignVertical="top" value={note} onChangeText={setNote} placeholder="Pin a note for attendees — logistics, what to bring, where to meet…" placeholderTextColor={colors.textGray} />
                <Pressable style={[st.evPinSave, { backgroundColor: theme.accent }]} onPress={() => onSaveNote(p.id, note)}><Text style={st.evPinSaveTxt}>Save note</Text></Pressable>
              </View>
              <Pressable style={st.evDelete} onPress={() => Alert.alert('Delete event', `Delete "${p.name}"? This can't be undone.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => onDelete(p.id) }])}>
                <Text style={st.evDeleteTxt}>Delete event</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

/* ---------- Create-plan sheet ---------- */
function CreatePlanSheet({ visible, onClose, onCreate, flash, friends, mySchedule, initial }: { visible: boolean; onClose: () => void; onCreate: (p: MockPlan) => void; flash: (m: string) => void; friends: InvitePerson[]; mySchedule?: string[]; initial?: { emoji: string; name: string; place?: string } | null }) {
  const { theme } = useTheme();
  const [emoji, setEmoji] = useState('🍽️');
  const [name, setName] = useState('');
  const [where, setWhere] = useState('');
  const [when, setWhen] = useState('');
  const [pills, setPills] = useState<Set<string>>(new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortMode>('rec');
  const [sortOpen, setSortOpen] = useState(false);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [checking, setChecking] = useState(false);
  // reset on open; an Activity Idea pre-fills the emoji + title + place
  useEffect(() => { if (visible) { setEmoji(initial?.emoji ?? '🍽️'); setName(initial?.name ?? ''); setWhere(initial?.place ?? ''); setWhen(''); setPills(new Set()); setSearchOpen(false); setQ(''); setAdded(new Set()); } }, [visible, initial]);

  const rows = useMemo(() => [...friends].sort((a, b) => sort === 'dist' ? a.dist - b.dist : sort === 'time' ? a.freeMins - b.freeMins : a.rec - b.rec).filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase())), [q, sort, friends]);

  // Auto-choose best time = the slot where you + the selected invitees are most-free,
  // aggregated from real weekly schedules (heatFromSchedules). Missing schedule = treated free.
  const autoTime = () => {
    setChecking(true);
    setTimeout(() => {
      const picked = friends.filter((f) => added.has(f.id));
      const schedules = [mySchedule, ...picked.map((f) => f.schedule)];
      const heat = heatFromSchedules(schedules);
      let best = { d: 0, s: 0, n: -1 };
      for (let d = 0; d < 7; d++) for (let s = 0; s < 4; s++) if (heat[d][s] > best.n) best = { d, s, n: heat[d][s] };
      const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const SLOTS = ['morning', 'afternoon', 'evening', 'night'];
      const label = `${DAYS[best.d]} ${SLOTS[best.s]}`;
      setWhen(label); setChecking(false);
      flash(picked.length ? `Best window for your crew · ${label} ✨` : `You're free ${label} ✨`);
    }, 650);
  };

  return (
    <AnimatedSheet visible={visible} onClose={onClose}>
      <Text style={st.paTitle}>Plan an activity</Text>

      <View style={st.paGroup}>
        <Text style={st.paLabel}>WHAT'S THE PLAN?</Text>
        <View style={st.paActs}>
          {PA_EMOJIS.map((e) => <Pressable key={e} style={[st.paEmoji, { shadowColor: theme.accent }, emoji === e && st.paEmojiSel, emoji === e && { borderColor: theme.accent, backgroundColor: `rgba(${theme.accentRgb}, 0.07)` }]} onPress={() => setEmoji(e)}><Text style={{ fontSize: 22 }}>{e}</Text></Pressable>)}
          {/* custom slot — also hosts a pre-filled Activity Idea emoji that isn't in the quick row */}
          {(() => {
            const isCustom = !PA_EMOJIS.includes(emoji);
            return (
              <Pressable style={[st.paEmoji, { shadowColor: theme.accent }, st.paCustom, isCustom && st.paEmojiSel, isCustom && { borderColor: theme.accent, backgroundColor: `rgba(${theme.accentRgb}, 0.07)` }]} onPress={() => setEmoji('🎯')}>
                {isCustom && emoji !== '🎯'
                  ? <Text style={{ fontSize: 22 }}>{emoji}</Text>
                  : <Text style={{ fontSize: 20, color: theme.accent }}>➕</Text>}
              </Pressable>
            );
          })()}
        </View>
        <Pressable style={[st.paSugg, { borderColor: `rgba(${theme.accentRgb}, 0.28)` }]} onPress={() => { setEmoji('🍽️'); setName('Smash & Subs'); setWhere('Your place'); flash('Suggestion applied ✨'); }}>
          <Text style={{ fontSize: 22 }}>⚡</Text>
          <View style={{ flex: 1 }}><Text style={[st.paSuggT1, { color: theme.accent }]}>SUGGESTED</Text><Text style={st.paSuggT2} numberOfLines={1}>Smash & Subs at your place</Text></View>
        </Pressable>
      </View>

      <View style={st.paGroup}>
        <View style={st.paDuo}>
          <View style={st.paField}><Text style={st.paLabel}>THE MOVE</Text><TextInput style={[st.paInput, { shadowColor: theme.accent }]} placeholder="Name it" placeholderTextColor={colors.textGray} value={name} onChangeText={setName} maxLength={32} /></View>
          <View style={st.paField}><Text style={st.paLabel}>WHERE?</Text><TextInput style={[st.paInput, { shadowColor: theme.accent }]} placeholder="Add a place" placeholderTextColor={colors.textGray} value={where} onChangeText={setWhere} maxLength={32} /></View>
        </View>
      </View>

      <View style={st.paGroup}>
        <Text style={st.paLabel}>WHO'S COMING?</Text>
        {!USE_FIREBASE && (
          <View style={st.paChips}>
            {INVITE_PILLS.map((p) => {
              const on = pills.has(p.label);
              return (
                <Pressable key={p.label} style={[st.paPill, p.near && !on && st.paPillNear, on && st.paPillOn, on && { backgroundColor: theme.accent, borderColor: theme.accent }]} onPress={() => setPills((s) => { const n = new Set(s); n.has(p.label) ? n.delete(p.label) : n.add(p.label); return n; })}>
                  <Text style={[st.paPillTxt, on && { color: '#fff' }]}>{on ? '✓ ' : '+ '}{p.label}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
        <Pressable style={[st.paAllBtn, { borderColor: theme.accent }]} onPress={() => setSearchOpen((o) => !o)}><Text style={[st.paAllBtnTxt, { color: theme.accent }]}>{searchOpen ? 'Close friend search' : (USE_FIREBASE ? 'Choose friends' : 'Search all friends')}</Text></Pressable>
        {searchOpen && (
          <View style={{ marginTop: 10 }}>
            <TextInput style={[st.paInput, { marginBottom: 10, shadowColor: theme.accent }]} placeholder="🔍  Search friends" placeholderTextColor={colors.textGray} value={q} onChangeText={setQ} />
            <View style={st.sortRow}>
              <Text style={st.sortLabel}>ALL FRIENDS</Text>
              <View>
                <Pressable style={[st.sortChip, { backgroundColor: `rgba(${theme.accentRgb}, 0.09)` }]} onPress={() => setSortOpen((o) => !o)}><Text style={[st.sortChipTxt, { color: theme.accent }]}>{SORT_LABEL[sort]}</Text><Text style={[st.sortTri, { color: theme.accent }]}>▾</Text></Pressable>
                {sortOpen && (
                  <Rise duration={D.riseMenu} style={[st.sortMenu, { shadowColor: theme.accent }]}>
                    {(['rec', 'dist', 'time'] as SortMode[]).map((m) => (
                      <Pressable key={m} style={[st.sortOpt, m === sort && st.sortOptSel, m === sort && { backgroundColor: `rgba(${theme.accentRgb}, 0.09)` }]} onPress={() => { setSort(m); setSortOpen(false); }}>
                        <Text style={[st.sortOptTxt, m === sort && { color: theme.accent }]}>{SORT_LABEL[m]}</Text>{m === sort && <Ionicons name="checkmark" size={12} color={theme.accent} />}
                      </Pressable>
                    ))}
                  </Rise>
                )}
              </View>
            </View>
            {rows.length === 0 && <Text style={st.empty}>{USE_FIREBASE ? 'No friends yet — add some on the Friends tab' : 'No friends match'}</Text>}
            {rows.map((f) => {
              const on = added.has(f.id);
              return (
                <View key={f.id} style={st.frow}>
                  <LinearGradient colors={gradForColor(f.avatarColor)} start={GS} end={GE} style={st.frowAvatar}><Text style={st.frowAvatarTxt}>{f.initials}</Text></LinearGradient>
                  <View style={{ flex: 1 }}><Text style={st.frowN}>{f.name}</Text><Text style={[st.frowS, f.free && { color: colors.free, fontWeight: '600' }]}>{f.sub}{f.dist > 0 && <Text style={st.frowDist}> · {f.dist} mi</Text>}</Text></View>
                  <Pressable style={[st.frowAdd, { backgroundColor: theme.accent }, on && st.frowAddOn]} onPress={() => { setAdded((s) => { const n = new Set(s); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n; }); if (!on) flash('Inviting ' + f.name); }}><Text style={[st.frowAddTxt, on && { color: colors.free }]}>{on ? 'Added ✓' : 'Add'}</Text></Pressable>
                </View>
              );
            })}
          </View>
        )}
      </View>

      <View style={st.paGroup}>
        <Text style={st.paLabel}>WHEN?</Text>
        <TextInput style={st.paInput} placeholder="e.g. Fri 7:00 PM" placeholderTextColor={colors.textGray} value={when} onChangeText={setWhen} maxLength={28} />
        <Pressable style={[st.paAuto, { backgroundColor: `rgba(${theme.accentRgb}, 0.07)`, borderColor: `rgba(${theme.accentRgb}, 0.28)` }]} onPress={autoTime}><Text style={{ fontSize: 16 }}>⚡</Text><Text style={[st.paAutoTxt, { color: theme.accent }]}>{checking ? 'Checking schedules…' : 'Auto-choose best time'}</Text></Pressable>
      </View>

      <Pressable style={[st.paCreate, { backgroundColor: theme.accent, shadowColor: theme.accent }]} onPress={() => onCreate({ id: '', emoji, name: name.trim() || 'New plan', when: when.trim() || 'TBD', loc: where.trim() || 'TBD', invited: ['ME', ...added], going: 1, maybe: 0, mine: true, day: 0, people: [{ i: 'ME', name: 'You', st: 'going', circle: 'Host' }, ...[...added].map((i) => ({ i, name: i, st: 'invited' as const, circle: '' }))] })}>
        <Text style={st.paCreateTxt}>Create plan</Text>
      </Pressable>
      <View style={{ height: 10 }} />
    </AnimatedSheet>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, paddingHorizontal: 26, paddingBottom: 10 },
  pageTitle: { fontSize: 36, fontWeight: '800', color: colors.textDark, letterSpacing: -0.5 },
  headerRight: { flexDirection: 'row', alignItems: 'center', columnGap: 10 },
  content: { paddingTop: 6, paddingHorizontal: 22 },
  sectionLabel: { fontSize: 14, fontWeight: '700', color: colors.textGray, letterSpacing: 0.2, marginTop: 18, marginBottom: 10, marginHorizontal: 4 },
  joinBar: { flexDirection: 'row', alignItems: 'center', columnGap: 10, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 6, paddingLeft: 16, paddingRight: 6, marginTop: 6, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  joinInput: { flex: 1, fontSize: 15, color: colors.textDark, letterSpacing: 1 },
  joinBtn: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  joinBtnTxt: { color: '#fff', fontSize: 14, fontWeight: '700' },
  empty: { textAlign: 'center', fontSize: 13.5, color: colors.textGray, padding: 22, lineHeight: 21 },

  /* Activity Ideas — full-width paged suggestion cards + dot pager */
  ideaCard: { backgroundColor: '#fff', borderRadius: 20, borderWidth: 1.5, borderColor: 'transparent', paddingVertical: 15, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', columnGap: 13, shadowColor: '#e1457e', shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  ideaIc: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  ideaNm: { fontSize: 16, fontWeight: '800', color: colors.textDark, letterSpacing: -0.2 },
  ideaMeta: { fontSize: 12.5, color: colors.textGray, marginTop: 2 },
  ideaFaces: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  ideaFace: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  ideaFaceTxt: { color: '#fff', fontSize: 8.5, fontWeight: '700' },
  ideaCnt: { fontSize: 11.5, fontWeight: '600', color: colors.textGray, marginLeft: 7, flexShrink: 1 },
  ideaGo: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  ideaBadge: { position: 'absolute', top: 11, right: 12, borderRadius: 999, overflow: 'hidden', paddingVertical: 4, paddingHorizontal: 9, zIndex: 2 },
  ideaBadgeSpon: { backgroundColor: '#f1e7ec' },
  ideaBadgeTxt: { color: '#fff', fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  ideaDots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', columnGap: 6, marginTop: 9, marginBottom: 2 },
  ideaDot: { width: 6, height: 6, borderRadius: 999 },

  upCard: { backgroundColor: '#fff', borderRadius: 22, padding: 16, marginBottom: 12, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 } },
  upMine: { borderWidth: 1.5, borderColor: 'rgba(32, 201, 151,0.35)' },
  upTop: { flexDirection: 'row', alignItems: 'center', columnGap: 13 },
  upIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: 'rgba(224, 90, 132,0.1)', alignItems: 'center', justifyContent: 'center' },
  upHead: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', columnGap: 10 },
  upTextcol: { flex: 1, minWidth: 0 },
  upName: { fontSize: 16.5, fontWeight: '700', color: colors.textDark },
  upWhen: { fontSize: 13, fontWeight: '600', color: colors.accent, marginTop: 2 },
  upLoc: { fontSize: 12.5, color: colors.textGray, marginTop: 1 },
  badge: { flexDirection: 'row', alignItems: 'center', columnGap: 5, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, marginTop: 1 },
  badgeDot: { fontSize: 13 },
  badgeTxt: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.1 },
  upBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, marginTop: 13 },
  upFace: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: '#fff' },
  upFaceTxt: { color: '#fff', fontSize: 11, fontWeight: '700' },
  upFaceMore: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#f1e7ec', alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: '#fff' },
  upFaceMoreTxt: { color: colors.textGray, fontSize: 11, fontWeight: '800' },
  readout: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(224, 90, 132,0.07)', borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10 },

  fab: { position: 'absolute', left: 22, right: 22, backgroundColor: colors.accent, borderRadius: 18, alignItems: 'center', shadowColor: '#e1457e', shadowOpacity: 0.5, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  fabTxt: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: -0.2, padding: 16 },
  toast: { position: 'absolute', left: '50%', backgroundColor: colors.textDark, paddingVertical: 11, paddingHorizontal: 18, borderRadius: 14, maxWidth: '80%', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 30, shadowOffset: { width: 0, height: 10 } },
  toastTxt: { color: '#fff', fontSize: 13, fontWeight: '600', textAlign: 'center' },

  evModal: { ...StyleSheet.absoluteFillObject, backgroundColor: '#fff' },
  evTop: { paddingTop: 8, paddingHorizontal: 22, paddingBottom: 4 },
  evBack: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#f8f0f3', alignItems: 'center', justifyContent: 'center' },
  evScroll: { paddingTop: 8, paddingHorizontal: 22, paddingBottom: 30 },
  evIconLg: { width: 64, height: 64, borderRadius: 20, backgroundColor: 'rgba(224, 90, 132,0.1)', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  evTitle: { fontSize: 27, fontWeight: '800', color: colors.textDark, letterSpacing: -0.6, lineHeight: 30 },
  evWhen: { fontSize: 15, fontWeight: '700', color: colors.accent, marginTop: 7 },
  evLoc: { flexDirection: 'row', alignItems: 'center', columnGap: 5, marginTop: 4 },
  evLocTxt: { fontSize: 14, fontWeight: '600', color: colors.textGray, textDecorationLine: 'underline' },
  statuspill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', columnGap: 6, paddingVertical: 5, paddingLeft: 9, paddingRight: 11, borderRadius: 9, marginTop: 13 },
  statusDot: { fontSize: 13 },
  statusTxt: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.2 },
  myrsvpLabel: { fontSize: 11.5, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginTop: 14, marginBottom: 8, marginHorizontal: 2 },
  myrsvp: { flexDirection: 'row', backgroundColor: '#f6eef1', borderRadius: 13, padding: 3, columnGap: 3 },
  myrsvpBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  myrsvpActive: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  evTabs: { flexDirection: 'row', backgroundColor: '#f1e7ec', borderRadius: 14, padding: 3, columnGap: 3, marginTop: 22, marginBottom: 14 },
  evTab: { flex: 1, paddingVertical: 9, borderRadius: 11, alignItems: 'center' },
  evTabActive: { backgroundColor: '#fff', shadowColor: '#e1457e', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  evTabTxt: { fontSize: 13, fontWeight: '700', color: colors.textGray },
  evTabCt: { fontWeight: '800', opacity: 0.6 },
  evRow: { flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#f6eef1', borderRadius: 16, paddingVertical: 11, paddingHorizontal: 13, marginBottom: 9 },
  evRowYou: { borderColor: 'rgba(224, 90, 132,0.35)', backgroundColor: 'rgba(224, 90, 132,0.04)' },
  evAvatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  evAvatarTxt: { color: '#fff', fontSize: 14, fontWeight: '700' },
  evRowN: { fontSize: 15, fontWeight: '600', color: colors.textDark },
  evCirclePill: { alignSelf: 'flex-start', fontSize: 10.5, fontWeight: '700', color: colors.textGray, backgroundColor: '#f6eef1', paddingVertical: 3, paddingHorizontal: 9, borderRadius: 8, marginTop: 3, overflow: 'hidden' },
  evRowEmpty: { textAlign: 'center', fontSize: 13.5, color: colors.textGray, padding: 26 },
  evHost: { marginTop: 26, borderTopWidth: 1, borderTopColor: '#f6eef1', paddingTop: 22 },
  evHostLabel: { fontSize: 12, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginBottom: 10 },
  evNudge: { backgroundColor: 'rgba(224, 90, 132,0.1)', borderRadius: 15, padding: 14, alignItems: 'center' },
  evNudgeDone: { backgroundColor: colors.free },
  evNudgeTxt: { color: colors.accent, fontSize: 15, fontWeight: '800' },
  evPin: { minHeight: 84, borderWidth: 1.5, borderColor: '#f1e7ec', backgroundColor: '#fefcfb', borderRadius: 15, paddingVertical: 13, paddingHorizontal: 15, fontSize: 14.5, lineHeight: 20, color: colors.textDark },
  evPinSave: { alignSelf: 'flex-start', marginTop: 10, backgroundColor: colors.accent, borderRadius: 13, paddingVertical: 11, paddingHorizontal: 20 },
  evPinSaveTxt: { color: '#fff', fontSize: 14, fontWeight: '700' },
  evDelete: { marginTop: 22, backgroundColor: '#fff', borderWidth: 1.5, borderColor: 'rgba(255,59,48,0.25)', borderRadius: 15, padding: 14, alignItems: 'center' },
  evDeleteTxt: { color: '#ff3b30', fontSize: 15, fontWeight: '700' },

  paTitle: { fontSize: 20, fontWeight: '800', color: colors.textDark, textAlign: 'center', marginBottom: 10 },
  paGroup: { marginBottom: 16 },
  paLabel: { fontSize: 12, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginBottom: 9, marginHorizontal: 2 },
  paActs: { flexDirection: 'row', columnGap: 8 },
  paEmoji: { flex: 1, height: 50, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent', shadowColor: '#e1457e', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 3 } },
  paEmojiSel: { borderColor: colors.accent, backgroundColor: 'rgba(224, 90, 132,0.07)' },
  paCustom: { borderStyle: 'dashed', borderColor: colors.offline },
  paSugg: { flexDirection: 'row', alignItems: 'center', columnGap: 12, marginVertical: 11, paddingVertical: 13, paddingHorizontal: 15, borderRadius: 16, borderWidth: 1.5, borderColor: 'rgba(224, 90, 132,0.28)', backgroundColor: 'rgba(255, 138, 92,0.14)' },
  paSuggT1: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5, color: colors.accent },
  paSuggT2: { fontSize: 14.5, fontWeight: '700', color: colors.textDark, marginTop: 1 },
  paDuo: { flexDirection: 'row', columnGap: 10 },
  paField: { flex: 1, minWidth: 0 },
  paInput: { backgroundColor: '#fff', borderRadius: 13, paddingVertical: 13, paddingHorizontal: 15, fontSize: 15, color: colors.textDark, shadowColor: '#e1457e', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 3 } },
  paChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  paPill: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#f1e7ec', borderRadius: 11, paddingVertical: 7, paddingHorizontal: 11 },
  paPillNear: { borderColor: 'rgba(32, 201, 151,0.45)' },
  paPillOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  paPillTxt: { fontSize: 12.5, fontWeight: '700', color: colors.textDark },
  paAllBtn: { marginTop: 13, backgroundColor: '#fff', borderWidth: 1.5, borderColor: colors.accent, borderRadius: 14, padding: 15, alignItems: 'center' },
  paAllBtnTxt: { color: colors.accent, fontSize: 15, fontWeight: '800' },
  paAuto: { marginTop: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 8, backgroundColor: 'rgba(224, 90, 132,0.07)', borderWidth: 1.5, borderColor: 'rgba(224, 90, 132,0.28)', borderRadius: 13, padding: 12 },
  paAutoTxt: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  paCreate: { marginTop: 4, backgroundColor: colors.accent, borderRadius: 16, padding: 15, alignItems: 'center', shadowColor: '#e1457e', shadowOpacity: 0.32, shadowRadius: 24, shadowOffset: { width: 0, height: 10 } },
  paCreateTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },

  sortRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 2, marginBottom: 10, zIndex: 30 },
  sortLabel: { fontSize: 14, fontWeight: '700', color: colors.textGray },
  sortChip: { flexDirection: 'row', alignItems: 'center', columnGap: 5, backgroundColor: 'rgba(224, 90, 132,0.09)', paddingVertical: 6, paddingHorizontal: 11, borderRadius: 11 },
  sortChipTxt: { fontSize: 12.5, fontWeight: '700', color: colors.accent },
  sortTri: { fontSize: 9, color: colors.accent },
  sortMenu: { position: 'absolute', top: 36, right: 0, backgroundColor: '#fff', borderRadius: 14, padding: 6, minWidth: 158, shadowColor: '#e1457e', shadowOpacity: 0.2, shadowRadius: 32, shadowOffset: { width: 0, height: 12 }, zIndex: 40 },
  sortOpt: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 9, paddingHorizontal: 12, borderRadius: 9 },
  sortOptSel: { backgroundColor: 'rgba(224, 90, 132,0.09)' },
  sortOptTxt: { fontSize: 13.5, fontWeight: '600', color: colors.textDark },
  frow: { flexDirection: 'row', alignItems: 'center', columnGap: 11, backgroundColor: '#fff', borderWidth: 1, borderColor: '#f6eef1', borderRadius: 14, padding: 9, marginBottom: 8 },
  frowAvatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  frowAvatarTxt: { color: '#fff', fontSize: 13, fontWeight: '700' },
  frowN: { fontSize: 14.5, fontWeight: '600', color: colors.textDark },
  frowS: { fontSize: 12, color: colors.textGray, marginTop: 1 },
  frowDist: { color: colors.textGray, fontWeight: '500' },
  frowAdd: { backgroundColor: colors.accent, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 14 },
  frowAddOn: { backgroundColor: '#f1e7ec' },
  frowAddTxt: { color: '#fff', fontSize: 13, fontWeight: '700' },
});
