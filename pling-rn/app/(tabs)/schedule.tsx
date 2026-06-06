import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, SectionLabel, Sheet } from '@/components/ui';
import { FRIENDS, ROUTINES, type MockRoutine } from '@/data/mock';
import { colors, shadow } from '@/theme/tokens';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const EMOJIS = ['🏋️', '📚', '🏃', '☕', '🍜', '🎮', '✨'];
const fmt12 = (t: string) => {
  const [hRaw, m] = t.split(':');
  let h = parseInt(hRaw || '0', 10);
  const ap = h < 12 ? 'AM' : 'PM';
  h = h % 12 || 12;
  return `${h}:${(m ?? '00').padStart(2, '0')} ${ap}`;
};

function Toggle({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <View style={[stt.toggle, on && stt.toggleOn]}><View style={[stt.knob, on && stt.knobOn]} /></View>
    </Pressable>
  );
}

export default function Schedule() {
  const [calOn, setCalOn] = useState(true);
  const [routines, setRoutines] = useState<MockRoutine[]>(ROUTINES);
  const [edit, setEdit] = useState<MockRoutine | 'new' | null>(null);
  // form state
  const [fName, setFName] = useState('');
  const [fEmoji, setFEmoji] = useState('🏋️');
  const [fStart, setFStart] = useState('07:00');
  const [fEnd, setFEnd] = useState('08:00');
  const [fDays, setFDays] = useState<number[]>([]);
  const [fFriends, setFFriends] = useState<string[]>([]);

  const toggleRoutine = (id: string) => setRoutines((a) => a.map((r) => r.id === id ? { ...r, on: !r.on } : r));
  const toggleDay = (i: number) => setFDays((d) => d.includes(i) ? d.filter((x) => x !== i) : [...d, i]);
  const toggleFriend = (i: string) => setFFriends((f) => f.includes(i) ? f.filter((x) => x !== i) : [...f, i]);

  const openSheet = (r: MockRoutine | 'new') => {
    if (r === 'new') { setFName(''); setFEmoji('🏋️'); setFStart('07:00'); setFEnd('08:00'); setFDays([0, 2, 4]); setFFriends([]); }
    else { setFName(r.name); setFEmoji(r.emoji); setFStart('07:00'); setFEnd('08:00'); setFDays(r.days); setFFriends(r.friends); }
    setEdit(r);
  };
  const save = () => {
    const when = fEnd && fEnd !== fStart ? `${fmt12(fStart)} – ${fmt12(fEnd)}` : fmt12(fStart);
    const data = { emoji: fEmoji, name: fName.trim() || 'New routine', when, days: fDays, friends: fFriends };
    if (edit === 'new') setRoutines((a) => [...a, { id: 'r' + Date.now(), on: true, ...data }]);
    else if (edit) setRoutines((a) => a.map((r) => r.id === edit.id ? { ...r, ...data } : r));
    setEdit(null);
  };

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <View style={st.header}><Text style={st.title}>Schedule</Text></View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22 }} showsVerticalScrollIndicator={false}>
        <View style={[st.cal, shadow.card]}>
          <View style={st.calIcon}><Text style={{ fontSize: 20 }}>📅</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={st.calT}>Calendar synced</Text>
            <Text style={st.calS}>Auto-sets you busy during classes</Text>
          </View>
          <Toggle on={calOn} onPress={() => setCalOn((v) => !v)} />
        </View>

        <SectionLabel>RECURRING</SectionLabel>
        {routines.map((r) => (
          <Pressable key={r.id} style={[st.routine, shadow.card]} onPress={() => openSheet(r)}>
            <View style={st.rTop}>
              <View style={st.rIcon}><Text style={{ fontSize: 23 }}>{r.emoji}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={st.rName}>{r.name}</Text>
                <Text style={st.rWhen}>{r.when}</Text>
              </View>
              <Toggle on={r.on} onPress={() => toggleRoutine(r.id)} />
            </View>
            <View style={st.rBottom}>
              <View style={{ flexDirection: 'row', gap: 5 }}>
                {DAY_LABELS.map((d, i) => (
                  <View key={i} style={[st.day, r.days.includes(i) && st.dayOn]}>
                    <Text style={[st.dayTxt, r.days.includes(i) && { color: '#fff' }]}>{d}</Text>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row' }}>
                {r.friends.map((f, n) => (
                  <View key={f} style={{ marginLeft: n ? -8 : 0, borderWidth: 2, borderColor: '#fff', borderRadius: 14 }}><Avatar initials={f} size={28} /></View>
                ))}
              </View>
            </View>
          </Pressable>
        ))}

        <Pressable style={st.addRoutine} onPress={() => openSheet('new')}><Text style={st.addRoutineTxt}>+ New routine</Text></Pressable>
        <View style={{ height: 40 }} />
      </ScrollView>

      <Sheet visible={!!edit} onClose={() => setEdit(null)}>
        <Text style={st.sheetTitle}>{edit === 'new' ? 'Add to schedule' : 'Manage routine'}</Text>
        {edit === 'new' && (
          <Pressable style={st.upload}><Text style={{ fontSize: 26 }}>📤</Text><View style={{ flex: 1 }}>
            <Text style={st.uploadA}>Upload class schedule</Text><Text style={st.uploadB}>PDF or screenshot · AI auto-fills your times</Text>
          </View><Text style={{ color: '#fff', fontSize: 22 }}>›</Text></Pressable>
        )}

        <SectionLabel>WHAT IS IT?</SectionLabel>
        <TextInput value={fName} onChangeText={setFName} placeholder="e.g. Morning run" placeholderTextColor={colors.textGray} style={[st.input, shadow.card]} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 9 }}>
          {EMOJIS.map((e) => (
            <Pressable key={e} style={[st.emojiChip, fEmoji === e && st.emojiChipSel]} onPress={() => setFEmoji(e)}><Text style={{ fontSize: 22 }}>{e}</Text></Pressable>
          ))}
        </View>

        <SectionLabel>WHEN?</SectionLabel>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TextInput value={fStart} onChangeText={setFStart} placeholder="07:00" placeholderTextColor={colors.textGray} style={[st.input, shadow.card, { flex: 1 }]} />
          <Text style={{ color: colors.textGray }}>→</Text>
          <TextInput value={fEnd} onChangeText={setFEnd} placeholder="08:00" placeholderTextColor={colors.textGray} style={[st.input, shadow.card, { flex: 1 }]} />
        </View>

        <SectionLabel>REPEATS ON</SectionLabel>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {DAY_LABELS.map((d, i) => (
            <Pressable key={i} style={[st.dayChip, fDays.includes(i) && st.dayChipOn]} onPress={() => toggleDay(i)}>
              <Text style={[st.dayChipTxt, fDays.includes(i) && { color: '#fff' }]}>{d}</Text>
            </Pressable>
          ))}
        </View>

        <SectionLabel>WITH FRIENDS</SectionLabel>
        {FRIENDS.map((f) => {
          const on = fFriends.includes(f.initials);
          return (
            <View key={f.id} style={[st.frow, shadow.card]}>
              <Avatar initials={f.initials} size={36} />
              <View style={{ flex: 1 }}><Text style={st.frowName}>{f.name}</Text></View>
              <Pressable style={[st.addBtn, on && st.addBtnOn]} onPress={() => toggleFriend(f.initials)}>
                <Text style={[st.addBtnTxt, on && { color: colors.free }]}>{on ? 'Added ✓' : 'Add'}</Text>
              </Pressable>
            </View>
          );
        })}

        <Pressable style={st.save} onPress={save}><Text style={st.saveTxt}>{edit === 'new' ? 'Add routine' : 'Save changes'}</Text></Pressable>
        {edit && edit !== 'new' && (
          <Pressable style={st.delete} onPress={() => { setRoutines((a) => a.filter((r) => r.id !== (edit as MockRoutine).id)); setEdit(null); }}>
            <Text style={st.deleteTxt}>Delete routine</Text>
          </Pressable>
        )}
        <View style={{ height: 10 }} />
      </Sheet>
    </SafeAreaView>
  );
}

const stt = StyleSheet.create({
  toggle: { width: 46, height: 27, borderRadius: 14, backgroundColor: colors.offline, padding: 2.5, justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.free },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  knobOn: { transform: [{ translateX: 19 }] },
});

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  header: { paddingHorizontal: 22, paddingVertical: 10 },
  title: { fontSize: 28, fontWeight: '800', color: colors.textDark, letterSpacing: -0.5 },
  cal: { backgroundColor: '#fff', borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  calIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: 'rgba(91,97,232,0.1)', alignItems: 'center', justifyContent: 'center' },
  calT: { fontSize: 15, fontWeight: '600', color: colors.textDark },
  calS: { fontSize: 12.5, color: colors.textGray, marginTop: 1 },
  routine: { backgroundColor: '#fff', borderRadius: 20, padding: 16, marginBottom: 10 },
  rTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  rIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: 'rgba(91,97,232,0.1)', alignItems: 'center', justifyContent: 'center' },
  rName: { fontSize: 16, fontWeight: '700', color: colors.textDark },
  rWhen: { fontSize: 13, color: colors.textGray, marginTop: 1 },
  rBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  day: { width: 26, height: 26, borderRadius: 8, backgroundColor: '#f0f1f6', alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.accent },
  dayTxt: { fontSize: 11, fontWeight: '700', color: colors.textGray },
  addRoutine: { borderWidth: 1.5, borderColor: colors.offline, borderStyle: 'dashed', borderRadius: 18, padding: 16, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.55)' },
  addRoutineTxt: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  sheetTitle: { fontSize: 22, fontWeight: '800', color: colors.textDark, textAlign: 'center', marginBottom: 4 },
  upload: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.accent, borderRadius: 18, padding: 16, marginTop: 12 },
  uploadA: { color: '#fff', fontSize: 15.5, fontWeight: '700' },
  uploadB: { color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 1 },
  input: { backgroundColor: '#fff', borderRadius: 14, padding: 14, fontSize: 15, color: colors.textDark },
  emojiChip: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent', ...shadow.card },
  emojiChipSel: { borderColor: colors.accent, backgroundColor: 'rgba(91,97,232,0.07)' },
  dayChip: { flex: 1, paddingVertical: 10, borderRadius: 11, backgroundColor: '#fff', alignItems: 'center', borderWidth: 1.5, borderColor: 'transparent', ...shadow.card },
  dayChipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  dayChipTxt: { fontSize: 13, fontWeight: '700', color: colors.textDark },
  frow: { backgroundColor: '#fff', borderRadius: 16, padding: 11, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  frowName: { fontSize: 14.5, fontWeight: '600', color: colors.textDark },
  addBtn: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 15 },
  addBtnOn: { backgroundColor: '#e9ecf5' },
  addBtnTxt: { color: '#fff', fontSize: 13, fontWeight: '700' },
  save: { backgroundColor: colors.accent, borderRadius: 18, padding: 16, alignItems: 'center', marginTop: 22 },
  saveTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  delete: { backgroundColor: '#fff', borderRadius: 16, padding: 15, alignItems: 'center', marginTop: 10 },
  deleteTxt: { color: '#ff3b30', fontSize: 15, fontWeight: '700' },
});
