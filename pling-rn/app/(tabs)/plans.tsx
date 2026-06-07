import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Avatar, SectionLabel, Segmented, Sheet } from '@/components/ui';
import { GROUPS, HANGOUTS, NAMES, type MockHangout, type You } from '@/data/mock';
import { colors, radius, shadow } from '@/theme/tokens';

const RANK: Record<You, number> = { host: 0, going: 1, maybe: 2, cant: 3, invited: 9 };
const first = (n: string) => (n === 'You' ? 'You' : n.split(' ')[0]);
const ACTS = ['☕', '🏀', '🍜', '📚', '🎮', '✨'];

export default function Plans() {
  const [seg, setSeg] = useState<'now' | 'upcoming'>('now');
  const [list, setList] = useState<MockHangout[]>(HANGOUTS);
  const [detail, setDetail] = useState<string | null>(null);
  const [create, setCreate] = useState(false);
  const [toast, setToast] = useState('');
  // create-hangout form state
  const [cEmoji, setCEmoji] = useState('☕');
  const [cTitle, setCTitle] = useState('');
  const [cPlace, setCPlace] = useState('');
  const [cWhen, setCWhen] = useState('Now');
  const [cDur, setCDur] = useState('1 hr');

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(''), 2200); };

  const setRsvp = (id: string, choice: You) => {
    setList((arr) => arr.map((h) => {
      if (h.id !== id) return h;
      const prev = h.you;
      const going = h.going.filter((i) => i !== 'ME');
      if (choice === 'going') going.push('ME');
      if (choice === 'going' && prev === 'cant') flash('Pinged ' + first(h.host) + " — you're in 🎉");
      else if (prev === 'invited') flash('Replied · ' + (choice === 'going' ? "you're in" : choice));
      return { ...h, you: choice, going };
    }));
  };
  const removeH = (id: string, verb: string) => {
    const h = list.find((x) => x.id === id);
    setList((arr) => arr.filter((x) => x.id !== id));
    setDetail(null);
    flash(verb + ' ' + (h?.title ?? ''));
  };
  const createHangout = () => {
    const id = 'h' + Date.now();
    setList((a) => [
      { id, emoji: cEmoji, title: cTitle.trim() || 'Hangout', host: 'You', hostI: 'ME', place: cPlace.trim() || 'TBD', when: cWhen, dur: cDur, going: ['ME'], you: 'host' },
      ...a,
    ]);
    setCreate(false); setCTitle(''); setCPlace(''); setCEmoji('☕'); setCWhen('Now'); setCDur('1 hr');
    flash('Hangout created 🎉');
  };

  const invites = list.filter((h) => h.you === 'invited');
  const live = list.filter((h) => h.you !== 'invited').sort((a, b) => RANK[a.you] - RANK[b.you]);
  const cur = list.find((h) => h.id === detail) || null;

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <View style={st.header}><Text style={st.title}>Plans</Text></View>

      <View style={{ alignItems: 'center', marginVertical: 6 }}>
        <Segmented options={[{ key: 'now', label: 'Now' }, { key: 'upcoming', label: 'Upcoming' }]} value={seg} onChange={setSeg} />
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 22 }} showsVerticalScrollIndicator={false}>
        {seg === 'now' ? (
          <>
            <LinearGradient colors={colors.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[st.freeHero, shadow.hero]}>
              <Text style={st.heroBig}>3 friends free</Text>
              <Text style={st.heroSub}>right now · good time to link up</Text>
            </LinearGradient>

            <Pressable style={[st.startBtn]} onPress={() => setCreate(true)}><Text style={st.startTxt}>+ Start a hangout</Text></Pressable>

            {invites.length > 0 && <SectionLabel>INVITES</SectionLabel>}
            {invites.map((h) => (
              <Pressable key={h.id} style={[st.card, shadow.card]} onPress={() => setDetail(h.id)}>
                <Row emoji={h.emoji} title={h.title} sub={`${first(h.host)} invited you · ${h.place}`} />
                <Rsvp you={h.you} onPick={(c) => setRsvp(h.id, c)} />
              </Pressable>
            ))}

            <SectionLabel>HAPPENING NOW</SectionLabel>
            {live.map((h) => (
              <Pressable key={h.id} style={[st.card, shadow.card, h.you === 'cant' && { opacity: 0.58 }]} onPress={() => setDetail(h.id)}>
                <Row emoji={h.emoji} title={h.title} sub={`${first(h.host)} · ${h.place} · now`} pill={h.you} />
                <Avatars list={h.going} />
                {h.you !== 'host' && <Rsvp you={h.you} onPick={(c) => setRsvp(h.id, c)} />}
              </Pressable>
            ))}
            {live.length === 0 && <Text style={st.empty}>Nothing live right now.</Text>}
          </>
        ) : (
          <>
            <SectionLabel>UPCOMING · FROM YOUR CIRCLES</SectionLabel>
            {GROUPS.flatMap((g) => g.events.map((e) => (
              <View key={g.id + e.id} style={[st.card, shadow.card]}>
                <View style={st.grpChip}><Text style={st.grpChipTxt}>👥 {g.name}</Text></View>
                <Row emoji={e.emoji} title={e.title} sub={`📍 ${e.place} · 🕑 ${e.time}`} />
                <Text style={st.roster}><Text style={{ color: colors.free }}>{e.going.length} going</Text> · {e.maybe.length} maybe · {e.cant.length} can't</Text>
              </View>
            )))}
          </>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* detail sheet */}
      <Sheet visible={!!cur} onClose={() => setDetail(null)}>
        {cur && (
          <View>
            <View style={{ alignItems: 'center' }}>
              <View style={st.bigIcon}><Text style={{ fontSize: 30 }}>{cur.emoji}</Text></View>
              <Text style={st.dTitle}>{cur.title}</Text>
              <Text style={st.dSub}>{cur.you === 'host' ? "You're hosting" : first(cur.host) + ' invited you'}</Text>
            </View>
            <SectionLabel>DETAILS</SectionLabel>
            <Info ic="🕑" tx={cur.when} /><Info ic="⏳" tx={cur.dur === 'Open' ? 'Open-ended' : cur.dur} /><Info ic="📍" tx={cur.place} />
            <SectionLabel>MEMBERS · {cur.going.length}</SectionLabel>
            {cur.going.map((i) => (
              <View key={i} style={[st.member, shadow.card]}>
                <Avatar initials={i} size={34} />
                <Text style={st.memName}>{NAMES[i] || i}</Text>
                <Text style={[st.tag, i === cur.hostI && st.tagHost]}>{i === cur.hostI ? 'Host' : 'Going'}</Text>
              </View>
            ))}
            {cur.you !== 'host' && (<><SectionLabel>YOUR RSVP</SectionLabel><Rsvp you={cur.you} onPick={(c) => setRsvp(cur.id, c)} /></>)}
            <Pressable style={[st.action, st.actionAdd]} onPress={() => flash('Pick a friend to add — coming soon')}><Text style={st.actionAddTxt}>+ Add a friend</Text></Pressable>
            {cur.you === 'host'
              ? (<>
                  <Pressable style={st.action} onPress={() => flash('Manage members — coming soon')}><Text style={st.actionTxt}>Manage members</Text></Pressable>
                  <Pressable style={[st.action, st.danger]} onPress={() => removeH(cur.id, 'Deleted')}><Text style={st.dangerTxt}>Delete hangout</Text></Pressable>
                </>)
              : (<Pressable style={[st.action, st.danger]} onPress={() => removeH(cur.id, 'You left')}><Text style={st.dangerTxt}>Leave hangout</Text></Pressable>)}
            <View style={{ height: 10 }} />
          </View>
        )}
      </Sheet>

      {/* create sheet */}
      <Sheet visible={create} onClose={() => setCreate(false)}>
        <Text style={st.dTitle}>Start a hangout</Text>
        <SectionLabel>WHAT ARE YOU DOING?</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
          {ACTS.map((e) => (
            <Pressable key={e} style={[st.actChip, cEmoji === e && st.actChipSel]} onPress={() => setCEmoji(e)}>
              <Text style={{ fontSize: 24 }}>{e}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput value={cTitle} onChangeText={setCTitle} placeholder="Name it (e.g. Coffee run)" placeholderTextColor={colors.textGray} style={[st.input, shadow.card, { marginTop: 10 }]} />

        <SectionLabel>WHERE?</SectionLabel>
        <TextInput value={cPlace} onChangeText={setCPlace} placeholder="Add a place" placeholderTextColor={colors.textGray} style={[st.input, shadow.card]} />

        <SectionLabel>WHEN? · SPONTANEOUS ONLY</SectionLabel>
        <Chips options={['Now', '+30 min', '+1 hr']} value={cWhen} onPick={setCWhen} />

        <SectionLabel>HOW LONG?</SectionLabel>
        <Chips options={['30 min', '1 hr', '2 hr']} value={cDur} onPick={setCDur} />

        <Pressable style={[st.action, st.actionAdd, { marginTop: 22 }]} onPress={createHangout}>
          <Text style={st.actionAddTxt}>Create hangout</Text>
        </Pressable>
        <View style={{ height: 10 }} />
      </Sheet>

      {!!toast && <View style={st.toast}><Text style={st.toastTxt}>{toast}</Text></View>}
    </SafeAreaView>
  );
}

function Row({ emoji, title, sub, pill }: { emoji: string; title: string; sub: string; pill?: You }) {
  const pillLabel: Record<You, string> = { host: 'Hosting', going: 'Going', maybe: 'Maybe', cant: "Can't", invited: '' };
  const pillColor: Record<string, string> = { host: colors.accent, going: colors.free, maybe: '#c98a00', cant: '#e23b3b' };
  return (
    <View style={st.row}>
      <View style={st.icon}><Text style={{ fontSize: 22 }}>{emoji}</Text></View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={st.cardTitle}>{title}</Text>
          {pill && pill !== 'invited' && (
            <Text style={[st.pill, { color: pillColor[pill], backgroundColor: pillColor[pill] + '22' }]}>{pillLabel[pill]}</Text>
          )}
        </View>
        <Text style={st.cardSub}>{sub}</Text>
      </View>
    </View>
  );
}
function Avatars({ list }: { list: string[] }) {
  return <View style={{ flexDirection: 'row', marginTop: 8 }}>{list.map((i, n) => (
    <View key={i} style={{ marginLeft: n ? -8 : 0, borderWidth: 2, borderColor: '#fff', borderRadius: 16 }}><Avatar initials={i} size={28} /></View>
  ))}</View>;
}
function Rsvp({ you, onPick }: { you: You; onPick: (c: You) => void }) {
  const opts: { k: You; l: string }[] = [{ k: 'going', l: 'Going' }, { k: 'maybe', l: 'Maybe' }, { k: 'cant', l: "Can't" }];
  const sel: Record<string, any> = { going: { backgroundColor: colors.accent, borderColor: colors.accent, color: '#fff' }, maybe: { backgroundColor: colors.busy, borderColor: colors.busy, color: '#5b4b00' }, cant: { backgroundColor: '#ff5a5a', borderColor: '#ff5a5a', color: '#fff' } };
  return (
    <View style={st.rsvp}>
      {opts.map((o) => {
        const on = you === o.k;
        return (
          <Pressable key={o.k} style={[st.rsvpBtn, on && sel[o.k]]} onPress={(e) => { (e as any).stopPropagation?.(); onPick(o.k); }}>
            <Text style={[st.rsvpTxt, on && { color: sel[o.k].color }]}>{o.l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
const Info = ({ ic, tx }: { ic: string; tx: string }) => (
  <View style={[st.member, shadow.card]}><Text>{ic}</Text><Text style={[st.memName, { fontWeight: '500' }]}>{tx}</Text></View>
);
function Chips({ options, value, onPick }: { options: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {options.map((o) => {
        const on = o === value;
        return (
          <Pressable key={o} style={[st.durChip, shadow.card, on && st.durChipSel]} onPress={() => onPick(o)}>
            <Text style={[st.durChipTxt, on && { color: colors.accent }]}>{o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  header: { paddingHorizontal: 22, paddingVertical: 10 },
  title: { fontSize: 28, fontWeight: '800', color: colors.textDark, letterSpacing: -0.5 },
  freeHero: { borderRadius: radius.card, padding: 20 },
  heroBig: { color: '#fff', fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  heroSub: { color: 'rgba(255,255,255,0.88)', fontSize: 14, marginTop: 2 },
  startBtn: { backgroundColor: colors.accent, borderRadius: 18, padding: 17, alignItems: 'center', marginTop: 16, ...shadow.hero },
  startTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  card: { backgroundColor: '#fff', borderRadius: 20, padding: 16, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(91,97,232,0.1)', alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.textDark },
  cardSub: { fontSize: 12.5, color: colors.textGray, marginTop: 2 },
  pill: { fontSize: 10.5, fontWeight: '700', paddingVertical: 3, paddingHorizontal: 9, borderRadius: 7, overflow: 'hidden' },
  rsvp: { flexDirection: 'row', gap: 8, marginTop: 12 },
  rsvpBtn: { flex: 1, borderWidth: 1.5, borderColor: '#e3e5ee', backgroundColor: '#fff', borderRadius: 11, paddingVertical: 9, alignItems: 'center' },
  rsvpTxt: { fontSize: 13, fontWeight: '700', color: colors.textGray },
  empty: { textAlign: 'center', color: colors.textGray, fontSize: 13, padding: 18 },
  grpChip: { alignSelf: 'flex-start', backgroundColor: 'rgba(91,97,232,0.1)', borderRadius: 8, paddingVertical: 3, paddingHorizontal: 9, marginBottom: 10 },
  grpChipTxt: { fontSize: 11, fontWeight: '700', color: colors.accent },
  roster: { fontSize: 12.5, fontWeight: '700', color: colors.textGray, marginTop: 10 },
  // detail
  bigIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(91,97,232,0.12)', alignItems: 'center', justifyContent: 'center' },
  dTitle: { fontSize: 22, fontWeight: '800', color: colors.textDark, textAlign: 'center', marginTop: 12 },
  dSub: { fontSize: 13.5, color: colors.textGray, textAlign: 'center', marginTop: 2 },
  member: { backgroundColor: '#fff', borderRadius: 14, padding: 11, flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 7 },
  memName: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.textDark },
  tag: { fontSize: 10.5, fontWeight: '700', color: colors.free, backgroundColor: 'rgba(34,197,94,0.14)', paddingVertical: 3, paddingHorizontal: 9, borderRadius: 7, overflow: 'hidden' },
  tagHost: { color: colors.accent, backgroundColor: 'rgba(91,97,232,0.12)' },
  action: { borderRadius: 14, padding: 14, alignItems: 'center', marginTop: 10, backgroundColor: '#f0f1f6' },
  actionTxt: { fontSize: 15, fontWeight: '700', color: colors.textDark },
  actionAdd: { backgroundColor: 'rgba(91,97,232,0.1)' },
  actionAddTxt: { fontSize: 15, fontWeight: '700', color: colors.accent },
  danger: { backgroundColor: '#fff' },
  dangerTxt: { fontSize: 15, fontWeight: '700', color: '#ff3b30' },
  actChip: { width: 56, height: 54, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent', ...shadow.card },
  actChipSel: { borderColor: colors.accent, backgroundColor: 'rgba(91,97,232,0.07)' },
  durChip: { flex: 1, backgroundColor: '#fff', borderRadius: 13, paddingVertical: 11, alignItems: 'center', borderWidth: 1.5, borderColor: 'transparent' },
  durChipSel: { borderColor: colors.accent, backgroundColor: 'rgba(91,97,232,0.07)' },
  durChipTxt: { fontSize: 13.5, fontWeight: '600', color: colors.textDark },
  input: { backgroundColor: '#fff', borderRadius: 14, padding: 14, fontSize: 15, color: colors.textDark },
  toast: { position: 'absolute', bottom: 24, alignSelf: 'center', backgroundColor: colors.textDark, paddingVertical: 11, paddingHorizontal: 18, borderRadius: 14, maxWidth: '85%' },
  toastTxt: { color: '#fff', fontSize: 13, fontWeight: '600', textAlign: 'center' },
});
