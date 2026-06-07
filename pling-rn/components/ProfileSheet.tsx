import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AnimatedSheet } from '@/components/AnimatedSheet';
import { colors } from '@/theme/tokens';
import { PROFILES } from '@/data/mock';

const GRAD = ['#7c83f0', '#6a6fe8'] as const;
const GSTART = { x: 0.1785, y: 0.883 };
const GEND = { x: 0.8215, y: 0.117 };
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const COLS = ['MORN', 'AFT', 'EVE', 'NIGHT'];
const CELL: Record<string, string> = { f: colors.free, m: 'rgba(255,204,51,0.5)', b: '#e7e9f3' };
const initials = (name: string) => {
  const parts = name.replace(/[^A-Za-z .]/g, '').split(/[ .]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
};

export function ProfileSheet({ name, onClose }: { name: string | null; onClose: () => void }) {
  const data = name ? PROFILES[name] : null;
  return (
    <AnimatedSheet visible={!!name} onClose={onClose}>
      {data && name && (
        <>
          <View style={st.head}>
            <LinearGradient colors={GRAD} start={GSTART} end={GEND} style={st.avatar}><Text style={st.avatarTxt}>{initials(name)}</Text></LinearGradient>
            <Text style={st.name}>{name}</Text>
            <View style={st.status}>
              <View style={[st.dot, { backgroundColor: data.status === 'free' ? colors.free : data.status === 'busy' ? colors.busy : colors.offline }]} />
              <Text style={st.statusTxt}>{data.statusText}</Text>
            </View>
          </View>

          <View style={st.actions}>
            <Act icon="chatbubble-outline" color={colors.accent} label="Message" onPress={() => Linking.openURL('sms:')} />
            <Act icon="call-outline" color="#34c759" label="Call" onPress={() => Linking.openURL('tel:')} />
            <Act icon="videocam-outline" color={colors.accent} label="FaceTime" onPress={() => Linking.openURL('facetime:')} />
          </View>

          <Text style={st.section}>LOCATION</Text>
          <View style={st.infoCard}><Text style={{ fontSize: 18 }}>📍</Text><Text style={st.infoTx}>{data.loc}</Text></View>

          <Text style={st.section}>THIS WEEK</Text>
          <View>
            <View style={st.wkRow}>
              <View style={st.wkDayCol} />
              {COLS.map((c) => <Text key={c} style={st.wkHead}>{c}</Text>)}
            </View>
            {data.week.map((row, r) => (
              <View key={r} style={st.wkRow}>
                <Text style={[st.wkDayCol, st.wkDay]}>{DAYS[r]}</Text>
                {row.split('').map((ch, c) => <View key={c} style={[st.wkCell, { backgroundColor: CELL[ch] ?? '#e7e9f3' }]} />)}
              </View>
            ))}
            <View style={st.legend}>
              {[['#e7e9f3', 'Busy'], ['rgba(255,204,51,0.5)', 'Maybe'], [colors.free, 'Free']].map(([bg, l]) => (
                <View key={l} style={st.leg}><View style={[st.sw, { backgroundColor: bg }]} /><Text style={st.legTxt}>{l}</Text></View>
              ))}
            </View>
          </View>

          {data.status === 'free' && (
            <Pressable onPress={onClose}>
              <LinearGradient colors={GRAD} start={GSTART} end={GEND} style={st.pling}><Text style={st.plingTxt}>Pling {name.split(/[ .]/)[0]}</Text></LinearGradient>
            </Pressable>
          )}
          <View style={{ height: 10 }} />
        </>
      )}
    </AnimatedSheet>
  );
}

function Act({ icon, color, label, onPress }: { icon: any; color: string; label: string; onPress: () => void }) {
  return (
    <Pressable style={st.act} onPress={onPress}>
      <View style={st.actBtn}><Ionicons name={icon} size={26} color={color} /></View>
      <Text style={st.actLbl}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  head: { alignItems: 'center' },
  avatar: { width: 86, height: 86, borderRadius: 43, alignItems: 'center', justifyContent: 'center', shadowColor: '#6a6fe8', shadowOpacity: 0.4, shadowRadius: 26, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  avatarTxt: { color: '#fff', fontSize: 30, fontWeight: '700' },
  name: { fontSize: 23, fontWeight: '800', color: colors.textDark, marginTop: 12, letterSpacing: -0.4 },
  status: { flexDirection: 'row', alignItems: 'center', columnGap: 7, marginTop: 5 },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  statusTxt: { fontSize: 14, fontWeight: '600', color: colors.textGray },
  actions: { flexDirection: 'row', justifyContent: 'center', columnGap: 16, marginTop: 22, marginBottom: 4 },
  act: { alignItems: 'center', rowGap: 7 },
  actBtn: { width: 60, height: 60, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#5b61e8', shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  actLbl: { fontSize: 11.5, fontWeight: '600', color: colors.textGray },
  section: { fontSize: 13, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginTop: 26, marginBottom: 12, marginHorizontal: 2 },
  infoCard: { flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 13, paddingHorizontal: 15, marginBottom: 8, shadowColor: '#5b61e8', shadowOpacity: 0.05, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } },
  infoTx: { fontSize: 14, fontWeight: '500', color: colors.textDark },
  wkRow: { flexDirection: 'row', alignItems: 'center', columnGap: 6, marginBottom: 6 },
  wkDayCol: { width: 32 },
  wkHead: { flex: 1, fontSize: 9.5, fontWeight: '700', color: colors.textGray, textAlign: 'center', letterSpacing: 0.3 },
  wkDay: { fontSize: 11.5, fontWeight: '700', color: colors.textDark },
  wkCell: { flex: 1, height: 30, borderRadius: 9 },
  legend: { flexDirection: 'row', justifyContent: 'center', columnGap: 16, marginTop: 14 },
  leg: { flexDirection: 'row', alignItems: 'center', columnGap: 6 },
  sw: { width: 13, height: 13, borderRadius: 4 },
  legTxt: { fontSize: 11.5, fontWeight: '600', color: colors.textGray },
  pling: { marginTop: 18, borderRadius: 18, padding: 16, alignItems: 'center', shadowColor: '#6a6fe8', shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 10 } },
  plingTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
