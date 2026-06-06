import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Dot, SectionLabel, Sheet } from '@/components/ui';
import { FRIENDS, type MockFriend } from '@/data/mock';
import { colors, shadow } from '@/theme/tokens';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const COLS = ['MORN', 'AFT', 'EVE', 'NIGHT'];
const cellColor = (c: string) => (c === 'f' ? colors.free : c === 'm' ? 'rgba(255,204,51,0.5)' : '#e7e9f3');

export default function Friends() {
  const [q, setQ] = useState('');
  const [loc, setLoc] = useState<Record<string, boolean>>(
    Object.fromEntries(FRIENDS.map((f) => [f.id, f.locShared]))
  );
  const [open, setOpen] = useState<MockFriend | null>(null);

  const list = useMemo(
    () => FRIENDS.filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase())),
    [q]
  );

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <View style={st.header}><Text style={st.title}>Friends</Text></View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22 }} showsVerticalScrollIndicator={false}>
        <View style={[st.addBar, shadow.card]}>
          <TextInput placeholder="Add by phone number" placeholderTextColor={colors.textGray} style={st.addInput} keyboardType="phone-pad" />
          <View style={st.addBtn}><Text style={{ color: '#fff', fontSize: 24 }}>+</Text></View>
        </View>

        <SectionLabel>YOUR FRIENDS · {FRIENDS.length}</SectionLabel>
        <TextInput value={q} onChangeText={setQ} placeholder="🔍  Search your friends" placeholderTextColor={colors.textGray} style={[st.search, shadow.card]} />

        {list.map((f) => (
          <Pressable key={f.id} style={[st.friend, shadow.card]} onPress={() => setOpen(f)}>
            <Avatar initials={f.initials} />
            <View style={{ flex: 1 }}>
              <Text style={st.fName}>{f.name}</Text>
              <Text style={st.fLoc}>{f.loc}</Text>
            </View>
            <Pressable onPress={() => setLoc((m) => ({ ...m, [f.id]: !m[f.id] }))} style={st.toggleWrap} hitSlop={8}>
              <View style={[st.toggle, loc[f.id] && st.toggleOn]}>
                <View style={[st.knob, loc[f.id] && st.knobOn]} />
              </View>
              <Text style={st.toggleLbl}>Location</Text>
            </Pressable>
          </Pressable>
        ))}
        {list.length === 0 && <Text style={st.empty}>No friends match</Text>}
        <View style={{ height: 40 }} />
      </ScrollView>

      <Sheet visible={!!open} onClose={() => setOpen(null)}>
        {open && (
          <View>
            <View style={{ alignItems: 'center' }}>
              <Avatar initials={open.initials} size={86} />
              <Text style={st.pfName}>{open.name}</Text>
              <View style={st.pfStatus}><Dot status={open.status} size={9} /><Text style={st.pfStatusTxt}>{open.timer || open.loc}</Text></View>
            </View>

            <View style={st.actions}>
              {[
                { ic: 'chatbubble-outline', label: 'Message', c: colors.accent },
                { ic: 'call-outline', label: 'Call', c: colors.free },
                { ic: 'videocam-outline', label: 'FaceTime', c: colors.accent },
              ].map((a) => (
                <View key={a.label} style={{ alignItems: 'center', gap: 6 }}>
                  <View style={[st.actBtn, shadow.card]}><Ionicons name={a.ic as any} size={24} color={a.c} /></View>
                  <Text style={st.actLbl}>{a.label}</Text>
                </View>
              ))}
            </View>

            <SectionLabel>LOCATION</SectionLabel>
            <View style={[st.infoCard, shadow.card]}><Text>📍</Text><Text style={st.infoTx}>{open.loc}</Text></View>

            <SectionLabel>THIS WEEK</SectionLabel>
            <View style={[st.hmCard, shadow.card]}>
              <View style={st.hmRow}>
                <View style={{ width: 34 }} />
                {COLS.map((c) => <Text key={c} style={st.hmHead}>{c}</Text>)}
              </View>
              {open.week.map((row, r) => (
                <View key={r} style={st.hmRow}>
                  <Text style={st.hmDay}>{DAYS[r]}</Text>
                  {row.split('').map((ch, c) => (
                    <View key={c} style={[st.hmCell, { backgroundColor: cellColor(ch) }]} />
                  ))}
                </View>
              ))}
            </View>

            {open.status === 'free' && (
              <Pressable style={st.pling}><Text style={st.plingTxt}>Pling {open.name.split(' ')[0]}</Text></Pressable>
            )}
            <View style={{ height: 10 }} />
          </View>
        )}
      </Sheet>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  header: { paddingHorizontal: 22, paddingVertical: 10 },
  title: { fontSize: 28, fontWeight: '800', color: colors.textDark, letterSpacing: -0.5 },
  addBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 16, padding: 6, paddingLeft: 16 },
  addInput: { flex: 1, fontSize: 15, color: colors.textDark },
  addBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  search: { backgroundColor: '#fff', borderRadius: 14, padding: 13, paddingHorizontal: 16, fontSize: 15, color: colors.textDark, marginBottom: 8 },
  friend: { backgroundColor: '#fff', borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 10 },
  fName: { fontSize: 16, fontWeight: '600', color: colors.textDark },
  fLoc: { fontSize: 13, color: colors.textGray, marginTop: 1 },
  toggleWrap: { alignItems: 'center', gap: 3 },
  toggle: { width: 46, height: 27, borderRadius: 14, backgroundColor: colors.offline, padding: 2.5, justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.free },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  knobOn: { transform: [{ translateX: 19 }] },
  toggleLbl: { fontSize: 9.5, fontWeight: '600', color: colors.textGray },
  empty: { textAlign: 'center', color: colors.textGray, fontSize: 13, padding: 16 },
  // profile sheet
  pfName: { fontSize: 23, fontWeight: '800', color: colors.textDark, marginTop: 12 },
  pfStatus: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 5 },
  pfStatusTxt: { fontSize: 14, fontWeight: '600', color: colors.textGray },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 22 },
  actBtn: { width: 60, height: 60, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  actLbl: { fontSize: 11.5, fontWeight: '600', color: colors.textGray },
  infoCard: { backgroundColor: '#fff', borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoTx: { fontSize: 14, color: colors.textDark },
  hmCard: { backgroundColor: '#fff', borderRadius: 18, padding: 14 },
  hmRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 5 },
  hmHead: { flex: 1, fontSize: 9, fontWeight: '700', color: colors.textGray, textAlign: 'center' },
  hmDay: { width: 34, fontSize: 11, fontWeight: '700', color: colors.textDark },
  hmCell: { flex: 1, height: 26, borderRadius: 8 },
  pling: { backgroundColor: colors.accent, borderRadius: 18, padding: 16, alignItems: 'center', marginTop: 18 },
  plingTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
