import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NotifBell } from '@/components/NotifBell';
import { HeaderAvatar } from '@/components/HeaderAvatar';
import { FriendsPane } from '@/components/panes/FriendsPane';
import { GroupsPane } from '@/components/panes/GroupsPane';
import { Rise } from '@/components/Rise';
import { colors } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { D } from '@/theme/easings';

/* Circles tab — Friends + Groups merged behind a segmented control.
   Header (title + bell) and the segment live here; each pane owns its own scroll/sheets. */
export default function Circles() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'friends' | 'groups'>('friends');

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <View style={st.header}>
        <Text style={st.pageTitle}>Circles</Text>
        <View style={st.headerRight}><NotifBell topInset={insets.top} /><HeaderAvatar /></View>
      </View>

      <Rise delay={D.pgLead} style={st.segWrap}>
        <View style={[st.seg, { backgroundColor: `rgba(${theme.accentRgb}, 0.07)` }]}>
          {([['friends', 'Friends'], ['groups', 'Groups']] as const).map(([k, label]) => {
            const on = tab === k;
            return (
              <Pressable key={k} style={[st.segBtn, on && [st.segBtnOn, { shadowColor: theme.accent }]]} onPress={() => setTab(k)}>
                <Text style={[st.segTxt, on && { color: theme.accent }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Rise>

      <Rise key={tab} delay={D.pgItem} style={{ flex: 1 }}>
        {tab === 'friends' ? <FriendsPane /> : <GroupsPane />}
      </Rise>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, paddingHorizontal: 26, paddingBottom: 10 },
  pageTitle: { fontSize: 36, fontWeight: '800', color: colors.textDark, letterSpacing: -0.5 },
  headerRight: { flexDirection: 'row', alignItems: 'center', columnGap: 10 },

  segWrap: { paddingHorizontal: 22, paddingBottom: 4 },
  seg: { flexDirection: 'row', borderRadius: 20, padding: 4 },
  segBtn: { flex: 1, paddingVertical: 11, borderRadius: 16, alignItems: 'center' },
  segBtnOn: { backgroundColor: '#fff', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  segTxt: { fontSize: 15, fontWeight: '700', color: colors.textGray },
});
