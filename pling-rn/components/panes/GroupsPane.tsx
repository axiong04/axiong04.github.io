import { useEffect, useMemo, useState } from 'react';
import { Alert, Dimensions, Modal, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AnimatedSheet } from '@/components/AnimatedSheet';
import { Rise } from '@/components/Rise';
import { EmptyState } from '@/components/ui';
import { colors } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { SHEET, D } from '@/theme/easings';
import { GROUPS as SEED, GROUP_DIR, NAMES, type MockGroup, type MockEvent } from '@/data/mock';
import { USE_FIREBASE } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { useGroupEvents, createGroup, proposeEvent, setEventRsvp, leaveGroup, joinGroupByCode } from '@/lib/hooks/useGroups';
import { createHangout, setRsvp as setHangoutRsvp } from '@/lib/hooks/useHangouts';
import { pushMockPlan, pushMockNotif } from '@/lib/feed';
import { useMe, useMyFriends, useMyGroups, useUsers } from '@/lib/live';
import { groupToMock, eventToMock, friendsToInvite, type InvitePerson } from '@/lib/adapters';
import { SLOT_LABELS, SLOT_LABELS_LONG, SLOT_COUNT } from '@/lib/schedule';
import { usePullRefresh } from '@/lib/hooks/useRefresh';
import type { Rsvp } from '@/lib/types';

const SCREEN_W = Dimensions.get('window').width;
// avatar gradient — brand-invariant (matches auth identity colors), intentionally NOT theme-reactive
const GRAD = ['#ff8a5c', '#9a5cf0'] as const;
const GS = { x: 0, y: 0 };
const GE = { x: 1, y: 1 };
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const COLS = SLOT_LABELS;
const COLS_LONG = SLOT_LABELS_LONG;
const PE_EMOJIS = ['🏀', '☕', '🍜', '📚', '🎮', '🎬'];
const firstName = (i: string) => (NAMES[i] ? NAMES[i].split(' ')[0] : i);

/* Groups pane — rendered inside the Circles tab (header + segment live in circles.tsx). */
export function GroupsPane() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { uid } = useAuth();
  const [groupsLocal, setGroupsLocal] = useState<MockGroup[]>(() => SEED.map((g) => ({ ...g, members: [...g.members], events: g.events.map((e) => ({ ...e })) })));
  const [curId, setCurId] = useState<string | null>(null);
  const [cgOpen, setCgOpen] = useState(false);
  const [peOpen, setPeOpen] = useState(false);
  const { refreshing, onRefresh } = usePullRefresh();
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [toast, setToast] = useState('');
  let nextId = 100;

  // Live groups when USE_FIREBASE, else mock. Members resolved via useUsers; the open
  // group's events are streamed from its subcollection. When "Fake dev data" is OFF, hide all
  // seeded demo_* friends and groups.
  const { me } = useMe();
  const noDemo = <T extends { uid?: string; id?: string }>(arr: T[]) =>
    me?.devData ? arr : arr.filter((x) => !(x.uid ?? x.id ?? '').startsWith('demo_'));
  const friends = noDemo(useMyFriends());
  // live friends as invite rows (uid-keyed); mock falls back to the demo directory
  const inviteList: InvitePerson[] = useMemo(
    () => USE_FIREBASE
      ? friendsToInvite(friends)
      : GROUP_DIR.map((f) => ({ id: f.i, name: f.n, initials: f.i, sub: 'offline', free: false, dist: 0, freeMins: 9999, rec: 1 })),
    [friends],
  );
  const liveGroups = noDemo(useMyGroups()); // shared root listener, background-paused
  const memberUids = useMemo(() => [...new Set(liveGroups.flatMap((g) => g.members))], [liveGroups]);
  const users = useUsers(USE_FIREBASE ? memberUids : []);
  const liveEvents = useGroupEvents(USE_FIREBASE ? curId : null);
  const groups = USE_FIREBASE && uid
    ? liveGroups.map((g) => groupToMock(g, users, g.id === curId ? liveEvents.map((e) => eventToMock(e, users, uid)) : []))
    : groupsLocal;

  const cur = groups.find((g) => g.id === curId) ?? null;

  const rsvp = (eventId: string, choice: Rsvp) => {
    if (USE_FIREBASE && uid && curId) {
      setEventRsvp(curId, eventId, uid, choice).catch(() => {});
      // mirror to the linked hangout doc so the Plans/Home copy shows the same answer
      const hid = cur?.events.find((e) => e.id === eventId)?.hangoutId;
      if (hid) setHangoutRsvp(hid, uid, choice).catch(() => {});
    } else {
      setGroupsLocal((gs) => gs.map((g) => g.id !== curId ? g : { ...g, events: g.events.map((e) => e.id === eventId ? { ...e, me: e.me === choice ? null : choice } : e) }));
    }
  };

  // Leave the open group: remove yourself (live) / drop the group locally (mock). Closes workspace.
  const onLeaveGroup = () => {
    if (!curId) return;
    const gid = curId;
    if (USE_FIREBASE && uid) leaveGroup(gid, uid).catch((e: any) => setToast("Couldn't leave — " + (e?.message ?? 'try again')));
    else setGroupsLocal((gs) => gs.filter((g) => g.id !== gid));
    setCurId(null);
    setToast('Left the group');
  };

  const onJoinCode = async () => {
    const c = joinCode.trim().toUpperCase();
    if (!c || joining) return;
    setJoining(true);
    try { const r = await joinGroupByCode(c); setJoinCode(''); setToast(`Joined ${r.name || 'group'} 🎉`); }
    catch (e: any) { setToast(e?.message ?? 'Could not join'); }
    setJoining(false);
  };

  return (
    <View style={st.screen}>
      <ScrollView
        contentContainerStyle={st.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        {USE_FIREBASE && (
          <Rise delay={40} style={[st.joinBar, { shadowColor: theme.accent }]}>
            <TextInput style={st.joinInput} placeholder="Join group by code" placeholderTextColor={colors.textGray} value={joinCode} onChangeText={setJoinCode} autoCapitalize="characters" maxLength={6} onSubmitEditing={onJoinCode} returnKeyType="go" editable={!joining} />
            <Pressable onPress={onJoinCode} disabled={joining}><View style={[st.joinBtn, { backgroundColor: theme.accent }, joining && { opacity: 0.6 }]}><Text style={st.joinBtnTxt}>Join</Text></View></Pressable>
          </Rise>
        )}
        <Rise delay={50}><Text style={[st.sectionLabel, { marginTop: 8 }]}>YOUR GROUPS</Text></Rise>
        {groups.map((g, idx) => {
          const active = g.members.filter((m) => m.s === 'free').length;
          const faces = g.members.map((m) => m.i).slice(0, 4);
          const more = g.members.length - 4;
          return (
            <Rise key={g.id} delay={120 + idx * 40} style={[st.card, { shadowColor: theme.accent }]}>
              <Pressable onPress={() => setCurId(g.id)}>
                <View style={st.gcTop}>
                  <View style={[st.gcIcon, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 23 }}>{g.emoji}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={st.gcName}>{g.name}</Text>
                    <Text style={st.gcMeta}>{g.members.length} members</Text>
                  </View>
                  <View style={[st.gcActive, active === 0 && st.gcIdle]}>
                    <View style={[st.blip, active === 0 && { backgroundColor: colors.offline }]} />
                    <Text style={[st.gcActiveTxt, active === 0 && { color: colors.textGray }]}>{active > 0 ? `${active} active now` : 'Idle'}</Text>
                  </View>
                </View>
                <View style={st.gcBottom}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {faces.map((i, k) => (
                      <LinearGradient key={i + k} colors={GRAD} start={GS} end={GE} style={[st.face, k > 0 && { marginLeft: -8 }]}><Text style={st.faceTxt}>{i}</Text></LinearGradient>
                    ))}
                    {more > 0 && <View style={[st.faceMore, { marginLeft: -8 }]}><Text style={st.faceMoreTxt}>+{more}</Text></View>}
                  </View>
                  <Text style={st.gcChev}>›</Text>
                </View>
              </Pressable>
            </Rise>
          );
        })}
        {groups.length === 0 && (
          <Rise delay={120}>
            <EmptyState emoji="✨" title="No circles yet" sub="You're not part of any circles. Tap + Create a Group below to start one with your friends." />
          </Rise>
        )}
        <View style={{ height: 180 }} />
      </ScrollView>

      <Pressable style={[st.fab, { bottom: Math.max(80, 58 + insets.bottom) + 14, backgroundColor: theme.accent, shadowColor: theme.accent }]} onPress={() => setCgOpen(true)}><Text style={st.fabTxt}>+ Create a Group</Text></Pressable>

      <PaneToast msg={toast} onDone={() => setToast('')} bottom={84 + insets.bottom} />

      <Workspace group={cur} onClose={() => setCurId(null)} onPropose={() => setPeOpen(true)} onRsvp={rsvp} onLeave={onLeaveGroup} insetsTop={insets.top} />

      {/* create group */}
      <CreateGroupSheet visible={cgOpen} onClose={() => setCgOpen(false)} friends={inviteList} onCreate={(name, pickedIds) => {
        if (USE_FIREBASE && uid) {
          createGroup(name || 'New Group', '✨', [uid, ...pickedIds]).catch(() => {});
        } else {
          const id = 'g' + (nextId++);
          const picks = inviteList.filter((p) => pickedIds.includes(p.id));
          // include yourself — the creator is always a member (matches the live path's [uid, ...picked])
          setGroupsLocal((gs) => [...gs, { id, name: name || 'New Group', emoji: '✨', members: [{ i: 'ME', n: 'You', s: 'free' as const, st: "That's you" }, ...picks.map((p) => ({ i: p.initials, n: p.name, s: 'offline' as const, st: 'no status yet' }))], best: '✨ Sync calendars to see best times', heat: Array.from({ length: 7 }, () => Array.from({ length: SLOT_COUNT }, () => 0)), events: [] }]);
        }
        setCgOpen(false);
      }} />

      {/* propose event — fans out to every member: group workspace (event doc),
          their Plans screen (hangout w/ all members), and their bell (Join pling). */}
      <ProposeSheet visible={peOpen} group={cur} onClose={() => setPeOpen(false)} onCreate={(ev) => {
        if (USE_FIREBASE && uid && curId) {
          const gid = curId;
          const g = liveGroups.find((x) => x.id === gid);
          const others = (g?.members ?? []).filter((m) => m !== uid);
          const code = Date.now().toString(36).slice(-4).toUpperCase();
          // Chained, single source of truth: hangout FIRST (Plans/Home copy), then the group
          // event linked to it via hangoutId (RSVPs mirror through rsvp() above). Member invite
          // plings fan out server-side (onHangoutCreated) — same path as Plans.
          createHangout(uid, { emoji: ev.emoji, title: ev.title, place: ev.place, when: ev.time, durationMins: null, code, members: others, groupName: g?.name })
            .then((ref) => {
              proposeEvent(gid, { emoji: ev.emoji, title: ev.title, place: ev.place, when: ev.time, rsvps: { [uid]: 'going' }, hangoutId: ref.id }).catch(() => {});
            })
            .catch(() => {});
        } else {
          setGroupsLocal((gs) => gs.map((g) => g.id !== curId ? g : { ...g, events: [{ ...ev, id: 'e' + (nextId++) }, ...g.events] }));
          // mock: surface the proposal on Plans + the bell (single-user demo)
          const g = groupsLocal.find((x) => x.id === curId);
          const members = (g?.members ?? []).map((m) => m.i);
          pushMockPlan({
            id: 'gp' + Date.now(), emoji: ev.emoji, name: ev.title, when: ev.time, loc: ev.place,
            invited: ['ME', ...members], going: 1, maybe: 0, mine: true, day: 0,
            people: [{ i: 'ME', name: 'You', st: 'going', circle: 'Host' }, ...(g?.members ?? []).map((m) => ({ i: m.i, name: m.n, st: 'invited' as const, circle: g?.name ?? 'Group' }))],
          });
          pushMockNotif({ e: ev.emoji, t: `You proposed ${ev.title} · ${g?.name ?? 'your group'} — invites sent to ${members.length} members`, m: 'just now', a: '' });
        }
        setPeOpen(false);
      }} />
    </View>
  );
}

/* ---------- toast (same treatment as the Plans-tab toast) ---------- */
function PaneToast({ msg, onDone, bottom }: { msg: string; onDone: () => void; bottom: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (!msg) return;
    p.value = withTiming(1, { duration: D.toast, easing: SHEET });
    const t = setTimeout(() => { p.value = withTiming(0, { duration: D.toast, easing: SHEET }, (f) => f && runOnJS(onDone)()); }, D.toastVisible);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msg]);
  const s = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateX: '-50%' as any }, { translateY: 16 * (1 - p.value) }] }));
  if (!msg) return null;
  return <Animated.View pointerEvents="none" style={[st.toast, { bottom }, s]}><Text style={st.toastTxt}>{msg}</Text></Animated.View>;
}

/* ---------- Workspace (slide-over, translateX 340ms) ---------- */
function Workspace({ group, onClose, onPropose, onRsvp, onLeave, insetsTop }: { group: MockGroup | null; onClose: () => void; onPropose: () => void; onRsvp: (id: string, c: 'going' | 'maybe' | 'cant') => void; onLeave: () => void; insetsTop: number }) {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(!!group);
  const [disp, setDisp] = useState<MockGroup | null>(group);
  const x = useSharedValue(SCREEN_W);
  useEffect(() => { if (group) setDisp(group); }, [group]);
  useEffect(() => {
    if (group) { setMounted(true); x.value = withTiming(0, { duration: 340, easing: SHEET }); }
    else if (mounted) { x.value = withTiming(SCREEN_W, { duration: 340, easing: SHEET }, (f) => f && runOnJS(setMounted)(false)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group]);
  const s = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  if (!mounted || !disp) return null;
  const g = disp;
  const freeNow = g.members.filter((m) => m.s === 'free').length;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[st.ws, { paddingTop: insetsTop }, s]}>
        <View style={st.wsHeader}>
          <Pressable style={[st.wsBack, { shadowColor: theme.accent }]} onPress={onClose}><Ionicons name="chevron-back" size={20} color={theme.accent} /></Pressable>
          <View><Text style={st.wsTitle}>{g.name}</Text><Text style={st.wsSub}>{g.members.length} members · {freeNow} free now</Text></View>
        </View>
        <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
          {/* invite code — any member can share it; tap opens the share sheet */}
          {!!g.code && (
            <Pressable
              style={[st.wsCode, { backgroundColor: `rgba(${theme.accentRgb}, 0.07)`, borderColor: `rgba(${theme.accentRgb}, 0.28)` }]}
              onPress={() => Share.share({ message: `Join "${g.name}" on Pling — enter code ${g.code} in the Circles tab 🎉` }).catch(() => {})}
            >
              <Text style={[st.wsCodeLbl, { color: theme.accent }]}>INVITE CODE</Text>
              <Text style={[st.wsCodeTxt, { color: theme.accent }]}>{g.code}</Text>
              <Ionicons name="share-outline" size={15} color={theme.accent} />
            </Pressable>
          )}
          <Text style={[st.sectionLabel, { marginTop: 8 }]}>MEMBERS</Text>
          {g.members.map((m) => (
            <View key={m.i} style={[st.gmRow, { shadowColor: theme.accent }]}>
              <LinearGradient colors={GRAD} start={GS} end={GE} style={st.avatar}><Text style={st.avatarTxt}>{m.i}</Text></LinearGradient>
              <View style={{ flex: 1 }}><Text style={st.gmName}>{m.n}</Text><Text style={[st.gmSub, m.s === 'free' && { color: colors.free, fontWeight: '600' }]}>{m.st}</Text></View>
              <View style={[st.fdot, { backgroundColor: m.s === 'free' ? colors.free : m.s === 'busy' ? colors.busy : colors.offline }]} />
            </View>
          ))}

          <Text style={st.sectionLabel}>BEST TIMES TO MEET</Text>
          <View style={[st.hmCard, { shadowColor: theme.accent }]}>
            <Text style={[st.hmBest, { color: theme.accent }]}>{g.best}</Text>
            <Heatmap heat={g.heat} total={g.members.length} />
            <View style={st.hmLegend}>
              {[['#fbeef1', 'None'], [`rgba(${theme.accentRgb}, 0.42)`, 'Some'], [`rgba(${theme.accentRgb}, 0.95)`, '★ Everyone']].map(([bg, l]) => (
                <View key={l} style={st.hmLeg}><View style={[st.hmSw, { backgroundColor: bg }]} /><Text style={st.hmLegTxt}>{l}</Text></View>
              ))}
            </View>
          </View>

          <Text style={st.sectionLabel}>EVENTS</Text>
          {g.events.length === 0 ? <Text style={st.emptyEv}>No events yet — propose one</Text>
            : g.events.map((e) => <EventCard key={e.id} e={e} onRsvp={onRsvp} />)}

          <Pressable style={st.wsLeave} onPress={() => Alert.alert('Leave group', `Leave "${g.name}"? You'll stop seeing its events and best times.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: onLeave }])}>
            <Text style={st.wsLeaveTxt}>Leave group</Text>
          </Pressable>
          <View style={{ height: 130 }} />
        </ScrollView>
        {/* floating propose button — matches the Create-a-Group / Start-a-hangout FABs */}
        <Pressable style={[st.wsFab, { backgroundColor: theme.accent, shadowColor: theme.accent }]} onPress={onPropose}>
          <Text style={st.fabTxt}>+ Propose Group Event</Text>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

function Heatmap({ heat, total }: { heat: number[][]; total: number }) {
  const { theme } = useTheme();
  return (
    <View>
      <View style={st.hmRow}>
        <View style={st.hmDayCol} />
        {COLS.map((c) => <Text key={c} style={st.hmHead}>{c}</Text>)}
      </View>
      {heat.map((row, r) => (
        <View key={r} style={st.hmRow}>
          <Text style={[st.hmDayCol, st.hmDay]}>{DAYS[r]}</Text>
          {row.map((v, c) => {
            const all = v >= total && total > 0;
            const bg = v === 0 ? '#fbeef1' : all ? `rgba(${theme.accentRgb}, 0.95)` : `rgba(${theme.accentRgb}, 0.42)`;
            return <View key={c} style={[st.hmCell, { backgroundColor: bg }, all && st.hmAll, all && { borderColor: `rgba(${theme.accentRgb}, 0.25)` }]}>{all && <Text style={st.hmStar}>★</Text>}</View>;
          })}
        </View>
      ))}
    </View>
  );
}

function EventCard({ e, onRsvp }: { e: MockEvent; onRsvp: (id: string, c: 'going' | 'maybe' | 'cant') => void }) {
  const { theme } = useTheme();
  const going = e.going.length + (e.me === 'going' ? 1 : 0);
  const maybe = e.maybe.length + (e.me === 'maybe' ? 1 : 0);
  const cant = e.cant.length + (e.me === 'cant' ? 1 : 0);
  const names = (arr: string[], mine: boolean) => { const l = arr.map(firstName); if (mine) l.push('You'); return l.length ? l.join(', ') : '—'; };
  return (
    <View style={[st.evCard, { shadowColor: theme.accent }]}>
      <View style={st.evTop}>
        <View style={[st.evIcon, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 22 }}>{e.emoji}</Text></View>
        <View style={{ flex: 1 }}><Text style={st.evTitle}>{e.title}</Text><Text style={st.evMeta}>📍 {e.place} · 🕑 {e.time}</Text></View>
      </View>
      <Text style={st.evRoster}><Text style={{ color: colors.free }}>{going} going</Text> · <Text style={{ color: '#c98a00' }}>{maybe} maybe</Text> · <Text style={{ color: colors.textGray }}>{cant} can't</Text></Text>
      <View style={st.rsvp}>
        {(['going', 'maybe', 'cant'] as const).map((c) => {
          const sel = e.me === c;
          const base = c === 'going' ? st.rsvpGoing : sel ? (c === 'maybe' ? st.rsvpMaybeSel : st.rsvpCantSel) : null;
          const txtC = c === 'going' ? '#fff' : sel ? (c === 'maybe' ? '#5b4b00' : '#fff') : colors.textGray;
          return (
            <Pressable key={c} style={[st.rsvpBtn, base, c === 'going' && { backgroundColor: theme.accent, borderColor: theme.accent }, c === 'going' && sel && st.rsvpGoingSel, c === 'going' && sel && { borderColor: `rgba(${theme.accentRgb}, 0.5)` }]} onPress={() => onRsvp(e.id, c)}>
              <Text style={[st.rsvpTxt, { color: txtC }]}>{c === 'going' ? 'Going' : c === 'maybe' ? 'Maybe' : "Can't"}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={st.evNames}>
        {([['go', 'Going', names(e.going, e.me === 'going')], ['mb', 'Maybe', names(e.maybe, e.me === 'maybe')], ['no', "Can't", names(e.cant, e.me === 'cant')]] as const).map(([cls, label, txt]) => (
          <View key={cls} style={st.evnRow}>
            <Text style={[st.evnTag, cls === 'go' ? st.evnGo : cls === 'mb' ? st.evnMb : st.evnNo]}>{label}</Text>
            <Text style={[st.evnList, txt === '—' && { color: colors.textGray, fontWeight: '400' }]}>{txt}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/* ---------- Create-group sheet ---------- */
function CreateGroupSheet({ visible, onClose, onCreate, friends }: { visible: boolean; onClose: () => void; onCreate: (name: string, pickedIds: string[]) => void; friends: InvitePerson[] }) {
  const { theme } = useTheme();
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  useEffect(() => { if (visible) { setName(''); setQ(''); setPicked(new Set()); } }, [visible]);
  const list = friends.filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <AnimatedSheet visible={visible} onClose={onClose}>
      <Text style={st.sheetTitle}>Create a group</Text>
      <Text style={st.sheetLabel}>GROUP NAME</Text>
      <TextInput style={[st.cgInput, { shadowColor: theme.accent }]} placeholder="e.g. The Cool Club" placeholderTextColor={colors.textGray} value={name} onChangeText={setName} />
      <Text style={st.sheetLabel}>ADD FRIENDS</Text>
      <TextInput style={[st.cgInput, { marginBottom: 10, shadowColor: theme.accent }]} placeholder="🔍  Search by name or number" placeholderTextColor={colors.textGray} value={q} onChangeText={setQ} />
      {list.length === 0 && <Text style={st.emptyEv}>{USE_FIREBASE ? 'No friends yet — add some on the Circles tab' : 'No friends match'}</Text>}
      {list.map((f) => {
        const on = picked.has(f.id);
        return (
          <View key={f.id} style={[st.cgFrow, { shadowColor: theme.accent }]}>
            <LinearGradient colors={GRAD} start={GS} end={GE} style={st.cgAvatar}><Text style={st.cgAvatarTxt}>{f.initials}</Text></LinearGradient>
            <Text style={st.cgNm}>{f.name}</Text>
            <Pressable style={[st.cgAdd, { backgroundColor: theme.accent }, on && st.cgAdded]} onPress={() => setPicked((s) => { const n = new Set(s); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n; })}>
              <Text style={[st.cgAddTxt, on && { color: colors.free }]}>{on ? 'Added ✓' : 'Add'}</Text>
            </Pressable>
          </View>
        );
      })}
      <Pressable onPress={() => onCreate(name.trim(), [...picked])}>
        <LinearGradient colors={GRAD} start={GS} end={GE} style={st.sheetCta}><Text style={st.sheetCtaTxt}>Create group</Text></LinearGradient>
      </Pressable>
      <View style={{ height: 10 }} />
    </AnimatedSheet>
  );
}

/* ---------- Propose-event sheet ---------- */
function ProposeSheet({ visible, group, onClose, onCreate }: { visible: boolean; group: MockGroup | null; onClose: () => void; onCreate: (ev: MockEvent) => void }) {
  const { theme } = useTheme();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🏀');
  const [loc, setLoc] = useState('');
  const [time, setTime] = useState('');
  const [gridW, setGridW] = useState(0); // measured row width → exact 3-col chips
  useEffect(() => { if (visible) { setName(''); setEmoji('🏀'); setLoc(''); setTime(''); } }, [visible]);
  const chipW = gridW > 0 ? (gridW - 16) / 3 : 0; // 2 gaps of 8px between 3 columns
  // Best available blocks ranked by how many members are free (no "everyone free" guarantee —
  // schedules are often incomplete). Top 6 by headcount.
  const ranked: { label: string; n: number }[] = [];
  if (group) for (let r = 0; r < 7; r++) for (let c = 0; c < SLOT_COUNT; c++) if ((group.heat?.[r]?.[c] ?? 0) > 0) ranked.push({ label: `${DAYS[r]} ${COLS_LONG[c]}`, n: group.heat![r][c] });
  ranked.sort((a, b) => b.n - a.n);
  const best = ranked.slice(0, 6).map((s) => s.label);
  return (
    <AnimatedSheet visible={visible} onClose={onClose}>
      <Text style={st.sheetTitle}>Propose an event</Text>
      <Text style={st.sheetLabel}>ACTIVITY</Text>
      <TextInput style={[st.cgInput, { shadowColor: theme.accent }]} placeholder="e.g. Saturday pickup" placeholderTextColor={colors.textGray} value={name} onChangeText={setName} />
      <View style={[st.peEmojis, { marginTop: 9 }]}>
        {PE_EMOJIS.map((e) => <Pressable key={e} style={[st.peEmoji, { shadowColor: theme.accent }, emoji === e && st.peEmojiSel, emoji === e && { borderColor: theme.accent, backgroundColor: `rgba(${theme.accentRgb}, 0.07)` }]} onPress={() => setEmoji(e)}><Text style={{ fontSize: 22 }}>{e}</Text></Pressable>)}
      </View>
      <Text style={st.sheetLabel}>LOCATION</Text>
      <TextInput style={[st.cgInput, { shadowColor: theme.accent }]} placeholder="Where?" placeholderTextColor={colors.textGray} value={loc} onChangeText={setLoc} />
      <Text style={st.sheetLabel}>WHEN · ✨ BEST TIMES</Text>
      <View style={st.peBest} onLayout={(e) => setGridW(e.nativeEvent.layout.width)}>
        {best.length ? best.map((s) => <Pressable key={s} style={[st.peSlot, chipW > 0 && { width: chipW }, { backgroundColor: `rgba(${theme.accentRgb}, 0.09)` }, time === s && st.peSlotSel, time === s && { backgroundColor: `rgba(${theme.accentRgb}, 0.16)`, borderColor: theme.accent }]} onPress={() => setTime(s)}><Text style={[st.peSlotTxt, { color: theme.accent }]} numberOfLines={1}>{s}</Text></Pressable>)
          : <Text style={st.peBestEmpty}>No suggestions yet — type a time below.</Text>}
      </View>
      <TextInput style={[st.cgInput, { shadowColor: theme.accent }]} placeholder="Pick a slot above, or type one" placeholderTextColor={colors.textGray} value={time} onChangeText={setTime} />
      <Pressable onPress={() => onCreate({ id: '', emoji, title: name.trim() || 'New event', place: loc.trim() || 'TBD', time: time.trim() || 'TBD', going: [], maybe: [], cant: [], me: 'going' })}>
        <LinearGradient colors={GRAD} start={GS} end={GE} style={st.sheetCta}><Text style={st.sheetCtaTxt}>Propose to group</Text></LinearGradient>
      </Pressable>
      <View style={{ height: 10 }} />
    </AnimatedSheet>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  content: { paddingTop: 6, paddingHorizontal: 22 },
  sectionLabel: { fontSize: 14, fontWeight: '700', color: colors.textGray, letterSpacing: 0.2, marginTop: 24, marginBottom: 12, marginHorizontal: 4 },

  card: { backgroundColor: '#fff', borderRadius: 20, padding: 16, marginBottom: 16, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  gcTop: { flexDirection: 'row', alignItems: 'center', columnGap: 12, marginBottom: 12 },
  gcIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: 'rgba(224, 90, 132,0.1)', alignItems: 'center', justifyContent: 'center' },
  gcName: { fontSize: 16.5, fontWeight: '700', color: colors.textDark },
  gcMeta: { fontSize: 12.5, color: colors.textGray, marginTop: 1 },
  gcActive: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', columnGap: 5, backgroundColor: 'rgba(32, 201, 151,0.12)', paddingVertical: 4, paddingHorizontal: 9, borderRadius: 9 },
  gcIdle: { backgroundColor: '#f6eef1' },
  blip: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.free },
  gcActiveTxt: { fontSize: 11, fontWeight: '700', color: colors.free },
  gcBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  face: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  faceTxt: { color: '#fff', fontSize: 11, fontWeight: '700' },
  faceMore: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#ece2e8', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  faceMoreTxt: { color: colors.textGray, fontSize: 11, fontWeight: '700' },
  gcChev: { color: colors.textGray, fontSize: 20 },

  fab: { position: 'absolute', left: 22, right: 22, backgroundColor: colors.accent, borderRadius: 18, padding: 16, alignItems: 'center', shadowColor: '#e1457e', shadowOpacity: 0.5, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  // floating Propose button inside the group workspace slide-over (mirrors .fab)
  wsFab: { position: 'absolute', left: 22, right: 22, bottom: 34, backgroundColor: colors.accent, borderRadius: 18, padding: 16, alignItems: 'center', shadowColor: '#e1457e', shadowOpacity: 0.5, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  fabTxt: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },

  ws: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.appBg },
  wsHeader: { flexDirection: 'row', alignItems: 'center', columnGap: 12, paddingTop: 14, paddingHorizontal: 22, paddingBottom: 10 },
  wsBack: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#e1457e', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  wsTitle: { fontSize: 22, fontWeight: '800', color: colors.textDark, letterSpacing: -0.4 },
  wsSub: { fontSize: 12.5, color: colors.textGray, marginTop: 1 },

  gmRow: { flexDirection: 'row', alignItems: 'center', columnGap: 13, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 11, paddingHorizontal: 14, marginBottom: 8, shadowColor: '#e1457e', shadowOpacity: 0.05, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  gmName: { fontSize: 14.5, fontWeight: '600', color: colors.textDark },
  gmSub: { fontSize: 12, color: colors.textGray, marginTop: 1 },
  fdot: { width: 13, height: 13, borderRadius: 6.5 },

  hmCard: { backgroundColor: '#fff', borderRadius: 18, padding: 15, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 } },
  hmBest: { fontSize: 13, fontWeight: '700', color: colors.accent, marginBottom: 12 },
  hmRow: { flexDirection: 'row', alignItems: 'center', columnGap: 5, marginBottom: 5 },
  hmDayCol: { width: 32 },
  hmHead: { flex: 1, fontSize: 9, fontWeight: '700', color: colors.textGray, textAlign: 'center', letterSpacing: 0.3 },
  hmDay: { fontSize: 11, fontWeight: '700', color: colors.textDark },
  hmCell: { flex: 1, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  hmAll: { borderWidth: 2, borderColor: 'rgba(224, 90, 132,0.25)' },
  hmStar: { color: '#fff', fontSize: 11 },
  hmLegend: { flexDirection: 'row', justifyContent: 'center', columnGap: 14, marginTop: 12 },
  hmLeg: { flexDirection: 'row', alignItems: 'center', columnGap: 6 },
  hmSw: { width: 12, height: 12, borderRadius: 4 },
  hmLegTxt: { fontSize: 11, fontWeight: '600', color: colors.textGray },

  proposeBtn: { borderRadius: 16, padding: 15, alignItems: 'center' },
  proposeTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
  emptyEv: { textAlign: 'center', color: colors.textGray, fontSize: 13, paddingVertical: 6 },
  evCard: { backgroundColor: '#fff', borderRadius: 20, padding: 16, marginBottom: 10, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 } },
  evTop: { flexDirection: 'row', alignItems: 'center', columnGap: 12, marginBottom: 12 },
  evIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(224, 90, 132,0.1)', alignItems: 'center', justifyContent: 'center' },
  evTitle: { fontSize: 16, fontWeight: '700', color: colors.textDark },
  evMeta: { fontSize: 12.5, color: colors.textGray, marginTop: 2 },
  evRoster: { fontSize: 12.5, fontWeight: '700', color: colors.textGray, marginHorizontal: 2, marginBottom: 11 },
  rsvp: { flexDirection: 'row', columnGap: 8 },
  rsvpBtn: { flex: 1, borderWidth: 1.5, borderColor: '#ece2e8', backgroundColor: '#fff', borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  rsvpGoing: { backgroundColor: colors.accent, borderColor: colors.accent },
  rsvpGoingSel: { borderWidth: 2.5, borderColor: 'rgba(224, 90, 132,0.5)' },
  rsvpMaybeSel: { backgroundColor: colors.busy, borderColor: colors.busy },
  rsvpCantSel: { backgroundColor: '#ff5a5a', borderColor: '#ff5a5a' },
  rsvpTxt: { fontSize: 13.5, fontWeight: '700' },
  evNames: { marginTop: 12, rowGap: 7 },
  evnRow: { flexDirection: 'row', alignItems: 'center', columnGap: 9 },
  evnTag: { fontSize: 10.5, fontWeight: '700', paddingVertical: 3, borderRadius: 7, width: 52, textAlign: 'center' },
  evnGo: { color: colors.free, backgroundColor: 'rgba(32, 201, 151,0.14)' },
  evnMb: { color: '#c98a00', backgroundColor: 'rgba(255,204,51,0.2)' },
  evnNo: { color: colors.textGray, backgroundColor: '#f6eef1' },
  evnList: { fontSize: 13, color: colors.textDark, fontWeight: '500', flex: 1 },

  sheetTitle: { fontSize: 22, fontWeight: '800', color: colors.textDark, textAlign: 'center', letterSpacing: -0.4 },
  sheetLabel: { fontSize: 12.5, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginTop: 18, marginBottom: 9 },
  cgInput: { backgroundColor: '#fff', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16, fontSize: 15, color: colors.textDark, shadowColor: '#e1457e', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 3 } },
  cgFrow: { flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 13, marginBottom: 8, shadowColor: '#e1457e', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 3 } },
  cgAvatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  cgAvatarTxt: { color: '#fff', fontSize: 12.5, fontWeight: '700' },
  cgNm: { flex: 1, fontSize: 14.5, fontWeight: '600', color: colors.textDark },
  cgAdd: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 15 },
  cgAdded: { backgroundColor: '#f1e7ec' },
  cgAddTxt: { color: '#fff', fontSize: 13, fontWeight: '700' },
  sheetCta: { marginTop: 22, borderRadius: 18, padding: 16, alignItems: 'center' },
  sheetCtaTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  peEmojis: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  peEmoji: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent', shadowColor: '#e1457e', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 3 } },
  peEmojiSel: { borderColor: colors.accent, backgroundColor: 'rgba(224, 90, 132,0.07)' },
  // strict 3×2 grid — chips sized to (rowWidth-16)/3, 8px gaps, fixed 40px height
  peBest: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  peSlot: { height: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: 'rgba(224, 90, 132,0.09)', borderWidth: 1.5, borderColor: 'transparent', borderRadius: 11 },
  peSlotSel: { backgroundColor: 'rgba(224, 90, 132,0.16)', borderColor: colors.accent },
  peSlotTxt: { fontSize: 13, fontWeight: '700', color: colors.accent, textAlign: 'center' },
  peBestEmpty: { fontSize: 12.5, color: colors.textGray },

  joinBar: { flexDirection: 'row', alignItems: 'center', columnGap: 10, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 6, paddingLeft: 16, paddingRight: 6, marginTop: 8, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  joinInput: { flex: 1, fontSize: 15, color: colors.textDark, letterSpacing: 1 },
  joinBtn: { borderRadius: 12, paddingVertical: 11, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  joinBtnTxt: { color: '#fff', fontSize: 14, fontWeight: '700' },
  wsCode: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', columnGap: 8, marginTop: 10, borderWidth: 1.5, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 },
  wsCodeLbl: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 },
  wsCodeTxt: { fontSize: 14, fontWeight: '800', letterSpacing: 1.5 },
  wsLeave: { marginTop: 18, backgroundColor: '#fff', borderWidth: 1.5, borderColor: 'rgba(255,59,48,0.25)', borderRadius: 15, padding: 14, alignItems: 'center' },
  wsLeaveTxt: { color: '#ff3b30', fontSize: 15, fontWeight: '700' },
  toast: { position: 'absolute', left: '50%', backgroundColor: colors.textDark, paddingVertical: 11, paddingHorizontal: 18, borderRadius: 14, maxWidth: '80%', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 30, shadowOffset: { width: 0, height: 10 } },
  toastTxt: { color: '#fff', fontSize: 13, fontWeight: '600', textAlign: 'center' },
});
