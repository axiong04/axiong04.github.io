import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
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
import { findContactsOnPling, sendInviteText, type ContactMatch, type ContactInvite } from '@/lib/contacts';
import { usePullRefresh } from '@/lib/hooks/useRefresh';

// avatar gradient — brand-invariant (matches auth identity colors), intentionally NOT theme-reactive
const GRAD = ['#ff8a5c', '#9a5cf0'] as const;
const GSTART = { x: 0.1785, y: 0.883 };
const GEND = { x: 0.8215, y: 0.117 };

/* Friends pane — rendered inside the Circles tab (header + segment live in circles.tsx). */
export function FriendsPane() {
  const { theme } = useTheme();
  const [query, setQuery] = useState('');
  // ProfileSheet target — keyed by uid (live; names can collide), name fallback in mock
  const [profileId, setProfileId] = useState<string | null>(null);

  // add-by-phone state
  const [addPhone, setAddPhone] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [addMsg, setAddMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // contacts quick-add state
  const [cxBusy, setCxBusy] = useState(false);
  const [cxMatches, setCxMatches] = useState<ContactMatch[] | null>(null);
  const [cxInvitable, setCxInvitable] = useState<ContactInvite[]>([]); // contacts NOT on Pling — invite by text
  const [cxInviteCap, setCxInviteCap] = useState(8);                   // show-more pagination for long address books
  const [cxMsg, setCxMsg] = useState('');
  const [cxAdded, setCxAdded] = useState<Set<string>>(new Set()); // uids already requested this session
  const { refreshing, onRefresh } = usePullRefresh();

  // Live friends when USE_FIREBASE, else mock. (uid is null in mock mode → hook no-ops.)
  const { uid } = useAuth();
  const liveRaw = useMyFriends();
  const favSet = useFavorites(USE_FIREBASE ? uid : null);
  const { me } = useMe();
  // hide seeded demo_* friends when "Fake dev data" is OFF
  const live = me?.devData ? liveRaw : liveRaw.filter((f) => !f.uid.startsWith('demo_'));
  const rows: FriendRow[] = USE_FIREBASE ? live.map((f) => friendToRow(f, favSet)) : FRIEND_ROWS;
  const profRow = profileId ? rows.find((f) => (f.uid ?? f.name) === profileId) ?? null : null;
  const profLive = profRow?.uid ? live.find((x) => x.uid === profRow.uid) ?? null : null;
  // If the open profile's row disappears (friend removed, or live listeners paused after the
  // 20s background grace empties the list), close the sheet for good — otherwise it would pop
  // back open on its own when the listeners reattach and the row returns.
  useEffect(() => { if (profileId && !profRow) setProfileId(null); }, [profileId, profRow]);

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

  // scan device contacts → who's already on Pling (matched server-side; address book never uploaded)
  const onFindContacts = async () => {
    if (cxBusy || !USE_FIREBASE || !uid) {
      if (!USE_FIREBASE || !uid) setCxMsg('Connect the backend (USE_FIREBASE) to sync contacts.');
      return;
    }
    setCxBusy(true); setCxMsg('');
    const r = await findContactsOnPling();
    setCxBusy(false);
    if (!r.ok) {
      setCxMsg(r.reason === 'denied' ? 'Allow contacts access in Settings to find friends here.'
        : r.reason === 'empty' ? 'No phone numbers found in your contacts.'
        : "Couldn't check contacts — try again.");
      setCxMatches(null);
      setCxInvitable([]);
      return;
    }
    setCxMatches(r.matches);
    setCxInvitable(r.invitable);
    setCxInviteCap(8);
    if (!r.matches.length) setCxMsg(`Scanned ${r.scanned} — none of them are on Pling yet. Invite them below!`);
  };

  // send a friend request to one matched contact (by phone), then mark it added in the list
  const addContact = async (m: ContactMatch) => {
    if (!uid || cxAdded.has(m.uid)) return;
    setCxAdded((s) => new Set(s).add(m.uid)); // optimistic
    const r = await addFriendByPhone(uid, m.phone);
    if (!r.ok) setCxAdded((s) => { const n = new Set(s); n.delete(m.uid); return n; }); // roll back on failure
  };

  const addAllContacts = async () => {
    if (!uid || !cxMatches) return;
    for (const m of cxMatches) { if (!cxAdded.has(m.uid)) await addContact(m); }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    // pin favorites to the top, rest keep their order (stable sort)
    const pinned = [...rows].sort((a, b) => (a.fav ? 0 : 1) - (b.fav ? 0 : 1));
    return pinned.filter((f) => f.name.toLowerCase().includes(q));
  }, [query, rows]);

  return (
    <View style={st.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={st.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        {/* contacts quick-add — who's already on Pling (matched server-side, address book never uploaded) */}
        {USE_FIREBASE && uid && (
          <>
            {cxMatches == null ? (
              <Rise delay={40}>
                <Pressable onPress={onFindContacts} disabled={cxBusy} style={[st.cxCta, { shadowColor: theme.accent }, cxBusy && { opacity: 0.6 }]}>
                  <Text style={st.cxEmoji}>📇</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={st.cxTitle}>{cxBusy ? 'Checking your contacts…' : 'Find friends from contacts'}</Text>
                    <Text style={st.cxSub}>See which of your contacts are already on Pling</Text>
                  </View>
                  {!cxBusy && <Text style={[st.cxArrow, { color: theme.accent }]}>›</Text>}
                </Pressable>
              </Rise>
            ) : (
              <Rise delay={40}>
                {cxMatches.length > 0 && (
                  <>
                    <View style={st.cxHead}>
                      <Text style={st.cxHeadLbl}>ON PLING · {cxMatches.length}</Text>
                      {cxMatches.some((m) => !cxAdded.has(m.uid)) && (
                        <Pressable onPress={addAllContacts} hitSlop={8}><Text style={[st.cxAddAll, { color: theme.accent }]}>Add all</Text></Pressable>
                      )}
                    </View>
                    {cxMatches.map((m) => {
                      const added = cxAdded.has(m.uid);
                      return (
                        <View key={m.uid} style={[st.friend, { shadowColor: theme.accent }]}>
                          <LinearGradient colors={GRAD} start={GSTART} end={GEND} style={st.avatar}><Text style={st.avatarTxt}>{reqInitials(m.name)}</Text></LinearGradient>
                          <View style={{ flex: 1 }}>
                            <Text style={st.fName}>{m.name}</Text>
                            <Text style={st.fLoc}>In your contacts</Text>
                          </View>
                          <Pressable style={[st.pillBtn, { backgroundColor: added ? '#f6eef1' : theme.accent }]} onPress={() => addContact(m)} disabled={added}>
                            <Text style={[st.pillTxt, { color: added ? colors.textGray : '#fff' }]}>{added ? 'Sent ✓' : 'Add'}</Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </>
                )}
                {/* contacts NOT on Pling — one tap opens Messages with a prefilled invite */}
                {cxInvitable.length > 0 && (
                  <>
                    <View style={st.cxHead}>
                      <Text style={st.cxHeadLbl}>INVITE TO PLING · {cxInvitable.length}</Text>
                    </View>
                    {cxInvitable.slice(0, cxInviteCap).map((c) => (
                      <View key={c.phone} style={[st.friend, { shadowColor: theme.accent }]}>
                        <View style={st.invAvatar}><Text style={st.invAvatarTxt}>{reqInitials(c.name)}</Text></View>
                        <View style={{ flex: 1 }}>
                          <Text style={st.fName}>{c.name}</Text>
                          <Text style={st.fLoc}>Not on Pling yet</Text>
                        </View>
                        <Pressable style={[st.pillBtn, st.inviteBtn, { borderColor: theme.accent }]} onPress={() => sendInviteText(c.phone)}>
                          <Text style={[st.pillTxt, { color: theme.accent }]}>💬 Invite</Text>
                        </Pressable>
                      </View>
                    ))}
                    {cxInvitable.length > cxInviteCap && (
                      <Pressable onPress={() => setCxInviteCap((n) => n + 12)} hitSlop={6}>
                        <Text style={[st.cxMore, { color: theme.accent }]}>Show {Math.min(12, cxInvitable.length - cxInviteCap)} more</Text>
                      </Pressable>
                    )}
                  </>
                )}
              </Rise>
            )}
            {!!cxMsg && <Text style={[st.addMsg, { color: colors.textGray }]}>{cxMsg}</Text>}
          </>
        )}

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

        {filtered.map((f, i) => <FriendRowItem key={f.uid ?? f.name} f={f} delay={160 + i * 40} onOpen={() => setProfileId(f.uid ?? f.name)}
          shared={USE_FIREBASE ? (me?.shareLocationWith ?? []).includes(f.uid ?? '') : undefined}
          onShare={USE_FIREBASE && uid && f.uid ? (on) => toggleShareLocationWith(uid, f.uid!, on).catch(() => {}) : undefined}
        />)}
        {rows.length === 0
          ? <EmptyState emoji="👋" title="No friends yet" sub="Add a friend by phone number above — then you'll see who's free to hang." />
          : filtered.length === 0 ? <Text style={st.empty}>No friends match</Text> : null}

        <View style={{ height: 110 }} />
      </ScrollView>
      </KeyboardAvoidingView>

      <ProfileSheet
        name={profRow?.name ?? null}
        onClose={() => setProfileId(null)}
        profileData={USE_FIREBASE ? (profLive ? profileFromFriend(profLive) : null) : undefined}
        favorite={USE_FIREBASE ? favSet.has(profRow?.uid ?? '') : undefined}
        onToggleFavorite={USE_FIREBASE && uid ? (on) => {
          if (profRow?.uid) toggleFavorite(uid, profRow.uid, on).catch(() => {});
        } : undefined}
        onPling={USE_FIREBASE && uid ? (activity) => {
          if (!profRow?.uid) return;
          const myName = me?.name ?? 'Someone';
          sendPling({ toUid: profRow.uid, fromUid: uid, fromName: myName, emoji: '👋', text: `${myName} wants to hang · ${activity}`, action: 'Reply', activity }).catch(() => {});
        } : undefined}
        onRemove={USE_FIREBASE && uid ? () => {
          if (profRow?.uid) removeFriend(uid, profRow.uid).catch(() => {});
        } : undefined}
      />
    </View>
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
  content: { paddingTop: 6, paddingHorizontal: 22 },

  addBar: { flexDirection: 'row', alignItems: 'center', columnGap: 10, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 6, paddingLeft: 16, paddingRight: 6, marginBottom: 6, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  addInput: { flex: 1, fontSize: 15, color: colors.textDark },
  addBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  addBtnTxt: { color: '#fff', fontSize: 24, lineHeight: 26 },
  addMsg: { fontSize: 12.5, fontWeight: '600', marginLeft: 6, marginBottom: 2, marginTop: -2 },

  sectionLabel: { fontSize: 14, fontWeight: '700', color: colors.textGray, letterSpacing: 0.2, marginTop: 24, marginBottom: 12, marginHorizontal: 4 },

  cxCta: { flexDirection: 'row', alignItems: 'center', columnGap: 14, backgroundColor: '#fff', borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, marginBottom: 8, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  cxEmoji: { fontSize: 24 },
  cxTitle: { fontSize: 15.5, fontWeight: '700', color: colors.textDark },
  cxSub: { fontSize: 12.5, color: colors.textGray, marginTop: 2 },
  cxArrow: { fontSize: 26, fontWeight: '300', marginTop: -2 },
  cxHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, marginBottom: 12, marginHorizontal: 4 },
  cxHeadLbl: { fontSize: 14, fontWeight: '700', color: colors.textGray, letterSpacing: 0.2 },
  cxAddAll: { fontSize: 14, fontWeight: '700' },
  cxMore: { fontSize: 13.5, fontWeight: '700', textAlign: 'center', paddingVertical: 8 },
  invAvatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1e7ec' },
  invAvatarTxt: { color: colors.textGray, fontSize: 16, fontWeight: '700' },
  inviteBtn: { backgroundColor: '#fff', borderWidth: 1.5 },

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
