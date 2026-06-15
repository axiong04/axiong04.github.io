import { useEffect, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, FadeInDown } from 'react-native-reanimated';
import { NotifBell } from '@/components/NotifBell';
import { HeaderAvatar } from '@/components/HeaderAvatar';
import { AnimatedSheet } from '@/components/AnimatedSheet';
import { DateTimeField } from '@/components/DateTimeField';
import { Rise } from '@/components/Rise';
import { usePullRefresh } from '@/lib/hooks/useRefresh';
import { colors, gradForColor } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { SHEET, EASE, D } from '@/theme/easings';
import { PLANS as SEED, SEARCH_FRIENDS, INVITE_PILLS, FRIENDS, GROUPS, isMeP, type MockPlan, type PlanStatus } from '@/data/mock';
import { USE_FIREBASE, makeJoinCode } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { setRsvp as liveSetRsvp, deleteHangout, leaveHangout, createHangout, joinHangoutByCode, updateHangoutNote } from '@/lib/hooks/useHangouts';
import { Timestamp } from '@/lib/firebase';
import { HangoutCountdown } from '@/components/HangoutCountdown';
import { sendPling } from '@/lib/hooks/usePlings';
import { useMe, useMyFriends, useMyHangouts, useUsers } from '@/lib/live';
import { hangoutToPlan, friendsToInvite, type InvitePerson } from '@/lib/adapters';
import { onMockPlans } from '@/lib/feed';
import { heatFromSchedules, SLOT_COUNT, SLOT_LABELS, SLOT_LABELS_LONG } from '@/lib/schedule';
import type { Rsvp } from '@/lib/types';

const shortCode = () => Date.now().toString(36).slice(-4).toUpperCase();

// avatar gradient — brand-invariant (matches auth identity colors), intentionally NOT theme-reactive
const GRAD = ['#ff8a5c', '#9a5cf0'] as const;
const GS = { x: 0, y: 0 };
const GE = { x: 1, y: 1 };
const PA_EMOJIS = ['🍽️', '🎬', '🏀', '📚', '🎉'];
const DAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SLOT_START_H = [6, 9, 12, 15, 18, 21]; // start hour of each 6-slot block (Early…Night)
/* Next concrete Date for a (weekday Mon=0, slot) cell — used when you tap the crew-availability grid. */
function nextDateForCell(day: number, slot: number): Date {
  const now = new Date();
  const curDay = (now.getDay() + 6) % 7;
  const d = new Date(now);
  d.setDate(now.getDate() + ((day - curDay + 7) % 7));
  d.setHours(SLOT_START_H[slot], 0, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 7); // slot already passed → next week
  return d;
}

/* mock-only: resolve quick-add "Who's coming" chips → real people + their schedules, so adding a
   person chip OR a group chip actually feeds the crew-availability calendar (not just `added`). */
const WEEK_BY_INITIALS: Record<string, string[]> = Object.fromEntries(FRIENDS.map((f) => [f.initials, f.week]));
const groupMembers = (name: string): string[] => GROUPS.find((g) => g.name === name)?.members.map((m) => m.i) ?? [];
const PILL_MEMBERS: Record<string, string[]> = {
  'Tyler H.': ['TH'], 'Sarah B.': ['SB'], 'Ethan W.': ['EW'],
  'Lifting Monkeys': groupMembers('Lifting Monkeys'),
  'Study Crew': ['EC', 'AT', 'DF'],
};
/* Duration choices for a new plan (minutes; null = open-ended). 'Custom' swaps in a minutes input. */
const PLAN_DURS: { label: string; mins: number | null }[] = [
  { label: '30 min', mins: 30 }, { label: '1 hr', mins: 60 }, { label: '1.5 hr', mins: 90 },
  { label: '2 hr', mins: 120 }, { label: 'Open', mins: null },
];
/* "Today 7:30 PM" / "Tomorrow 9 PM" / "Fri 7 PM" — picker date → display label */
function fmtWhen(d: Date): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const h = d.getHours(), m = d.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  const time = m > 0 ? `${h12}:${String(m).padStart(2, '0')} ${ampm}` : `${h12} ${ampm}`;
  const dayLbl = day === today ? 'Today' : day === today + 86400_000 ? 'Tomorrow' : names[d.getDay()];
  return `${dayLbl} · ${time}`;
}
type SortMode = 'rec' | 'dist' | 'time';
const SORT_LABEL: Record<SortMode, string> = { rec: 'Recommended', dist: 'Distance', time: 'Time free' };

const countsOf = (p: MockPlan) => ({
  going: (p.people ?? []).filter((x) => x.st === 'going').length,
  maybe: (p.people ?? []).filter((x) => x.st === 'maybe').length,
  other: (p.people ?? []).filter((x) => x.st === 'invited' || x.st === 'cant').length,
});
const userStatusOf = (p: MockPlan): 'host' | 'going' | 'maybe' | 'cant' | 'none' => {
  if (p.mine) return 'host';
  const me = (p.people ?? []).find(isMeP);
  if (!me || me.st === 'invited') return 'none';
  return me.st; // narrowed to Rsvp after the 'invited' guard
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
  // mock-mode: group proposals (GroupsPane) land here too, so Plans mirrors the group event
  useEffect(() => onMockPlans((extra) => {
    if (USE_FIREBASE) return;
    setPlansLocal((ps) => {
      const have = new Set(ps.map((p) => p.id));
      const fresh = extra.filter((p) => !have.has(p.id));
      return fresh.length ? [...fresh, ...ps] : ps;
    });
  }), []);
  const [evId, setEvId] = useState<string | null>(null);
  const [paOpen, setPaOpen] = useState(false);
  const [paInitial, setPaInitial] = useState<{ emoji: string; name: string; place?: string } | null>(null);
  const { refreshing, onRefresh } = usePullRefresh();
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
  const liveHangoutsRaw = useMyHangouts(); // shared root listener — Home reads the same stream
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
  const deletePlan = async (planId: string) => {
    if (USE_FIREBASE) {
      // Await + surface the real error: a swallowed reject left the card on screen while the
      // toast lied "deleted". The live listener is the source of truth — on success it drops
      // the card; on failure we keep the modal open and say why.
      try { await deleteHangout(planId); }
      catch (e: any) { flash("Couldn't delete — " + (e?.message ?? 'try again')); return; }
    } else {
      setPlansLocal((ps) => ps.filter((p) => p.id !== planId));
    }
    setEvId(null); flash('Event deleted');
  };
  // Leave = remove yourself from a hangout you're not hosting.
  const leavePlan = async (planId: string) => {
    if (USE_FIREBASE && uid) {
      try { await leaveHangout(planId, uid); }
      catch (e: any) { flash("Couldn't leave — " + (e?.message ?? 'try again')); return; }
    } else {
      setPlansLocal((ps) => ps.filter((p) => p.id !== planId));
    }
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
  const saveNote = async (planId: string, note: string) => {
    if (USE_FIREBASE) {
      try { await updateHangoutNote(planId, note); }
      catch (e: any) { flash("Couldn't save note — " + (e?.message ?? 'try again')); return; }
    } else {
      setPlansLocal((ps) => ps.map((p) => (p.id === planId ? { ...p, note } : p)));
    }
    flash('Announcement pinned 📌');
  };

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <View style={st.header}>
        <Text style={st.pageTitle}>Plans</Text>
        <View style={st.headerRight}><NotifBell topInset={insets.top} /><HeaderAvatar /></View>
      </View>

      <ScrollView
        contentContainerStyle={st.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        {USE_FIREBASE && (
          <Rise delay={60} style={[st.joinBar, { shadowColor: theme.accent }]}>
            <TextInput style={st.joinInput} placeholder="Join by code" placeholderTextColor={colors.textGray} value={joinCode} onChangeText={setJoinCode} autoCapitalize="characters" maxLength={6} onSubmitEditing={onJoinCode} returnKeyType="go" editable={!joining} />
            <Pressable onPress={onJoinCode} disabled={joining}><View style={[st.joinBtn, { backgroundColor: theme.accent }, joining && { opacity: 0.6 }]}><Text style={st.joinBtnTxt}>Join</Text></View></Pressable>
          </Rise>
        )}

        {hosting.length > 0 && <Text style={[st.sectionLabel, { marginTop: 8 }]}>YOU'RE HOSTING</Text>}
        {hosting.map((p) => <UpCard key={p.id} p={p} onOpen={() => setEvId(p.id)} onDelete={() => deletePlan(p.id)} />)}
        {upcoming.length > 0 && <Text style={st.sectionLabel}>UPCOMING</Text>}
        {upcoming.map((p) => <UpCard key={p.id} p={p} onOpen={() => setEvId(p.id)} onDelete={() => deletePlan(p.id)} onLeave={() => leavePlan(p.id)} />)}
        {plans.length === 0 && <Text style={st.empty}>No upcoming plans yet.{'\n'}Tap + Plan Activity to start one.</Text>}

        <View style={{ height: 180 }} />
      </ScrollView>

      <Rise delay={50} style={[st.fab, { bottom: Math.max(80, 58 + insets.bottom) + 14, backgroundColor: theme.accent, shadowColor: theme.accent }]}>
        <Pressable style={st.fabPress} onPress={() => { setPaInitial(null); setPaOpen(true); }}><Text style={st.fabTxt}>+ Plan Activity</Text></Pressable>
      </Rise>

      <Toast msg={toast} onDone={() => setToast('')} bottom={84 + insets.bottom} />

      <CreatePlanSheet visible={paOpen} onClose={() => setPaOpen(false)} flash={flash} friends={inviteList} mySchedule={me?.schedule} initial={paInitial}
        onCreate={(plan, durationMins) => {
          if (USE_FIREBASE && uid) {
            const members = (plan.people ?? []).filter((p) => p.i !== 'ME').map((p) => p.i); // ids are uids in live
            // invite plings fan out server-side (onHangoutCreated) — no client loop
            createHangout(uid, { emoji: plan.emoji, title: plan.name, place: plan.loc, when: plan.when, startAt: plan.startMs ? Timestamp.fromMillis(plan.startMs) : undefined, durationMins, code: shortCode(), members }).catch(() => {});
          } else {
            setPlansLocal((ps) => [{ ...plan, id: 'p' + Date.now(), code: shortCode() }, ...ps]);
          }
          setPaOpen(false); flash('Plan created 🎉');
        }} />

      <EventModal plan={evPlan} onClose={() => setEvId(null)} onRsvp={setRsvp} onDelete={deletePlan} onLeave={leavePlan} onNudge={nudgePending} onSaveNote={saveNote} flash={flash} topInset={insets.top} />
    </SafeAreaView>
  );
}

/* ---------- Up card ---------- */
function UpCard({ p, onOpen, onDelete, onLeave }: { p: MockPlan; onOpen: () => void; onDelete?: () => void; onLeave?: () => void }) {
  const { theme } = useTheme();
  const c = countsOf(p);
  const status = userStatusOf(p);
  const badge = BADGE[status];
  const faces = p.invited.slice(0, 5);
  const more = p.invited.length - 5;
  const handleLongPress = () => {
    if (p.mine) {
      Alert.alert('Delete event', `Delete "${p.name}"? This can't be undone.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: onDelete },
      ]);
    } else {
      Alert.alert('Leave event', `Leave "${p.name}"? You'll be removed from the guest list.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Leave', style: 'destructive', onPress: onLeave },
      ]);
    }
  };
  return (
    <Pressable style={[st.upCard, { shadowColor: theme.accent }, p.mine && st.upMine]} onPress={onOpen} onLongPress={handleLongPress} delayLongPress={400}>
      <View style={st.upTop}>
        <View style={[st.upIcon, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 23 }}>{p.emoji}</Text></View>
        <View style={st.upHead}>
          <View style={st.upTextcol}>
            <Text style={st.upName}>{p.name}</Text>
            <View style={st.upWhenRow}>
              <Text style={[st.upWhen, { color: theme.accent }]}>{p.when}</Text>
              <HangoutCountdown startMs={p.startMs} durationMins={p.durationMins} style={[st.upCountdown, { color: theme.accent }]} />
            </View>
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
  const me = (p.people ?? []).find(isMeP);
  const myStatus = (me?.st === 'going' || me?.st === 'maybe' || me?.st === 'cant') ? me.st : 'going';
  const list = (p.people ?? []).filter((x) => tab === 'other' ? (x.st === 'invited' || x.st === 'cant') : x.st === tab);

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[st.evModal, { paddingTop: topInset }, s]}>
        <View style={st.evTop}>
          <Pressable style={st.evBack} onPress={onClose}><Ionicons name="chevron-back" size={22} color={colors.textDark} /></Pressable>
        </View>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={st.evScroll} showsVerticalScrollIndicator={false}>
          <View style={[st.evIconLg, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 32 }}>{p.emoji}</Text></View>
          <Text style={st.evTitle}>{p.name}</Text>
          <Text style={[st.evWhen, { color: theme.accent }]}>{p.when}</Text>
          <HangoutCountdown startMs={p.startMs} durationMins={p.durationMins} style={[st.evCountdown, { color: theme.accent }]} />
          <Pressable style={st.evLoc} onPress={() => Linking.openURL('https://maps.google.com/?q=' + encodeURIComponent(p.loc))}>
            <Text>📍</Text><Text style={st.evLocTxt}>{p.loc}</Text>
          </Pressable>

          {/* invite code — every member can share it; tap opens the share sheet */}
          {!!p.code && (
            <Pressable
              style={[st.evCode, { backgroundColor: `rgba(${theme.accentRgb}, 0.07)`, borderColor: `rgba(${theme.accentRgb}, 0.28)` }]}
              onPress={() => Share.share({ message: `Join "${p.name}" on Pling — enter code ${p.code} in the Plans tab 🎉` }).catch(() => {})}
            >
              <Text style={[st.evCodeLbl, { color: theme.accent }]}>INVITE CODE</Text>
              <Text style={[st.evCodeTxt, { color: theme.accent }]}>{p.code}</Text>
              <Ionicons name="share-outline" size={15} color={theme.accent} />
            </Pressable>
          )}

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
              <Animated.View key={`${tab}:${x.i}:${x.name}`} entering={FadeInDown.duration(260).easing(EASE)} style={[st.evRow, isMeP(x) && st.evRowYou, isMeP(x) && { borderColor: `rgba(${theme.accentRgb}, 0.35)`, backgroundColor: `rgba(${theme.accentRgb}, 0.04)` }]}>
                <LinearGradient colors={GRAD} start={GS} end={GE} style={st.evAvatar}><Text style={st.evAvatarTxt}>{x.i}</Text></LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={st.evRowN}>{isMeP(x) ? 'You' : x.name}</Text>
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
        </KeyboardAvoidingView>
      </Animated.View>
    </Modal>
  );
}

/* ---------- Create-plan sheet ---------- */
/* Combined crew-availability calendar in the create-plan sheet. Each cell brightens with the number
   of people free in that 6-slot block; a fully-free slot gets a ★. Tap a cell to set the plan time. */
function AvailHeatmap({ heat, total, onPick }: { heat: number[][]; total: number; onPick: (day: number, slot: number) => void }) {
  return (
    <View>
      <View style={st.ahRow}>
        <View style={st.ahDayCol} />
        {SLOT_LABELS.map((c) => <Text key={c} style={st.ahHead}>{c}</Text>)}
      </View>
      {heat.map((row, r) => (
        <View key={r} style={st.ahRow}>
          <Text style={[st.ahDayCol, st.ahDay]}>{DAYS_SHORT[r]}</Text>
          {row.map((v, c) => {
            // same 3-state palette as the schedule grids: everyone free → green (★), some → yellow, none → gray
            const all = total > 0 && v >= total;
            const bg = all ? colors.free : v === 0 ? '#c4bcc8' : '#FFD24D';
            return (
              <Pressable key={c} style={[st.ahCell, { backgroundColor: bg }]} onPress={() => onPick(r, c)}>
                {all && <Text style={st.ahStar}>★</Text>}
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={st.ahLegend}>
        {([[colors.free, 'All free', true], ['#FFD24D', 'Some', false], ['#c4bcc8', 'None', false]] as const).map(([bg, l, star]) => (
          <View key={l} style={st.ahLeg}>
            <View style={[st.ahSw, { backgroundColor: bg }]}>{star && <Text style={st.ahSwStar}>★</Text>}</View>
            <Text style={st.ahLegTxt}>{l}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function CreatePlanSheet({ visible, onClose, onCreate, flash, friends, mySchedule, initial }: { visible: boolean; onClose: () => void; onCreate: (p: MockPlan, durationMins: number | null) => void; flash: (m: string) => void; friends: InvitePerson[]; mySchedule?: string[]; initial?: { emoji: string; name: string; place?: string } | null }) {
  const { theme } = useTheme();
  const [emoji, setEmoji] = useState('🍽️');
  const [name, setName] = useState('');
  const [where, setWhere] = useState('');
  const [when, setWhen] = useState('');                       // display label ("Today · 7:30 PM" / auto-chosen window)
  const [whenDate, setWhenDate] = useState<Date>(new Date()); // picker state behind the label
  const [durMins, setDurMins] = useState<number | null>(60);
  const [durCustom, setDurCustom] = useState(false);          // 'Custom' selected → minutes input
  const [durCustomTxt, setDurCustomTxt] = useState('');
  const [pills, setPills] = useState<Set<string>>(new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortMode>('rec');
  const [sortOpen, setSortOpen] = useState(false);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [checking, setChecking] = useState(false);
  // reset on open; an Activity Idea pre-fills the emoji + title + place
  useEffect(() => {
    if (visible) {
      setEmoji(initial?.emoji ?? '🍽️'); setName(initial?.name ?? ''); setWhere(initial?.place ?? ''); setWhen('');
      const d = new Date(); d.setHours(d.getHours() + 1, 0, 0, 0); setWhenDate(d);
      setDurMins(60); setDurCustom(false); setDurCustomTxt('');
      setPills(new Set()); setSearchOpen(false); setQ(''); setAdded(new Set());
    }
  }, [visible, initial]);

  // picker change → also refresh the display label (custom time wins over auto-choose)
  const pickWhen = (d: Date) => { setWhenDate(d); setWhen(fmtWhen(d)); };
  const effectiveDur = (): number | null => {
    if (!durCustom) return durMins;
    const n = parseInt(durCustomTxt, 10);
    return Number.isFinite(n) && n > 0 ? Math.min(n, 24 * 60) : null;
  };

  const rows = useMemo(() => [...friends].sort((a, b) => sort === 'dist' ? a.dist - b.dist : sort === 'time' ? a.freeMins - b.freeMins : a.rec - b.rec).filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase())), [q, sort, friends]);

  // Combined availability of you + EVERYONE invited — from the friend search (`added`) AND the
  // quick-add people/group chips (`pills`). Deduped by person so a friend in a group isn't double
  // counted. Recomputed as the selection changes → drives the calendar grid + auto-choose.
  const crew = useMemo(() => {
    const people = new Map<string, string[] | undefined>(); // person key → weekly schedule
    for (const f of friends) if (added.has(f.id)) people.set(f.initials ?? f.id, f.schedule ?? WEEK_BY_INITIALS[f.initials]);
    for (const label of pills) for (const ini of PILL_MEMBERS[label] ?? []) if (!people.has(ini)) people.set(ini, WEEK_BY_INITIALS[ini]);
    return { heat: heatFromSchedules([mySchedule, ...people.values()]), total: people.size + 1 };
  }, [friends, added, pills, mySchedule]);

  // everyone invited (search-added + quick-add people/group chips), deduped → the created plan's roster
  const invitees = useMemo(() => {
    const set = new Set<string>(added);
    for (const label of pills) for (const ini of PILL_MEMBERS[label] ?? []) set.add(ini);
    return [...set];
  }, [added, pills]);

  // Auto-choose best time = the fullest slot in the crew heat.
  const autoTime = () => {
    setChecking(true);
    setTimeout(() => {
      let best = { d: 0, s: 0, n: -1 };
      for (let d = 0; d < 7; d++) for (let s = 0; s < SLOT_COUNT; s++) if (crew.heat[d][s] > best.n) best = { d, s, n: crew.heat[d][s] };
      pickWhen(nextDateForCell(best.d, best.s));
      setChecking(false);
      flash(crew.total > 1 ? `Best window for your crew · ${DAYS_SHORT[best.d]} ${SLOT_LABELS_LONG[best.s]} ✨` : `You're free ${DAYS_SHORT[best.d]} ${SLOT_LABELS_LONG[best.s]} ✨`);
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
            {rows.length === 0 && <Text style={st.empty}>{USE_FIREBASE ? 'No friends yet — add some on the Circles tab' : 'No friends match'}</Text>}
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
        <Text style={st.paLabel}>WHEN'S EVERYONE FREE?</Text>
        <Text style={st.crewHint}>{crew.total === 1 ? 'Your week — add people below to combine schedules' : `${crew.total} people · tap a slot to set it`}</Text>
        <AvailHeatmap heat={crew.heat} total={crew.total} onPick={(d, s) => pickWhen(nextDateForCell(d, s))} />
      </View>

      <View style={st.paGroup}>
        <Text style={st.paLabel}>WHEN?</Text>
        {/* custom date + time pickers — selection becomes the plan's "when" label */}
        <View style={st.paWhenRow}>
          <View style={{ flex: 1 }}><DateTimeField mode="date" value={whenDate} onChange={pickWhen} minimumDate={new Date()} /></View>
          <View style={{ flex: 1 }}><DateTimeField mode="time" value={whenDate} onChange={pickWhen} /></View>
        </View>
        {!!when && <Text style={[st.paWhenLbl, { color: theme.accent }]}>{when}</Text>}
        <Pressable style={[st.paAuto, { backgroundColor: `rgba(${theme.accentRgb}, 0.07)`, borderColor: `rgba(${theme.accentRgb}, 0.28)` }]} onPress={autoTime}><Text style={{ fontSize: 16 }}>⚡</Text><Text style={[st.paAutoTxt, { color: theme.accent }]}>{checking ? 'Checking schedules…' : 'Auto-choose best time'}</Text></Pressable>
      </View>

      <View style={st.paGroup}>
        <Text style={st.paLabel}>HOW LONG?</Text>
        <View style={st.paChips}>
          {PLAN_DURS.map((d) => {
            const on = !durCustom && durMins === d.mins;
            return (
              <Pressable key={d.label} style={[st.paPill, on && st.paPillOn, on && { backgroundColor: theme.accent, borderColor: theme.accent }]} onPress={() => { setDurCustom(false); setDurMins(d.mins); }}>
                <Text style={[st.paPillTxt, on && { color: '#fff' }]}>{d.label}</Text>
              </Pressable>
            );
          })}
          <Pressable style={[st.paPill, durCustom && st.paPillOn, durCustom && { backgroundColor: theme.accent, borderColor: theme.accent }]} onPress={() => setDurCustom(true)}>
            <Text style={[st.paPillTxt, durCustom && { color: '#fff' }]}>Custom</Text>
          </Pressable>
        </View>
        {durCustom && (
          <TextInput
            style={[st.paInput, { marginTop: 10, shadowColor: theme.accent }]} placeholder="Minutes (e.g. 75)" placeholderTextColor={colors.textGray}
            keyboardType="number-pad" value={durCustomTxt} onChangeText={setDurCustomTxt} maxLength={4}
          />
        )}
      </View>

      <Pressable style={[st.paCreate, { backgroundColor: theme.accent, shadowColor: theme.accent }]} onPress={() => onCreate({ id: '', emoji, name: name.trim() || 'New plan', when: when.trim() || fmtWhen(whenDate), loc: where.trim() || 'TBD', invited: ['ME', ...invitees], going: 1, maybe: 0, mine: true, day: 0, startMs: whenDate.getTime(), durationMins: effectiveDur(), people: [{ i: 'ME', name: 'You', st: 'going', circle: 'Host' }, ...invitees.map((i) => ({ i, name: i, st: 'invited' as const, circle: '' }))] }, effectiveDur())}>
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

  upCard: { backgroundColor: '#fff', borderRadius: 22, padding: 16, marginBottom: 12, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 } },
  upMine: { borderWidth: 1.5, borderColor: 'rgba(32, 201, 151,0.35)' },
  upTop: { flexDirection: 'row', alignItems: 'center', columnGap: 13 },
  upIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: 'rgba(224, 90, 132,0.1)', alignItems: 'center', justifyContent: 'center' },
  upHead: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', columnGap: 10 },
  upTextcol: { flex: 1, minWidth: 0 },
  upName: { fontSize: 16.5, fontWeight: '700', color: colors.textDark },
  upWhen: { fontSize: 13, fontWeight: '600', color: colors.accent, marginTop: 2 },
  upWhenRow: { flexDirection: 'row', alignItems: 'center', columnGap: 8, flexWrap: 'wrap' },
  upCountdown: { fontSize: 12, fontWeight: '700', opacity: 0.78, marginTop: 2 },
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

  fab: { position: 'absolute', left: 22, right: 22, backgroundColor: colors.accent, borderRadius: 18, shadowColor: '#e1457e', shadowOpacity: 0.5, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  fabPress: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', paddingVertical: 16, borderRadius: 18 },
  fabTxt: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  toast: { position: 'absolute', left: '50%', backgroundColor: colors.textDark, paddingVertical: 11, paddingHorizontal: 18, borderRadius: 14, maxWidth: '80%', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 30, shadowOffset: { width: 0, height: 10 } },
  toastTxt: { color: '#fff', fontSize: 13, fontWeight: '600', textAlign: 'center' },

  evModal: { ...StyleSheet.absoluteFillObject, backgroundColor: '#fff' },
  evTop: { paddingTop: 8, paddingHorizontal: 22, paddingBottom: 4 },
  evBack: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#f8f0f3', alignItems: 'center', justifyContent: 'center' },
  evScroll: { paddingTop: 8, paddingHorizontal: 22, paddingBottom: 30 },
  evIconLg: { width: 64, height: 64, borderRadius: 20, backgroundColor: 'rgba(224, 90, 132,0.1)', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  evTitle: { fontSize: 27, fontWeight: '800', color: colors.textDark, letterSpacing: -0.6, lineHeight: 30 },
  evWhen: { fontSize: 15, fontWeight: '700', color: colors.accent, marginTop: 7 },
  evCountdown: { fontSize: 13, fontWeight: '700', opacity: 0.8, marginTop: 3 },
  evLoc: { flexDirection: 'row', alignItems: 'center', columnGap: 5, marginTop: 4 },
  evLocTxt: { fontSize: 14, fontWeight: '600', color: colors.textGray, textDecorationLine: 'underline' },
  evCode: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', columnGap: 8, marginTop: 12, borderWidth: 1.5, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 },
  evCodeLbl: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 },
  evCodeTxt: { fontSize: 14, fontWeight: '800', letterSpacing: 1.5 },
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
  paWhenRow: { flexDirection: 'row', columnGap: 10 },
  paWhenLbl: { fontSize: 13, fontWeight: '700', marginTop: 9, marginLeft: 4 },
  // crew-availability calendar
  crewHint: { fontSize: 12, color: colors.textGray, marginTop: -3, marginBottom: 11, marginHorizontal: 2 },
  ahRow: { flexDirection: 'row', alignItems: 'center', columnGap: 5, marginBottom: 5 },
  ahDayCol: { width: 30 },
  ahHead: { flex: 1, fontSize: 8.5, fontWeight: '700', color: colors.textGray, textAlign: 'center', letterSpacing: 0.2 },
  ahDay: { fontSize: 11, fontWeight: '700', color: colors.textDark },
  ahCell: { flex: 1, height: 26, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  ahStar: { color: '#fff', fontSize: 11, fontWeight: '800' },
  ahLegend: { flexDirection: 'row', justifyContent: 'center', columnGap: 14, marginTop: 10 },
  ahLeg: { flexDirection: 'row', alignItems: 'center', columnGap: 6 },
  ahSw: { width: 14, height: 14, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  ahSwStar: { color: '#fff', fontSize: 8, fontWeight: '800' },
  ahLegTxt: { fontSize: 11.5, fontWeight: '600', color: colors.textGray },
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
