import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Dot, SectionLabel, Sheet } from '@/components/ui';
import { FRIENDS, GROUPS, NAMES, type MockGroup, type You } from '@/data/mock';
import { colors, radius, shadow } from '@/theme/tokens';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const COLS = ['MORN', 'AFT', 'EVE', 'NIGHT'];

export default function Groups() {
  const [groups, setGroups] = useState<MockGroup[]>(GROUPS);
  const [openId, setOpenId] = useState<string | null>(null);
  const [propose, setPropose] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [cgName, setCgName] = useState('');
  const [cgPicked, setCgPicked] = useState<string[]>([]);
  const [peTitle, setPeTitle] = useState('');
  const [peEmoji, setPeEmoji] = useState('🏀');
  const [pePlace, setPePlace] = useState('');
  const [peSlot, setPeSlot] = useState('');
  const g = groups.find((x) => x.id === openId) || null;

  const rsvp = (gid: string, eid: string, choice: You) => {
    setGroups((arr) => arr.map((gr) => gr.id !== gid ? gr : {
      ...gr,
      events: gr.events.map((e) => e.id !== eid ? e : { ...e, me: e.me === choice ? null : choice }),
    }));
  };

  const togglePick = (i: string) => setCgPicked((a) => a.includes(i) ? a.filter((x) => x !== i) : [...a, i]);
  const createGroup = () => {
    const id = 'g' + Date.now();
    const members = cgPicked.map((i) => ({ i, n: NAMES[i] || i, s: 'offline' as const, st: 'no status yet' }));
    setGroups((a) => [...a, { id, name: cgName.trim() || 'New Circle', emoji: '✨', members, best: '✨ Sync calendars to see best times', heat: Array.from({ length: 7 }, () => [0, 0, 0, 0]), events: [] }]);
    setCreateOpen(false); setCgName(''); setCgPicked([]);
  };

  // Find Best Time: scan the heat matrix for blocks where everyone is free
  const bestSlots = (gr: MockGroup) => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const cols = ['morning', 'afternoon', 'evening', 'night'];
    const out: string[] = [];
    gr.heat.forEach((row, r) => row.forEach((v, c) => { if (gr.members.length && v >= gr.members.length) out.push(`${days[r]} ${cols[c]}`); }));
    return out.slice(0, 6);
  };
  const proposeEvent = () => {
    if (!g) return;
    const eid = 'e' + Date.now();
    setGroups((a) => a.map((gr) => gr.id !== g.id ? gr : {
      ...gr,
      events: [{ id: eid, emoji: peEmoji, title: peTitle.trim() || 'New event', place: pePlace.trim() || 'TBD', time: peSlot || 'TBD', going: ['ME'], maybe: [], cant: [], me: 'going' }, ...gr.events],
    }));
    setPropose(false); setPeTitle(''); setPePlace(''); setPeSlot(''); setPeEmoji('🏀');
  };

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <View style={st.header}><Text style={st.title}>Circles</Text></View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22 }} showsVerticalScrollIndicator={false}>
        <Pressable style={st.createBtn} onPress={() => setCreateOpen(true)}><Text style={st.createTxt}>+ Create a Circle</Text></Pressable>
        <SectionLabel>YOUR CIRCLES</SectionLabel>
        {groups.map((gr) => {
          const active = gr.events.some((e) => /today/i.test(e.time));
          return (
            <Pressable key={gr.id} style={[st.gCard, shadow.card]} onPress={() => setOpenId(gr.id)}>
              <View style={st.gTop}>
                <View style={st.gIcon}><Text style={{ fontSize: 23 }}>{gr.emoji}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={st.gName}>{gr.name}</Text>
                  <Text style={st.gMeta}>{gr.members.length} members</Text>
                </View>
                {active && <View style={st.activePill}><View style={st.blip} /><Text style={st.activeTxt}>Active now</Text></View>}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                <View style={{ flexDirection: 'row' }}>
                  {gr.members.map((m, n) => (
                    <View key={m.i} style={{ marginLeft: n ? -8 : 0, borderWidth: 2, borderColor: '#fff', borderRadius: 15 }}><Avatar initials={m.i} size={30} /></View>
                  ))}
                </View>
                <Text style={{ color: colors.textGray, fontSize: 20 }}>›</Text>
              </View>
            </Pressable>
          );
        })}
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* workspace */}
      <Modal visible={!!g} animationType="slide" onRequestClose={() => setOpenId(null)}>
        {g && (
          <SafeAreaView style={st.screen} edges={['top']}>
            <View style={st.wsHeader}>
              <Pressable style={st.back} onPress={() => setOpenId(null)}><Ionicons name="chevron-back" size={22} color={colors.accent} /></Pressable>
              <View>
                <Text style={st.title}>{g.name}</Text>
                <Text style={st.gMeta}>{g.members.length} members · {g.members.filter((m) => m.s === 'free').length} free now</Text>
              </View>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 22 }} showsVerticalScrollIndicator={false}>
              <SectionLabel>AVAILABILITY ROSTER</SectionLabel>
              {g.members.map((m) => (
                <View key={m.i} style={[st.member, shadow.card]}>
                  <Avatar initials={m.i} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.memName}>{m.n}</Text>
                    <Text style={[st.memSub, m.s === 'free' && { color: colors.free, fontWeight: '600' }]}>{m.st}</Text>
                  </View>
                  <Dot status={m.s} />
                </View>
              ))}

              <SectionLabel>BEST TIMES TO MEET</SectionLabel>
              <View style={[st.hmCard, shadow.card]}>
                <Text style={st.best}>{g.best}</Text>
                <View style={st.hmRow}><View style={{ width: 32 }} />{COLS.map((c) => <Text key={c} style={st.hmHead}>{c}</Text>)}</View>
                {g.heat.map((row, r) => (
                  <View key={r} style={st.hmRow}>
                    <Text style={st.hmDay}>{DAYS[r]}</Text>
                    {row.map((v, c) => {
                      const all = v >= g.members.length;
                      const bg = v === 0 ? '#EEF0FB' : all ? 'rgba(91,97,232,0.95)' : 'rgba(91,97,232,0.42)';
                      return <View key={c} style={[st.hmCell, { backgroundColor: bg }]}>{all && <Text style={{ color: '#fff', fontSize: 11 }}>★</Text>}</View>;
                    })}
                  </View>
                ))}
              </View>

              <SectionLabel>EVENTS</SectionLabel>
              <Pressable style={st.proposeBtn} onPress={() => setPropose(true)}><Text style={st.proposeTxt}>+ Propose Circle Event</Text></Pressable>
              {g.events.map((e) => {
                const cnt = (a: string[], k: You) => a.length + (e.me === k ? 1 : 0);
                const sel: Record<string, any> = { going: { backgroundColor: colors.accent, borderColor: colors.accent }, maybe: { backgroundColor: colors.busy, borderColor: colors.busy }, cant: { backgroundColor: '#ff5a5a', borderColor: '#ff5a5a' } };
                return (
                  <View key={e.id} style={[st.card, shadow.card]}>
                    <View style={st.row}>
                      <View style={st.icon}><Text style={{ fontSize: 22 }}>{e.emoji}</Text></View>
                      <View style={{ flex: 1 }}>
                        <Text style={st.cardTitle}>{e.title}</Text>
                        <Text style={st.cardSub}>📍 {e.place} · 🕑 {e.time}</Text>
                      </View>
                    </View>
                    <Text style={st.roster}>
                      <Text style={{ color: colors.free }}>{cnt(e.going, 'going')} going</Text> · <Text style={{ color: '#c98a00' }}>{cnt(e.maybe, 'maybe')} maybe</Text> · <Text style={{ color: colors.textGray }}>{cnt(e.cant, 'cant')} can't</Text>
                    </Text>
                    <View style={st.rsvp}>
                      {(['going', 'maybe', 'cant'] as You[]).map((k) => (
                        <Pressable key={k} style={[st.rsvpBtn, e.me === k && sel[k], k === 'going' && !e.me && { backgroundColor: colors.accent, borderColor: colors.accent }]} onPress={() => rsvp(g.id, e.id, k)}>
                          <Text style={[st.rsvpTxt, (e.me === k || (k === 'going' && !e.me)) && { color: '#fff' }]}>{k === 'cant' ? "Can't" : k[0].toUpperCase() + k.slice(1)}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                );
              })}
              <View style={{ height: 40 }} />
            </ScrollView>
          </SafeAreaView>
        )}
      </Modal>

      {/* propose event */}
      <Sheet visible={propose} onClose={() => setPropose(false)}>
        <Text style={st.dTitle}>Propose an event</Text>
        <SectionLabel>ACTIVITY</SectionLabel>
        <TextInput value={peTitle} onChangeText={setPeTitle} placeholder="e.g. Saturday pickup" placeholderTextColor={colors.textGray} style={[st.input, shadow.card]} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 9 }}>
          {['🏀', '☕', '🍜', '📚', '🎮', '🎬'].map((e) => (
            <Pressable key={e} style={[st.emojiChip, peEmoji === e && st.emojiChipSel]} onPress={() => setPeEmoji(e)}><Text style={{ fontSize: 24 }}>{e}</Text></Pressable>
          ))}
        </View>
        <SectionLabel>LOCATION</SectionLabel>
        <TextInput value={pePlace} onChangeText={setPePlace} placeholder="Where?" placeholderTextColor={colors.textGray} style={[st.input, shadow.card]} />
        <SectionLabel>WHEN · ✨ BEST TIMES (EVERYONE FREE)</SectionLabel>
        {g && bestSlots(g).length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {bestSlots(g).map((sl) => (
              <Pressable key={sl} style={[st.slot, peSlot === sl && st.slotSel]} onPress={() => setPeSlot(sl)}><Text style={[st.slotTxt, peSlot === sl && { color: colors.accent }]}>{sl}</Text></Pressable>
            ))}
          </View>
        ) : <Text style={{ color: colors.textGray, fontSize: 12.5 }}>No fully-free blocks yet — type a time below.</Text>}
        <TextInput value={peSlot} onChangeText={setPeSlot} placeholder="Or type a time" placeholderTextColor={colors.textGray} style={[st.input, shadow.card, { marginTop: 10 }]} />
        <Pressable style={[st.proposeBtn, { marginTop: 22 }]} onPress={proposeEvent}><Text style={st.proposeTxt}>Propose to circle</Text></Pressable>
        <View style={{ height: 10 }} />
      </Sheet>

      {/* create group */}
      <Sheet visible={createOpen} onClose={() => setCreateOpen(false)}>
        <Text style={st.dTitle}>Create a circle</Text>
        <SectionLabel>CIRCLE NAME</SectionLabel>
        <TextInput value={cgName} onChangeText={setCgName} placeholder="e.g. The Gym Crew" placeholderTextColor={colors.textGray} style={[st.input, shadow.card]} />
        <SectionLabel>ADD FRIENDS</SectionLabel>
        {FRIENDS.map((f) => {
          const on = cgPicked.includes(f.initials);
          return (
            <View key={f.id} style={[st.member, shadow.card]}>
              <Avatar initials={f.initials} size={36} />
              <View style={{ flex: 1 }}><Text style={st.memName}>{f.name}</Text></View>
              <Pressable style={[st.addBtn, on && st.addBtnOn]} onPress={() => togglePick(f.initials)}>
                <Text style={[st.addBtnTxt, on && { color: colors.free }]}>{on ? 'Added ✓' : 'Add'}</Text>
              </Pressable>
            </View>
          );
        })}
        <Pressable style={[st.createBtn, { marginTop: 16 }]} onPress={createGroup}><Text style={st.createTxt}>Create circle</Text></Pressable>
        <View style={{ height: 10 }} />
      </Sheet>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  header: { paddingHorizontal: 22, paddingVertical: 10 },
  title: { fontSize: 28, fontWeight: '800', color: colors.textDark, letterSpacing: -0.5 },
  createBtn: { backgroundColor: colors.accent, borderRadius: 18, padding: 16, alignItems: 'center', ...shadow.hero },
  createTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  gCard: { backgroundColor: '#fff', borderRadius: 20, padding: 16, marginBottom: 10 },
  gTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  gIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: 'rgba(91,97,232,0.1)', alignItems: 'center', justifyContent: 'center' },
  gName: { fontSize: 16.5, fontWeight: '700', color: colors.textDark },
  gMeta: { fontSize: 12.5, color: colors.textGray, marginTop: 1 },
  activePill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(34,197,94,0.12)', paddingVertical: 4, paddingHorizontal: 9, borderRadius: 9 },
  blip: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.free },
  activeTxt: { fontSize: 11, fontWeight: '700', color: colors.free },
  wsHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingVertical: 10 },
  back: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...shadow.card },
  member: { backgroundColor: '#fff', borderRadius: 16, padding: 11, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  memName: { fontSize: 14.5, fontWeight: '600', color: colors.textDark },
  input: { backgroundColor: '#fff', borderRadius: 14, padding: 14, fontSize: 15, color: colors.textDark },
  emojiChip: { width: 56, height: 54, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent', ...shadow.card },
  emojiChipSel: { borderColor: colors.accent, backgroundColor: 'rgba(91,97,232,0.07)' },
  slot: { backgroundColor: 'rgba(91,97,232,0.09)', borderRadius: 11, paddingVertical: 9, paddingHorizontal: 13, borderWidth: 1.5, borderColor: 'transparent' },
  slotSel: { borderColor: colors.accent, backgroundColor: 'rgba(91,97,232,0.16)' },
  slotTxt: { fontSize: 13, fontWeight: '700', color: colors.accent },
  addBtn: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 15 },
  addBtnOn: { backgroundColor: '#e9ecf5' },
  addBtnTxt: { color: '#fff', fontSize: 13, fontWeight: '700' },
  memSub: { fontSize: 12, color: colors.textGray, marginTop: 1 },
  hmCard: { backgroundColor: '#fff', borderRadius: 18, padding: 14 },
  best: { fontSize: 13, fontWeight: '700', color: colors.accent, marginBottom: 12 },
  hmRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 5 },
  hmHead: { flex: 1, fontSize: 9, fontWeight: '700', color: colors.textGray, textAlign: 'center' },
  hmDay: { width: 32, fontSize: 11, fontWeight: '700', color: colors.textDark },
  hmCell: { flex: 1, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  proposeBtn: { backgroundColor: colors.accent, borderRadius: 16, padding: 15, alignItems: 'center', marginBottom: 12, ...shadow.hero },
  proposeTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
  card: { backgroundColor: '#fff', borderRadius: 20, padding: 16, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(91,97,232,0.1)', alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.textDark },
  cardSub: { fontSize: 12.5, color: colors.textGray, marginTop: 2 },
  roster: { fontSize: 12.5, fontWeight: '700', marginBottom: 11, color: colors.textGray },
  rsvp: { flexDirection: 'row', gap: 8 },
  rsvpBtn: { flex: 1, borderWidth: 1.5, borderColor: '#e3e5ee', backgroundColor: '#fff', borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  rsvpTxt: { fontSize: 13.5, fontWeight: '700', color: colors.textGray },
  dTitle: { fontSize: 22, fontWeight: '800', color: colors.textDark, textAlign: 'center', marginTop: 12 },
});
