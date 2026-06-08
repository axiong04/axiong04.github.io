import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { AnimatedSheet } from '@/components/AnimatedSheet';
import { colors } from '@/theme/tokens';
import { SEARCH_FRIENDS, type MockRoutine } from '@/data/mock';
import { timeToSlots } from '@/lib/schedule';

const GRAD = ['#7c83f0', '#6a6fe8'] as const;
const EMOJIS = ['🏋️', '📚', '🏃', '☕', '🍜', '🎮', '✨'];
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/* format "HH:MM" (24h) → "7:00 AM"; blank → '' */
function to12h(t: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m) return t.trim();
  let h = +m[1];
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m[2]} ${ap}`;
}
function whenLabel(start: string, end: string): string {
  const s = to12h(start);
  const e = end.trim() ? to12h(end) : '';
  if (!s) return 'Anytime';
  // collapse matching AM/PM: "7:00 – 8:00 AM"
  if (e) {
    const sap = s.slice(-2), eap = e.slice(-2);
    return sap === eap ? `${s.slice(0, -3)} – ${e}` : `${s} – ${e}`;
  }
  return s;
}

/* Routine editor sheet (add + edit). Mirrors app.html #rtSheet. */
export function RoutineEditor({ visible, mode, initial, onClose, onSave, onDelete }: {
  visible: boolean;
  mode: 'add' | 'edit';
  initial: MockRoutine | null;
  onClose: () => void;
  onSave: (r: MockRoutine) => void;
  onDelete: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🏋️');
  const [start, setStart] = useState('07:00');
  const [end, setEnd] = useState('08:00');
  const [days, setDays] = useState<Set<number>>(new Set([0, 2, 4]));
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');

  // sync fields from the routine being edited (or reset for add) on open
  useEffect(() => {
    if (!visible) return;
    if (mode === 'edit' && initial) {
      setName(initial.name);
      setEmoji(initial.emoji);
      setDays(new Set(initial.days));
      setPicked(new Set(initial.friends));
      setStart(initial.start ?? '07:00'); setEnd(initial.end ?? '08:00');
    } else {
      setName(''); setEmoji('🏋️'); setStart('07:00'); setEnd('08:00');
      setDays(new Set([0, 2, 4])); setPicked(new Set());
    }
    setQuery('');
  }, [visible, mode, initial]);

  const list = SEARCH_FRIENDS.filter((f) => f.name.toLowerCase().includes(query.trim().toLowerCase()));

  const save = () => {
    const r: MockRoutine = {
      id: initial?.id ?? 'r' + Date.now(),
      emoji, name: name.trim() || 'New routine',
      when: whenLabel(start, end),
      days: [...days].sort((a, b) => a - b),
      friends: [...picked],
      on: initial?.on ?? true,
      start, end,
      slots: timeToSlots(start, end), // which availability slots this block occupies
    };
    onSave(r);
    onClose();
  };

  return (
    <AnimatedSheet visible={visible} onClose={onClose}>
      <Text style={st.title}>{mode === 'edit' ? 'Edit routine' : 'Add to schedule'}</Text>
      <Text style={st.sub}>{mode === 'edit' ? 'Update or remove this routine' : 'Upload your classes, or add a routine'}</Text>

      {mode === 'add' && (
        <>
          <Text style={st.label}>CLASS SCHEDULE</Text>
          <Pressable style={st.upload} onPress={() => Alert.alert('Class schedule', 'Upload (PDF / screenshot) auto-fills your classes — coming soon.')}>
            <Text style={{ fontSize: 20 }}>📤</Text>
            <View style={{ flex: 1 }}>
              <Text style={st.uploadA}>Upload class schedule</Text>
              <Text style={st.uploadB}>PDF or screenshot · Auto-fill classes</Text>
            </View>
            <Text style={st.chev}>›</Text>
          </Pressable>
          <Text style={st.or}>OR ADD A ROUTINE</Text>
        </>
      )}

      <Text style={st.label}>WHAT IS IT?</Text>
      <TextInput style={st.input} placeholder="e.g. Morning run, Coffee with Sam" placeholderTextColor={colors.textGray} value={name} onChangeText={setName} maxLength={28} />
      <View style={st.emojiRow}>
        {EMOJIS.map((e) => (
          <Pressable key={e} style={[st.emoji, emoji === e && st.emojiSel]} onPress={() => setEmoji(e)}><Text style={{ fontSize: 22 }}>{e}</Text></Pressable>
        ))}
      </View>

      <Text style={st.label}>WHEN?</Text>
      <View style={st.times}>
        <TextInput style={[st.input, { flex: 1, marginTop: 0 }]} placeholder="07:00" placeholderTextColor={colors.textGray} value={start} onChangeText={setStart} maxLength={5} keyboardType="numbers-and-punctuation" />
        <Text style={st.sep}>→</Text>
        <TextInput style={[st.input, { flex: 1, marginTop: 0 }]} placeholder="08:00 (optional)" placeholderTextColor={colors.textGray} value={end} onChangeText={setEnd} maxLength={5} keyboardType="numbers-and-punctuation" />
      </View>

      <Text style={st.label}>REPEATS ON</Text>
      <View style={st.days}>
        {DAY_LETTERS.map((d, i) => {
          const on = days.has(i);
          return (
            <Pressable key={i} style={[st.day, on && st.dayOn]} onPress={() => setDays((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; })}>
              <Text style={[st.dayTxt, on && { color: '#fff' }]}>{d}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={st.label}>WITH FRIENDS</Text>
      <TextInput style={st.input} placeholder="🔍  Search friends" placeholderTextColor={colors.textGray} value={query} onChangeText={setQuery} />
      {list.map((f) => {
        const on = picked.has(f.initials);
        return (
          <View key={f.initials} style={st.frow}>
            <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.avatar}><Text style={st.avatarTxt}>{f.initials}</Text></LinearGradient>
            <View style={{ flex: 1 }}>
              <Text style={st.frowA}>{f.name}</Text>
              <Text style={[st.frowB, f.free && { color: colors.free, fontWeight: '600' }]}>{f.sub}</Text>
            </View>
            <Pressable style={[st.addBtn, on && st.addBtnOn]} onPress={() => setPicked((s) => { const n = new Set(s); n.has(f.initials) ? n.delete(f.initials) : n.add(f.initials); return n; })}>
              <Text style={[st.addBtnTxt, on && { color: colors.free }]}>{on ? 'Added ✓' : 'Add'}</Text>
            </Pressable>
          </View>
        );
      })}
      {list.length === 0 && <Text style={st.empty}>No friends match</Text>}

      <Pressable style={st.save} onPress={save}><Text style={st.saveTxt}>{mode === 'edit' ? 'Save routine' : 'Add routine'}</Text></Pressable>
      {mode === 'edit' && initial && (
        <Pressable style={st.delete} onPress={() => { onDelete(initial.id); onClose(); }}><Text style={st.deleteTxt}>Delete routine</Text></Pressable>
      )}
      <View style={{ height: 10 }} />
    </AnimatedSheet>
  );
}

const st = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '800', color: colors.textDark, textAlign: 'center', letterSpacing: -0.4 },
  sub: { fontSize: 13.5, color: colors.textGray, textAlign: 'center', marginTop: 4, marginBottom: 4 },
  label: { fontSize: 12, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginTop: 18, marginBottom: 8, marginLeft: 2 },
  input: { backgroundColor: '#fff', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16, fontSize: 15, color: colors.textDark, marginTop: 0 },
  upload: { flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: '#fff', borderRadius: 16, padding: 15, borderWidth: 1.5, borderColor: '#e3e5f0', borderStyle: 'dashed' },
  uploadA: { fontSize: 14.5, fontWeight: '700', color: colors.textDark },
  uploadB: { fontSize: 12.5, color: colors.textGray, marginTop: 2 },
  chev: { fontSize: 20, color: colors.textGray },
  or: { fontSize: 11.5, fontWeight: '700', color: colors.textGray, letterSpacing: 0.5, textAlign: 'center', marginTop: 16 },
  emojiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 9 },
  emoji: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent' },
  emojiSel: { borderColor: colors.accent, backgroundColor: 'rgba(91,97,232,0.07)' },
  times: { flexDirection: 'row', alignItems: 'center', columnGap: 10 },
  sep: { fontSize: 16, color: colors.textGray, fontWeight: '700' },
  days: { flexDirection: 'row', columnGap: 7 },
  day: { flex: 1, height: 40, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.accent },
  dayTxt: { fontSize: 13.5, fontWeight: '700', color: colors.textGray },
  frow: { flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 13, marginBottom: 8 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: '#fff', fontSize: 13, fontWeight: '700' },
  frowA: { fontSize: 14.5, fontWeight: '600', color: colors.textDark },
  frowB: { fontSize: 12.5, color: colors.textGray, marginTop: 1 },
  addBtn: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 15 },
  addBtnOn: { backgroundColor: '#e9ecf5' },
  addBtnTxt: { color: '#fff', fontSize: 13, fontWeight: '700' },
  empty: { textAlign: 'center', color: colors.textGray, fontSize: 13, paddingVertical: 8 },
  save: { marginTop: 20, backgroundColor: colors.accent, borderRadius: 16, padding: 16, alignItems: 'center' },
  saveTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  delete: { marginTop: 10, padding: 14, alignItems: 'center' },
  deleteTxt: { color: colors.mutedRed, fontSize: 15, fontWeight: '700' },
});
