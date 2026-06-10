import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AnimatedSheet } from '@/components/AnimatedSheet';
import { Toggle } from '@/components/Toggle';
import { colors } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

const BUCKEYELINK_URL = 'https://buckeyelink.osu.edu/';
const IOS_CAL_SETTINGS = 'App-prefs:root=CALENDAR';

/* "Choose your calendars" sheet. Sub-screens (Google / BuckeyeLink help) swap the sheet's
   content rather than stacking another modal. Apple connect goes through the parent's
   permission flow. We only ever READ calendars. */
export function CalendarSheet({ visible, onClose, connected, onConnectApple, onDisconnect }: {
  visible: boolean;
  onClose: () => void;
  connected: boolean;
  onConnectApple: () => Promise<boolean>;
  onDisconnect: () => void;
}) {
  const [view, setView] = useState<'list' | 'google' | 'buckeyelink'>('list');
  const { theme } = useTheme();
  useEffect(() => { if (visible) setView('list'); }, [visible]);

  const toggleApple = async () => { if (connected) onDisconnect(); else await onConnectApple(); };

  return (
    <AnimatedSheet visible={visible} onClose={onClose}>
      {view === 'list' && (
        <>
          <Text style={st.title}>Choose your calendars</Text>

          <Row icon="calendar" iconBg="#ff3b30" title="Apple Calendar" sub="Classes, events, everything on your iPhone"
            right={<Toggle on={connected} onToggle={toggleApple} />} />
          <Row icon="logo-google" iconBg="#4285F4" title="Google Calendar" sub="Syncs if you've added Google to Apple Calendar"
            onPress={() => setView('google')} right={<Toggle on={connected} onToggle={() => setView('google')} />} />
          <Row icon="school" iconBg="#BB0000" title="OSU BuckeyeLink" sub="Import your class schedule. We'll show you how."
            onPress={() => setView('buckeyelink')} right={<Text style={st.chev}>›</Text>} />
          <Row icon="add" iconBg={theme.accent} title="Add manually" sub="Type in classes or recurring blocks"
            onPress={onClose} right={<Text style={st.chev}>›</Text>} />

          <Text style={st.note}>We only read your calendar. We never write to it or share it.</Text>
          <View style={{ height: 8 }} />
        </>
      )}

      {view === 'google' && (
        <Detail
          onBack={() => setView('list')}
          title="Add Google Calendar"
          steps={[
            'Open iPhone Settings → Calendar → Accounts.',
            'Tap "Add Account" → Google, and sign in.',
            'Turn Calendars ON for that account.',
            'Come back and connect Apple Calendar — your Google events will be included.',
          ]}
          primary={{ label: 'Open iPhone Settings', onPress: () => Linking.openURL(IOS_CAL_SETTINGS).catch(() => {}) }}
        />
      )}

      {view === 'buckeyelink' && (
        <Detail
          onBack={() => setView('list')}
          title="Import from BuckeyeLink"
          steps={[
            'Open BuckeyeLink and sign in.',
            'Go to your class schedule.',
            'Export / add it to your Apple Calendar (the .ics file).',
            'Then connect Apple Calendar below to pull it in.',
          ]}
          primary={{ label: 'Open BuckeyeLink', onPress: () => Linking.openURL(BUCKEYELINK_URL).catch(() => {}) }}
          secondary={{ label: 'Done, connect Apple Calendar', onPress: async () => { const ok = await onConnectApple(); if (ok) setView('list'); } }}
        />
      )}
    </AnimatedSheet>
  );
}

function Row({ icon, iconBg, title, sub, right, onPress }: {
  icon: any; iconBg: string; title: string; sub: string; right?: React.ReactNode; onPress?: () => void;
}) {
  const { theme } = useTheme();
  const inner = (
    <>
      <View style={[st.icon, { backgroundColor: iconBg }]}><Ionicons name={icon} size={20} color="#fff" /></View>
      <View style={{ flex: 1 }}><Text style={st.rowTitle}>{title}</Text><Text style={st.rowSub}>{sub}</Text></View>
      {right}
    </>
  );
  return onPress
    ? <Pressable style={[st.row, { shadowColor: theme.accent }]} onPress={onPress}>{inner}</Pressable>
    : <View style={[st.row, { shadowColor: theme.accent }]}>{inner}</View>;
}

function Detail({ onBack, title, steps, primary, secondary }: {
  onBack: () => void; title: string; steps: string[];
  primary: { label: string; onPress: () => void };
  secondary?: { label: string; onPress: () => void };
}) {
  const { theme } = useTheme();
  return (
    <>
      <View style={st.detailHead}>
        <Pressable style={[st.back, { shadowColor: theme.accent }]} onPress={onBack}><Ionicons name="chevron-back" size={20} color={theme.accent} /></Pressable>
        <Text style={st.detailTitle}>{title}</Text>
      </View>
      <View style={{ marginTop: 6 }}>
        {steps.map((s, i) => (
          <View key={i} style={st.step}>
            <View style={[st.stepNum, { backgroundColor: `rgba(${theme.accentRgb}, 0.12)` }]}><Text style={[st.stepNumTxt, { color: theme.accent }]}>{i + 1}</Text></View>
            <Text style={st.stepTxt}>{s}</Text>
          </View>
        ))}
      </View>
      <Pressable style={[st.primary, { backgroundColor: theme.accent }]} onPress={primary.onPress}><Text style={st.primaryTxt}>{primary.label}</Text></Pressable>
      {secondary && <Pressable style={st.secondary} onPress={secondary.onPress}><Text style={[st.secondaryTxt, { color: theme.accent }]}>{secondary.label}</Text></Pressable>}
      <View style={{ height: 8 }} />
    </>
  );
}

const st = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '800', color: colors.textDark, textAlign: 'center', letterSpacing: -0.4, marginBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', columnGap: 13, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 13, paddingHorizontal: 14, marginBottom: 10, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.textDark },
  rowSub: { fontSize: 12.5, color: colors.textGray, marginTop: 2 },
  chev: { fontSize: 22, color: colors.textGray, fontWeight: '400' },
  note: { fontSize: 12, color: colors.textGray, textAlign: 'center', marginTop: 10, paddingHorizontal: 8, lineHeight: 17 },
  detailHead: { flexDirection: 'row', alignItems: 'center', columnGap: 10, marginBottom: 8 },
  back: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#e1457e', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 3 } },
  detailTitle: { fontSize: 19, fontWeight: '800', color: colors.textDark, letterSpacing: -0.3 },
  step: { flexDirection: 'row', alignItems: 'flex-start', columnGap: 12, marginBottom: 14, paddingHorizontal: 2 },
  stepNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(224, 90, 132,0.12)', alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  stepNumTxt: { fontSize: 12.5, fontWeight: '800', color: colors.accent },
  stepTxt: { flex: 1, fontSize: 14, color: colors.textDark, lineHeight: 20 },
  primary: { marginTop: 8, backgroundColor: colors.accent, borderRadius: 16, padding: 15, alignItems: 'center' },
  primaryTxt: { color: '#fff', fontSize: 15.5, fontWeight: '700' },
  secondary: { marginTop: 10, borderRadius: 16, padding: 14, alignItems: 'center', borderWidth: 1.5, borderColor: '#ece2e8' },
  secondaryTxt: { color: colors.accent, fontSize: 15, fontWeight: '700' },
});
