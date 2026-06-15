import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as ImagePicker from 'expo-image-picker';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Animated, { FadeInDown, interpolateColor, runOnJS, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { StatusSlider } from '@/components/StatusSlider';
import { HeroBubbles } from '@/components/HeroBubbles';
import { AppName } from '@/components/AppName';
import { AnimatedSheet } from '@/components/AnimatedSheet';
import { Toggle } from '@/components/Toggle';
import { Rise, FadeUp } from '@/components/Rise';
import { Avatar, Dot, EmptyState } from '@/components/ui';
import { NotifBell } from '@/components/NotifBell';
import { HeaderAvatar } from '@/components/HeaderAvatar';
import { ProfileSheet } from '@/components/ProfileSheet';
import { FRIENDS, HANGOUTS, PLANS, SEARCH_FRIENDS, INVITE_PILLS, ROUTINES, isMeP, type MockHangout, type MockPlan, type MockRoutine, type PlanStatus, type You } from '@/data/mock';
import { RoutineEditor } from '@/components/RoutineEditor';
import { DateTimeField } from '@/components/DateTimeField';
import { HangoutCountdown } from '@/components/HangoutCountdown';
import { CalendarSheet } from '@/components/CalendarSheet';
import { useCalendarSync } from '@/lib/hooks/useCalendarSync';
import { colors } from '@/theme/tokens';
import { useTheme, THEMES, THEME_ORDER, type ThemeKey, type ResolvedTheme } from '@/theme/ThemeProvider';
import { SHEET, EASE, D } from '@/theme/easings';
import { USE_FIREBASE, durToMins, makeJoinCode } from '@/lib/config';
import { signOut } from '@/lib/firebase';
import { auth, Timestamp } from '@/lib/firebase';
import { useAuth } from '@/lib/hooks/useAuth';
import { useFavorites, toggleFavorite, removeFriend } from '@/lib/hooks/useFriends';
import { useMe, useMyFriends, useMyHangouts, useMyPlings, useUsers } from '@/lib/live';
import { useRoutines, createRoutine, updateRoutine, deleteRoutineDoc } from '@/lib/hooks/useRoutines';
import { sendPling } from '@/lib/hooks/usePlings';
import { createHangout, deleteHangout, leaveHangout, setRsvp as liveSetRsvp, updateHangoutNote } from '@/lib/hooks/useHangouts';
import { friendToMock, friendsToInvite, hangoutToPlan, hangoutToHome, profileFromMock, type InvitePerson } from '@/lib/adapters';
import { getDeviceLocation, writeMyLocation, clearMyLocation } from '@/lib/location';
import { unregisterPush } from '@/lib/push';
import { useLocationWatch } from '@/lib/hooks/useLocation';
import { uploadAvatar } from '@/lib/photo';
import { routinesToGrid, isBusyNow, SLOT_LABELS } from '@/lib/schedule';
import { onOpenSettings } from '@/lib/settingsHub';
import { usePullRefresh } from '@/lib/hooks/useRefresh';
import { seedDemo, unseedDemo } from '@/lib/seed';
import type { Rsvp } from '@/lib/types';

const AP = Animated.createAnimatedComponent(Pressable);
const GRAD = ['#ff8a5c', '#9a5cf0'] as const;
const GS = { x: 0, y: 0 };
const GE = { x: 1, y: 1 };
const countsOf = (p: MockPlan) => ({
  going: (p.people ?? []).filter((x) => x.st === 'going').length,
  maybe: (p.people ?? []).filter((x) => x.st === 'maybe').length,
  other: (p.people ?? []).filter((x) => x.st === 'invited' || x.st === 'cant').length,
});
const DURS: { label: string; secs: number | null }[] = [
  { label: '15 min', secs: 900 }, { label: '30 min', secs: 1800 }, { label: '45 min', secs: 2700 },
  { label: '1 hr', secs: 3600 }, { label: '2 hr', secs: 7200 }, { label: 'Until I turn it off', secs: null },
];
type SortMode = 'rec' | 'dist' | 'time';
const SORT_LABEL: Record<SortMode, string> = { rec: 'Recommended', dist: 'Distance', time: 'Time free' };
const CH_EMOJIS = ['☕', '🏀', '🍜', '📚', '🎮', '✨'];
/* Invites are a binary call (Going / Can't) — 'maybe' can still ARRIVE on a hangout
   (set from the Plans screen, or legacy data). It sorts here and renders as a pill;
   the two buttons remain, so a maybe is always one tap from a real answer. */
const RANK: Record<You, number> = { host: 0, going: 1, maybe: 2, cant: 3, invited: 9 };
const fmtCountdown = (s: number) => {
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return hh > 0 ? `${hh}:${p(mm)}:${p(ss)}` : `${mm}:${p(ss)}`;
};
/* ---- Upcoming tab (replaces Invites) ---- */
type UpItem = { id: string; emoji: string; name: string; when: string; loc: string; faces: string[]; badge: 'respond' | 'hosting' | 'going' | 'maybe' | 'cant' };
/* ids reference homePlans (PLANS + HOME_EXTRA_PLANS) so the event modal + long-press
   delete/leave resolve directly — no name matching. */
const UPCOMING_MOCK: UpItem[] = [
  { id: 'p0', emoji: '🎮', name: 'Smash night', when: 'Tonight 8:00 PM', loc: 'My place', faces: ['ME', 'JM', 'DF'], badge: 'hosting' },
  { id: 'pu1', emoji: '🏀', name: 'Pickup at RPAC', when: 'Today 4:00 PM', loc: 'RPAC Gym', faces: ['JM', 'ME', 'AT'], badge: 'respond' },
  { id: 'pu2', emoji: '📚', name: 'Midterm cram session', when: 'Tomorrow 2:00 PM', loc: 'Thompson Library', faces: ['EC', 'DF'], badge: 'respond' },
];
/* mock plan docs for the two Upcoming items that aren't in the Plans-tab PLANS seed */
const HOME_EXTRA_PLANS: MockPlan[] = [
  { id: 'pu1', emoji: '🏀', name: 'Pickup at RPAC', when: 'Today · 4:00 PM', loc: 'RPAC Gym', invited: ['JM', 'ME', 'AT', 'DF'], going: 2, maybe: 1, day: 0,
    people: [
      { i: 'ME', name: 'You', st: 'invited', circle: 'You' },
      { i: 'JM', name: 'Jacob Miller', st: 'going', circle: 'Lifting Monkeys' },
      { i: 'DF', name: 'Daniel Foster', st: 'going', circle: 'Individual Friend' },
      { i: 'AT', name: 'Ashley Turner', st: 'maybe', circle: 'Study Crew' },
      { i: 'MB', name: 'Michael Brooks', st: 'invited', circle: 'Lifting Monkeys' },
    ] },
  { id: 'pu2', emoji: '📚', name: 'Midterm cram session', when: 'Tomorrow · 2:00 PM', loc: 'Thompson Library', invited: ['EC', 'ME', 'AT', 'DF'], going: 2, maybe: 1, day: 1,
    people: [
      { i: 'ME', name: 'You', st: 'invited', circle: 'You' },
      { i: 'EC', name: 'Emily Carter', st: 'going', circle: 'Study Crew' },
      { i: 'AT', name: 'Ashley Turner', st: 'going', circle: 'Study Crew' },
      { i: 'DF', name: 'Daniel Foster', st: 'maybe', circle: 'Study Crew' },
    ] },
];
/* "happening today" heuristic over the display string. */
// A when-label counts as "today" for the reminder if it's explicitly today, or a relative offset
// from now (the Home composer's "Now" / "+30 min" / "+1 hr" chips, or "in 20 min").
const isToday = (w: string) => /^(today|tonight|now|\+\s*\d|in\s+\d)/i.test(w.trim());
/* parse "8:00 PM" out of a when-label → minutes since midnight (sort key; 9999 = unknown). */
const whenMins = (w: string): number => {
  const m = w.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (!m) return 9999;
  let h = parseInt(m[1], 10) % 12;
  if (/pm/i.test(m[3])) h += 12;
  return h * 60 + (m[2] ? parseInt(m[2], 10) : 0);
};

/* Format a chosen Date as a hangout "when" label ("Today · 7:30 PM" / "Fri · 9 PM"). Matches the
   label format the Plans tab uses, so isToday()/whenMins() above parse it correctly. */
const fmtWhenDate = (d: Date): string => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const h = d.getHours(), m = d.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  const time = m > 0 ? `${h12}:${String(m).padStart(2, '0')} ${ampm}` : `${h12} ${ampm}`;
  const dayLbl = day === today ? 'Today' : day === today + 86_400_000 ? 'Tomorrow' : names[d.getDay()];
  return `${dayLbl} · ${time}`;
};
/* Duration minutes → friendly label ("45 min" / "1 hr" / "2 hr 30 min"). */
const fmtDur = (mins: number): string => {
  const h = Math.floor(mins / 60), m = mins % 60;
  return h ? (m ? `${h} hr ${m} min` : `${h} hr`) : `${m} min`;
};

/* Relative time for pling responses ("now" / "12 min ago" / "3h ago"). */
const agoShort = (ts: any): string => {
  const ms = ts?.toMillis?.();
  if (!ms) return 'now';
  const m = Math.floor(Math.max(0, Date.now() - ms) / 60_000);
  if (m < 1) return 'now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
};
/* Settings display: E.164 → "+1 (614) 632-2153"; non-US numbers show as-is. */
const fmtPhone = (e164?: string | null) => {
  if (!e164) return USE_FIREBASE ? '—' : '+1 (614) 555-0142'; // mock keeps the demo number
  const m = e164.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  return m ? `+1 (${m[1]}) ${m[2]}-${m[3]}` : e164;
};

export default function Home() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { refreshing, onRefresh } = usePullRefresh();
  const { theme, saved: savedTheme, setTheme } = useTheme();
  const [feed, setFeed] = useState<'friends' | 'invites'>('friends');
  const [sort, setSort] = useState<SortMode>('rec');
  const [sortOpen, setSortOpen] = useState(false);
  const [durOpen, setDurOpen] = useState(false);
  const [durLabel, setDurLabel] = useState('Free for 45 min');
  const [customDur, setCustomDur] = useState('');
  const [durTotal, setDurTotal] = useState<number | null>(2700);
  const [pill, setPill] = useState('Free for 45 min');
  const [toast, setToast] = useState('');

  const [setOpen, setSetOpen] = useState(false);
  // routine editor (opens over Settings → sequence the two sheets to avoid stacked Modals)
  const [rtOpen, setRtOpen] = useState(false);
  const [rtMode, setRtMode] = useState<'add' | 'edit'>('add');
  const [rtInitial, setRtInitial] = useState<MockRoutine | null>(null);
  const [calSheetOpen, setCalSheetOpen] = useState(false);
  const [setView, setSetView] = useState<'main' | 'account' | 'appearance' | 'schedule' | 'notif' | 'privacy'>('main');
  // the "You" profile sheet (Circles tab) deep-links its schedule/notifications/settings rows here
  const navParams = useLocalSearchParams<{ settings?: string }>();
  useEffect(() => {
    const s = navParams.settings;
    if (!s) return;
    setSetView(s === 'schedule' ? 'schedule' : s === 'notif' ? 'notif' : 'main');
    setSetOpen(true);
    router.setParams({ settings: '' }); // clear so it doesn't reopen on re-render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navParams.settings]);
  // open the settings sheet from anywhere (profile sheet gear / Edit schedule) via the event hub —
  // no cross-tab navigation, so it can't interrupt the profile sheet's Modal exit. Home is always
  // mounted (initial route) + the settings Modal is window-level, so this works from any tab.
  useEffect(() => onOpenSettings((v) => {
    setSetView(v === 'schedule' ? 'schedule' : v === 'notif' ? 'notif' : 'main');
    setSetOpen(true);
  }), []);
  const [name, setName] = useState('You');
  const [editingName, setEditingName] = useState(false);
  const [devBusy, setDevBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [calSync, setCalSync] = useState(true);
  const [routines, setRoutines] = useState(ROUTINES.map((r) => ({ ...r })));
  const [notifPrefs, setNotifPrefs] = useState({ plings: true, nudges: true, sounds: false, quiet: true });
  const [privacy, setPrivacy] = useState({ location: false, active: true, receipts: true });

  const [chooserOpen, setChooserOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [chEmoji, setChEmoji] = useState('☕');
  const [chName, setChName] = useState('');
  const [chPlace, setChPlace] = useState('');
  // custom start time (defaults to 30 min from now, rounded to the minute) + duration in minutes
  const [chWhenDate, setChWhenDate] = useState(() => { const d = new Date(); d.setMinutes(d.getMinutes() + 30, 0, 0); return d; });
  const [chDurMins, setChDurMins] = useState(60);
  const [pills, setPills] = useState<Set<string>>(new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  // ProfileSheet target — keyed by friend ID, not display name (live names can collide)
  const [profileId, setProfileId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [chSort, setChSort] = useState<SortMode>('rec');
  const [chSortOpen, setChSortOpen] = useState(false);
  const [added, setAdded] = useState<Set<string>>(new Set());

  const [hangouts, setHangouts] = useState<MockHangout[]>(HANGOUTS.map((h) => ({ ...h })));
  const [homePlans, setHomePlans] = useState<MockPlan[]>(() => [...PLANS, ...HOME_EXTRA_PLANS].map((p) => ({ ...p, people: p.people?.map((x) => ({ ...x })) })));
  const [evId, setEvId] = useState<string | null>(null);

  const { uid, user } = useAuth();
  const { me, setStatus, setUserField } = useMe();
  const [localAvail, setLocalAvail] = useState(false);
  const available = USE_FIREBASE ? me?.status === 'free' : localAvail;
  const onSlide = async (v: boolean) => {
    if (!USE_FIREBASE) { setLocalAvail(v); return; }
    if (!v) { setStatus('busy', null); return; }
    // Going Available: cap the free timer at the next calendar event start (if sooner), so the
    // status flips to Busy on its own when class/event begins — even with the app fully closed
    // (the status auto-expiry in live.tsx fires on freeUntil). null mins = no timer chosen.
    let mins = durToMins(durLabel);
    if (calSyncVal && cal.connected) {
      try {
        const next = await cal.nextEventStart();
        if (next) {
          const untilMins = Math.max(0, Math.round((next.getTime() - Date.now()) / 60_000));
          mins = mins == null ? untilMins : Math.min(mins, untilMins);
        }
      } catch { /* fall back to chosen duration */ }
    }
    setStatus('free', mins);
  };

  // Settings: read from the live user doc when USE_FIREBASE, else local state. Writes mirror.
  const calSyncVal = USE_FIREBASE ? !!me?.calendarSync : calSync;
  const notif = USE_FIREBASE ? { plings: true, nudges: true, sounds: false, quiet: true, ...(me?.notificationPrefs ?? {}) } : notifPrefs;
  const priv = USE_FIREBASE ? { location: false, active: true, receipts: true, ...(me?.privacy ?? {}) } : privacy;
  const nameVal = USE_FIREBASE ? (me?.name ?? 'You') : name;
  const initialsOf = (n: string) => (n.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()) || 'ME';
  const isLive = USE_FIREBASE && !!uid;
  // Calendar sync (connect external calendars). Connecting flips the user-doc calendarSync
  // flag so the schedule auto-busy logic stays driven by it.
  const cal = useCalendarSync();
  const onConnectApple = async () => { const ok = await cal.connectApple(); if (ok && isLive) setUserField({ calendarSync: true }).catch(() => {}); return ok; };
  const onDisconnectCal = async () => { await cal.disconnect(); if (isLive) setUserField({ calendarSync: false }).catch(() => {}); };
  function openCalSheet() { setSetOpen(false); setTimeout(() => setCalSheetOpen(true), D.sheetBase + 60); }
  function closeCalSheet() { setCalSheetOpen(false); setTimeout(() => { setSetView('schedule'); setSetOpen(true); }, D.sheetBase + 60); }
  const toggleNotif = (k: 'plings' | 'nudges' | 'sounds' | 'quiet') => (isLive ? setUserField({ notificationPrefs: { ...notif, [k]: !notif[k] } }) : setNotifPrefs((p) => ({ ...p, [k]: !p[k] })));
  const togglePriv = (k: 'location' | 'active' | 'receipts') => (isLive ? setUserField({ privacy: { ...priv, [k]: !priv[k] } }) : setPrivacy((p) => ({ ...p, [k]: !p[k] })));
  // Location: the privacy flag lives on the user doc; raw GPS goes to the gated loc/current subdoc.
  async function toggleShareLocation() {
    const on = !priv.location;
    if (!isLive) { setPrivacy((p) => ({ ...p, location: on })); return; }
    if (on) {
      const loc = await getDeviceLocation();
      if (!loc) { flash('Location permission needed'); return; }
      setUserField({ privacy: { ...priv, location: true } });
      writeMyLocation(uid!, loc.geo, loc.place).catch((e: any) => flash("Couldn't share location — " + (e?.message ?? 'try again')));
    } else {
      setUserField({ privacy: { ...priv, location: false } });
      clearMyLocation(uid!).catch((e: any) => flash("Couldn't clear location — " + (e?.message ?? 'try again')));
    }
  }
  // Continuously track position while location sharing is on — snaps once on enable,
  // then re-writes only after 125m moves (Accuracy.Balanced = wifi/cell, not GPS chip).
  useLocationWatch(isLive && priv.location, (geo, place) => {
    if (uid) writeMyLocation(uid, geo, place).catch(() => {});
  });
  const saveName = (v: string) => { if (isLive) setUserField({ name: v.trim() || 'You', initials: initialsOf(v) }); else setName(v); };
  // routines: live subcollection or local mock
  const liveRoutines = useRoutines(USE_FIREBASE ? uid : null);
  const routinesData = isLive ? liveRoutines : routines;

  // Keep your weekly schedule grid (users/{uid}.schedule) derived from your routines.
  useEffect(() => {
    if (!isLive) return;
    const grid = routinesToGrid(liveRoutines);
    if (JSON.stringify(grid) !== JSON.stringify(me?.schedule ?? [])) setUserField({ schedule: grid }).catch((e: any) => flash("Couldn't save schedule — " + (e?.message ?? '')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLive, liveRoutines, me?.schedule]);

  // Auto-busy needs to flip status in BOTH modes so a synced calendar actually does something in the
  // demo/mock build too (live writes the me-doc; mock flips the local slider state).
  const isFreeNow = USE_FIREBASE ? me?.status === 'free' : localAvail;
  const autoSetBusy = () => { if (USE_FIREBASE) setStatus('busy', null).catch(() => {}); else setLocalAvail(false); };

  // Auto-Busy you when a class/routine is active ("Auto-sets you busy during classes & events").
  // Two hard rules that keep presence honest + the manual slider trustworthy:
  //   1. Act only on block-state TRANSITIONS (a class starting), never as a continuous enforcer —
  //      otherwise it re-fires on every me.status change and undoes a manual slide ("the slider
  //      sometimes doesn't work"). Between boundaries your manual Available/Busy is respected.
  //   2. Auto-Busy only. NEVER auto-free — a class ending doesn't mean you're available, and
  //      broadcasting unchosen availability is the worst failure mode for a presence app.
  // Runs on a 60s tick + on app foreground.
  const prevBlockedRef = useRef<boolean | null>(null);
  useEffect(() => {
    // Runs in BOTH modes now (was live-only, so a connected calendar did nothing in the demo build).
    if (!calSyncVal) { prevBlockedRef.current = null; return; }
    let checking = false; // slow calendar reads must not stack up across ticks
    const check = async () => {
      if (checking) return;
      checking = true;
      try {
        // real device calendar drives auto-busy in both modes; the routine-derived schedule only in
        // live (in mock me.schedule is static demo data — don't flip a tester's status off fake blocks)
        const blocked = (cal.connected && await cal.isBusyOnCalendarNow()) || (USE_FIREBASE && isBusyNow(me?.schedule));
        const first = prevBlockedRef.current === null;
        const transitioned = prevBlockedRef.current !== blocked;
        prevBlockedRef.current = blocked;
        if (first) {
          // on open / sync-enable: enforce "in a class right now → Busy", but never auto-clear a
          // status the user set themselves.
          if (blocked && isFreeNow) autoSetBusy();
          return;
        }
        if (!transitioned) return; // no class boundary crossed — leave the user's manual choice alone
        // Auto-Busy when a class/routine STARTS. Never auto-free when it ends: ending a class doesn't
        // mean you're available (lunch, studying, …), and broadcasting unchosen availability is the
        // worst failure for a presence app. You stay Busy until you slide to Available yourself.
        if (blocked && isFreeNow) autoSetBusy();
      } finally { checking = false; }
    };
    check();
    const t = setInterval(check, 60_000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
    return () => { clearInterval(t); sub.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calSyncVal, me?.schedule, me?.status, cal.connected, localAvail]);

  // ---- live countdown (setInterval 1000, auto-off at 0) ----
  // NOTE: picking a new duration while available intentionally RESTARTS the countdown from
  // the new total (matches the prototype: the pill is "free for X from now", not an extension).
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (tick.current) clearInterval(tick.current);
    if (!available) { setPill(durLabel); return; }
    if (durTotal == null) { setPill('Available · no timer'); return; }
    let left = durTotal;
    setPill(`Free · ${fmtCountdown(left)} left`);
    tick.current = setInterval(() => {
      left -= 1;
      if (left <= 0) { if (tick.current) clearInterval(tick.current); onSlide(false); return; }
      setPill(`Free · ${fmtCountdown(left)} left`);
    }, 1000);
    return () => { if (tick.current) clearInterval(tick.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available, durTotal, durLabel]);

  // ---- hero background, driven by slider drag progress (real time) ----
  // dragP (0=busy, 1=available) is updated by StatusSlider during a drag and eased (300ms) on
  // release; also follows external status flips (auto-off, tap) via the slider's effect. busy =
  // theme.busy (washed/derived from grad), available = theme.grad (vivid). Both stacked; the
  // available layer's opacity = dragP, so the card blooms from the muted wash to the vivid
  // gradient continuously as you slide. (expo-linear-gradient can't animate stop COLORS via
  // reanimated — it processColor()s them at render — so we crossfade opacity between the two.)
  const dragP = useSharedValue(available ? 1 : 0);
  const availOverlay = useAnimatedStyle(() => ({ opacity: dragP.value }));
  const heroShadow = useAnimatedStyle(() => ({ shadowColor: interpolateColor(dragP.value, [0, 1], [theme.busyShadow, theme.availShadow]) }));

  const flash = (m: string) => { setToast(m); };

  // ---- Start-a-hangout FAB: hidden while Busy, bounces up from below + settles when Available ----
  // matches HTML .start-hangout (translateY 220→0, springy back/overshoot; opacity 0→1)
  const fabP = useSharedValue(available ? 1 : 0);
  useEffect(() => {
    if (available) fabP.value = withSpring(1, { damping: 11, stiffness: 120, mass: 0.9 });
    else fabP.value = withTiming(0, { duration: D.heroCrossfade, easing: EASE });
  }, [available]); // eslint-disable-line
  const fabStyle = useAnimatedStyle(() => ({ opacity: fabP.value, transform: [{ translateY: 220 * (1 - fabP.value) }] }));

  // Live friends when USE_FIREBASE, else mock. (uid is null in mock mode → hook no-ops.)
  // When "Fake dev data" is OFF, hide seeded demo_* friends.
  const liveFriendsRaw = useMyFriends();
  const liveFriends = useMemo(
    () => (me?.devData ? liveFriendsRaw : liveFriendsRaw.filter((f) => !f.uid.startsWith('demo_'))),
    [liveFriendsRaw, me?.devData],
  );
  const favSet = useFavorites(USE_FIREBASE ? uid : null);
  const friendsData = USE_FIREBASE ? liveFriends.map((f, i) => friendToMock(f, i, favSet, me?.geo)) : FRIENDS;
  const profFriend = profileId ? friendsData.find((f) => f.id === profileId) ?? null : null;
  // If the open profile's row disappears (friend removed, or live listeners paused after the
  // 20s background grace empties friendsData), close the sheet for good — otherwise the sheet
  // would pop back open on its own when the listeners reattach and the row returns.
  useEffect(() => { if (profileId && !profFriend) setProfileId(null); }, [profileId, profFriend]);

  const sortedFriends = useMemo(() => {
    const arr = [...friendsData];
    // favorites pinned on top, then the chosen sort within each group
    arr.sort((a, b) => {
      const fa = a.fav ? 0 : 1, fb = b.fav ? 0 : 1;
      if (fa !== fb) return fa - fb;
      return sort === 'dist' ? a.dist - b.dist : sort === 'time' ? a.freeMins - b.freeMins : a.rec - b.rec;
    });
    return arr;
  }, [sort, friendsData]);
  // Home shows a tight "quick" list — first 4 friends after sorting, then a See-all link.
  const quickFriends = sortedFriends.slice(0, 4);
  // Live friends as invite rows (uid-keyed) when USE_FIREBASE, else the mock list (initials-keyed).
  const inviteList: InvitePerson[] = useMemo(
    () => (USE_FIREBASE ? friendsToInvite(liveFriends, me?.geo) : SEARCH_FRIENDS.map((f) => ({ id: f.initials, ...f }))),
    [liveFriends, me?.geo],
  );
  // routine.friends stores uids (live) / initials (mock); resolve to initials for the joiner chips.
  const initialsById = useMemo(() => new Map(inviteList.map((p) => [p.id, p.initials])), [inviteList]);
  const sortedSearch = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...inviteList]
      .sort((a, b) => (chSort === 'dist' ? a.dist - b.dist : chSort === 'time' ? a.freeMins - b.freeMins : a.rec - b.rec))
      .filter((f) => f.name.toLowerCase().includes(q));
  }, [query, chSort, inviteList]);
  // "Suggested" invitees surfaced on top of the WHO'S COMING picker — free friends first, then the
  // recommended order; nearest as a tiebreak. Quick chips the user can one-tap to add.
  const recommended = useMemo(
    () => [...inviteList].sort((a, b) => (b.free ? 1 : 0) - (a.free ? 1 : 0) || a.rec - b.rec || a.dist - b.dist).slice(0, 5),
    [inviteList],
  );

  // Live hangouts → Home invites/now feed (uid-resolved); mock state otherwise.
  const liveHangoutsRaw = useMyHangouts(); // shared root listener — Plans reads the same stream
  // When "Fake dev data" is OFF, hide seeded demo_* hangouts so no demo plans/invites show.
  const liveHangouts = useMemo(
    () => (me?.devData ? liveHangoutsRaw : liveHangoutsRaw.filter((h) => !h.id.startsWith('demo_'))),
    [liveHangoutsRaw, me?.devData],
  );
  const hMemberUids = useMemo(() => [...new Set(liveHangouts.flatMap((h) => h.members))], [liveHangouts]);
  const hUsers = useUsers(USE_FIREBASE ? hMemberUids : []);
  const homeHangouts = USE_FIREBASE && uid ? liveHangouts.map((h) => hangoutToHome(h, hUsers, uid)) : hangouts;

  const freeFriends = friendsData.filter((f) => f.status === 'free');
  const invites = homeHangouts.filter((h) => h.you === 'invited');
  const live = homeHangouts.filter((h) => h.you !== 'invited').sort((a, b) => RANK[a.you] - RANK[b.you]);

  // Pling responses — accepted ('Yes' receipts) and "can't make it" declines, newest first.
  // Live: from the shared unread pling stream (cleared by "Mark all read" in the bell).
  const myPlings = useMyPlings();
  const responses = USE_FIREBASE
    ? myPlings
        .filter((p) => (me?.devData ? true : !p.id.startsWith('demo_')))
        .filter((p) => p.action === 'Yes' || (p.activity ?? '').includes("can't make it"))
        .map((p) => ({ id: p.id, e: p.emoji || '💬', text: p.text, m: agoShort(p.createdAt), yes: p.action === 'Yes' }))
    : [
        { id: 'r1', e: '🎉', text: 'Emily is in · Coffee run', m: '5 min ago', yes: true },
        { id: 'r2', e: '💬', text: "Daniel: can't make it", m: '1h ago', yes: false },
      ];

  // Upcoming tab: compact plan previews — needs-response first, then by start time.
  const upcoming: UpItem[] = useMemo(() => {
    const list: UpItem[] = USE_FIREBASE && uid
      ? homeHangouts.map((h) => ({
          id: h.id, emoji: h.emoji, name: h.title, when: h.when, loc: h.place,
          faces: [...new Set([h.hostI, ...h.going])],
          badge: h.you === 'invited' ? 'respond' : h.you === 'host' ? 'hosting' : h.you === 'cant' ? 'cant' : h.you === 'maybe' ? 'maybe' : 'going',
        }))
      : UPCOMING_MOCK;
    return [...list].sort((a, b) =>
      (a.badge === 'respond' ? 0 : 1) - (b.badge === 'respond' ? 0 : 1) || whenMins(a.when) - whenMins(b.when));
  }, [homeHangouts, uid]); // eslint-disable-line react-hooks/exhaustive-deps
  // urgent = unresponded invites + plans happening today (each card counted once)
  const urgentCount = upcoming.filter((u) => u.badge === 'respond' || (isToday(u.when) && u.badge !== 'cant')).length;

  const evPlan: MockPlan | null = useMemo(() => {
    if (!evId) return null;
    if (USE_FIREBASE && uid) {
      const h = liveHangouts.find((h) => h.id === evId);
      return h ? hangoutToPlan(h, hUsers, uid) : null;
    }
    return homePlans.find((p) => p.id === evId) ?? null;
  }, [evId, liveHangouts, hUsers, uid, homePlans]); // eslint-disable-line react-hooks/exhaustive-deps

  // Today reminder banner — soonest plan today that you're hosting/going to; shows once per mount.
  const [banner, setBanner] = useState<UpItem | null>(null);
  const bannerShown = useRef(false);
  useEffect(() => {
    if (bannerShown.current) return;
    // In live mode `upcoming` falls back to UPCOMING_MOCK while uid is still resolving on cold open —
    // don't let the reminder lock onto that mock data (it would surface the demo "Smash night" even
    // after the real seed is cleared). Wait for the live source before firing.
    if (USE_FIREBASE && !uid) return;
    const elig = upcoming
      .filter((u) => isToday(u.when) && (u.badge === 'hosting' || u.badge === 'going'))
      .sort((a, b) => whenMins(a.when) - whenMins(b.when));
    if (!elig.length) return;
    bannerShown.current = true;
    setBanner(elig[0]);
  }, [upcoming, uid]);

  const setRsvp = (id: string, choice: You) => {
    if (USE_FIREBASE && uid) liveSetRsvp(id, uid, choice as Rsvp).catch(() => {});
    else setHangouts((hs) => hs.map((h) => (h.id === id ? { ...h, you: choice } : h)));
    flash('Replied · ' + (choice === 'going' ? "you're in 🎉" : choice));
  };
  const rsvpPlan = (planId: string, choice: PlanStatus) => {
    if (USE_FIREBASE && uid) {
      if (choice !== 'invited') liveSetRsvp(planId, uid, choice as Rsvp).catch(() => {});
    } else {
      setHomePlans((ps) => ps.map((p) => {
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
  const deletePlanFromHome = async (planId: string) => {
    if (USE_FIREBASE) {
      // Await + surface the real error instead of swallowing it under a "deleted" toast that
      // lied while the live listener kept the card. Listener is the source of truth on success.
      try { await deleteHangout(planId); }
      catch (e: any) { flash("Couldn't delete — " + (e?.message ?? 'try again')); return; }
    } else {
      setHomePlans((ps) => ps.filter((p) => p.id !== planId));
    }
    setEvId(null); flash('Event deleted');
  };
  const leavePlanFromHome = async (planId: string) => {
    if (USE_FIREBASE && uid) {
      try { await leaveHangout(planId, uid); }
      catch (e: any) { flash("Couldn't leave — " + (e?.message ?? 'try again')); return; }
    } else {
      setHomePlans((ps) => ps.filter((p) => p.id !== planId));
    }
    setEvId(null); flash('Left the event');
  };
  const nudgePlan = (planId: string) => {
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
  const savePlanNote = async (planId: string, note: string) => {
    if (USE_FIREBASE) {
      // surface a real failure instead of silently swallowing it + flashing a false success
      try { await updateHangoutNote(planId, note); }
      catch (e: any) { flash("Couldn't save note — " + (e?.message ?? 'try again')); return; }
    } else {
      setHomePlans((ps) => ps.map((p) => (p.id === planId ? { ...p, note } : p)));
    }
    flash('Announcement pinned 📌');
  };
  function pickDur(d: { label: string; secs: number | null }) {
    setDurLabel(d.secs == null ? 'Until I turn it off' : 'Free for ' + d.label);
    setDurTotal(d.secs);
    setDurOpen(false);
  }
  // custom duration: parse "90 min" / "1 hr"; unparseable → open-ended
  function setCustomDuration() {
    const v = customDur.trim();
    if (!v) return;
    const mins = durToMins(v);
    setDurLabel('Free for ' + v);
    setDurTotal(mins != null ? mins * 60 : null);
    setCustomDur('');
    setDurOpen(false);
  }
  /* Chooser → form: open the form only AFTER the chooser sheet has finished closing and
     unmounted. Two RN Modals visible at once freezes touch handling on iOS/Expo Go (the bottom
     Modal unmounting while the top one is presented), so we never overlap them. */
  function openFormAfterChooser() { setChooserOpen(false); setTimeout(() => setFormOpen(true), D.sheetChooser + 60); }
  function pickCat(emoji: string, label: string) { setChEmoji(emoji); setChName(label); openFormAfterChooser(); }
  function openCustom() { setChEmoji('☕'); setChName(''); openFormAfterChooser(); }
  // The "⚡ Suggested" RPAC Gym tile → prefill the activity + open the invite form (recommended
  // friends sit on top of WHO'S COMING), instead of blasting a pling to the whole circle.
  function pickSuggestion() { setChEmoji('🏀'); setChName('Pickup at RPAC'); setChPlace('RPAC Gym'); openFormAfterChooser(); }
  // routine editor opens over Settings: close Settings first, open editor once it's gone.
  function openNewRoutine() { setSetOpen(false); setTimeout(() => { setRtMode('add'); setRtInitial(null); setRtOpen(true); }, D.sheetBase + 60); }
  function openEditRoutine(r: MockRoutine) { setSetOpen(false); setTimeout(() => { setRtMode('edit'); setRtInitial(r); setRtOpen(true); }, D.sheetBase + 60); }
  function closeRoutine() { setRtOpen(false); setTimeout(() => { setSetView('schedule'); setSetOpen(true); }, D.sheetBase + 60); }
  async function saveRoutine(r: MockRoutine) {
    if (isLive) {
      const { id, ...rest } = r;
      try {
        if (liveRoutines.some((x) => x.id === id)) await updateRoutine(uid!, id, rest);
        else await createRoutine(uid!, rest);
      } catch (e: any) { flash("Couldn't save routine — " + (e?.message ?? 'try again')); return; }
    } else {
      setRoutines((rs) => rs.some((x) => x.id === r.id) ? rs.map((x) => (x.id === r.id ? r : x)) : [...rs, r]);
    }
    flash(rtMode === 'edit' ? 'Routine updated' : 'Routine added 🎉');
  }
  async function deleteRoutine(id: string) {
    if (isLive) { try { await deleteRoutineDoc(uid!, id); } catch (e: any) { flash("Couldn't delete — " + (e?.message ?? '')); return; } }
    else setRoutines((rs) => rs.filter((x) => x.id !== id));
    flash('Routine deleted');
  }
  // Start-a-hangout → live create with resolved invitees + a Join pling to each.
  function createHangoutNow() {
    if (isLive) {
      const members = [...added]; // ids are uids in live mode
      const myName = me?.name ?? 'Someone';
      createHangout(uid!, { emoji: chEmoji, title: chName || 'Hangout', place: chPlace, when: fmtWhenDate(chWhenDate), startAt: Timestamp.fromMillis(chWhenDate.getTime()), durationMins: chDurMins, code: makeJoinCode(), members })
        .then((ref) => members.forEach((m) => sendPling({ toUid: m, fromUid: uid!, fromName: myName, emoji: chEmoji, text: `${myName} invited you · ${chName || 'a hangout'}`, action: 'Join', hangoutId: ref.id }).catch(() => {})))
        .catch(() => {});
    }
    setFormOpen(false); flash('Hangout created 🎉');
    setAdded(new Set()); setPills(new Set()); setQuery(''); setSearchOpen(false); // reset picker for next time
  }
  const dist = (d: number) => `${d} mi`;
  async function pickPhoto() {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) { flash('Photo access denied'); return; }
      const res = await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.8 });
      if (res.canceled || !res.assets?.[0]) return;
      const uri = res.assets[0].uri;
      setPhoto(uri); // instant local preview
      if (!isLive) { flash('Photo updated 📸'); return; }
      flash('Uploading photo…');
      try {
        const url = await uploadAvatar(uid!, uri);   // → Firebase Storage
        await setUserField({ photoURL: url });        // persisted on your user doc
        flash('Photo updated 📸');
      } catch (e: any) { setPhoto(null); flash("Couldn't upload — " + (e?.message ?? 'try again')); }
    } catch { flash("Couldn't open photos"); }
  }

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      {/* header */}
      <View style={st.header}>
        <AppName />
        <View style={{ flexDirection: 'row', columnGap: 10 }}>
          {/* settings gear moved into the profile sheet (HeaderAvatar → SelfProfileSheet) */}
          <NotifBell topInset={insets.top} />
          <HeaderAvatar />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={st.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        {/* hero */}
        <Rise delay={50}>
          <Animated.View style={[st.hero, heroShadow]}>
            <LinearGradient colors={theme.busy} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <Animated.View style={[StyleSheet.absoluteFill, availOverlay]}>
              <LinearGradient colors={theme.grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            </Animated.View>
            <HeroBubbles available={available} />
            <View style={st.heroTop}>
              <View>
                <Text style={st.heroLabel}>Your status</Text>
                <Text style={st.heroStatus}>{available ? 'Available' : 'Busy'}</Text>
              </View>
            </View>
            <View style={{ zIndex: 1 }}>
              <StatusSlider available={available} onChange={onSlide} progress={dragP} />
              <Pressable style={st.durationPill} onPress={() => setDurOpen(true)}>
                <Text style={st.durationText}>{pill}</Text>
                <Text style={st.chev}>▾</Text>
              </Pressable>
            </View>
          </Animated.View>
        </Rise>

        {/* segmented */}
        <Rise delay={100} style={st.feedHead}>
          <View style={st.segmented}>
            {(['friends', 'invites'] as const).map((k) => {
              // Upcoming turns urgent (accent + count pill) when invites await a response
              // or a plan is happening today; otherwise it sits neutral gray.
              const urgent = k === 'invites' && urgentCount > 0;
              return (
                <Pressable key={k} style={[st.segBtn, feed === k && st.segBtnActive, feed === k && { shadowColor: theme.accent }]} onPress={() => setFeed(k)}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 6 }}>
                    <Text style={[st.segTxt, feed === k && st.segTxtActive, (feed === k || urgent) && { color: theme.accent }]}>
                      {k === 'friends' ? 'Friends' : 'Upcoming'}
                    </Text>
                    {urgent && (
                      <View style={[st.segBadge, { backgroundColor: theme.accent }]}>
                        <Text style={st.segBadgeTxt}>{urgentCount}</Text>
                      </View>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </Rise>

        <FadeUp replayKey={feed}>
          {/* FRIENDS */}
          <View style={{ display: feed === 'friends' ? 'flex' : 'none' }}>
            <View style={st.sortRow}>
              <Text style={st.sortLabel}>FRIENDS</Text>
              <View>
                <Pressable style={[st.sortChip, { backgroundColor: `rgba(${theme.accentRgb}, 0.09)` }]} onPress={() => setSortOpen((o) => !o)}>
                  <Text style={[st.sortChipTxt, { color: theme.accent }]}>{SORT_LABEL[sort]}</Text>
                  <Text style={[st.sortTri, { color: theme.accent }]}>▾</Text>
                </Pressable>
                {sortOpen && (
                  <Rise duration={D.riseMenu} style={[st.sortMenu, { shadowColor: theme.accent }]}>
                    {(['rec', 'dist', 'time'] as SortMode[]).map((m) => (
                      <Pressable key={m} style={[st.sortOpt, m === sort && { backgroundColor: `rgba(${theme.accentRgb}, 0.09)` }]} onPress={() => { setSort(m); setSortOpen(false); }}>
                        <Text style={[st.sortOptTxt, m === sort && { color: theme.accent }]}>{SORT_LABEL[m]}</Text>
                        {m === sort && <Ionicons name="checkmark" size={12} color={theme.accent} />}
                      </Pressable>
                    ))}
                  </Rise>
                )}
              </View>
            </View>
            {friendsData.length > 0 && (
              <View style={[st.counter, { borderColor: `rgba(${theme.accentRgb}, 0.08)` }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[st.counterBig, { color: theme.accent }]}>{freeFriends.length} friends free</Text>
                  <Text style={[st.counterSub, { color: theme.accent }]}>right now · good time to link up</Text>
                </View>
                <View style={{ flexDirection: 'row' }}>
                  {freeFriends.slice(0, 3).map((f, idx) => (
                    <View key={f.id} style={[st.counterFace, idx > 0 && { marginLeft: -9 }]}><Text style={st.counterFaceTxt}>{f.initials}</Text></View>
                  ))}
                </View>
              </View>
            )}
            {quickFriends.map((f, i) => (
              <Rise key={f.id} delay={160 + i * 40}>
                <Pressable style={[st.friend, st.cardShadow]} onPress={() => setProfileId(f.id)}>
                  <Dot status={f.status} />
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' }}>
                    <View style={{ width: '100%', flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={st.fName}>{f.name}</Text>
                      {f.fav && <Text style={{ color: '#FFC233', fontSize: 13, marginLeft: 6 }}>★</Text>}
                    </View>
                    {f.locShared && f.dist > 0
                      ? <Text style={st.fLoc}>{f.loc} · <Text style={[st.fDist, { color: theme.accent }]}>{dist(f.dist)}</Text></Text>
                      : f.locShared
                        ? <Text style={st.fLoc}>{f.loc}</Text>
                        : null}
                  </View>
                  {!!f.timer && <Text style={[st.timer, f.status !== 'free' && st.timerAway]}>{f.timer}</Text>}
                </Pressable>
              </Rise>
            ))}
            {friendsData.length === 0
              ? <EmptyState emoji="👋" title="No friends yet" sub="Add friends to see who's free to hang. Head to the Circles tab to add by phone number." />
              : (
                <Pressable hitSlop={8} onPress={() => router.push('/circles')}>
                  <Text style={[st.seeAll, { color: theme.accent }]}>See all friends →</Text>
                </Pressable>
              )}
          </View>

          {/* UPCOMING — compact plan previews (needs-response first), pling responses below */}
          <View style={{ display: feed === 'invites' ? 'flex' : 'none' }}>
            {upcoming.length === 0 && <Text style={st.empty}>No upcoming plans — start a hangout or join one.</Text>}
            {upcoming.map((u) => {
              const isHost = u.badge === 'hosting';
              const planId = u.id; // UPCOMING_MOCK ids reference homePlans directly; live ids are hangout ids
              const handleLong = () => {
                if (isHost) {
                  Alert.alert('Delete event', `Delete "${u.name}"? This can't be undone.`, [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => deletePlanFromHome(planId) },
                  ]);
                } else {
                  Alert.alert('Leave event', `Leave "${u.name}"? You'll be removed from the guest list.`, [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Leave', style: 'destructive', onPress: () => leavePlanFromHome(planId) },
                  ]);
                }
              };
              return <UpcomingCard key={u.id} u={u} onPress={() => setEvId(u.id)} onLongPress={handleLong} />;
            })}

            {responses.length > 0 && <Text style={st.invSection}>RESPONSES</Text>}
            {responses.map((r) => (
              <View key={r.id} style={[st.invCard, st.cardShadow]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 12 }}>
                  <View style={[st.invIcon, { backgroundColor: r.yes ? 'rgba(32, 201, 151,0.12)' : '#f6eef1' }]}><Text style={{ fontSize: 21 }}>{r.e}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={st.invTitle}>{r.text}</Text>
                    <Text style={st.invSub}>{r.m}</Text>
                  </View>
                  <Text style={[st.invPill, r.yes
                    ? { color: colors.free, backgroundColor: 'rgba(32, 201, 151,0.14)' }
                    : { color: colors.textGray, backgroundColor: '#f6eef1' }]}>
                    {r.yes ? '✓ Accepted' : "✕ Can't"}
                  </Text>
                </View>
              </View>
            ))}

          </View>
        </FadeUp>

        <View style={{ height: 180 }} />
      </ScrollView>

      {/* FAB — hidden while Busy, bounces up when Available */}
      <AP style={[st.fab, { backgroundColor: theme.accent, shadowColor: theme.accent }, { bottom: Math.max(80, 58 + insets.bottom) + 14 }, fabStyle]} pointerEvents={available ? 'auto' : 'none'} onPress={() => setChooserOpen(true)}>
        <Text style={st.fabTxt}>+ Start a hangout</Text>
      </AP>

      <Toast msg={toast} onDone={() => setToast('')} bottom={84 + insets.bottom} />

      {/* today reminder — soonest plan you're going to / hosting today */}
      {banner && (
        <TodayBanner
          item={banner} topInset={insets.top}
          onPress={() => { setBanner(null); router.push('/plans'); }}
          onDone={() => setBanner(null)}
        />
      )}

      {/* duration picker */}
      <ProfileSheet
        name={profFriend?.name ?? null}
        onClose={() => setProfileId(null)}
        profileData={USE_FIREBASE ? (profFriend ? profileFromMock(profFriend) : null) : undefined}
        favorite={USE_FIREBASE ? favSet.has(profFriend?.id ?? '') : undefined}
        onToggleFavorite={USE_FIREBASE && uid ? (on) => {
          if (profFriend) toggleFavorite(uid, profFriend.id, on).catch(() => {});
        } : undefined}
        onPling={USE_FIREBASE && uid ? (activity) => {
          if (!profFriend) return;
          const myName = me?.name ?? 'Someone';
          sendPling({ toUid: profFriend.id, fromUid: uid, fromName: myName, emoji: '👋', text: `${myName} wants to hang · ${activity}`, action: 'Reply', activity }).catch(() => {});
          flash(`Plinged ${profFriend.name.split(' ')[0]} · ${activity}`);
        } : undefined}
        onRemove={USE_FIREBASE && uid ? () => {
          if (profFriend) removeFriend(uid, profFriend.id).catch(() => {});
        } : undefined}
      />

      <AnimatedSheet visible={durOpen} onClose={() => setDurOpen(false)}>
        <Text style={st.sheetTitle}>How long are you free?</Text>
        {DURS.map((d) => {
          const sel = durLabel === (d.secs == null ? 'Until I turn it off' : 'Free for ' + d.label);
          return (
            <Pressable key={d.label} style={st.durOpt} onPress={() => pickDur(d)}>
              <Text style={[st.durOptTxt, sel && { color: theme.accent }]}>{d.label === 'Until I turn it off' ? 'Until I turn it off' : d.label}</Text>
              {sel && <Ionicons name="checkmark" size={18} color={theme.accent} />}
            </Pressable>
          );
        })}
        <View style={st.durCustomRow}>
          <TextInput style={st.durCustomInput} placeholder="Custom — e.g. 90 min" placeholderTextColor={colors.textGray} value={customDur} onChangeText={setCustomDur} maxLength={18} returnKeyType="done" onSubmitEditing={setCustomDuration} />
          <Pressable style={[st.durSetBtn, { backgroundColor: theme.accent }]} onPress={setCustomDuration}><Text style={st.durSetTxt}>Set</Text></Pressable>
        </View>
        <View style={{ height: 10 }} />
      </AnimatedSheet>

      {/* chooser */}
      <AnimatedSheet visible={chooserOpen} onClose={() => setChooserOpen(false)} variant="chooser" scroll={false}>
        <View style={[st.suggBanner, { backgroundColor: `rgba(${theme.accentRgb}, 0.08)`, borderColor: `rgba(${theme.accentRgb}, 0.28)` }]}>
          <View style={{ flex: 1 }}>
            <Text style={[st.suggT1, { color: theme.accent }]}>⚡ SUGGESTED</Text>
            <Text style={st.suggT2}>RPAC Gym</Text>
          </View>
          <Pressable style={[st.suggSend, { backgroundColor: theme.accent }]} onPress={pickSuggestion}>
            <Ionicons name="arrow-forward" size={20} color="#fff" />
          </Pressable>
        </View>
        <Text style={st.catDivider}>Or choose a category</Text>
        <View style={st.catGrid}>
          {[['🍔', 'Food'], ['☕', 'Coffee'], ['📚', 'Study'], ['🎮', 'Games']].map(([e, l]) => (
            <Pressable key={l} style={st.catBtn} onPress={() => pickCat(e, l)}>
              <Text style={{ fontSize: 22 }}>{e}</Text><Text style={st.catTxt}>{l}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable style={[st.catBtn, st.catCustom]} onPress={openCustom}>
          <Text style={{ fontSize: 22 }}>✏️</Text><Text style={st.catTxt}>Custom</Text>
        </Pressable>
      </AnimatedSheet>

      {/* create form */}
      <AnimatedSheet visible={formOpen} onClose={() => setFormOpen(false)}>
        <Text style={st.sheetTitle}>Start a hangout</Text>
        <Text style={st.chLabel}>WHAT ARE YOU DOING?</Text>
        <View style={st.chActs}>
          {CH_EMOJIS.map((e) => (
            <Pressable key={e} style={[st.chEmoji, chEmoji === e && st.chEmojiSel, chEmoji === e && { borderColor: theme.accent, backgroundColor: `rgba(${theme.accentRgb}, 0.07)` }]} onPress={() => setChEmoji(e)}><Text style={{ fontSize: 22 }}>{e}</Text></Pressable>
          ))}
        </View>
        <TextInput style={st.input} placeholder="Name it (e.g. Coffee run)" placeholderTextColor={colors.textGray} value={chName} onChangeText={setChName} />
        <Text style={st.chLabel}>WHERE?</Text>
        <TextInput style={st.input} placeholder="Add a place" placeholderTextColor={colors.textGray} value={chPlace} onChangeText={setChPlace} />
        <Text style={st.chLabel}>WHEN?</Text>
        <View style={st.whenRow}>
          <DateTimeField mode="date" value={chWhenDate} minimumDate={new Date()} onChange={(d) => setChWhenDate((prev) => { const n = new Date(d); n.setHours(prev.getHours(), prev.getMinutes(), 0, 0); return n; })} />
          <DateTimeField mode="time" value={chWhenDate} onChange={(d) => setChWhenDate((prev) => { const n = new Date(prev); n.setHours(d.getHours(), d.getMinutes(), 0, 0); return n; })} />
        </View>
        <Text style={st.chLabel}>HOW LONG?</Text>
        <View style={st.durRow}>
          <Pressable style={[st.durStep, { borderColor: theme.accent }]} onPress={() => setChDurMins((m) => Math.max(15, m - 15))} hitSlop={6}><Text style={[st.durStepTxt, { color: theme.accent }]}>−</Text></Pressable>
          <Text style={st.durVal}>{fmtDur(chDurMins)}</Text>
          <Pressable style={[st.durStep, { borderColor: theme.accent }]} onPress={() => setChDurMins((m) => Math.min(480, m + 15))} hitSlop={6}><Text style={[st.durStepTxt, { color: theme.accent }]}>+</Text></Pressable>
        </View>
        <Text style={st.chLabel}>WHO'S COMING?</Text>
        {/* auto-recommended invitees on top — free friends first, one tap to add */}
        {recommended.length > 0 && (
          <>
            <Text style={[st.suggInviteLbl, { color: theme.accent }]}>⚡ SUGGESTED</Text>
            <View style={st.pillWrap}>
              {recommended.map((f) => {
                const on = added.has(f.id);
                return (
                  <Pressable key={f.id} style={[st.pill, on && st.pillOn, on && { backgroundColor: theme.accent, borderColor: theme.accent }]}
                    onPress={() => setAdded((s) => { const n = new Set(s); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n; })}>
                    <Text style={[st.pillTxt, on && { color: '#fff' }]}>{on ? '✓ ' : '+ '}{f.name.split(' ')[0]}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
        {!USE_FIREBASE && (
          <View style={st.pillWrap}>
            {INVITE_PILLS.map((p) => {
              const on = pills.has(p.label);
              return (
                <Pressable key={p.label} style={[st.pill, p.near && !on && st.pillNear, on && st.pillOn, on && { backgroundColor: theme.accent, borderColor: theme.accent }]}
                  onPress={() => setPills((s) => { const n = new Set(s); n.has(p.label) ? n.delete(p.label) : n.add(p.label); return n; })}>
                  <Text style={[st.pillTxt, on && { color: '#fff' }]}>{on ? '✓ ' : '+ '}{p.label}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
        <Pressable style={[st.allBtn, { borderColor: theme.accent }]} onPress={() => setSearchOpen((o) => !o)}><Text style={[st.allBtnTxt, { color: theme.accent }]}>{searchOpen ? 'Close friend search' : (USE_FIREBASE ? 'Choose friends' : 'Search all friends')}</Text></Pressable>
        {searchOpen && (
          <View style={{ marginTop: 10 }}>
            <TextInput style={[st.input, { marginTop: 0, marginBottom: 10 }]} placeholder="🔍  Search friends" placeholderTextColor={colors.textGray} value={query} onChangeText={setQuery} />
            <View style={st.sortRow}>
              <Text style={st.sortLabel}>ALL FRIENDS</Text>
              <View>
                <Pressable style={[st.sortChip, { backgroundColor: `rgba(${theme.accentRgb}, 0.09)` }]} onPress={() => setChSortOpen((o) => !o)}><Text style={[st.sortChipTxt, { color: theme.accent }]}>{SORT_LABEL[chSort]}</Text><Text style={[st.sortTri, { color: theme.accent }]}>▾</Text></Pressable>
                {chSortOpen && (
                  <Rise duration={D.riseMenu} style={[st.sortMenu, { shadowColor: theme.accent }]}>
                    {(['rec', 'dist', 'time'] as SortMode[]).map((m) => (
                      <Pressable key={m} style={[st.sortOpt, m === chSort && { backgroundColor: `rgba(${theme.accentRgb}, 0.09)` }]} onPress={() => { setChSort(m); setChSortOpen(false); }}>
                        <Text style={[st.sortOptTxt, m === chSort && { color: theme.accent }]}>{SORT_LABEL[m]}</Text>
                        {m === chSort && <Ionicons name="checkmark" size={12} color={theme.accent} />}
                      </Pressable>
                    ))}
                  </Rise>
                )}
              </View>
            </View>
            {sortedSearch.length === 0 && <Text style={st.empty}>{USE_FIREBASE ? 'No friends yet — add some on the Circles tab' : 'No friends match'}</Text>}
            {sortedSearch.map((f) => {
              const on = added.has(f.id);
              return (
                <View key={f.id} style={st.frow}>
                  <Avatar initials={f.initials} size={38} color={f.avatarColor} uri={f.avatarUri} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.frowN}>{f.name}</Text>
                    <Text style={[st.frowS, f.free && { color: colors.free, fontWeight: '600' }]}>{f.sub}{f.dist > 0 && <Text style={st.frowDist}> · {dist(f.dist)}</Text>}</Text>
                  </View>
                  <Pressable style={[st.addBtn, !on && { backgroundColor: theme.accent }, on && st.addBtnOn]} onPress={() => setAdded((s) => { const n = new Set(s); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n; })}>
                    <Text style={[st.addBtnTxt, on && { color: colors.free }]}>{on ? 'Added ✓' : 'Add'}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}
        <Pressable style={[st.createBtn, { backgroundColor: theme.accent }]} onPress={createHangoutNow}><Text style={st.createTxt}>Create hangout</Text></Pressable>
        <View style={{ height: 10 }} />
      </AnimatedSheet>

      {/* settings */}
      <RoutineEditor visible={rtOpen} mode={rtMode} initial={rtInitial} onClose={closeRoutine} onSave={saveRoutine} onDelete={deleteRoutine} friends={inviteList} />
      <CalendarSheet visible={calSheetOpen} onClose={closeCalSheet} connected={cal.connected} onConnectApple={onConnectApple} onDisconnect={onDisconnectCal} />

      <HomeEventModal plan={evPlan} onClose={() => setEvId(null)} onRsvp={rsvpPlan} onDelete={deletePlanFromHome} onLeave={leavePlanFromHome} onNudge={nudgePlan} onSaveNote={savePlanNote} flash={flash} topInset={insets.top} />

      <AnimatedSheet visible={setOpen} onClose={() => setSetOpen(false)}>
        <SetSlide key={setView}>
          {setView === 'main' && (
            <>
              <Text style={st.setTitle}>Settings</Text>
              <View style={{ marginTop: 16, rowGap: 10 }}>
                {([['👤', 'Account', 'Profile, phone number, sign out', 'account'], ['🎨', 'Appearance', 'Accent color & theme', 'appearance'], ['📅', 'Schedule & Availability', 'Calendar sync, recurring routines', 'schedule'], ['🔔', 'Notifications', 'Pings, nudges, sounds', 'notif'], ['🔒', 'Privacy', 'Location, who can see you', 'privacy']] as const).map(([e, a, b, v]) => (
                  <Pressable key={v} style={[st.menurow, { shadowColor: theme.accent }]} onPress={() => setSetView(v)}>
                    <View style={[st.mi, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 20 }}>{e}</Text></View>
                    <View style={{ flex: 1 }}><Text style={st.menuA}>{a}</Text><Text style={st.menuB}>{b}</Text></View>
                    <Text style={st.menuChev}>›</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}
          {setView === 'account' && (
            <>
              <SubHead title="Account" onBack={() => setSetView('main')} />
              <View style={{ alignItems: 'center', marginVertical: 6 }}>
                <View>
                  <Avatar initials={initialsOf(nameVal)} size={88} uri={photo ?? me?.photoURL} />
                  <Pressable style={[st.acctCam, { backgroundColor: theme.accent }]} onPress={pickPhoto}><Ionicons name="camera" size={15} color="#fff" /></Pressable>
                </View>
                <Pressable hitSlop={12} onPress={pickPhoto}><Text style={[st.acctChange, { color: theme.accent }]}>Change photo</Text></Pressable>
              </View>
              {editingName ? (
                <TextInput style={st.input} value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={colors.textGray} autoFocus onBlur={() => { saveName(name); setEditingName(false); }} onSubmitEditing={() => { saveName(name); setEditingName(false); }} returnKeyType="done" />
              ) : (
                <SetRow icon="👤" t="Display name" s="Tap to edit · how friends see you" onPress={() => { setName(nameVal || 'You'); setEditingName(true); }} right={<Text style={st.rowVal}>{nameVal || 'You'}</Text>} />
              )}
              <SetRow icon="📱" t="Phone number" s="Used to find your contacts" right={<Text style={st.rowVal}>{fmtPhone(user?.phoneNumber)}</Text>} />
              {USE_FIREBASE && uid && (
                <SetRow icon="🧪" t="Fake dev data" s="Show demo friends, plans & plings" right={
                  <Toggle on={!!me?.devData} onToggle={() => {
                    if (devBusy) return;
                    const next = !me?.devData;
                    setDevBusy(true);
                    // flip the flag first → the toggle slides immediately; seed/unseed runs after
                    setUserField({ devData: next }).catch(() => {});
                    (next ? seedDemo(uid) : unseedDemo(uid))
                      .then(() => flash(next ? 'Demo data added ✓' : 'Demo data cleared'))
                      .catch((e: any) => flash('Failed: ' + (e?.message ?? '')))
                      .finally(() => setDevBusy(false));
                  }} />
                } />
              )}
              <Pressable style={st.signout} onPress={async () => {
                if (!USE_FIREBASE) { flash('Sign out works once the backend is on'); return; }
                try {
                  if (uid) await unregisterPush(uid); // drop this device's push token so the next user doesn't get your pings
                  await signOut(auth); /* useAuth → uid null → _layout redirects to /auth */
                } catch (e: any) { flash('Sign out failed: ' + (e?.message ?? '')); }
              }}><Text style={st.signoutTxt}>Sign out</Text></Pressable>
            </>
          )}
          {setView === 'appearance' && (
            <>
              <SubHead title="Appearance" onBack={() => setSetView('main')} />
              <Text style={st.setSub}>Pick an accent color for Pling</Text>
              <Text style={st.setLabel}>THEME</Text>
              <View style={st.thmGrid}>
                {THEME_ORDER.map((k: ThemeKey) => {
                  const t = THEMES[k];
                  const sel = savedTheme === k;
                  return (
                    <Pressable key={k} style={[st.thmCard, st.cardShadow, sel && { borderColor: theme.accent }]} onPress={() => { setTheme(k); flash(t.name + ' theme applied 🎨'); }}>
                      <LinearGradient colors={t.grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.thmDot} />
                      <Text style={st.thmName}>{t.name}</Text>
                      {sel && <Ionicons name="checkmark" size={17} color={theme.accent} />}
                    </Pressable>
                  );
                })}
              </View>
              <Pressable style={st.thmDone} onPress={() => setSetOpen(false)}>
                <LinearGradient colors={theme.grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                <Text style={st.thmDoneTxt}>Done</Text>
              </Pressable>
            </>
          )}
          {setView === 'schedule' && (
            <>
              <SubHead title="Schedule & Availability" onBack={() => setSetView('main')} />
              <View style={[st.calBanner, { shadowColor: theme.accent }]}>
                <View style={[st.calIcon, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 20 }}>📅</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={st.calT}>Sync your calendar</Text>
                  {cal.connected ? (
                    <View style={st.calSyncedRow}><View style={st.greenDot} /><Text style={st.calS}>{cal.count} calendar{cal.count === 1 ? '' : 's'} synced</Text></View>
                  ) : (
                    <Text style={st.calS}>Auto-set busy during classes and events</Text>
                  )}
                </View>
                <Pressable style={[st.connectBtn, { backgroundColor: theme.accent }]} onPress={openCalSheet}><Text style={st.connectTxt}>{cal.connected ? 'Manage' : 'Connect'}</Text></Pressable>
              </View>
              {cal.connected && (
                <View style={st.calSources}>
                  <View style={st.greenDot} />
                  <Text style={st.calSourceTxt}>Apple Calendar</Text>
                </View>
              )}
              <Text style={st.setLabel}>RECURRING ROUTINES</Text>
              {routinesData.map((r, i) => (
                <Pressable key={r.id} style={[st.routine, st.cardShadow]} onPress={() => openEditRoutine(r)}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 12, marginBottom: 12 }}>
                    <View style={[st.rIcon, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 23 }}>{r.emoji}</Text></View>
                    <View style={{ flex: 1 }}><Text style={st.rTitle}>{r.name}</Text><Text style={st.rWhen}>{r.when}</Text></View>
                    <Toggle on={r.on} onToggle={() => (isLive ? updateRoutine(uid!, r.id, { on: !r.on }).catch((e: any) => flash("Couldn't update — " + (e?.message ?? ''))) : setRoutines((rs) => rs.map((x, j) => (j === i ? { ...x, on: !x.on } : x))))} />
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View style={{ flexDirection: 'row', columnGap: 5 }}>
                      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, di) => (<View key={di} style={[st.day, r.days.includes(di) && st.dayOn, r.days.includes(di) && { backgroundColor: theme.accent }]}><Text style={[st.dayTxt, r.days.includes(di) && { color: '#fff' }]}>{d}</Text></View>))}
                    </View>
                    <View style={{ flexDirection: 'row' }}>{r.friends.map((i2, idx) => <View key={i2} style={[st.joiner, { backgroundColor: `rgba(${theme.accentRgb}, 0.14)` }, idx > 0 && { marginLeft: -8 }]}><Text style={[st.joinerTxt, { color: theme.accent }]}>{initialsById.get(i2) ?? i2}</Text></View>)}</View>
                  </View>
                </Pressable>
              ))}
              <Pressable style={st.addRoutine} onPress={openNewRoutine}><Text style={[st.addRoutineTxt, { color: theme.accent }]}>+ New routine</Text></Pressable>

              {/* Personal weekly availability — derived from your routines (busy blocks). */}
              <Text style={st.setLabel}>YOUR WEEK</Text>
              <View style={[st.schedCard, st.cardShadow]}>
                <View style={st.schedRow}>
                  <View style={st.schedDayCol} />
                  {SLOT_LABELS.map((c) => <Text key={c} style={st.schedHead}>{c}</Text>)}
                </View>
                {routinesToGrid(routinesData).map((row, r) => (
                  <View key={r} style={st.schedRow}>
                    <Text style={[st.schedDayCol, st.schedDay]}>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][r]}</Text>
                    {row.split('').map((ch, c) => <View key={c} style={[st.schedCell, { backgroundColor: ch === 'b' ? '#c4bcc8' : ch === 'm' ? '#FFD24D' : colors.free }]} />)}
                  </View>
                ))}
                <View style={st.schedLegend}>
                  {([[colors.free, 'Free'], ['#FFD24D', 'Partly'], ['#c4bcc8', 'Full']] as const).map(([bg, l]) => (
                    <View key={l} style={st.schedLeg}><View style={[st.schedSw, { backgroundColor: bg }]} /><Text style={st.schedLegTxt}>{l}</Text></View>
                  ))}
                </View>
              </View>
              <View style={{ height: 20 }} />
            </>
          )}
          {setView === 'notif' && (
            <>
              <SubHead title="Notifications" onBack={() => setSetView('main')} />
              <SetRow icon="⚡" t="Plings" s="When a friend pings you" right={<Toggle on={notif.plings} onToggle={() => toggleNotif('plings')} />} />
              <SetRow icon="👋" t="Nudges" s="Friends nudging you to hang" right={<Toggle on={notif.nudges} onToggle={() => toggleNotif('nudges')} />} />
              <SetRow icon="🔊" t="Sounds" s="Play a sound on alerts" right={<Toggle on={notif.sounds} onToggle={() => toggleNotif('sounds')} />} />
              <SetRow icon="🌙" t="Quiet hours" s="Mute 11pm – 8am" right={<Toggle on={notif.quiet} onToggle={() => toggleNotif('quiet')} />} />
            </>
          )}
          {setView === 'privacy' && (
            <>
              <SubHead title="Privacy" onBack={() => setSetView('main')} />
              <SetRow icon="📍" t="Share location" s="Off by default · per-friend" right={<Toggle on={priv.location} onToggle={toggleShareLocation} />} />
              <SetRow icon="🟢" t="Show me as active" s="Let friends see you're online" right={<Toggle on={priv.active} onToggle={() => togglePriv('active')} />} />
              <SetRow icon="👁️" t="Read receipts" s="Show when you've seen a ping" right={<Toggle on={priv.receipts} onToggle={() => togglePriv('receipts')} />} />
            </>
          )}
        </SetSlide>
        <View style={{ height: 10 }} />
      </AnimatedSheet>
    </SafeAreaView>
  );
}

/* ---- settings sub-view entrance: opacity+translateX 26→0 over 280ms bezier(0.32,0.72,0,1) ---- */
function SetSlide({ children }: { children: React.ReactNode }) {
  const p = useSharedValue(0);
  useEffect(() => { p.value = withTiming(1, { duration: D.setSlide, easing: SHEET }); }, []); // eslint-disable-line
  const s = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateX: 26 * (1 - p.value) }] }));
  return <Animated.View style={s}>{children}</Animated.View>;
}

function SubHead({ title, onBack }: { title: string; onBack: () => void }) {
  const { theme } = useTheme();
  return (
    <View style={st.subHead}>
      <Pressable style={st.backBtn} onPress={onBack}><Ionicons name="chevron-back" size={20} color={theme.accent} /></Pressable>
      <Text style={[st.setTitle, { textAlign: 'left', flex: 1, marginBottom: 0 }]}>{title}</Text>
    </View>
  );
}
function SetRow({ icon, t, s, right, onPress }: { icon: string; t: string; s: string; right: React.ReactNode; onPress?: () => void }) {
  const { theme } = useTheme();
  const inner = (
    <>
      <View style={[st.calIcon, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 20 }}>{icon}</Text></View>
      <View style={{ flex: 1 }}><Text style={st.calT}>{t}</Text><Text style={st.calS}>{s}</Text></View>
      {right}
    </>
  );
  return onPress
    ? <Pressable style={[st.calBanner, { shadowColor: theme.accent }]} onPress={onPress}>{inner}</Pressable>
    : <View style={[st.calBanner, { shadowColor: theme.accent }]}>{inner}</View>;
}

/* ---- Upcoming tab: compact plan preview (Plans-tab card style, tightened) ---- */
function UpcomingCard({ u, onPress, onLongPress }: { u: UpItem; onPress: () => void; onLongPress?: () => void }) {
  const { theme } = useTheme();
  const badge = u.badge === 'hosting' ? { label: 'Hosting', color: colors.free, bg: 'rgba(32, 201, 151,0.14)' }
    : u.badge === 'going' ? { label: 'Going', color: colors.free, bg: 'rgba(32, 201, 151,0.14)' }
    : u.badge === 'maybe' ? { label: 'Maybe', color: '#c98a00', bg: 'rgba(255,204,51,0.2)' }
    : u.badge === 'cant' ? { label: "Can't", color: '#e23b3b', bg: 'rgba(255,90,90,0.14)' }
    : null; // respond → pulsing pill
  return (
    <Pressable style={[st.upcCard, st.cardShadow, u.badge === 'cant' && { opacity: 0.58 }]} onPress={onPress} onLongPress={onLongPress} delayLongPress={400}>
      <View style={[st.invIcon, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 21 }}>{u.emoji}</Text></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.upcName}>{u.name}</Text>
        <Text style={[st.upcWhen, { color: theme.accent }]}>{u.when}</Text>
        <Text style={st.upcLoc}>{u.loc}</Text>
        <View style={{ flexDirection: 'row', marginTop: 7 }}>
          {u.faces.slice(0, 5).map((i, k) => (
            <LinearGradient key={i + k} colors={['#ff8a5c', '#9a5cf0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[st.invFace, k > 0 && { marginLeft: -8 }]}>
              <Text style={st.invFaceTxt}>{i}</Text>
            </LinearGradient>
          ))}
          {u.faces.length > 5 && <View style={[st.invFace, { marginLeft: -8, backgroundColor: '#ece2e8' }]}><Text style={[st.invFaceTxt, { color: colors.textGray }]}>+{u.faces.length - 5}</Text></View>}
        </View>
      </View>
      {badge
        ? <View style={[st.upcBadge, { backgroundColor: badge.bg }]}><Text style={[st.upcBadgeTxt, { color: badge.color }]}>• {badge.label}</Text></View>
        : <RespondPulse />}
    </Pressable>
  );
}

/* Pulsing "Respond" pill — same treatment as the Plans tab badge. */
function RespondPulse() {
  const { theme } = useTheme();
  const sh = useSharedValue(0);
  useEffect(() => { sh.value = withRepeat(withSequence(withTiming(1, { duration: 1200, easing: EASE }), withTiming(0, { duration: 1200, easing: EASE })), -1); }, []); // eslint-disable-line
  const s = useAnimatedStyle(() => ({ shadowRadius: 12 + sh.value * 6, shadowOpacity: 0.32 + sh.value * 0.23 }));
  return (
    <Animated.View style={[st.upcBadge, { backgroundColor: theme.accent, shadowColor: theme.accent, shadowOffset: { width: 0, height: 4 }, elevation: 6 }, s]}>
      <Text style={[st.upcBadgeTxt, { color: '#fff' }]}>• Respond</Text>
    </Animated.View>
  );
}

/* ---- Event detail modal (Home tab — same as Plans tab EventModal) ---- */
function HomeEventModal({ plan, onClose, onRsvp, onDelete, onLeave, onNudge, onSaveNote, flash, topInset }: { plan: MockPlan | null; onClose: () => void; onRsvp: (id: string, c: PlanStatus) => void; onDelete: (id: string) => void; onLeave: (id: string) => void; onNudge: (id: string) => void; onSaveNote: (id: string, note: string) => void; flash: (m: string) => void; topInset: number }) {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(!!plan);
  const [disp, setDisp] = useState<MockPlan | null>(plan);
  const [tab, setTab] = useState<'going' | 'maybe' | 'other'>('going');
  const [note, setNote] = useState('');
  const [nudged, setNudged] = useState(false);
  const ty = useSharedValue(1);
  useEffect(() => { if (plan) { setDisp(plan); } }, [plan]);
  useEffect(() => {
    if (plan) { setMounted(true); setTab('going'); setNote(plan.note ?? ''); setNudged(false); ty.value = withTiming(0, { duration: 360, easing: SHEET }); }
    else if (mounted) { ty.value = withTiming(1, { duration: 360, easing: SHEET }, (f) => f && runOnJS(setMounted)(false)); }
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
            <View style={[st.evStatuspill, { backgroundColor: 'rgba(32, 201, 151,0.14)' }]}><Text style={[st.evStatusDot, { color: colors.free }]}>•</Text><Text style={[st.evStatusTxt, { color: colors.free }]}>You're hosting</Text></View>
          ) : (
            <>
              <Text style={st.evMyrsvpLabel}>YOUR RSVP</Text>
              <View style={st.evMyrsvp}>
                {(['going', 'maybe', 'cant'] as const).map((r) => {
                  const active = myStatus === r;
                  const col = r === 'going' ? colors.free : r === 'maybe' ? '#c98a00' : '#d9534f';
                  return (
                    <Pressable key={r} style={[st.evMyrsvpBtn, active && st.evMyrsvpActive]} onPress={() => { onRsvp(p.id, r); setTab(r === 'cant' ? 'other' : r); }}>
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

/* On-open reminder for your soonest plan today. A real card with an accent edge for contrast against
   the lavender bg: tap the body to open it in Plans, tap × or swipe it (up / left / right) to dismiss.
   Auto-dismisses after ~6s IF untouched — the first touch/drag cancels the timer so it stays while
   you read or act on it. */
const TODAY_AUTO_MS = 6000;
function TodayBanner({ item, topInset, onPress, onDone }: { item: UpItem; topInset: number; onPress: () => void; onDone: () => void }) {
  const { theme } = useTheme();
  const enter = useSharedValue(0);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelAuto = () => { if (autoTimer.current) { clearTimeout(autoTimer.current); autoTimer.current = null; } };

  const autoDismiss = () => {
    ty.value = withTiming(-140, { duration: 280, easing: EASE });
    enter.value = withTiming(0, { duration: 280, easing: EASE }, (f) => f && runOnJS(onDone)());
  };
  useEffect(() => {
    enter.value = withTiming(1, { duration: 380, easing: SHEET });
    autoTimer.current = setTimeout(autoDismiss, TODAY_AUTO_MS);
    return cancelAuto;
  }, []); // eslint-disable-line

  const flingX = (dir: number) => {
    'worklet';
    tx.value = withTiming(dir * 480, { duration: 240, easing: EASE });
    enter.value = withTiming(0, { duration: 240, easing: EASE }, (f) => f && runOnJS(onDone)());
  };
  const flingUp = () => {
    'worklet';
    ty.value = withTiming(-160, { duration: 220, easing: EASE });
    enter.value = withTiming(0, { duration: 220, easing: EASE }, (f) => f && runOnJS(onDone)());
  };

  const pan = Gesture.Pan()
    .onBegin(() => { runOnJS(cancelAuto)(); }) // any touch keeps the card up — no auto-fade mid-read
    .onUpdate((e) => { tx.value = e.translationX; ty.value = Math.min(e.translationY, 16); })
    .onEnd((e) => {
      if (e.translationY < -45 || e.velocityY < -750) flingUp();
      else if (Math.abs(e.translationX) > 90 || Math.abs(e.velocityX) > 800) flingX(e.translationX >= 0 ? 1 : -1);
      else { tx.value = withSpring(0); ty.value = withSpring(0); }
    });

  const s = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateX: tx.value }, { translateY: -72 * (1 - enter.value) + ty.value }],
  }));

  const faces = item.faces.filter((f) => f !== 'ME'); // who else is going (you're implicit)
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[st.todayBanner, { top: topInset + 8, shadowColor: theme.accent, borderLeftColor: theme.accent }, s]}>
        <View style={st.tbHead}>
          <View style={[st.tbIcon, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 19 }}>{item.emoji}</Text></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.tbTitle} numberOfLines={1}>{item.name}</Text>
            <Text style={st.tbMeta} numberOfLines={1}>🕒 {item.when}{item.loc ? `  ·  📍 ${item.loc}` : ''}</Text>
          </View>
          <Pressable onPress={onDone} hitSlop={10} style={st.tbClose}><Ionicons name="close" size={15} color={colors.textGray} /></Pressable>
        </View>
        <Pressable style={st.tbFoot} onPress={onPress}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 }}>
            {faces.length > 0 && (
              <View style={{ flexDirection: 'row', marginRight: 8 }}>
                {faces.slice(0, 5).map((i, idx) => (
                  <LinearGradient key={i + idx} colors={['#ff8a5c', '#9a5cf0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[st.invFace, idx > 0 && { marginLeft: -8 }]}>
                    <Text style={st.invFaceTxt}>{i}</Text>
                  </LinearGradient>
                ))}
              </View>
            )}
            <Text style={[st.tbGoing, { color: theme.accent }]} numberOfLines={1}>
              {faces.length > 0 ? `${faces.length} going` : 'Tap for details'}
            </Text>
          </View>
          <Text style={[st.tbView, { color: theme.accent }]}>View ›</Text>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

function InviteCard({ h, onRsvp }: { h: MockHangout; onRsvp: (id: string, c: You) => void }) {
  const { theme } = useTheme();
  const pill = { host: 'Hosting', going: 'Going', maybe: 'Maybe', cant: "Can't", invited: '' }[h.you];
  const isInvited = h.you === 'invited';
  return (
    <View style={[st.invCard, st.cardShadow, h.you === 'cant' && { opacity: 0.58 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 12 }}>
        <View style={[st.invIcon, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}><Text style={{ fontSize: 21 }}>{h.emoji}</Text></View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 8 }}>
            <Text style={st.invTitle}>{h.title}</Text>
            {!isInvited && pill ? <Text style={[st.invPill, pillStyle(h.you, theme)]}>{pill}</Text> : null}
          </View>
          <Text style={st.invSub}>
            {isInvited ? `${h.host} invited you · ${h.place}` : `${h.host} · ${h.place} · ${h.when}`}
            {h.group ? ` · 👥 ${h.group}` : ''}
          </Text>
        </View>
      </View>
      {!isInvited && h.going.length > 0 && (
        <View style={st.invFaces}>
          {h.going.map((i, idx) => (
            <LinearGradient key={i + idx} colors={['#ff8a5c', '#9a5cf0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[st.invFace, idx > 0 && { marginLeft: -8 }]}>
              <Text style={st.invFaceTxt}>{i}</Text>
            </LinearGradient>
          ))}
        </View>
      )}
      {h.you !== 'host' && (
        <View style={{ flexDirection: 'row', columnGap: 8, marginTop: 11 }}>
          {/* invites are a two-way call: in or out — no Maybe */}
          {(['going', 'cant'] as You[]).map((c) => {
            const sel = h.you === c;
            return (
              <Pressable key={c} style={[st.invBtn, sel && invBtnSel(c, theme)]} onPress={() => onRsvp(h.id, c)}>
                <Text style={[st.invBtnTxt, sel && { color: '#fff' }]}>{c === 'going' ? 'Going' : "Can't"}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
function pillStyle(y: You, theme: ResolvedTheme) {
  if (y === 'going') return { color: colors.free, backgroundColor: 'rgba(32, 201, 151,0.14)' };
  if (y === 'maybe') return { color: '#c98a00', backgroundColor: 'rgba(255,204,51,0.2)' };
  if (y === 'cant') return { color: '#e23b3b', backgroundColor: 'rgba(255,90,90,0.14)' };
  return { color: theme.accent, backgroundColor: `rgba(${theme.accentRgb}, 0.12)` };
}
function invBtnSel(c: You, theme: ResolvedTheme) {
  // only 'going' / 'cant' are offered as invite buttons (binary call — see RANK note)
  if (c === 'going') return { backgroundColor: theme.accent, borderColor: theme.accent };
  return { backgroundColor: '#ff5a5a', borderColor: '#ff5a5a' };
}

/* ---- toast (opacity + translateY 16→0 over 250ms, visible 2200ms) ---- */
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

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  cardShadow: { shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, paddingHorizontal: 26, paddingBottom: 10 },
  gear: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#e1457e', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  content: { paddingTop: 6, paddingHorizontal: 22 },

  hero: { borderRadius: 26, padding: 22, paddingHorizontal: 20, overflow: 'hidden', shadowOpacity: 1, shadowRadius: 36, shadowOffset: { width: 0, height: 16 }, elevation: 10 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 11, zIndex: 1 },
  heroLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '500', marginBottom: 2 },
  heroStatus: { color: '#fff', fontSize: 25, fontWeight: '700', letterSpacing: -0.4 },
  durationPill: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 13, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  durationText: { color: '#fff', fontSize: 13, fontWeight: '500' },
  chev: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },

  feedHead: { marginTop: 24, marginBottom: 12, alignItems: 'center' },
  segmented: { flexDirection: 'row', backgroundColor: '#f1e7ec', borderRadius: 13, padding: 3, columnGap: 3, width: '100%' },
  segBtn: { flex: 1, paddingVertical: 7, borderRadius: 10, alignItems: 'center' },
  segBtnActive: { backgroundColor: '#fff', shadowColor: '#e1457e', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  segTxt: { fontSize: 13.5, fontWeight: '700', color: colors.textGray },
  segTxtActive: { color: colors.accent },

  sortRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 2, marginBottom: 12, zIndex: 30 },
  sortLabel: { fontSize: 14, fontWeight: '700', color: colors.textGray },
  sortChip: { flexDirection: 'row', alignItems: 'center', columnGap: 5, backgroundColor: 'rgba(224, 90, 132,0.09)', paddingVertical: 6, paddingHorizontal: 11, borderRadius: 11 },
  sortChipTxt: { fontSize: 12.5, fontWeight: '700', color: colors.accent },
  sortTri: { fontSize: 9, color: colors.accent },
  sortMenu: { position: 'absolute', top: 36, right: 0, backgroundColor: '#fff', borderRadius: 14, padding: 6, minWidth: 158, shadowColor: '#e1457e', shadowOpacity: 0.2, shadowRadius: 32, shadowOffset: { width: 0, height: 12 }, elevation: 12, zIndex: 40 },
  sortOpt: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 9, paddingHorizontal: 12, borderRadius: 9 },
  sortOptSel: { backgroundColor: 'rgba(224, 90, 132,0.09)' },
  sortOptTxt: { fontSize: 13.5, fontWeight: '600', color: colors.textDark },

  counter: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.72)', borderWidth: 1, borderColor: 'rgba(224, 90, 132,0.08)', borderRadius: 22, paddingVertical: 15, paddingHorizontal: 18, marginBottom: 12 },
  counterBig: { fontSize: 20, fontWeight: '800', color: colors.accent, letterSpacing: -0.4 },
  counterSub: { fontSize: 12.5, color: colors.accent, opacity: 0.62, marginTop: 2 },
  counterFace: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(32, 201, 151,0.14)', borderWidth: 2.5, borderColor: '#f8f0f3', alignItems: 'center', justifyContent: 'center' },
  counterFaceTxt: { fontSize: 11.5, fontWeight: '700', color: colors.free },

  friend: { backgroundColor: '#fff', borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', columnGap: 14, marginBottom: 12 },
  fName: { fontSize: 16, fontWeight: '600', color: colors.textDark },
  fLoc: { fontSize: 13, color: colors.textGray, marginTop: 1 },
  fDist: { color: colors.accent, fontWeight: '600' },
  seeAll: { textAlign: 'center', paddingVertical: 14, marginTop: 2, color: colors.accent, fontWeight: '700', fontSize: 13.5, letterSpacing: 0.1 },
  timer: { fontSize: 12, fontWeight: '600', color: colors.free, backgroundColor: 'rgba(32, 201, 151,0.1)', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 10, overflow: 'hidden' },
  timerAway: { color: colors.textGray, backgroundColor: '#f6eef1' },

  invSection: { fontSize: 14, fontWeight: '700', color: colors.textGray, marginTop: 4, marginBottom: 12, marginLeft: 2 },
  // Upcoming segment badge — inline filled pill with the urgent count
  segBadge: { minWidth: 17, height: 17, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  segBadgeTxt: { color: '#fff', fontSize: 10.5, fontWeight: '800' },
  // Upcoming compact plan card (Plans-tab card style, tightened for Home)
  upcCard: { flexDirection: 'row', alignItems: 'flex-start', columnGap: 12, backgroundColor: '#fff', borderRadius: 18, padding: 13, marginBottom: 10 },
  upcName: { fontSize: 15, fontWeight: '700', color: colors.textDark },
  upcWhen: { fontSize: 12.5, fontWeight: '700', marginTop: 2 },
  upcLoc: { fontSize: 12, color: colors.textGray, marginTop: 1 },
  upcBadge: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, marginTop: 1 },
  upcBadgeTxt: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.1 },
  // today reminder banner — white card sliding down from the top
  todayBanner: { position: 'absolute', left: 16, right: 16, backgroundColor: '#fff', borderRadius: 18, borderLeftWidth: 5, paddingVertical: 12, paddingLeft: 12, paddingRight: 14, shadowOpacity: 0.22, shadowRadius: 26, shadowOffset: { width: 0, height: 12 }, elevation: 12, zIndex: 50 },
  tbHead: { flexDirection: 'row', alignItems: 'center', columnGap: 11 },
  tbIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tbTitle: { fontSize: 15, fontWeight: '800', color: colors.textDark, letterSpacing: -0.2 },
  tbMeta: { fontSize: 12.5, color: colors.textGray, marginTop: 2 },
  tbClose: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#f4eef2', alignItems: 'center', justifyContent: 'center' },
  tbFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 11, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#efe7ee' },
  tbGoing: { fontSize: 12.5, fontWeight: '700' },
  tbView: { fontSize: 13, fontWeight: '800', marginLeft: 8 },
  invCard: { backgroundColor: '#fff', borderRadius: 18, padding: 14, marginBottom: 12 },
  invIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: 'rgba(224, 90, 132,0.1)', alignItems: 'center', justifyContent: 'center' },
  invTitle: { fontSize: 15.5, fontWeight: '700', color: colors.textDark },
  invSub: { fontSize: 12.5, color: colors.textGray, marginTop: 1 },
  invPill: { fontSize: 10, fontWeight: '700', paddingVertical: 3, paddingHorizontal: 8, borderRadius: 7, overflow: 'hidden' },
  invBtn: { flex: 1, borderWidth: 1.5, borderColor: '#ece2e8', backgroundColor: '#fff', borderRadius: 11, paddingVertical: 9, alignItems: 'center' },
  invBtnTxt: { fontSize: 13, fontWeight: '700', color: colors.textGray },
  empty: { textAlign: 'center', color: colors.textGray, fontSize: 13, paddingVertical: 12 },

  fab: { position: 'absolute', left: 22, right: 22, backgroundColor: colors.accent, borderRadius: 18, padding: 16, alignItems: 'center', shadowColor: '#e1457e', shadowOpacity: 0.5, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  fabTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  toast: { position: 'absolute', left: '50%', backgroundColor: colors.textDark, paddingVertical: 11, paddingHorizontal: 18, borderRadius: 14, maxWidth: '80%', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 30, shadowOffset: { width: 0, height: 10 } },
  toastTxt: { color: '#fff', fontSize: 13, fontWeight: '600', textAlign: 'center' },

  sheetTitle: { fontSize: 20, fontWeight: '800', color: colors.textDark, textAlign: 'center', marginBottom: 6 },
  durOpt: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, padding: 15, marginBottom: 8 },
  durOptTxt: { fontSize: 15.5, fontWeight: '600', color: colors.textDark },
  durCustomRow: { flexDirection: 'row', alignItems: 'center', columnGap: 10, marginTop: 4 },
  durCustomInput: { flex: 1, backgroundColor: '#fff', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16, fontSize: 15, color: colors.textDark },
  durSetBtn: { backgroundColor: colors.accent, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
  durSetTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },

  suggBanner: { flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: 'rgba(224, 90, 132,0.08)', borderWidth: 1.5, borderColor: 'rgba(224, 90, 132,0.28)', borderRadius: 18, padding: 14 },
  suggT1: { fontSize: 11, fontWeight: '700', color: colors.accent, letterSpacing: 0.4 },
  suggT2: { fontSize: 16, fontWeight: '800', color: colors.textDark, marginTop: 1 },
  suggSend: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  catDivider: { textAlign: 'center', fontSize: 12, fontWeight: '600', color: colors.textGray, marginTop: 12, marginBottom: 10 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  catBtn: { width: '47.8%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 10, backgroundColor: '#f8f0f3', borderRadius: 16, paddingVertical: 18 },
  catTxt: { fontSize: 15, fontWeight: '700', color: colors.textDark },
  catCustom: { width: '100%', marginTop: 10, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#f3d9e4' },

  chLabel: { fontSize: 12, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginTop: 16, marginBottom: 8, marginLeft: 2 },
  suggInviteLbl: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4, marginBottom: 7, marginLeft: 2 },
  chActs: { flexDirection: 'row', columnGap: 8 },
  chEmoji: { flex: 1, height: 50, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent' },
  chEmojiSel: { borderColor: colors.accent, backgroundColor: 'rgba(224, 90, 132,0.07)' },
  input: { backgroundColor: '#fff', borderRadius: 13, paddingVertical: 13, paddingHorizontal: 15, fontSize: 15, color: colors.textDark, marginTop: 9 },
  chips: { flexDirection: 'row', columnGap: 8 },
  whenRow: { flexDirection: 'row', alignItems: 'center', columnGap: 10 },
  durRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 18 },
  durStep: { width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  durStepTxt: { fontSize: 24, fontWeight: '700', lineHeight: 26 },
  durVal: { fontSize: 16, fontWeight: '700', color: colors.textDark, minWidth: 120, textAlign: 'center' },
  chip: { flex: 1, alignItems: 'center', backgroundColor: '#fff', borderWidth: 1.5, borderColor: 'transparent', borderRadius: 12, paddingVertical: 10 },
  chipSel: { borderColor: colors.accent, backgroundColor: 'rgba(224, 90, 132,0.07)' },
  chipTxt: { fontSize: 13, fontWeight: '600', color: colors.textDark },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  pill: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#f1e7ec', borderRadius: 11, paddingVertical: 7, paddingHorizontal: 11 },
  pillNear: { borderColor: 'rgba(32, 201, 151,0.45)' },
  pillOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  pillTxt: { fontSize: 12.5, fontWeight: '700', color: colors.textDark },
  allBtn: { marginTop: 13, backgroundColor: '#fff', borderWidth: 1.5, borderColor: colors.accent, borderRadius: 14, padding: 15, alignItems: 'center' },
  allBtnTxt: { color: colors.accent, fontSize: 15, fontWeight: '800' },
  frow: { flexDirection: 'row', alignItems: 'center', columnGap: 11, backgroundColor: '#fff', borderWidth: 1, borderColor: '#f6eef1', borderRadius: 14, padding: 9, marginBottom: 8 },
  frowN: { fontSize: 14.5, fontWeight: '600', color: colors.textDark },
  frowS: { fontSize: 12, color: colors.textGray, marginTop: 1 },
  frowDist: { color: colors.textGray, fontWeight: '500' },
  addBtn: { backgroundColor: colors.accent, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 14 },
  addBtnOn: { backgroundColor: '#f1e7ec' },
  addBtnTxt: { color: '#fff', fontSize: 13, fontWeight: '700' },
  invFaces: { flexDirection: 'row', marginTop: 8 },
  invFace: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  invFaceTxt: { color: '#fff', fontSize: 10.5, fontWeight: '700' },
  createBtn: { marginTop: 10, backgroundColor: colors.accent, borderRadius: 16, padding: 15, alignItems: 'center' },
  createTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },

  setTitle: { fontSize: 22, fontWeight: '800', color: colors.textDark, textAlign: 'center', marginBottom: 4, letterSpacing: -0.4 },
  setLabel: { fontSize: 12.5, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginTop: 22, marginBottom: 10, marginLeft: 2 },
  setSub: { fontSize: 13.5, color: colors.textGray, marginTop: 2, marginLeft: 2 },
  thmGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  thmCard: { width: '48.5%', flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 13, paddingHorizontal: 14, borderWidth: 1.5, borderColor: 'transparent' },
  thmDot: { width: 34, height: 34, borderRadius: 17 },
  thmName: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.textDark },
  thmDone: { marginTop: 20, borderRadius: 18, paddingVertical: 16, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  thmDoneTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  menurow: { flexDirection: 'row', alignItems: 'center', columnGap: 14, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 15, paddingHorizontal: 16, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  mi: { width: 42, height: 42, borderRadius: 12, backgroundColor: 'rgba(224, 90, 132,0.1)', alignItems: 'center', justifyContent: 'center' },
  menuA: { fontSize: 15.5, fontWeight: '700', color: colors.textDark },
  menuB: { fontSize: 12.5, color: colors.textGray, marginTop: 1 },
  menuChev: { color: colors.textGray, fontSize: 20 },
  subHead: { flexDirection: 'row', alignItems: 'center', columnGap: 12, marginBottom: 4 },
  backBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#f8f0f3', alignItems: 'center', justifyContent: 'center' },
  calBanner: { flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: '#fff', borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, marginTop: 10, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  calIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: 'rgba(224, 90, 132,0.1)', alignItems: 'center', justifyContent: 'center' },
  calT: { fontSize: 15, fontWeight: '600', color: colors.textDark },
  calS: { fontSize: 12.5, color: colors.textGray, marginTop: 1 },
  calSyncedRow: { flexDirection: 'row', alignItems: 'center', columnGap: 6, marginTop: 2 },
  greenDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.free },
  connectBtn: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  connectTxt: { color: '#fff', fontSize: 13.5, fontWeight: '700' },
  calSources: { flexDirection: 'row', alignItems: 'center', columnGap: 7, marginTop: 10, marginLeft: 4 },
  calSourceTxt: { fontSize: 12.5, color: colors.textGray, fontWeight: '600' },
  rowVal: { fontSize: 13, fontWeight: '600', color: colors.textGray },
  acctCam: { position: 'absolute', bottom: -2, right: -2, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.appBg, alignItems: 'center', justifyContent: 'center' },
  acctChange: { marginTop: 11, color: colors.accent, fontSize: 14, fontWeight: '700' },
  signout: { marginTop: 12, backgroundColor: '#fff', borderRadius: 16, padding: 15, alignItems: 'center', shadowColor: '#ff3b30', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 3 } },
  signoutTxt: { color: '#ff3b30', fontSize: 15, fontWeight: '700' },
  routine: { backgroundColor: '#fff', borderRadius: 20, padding: 16, marginBottom: 10 },
  rIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: 'rgba(224, 90, 132,0.1)', alignItems: 'center', justifyContent: 'center' },
  rTitle: { fontSize: 16, fontWeight: '700', color: colors.textDark },
  rWhen: { fontSize: 13, color: colors.textGray, marginTop: 1 },
  day: { width: 26, height: 26, borderRadius: 8, backgroundColor: '#f6eef1', alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.accent },
  dayTxt: { fontSize: 11, fontWeight: '700', color: colors.textGray },
  joiner: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(224, 90, 132,0.14)', borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  joinerTxt: { fontSize: 10.5, fontWeight: '700', color: colors.accent },
  addRoutine: { marginTop: 4, backgroundColor: 'rgba(255,255,255,0.55)', borderWidth: 1.5, borderColor: colors.offline, borderStyle: 'dashed', borderRadius: 18, padding: 16, alignItems: 'center' },
  addRoutineTxt: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  // personal weekly schedule heatmap (Schedule tab, scroll down)
  schedCard: { backgroundColor: '#fff', borderRadius: 18, padding: 15 },
  schedRow: { flexDirection: 'row', alignItems: 'center', columnGap: 5, marginBottom: 5 },
  schedDayCol: { width: 34 },
  schedDay: { fontSize: 11.5, fontWeight: '700', color: colors.textDark },
  schedHead: { flex: 1, fontSize: 9, fontWeight: '700', color: colors.textGray, textAlign: 'center', letterSpacing: 0.3 },
  schedCell: { flex: 1, height: 26, borderRadius: 8 },
  schedLegend: { flexDirection: 'row', justifyContent: 'center', columnGap: 16, marginTop: 11 },
  schedLeg: { flexDirection: 'row', alignItems: 'center', columnGap: 6 },
  schedSw: { width: 12, height: 12, borderRadius: 4 },
  schedLegTxt: { fontSize: 11.5, fontWeight: '600', color: colors.textGray },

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
  evStatuspill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', columnGap: 6, paddingVertical: 5, paddingLeft: 9, paddingRight: 11, borderRadius: 9, marginTop: 13 },
  evStatusDot: { fontSize: 13 },
  evStatusTxt: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.2 },
  evMyrsvpLabel: { fontSize: 11.5, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginTop: 14, marginBottom: 8, marginHorizontal: 2 },
  evMyrsvp: { flexDirection: 'row', backgroundColor: '#f6eef1', borderRadius: 13, padding: 3, columnGap: 3 },
  evMyrsvpBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  evMyrsvpActive: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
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
});
