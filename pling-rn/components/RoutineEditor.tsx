import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AnimatedSheet } from '@/components/AnimatedSheet';
import { DateTimeField } from '@/components/DateTimeField';
import { Avatar } from '@/components/ui';
import { colors } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { type MockRoutine } from '@/data/mock';
import { type InvitePerson } from '@/lib/adapters';
import { timeToSlots } from '@/lib/schedule';

const EMOJIS = ['🏋️', '📚', '🏃', '☕', '🍜', '🎮', '✨'];
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/* "HH:MM" (24h) ⇄ Date — the native time picker works in Date, routines persist "HH:MM". Using a
   picker (not a text field) means the time is always valid: no more parse errors / silent bad saves. */
function hhmmToDate(hhmm?: string): Date {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm ?? '').trim());
  const d = new Date();
  d.setSeconds(0, 0);
  d.setHours(m ? +m[1] : 7, m ? +m[2] : 0);
  return d;
}
function dateToHHMM(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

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
export function RoutineEditor({ visible, mode, initial, onClose, onSave, onDelete, friends }: {
  visible: boolean;
  mode: 'add' | 'edit';
  initial: MockRoutine | null;
  onClose: () => void;
  onSave: (r: MockRoutine) => void;
  onDelete: (id: string) => void;
  friends: InvitePerson[];
}) {
  const { theme } = useTheme();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🏋️');
  const [start, setStart] = useState<Date>(() => hhmmToDate('07:00'));
  const [end, setEnd] = useState<Date>(() => hhmmToDate('08:00'));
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
      setStart(hhmmToDate(initial.start ?? '07:00')); setEnd(hhmmToDate(initial.end ?? '08:00'));
    } else {
      setName(''); setEmoji('🏋️'); setStart(hhmmToDate('07:00')); setEnd(hhmmToDate('08:00'));
      setDays(new Set([0, 2, 4])); setPicked(new Set());
    }
    setQuery('');
  }, [visible, mode, initial]);

  const q = query.trim().toLowerCase();
  const matched = friends.filter((f) => f.name.toLowerCase().includes(q));
  // No search: show only your top friends (already-picked first), capped at 5 — search reaches the rest.
  const list = q
    ? matched
    : [...matched].sort((a, b) => (picked.has(b.id) ? 1 : 0) - (picked.has(a.id) ? 1 : 0)).slice(0, Math.max(5, picked.size));
  const hiddenCount = q ? 0 : matched.length - list.length;

  const save = () => {
    // times come from the native picker → always valid "HH:MM" (no parsing / no bad saves)
    const ns = dateToHHMM(start);
    const ne = dateToHHMM(end);
    const r: MockRoutine = {
      id: initial?.id ?? 'r' + Date.now(),
      emoji, name: name.trim() || 'New routine',
      when: whenLabel(ns, ne),
      days: [...days].sort((a, b) => a - b),
      friends: [...picked],
      on: initial?.on ?? true,
      start: ns, end: ne,
      slots: timeToSlots(ns, ne), // which availability slots this block occupies
    };
    onSave(r);
    onClose();
  };

  return (
    <AnimatedSheet visible={visible} onClose={onClose}>
      <Text style={st.title}>{mode === 'edit' ? 'Edit routine' : 'Add to schedule'}</Text>
      <Text style={st.sub}>{mode === 'edit' ? 'Update or remove this routine' : 'Add a recurring block to your week'}</Text>

      <Text style={st.label}>WHAT IS IT?</Text>
      <TextInput style={st.input} placeholder="e.g. Morning run, Coffee with Sam" placeholderTextColor={colors.textGray} value={name} onChangeText={setName} maxLength={28} />
      <View style={st.emojiRow}>
        {EMOJIS.map((e) => (
          <Pressable key={e} style={[st.emoji, emoji === e && st.emojiSel, emoji === e && { borderColor: theme.accent, backgroundColor: `rgba(${theme.accentRgb}, 0.07)` }]} onPress={() => setEmoji(e)}><Text style={{ fontSize: 22 }}>{e}</Text></Pressable>
        ))}
      </View>

      <Text style={st.label}>WHEN?</Text>
      <View style={st.times}>
        <View style={st.timeCol}><Text style={st.timeLbl}>Start</Text><DateTimeField mode="time" value={start} onChange={setStart} /></View>
        <Text style={st.sep}>→</Text>
        <View style={st.timeCol}><Text style={st.timeLbl}>End</Text><DateTimeField mode="time" value={end} onChange={setEnd} /></View>
      </View>

      <Text style={st.label}>REPEATS ON</Text>
      <View style={st.days}>
        {DAY_LETTERS.map((d, i) => {
          const on = days.has(i);
          return (
            <Pressable key={i} style={[st.day, on && st.dayOn, on && { backgroundColor: theme.accent }]} onPress={() => setDays((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; })}>
              <Text style={[st.dayTxt, on && { color: '#fff' }]}>{d}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={st.label}>WITH FRIENDS</Text>
      <TextInput style={st.input} placeholder="🔍  Search all friends" placeholderTextColor={colors.textGray} value={query} onChangeText={setQuery} />
      {list.map((f) => {
        const on = picked.has(f.id);
        return (
          <View key={f.id} style={st.frow}>
            <Avatar initials={f.initials} size={38} color={f.avatarColor} uri={f.avatarUri} />
            <View style={{ flex: 1 }}>
              <Text style={st.frowA}>{f.name}</Text>
              <Text style={[st.frowB, f.free && { color: colors.free, fontWeight: '600' }]}>{f.sub}</Text>
            </View>
            <Pressable style={[st.addBtn, !on && { backgroundColor: theme.accent }, on && st.addBtnOn]} onPress={() => setPicked((s) => { const n = new Set(s); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n; })}>
              <Text style={[st.addBtnTxt, on && { color: colors.free }]}>{on ? 'Added ✓' : 'Add'}</Text>
            </Pressable>
          </View>
        );
      })}
      {list.length === 0 && <Text style={st.empty}>No friends match</Text>}
      {hiddenCount > 0 && <Text style={st.hint}>🔍 Search to add {hiddenCount} more friend{hiddenCount > 1 ? 's' : ''}</Text>}

      <Pressable style={[st.save, { backgroundColor: theme.accent }]} onPress={save}><Text style={st.saveTxt}>{mode === 'edit' ? 'Save routine' : 'Add routine'}</Text></Pressable>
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
  emojiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 9 },
  emoji: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent' },
  emojiSel: { borderColor: colors.accent, backgroundColor: 'rgba(224, 90, 132,0.07)' },
  times: { flexDirection: 'row', alignItems: 'flex-end', columnGap: 12 },
  timeCol: { rowGap: 6 },
  timeLbl: { fontSize: 11.5, fontWeight: '600', color: colors.textGray, marginLeft: 2 },
  sep: { fontSize: 16, color: colors.textGray, fontWeight: '700', marginBottom: 8 },
  days: { flexDirection: 'row', columnGap: 7 },
  day: { flex: 1, height: 40, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.accent },
  dayTxt: { fontSize: 13.5, fontWeight: '700', color: colors.textGray },
  frow: { flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 13, marginBottom: 8 },
  frowA: { fontSize: 14.5, fontWeight: '600', color: colors.textDark },
  frowB: { fontSize: 12.5, color: colors.textGray, marginTop: 1 },
  addBtn: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 15 },
  addBtnOn: { backgroundColor: '#f1e7ec' },
  addBtnTxt: { color: '#fff', fontSize: 13, fontWeight: '700' },
  empty: { textAlign: 'center', color: colors.textGray, fontSize: 13, paddingVertical: 8 },
  hint: { textAlign: 'center', color: colors.textGray, fontSize: 12.5, fontWeight: '600', paddingVertical: 6 },
  save: { marginTop: 20, backgroundColor: colors.accent, borderRadius: 16, padding: 16, alignItems: 'center' },
  saveTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  delete: { marginTop: 10, padding: 14, alignItems: 'center' },
  deleteTxt: { color: colors.mutedRed, fontSize: 15, fontWeight: '700' },
});
