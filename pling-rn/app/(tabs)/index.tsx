import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import Animated, { interpolateColor, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { StatusSlider } from '@/components/StatusSlider';
import { HeroBubbles } from '@/components/HeroBubbles';
import { AppName } from '@/components/AppName';
import { AnimatedSheet } from '@/components/AnimatedSheet';
import { Toggle } from '@/components/Toggle';
import { Rise, FadeUp } from '@/components/Rise';
import { Avatar, Dot } from '@/components/ui';
import { NotifBell } from '@/components/NotifBell';
import { ProfileSheet } from '@/components/ProfileSheet';
import { FRIENDS, HANGOUTS, SEARCH_FRIENDS, INVITE_PILLS, ROUTINES, type MockHangout, type You } from '@/data/mock';
import { colors } from '@/theme/tokens';
import { SHEET, EASE, D } from '@/theme/easings';
import { USE_FIREBASE, durToMins } from '@/lib/config';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useAuth } from '@/lib/hooks/useAuth';
import { useMyStatus } from '@/lib/hooks/useMyStatus';
import { useFriends, useFavorites, toggleFavorite } from '@/lib/hooks/useFriends';
import { friendToMock } from '@/lib/adapters';
import { seedDemo } from '@/lib/seed';

const AP = Animated.createAnimatedComponent(Pressable);
const DURS: { label: string; secs: number | null }[] = [
  { label: '15 min', secs: 900 }, { label: '30 min', secs: 1800 }, { label: '45 min', secs: 2700 },
  { label: '1 hr', secs: 3600 }, { label: '2 hr', secs: 7200 }, { label: 'Until I turn it off', secs: null },
];
type SortMode = 'rec' | 'dist' | 'time';
const SORT_LABEL: Record<SortMode, string> = { rec: 'Recommended', dist: 'Distance', time: 'Time free' };
const CH_EMOJIS = ['☕', '🏀', '🍜', '📚', '🎮', '✨'];
const RANK: Record<You, number> = { host: 0, going: 1, maybe: 2, cant: 3, invited: 9 };
const fmtCountdown = (s: number) => {
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return hh > 0 ? `${hh}:${p(mm)}:${p(ss)}` : `${mm}:${p(ss)}`;
};

export default function Home() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [feed, setFeed] = useState<'friends' | 'invites'>('friends');
  const [sort, setSort] = useState<SortMode>('rec');
  const [sortOpen, setSortOpen] = useState(false);
  const [durOpen, setDurOpen] = useState(false);
  const [durLabel, setDurLabel] = useState('Free for 45 min');
  const [durTotal, setDurTotal] = useState<number | null>(2700);
  const [pill, setPill] = useState('Free for 45 min');
  const [toast, setToast] = useState('');

  const [setOpen, setSetOpen] = useState(false);
  const [setView, setSetView] = useState<'main' | 'account' | 'schedule' | 'notif' | 'privacy'>('main');
  const [name, setName] = useState('You');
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
  const [chWhen, setChWhen] = useState('Now');
  const [chDur, setChDur] = useState('1 hr');
  const [showWhere, setShowWhere] = useState(false);
  const [pills, setPills] = useState<Set<string>>(new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  const [profile, setProfile] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [chSort, setChSort] = useState<SortMode>('rec');
  const [chSortOpen, setChSortOpen] = useState(false);
  const [added, setAdded] = useState<Set<string>>(new Set());

  const [hangouts, setHangouts] = useState<MockHangout[]>(HANGOUTS.map((h) => ({ ...h })));

  const { uid } = useAuth();
  const { me, setStatus } = useMyStatus(USE_FIREBASE ? uid : null);
  const [localAvail, setLocalAvail] = useState(false);
  const available = USE_FIREBASE ? me?.status === 'free' : localAvail;
  const onSlide = (v: boolean) => (USE_FIREBASE ? setStatus(v ? 'free' : 'busy', durToMins(durLabel)) : setLocalAvail(v));

  // ---- live countdown (setInterval 1000, auto-off at 0) ----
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

  // ---- hero gradient/shadow crossfade ----
  const heroP = useSharedValue(available ? 1 : 0);
  useEffect(() => { heroP.value = withTiming(available ? 1 : 0, { duration: D.heroCrossfade, easing: EASE }); }, [available]); // eslint-disable-line
  const greenStyle = useAnimatedStyle(() => ({ opacity: heroP.value }));
  const heroShadow = useAnimatedStyle(() => ({ shadowColor: interpolateColor(heroP.value, [0, 1], ['rgba(106,111,232,0.4)', 'rgba(52,199,89,0.4)']) }));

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
  const liveFriends = useFriends(USE_FIREBASE ? uid : null);
  const favSet = useFavorites(USE_FIREBASE ? uid : null);
  const friendsData = USE_FIREBASE ? liveFriends.map((f, i) => friendToMock(f, i, favSet)) : FRIENDS;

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
  const sortedSearch = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...SEARCH_FRIENDS]
      .sort((a, b) => (chSort === 'dist' ? a.dist - b.dist : chSort === 'time' ? a.freeMins - b.freeMins : a.rec - b.rec))
      .filter((f) => f.name.toLowerCase().includes(q));
  }, [query, chSort]);

  const freeFriends = friendsData.filter((f) => f.status === 'free');
  const invites = hangouts.filter((h) => h.you === 'invited');
  const live = hangouts.filter((h) => h.you !== 'invited').sort((a, b) => RANK[a.you] - RANK[b.you]);

  const setRsvp = (id: string, choice: You) => {
    setHangouts((hs) => hs.map((h) => (h.id === id ? { ...h, you: choice } : h)));
    flash('Replied · ' + (choice === 'going' ? "you're in 🎉" : choice));
  };
  function pickDur(d: { label: string; secs: number | null }) {
    setDurLabel(d.secs == null ? 'Until I turn it off' : 'Free for ' + d.label);
    setDurTotal(d.secs);
    setDurOpen(false);
  }
  /* Chooser → form: open the form only AFTER the chooser sheet has finished closing and
     unmounted. Two RN Modals visible at once freezes touch handling on iOS/Expo Go (the bottom
     Modal unmounting while the top one is presented), so we never overlap them. */
  function openFormAfterChooser() { setChooserOpen(false); setTimeout(() => setFormOpen(true), D.sheetChooser + 60); }
  function pickCat(emoji: string, label: string) { setChEmoji(emoji); setChName(label); setShowWhere(false); openFormAfterChooser(); }
  function openCustom() { setChEmoji('☕'); setChName(''); setShowWhere(false); openFormAfterChooser(); }
  const dist = (d: number) => `${d} mi`;
  async function pickPhoto() {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) { flash('Photo access denied'); return; }
      const res = await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.8 });
      if (!res.canceled && res.assets?.[0]) { setPhoto(res.assets[0].uri); flash('Photo updated 📸'); }
    } catch { flash("Couldn't open photos"); }
  }

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      {/* header */}
      <View style={st.header}>
        <AppName />
        <View style={{ flexDirection: 'row', columnGap: 10 }}>
          <Pressable style={st.gear} onPress={() => { setSetView('main'); setSetOpen(true); }}>
            <Ionicons name="settings-outline" size={22} color={colors.accent} />
          </Pressable>
          <NotifBell topInset={insets.top} />
        </View>
      </View>

      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        {/* hero */}
        <Rise delay={50}>
          <Animated.View style={[st.hero, heroShadow]}>
            <LinearGradient colors={['#7c83f0', '#6a6fe8']} start={{ x: 0, y: 0 }} end={{ x: 0.74, y: 0.83 }} style={StyleSheet.absoluteFill} />
            <Animated.View style={[StyleSheet.absoluteFill, greenStyle]}>
              <LinearGradient colors={['#43c96f', '#2faf5c']} start={{ x: 0, y: 0 }} end={{ x: 0.74, y: 0.83 }} style={StyleSheet.absoluteFill} />
            </Animated.View>
            <HeroBubbles available={available} />
            <View style={st.heroTop}>
              <View>
                <Text style={st.heroLabel}>Your status</Text>
                <Text style={st.heroStatus}>{available ? 'Available' : 'Busy'}</Text>
              </View>
            </View>
            <View style={{ zIndex: 1 }}>
              <StatusSlider available={available} onChange={onSlide} />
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
            {(['friends', 'invites'] as const).map((k) => (
              <Pressable key={k} style={[st.segBtn, feed === k && st.segBtnActive]} onPress={() => setFeed(k)}>
                <Text style={[st.segTxt, feed === k && st.segTxtActive]}>{k === 'friends' ? 'Friends' : 'Invites'}</Text>
              </Pressable>
            ))}
          </View>
        </Rise>

        <FadeUp replayKey={feed}>
          {/* FRIENDS */}
          <View style={{ display: feed === 'friends' ? 'flex' : 'none' }}>
            <View style={st.sortRow}>
              <Text style={st.sortLabel}>FRIENDS</Text>
              <View>
                <Pressable style={st.sortChip} onPress={() => setSortOpen((o) => !o)}>
                  <Text style={st.sortChipTxt}>{SORT_LABEL[sort]}</Text>
                  <Text style={st.sortTri}>▾</Text>
                </Pressable>
                {sortOpen && (
                  <Rise duration={D.riseMenu} style={st.sortMenu}>
                    {(['rec', 'dist', 'time'] as SortMode[]).map((m) => (
                      <Pressable key={m} style={[st.sortOpt, m === sort && st.sortOptSel]} onPress={() => { setSort(m); setSortOpen(false); }}>
                        <Text style={[st.sortOptTxt, m === sort && { color: colors.accent }]}>{SORT_LABEL[m]}</Text>
                        {m === sort && <Ionicons name="checkmark" size={12} color={colors.accent} />}
                      </Pressable>
                    ))}
                  </Rise>
                )}
              </View>
            </View>
            <View style={st.counter}>
              <View style={{ flex: 1 }}>
                <Text style={st.counterBig}>{freeFriends.length} friends free</Text>
                <Text style={st.counterSub}>right now · good time to link up</Text>
              </View>
              <View style={{ flexDirection: 'row' }}>
                {freeFriends.slice(0, 3).map((f, idx) => (
                  <View key={f.id} style={[st.counterFace, idx > 0 && { marginLeft: -9 }]}><Text style={st.counterFaceTxt}>{f.initials}</Text></View>
                ))}
              </View>
            </View>
            {quickFriends.map((f, i) => (
              <Rise key={f.id} delay={160 + i * 40}>
                <Pressable style={[st.friend, st.cardShadow]} onPress={() => setProfile(f.name)}>
                  <Dot status={f.status} />
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' }}>
                    <View style={{ width: '100%', flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={st.fName}>{f.name}</Text>
                      {f.fav && <Text style={{ color: '#FFC233', fontSize: 13, marginLeft: 6 }}>★</Text>}
                    </View>
                    <Text style={st.fLoc}>{f.loc} · <Text style={st.fDist}>{dist(f.dist)}</Text></Text>
                  </View>
                  {!!f.timer && <Text style={[st.timer, f.status !== 'free' && st.timerAway]}>{f.timer}</Text>}
                </Pressable>
              </Rise>
            ))}
            <Pressable onPress={() => router.push('/friends')}>
              <Text style={st.seeAll}>See all friends →</Text>
            </Pressable>
          </View>

          {/* INVITES */}
          <View style={{ display: feed === 'invites' ? 'flex' : 'none' }}>
            {invites.length > 0 && <Text style={st.invSection}>INVITES</Text>}
            {invites.map((h) => <InviteCard key={h.id} h={h} onRsvp={setRsvp} />)}
            <Text style={st.invSection}>HAPPENING NOW</Text>
            {live.length ? live.map((h) => <InviteCard key={h.id} h={h} onRsvp={setRsvp} />) : <Text style={st.empty}>Nothing live right now.</Text>}
          </View>
        </FadeUp>

        <View style={{ height: 180 }} />
      </ScrollView>

      {/* FAB — hidden while Busy, bounces up when Available */}
      <AP style={[st.fab, { bottom: Math.max(80, 58 + insets.bottom) + 14 }, fabStyle]} pointerEvents={available ? 'auto' : 'none'} onPress={() => setChooserOpen(true)}>
        <Text style={st.fabTxt}>+ Start a hangout</Text>
      </AP>

      <Toast msg={toast} onDone={() => setToast('')} bottom={84 + insets.bottom} />

      {/* duration picker */}
      <ProfileSheet
        name={profile}
        onClose={() => setProfile(null)}
        favorite={USE_FIREBASE ? favSet.has(friendsData.find((f) => f.name === profile)?.id ?? '') : undefined}
        onToggleFavorite={USE_FIREBASE && uid ? (on) => {
          const fid = friendsData.find((f) => f.name === profile)?.id;
          if (fid) toggleFavorite(uid, fid, on).catch(() => {});
        } : undefined}
      />

      <AnimatedSheet visible={durOpen} onClose={() => setDurOpen(false)}>
        <Text style={st.sheetTitle}>How long are you free?</Text>
        {DURS.map((d) => {
          const sel = durLabel === (d.secs == null ? 'Until I turn it off' : 'Free for ' + d.label);
          return (
            <Pressable key={d.label} style={st.durOpt} onPress={() => pickDur(d)}>
              <Text style={[st.durOptTxt, sel && { color: colors.accent }]}>{d.label === 'Until I turn it off' ? 'Until I turn it off' : d.label}</Text>
              {sel && <Ionicons name="checkmark" size={18} color={colors.accent} />}
            </Pressable>
          );
        })}
        <View style={{ height: 10 }} />
      </AnimatedSheet>

      {/* chooser */}
      <AnimatedSheet visible={chooserOpen} onClose={() => setChooserOpen(false)} variant="chooser" scroll={false}>
        <View style={st.suggBanner}>
          <View style={{ flex: 1 }}>
            <Text style={st.suggT1}>⚡ SUGGESTED</Text>
            <Text style={st.suggT2}>RPAC Gym</Text>
          </View>
          <Pressable style={st.suggSend} onPress={() => { setChooserOpen(false); flash('Plinged RPAC Gym to your circle ⚡'); }}>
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
            <Pressable key={e} style={[st.chEmoji, chEmoji === e && st.chEmojiSel]} onPress={() => setChEmoji(e)}><Text style={{ fontSize: 22 }}>{e}</Text></Pressable>
          ))}
        </View>
        <TextInput style={st.input} placeholder="Name it (e.g. Coffee run)" placeholderTextColor={colors.textGray} value={chName} onChangeText={setChName} />
        {showWhere && (<><Text style={st.chLabel}>WHERE?</Text><TextInput style={st.input} placeholder="Add a place" placeholderTextColor={colors.textGray} value={chPlace} onChangeText={setChPlace} /></>)}
        <Text style={st.chLabel}>WHEN? · SPONTANEOUS ONLY</Text>
        <View style={st.chips}>{['Now', '+30 min', '+1 hr'].map((w) => (<Pressable key={w} style={[st.chip, chWhen === w && st.chipSel]} onPress={() => setChWhen(w)}><Text style={[st.chipTxt, chWhen === w && { color: colors.accent }]}>{w}</Text></Pressable>))}</View>
        <Text style={st.chLabel}>HOW LONG?</Text>
        <View style={st.chips}>{['30 min', '1 hr', '2 hr'].map((d) => (<Pressable key={d} style={[st.chip, chDur === d && st.chipSel]} onPress={() => setChDur(d)}><Text style={[st.chipTxt, chDur === d && { color: colors.accent }]}>{d}</Text></Pressable>))}</View>
        <Text style={st.chLabel}>WHO'S COMING?</Text>
        <View style={st.pillWrap}>
          {INVITE_PILLS.map((p) => {
            const on = pills.has(p.label);
            return (
              <Pressable key={p.label} style={[st.pill, p.near && !on && st.pillNear, on && st.pillOn]}
                onPress={() => setPills((s) => { const n = new Set(s); n.has(p.label) ? n.delete(p.label) : n.add(p.label); return n; })}>
                <Text style={[st.pillTxt, on && { color: '#fff' }]}>{on ? '✓ ' : '+ '}{p.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable style={st.allBtn} onPress={() => setSearchOpen((o) => !o)}><Text style={st.allBtnTxt}>{searchOpen ? 'Close friend search' : 'Search all friends'}</Text></Pressable>
        {searchOpen && (
          <View style={{ marginTop: 10 }}>
            <TextInput style={[st.input, { marginTop: 0, marginBottom: 10 }]} placeholder="🔍  Search friends" placeholderTextColor={colors.textGray} value={query} onChangeText={setQuery} />
            <View style={st.sortRow}>
              <Text style={st.sortLabel}>ALL FRIENDS</Text>
              <View>
                <Pressable style={st.sortChip} onPress={() => setChSortOpen((o) => !o)}><Text style={st.sortChipTxt}>{SORT_LABEL[chSort]}</Text><Text style={st.sortTri}>▾</Text></Pressable>
                {chSortOpen && (
                  <Rise duration={D.riseMenu} style={st.sortMenu}>
                    {(['rec', 'dist', 'time'] as SortMode[]).map((m) => (
                      <Pressable key={m} style={[st.sortOpt, m === chSort && st.sortOptSel]} onPress={() => { setChSort(m); setChSortOpen(false); }}>
                        <Text style={[st.sortOptTxt, m === chSort && { color: colors.accent }]}>{SORT_LABEL[m]}</Text>
                        {m === chSort && <Ionicons name="checkmark" size={12} color={colors.accent} />}
                      </Pressable>
                    ))}
                  </Rise>
                )}
              </View>
            </View>
            {sortedSearch.map((f) => {
              const on = added.has(f.initials);
              return (
                <View key={f.initials} style={st.frow}>
                  <Avatar initials={f.initials} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.frowN}>{f.name}</Text>
                    <Text style={[st.frowS, f.free && { color: colors.free, fontWeight: '600' }]}>{f.sub} <Text style={st.frowDist}>· {dist(f.dist)}</Text></Text>
                  </View>
                  <Pressable style={[st.addBtn, on && st.addBtnOn]} onPress={() => setAdded((s) => { const n = new Set(s); n.has(f.initials) ? n.delete(f.initials) : n.add(f.initials); return n; })}>
                    <Text style={[st.addBtnTxt, on && { color: colors.free }]}>{on ? 'Added ✓' : 'Add'}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}
        <Pressable style={st.customToggle} onPress={() => setShowWhere((v) => !v)}><Text style={st.customToggleTxt}>{showWhere ? '✏️ Hide custom fields' : '✏️ Custom (Choose something else)'}</Text></Pressable>
        <Pressable style={st.createBtn} onPress={() => { setFormOpen(false); flash('Hangout created 🎉'); }}><Text style={st.createTxt}>Create hangout</Text></Pressable>
        <View style={{ height: 10 }} />
      </AnimatedSheet>

      {/* settings */}
      <AnimatedSheet visible={setOpen} onClose={() => setSetOpen(false)}>
        <SetSlide key={setView}>
          {setView === 'main' && (
            <>
              <Text style={st.setTitle}>Settings</Text>
              <View style={{ marginTop: 16, rowGap: 10 }}>
                {([['👤', 'Account', 'Profile, phone number, sign out', 'account'], ['📅', 'Schedule & Availability', 'Calendar sync, recurring routines', 'schedule'], ['🔔', 'Notifications', 'Pings, nudges, sounds', 'notif'], ['🔒', 'Privacy', 'Location, who can see you', 'privacy']] as const).map(([e, a, b, v]) => (
                  <Pressable key={v} style={st.menurow} onPress={() => setSetView(v)}>
                    <View style={st.mi}><Text style={{ fontSize: 20 }}>{e}</Text></View>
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
                  <Avatar initials={(name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()) || 'ME'} size={88} uri={photo} />
                  <Pressable style={st.acctCam} onPress={pickPhoto}><Ionicons name="camera" size={15} color="#fff" /></Pressable>
                </View>
                <Pressable onPress={pickPhoto}><Text style={st.acctChange}>Change photo</Text></Pressable>
              </View>
              <Text style={st.chLabel}>DISPLAY NAME</Text>
              <TextInput style={st.input} value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={colors.textGray} />
              <SetRow icon="📱" t="Phone number" s="Used to find your contacts" right={<Text style={st.rowVal}>+1 (614) 555-0142</Text>} />
              {USE_FIREBASE && uid && (
                <Pressable style={st.seedBtn} onPress={async () => { try { await seedDemo(uid); flash('Seeded demo data ✓'); } catch (e: any) { flash('Seed failed: ' + (e?.message ?? '')); } }}>
                  <Text style={st.seedTxt}>Seed demo data (dev)</Text>
                </Pressable>
              )}
              <Pressable style={st.signout} onPress={async () => {
                if (!USE_FIREBASE) { flash('Sign out works once the backend is on'); return; }
                try { await signOut(auth); /* useAuth → uid null → _layout redirects to /auth */ }
                catch (e: any) { flash('Sign out failed: ' + (e?.message ?? '')); }
              }}><Text style={st.signoutTxt}>Sign out</Text></Pressable>
            </>
          )}
          {setView === 'schedule' && (
            <>
              <SubHead title="Schedule & Availability" onBack={() => setSetView('main')} />
              <SetRow icon="📅" t="Calendar synced" s="Auto-sets you busy during classes" right={<Toggle on={calSync} onToggle={() => setCalSync((v) => !v)} />} />
              <Text style={st.setLabel}>RECURRING ROUTINES</Text>
              {routines.map((r, i) => (
                <View key={r.id} style={[st.routine, st.cardShadow]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 12, marginBottom: 12 }}>
                    <View style={st.rIcon}><Text style={{ fontSize: 23 }}>{r.emoji}</Text></View>
                    <View style={{ flex: 1 }}><Text style={st.rTitle}>{r.name}</Text><Text style={st.rWhen}>{r.when}</Text></View>
                    <Toggle on={r.on} onToggle={() => setRoutines((rs) => rs.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))} />
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View style={{ flexDirection: 'row', columnGap: 5 }}>
                      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, di) => (<View key={di} style={[st.day, r.days.includes(di) && st.dayOn]}><Text style={[st.dayTxt, r.days.includes(di) && { color: '#fff' }]}>{d}</Text></View>))}
                    </View>
                    <View style={{ flexDirection: 'row' }}>{r.friends.map((i2, idx) => <View key={i2} style={[st.joiner, idx > 0 && { marginLeft: -8 }]}><Text style={st.joinerTxt}>{i2}</Text></View>)}</View>
                  </View>
                </View>
              ))}
              <Pressable style={st.addRoutine} onPress={() => flash('New routine — wired later')}><Text style={st.addRoutineTxt}>+ New routine</Text></Pressable>
            </>
          )}
          {setView === 'notif' && (
            <>
              <SubHead title="Notifications" onBack={() => setSetView('main')} />
              <SetRow icon="⚡" t="Plings" s="When a friend pings you" right={<Toggle on={notifPrefs.plings} onToggle={() => setNotifPrefs((p) => ({ ...p, plings: !p.plings }))} />} />
              <SetRow icon="👋" t="Nudges" s="Friends nudging you to hang" right={<Toggle on={notifPrefs.nudges} onToggle={() => setNotifPrefs((p) => ({ ...p, nudges: !p.nudges }))} />} />
              <SetRow icon="🔊" t="Sounds" s="Play a sound on alerts" right={<Toggle on={notifPrefs.sounds} onToggle={() => setNotifPrefs((p) => ({ ...p, sounds: !p.sounds }))} />} />
              <SetRow icon="🌙" t="Quiet hours" s="Mute 11pm – 8am" right={<Toggle on={notifPrefs.quiet} onToggle={() => setNotifPrefs((p) => ({ ...p, quiet: !p.quiet }))} />} />
            </>
          )}
          {setView === 'privacy' && (
            <>
              <SubHead title="Privacy" onBack={() => setSetView('main')} />
              <SetRow icon="📍" t="Share location" s="Off by default · per-friend" right={<Toggle on={privacy.location} onToggle={() => setPrivacy((p) => ({ ...p, location: !p.location }))} />} />
              <SetRow icon="🟢" t="Show me as active" s="Let friends see you're online" right={<Toggle on={privacy.active} onToggle={() => setPrivacy((p) => ({ ...p, active: !p.active }))} />} />
              <SetRow icon="👁️" t="Read receipts" s="Show when you've seen a ping" right={<Toggle on={privacy.receipts} onToggle={() => setPrivacy((p) => ({ ...p, receipts: !p.receipts }))} />} />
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
  return (
    <View style={st.subHead}>
      <Pressable style={st.backBtn} onPress={onBack}><Ionicons name="chevron-back" size={20} color={colors.accent} /></Pressable>
      <Text style={[st.setTitle, { textAlign: 'left', flex: 1, marginBottom: 0 }]}>{title}</Text>
    </View>
  );
}
function SetRow({ icon, t, s, right }: { icon: string; t: string; s: string; right: React.ReactNode }) {
  return (
    <View style={st.calBanner}>
      <View style={st.calIcon}><Text style={{ fontSize: 20 }}>{icon}</Text></View>
      <View style={{ flex: 1 }}><Text style={st.calT}>{t}</Text><Text style={st.calS}>{s}</Text></View>
      {right}
    </View>
  );
}

function InviteCard({ h, onRsvp }: { h: MockHangout; onRsvp: (id: string, c: You) => void }) {
  const pill = { host: 'Hosting', going: 'Going', maybe: 'Maybe', cant: "Can't", invited: '' }[h.you];
  const isInvited = h.you === 'invited';
  return (
    <View style={[st.invCard, st.cardShadow, h.you === 'cant' && { opacity: 0.58 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 12 }}>
        <View style={st.invIcon}><Text style={{ fontSize: 21 }}>{h.emoji}</Text></View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 8 }}>
            <Text style={st.invTitle}>{h.title}</Text>
            {!isInvited && pill ? <Text style={[st.invPill, pillStyle(h.you)]}>{pill}</Text> : null}
          </View>
          <Text style={st.invSub}>{isInvited ? `${h.host} invited you · ${h.place}` : `${h.host} · ${h.place} · ${h.when}`}</Text>
        </View>
      </View>
      {h.you !== 'host' && (
        <View style={{ flexDirection: 'row', columnGap: 8, marginTop: 11 }}>
          {(['going', 'maybe', 'cant'] as You[]).map((c) => {
            const sel = h.you === c;
            return (
              <Pressable key={c} style={[st.invBtn, sel && invBtnSel(c)]} onPress={() => onRsvp(h.id, c)}>
                <Text style={[st.invBtnTxt, sel && { color: c === 'maybe' ? '#5b4b00' : '#fff' }]}>{c === 'going' ? 'Going' : c === 'maybe' ? 'Maybe' : "Can't"}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
function pillStyle(y: You) {
  if (y === 'going') return { color: colors.free, backgroundColor: 'rgba(34,197,94,0.14)' };
  if (y === 'maybe') return { color: '#c98a00', backgroundColor: 'rgba(255,204,51,0.2)' };
  if (y === 'cant') return { color: '#e23b3b', backgroundColor: 'rgba(255,90,90,0.14)' };
  return { color: colors.accent, backgroundColor: 'rgba(91,97,232,0.12)' };
}
function invBtnSel(c: You) {
  if (c === 'going') return { backgroundColor: colors.accent, borderColor: colors.accent };
  if (c === 'maybe') return { backgroundColor: colors.busy, borderColor: colors.busy };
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
  cardShadow: { shadowColor: '#5b61e8', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  cardShadowSm: { shadowColor: '#5b61e8', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 14, paddingHorizontal: 26, paddingBottom: 10 },
  gear: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#5b61e8', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  badge: { position: 'absolute', top: -6, right: -9, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: '#ff3b30', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: 'rgba(255,255,255,0.92)' },
  badgeTxt: { color: '#fff', fontSize: 10, fontWeight: '700' },
  content: { paddingTop: 6, paddingHorizontal: 22 },

  hero: { borderRadius: 26, padding: 22, paddingHorizontal: 20, overflow: 'hidden', shadowOpacity: 1, shadowRadius: 36, shadowOffset: { width: 0, height: 16 }, elevation: 10 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 11, zIndex: 1 },
  heroLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '500', marginBottom: 2 },
  heroStatus: { color: '#fff', fontSize: 25, fontWeight: '700', letterSpacing: -0.4 },
  durationPill: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 13, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  durationText: { color: '#fff', fontSize: 13, fontWeight: '500' },
  chev: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },

  feedHead: { marginTop: 24, marginBottom: 12, alignItems: 'center' },
  segmented: { flexDirection: 'row', backgroundColor: '#e6e8f5', borderRadius: 13, padding: 3, columnGap: 3, width: '100%' },
  segBtn: { flex: 1, paddingVertical: 7, borderRadius: 10, alignItems: 'center' },
  segBtnActive: { backgroundColor: '#fff', shadowColor: '#5b61e8', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  segTxt: { fontSize: 13.5, fontWeight: '700', color: colors.textGray },
  segTxtActive: { color: colors.accent },

  sortRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 2, marginBottom: 12, zIndex: 30 },
  sortLabel: { fontSize: 14, fontWeight: '700', color: colors.textGray },
  sortChip: { flexDirection: 'row', alignItems: 'center', columnGap: 5, backgroundColor: 'rgba(91,97,232,0.09)', paddingVertical: 6, paddingHorizontal: 11, borderRadius: 11 },
  sortChipTxt: { fontSize: 12.5, fontWeight: '700', color: colors.accent },
  sortTri: { fontSize: 9, color: colors.accent },
  sortMenu: { position: 'absolute', top: 36, right: 0, backgroundColor: '#fff', borderRadius: 14, padding: 6, minWidth: 158, shadowColor: '#5b61e8', shadowOpacity: 0.2, shadowRadius: 32, shadowOffset: { width: 0, height: 12 }, elevation: 12, zIndex: 40 },
  sortOpt: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 9, paddingHorizontal: 12, borderRadius: 9 },
  sortOptSel: { backgroundColor: 'rgba(91,97,232,0.09)' },
  sortOptTxt: { fontSize: 13.5, fontWeight: '600', color: colors.textDark },

  counter: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.72)', borderWidth: 1, borderColor: 'rgba(91,97,232,0.08)', borderRadius: 22, paddingVertical: 15, paddingHorizontal: 18, marginBottom: 12 },
  counterBig: { fontSize: 20, fontWeight: '800', color: colors.accent, letterSpacing: -0.4 },
  counterSub: { fontSize: 12.5, color: colors.accent, opacity: 0.62, marginTop: 2 },
  counterFace: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(91,97,232,0.14)', borderWidth: 2.5, borderColor: '#f4f5fc', alignItems: 'center', justifyContent: 'center' },
  counterFaceTxt: { fontSize: 11.5, fontWeight: '700', color: colors.accent },

  friend: { backgroundColor: '#fff', borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', columnGap: 14, marginBottom: 12 },
  fName: { fontSize: 16, fontWeight: '600', color: colors.textDark },
  fLoc: { fontSize: 13, color: colors.textGray, marginTop: 1 },
  fDist: { color: colors.accent, fontWeight: '600' },
  seeAll: { textAlign: 'center', paddingVertical: 14, marginTop: 2, color: colors.accent, fontWeight: '700', fontSize: 13.5, letterSpacing: 0.1 },
  timer: { fontSize: 12, fontWeight: '600', color: colors.free, backgroundColor: 'rgba(52,199,89,0.1)', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 10, overflow: 'hidden' },
  timerAway: { color: colors.textGray, backgroundColor: '#f0f1f6' },

  invSection: { fontSize: 14, fontWeight: '700', color: colors.textGray, marginTop: 4, marginBottom: 12, marginLeft: 2 },
  invCard: { backgroundColor: '#fff', borderRadius: 18, padding: 14, marginBottom: 12 },
  invIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: 'rgba(91,97,232,0.1)', alignItems: 'center', justifyContent: 'center' },
  invTitle: { fontSize: 15.5, fontWeight: '700', color: colors.textDark },
  invSub: { fontSize: 12.5, color: colors.textGray, marginTop: 1 },
  invPill: { fontSize: 10, fontWeight: '700', paddingVertical: 3, paddingHorizontal: 8, borderRadius: 7, overflow: 'hidden' },
  invBtn: { flex: 1, borderWidth: 1.5, borderColor: '#e3e5ee', backgroundColor: '#fff', borderRadius: 11, paddingVertical: 9, alignItems: 'center' },
  invBtnTxt: { fontSize: 13, fontWeight: '700', color: colors.textGray },
  empty: { textAlign: 'center', color: colors.textGray, fontSize: 13, paddingVertical: 12 },

  fab: { position: 'absolute', left: 22, right: 22, backgroundColor: colors.accent, borderRadius: 18, padding: 16, alignItems: 'center', shadowColor: '#5b61e8', shadowOpacity: 0.5, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  fabTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  toast: { position: 'absolute', left: '50%', backgroundColor: colors.textDark, paddingVertical: 11, paddingHorizontal: 18, borderRadius: 14, maxWidth: '80%', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 30, shadowOffset: { width: 0, height: 10 } },
  toastTxt: { color: '#fff', fontSize: 13, fontWeight: '600', textAlign: 'center' },

  sheetTitle: { fontSize: 20, fontWeight: '800', color: colors.textDark, textAlign: 'center', marginBottom: 6 },
  durOpt: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, padding: 15, marginBottom: 8 },
  durOptTxt: { fontSize: 15.5, fontWeight: '600', color: colors.textDark },

  suggBanner: { flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: 'rgba(91,97,232,0.08)', borderWidth: 1.5, borderColor: 'rgba(91,97,232,0.28)', borderRadius: 18, padding: 14 },
  suggT1: { fontSize: 11, fontWeight: '700', color: colors.accent, letterSpacing: 0.4 },
  suggT2: { fontSize: 16, fontWeight: '800', color: colors.textDark, marginTop: 1 },
  suggSend: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  catDivider: { textAlign: 'center', fontSize: 12, fontWeight: '600', color: colors.textGray, marginTop: 12, marginBottom: 10 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  catBtn: { width: '47.8%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 10, backgroundColor: '#f4f5fa', borderRadius: 16, paddingVertical: 18 },
  catTxt: { fontSize: 15, fontWeight: '700', color: colors.textDark },
  catCustom: { width: '100%', marginTop: 10, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#DCD6F7' },

  chLabel: { fontSize: 12, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginTop: 16, marginBottom: 8, marginLeft: 2 },
  chActs: { flexDirection: 'row', columnGap: 8 },
  chEmoji: { flex: 1, height: 50, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent' },
  chEmojiSel: { borderColor: colors.accent, backgroundColor: 'rgba(91,97,232,0.07)' },
  input: { backgroundColor: '#fff', borderRadius: 13, paddingVertical: 13, paddingHorizontal: 15, fontSize: 15, color: colors.textDark, marginTop: 9 },
  chips: { flexDirection: 'row', columnGap: 8 },
  chip: { flex: 1, alignItems: 'center', backgroundColor: '#fff', borderWidth: 1.5, borderColor: 'transparent', borderRadius: 12, paddingVertical: 10 },
  chipSel: { borderColor: colors.accent, backgroundColor: 'rgba(91,97,232,0.07)' },
  chipTxt: { fontSize: 13, fontWeight: '600', color: colors.textDark },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  pill: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#e7e9f3', borderRadius: 11, paddingVertical: 7, paddingHorizontal: 11 },
  pillNear: { borderColor: 'rgba(34,197,94,0.45)' },
  pillOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  pillTxt: { fontSize: 12.5, fontWeight: '700', color: colors.textDark },
  allBtn: { marginTop: 13, backgroundColor: '#fff', borderWidth: 1.5, borderColor: colors.accent, borderRadius: 14, padding: 15, alignItems: 'center' },
  allBtnTxt: { color: colors.accent, fontSize: 15, fontWeight: '800' },
  frow: { flexDirection: 'row', alignItems: 'center', columnGap: 11, backgroundColor: '#fff', borderWidth: 1, borderColor: '#eef0f7', borderRadius: 14, padding: 9, marginBottom: 8 },
  frowN: { fontSize: 14.5, fontWeight: '600', color: colors.textDark },
  frowS: { fontSize: 12, color: colors.textGray, marginTop: 1 },
  frowDist: { color: colors.textGray, fontWeight: '500' },
  addBtn: { backgroundColor: colors.accent, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 14 },
  addBtnOn: { backgroundColor: '#e9ecf5' },
  addBtnTxt: { color: '#fff', fontSize: 13, fontWeight: '700' },
  customToggle: { marginTop: 16, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#d8dbe8', borderRadius: 16, padding: 14, alignItems: 'center' },
  customToggleTxt: { fontSize: 15, fontWeight: '700', color: colors.textDark },
  createBtn: { marginTop: 10, backgroundColor: colors.accent, borderRadius: 16, padding: 15, alignItems: 'center' },
  createTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },

  setTitle: { fontSize: 22, fontWeight: '800', color: colors.textDark, textAlign: 'center', marginBottom: 4, letterSpacing: -0.4 },
  setLabel: { fontSize: 12.5, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginTop: 22, marginBottom: 10, marginLeft: 2 },
  menurow: { flexDirection: 'row', alignItems: 'center', columnGap: 14, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 15, paddingHorizontal: 16, shadowColor: '#5b61e8', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  mi: { width: 42, height: 42, borderRadius: 12, backgroundColor: 'rgba(91,97,232,0.1)', alignItems: 'center', justifyContent: 'center' },
  menuA: { fontSize: 15.5, fontWeight: '700', color: colors.textDark },
  menuB: { fontSize: 12.5, color: colors.textGray, marginTop: 1 },
  menuChev: { color: colors.textGray, fontSize: 20 },
  subHead: { flexDirection: 'row', alignItems: 'center', columnGap: 12, marginBottom: 4 },
  backBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#f4f5fa', alignItems: 'center', justifyContent: 'center' },
  calBanner: { flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: '#fff', borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, marginTop: 10, shadowColor: '#5b61e8', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  calIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: 'rgba(91,97,232,0.1)', alignItems: 'center', justifyContent: 'center' },
  calT: { fontSize: 15, fontWeight: '600', color: colors.textDark },
  calS: { fontSize: 12.5, color: colors.textGray, marginTop: 1 },
  rowVal: { fontSize: 13, fontWeight: '600', color: colors.textGray },
  acctCam: { position: 'absolute', bottom: -2, right: -2, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.appBg, alignItems: 'center', justifyContent: 'center' },
  acctChange: { marginTop: 11, color: colors.accent, fontSize: 14, fontWeight: '700' },
  seedBtn: { marginTop: 16, backgroundColor: colors.accent, borderRadius: 16, padding: 15, alignItems: 'center' },
  seedTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
  signout: { marginTop: 12, backgroundColor: '#fff', borderRadius: 16, padding: 15, alignItems: 'center', shadowColor: '#ff3b30', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 3 } },
  signoutTxt: { color: '#ff3b30', fontSize: 15, fontWeight: '700' },
  routine: { backgroundColor: '#fff', borderRadius: 20, padding: 16, marginBottom: 10 },
  rIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: 'rgba(91,97,232,0.1)', alignItems: 'center', justifyContent: 'center' },
  rTitle: { fontSize: 16, fontWeight: '700', color: colors.textDark },
  rWhen: { fontSize: 13, color: colors.textGray, marginTop: 1 },
  day: { width: 26, height: 26, borderRadius: 8, backgroundColor: '#f0f1f6', alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.accent },
  dayTxt: { fontSize: 11, fontWeight: '700', color: colors.textGray },
  joiner: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(91,97,232,0.14)', borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  joinerTxt: { fontSize: 10.5, fontWeight: '700', color: colors.accent },
  addRoutine: { marginTop: 4, backgroundColor: 'rgba(255,255,255,0.55)', borderWidth: 1.5, borderColor: colors.offline, borderStyle: 'dashed', borderRadius: 18, padding: 16, alignItems: 'center' },
  addRoutineTxt: { color: colors.accent, fontSize: 15, fontWeight: '600' },

  notifCard: { position: 'absolute', left: 16, right: 16, backgroundColor: colors.appBg, borderRadius: 22, padding: 14, shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 50, shadowOffset: { width: 0, height: 22 }, elevation: 24 },
  notifHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 4, marginBottom: 11, marginTop: 4 },
  notifHT: { fontSize: 13, fontWeight: '800', color: colors.textGray, letterSpacing: 0.4 },
  notifClear: { fontSize: 12, fontWeight: '700', color: colors.accent },
  notifItem: { flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 13, marginBottom: 9 },
  notifEmoji: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(91,97,232,0.1)', alignItems: 'center', justifyContent: 'center' },
  notifTx: { fontSize: 13.5, color: colors.textDark, lineHeight: 18 },
  notifTime: { fontSize: 11.5, color: colors.textGray, marginTop: 2 },
  notifBtn: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 15 },
});
