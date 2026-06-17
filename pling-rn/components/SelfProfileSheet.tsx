import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image'; // cached avatar (memory + disk)
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AnimatedSheet } from '@/components/AnimatedSheet';
import { colors, gradForColor } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { CURATED_INTERESTS, BANNER_KEYS, bannerGrad } from '@/lib/interests';
import { SLOT_LABELS, normalizeWeek } from '@/lib/schedule';
import type { UserDoc } from '@/lib/types';

function fmtPhone(p?: string): string {
  if (!p) return '';
  const d = p.replace(/[^\d]/g, '').replace(/^1/, '');
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p;
}

// weekly schedule grid display (mirrors the friend ProfileSheet "THIS WEEK" heatmap)
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const COLS = SLOT_LABELS;
// 3-state cell: f free → green · m partly booked → yellow · b fully booked → gray
const CELL: Record<string, string> = { f: colors.free, m: '#FFD24D', b: '#c4bcc8' };
const LEGEND: [string, string][] = [[colors.free, 'Free'], ['#FFD24D', 'Partly'], ['#c4bcc8', 'Full']];

/* Your own profile — the "Me" sheet. Opened from the "You" card on the Friends tab AND the avatar
   button in every tab header (HeaderAvatar). Editable banner colour / photo / bio / interests + an
   inline view of your weekly schedule. The settings gear (header) and the schedule "Edit" button
   jump to the Home settings sheet via onNav — the CALLER hands off the Modal once this one has
   dismissed (iOS only presents one Modal at a time). */
export function SelfProfileSheet({ visible, onClose, me, onSave, onChangePhoto, onNav, fadeOut, onClosed }: {
  visible: boolean;
  onClose: () => void;
  me: UserDoc | null;
  onSave: (patch: Partial<UserDoc>) => void;
  onChangePhoto: () => void;
  onNav: (view: 'schedule' | 'notif' | 'main') => void;
  /* fade out (no fall) on close + fire onClosed when gone — lets the caller hand off to the settings
     sheet's upward slide so only the rise is visible. */
  fadeOut?: boolean;
  onClosed?: () => void;
}) {
  const { theme } = useTheme();
  const [bio, setBio] = useState(me?.bio ?? '');
  const [interests, setInterests] = useState<string[]>(me?.interests ?? []);
  const [pickOpen, setPickOpen] = useState(false); // interest "Add" dropdown
  // banner colour as LOCAL optimistic state so the swatch change shows instantly (in mock there's no
  // me doc to write back to; in live onSave persists and the next me snapshot re-seeds this).
  const [bannerKey, setBannerKey] = useState(me?.banner ?? 'sunset');

  // re-seed local edit state each time the sheet opens (don't clobber while the user types)
  useEffect(() => {
    if (visible) {
      setBio(me?.bio ?? '');
      setInterests(me?.interests ?? []);
      setBannerKey(me?.banner ?? 'sunset');
      setPickOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const toggleInterest = (tag: string) => {
    setInterests((prev) => {
      const next = prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag];
      onSave({ interests: next });
      return next;
    });
  };
  const saveBio = () => { if ((me?.bio ?? '') !== bio.trim()) onSave({ bio: bio.trim() }); };
  const pickBanner = (k: string) => { setBannerKey(k); onSave({ banner: k }); };

  const unselected = CURATED_INTERESTS.filter((t) => !interests.includes(t));
  const week = normalizeWeek(me?.schedule);

  return (
    <AnimatedSheet visible={visible} onClose={onClose} fadeOut={fadeOut} onClosed={onClosed}>
      <View style={st.bannerWrap}>
        <LinearGradient colors={bannerGrad(bannerKey)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.banner} />
        {/* banner colour swatches (bottom-right; avatar sits bottom-left) */}
        <View style={st.swatches}>
          {BANNER_KEYS.map((k) => (
            <Pressable key={k} onPress={() => pickBanner(k)} hitSlop={4}>
              <LinearGradient colors={bannerGrad(k)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[st.swatch, bannerKey === k && st.swatchOn]} />
            </Pressable>
          ))}
        </View>
        <View style={st.avatarWrap}>
          {me?.photoURL
            ? <Image source={me.photoURL} style={st.avatar} contentFit="cover" cachePolicy="memory-disk" transition={120} />
            : <LinearGradient colors={gradForColor(me?.avatarColor)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.avatar}><Text style={st.avatarTxt}>{me?.initials ?? '?'}</Text></LinearGradient>}
          <Pressable style={[st.camBadge, { backgroundColor: theme.accent }]} onPress={onChangePhoto} hitSlop={6}>
            <Ionicons name="camera" size={13} color="#fff" />
          </Pressable>
        </View>
        {/* settings gear — hugs the banner's bottom-right, mirroring the avatar bottom-left */}
        <Pressable style={[st.gearUnder, { shadowColor: theme.accent }]} onPress={() => onNav('main')} hitSlop={6}>
          <Ionicons name="settings-outline" size={20} color={theme.accent} />
        </Pressable>
      </View>

      <View style={st.body}>
        <View style={st.nameRow}>
          <Text style={st.name}>{me?.name ?? 'You'}</Text>
          <Text style={st.sub}>{fmtPhone(me?.phone)}{me?.username ? `  ·  @${me.username}` : ''}</Text>
        </View>

        {/* INTERESTS — selected chips (× to remove) + an Add button that reveals the rest inline */}
        <Text style={st.lbl}>INTERESTS</Text>
        <View style={st.chips}>
          {interests.map((tag) => (
            <Pressable key={tag} onPress={() => toggleInterest(tag)} style={[st.chip, { backgroundColor: theme.accent, borderColor: theme.accent }]}>
              <Text style={[st.chipTxt, { color: '#fff' }]}>{tag}</Text>
              <Ionicons name="close" size={13} color="#fff" style={{ marginLeft: 4 }} />
            </Pressable>
          ))}
          <Pressable onPress={() => setPickOpen((v) => !v)} style={[st.addChip, { borderColor: theme.accent }]}>
            <Ionicons name={pickOpen ? 'chevron-up' : 'add'} size={15} color={theme.accent} />
            <Text style={[st.addChipTxt, { color: theme.accent }]}>{pickOpen ? 'Done' : interests.length ? 'Add' : 'None yet — Add some!'}</Text>
          </Pressable>
        </View>
        {pickOpen && (
          <View style={st.pickerWrap}>
            {unselected.length === 0
              ? <Text style={st.emptyHint}>All added 🎉</Text>
              : unselected.map((tag) => (
                  <Pressable key={tag} onPress={() => toggleInterest(tag)} style={[st.chip, st.chipOff]}>
                    <Ionicons name="add" size={13} color={colors.textGray} style={{ marginRight: 3 }} />
                    <Text style={[st.chipTxt, { color: colors.textDark }]}>{tag}</Text>
                  </Pressable>
                ))}
          </View>
        )}

        <Text style={st.lbl}>BIO</Text>
        <TextInput
          style={st.bioInput} multiline value={bio} onChangeText={setBio} onBlur={saveBio}
          placeholder="Add a short bio…" placeholderTextColor={colors.textGray} maxLength={140} textAlignVertical="top"
        />

        {/* MY SCHEDULE — read-only 7×4 grid; full-width Edit below jumps to the schedule settings */}
        <Text style={st.lbl}>MY SCHEDULE</Text>
        <View>
          <View style={st.wkRow}>
            <View style={st.wkDayCol} />
            {COLS.map((c) => <Text key={c} style={st.wkHead}>{c}</Text>)}
          </View>
          {week.map((row, r) => (
            <View key={r} style={st.wkRow}>
              <Text style={[st.wkDayCol, st.wkDay]}>{DAYS[r]}</Text>
              {row.split('').map((ch, c) => <View key={c} style={[st.wkCell, { backgroundColor: CELL[ch] ?? '#f1e7ec' }]} />)}
            </View>
          ))}
          <View style={st.legend}>
            {LEGEND.map(([bg, l]) => (
              <View key={l} style={st.leg}><View style={[st.sw, { backgroundColor: bg }]} /><Text style={st.legTxt}>{l}</Text></View>
            ))}
          </View>
        </View>
        <Pressable style={[st.editSchedBtn, { borderColor: theme.accent }]} onPress={() => onNav('schedule')}>
          <Ionicons name="calendar-outline" size={16} color={theme.accent} />
          <Text style={[st.editSchedTxt, { color: theme.accent }]}>Edit schedule</Text>
        </Pressable>

        <View style={{ height: 10 }} />
      </View>
    </AnimatedSheet>
  );
}

const AVA = 72;
const st = StyleSheet.create({
  bannerWrap: { marginHorizontal: -4, marginBottom: AVA / 2 + 4 },
  banner: { height: 110, borderRadius: 18 },
  swatches: { position: 'absolute', right: 12, top: 12, flexDirection: 'row', alignItems: 'center', columnGap: 7 },
  swatch: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.7)' },
  swatchOn: { borderWidth: 2.5, borderColor: '#fff' },
  avatarWrap: { position: 'absolute', left: 18, bottom: -AVA / 2 },
  avatar: { width: AVA, height: AVA, borderRadius: AVA / 2, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: '#fff', fontSize: 26, fontWeight: '800' },
  camBadge: { position: 'absolute', right: -2, bottom: 2, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  // floats at the banner's bottom-right (center aligned with the avatar), mostly below the banner
  gearUnder: { position: 'absolute', right: 14, bottom: -20, width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#e1457e', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 },

  body: { paddingHorizontal: 2 },
  nameRow: { marginTop: 2 },
  name: { fontSize: 21, fontWeight: '800', color: colors.textDark, letterSpacing: -0.4 },
  sub: { fontSize: 13.5, color: colors.textGray, marginTop: 3 },

  lbl: { fontSize: 12, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginTop: 20, marginBottom: 8 },
  bioInput: { backgroundColor: '#faf5f8', borderRadius: 14, padding: 13, fontSize: 14.5, color: colors.textDark, minHeight: 64, lineHeight: 20 },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingVertical: 7, paddingHorizontal: 13, borderWidth: 1.5 },
  chipOff: { backgroundColor: '#fff', borderColor: '#ece2e8' },
  chipTxt: { fontSize: 13, fontWeight: '600' },
  addChip: { flexDirection: 'row', alignItems: 'center', columnGap: 3, borderRadius: 16, paddingVertical: 7, paddingHorizontal: 12, borderWidth: 1.5, borderStyle: 'dashed' },
  addChipTxt: { fontSize: 13, fontWeight: '700' },
  pickerWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, backgroundColor: '#faf5f8', borderRadius: 14, padding: 12 },
  emptyHint: { fontSize: 13, color: colors.textGray, fontWeight: '600' },

  wkRow: { flexDirection: 'row', alignItems: 'center', columnGap: 6, marginBottom: 6 },
  wkDayCol: { width: 32 },
  wkHead: { flex: 1, fontSize: 9.5, fontWeight: '700', color: colors.textGray, textAlign: 'center', letterSpacing: 0.3 },
  wkDay: { fontSize: 11.5, fontWeight: '700', color: colors.textDark },
  wkCell: { flex: 1, height: 28, borderRadius: 9 },
  legend: { flexDirection: 'row', justifyContent: 'center', columnGap: 16, marginTop: 12 },
  leg: { flexDirection: 'row', alignItems: 'center', columnGap: 6 },
  sw: { width: 13, height: 13, borderRadius: 4 },
  legTxt: { fontSize: 11.5, fontWeight: '600', color: colors.textGray },
  editSchedBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 7, marginTop: 16, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', paddingVertical: 13 },
  editSchedTxt: { fontSize: 14.5, fontWeight: '700' },
});
