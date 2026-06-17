import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Image, Linking, Platform, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NotifBell } from '@/components/NotifBell';
import { HeaderAvatar } from '@/components/HeaderAvatar';
import { AnimatedSheet } from '@/components/AnimatedSheet';
import { DateTimeField } from '@/components/DateTimeField';
import { Rise } from '@/components/Rise';
import { D } from '@/theme/easings';
import { EmptyState } from '@/components/ui';
import { EventShareCard } from '@/components/EventShareCard';
import { colors, gradForColor } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { USE_FIREBASE } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { useMe, useMyFriends } from '@/lib/live';
import { getDeviceLocation, distanceMiles, type Geo } from '@/lib/location';
import { uploadDiscoverImage } from '@/lib/photo';
import {
  createDiscoverPost, deleteDiscoverPost, setInterested, updateDiscoverPost, updateMyPostAuthor,
  useMyDiscoverPost, useDiscoverFeed, MOCK_DISCOVER, MOCK_FRIEND_NAMES,
} from '@/lib/hooks/useDiscover';
import { onActiveTab, TAB_DISCOVER } from '@/lib/tabNav';
import type { DiscoverPost } from '@/lib/types';

// avatar gradient — brand-invariant (matches auth identity colors), intentionally NOT theme-reactive
const GRAD = ['#ff8a5c', '#9a5cf0'] as const;
const GS = { x: 0, y: 0 };
const GE = { x: 1, y: 1 };

const CATEGORIES = ['Social', 'Eats', 'Sports', 'Study', 'Other'];
const FILTERS = ['For You', ...CATEGORIES];
const MAX_DAYS_OUT = 7; // events must start within one week

/* Manual fallback anchors when GPS is denied — selection becomes the query center. */
const CITIES: { label: string; geo: Geo }[] = [
  { label: 'Columbus (OSU)', geo: { lat: 40.0067, lng: -83.0305 } },
  { label: 'Ann Arbor (UMich)', geo: { lat: 42.278, lng: -83.7382 } },
  { label: 'West Lafayette (Purdue)', geo: { lat: 40.4237, lng: -86.9212 } },
  { label: 'Bloomington (IU)', geo: { lat: 39.1682, lng: -86.5231 } },
  { label: 'Chicago', geo: { lat: 41.8781, lng: -87.6298 } },
  { label: 'New York', geo: { lat: 40.7128, lng: -74.006 } },
];
const ANCHOR_KEY = 'pling_discover_anchor';
const IDENTITY_KEY = 'pling_discover_identities';

/* A posting identity: your personal profile or an org you created.
   Org photos are local-only (picker/posting-as UI); posts carry initials+color. */
type Identity = {
  id: string;
  name: string;
  initials: string;
  color?: string;
  photo?: string | null;
  link: string;
  personal: boolean;
};

function initialsOf(name: string): string {
  return name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
}

/* "Fri 9pm" / "Today 5pm" / "Tomorrow 7:30pm" — the event start time on cards. */
function formatEventDate(d: Date): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const h = d.getHours(), m = d.getMinutes();
  const ampm = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 || 12;
  const time = m > 0 ? `${h12}:${String(m).padStart(2, '0')}${ampm}` : `${h12}${ampm}`;
  if (day === today) return `Today ${time}`;
  if (day === today + 86400_000) return `Tomorrow ${time}`;
  return `${names[d.getDay()]} ${time}`;
}

/* Default event time: the next whole hour (so the picker opens pre-filled + valid). */
function nextHour(): Date {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return d;
}

function openMaps(place: string) {
  const q = encodeURIComponent(place);
  const url = Platform.OS === 'ios' ? `http://maps.apple.com/?q=${q}` : `https://maps.google.com/?q=${q}`;
  Linking.openURL(url).catch(() => {});
}

/* avatar: photo if the identity has one, else gradient initials */
function IdentityAvatar({ name, initials, color, photo, size }: {
  name?: string; initials: string; color?: string; photo?: string | null; size: number;
}) {
  if (photo) return <Image source={{ uri: photo }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  return (
    <LinearGradient colors={color ? gradForColor(color) : GRAD} start={GS} end={GE}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontSize: size * 0.36, fontWeight: '700' }}>{initials}</Text>
    </LinearGradient>
  );
}

export default function Discover() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { uid } = useAuth();
  const { me } = useMe();
  const friends = useMyFriends();

  // ---- query anchor: GPS first, saved/manual city as fallback ----
  const [anchor, setAnchor] = useState<{ label: string; geo: Geo } | null>(null);
  const [cityOpen, setCityOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      const loc = await getDeviceLocation();
      if (!alive) return;
      if (loc) { setAnchor({ label: loc.city || loc.place || 'Near you', geo: loc.geo }); return; }
      const saved = await AsyncStorage.getItem(ANCHOR_KEY);
      if (!alive) return;
      if (saved) setAnchor(JSON.parse(saved));
      else if (!USE_FIREBASE) setAnchor(CITIES[0]); // demo: default to Columbus, no modal
      else setCityOpen(true);                       // GPS denied + nothing saved → ask once
    })();
    return () => { alive = false; };
  }, []);
  const pickCity = (c: { label: string; geo: Geo }) => {
    setAnchor(c);
    setCityOpen(false);
    AsyncStorage.setItem(ANCHOR_KEY, JSON.stringify(c)).catch(() => {});
  };

  // ---- posting identities: personal (from your profile) + orgs you create ----
  const [identities, setIdentities] = useState<Identity[]>([]);
  const [postingAs, setPostingAs] = useState('me');
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(IDENTITY_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as { identities: Identity[]; postingAs: string };
          setIdentities(saved.identities);
          setPostingAs(saved.postingAs);
          return;
        }
      } catch {}
      setIdentities([{ id: 'me', name: 'Me', initials: 'ME', link: '', photo: null, personal: true }]);
    })();
  }, []);
  // keep the personal identity synced to your profile until you edit it explicitly
  // (depends on identities too — the AsyncStorage load may finish after `me` arrives;
  //  returning prev when nothing changed keeps the effect from looping)
  useEffect(() => {
    if (!me?.name) return;
    setIdentities((prev) => {
      const next = prev.map((it) =>
        it.personal && it.name === 'Me'
          ? { ...it, name: me.name, initials: me.initials ?? initialsOf(me.name), color: me.avatarColor }
          : it);
      return next.some((it, i) => it !== prev[i]) ? next : prev;
    });
  }, [me?.name, me?.initials, me?.avatarColor, identities]); // eslint-disable-line react-hooks/exhaustive-deps
  const saveIdentities = (ids: Identity[], as: string) => {
    setIdentities(ids);
    setPostingAs(as);
    AsyncStorage.setItem(IDENTITY_KEY, JSON.stringify({ identities: ids, postingAs: as })).catch(() => {});
  };

  // ---- data + filter ----
  const [filter, setFilter] = useState('For You');
  const myPost = useMyDiscoverPost(USE_FIREBASE ? uid : null);
  const live = useDiscoverFeed(USE_FIREBASE ? anchor?.geo ?? null : null);
  const all = USE_FIREBASE ? live.posts : MOCK_DISCOVER;
  const friendNames = USE_FIREBASE
    ? new Map(friends.map((f) => [f.uid, f.name.split(' ')[0]]))
    : MOCK_FRIEND_NAMES;

  // For You = everything, ranked: friend interest first, then distance. A category pill = plain filter.
  const posts = useMemo(() => {
    if (filter !== 'For You') return all.filter((p) => (p.category ?? 'Other') === filter);
    const score = (p: DiscoverPost) => {
      const friendsIn = p.interestedUsers.filter((u) => friendNames.has(u)).length;
      const dist = anchor ? distanceMiles(anchor.geo, { lat: p.location.lat, lng: p.location.lng }) : 99;
      return friendsIn * 10 + p.interestedUsers.length - dist; // friends weighted, popularity counts, near beats far
    };
    return [...all].sort((a, b) => score(b) - score(a));
  }, [all, filter, anchor, friendNames]);

  const [createOpen, setCreateOpen] = useState(false);
  const [poster, setPoster] = useState<DiscoverPost | null>(null); // tapped card author → profile sheet

  // The feed is fetch-on-demand (read optimization) — re-fetch whenever the tab gains focus,
  // and pull-to-refresh does a REAL refetch here (other tabs stream live and just spin).
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await live.refresh();
    setRefreshing(false);
  }, [live.refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  // Re-fetch when Discover becomes the active tab in the pager (replaces useFocusEffect —
  // the pager keeps all tabs mounted, so there's no navigation focus event to hook).
  useEffect(() => onActiveTab((i) => { if (i === TAB_DISCOVER) live.refresh(); }), [live.refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <View style={st.header}>
        <Text style={st.pageTitle}>Discover</Text>
        <View style={st.headerRight}><NotifBell topInset={insets.top} /><HeaderAvatar /></View>
      </View>

      <FlatList
        data={posts}
        keyExtractor={(p) => p.postId}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={st.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
        ListHeaderComponent={
          <>
            {anchor && (
              <Rise delay={D.pgLead}>
                <Pressable style={st.anchorRow} onPress={() => setCityOpen(true)}>
                  <Text style={st.anchorTxt}>📍 Events within 12 mi of <Text style={{ fontWeight: '700', color: colors.textDark }}>{anchor.label}</Text></Text>
                  <Text style={[st.anchorChange, { color: theme.accent }]}>Change</Text>
                </Pressable>
              </Rise>
            )}
            <Rise delay={D.pgLead}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.pillRow}>
                {FILTERS.map((f) => {
                  const on = filter === f;
                  return (
                    <Pressable key={f} style={[st.pill, on ? { backgroundColor: theme.accent } : st.pillOff]} onPress={() => setFilter(f)}>
                      <Text style={[st.pillTxt, { color: on ? '#fff' : colors.textGray }]}>{f}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Rise>
          </>
        }
        renderItem={({ item, index }) => (
          <Rise delay={D.pgItem + Math.min(index, 6) * D.pgGap}>
            <PostCard p={item} uid={uid} anchor={anchor?.geo ?? null} friendNames={friendNames} onOpenProfile={setPoster} />
          </Rise>
        )}
        ListEmptyComponent={
          USE_FIREBASE && live.loading ? (
            // loading: fill the card slots with shimmering skeletons instead of flashing empty
            <View>{[0, 1, 2].map((i) => <SkeletonCard key={i} />)}</View>
          ) : (
            <EmptyState emoji="🧭" title="Nothing here yet" sub={filter === 'For You'
              ? 'No events within 12 miles right now. Tap + to post one and get something going!'
              : `No ${filter} events nearby right now. Tap + to post the first one!`} />
          )
        }
        ListFooterComponent={<View style={{ height: 130 }} />}
      />

      {/* floating + button */}
      <Pressable style={[st.fab, { bottom: Math.max(80, 58 + insets.bottom) + 14, backgroundColor: theme.accent, shadowColor: theme.accent }]} onPress={() => setCreateOpen(true)}>
        <Text style={st.fabTxt}>+</Text>
      </Pressable>

      <CreateSheet
        visible={createOpen} onClose={() => setCreateOpen(false)}
        uid={uid} anchor={anchor} myPost={myPost}
        identities={identities} postingAs={postingAs} onSaveIdentities={saveIdentities}
      />

      {/* poster profile sheet (tap a card's avatar/name) */}
      <AnimatedSheet visible={poster != null} onClose={() => setPoster(null)}>
        {poster && (
          <View>
            <View style={st.profHead}>
              <IdentityAvatar initials={poster.authorInitials} color={poster.authorColor} size={72} />
              <Text style={st.profName}>{poster.authorName}</Text>
            </View>
            {poster.link ? (
              <Pressable style={[st.profLink, { backgroundColor: theme.accent }]}
                onPress={() => Linking.openURL(poster.link!).catch(() => {})}>
                <Text style={st.profLinkTxt}>{/instagram/i.test(poster.link) ? '📷 Instagram' : '🔗 Link'}</Text>
              </Pressable>
            ) : (
              <Text style={st.profNoLink}>No contact link</Text>
            )}
            <View style={{ height: 10 }} />
          </View>
        )}
      </AnimatedSheet>

      {/* manual city fallback (GPS denied) */}
      <AnimatedSheet visible={cityOpen} onClose={() => anchor && setCityOpen(false)}>
        <Text style={st.sheetTitle}>Where are you?</Text>
        <Text style={st.sheetSub}>Location is off, so pick your city — we'll show events near it.</Text>
        {CITIES.map((c) => (
          <Pressable key={c.label} style={[st.cityRow, { shadowColor: theme.accent }]} onPress={() => pickCity(c)}>
            <Text style={st.cityTxt}>{c.label}</Text>
            <Text style={[st.cityChev, { color: theme.accent }]}>›</Text>
          </Pressable>
        ))}
        <View style={{ height: 10 }} />
      </AnimatedSheet>
    </SafeAreaView>
  );
}

/* ---------- create sheet (from the FAB) ----------
   One sheet, three views (compose ⇄ post-as picker ⇄ org form) — RN can't reliably
   stack Modals like the HTML demo stacks sheets, so the views swap in place. */

function CreateSheet({ visible, onClose, uid, anchor, myPost, identities, postingAs, onSaveIdentities }: {
  visible: boolean; onClose: () => void;
  uid: string | null;
  anchor: { label: string; geo: Geo } | null;
  myPost: DiscoverPost | null;
  identities: Identity[];
  postingAs: string;
  onSaveIdentities: (ids: Identity[], as: string) => void;
}) {
  const { theme } = useTheme();
  const [view, setView] = useState<'compose' | 'picker' | 'org'>('compose');
  const [editing, setEditing] = useState(false); // composing changes to my EXISTING post
  const [text, setText] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [category, setCategory] = useState('Social');
  const [place, setPlace] = useState('');
  const [when, setWhen] = useState<Date>(nextHour);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // org form state (create or edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [orgName, setOrgName] = useState('');
  const [orgLink, setOrgLink] = useState('');
  const [orgPhoto, setOrgPhoto] = useState<string | null>(null);
  const [orgErr, setOrgErr] = useState('');

  useEffect(() => {
    if (visible) {
      setView('compose'); setEditing(false); setText(''); setImageUri(null); setCategory('Social'); setPlace('');
      setWhen(nextHour()); setErr('');
    }
  }, [visible]);

  // "Edit event" — prefill the composer from my live post and switch into edit mode
  const startEdit = () => {
    if (!myPost) return;
    setText(myPost.textContent);
    setImageUri(myPost.imageUrl);
    setCategory(myPost.category ?? 'Social');
    setPlace(myPost.place ?? '');
    setWhen(myPost.expiresAt.toDate());
    setErr('');
    setView('compose');
    setEditing(true);
  };

  const maxDate = useMemo(() => new Date(Date.now() + MAX_DAYS_OUT * 86400_000), []);

  const ident = identities.find((x) => x.id === postingAs) ?? identities[0];

  const pickImage = async (set: (uri: string) => void) => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (!r.canceled && r.assets[0]) set(r.assets[0].uri);
  };

  const post = async () => {
    if (busy) return;
    if (!USE_FIREBASE || !uid) { setErr('Connect the backend (USE_FIREBASE) to post.'); return; }
    if (!text.trim()) { setErr('Describe your event first.'); return; }
    if (!place.trim()) { setErr('Add a location — where is it happening?'); return; }
    if (!editing && !anchor) { setErr('Pick a city first.'); return; } // edits keep the original geo
    const eventDate = when;
    if (eventDate.getTime() <= Date.now()) { setErr('Event time must be in the future.'); return; }
    if (eventDate.getTime() > Date.now() + MAX_DAYS_OUT * 86400_000) { setErr('Event must be within one week from today.'); return; }
    setBusy(true); setErr('');
    try {
      // re-upload only when the image actually changed (an unchanged remote URL stays as-is)
      const imageChanged = imageUri !== (editing ? myPost?.imageUrl ?? null : null);
      let imageUrl: string | null = editing ? myPost?.imageUrl ?? null : null;
      if (imageChanged) {
        if (imageUri) {
          try {
            imageUrl = await uploadDiscoverImage(uid, imageUri);
          } catch {
            setErr('That image is too large — even compressed it’s over 1 MB. Try another.');
            setBusy(false); return;
          }
        } else {
          imageUrl = null; // removed
        }
      }
      if (editing) {
        await updateDiscoverPost(uid, {
          textContent: text.trim(), category, place: place.trim(), eventDate,
          ...(imageChanged ? { imageUrl } : {}),
        });
      } else {
        await createDiscoverPost(uid, {
          authorName: ident?.name ?? 'Someone',
          authorInitials: ident?.initials ?? '??',
          authorColor: ident?.color,
          asId: ident?.id,
          link: ident?.link || undefined,
          textContent: text.trim(),
          imageUrl, category, geo: anchor!.geo,
          place: place.trim(), eventDate,
        });
      }
      onClose();
    } catch {
      setErr(editing ? 'Could not save — try again.' : 'Could not post — try again.');
    }
    setBusy(false);
  };

  const openOrgForm = (editId: string | null) => {
    const ed = editId ? identities.find((x) => x.id === editId) : null;
    setEditingId(editId);
    setOrgName(ed?.name ?? '');
    setOrgLink(ed?.link ?? '');
    setOrgPhoto(ed?.photo ?? null);
    setOrgErr('');
    setView('org');
  };

  const saveOrg = () => {
    const name = orgName.trim();
    const link = orgLink.trim();
    if (!name) { setOrgErr('Enter a name.'); return; }
    const initials = initialsOf(name);
    if (editingId) {
      const ids = identities.map((it) =>
        it.id === editingId ? { ...it, name, initials, link, photo: orgPhoto } : it);
      onSaveIdentities(ids, postingAs);
      // relabel my live post if it was made under this identity
      if (USE_FIREBASE && uid && myPost?.asId === editingId) {
        updateMyPostAuthor(uid, { authorName: name, authorInitials: initials, link }).catch(() => {});
      }
    } else {
      const id = `org_${Date.now().toString(36)}`;
      onSaveIdentities(
        [...identities, { id, name, initials, link, photo: orgPhoto, personal: false }],
        id, // new org becomes the active posting identity
      );
    }
    setView('compose');
  };

  // one active event at a time → the sheet shows it (with Edit) instead of the composer
  if (myPost && !editing) {
    return (
      <AnimatedSheet visible={visible} onClose={onClose}>
        <Text style={st.sheetTitle}>Your active event</Text>
        <Text style={st.sheetSub}>One event at a time — edit it, or delete it to post another.</Text>
        <View style={[st.activeCard, { shadowColor: theme.accent }]}>
          <Text style={st.activeText}>{myPost.textContent}</Text>
          <Text style={st.activeMeta}>
            📅 {formatEventDate(myPost.expiresAt.toDate())}{myPost.place ? ` · 📍 ${myPost.place}` : ''} · {myPost.interestedUsers.length} interested
          </Text>
        </View>
        <Pressable style={{ alignSelf: 'stretch' }} onPress={startEdit}>
          <LinearGradient colors={GRAD} start={GS} end={GE} style={st.postBtn}>
            <Text style={st.postBtnTxt}>✏️ Edit event</Text>
          </LinearGradient>
        </Pressable>
        <Pressable onPress={() => { if (uid) deleteDiscoverPost(uid).catch(() => {}); onClose(); }}>
          <Text style={st.deleteTxt}>Delete event</Text>
        </Pressable>
        <View style={{ height: 10 }} />
      </AnimatedSheet>
    );
  }

  return (
    <AnimatedSheet visible={visible} onClose={onClose}>
      {view === 'picker' ? (
        <>
          <Text style={st.sheetTitle}>Post as</Text>
          <Text style={st.sheetSub}>Choose the identity this event is posted under.</Text>
          {identities.map((it) => (
            <Pressable key={it.id} style={[st.asPick, { shadowColor: theme.accent }]}
              onPress={() => { onSaveIdentities(identities, it.id); setView('compose'); }}>
              <IdentityAvatar initials={it.initials} color={it.color} photo={it.photo} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={st.asName}>{it.name}{it.personal ? ' (you)' : ''}</Text>
                <Text style={st.asSub}>{it.personal ? 'personal profile' : 'org profile'}</Text>
              </View>
              {postingAs === it.id && <Text style={[st.asCheck, { color: theme.accent }]}>✓</Text>}
              <Pressable style={st.asEdit} onPress={() => openOrgForm(it.id)} hitSlop={6}>
                <Text style={st.asEditTxt}>✎</Text>
              </Pressable>
            </Pressable>
          ))}
          <Pressable style={[st.asCreate, { borderColor: `rgba(${theme.accentRgb}, 0.4)` }]} onPress={() => openOrgForm(null)}>
            <Text style={[st.asCreateTxt, { color: theme.accent }]}>+ Create org profile</Text>
          </Pressable>
          <View style={{ height: 10 }} />
        </>
      ) : view === 'org' ? (
        <>
          <Text style={st.sheetTitle}>{editingId ? 'Edit profile' : 'Create org profile'}</Text>
          <Text style={st.sheetSub}>{editingId ? 'Update this profile’s name, photo, or contact link.' : 'Add an organization you can post events as.'}</Text>
          <Text style={st.sheetLabel}>{identities.find((x) => x.id === editingId)?.personal ? 'NAME' : 'ORG NAME'}</Text>
          <TextInput style={st.sheetInput} placeholder="e.g. Chess Club" placeholderTextColor={colors.textGray}
            value={orgName} onChangeText={(v) => { setOrgName(v); if (orgErr) setOrgErr(''); }} maxLength={40} />
          <Pressable style={[st.flyerBtn, { backgroundColor: `rgba(${theme.accentRgb}, 0.07)`, borderColor: `rgba(${theme.accentRgb}, 0.35)`, marginTop: 12 }]}
            onPress={() => pickImage(setOrgPhoto)}>
            <Text style={[st.flyerBtnTxt, { color: theme.accent }]}>📷 {orgPhoto ? 'Replace photo' : 'Upload photo'}</Text>
          </Pressable>
          {orgPhoto && (
            <View style={st.thumbWrap}>
              <Image source={{ uri: orgPhoto }} style={st.thumb} />
              <Pressable style={st.thumbX} hitSlop={8} onPress={() => setOrgPhoto(null)}><Text style={st.thumbXTxt}>✕</Text></Pressable>
            </View>
          )}
          <Text style={st.sheetLabel}>CONTACT LINK</Text>
          <TextInput style={st.sheetInput} placeholder="Instagram, GroupMe, or website (optional)" placeholderTextColor={colors.textGray}
            value={orgLink} onChangeText={setOrgLink} autoCapitalize="none" autoCorrect={false} />
          {!!orgErr && <Text style={st.err}>{orgErr}</Text>}
          <Pressable style={{ alignSelf: 'stretch' }} onPress={saveOrg}>
            <LinearGradient colors={GRAD} start={GS} end={GE} style={st.postBtn}>
              <Text style={st.postBtnTxt}>{editingId ? 'Save changes' : 'Save org'}</Text>
            </LinearGradient>
          </Pressable>
          <View style={{ height: 10 }} />
        </>
      ) : (
        <>
          <Text style={st.sheetTitle}>{editing ? 'Edit your event' : 'Post an event'}</Text>
          <Text style={st.sheetSub}>{editing ? 'Changes go live instantly — interest carries over.' : 'Visible to everyone within 12 miles until it starts.'}</Text>

          {!editing && (
            <>
              <Text style={st.sheetLabel}>POSTING AS</Text>
              <Pressable style={st.asRow} onPress={() => setView('picker')}>
                {ident && <IdentityAvatar initials={ident.initials} color={ident.color} photo={ident.photo} size={36} />}
                <Text style={st.asName}>{ident?.name ?? '—'}</Text>
                <Text style={st.asChev}>▾</Text>
              </Pressable>
            </>
          )}

          <Pressable style={[st.flyerBtn, { backgroundColor: `rgba(${theme.accentRgb}, 0.07)`, borderColor: `rgba(${theme.accentRgb}, 0.35)`, marginTop: 14 }]}
            onPress={() => pickImage(setImageUri)}>
            <Text style={[st.flyerBtnTxt, { color: theme.accent }]}>📷 {imageUri ? 'Replace flyer' : 'Upload flyer'}</Text>
          </Pressable>
          {imageUri && (
            <View style={st.thumbWrap}>
              <Image source={{ uri: imageUri }} style={st.thumb} />
              <Pressable style={st.thumbX} hitSlop={8} onPress={() => setImageUri(null)}><Text style={st.thumbXTxt}>✕</Text></Pressable>
            </View>
          )}
          <TextInput
            style={[st.sheetInput, { marginTop: 12 }]}
            placeholder="What's happening? e.g. Pickup soccer at 5pm"
            placeholderTextColor={colors.textGray}
            value={text} onChangeText={(v) => { setText(v); if (err) setErr(''); }}
            maxLength={140} multiline editable={!busy}
          />

          <Text style={st.sheetLabel}>CATEGORY</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.pillRow}>
            {CATEGORIES.map((c) => {
              const on = category === c;
              return (
                <Pressable key={c} style={[st.pill, on ? { backgroundColor: theme.accent } : st.pillOff]} onPress={() => setCategory(c)}>
                  <Text style={[st.pillTxt, { color: on ? '#fff' : colors.textGray }]}>{c}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={st.sheetLabel}>LOCATION</Text>
          <TextInput
            style={st.sheetInput} placeholder="Address or spot name (required)"
            placeholderTextColor={colors.textGray} value={place} onChangeText={setPlace} maxLength={60}
          />

          <Text style={st.sheetLabel}>WHEN</Text>
          <View style={st.whenRow}>
            <View style={st.whenCol}>
              <Text style={st.whenLbl}>Date</Text>
              <DateTimeField mode="date" value={when} onChange={setWhen} minimumDate={new Date()} maximumDate={maxDate} />
            </View>
            <View style={st.whenCol}>
              <Text style={st.whenLbl}>Time</Text>
              <DateTimeField mode="time" value={when} onChange={setWhen} />
            </View>
          </View>

          {!!err && <Text style={st.err}>{err}</Text>}
          <Pressable style={{ alignSelf: 'stretch' }} onPress={post} disabled={busy}>
            <LinearGradient colors={GRAD} start={GS} end={GE} style={[st.postBtn, busy && { opacity: 0.6 }]}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={st.postBtnTxt}>{editing ? 'Save changes' : 'Post event'}</Text>}
            </LinearGradient>
          </Pressable>
          <View style={{ height: 10 }} />
        </>
      )}
    </AnimatedSheet>
  );
}

/* ---------- loading skeleton ---------- */
/* Shimmering placeholder shaped like a PostCard, shown in the card slots while the live feed
   loads so the feed never flashes empty before the real cards render. */
function SkeletonCard() {
  const o = useSharedValue(0.5);
  useEffect(() => { o.value = withRepeat(withTiming(1, { duration: 700 }), -1, true); }, []); // eslint-disable-line
  const s = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <View style={st.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 12, marginBottom: 12 }}>
        <Animated.View style={[sk.block, { width: 40, height: 40, borderRadius: 20 }, s]} />
        <View style={{ flex: 1 }}>
          <Animated.View style={[sk.block, { width: '55%', height: 13 }, s]} />
          <Animated.View style={[sk.block, { width: '38%', height: 11, marginTop: 7 }, s]} />
        </View>
      </View>
      <Animated.View style={[sk.block, { width: '100%', aspectRatio: 16 / 9, borderRadius: 14 }, s]} />
      <Animated.View style={[sk.block, { width: '80%', height: 13, marginTop: 12 }, s]} />
      <Animated.View style={[sk.block, { width: '40%', height: 11, marginTop: 9 }, s]} />
    </View>
  );
}
const sk = StyleSheet.create({ block: { backgroundColor: '#ece6ea', borderRadius: 7 } });

/* ---------- feed cards ---------- */

function PostCard({ p, uid, anchor, friendNames, onOpenProfile }: {
  p: DiscoverPost;
  uid: string | null;
  anchor: Geo | null;
  friendNames: Map<string, string>;
  onOpenProfile: (p: DiscoverPost) => void;
}) {
  const { theme } = useTheme();
  const cardRef = useRef<View>(null);
  const shareRef = useRef<View>(null); // off-screen branded share card (snapshotted to PNG)
  // Optimistic: the feed is fetched (not streamed), so the server write won't echo back —
  // local override shows the toggle instantly, cleared whenever fresh server data arrives.
  const serverInterested = !!uid && p.interestedUsers.includes(uid);
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  // The feed is fetched, not streamed. Keep the optimistic override until the SERVER data actually
  // reflects it (a refetch returning our add/remove). Clearing on every `interestedUsers` re-emit
  // instead wiped the toggle whenever the feed re-rendered before the write round-tripped — the
  // intermittent "I'm interested didn't add me" bug.
  useEffect(() => {
    if (optimistic !== null && optimistic === serverInterested) setOptimistic(null);
  }, [serverInterested, optimistic]);
  const interested = optimistic ?? serverInterested;
  const mine = uid === p.authorId;

  // social proof: up to 2 friend first names in accent, "+N interested" (non-friends) in gray
  const friendsIn = p.interestedUsers.filter((u) => friendNames.has(u)).map((u) => friendNames.get(u)!);
  // reflect the optimistic toggle in the count too (you're not your own friend → counts as "other")
  const optimisticDelta = optimistic === true && !serverInterested ? 1 : optimistic === false && serverInterested ? -1 : 0;
  const totalInterested = Math.max(0, p.interestedUsers.length + optimisticDelta);
  const others = totalInterested - friendsIn.length;
  const shown = friendsIn.slice(0, 2).join(', ');

  const dist = anchor ? distanceMiles(anchor, { lat: p.location.lat, lng: p.location.lng }) : null;

  const share = async () => {
    try {
      if (Platform.OS === 'web') {
        // Web: snapshot the off-screen card with html2canvas directly (NOT view-shot's web path,
        // which passes no options) so we can enable useCORS — cross-origin banner images would
        // otherwise taint the canvas and make toDataURL throw. Then Web Share API with the file
        // when available, else download the PNG (expo-sharing is native-only).
        const g = globalThis as any;
        const node: any = (shareRef.current as any);
        if (!node) throw new Error('share card not mounted');
        const html2canvas = (await import('html2canvas')).default;
        // wait for the card's images to decode before snapshotting (offscreen images still load)
        await Promise.all(Array.from(node.querySelectorAll('img') as any[]).map((im: any) =>
          im.complete ? Promise.resolve() : new Promise((res) => { im.onload = im.onerror = res; })));
        const canvas = await html2canvas(node, { useCORS: true, backgroundColor: null, scale: 2, logging: false });
        const dataUri = canvas.toDataURL('image/png');
        const blob = await (await g.fetch(dataUri)).blob();
        const file = new g.File([blob], 'pling-event.png', { type: 'image/png' });
        if (g.navigator?.canShare?.({ files: [file] })) {
          await g.navigator.share({ files: [file], title: 'Pling event' });
          return;
        }
        const a = g.document.createElement('a');
        a.href = g.URL.createObjectURL(blob);
        a.download = 'pling-event.png';
        a.click();
        g.URL.revokeObjectURL(a.href);
        return;
      }
      const uri = await captureRef(shareRef, { format: 'png', quality: 0.97, result: 'tmpfile' });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share event' });
      } else {
        Alert.alert('Sharing not available on this device');
      }
    } catch {
      // snapshot failure — fall back to text share
      import('react-native').then(({ Share: S }) =>
        S.share({ message: `${p.authorName} on Pling: "${p.textContent}"` }).catch(() => {})
      );
    }
  };
  const toggle = () => {
    if (!USE_FIREBASE || !uid || mine) return;
    setOptimistic(!interested);
    setInterested(p.postId, uid, !interested).catch(() => setOptimistic(null)); // roll back on failure
  };

  const whenLabel = formatEventDate(p.expiresAt.toDate());
  const distLabel = dist == null ? '' : dist < 0.15 ? 'right here' : `${dist.toFixed(1)} mi`;

  return (
    <View ref={cardRef} style={[st.card, { shadowColor: theme.accent }]}>
      {/* Off-screen branded share card — rendered but parked far off-canvas so view-shot can
          snapshot it to a PNG without it ever being visible in the feed. */}
      <View style={st.shareOffscreen} pointerEvents="none" collapsable={false}>
        <View ref={shareRef} collapsable={false}>
          <EventShareCard post={p} whenLabel={whenLabel} distLabel={distLabel} interestedCount={p.interestedUsers.length} />
        </View>
      </View>

      {/* category badge — top right of the card */}
      <View style={[st.cardCat, { backgroundColor: `rgba(${theme.accentRgb}, 0.08)` }]}>
        <Text style={[st.cardCatTxt, { color: theme.accent }]}>{p.category ?? 'Other'}</Text>
      </View>

      {/* header: tappable avatar · name → poster profile; meta + tappable location */}
      <View style={st.pcTop}>
        <Pressable onPress={() => onOpenProfile(p)}>
          <IdentityAvatar initials={p.authorInitials} color={p.authorColor} size={40} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Pressable onPress={() => onOpenProfile(p)}>
            <Text style={st.pcName}>{p.authorName}{mine ? ' (you)' : ''}</Text>
          </Pressable>
          <Text style={st.pcMeta}>{dist != null ? `${dist < 0.15 ? 'right here' : dist.toFixed(1) + ' mi'} · ` : ''}{formatEventDate(p.expiresAt.toDate())}</Text>
          {!!p.place && (
            <Pressable onPress={() => openMaps(p.place!)}>
              <Text style={st.pcMeta}>📍 {p.place} ↗</Text>
            </Pressable>
          )}
        </View>
      </View>

      {p.imageUrl && (
        <View style={st.flyerWrap}>
          <Image source={{ uri: p.imageUrl }} style={st.flyerImg} />
        </View>
      )}

      <Text style={st.pcText}>{p.textContent}</Text>
      <Text style={st.pcProof}>
        {totalInterested === 0 ? (
          'Be the first to show interest'
        ) : friendsIn.length === 0 ? (
          `${totalInterested} interested`
        ) : (
          <>
            <Text style={{ color: theme.accent, fontWeight: '700' }}>{shown}</Text>
            <Text>{others > 0 ? ` +${others} interested` : ' interested'}</Text>
          </>
        )}
      </Text>

      {/* two flat, evenly-spaced actions */}
      <View style={st.pcBtns}>
        <Pressable style={st.pcBtn} onPress={toggle} disabled={mine}>
          <Text style={[st.pcBtnTxt, { color: mine ? colors.offline : theme.accent }]}>{interested ? '✓ Interested' : "I'm interested"}</Text>
        </Pressable>
        <Pressable style={st.pcBtn} onPress={share}>
          <Text style={[st.pcBtnTxt, { color: colors.textGray }]}>Share</Text>
        </Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  shareOffscreen: { position: 'absolute', left: -9999, top: 0, opacity: 0 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, paddingHorizontal: 26, paddingBottom: 10 },
  pageTitle: { fontSize: 36, fontWeight: '800', color: colors.textDark, letterSpacing: -0.5 },
  headerRight: { flexDirection: 'row', alignItems: 'center', columnGap: 10 },
  content: { paddingTop: 6, paddingHorizontal: 22 },

  anchorRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, marginHorizontal: 4 },
  anchorTxt: { fontSize: 13, color: colors.textGray, flex: 1 },
  anchorChange: { fontSize: 13, fontWeight: '700', marginLeft: 8 },

  pillRow: { columnGap: 8, paddingHorizontal: 2 },
  pill: { borderRadius: 18, paddingVertical: 9, paddingHorizontal: 16 },
  pillOff: { backgroundColor: '#fff' },
  pillTxt: { fontSize: 13.5, fontWeight: '700' },

  card: { backgroundColor: '#fff', borderRadius: 20, padding: 16, marginTop: 12, shadowColor: '#e1457e', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  cardCat: { position: 'absolute', top: 14, right: 14, borderRadius: 10, paddingVertical: 4, paddingHorizontal: 10, zIndex: 1 },
  cardCatTxt: { fontSize: 11.5, fontWeight: '800' },
  pcTop: { flexDirection: 'row', alignItems: 'center', columnGap: 12, marginBottom: 10, paddingRight: 72 },
  pcName: { fontSize: 14.5, fontWeight: '700', color: colors.textDark },
  pcMeta: { fontSize: 12, color: colors.textGray, marginTop: 1 },

  flyerWrap: { marginBottom: 10 },
  flyerImg: { width: '100%', aspectRatio: 16 / 9, borderRadius: 14 },

  pcText: { fontSize: 15, color: colors.textDark, lineHeight: 21 },
  pcProof: { fontSize: 12.5, color: colors.textGray, marginTop: 9, fontWeight: '600' },
  pcBtns: { flexDirection: 'row', marginTop: 11, borderTopWidth: 1, borderTopColor: '#f6eef1', paddingTop: 10 },
  pcBtn: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  pcBtnTxt: { fontSize: 13, fontWeight: '700' },

  fab: { position: 'absolute', right: 22, width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.5, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
  fabTxt: { color: '#fff', fontSize: 32, lineHeight: 36, fontWeight: '400', marginTop: -2 },

  sheetTitle: { fontSize: 22, fontWeight: '800', color: colors.textDark, textAlign: 'center', letterSpacing: -0.4 },
  sheetSub: { fontSize: 13.5, color: colors.textGray, textAlign: 'center', marginTop: 4, marginBottom: 14 },
  sheetLabel: { fontSize: 12.5, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginTop: 16, marginBottom: 8 },
  sheetInput: { backgroundColor: '#faf5f8', borderRadius: 14, paddingVertical: 13, paddingHorizontal: 15, fontSize: 15, color: colors.textDark },
  whenRow: { flexDirection: 'row', columnGap: 10 },
  whenCol: { flex: 1, rowGap: 6 },
  whenLbl: { fontSize: 11.5, fontWeight: '600', color: colors.textGray },

  flyerBtn: { borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', paddingVertical: 13, alignItems: 'center' },
  flyerBtnTxt: { fontSize: 14, fontWeight: '700' },

  asRow: { flexDirection: 'row', alignItems: 'center', columnGap: 10, backgroundColor: '#faf5f8', borderRadius: 14, paddingVertical: 9, paddingHorizontal: 12 },
  asName: { flex: 1, fontSize: 14.5, fontWeight: '700', color: colors.textDark },
  asChev: { color: colors.textGray, fontSize: 14, fontWeight: '800' },
  asPick: { flexDirection: 'row', alignItems: 'center', columnGap: 12, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 8, shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  asSub: { fontSize: 11.5, color: colors.textGray, fontWeight: '600', marginTop: 1 },
  asCheck: { fontSize: 18, fontWeight: '800' },
  asEdit: { width: 30, height: 30, borderRadius: 9, borderWidth: 1, borderColor: '#ece2e8', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  asEditTxt: { color: colors.textGray, fontSize: 14 },
  asCreate: { borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', paddingVertical: 13, alignItems: 'center', marginTop: 4 },
  asCreateTxt: { fontSize: 14, fontWeight: '700' },

  profHead: { alignItems: 'center', rowGap: 10, marginBottom: 16 },
  profName: { fontSize: 20, fontWeight: '800', color: colors.textDark, textAlign: 'center' },
  profLink: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  profLinkTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
  profNoLink: { textAlign: 'center', color: colors.textGray, fontSize: 13, fontWeight: '600', paddingVertical: 6 },

  thumbWrap: { marginTop: 12 },
  thumb: { width: '100%', height: 160, borderRadius: 14 },
  thumbX: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  thumbXTxt: { color: '#fff', fontSize: 13, fontWeight: '700' },
  err: { color: colors.mutedRed, fontSize: 12.5, fontWeight: '600', marginTop: 12 },
  postBtn: { marginTop: 18, borderRadius: 16, padding: 15, alignItems: 'center' },
  postBtnTxt: { color: '#fff', fontSize: 15.5, fontWeight: '700' },

  activeCard: { backgroundColor: '#faf5f8', borderRadius: 16, padding: 15, marginTop: 4 },
  activeText: { fontSize: 15, fontWeight: '600', color: colors.textDark },
  activeMeta: { fontSize: 12.5, color: colors.textGray, marginTop: 6 },
  deleteTxt: { color: colors.mutedRed, fontSize: 14.5, fontWeight: '700', textAlign: 'center', marginTop: 16 },

  cityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, marginBottom: 8, shadowColor: '#e1457e', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 3 } },
  cityTxt: { fontSize: 15, fontWeight: '600', color: colors.textDark },
  cityChev: { fontSize: 20, fontWeight: '300' },
});
