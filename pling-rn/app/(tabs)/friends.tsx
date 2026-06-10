import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { NotifBell } from '@/components/NotifBell';
import { ProfileSheet } from '@/components/ProfileSheet';
import { Toggle } from '@/components/Toggle';
import { Rise } from '@/components/Rise';
import { EmptyState } from '@/components/ui';
import { colors, gradForColor } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { FRIEND_ROWS, type FriendRow } from '@/data/mock';
import { USE_FIREBASE } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { addFriendByPhone, useFavorites, toggleFavorite, toggleShareLocationWith, removeFriend } from '@/lib/hooks/useFriends';
import { sendPling, acceptFriendRequest, dismissPling } from '@/lib/hooks/usePlings';
import { useMe, useMyPlings, useMyFriends } from '@/lib/live';
import { friendToRow, profileFromFriend } from '@/lib/adapters';

const GRAD = ['#ff8a5c', '#9a5cf0'] as const;
const GSTART = { x: 0.1785, y: 0.883 };
const GEND = { x: 0.8215, y: 0.117 };

export default function Friends() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [profile, setProfile] = useState<string | null>(null);

  // add-by-phone state
  const [addPhone, setAddPhone] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [addMsg, setAddMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Live friends when USE_FIREBASE, else mock. (uid is null in mock mode → hook no-ops.)
  const { uid } = useAuth();
  const liveRaw = useMyFriends();
  const favSet = useFavorites(USE_FIREBASE ? uid : null);
  const { me } = useMe();
  // hide seeded demo_* friends when "Fake dev data" is OFF
  const live = me?.devData ? liveRaw : liveRaw.filter((f) => !f.uid.startsWith('demo_'));
  const rows: FriendRow[] = USE_FIREBASE ? live.map((f) => friendToRow(f, favSet)) : FRIEND_ROWS;

  // incoming friend requests = 'Add' plings (live); mock keeps a demo card. Hide when none.
  const plings = useMyPlings();
  const reqInitials = (n: string) => (n.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()) || '?';
  const requests = plings
    .filter((p) => p.action === 'Add')
    .map((p) => ({ id: p.id, name: p.fromName, initials: reqInitials(p.fromName), pling: p }));
  const reqList = USE_FIREBASE ? requests : [{ id: 'mock', name: 'Tyler Hughes', initials: 'TH', pling: null as null }];

  const onAdd = async () => {
    if (!addPhone.trim() || addBusy) return;
    if (!USE_FIREBASE || !uid) {
      setAddMsg({ ok: false, text: 'Connect the backend (USE_FIREBASE) to add real friends.' });
      return;
    }
    setAddBusy(true); setAddMsg(null);
    const r = await addFriendByPhone(uid, addPhone);
    setAddBusy(false);
    if (r.ok) { setAddMsg({ ok: true, text: `Request sent to ${r.name}` }); setAddPhone(''); }
    else setAddMsg({ ok: false, text:
      r.reason === 'notfound' ? 'No Pling user with that number yet.'
      : r.reason === 'self' ? "That's your own number."
      : r.reason === 'exists' ? 'Already friends.' : 'Could not send — try again.' });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    // pin favorites to the top, rest keep their order (stable sort)
    const pinned = [...rows].sort((a, b) => (a.fav ? 0 : 1) - (b.fav ? 0 : 1));
    return pinned.filter((f) => f.name.toLowerCase().includes(q));
  }, [query, rows]);

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <View style={st.header}>
        <Text style={st.pageTitle}>Friends</Text>
        <View style={st.headerRight}><NotifBell topInset={insets.top} /></View>
      </View>

      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        {/* add by phone */}
        <Rise delay={50} style={[st.addBar, { shadowColor: theme.accent }]}>
          <TextInput
            style={st.addInput} placeholder="Add by phone number" placeholderTextColor={colors.textGray}
            keyboardType="phone-pad" value={addPhone} onChangeText={setAddPhone}
            onSubmitEditing={onAdd} returnKeyType="done" editable={!addBusy}
          />
          <Pressable onPress={onAdd} disabled={addBusy}>
            <LinearGradient colors={GRAD} start={GSTART} end={GEND} style={[st.addBtn, addBusy && { opacity: 0.6 }]}>
              <Text style={st.addBtnTxt}>+</Text>
            </LinearGradient>
          </Pressable>
        </Rise>
        {addMsg && <Text style={[st.addMsg, { color: addMsg.ok ? theme.accent : colors.mutedRed }]}>{addMsg.text}</Text>}

        {/* requests — only shown when there are active requests */}
        {reqList.length > 0 && <Rise delay={80}><Text style={[st.sectionLabel, { marginTop: 14 }]}>REQUESTS</Text></Rise>}
        {reqList.map((r) => (
          <Rise key={r.id} delay={100} style={st.invite}>
            <LinearGradient colors={GRAD} start={GSTART} end={GEND} style={st.avatar}><Text style={st.avatarTxt}>{r.initials}</Text></LinearGradient>
            <View style={{ flex: 1 }}>
              <Text style={st.fName}>{r.name}</Text>
              <Text style={st.fLoc}>wants to be friends</Text>
            </View>
            <View style={st.inviteBtns}>
              <Pressable style={[st.pillBtn, { backgroundColor: '#f6eef1' }]} onPress={() => r.pling && dismissPling(r.pling.id).catch(() => {})}><Text style={[st.pillTxt, { color: colors.textGray }]}>✕</Text></Pressable>
              <Pressable style={[st.pillBtn, { backgroundColor: theme.accent }]} onPress={() => { if (r.pling && uid) acceptFriendRequest(uid, r.pling).catch(() => {}); }}><Text style={[st.pillTxt, { color: '#fff' }]}>Add</Text></Pressable>
            </View>
          </Rise>
        ))}

        {/* your friends */}
        <Rise delay={120}><Text style={st.sectionLabel}>YOUR FRIENDS · {rows.length}</Text></Rise>
        <Rise delay={130}>
          <TextInput style={[st.search, { shadowColor: theme.accent }]} placeholder="🔍  Search your friends" placeholderTextColor={colors.textGray} value={query} onChangeText={setQuery} />
        </Rise>

        {filtered.map((f, i) => <FriendRowItem key={f.name} f={f} delay={160 + i * 40} onOpen={() => setProfile(f.name)}
          shared={USE_FIREBASE ? (me?.shareLocationWith ?? []).includes(f.uid ?? '') : undefined}
          onShare={USE_FIREBASE && uid && f.uid ? (on) => toggleShareLocationWith(uid, f.uid!, on).catch(() => {}) : undefined}
        />)}
        {rows.length === 0
          ? <EmptyState emoji="👋" title="No friends yet" sub="Add a friend by phone number above — then you'll see who's free to hang." />
          : filtered.length === 0 ? <Text style={st.empty}>No friends match</Text> : null}

        <View style={{ height: 110 }} />
      </ScrollView>

      <ProfileSheet
        name={profile}
        onClose={() => setProfile(null)}
        profileData={USE_FIREBASE ? (() => { const f = live.find((x) => x.name === profile); return f ? profileFromFriend(f) : null; })() : undefined}
        favorite={USE_FIREBASE ? favSet.has(rows.find((f) => f.name === profile)?.uid ?? '') : undefined}
        onToggleFavorite={USE_FIREBASE && uid ? (on) => {
          const fid = rows.find((f) => f.name === profile)?.uid;
          if (fid) toggleFavorite(uid, fid, on).catch(() => {});
        } : undefined}
        onPling={USE_FIREBASE && uid ? (activity) => {
          const fid = rows.find((f) => f.name === profile)?.uid;
          if (!fid) return;
          const myName = me?.name ?? 'Someone';
          sendPling({ toUid: fid, fromUid: uid, fromName: myName, emoji: '👋', text: `${myName} wants to hang · ${activity}`, action: 'Reply', activity }).catch(() => {});
        } : undefined}
        onRemove={USE_FIREBASE && uid ? () => {
          const fid = rows.find((f) => f.name === profile)?.uid;
          if (fid) removeFriend(uid, fid).catch(() => {});
        } : undefined}
      />
    </SafeAreaView>
  );
}

function FriendRowItem({ f, delay, onOpen, shared, onShare }: { f: FriendRow; delay: number; onOpen: () => void; shared?: boolean; onShare?: (on: boolean) => void }) {
  const { theme } = useTheme();
  const controlled = onShare != null;
  const [on, setOn] = useState(f.locOn);
  const value = controlled ? !!shared : on;
  return (
    <Rise delay={delay} style={[st.friend, { shadowColor: theme.accent }]}>
      <Pressable style={st.friendMain} onPress={onOpen}>
        <LinearGradient colors={gradForColor(f.avatarColor)} start={GSTART} end={GEND} style={st.avatar}><Text style={st.avatarTxt}>{f.initials}</Text></LinearGradient>
        <View style={{ flex: 1 }}>
          <View style={st.nameRow}>
            <Text style={st.fName}>{f.name}</Text>
            {f.fav && <Text style={st.favStar}>★</Text>}
          </View>
          <Text style={st.fLoc}>{f.phone}</Text>
        </View>
      </Pressable>
      <View style={st.locWrap}>
        <Toggle on={value} onToggle={() => (controlled ? onShare!(!value) : setOn((v) => !v))} />
        <Text style={st.locLbl}>Location</Text>
      </View>
    </Rise>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 14, paddingHorizontal: 26, paddingBottom: 10 },
  pageTitle: { fontSize: 36, fontWeight: '800', color: colors.textDark, letterSpacing: -0.5 },
  headerRight: { flexDirection: 'row', alignItems: 'center', columnGap: 10 },
  content: { paddingTop: 6, paddingHorizontal: 22 },

  addBar: { flexDirection: 'row', alignItems: 'center', columnGap: 10, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 6, paddingLeft: 16, paddingRight: 6, marginBottom: 6, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  addInput: { flex: 1, fontSize: 15, color: colors.textDark },
  addBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  addBtnTxt: { color: '#fff', fontSize: 24, lineHeight: 26 },
  addMsg: { fontSize: 12.5, fontWeight: '600', marginLeft: 6, marginBottom: 2, marginTop: -2 },

  sectionLabel: { fontSize: 14, fontWeight: '700', color: colors.textGray, letterSpacing: 0.2, marginTop: 24, marginBottom: 12, marginHorizontal: 4 },

  invite: { flexDirection: 'row', alignItems: 'center', columnGap: 14, backgroundColor: 'rgba(255,255,255,0.55)', borderWidth: 1.5, borderColor: colors.offline, borderStyle: 'dashed', borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, marginBottom: 10 },
  inviteBtns: { flexDirection: 'row', columnGap: 8 },
  pillBtn: { borderRadius: 11, paddingVertical: 8, paddingHorizontal: 14 },
  pillTxt: { fontSize: 13, fontWeight: '600' },

  search: { backgroundColor: '#fff', borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16, fontSize: 15, color: colors.textDark, marginBottom: 4, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },

  friend: { flexDirection: 'row', alignItems: 'center', columnGap: 14, backgroundColor: '#fff', borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, marginBottom: 12, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  friendMain: { flex: 1, flexDirection: 'row', alignItems: 'center', columnGap: 14 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  fName: { fontSize: 16, fontWeight: '600', color: colors.textDark },
  favStar: { color: '#FFC233', fontSize: 13, marginLeft: 6 },
  fLoc: { fontSize: 13, color: colors.textGray, marginTop: 1 },
  locWrap: { alignItems: 'center', rowGap: 3 },
  locLbl: { fontSize: 9.5, fontWeight: '600', color: colors.textGray, letterSpacing: 0.2 },

  empty: { textAlign: 'center', fontSize: 13, color: colors.textGray, padding: 16 },
});
