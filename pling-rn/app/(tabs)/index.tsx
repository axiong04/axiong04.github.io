import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { StatusSlider } from '@/components/StatusSlider';
import { Dot, Segmented, Sheet } from '@/components/ui';
import { FRIENDS, RECENT, NOTIFS } from '@/data/mock';
import { colors, radius, shadow } from '@/theme/tokens';
import { USE_FIREBASE, durToMins } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { useMyStatus } from '@/lib/hooks/useMyStatus';
import { useFriends } from '@/lib/hooks/useFriends';

const DURS = ['15 min', '30 min', '45 min', '1 hr', '2 hr', 'Until I turn it off'];

export default function Home() {
  const [feed, setFeed] = useState<'friends' | 'recent'>('friends');
  const [dur, setDur] = useState('45 min');
  const [durOpen, setDurOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState(NOTIFS);

  // ---- data source: Firestore when USE_FIREBASE, else mock + local state ----
  const { uid } = useAuth();
  const { me, setStatus } = useMyStatus(USE_FIREBASE ? uid : null);
  const liveFriends = useFriends(USE_FIREBASE ? uid : null);
  const [localAvail, setLocalAvail] = useState(false);

  const available = USE_FIREBASE ? me?.status === 'free' : localAvail;
  const onSlide = (v: boolean) =>
    USE_FIREBASE ? setStatus(v ? 'free' : 'busy', durToMins(dur)) : setLocalAvail(v);
  const friends = USE_FIREBASE
    ? liveFriends.map((f) => ({ id: f.uid, name: f.name, loc: f.location ?? '', status: f.status, timer: f.status === 'free' ? 'free' : '' }))
    : FRIENDS;

  const durLabel = useMemo(
    () => (available ? (dur === 'Until I turn it off' ? 'Available · no timer' : 'Free · ' + dur + ' left') : (dur === 'Until I turn it off' ? 'Until I turn it off' : 'Free for ' + dur)),
    [available, dur]
  );

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <View style={st.header}>
        <Text style={st.appName}>Pling!</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={st.gear}><Ionicons name="settings-outline" size={22} color={colors.accent} /></View>
          <Pressable style={st.gear} onPress={() => setNotifOpen(true)}>
            <Ionicons name="notifications-outline" size={22} color={colors.accent} />
            {notifs.length > 0 && <View style={st.badge}><Text style={st.badgeTxt}>{notifs.length}</Text></View>}
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        <LinearGradient colors={available ? colors.heroGradientFree : colors.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[st.hero, shadow.hero]}>
          <Text style={st.heroLabel}>Your status</Text>
          <Text style={st.heroStatus}>{available ? 'Available' : 'Busy'}</Text>
          <View style={{ height: 16 }} />
          <StatusSlider available={available} onChange={onSlide} />
          <View style={{ height: 12 }} />
          <Pressable style={st.durationPill} onPress={() => setDurOpen(true)}>
            <Text style={st.durationText}>{durLabel}</Text>
            <Text style={st.chev}>▾</Text>
          </Pressable>
        </LinearGradient>

        <View style={st.feedHead}>
          <Segmented options={[{ key: 'friends', label: 'Friends' }, { key: 'recent', label: 'Recent' }]} value={feed} onChange={setFeed} />
        </View>

        {feed === 'friends'
          ? friends.map((f) => (
              <View key={f.id} style={[st.friend, shadow.card]}>
                <Dot status={f.status} />
                <View style={{ flex: 1 }}>
                  <Text style={st.fName}>{f.name}</Text>
                  <Text style={st.fLoc}>{f.loc}</Text>
                </View>
                {!!f.timer && <Text style={[st.timer, f.status !== 'free' && st.timerAway]}>{f.timer}</Text>}
              </View>
            ))
          : RECENT.map((r, i) => (
              <View key={i} style={[st.friend, shadow.card]}>
                <View style={st.actEmoji}><Text style={{ fontSize: 20 }}>{r.emoji}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={st.fName}>{r.text}</Text>
                  <Text style={st.fLoc}>{r.time}</Text>
                </View>
              </View>
            ))}
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* notifications */}
      <Sheet visible={notifOpen} onClose={() => setNotifOpen(false)}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 11 }}>
          <Text style={st.notifHead}>NEW PLINGS</Text>
          <Pressable onPress={() => setNotifs([])}><Text style={{ color: colors.accent, fontWeight: '700', fontSize: 12 }}>Mark all read</Text></Pressable>
        </View>
        {notifs.length === 0 && <Text style={{ textAlign: 'center', color: colors.textGray, padding: 18 }}>All caught up 🎉</Text>}
        {notifs.map((n, i) => (
          <View key={i} style={[st.notif, shadow.card]}>
            <View style={st.actEmoji}><Text style={{ fontSize: 19 }}>{n.emoji}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={st.notifTx}>{n.text}</Text>
              <Text style={st.fLoc}>{n.time}</Text>
            </View>
            <View style={st.notifBtn}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{n.action}</Text></View>
          </View>
        ))}
        <View style={{ height: 10 }} />
      </Sheet>

      {/* duration picker */}
      <Sheet visible={durOpen} onClose={() => setDurOpen(false)}>
        <Text style={st.durTitle}>How long are you free?</Text>
        {DURS.map((d) => (
          <Pressable key={d} style={st.durOpt} onPress={() => { setDur(d); setDurOpen(false); }}>
            <Text style={[st.durOptTxt, d === dur && { color: colors.accent }]}>{d}</Text>
            {d === dur && <Ionicons name="checkmark" size={18} color={colors.accent} />}
          </Pressable>
        ))}
        <View style={{ height: 10 }} />
      </Sheet>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 22, paddingVertical: 10 },
  appName: { fontSize: 28, fontWeight: '800', color: colors.accent, letterSpacing: -0.5 },
  gear: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...shadow.card },
  badge: { position: 'absolute', top: -5, right: -5, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#ff3b30', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: '#fff' },
  badgeTxt: { color: '#fff', fontSize: 10, fontWeight: '700' },
  content: { paddingHorizontal: 22 },
  hero: { borderRadius: radius.card, padding: 20 },
  heroLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '500' },
  heroStatus: { color: '#fff', fontSize: 26, fontWeight: '700', letterSpacing: -0.4, marginTop: 4 },
  durationPill: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 14, padding: 13, flexDirection: 'row', justifyContent: 'space-between' },
  durationText: { color: '#fff', fontSize: 14, fontWeight: '500' },
  chev: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
  feedHead: { alignItems: 'center', marginTop: 24, marginBottom: 12 },
  friend: { backgroundColor: '#fff', borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 10 },
  fName: { fontSize: 15.5, fontWeight: '600', color: colors.textDark },
  fLoc: { fontSize: 13, color: colors.textGray, marginTop: 1 },
  timer: { fontSize: 12, fontWeight: '600', color: colors.free, backgroundColor: 'rgba(34,197,94,0.1)', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 10, overflow: 'hidden' },
  timerAway: { color: colors.textGray, backgroundColor: '#f0f1f6' },
  actEmoji: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(91,97,232,0.1)', alignItems: 'center', justifyContent: 'center' },
  notifHead: { fontSize: 13, fontWeight: '800', color: colors.textGray, letterSpacing: 0.4 },
  notif: { backgroundColor: '#fff', borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 9 },
  notifTx: { fontSize: 13.5, color: colors.textDark },
  notifBtn: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 15 },
  durTitle: { fontSize: 20, fontWeight: '800', color: colors.textDark, textAlign: 'center', marginBottom: 16 },
  durOpt: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, padding: 15, marginBottom: 8, ...shadow.card },
  durOptTxt: { fontSize: 15.5, fontWeight: '600', color: colors.textDark },
});
