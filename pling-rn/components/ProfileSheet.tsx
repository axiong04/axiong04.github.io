import { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image'; // cached avatar (memory + disk)
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { AnimatedSheet } from '@/components/AnimatedSheet';
import { colors } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { SLOT_LABELS, normalizeWeek } from '@/lib/schedule';
import { bannerGrad } from '@/lib/interests';
import { PROFILES, type Profile } from '@/data/mock';

// avatar gradient — brand-invariant (matches auth identity colors), intentionally NOT theme-reactive
const GRAD = ['#ff8a5c', '#9a5cf0'] as const;
const GSTART = { x: 0.1785, y: 0.883 };
const GEND = { x: 0.8215, y: 0.117 };
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const COLS = SLOT_LABELS;
const CELL: Record<string, string> = { f: colors.free, m: '#FFD24D', b: '#c4bcc8' };
const STAR_PATH = 'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z';
const BACK = Easing.bezier(0.34, 1.4, 0.5, 1); // overshoot settle
const FAV_DEFAULT = ['Emily Carter', 'Ashley Turner'];

/* inline activity recommendations (pf-recs) — 2 picked at random per profile open,
   plus a Custom chip that swaps the row for a free-text input. Mirrors profile.js. */
const ACTIVITY_POOL = [
  { emoji: '☕', label: 'Coffee' }, { emoji: '🚶', label: 'Walk' }, { emoji: '📚', label: 'Study' },
  { emoji: '🍔', label: 'Lunch' }, { emoji: '🏋️', label: 'Gym' }, { emoji: '🍵', label: 'Boba' },
  { emoji: '🏃', label: 'Run' }, { emoji: '🎮', label: 'Games' }, { emoji: '🍜', label: 'Dinner' },
  { emoji: '🌳', label: 'Park' }, { emoji: '🎬', label: 'Movie' }, { emoji: '🧘', label: 'Yoga' },
  { emoji: '🥗', label: 'Salad' }, { emoji: '🏀', label: 'Hoop' },
];
function pickTwoActivities() {
  const pool = ACTIVITY_POOL.slice();
  const picks: { emoji: string; label: string }[] = [];
  for (let i = 0; i < 2 && pool.length; i++) picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return picks;
}

const initials = (name: string) => {
  const parts = name.replace(/[^A-Za-z .]/g, '').split(/[ .]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
};

/* Open Messages / dialer / FaceTime at the friend's number. Edges made before the phone
   denormalization (or mock profiles) have no number — explain instead of opening blank. */
function contact(scheme: 'sms' | 'tel' | 'facetime', phone: string | undefined, first: string) {
  const n = (phone ?? '').replace(/[^\d+]/g, '');
  if (!n) { Alert.alert('No number yet', `${first}'s number isn't available — re-add them to sync it.`); return; }
  Linking.openURL(`${scheme}:${n}`).catch(() => {});
}

/* `favorite`/`onToggleFavorite` (live mode) control the star externally + persist it.
   When omitted (mock mode), the star is local-only. */
export function ProfileSheet({ name, onClose, favorite, onToggleFavorite, onPling, onRemove, profileData }: {
  name: string | null; onClose: () => void; favorite?: boolean; onToggleFavorite?: (on: boolean) => void;
  /* live: send a real pling with the chosen activity. omitted (mock) → local Alert. */
  onPling?: (activity: string) => void;
  /* live: remove this friend. omitted (mock) → no remove button. */
  onRemove?: () => void;
  /* live: the friend's status/location/week from Firestore (real friends aren't in mock PROFILES). */
  profileData?: Profile | null;
}) {
  const { theme } = useTheme();
  const data = profileData ?? (name ? PROFILES[name] : null);
  const controlled = onToggleFavorite != null;
  const [favs, setFavs] = useState<Set<string>>(() => new Set(FAV_DEFAULT));
  const isFav = controlled ? !!favorite : (!!name && favs.has(name));

  // grow + spin star animation (replayed each toggle)
  const rot = useSharedValue(0);
  const scl = useSharedValue(1);
  const starStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value}deg` }, { scale: scl.value }] }));
  const toggleFav = () => {
    if (!name) return;
    if (controlled) { onToggleFavorite!(!isFav); }
    else setFavs((prev) => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });
    rot.value = withTiming(rot.value + 360, { duration: 500, easing: BACK });
    scl.value = withSequence(withTiming(1.4, { duration: 200, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 300, easing: BACK }));
  };

  const first = name ? name.split(/[ .]/)[0] : '';
  const isFree = data?.status === 'free' && !!name;

  // activity recs: re-pick on each open, reset selection/custom mode.
  const [recs, setRecs] = useState<{ emoji: string; label: string }[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [customMode, setCustomMode] = useState(false);
  const [customText, setCustomText] = useState('');
  const inputRef = useRef<TextInput>(null);
  const inputP = useSharedValue(0); // 0 = chips shown, 1 = custom input shown
  useEffect(() => {
    if (isFree) { setRecs(pickTwoActivities()); setSelected(null); setCustomMode(false); setCustomText(''); inputP.value = 0; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  const chipsStyle = useAnimatedStyle(() => ({ opacity: 1 - inputP.value }));
  const customStyle = useAnimatedStyle(() => ({ opacity: inputP.value }));
  const openCustom = () => { setCustomMode(true); inputP.value = withTiming(1, { duration: 280 }); setTimeout(() => inputRef.current?.focus(), 290); };

  const doPling = () => {
    const activity = customMode ? (customText.trim() || 'a hang') : (selected || 'a hang');
    onClose();
    if (onPling) onPling(activity);
    else Alert.alert('Plinged', `${first} for: ${activity}`);
  };

  // Busy / offline friends keep the Pling button — just disabled + grayed (you can't ping someone busy).
  const busyLabel = data?.status === 'offline' ? `${first} is offline` : `${first} is busy`;
  const footer = name ? (
    isFree ? (
      <View>
        {/* pf-recs: chips ⇄ custom input crossfade, then the Pling FAB */}
        <View style={st.recsWrap}>
          <Animated.View style={[st.recsRow, chipsStyle]} pointerEvents={customMode ? 'none' : 'auto'}>
            {recs.map((r) => {
              const sel = selected === r.label;
              return (
                <Pressable key={r.label} style={[st.recChip, sel && st.recChipSel, sel && { backgroundColor: theme.accent, shadowColor: theme.accent }]} onPress={() => setSelected(sel ? null : r.label)}>
                  <Text style={[st.recChipTxt, sel && st.recChipTxtSel]}>{r.emoji} {r.label}?</Text>
                </Pressable>
              );
            })}
            <Pressable style={st.recChip} onPress={openCustom}>
              <Text style={st.recChipTxt}>✏️ Custom</Text>
            </Pressable>
          </Animated.View>
          <Animated.View style={[st.recsRow, st.recsInputRow, customStyle]} pointerEvents={customMode ? 'auto' : 'none'}>
            <TextInput
              ref={inputRef} style={st.recInput} value={customText} onChangeText={setCustomText}
              placeholder="What do you want to do? (e.g. study, gym, eat)" placeholderTextColor={colors.textGray}
              maxLength={40} returnKeyType="send" onSubmitEditing={doPling}
            />
          </Animated.View>
        </View>
        <Pressable style={{ alignSelf: 'stretch' }} onPress={doPling}>
          <View style={[st.pling, { backgroundColor: theme.accent, shadowColor: theme.accent }]}><Text style={st.plingTxt}>Pling {first}</Text></View>
        </Pressable>
      </View>
    ) : (
      <View style={[st.pling, st.plingOff]}><Text style={[st.plingTxt, st.plingTxtOff]}>{busyLabel}</Text></View>
    )
  ) : undefined;

  const star = data && name ? (
    <Pressable style={st.fav} onPress={toggleFav} hitSlop={6}>
      <Animated.View style={starStyle}>
        <Svg width={21} height={21} viewBox="0 0 24 24">
          <Path d={STAR_PATH} fill={isFav ? '#FFC233' : 'none'} stroke={isFav ? '#FFC233' : colors.textGray} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        </Svg>
      </Animated.View>
    </Pressable>
  ) : undefined;

  return (
    <AnimatedSheet visible={!!name} onClose={onClose} footer={footer} overlay={star}>
      {data && name && (
        <>
          {/* banner header — matches the personal profile sheet (gradient + avatar bottom-left) */}
          <View style={st.bannerWrap}>
            <LinearGradient colors={bannerGrad(data.banner)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.banner} />
            <View style={st.avatarWrap}>
              {data.photoUri
                ? <Image source={data.photoUri} style={st.avatar} contentFit="cover" cachePolicy="memory-disk" transition={120} />
                : <LinearGradient colors={GRAD} start={GSTART} end={GEND} style={st.avatar}><Text style={st.avatarTxt}>{initials(name)}</Text></LinearGradient>}
            </View>
          </View>

          <View style={st.body}>
            <Text style={st.name}>{name}</Text>
            {!!data.username && <Text style={st.handle}>@{data.username}</Text>}
            {/* status + location on one line */}
            <View style={st.status}>
              <View style={[st.dot, { backgroundColor: data.status === 'free' ? colors.free : data.status === 'busy' ? colors.busy : colors.offline }]} />
              <Text style={st.statusTxt}>{data.statusText} · {data.loc}</Text>
            </View>

            {/* compact icon-only contact row — deep-links to the friend's real number */}
            <View style={st.actions}>
              <Act icon="chatbubble-outline" color={theme.accent} onPress={() => contact('sms', data.phone, first)} />
              <Act icon="call-outline" color="#34c759" onPress={() => contact('tel', data.phone, first)} />
              <Act icon="videocam-outline" color={theme.accent} onPress={() => contact('facetime', data.phone, first)} />
            </View>

            {!!data.interests?.length && (
              <>
                <Text style={st.section}>INTERESTS</Text>
                <View style={st.chips}>
                  {data.interests.map((tag) => (
                    <View key={tag} style={[st.chip, { backgroundColor: `rgba(${theme.accentRgb}, 0.1)` }]}>
                      <Text style={[st.chipTxt, { color: theme.accent }]}>{tag}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            {!!data.bio && (
              <>
                <Text style={st.section}>BIO</Text>
                <Text style={st.bio}>{data.bio}</Text>
              </>
            )}

            <Text style={st.section}>THIS WEEK</Text>
            <View>
              <View style={st.wkRow}>
                <View style={st.wkDayCol} />
                {COLS.map((c) => <Text key={c} style={st.wkHead}>{c}</Text>)}
              </View>
              {normalizeWeek(data.week).map((row, r) => (
                <View key={r} style={st.wkRow}>
                  <Text style={[st.wkDayCol, st.wkDay]}>{DAYS[r]}</Text>
                  {row.split('').map((ch, c) => <View key={c} style={[st.wkCell, { backgroundColor: CELL[ch] ?? '#f1e7ec' }]} />)}
                </View>
              ))}
              <View style={st.legend}>
                {([[colors.free, 'Free'], ['#FFD24D', 'Partly'], ['#c4bcc8', 'Full']] as const).map(([bg, l]) => (
                  <View key={l} style={st.leg}><View style={[st.sw, { backgroundColor: bg }]} /><Text style={st.legTxt}>{l}</Text></View>
                ))}
              </View>
            </View>
            {onRemove && (
              <Pressable
                style={st.remove}
                onPress={() => Alert.alert('Remove friend', `Remove ${name} from your circle?`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Remove', style: 'destructive', onPress: () => { onRemove(); onClose(); } },
                ])}
              >
                <Text style={st.removeTxt}>Remove friend</Text>
              </Pressable>
            )}
            <View style={{ height: 6 }} />
          </View>
        </>
      )}
    </AnimatedSheet>
  );
}

function Act({ icon, color, onPress }: { icon: any; color: string; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Pressable style={[st.actBtn, { shadowColor: theme.accent }]} onPress={onPress}><Ionicons name={icon} size={21} color={color} /></Pressable>
  );
}

const st = StyleSheet.create({
  // banner header (mirrors SelfProfileSheet): gradient strip + avatar hanging bottom-left
  bannerWrap: { marginHorizontal: -4, marginBottom: 72 / 2 + 4 },
  banner: { height: 104, borderRadius: 18 },
  avatarWrap: { position: 'absolute', left: 16, bottom: -72 / 2 },
  avatar: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: '#fff', fontSize: 26, fontWeight: '800' },
  body: { paddingHorizontal: 2 },
  name: { fontSize: 21, fontWeight: '800', color: colors.textDark, letterSpacing: -0.4 },
  handle: { fontSize: 13.5, fontWeight: '600', color: colors.textGray, marginTop: 2 },
  status: { flexDirection: 'row', alignItems: 'center', columnGap: 7, marginTop: 6 },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  statusTxt: { fontSize: 14, fontWeight: '600', color: colors.textGray },
  // favorite star — banner top-right
  fav: { position: 'absolute', top: 22, right: 16, width: 36, height: 36, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  // read-only interest chips
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 16, paddingVertical: 7, paddingHorizontal: 13 },
  chipTxt: { fontSize: 13, fontWeight: '600' },
  bio: { fontSize: 14.5, color: colors.textDark, lineHeight: 20, backgroundColor: '#faf5f8', borderRadius: 14, padding: 13 },
  // compact icon-only contacts
  actions: { flexDirection: 'row', justifyContent: 'flex-start', columnGap: 16, marginTop: 18, marginBottom: 0 },
  actBtn: { width: 52, height: 52, borderRadius: 17, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#e1457e', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  section: { fontSize: 13, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginTop: 24, marginBottom: 12, marginHorizontal: 2 },
  wkRow: { flexDirection: 'row', alignItems: 'center', columnGap: 6, marginBottom: 6 },
  wkDayCol: { width: 32 },
  wkHead: { flex: 1, fontSize: 9.5, fontWeight: '700', color: colors.textGray, textAlign: 'center', letterSpacing: 0.3 },
  wkDay: { fontSize: 11.5, fontWeight: '700', color: colors.textDark },
  wkCell: { flex: 1, height: 30, borderRadius: 9 },
  legend: { flexDirection: 'row', justifyContent: 'center', columnGap: 16, marginTop: 14 },
  leg: { flexDirection: 'row', alignItems: 'center', columnGap: 6 },
  sw: { width: 13, height: 13, borderRadius: 4 },
  legTxt: { fontSize: 11.5, fontWeight: '600', color: colors.textGray },
  // pinned bottom FAB — same treatment as Home "Start a hangout"
  pling: { marginTop: 14, borderRadius: 18, padding: 16, alignItems: 'center', backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 0.5, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  plingTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  // busy/offline: button stays but is grayed + inert
  plingOff: { backgroundColor: '#ece2e8', shadowOpacity: 0, elevation: 0 },
  plingTxtOff: { color: colors.textGray },
  // pf-recs: activity chips ⇄ custom input (crossfade in the same 46px slot)
  recsWrap: { height: 46, marginTop: 14 },
  recsRow: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row', columnGap: 8 },
  recsInputRow: { flexDirection: 'row' },
  recChip: { flex: 1, paddingVertical: 12, paddingHorizontal: 8, backgroundColor: '#f6eef1', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  recChipSel: { backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 0.32, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  recChipTxt: { fontSize: 13.5, fontWeight: '700', color: colors.textDark },
  recChipTxtSel: { color: '#fff' },
  recInput: { flex: 1, backgroundColor: '#f6eef1', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, fontSize: 14, color: colors.textDark },
  remove: { marginTop: 18, alignItems: 'center', paddingVertical: 6 },
  removeTxt: { color: colors.mutedRed, fontSize: 14, fontWeight: '600' },
});
