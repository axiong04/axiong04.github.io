import { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { SelfProfileSheet } from '@/components/SelfProfileSheet';
import { uploadAvatar } from '@/lib/photo';
import { gradForColor } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { USE_FIREBASE } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { useMe, useMyPlings } from '@/lib/live';

// match the auth-identity avatar gradient angle used elsewhere (FriendsPane "You" card)
const GSTART = { x: 0.1785, y: 0.883 };
const GEND = { x: 0.8215, y: 0.117 };

/* Circular avatar button shown in every tab header, beside the notification bell. Opens the "Me"
   sheet (SelfProfileSheet): status, schedule, interests, bio, photo, settings. A small dot badges
   the avatar when there's an unread notification.
   NOTE: there is no "pet" feature in the app yet — the spec mentioned a pet needing attention, but
   nothing in the data model backs it. The badge is wired to unread plings (the real signal). When a
   pet lands, OR it into `needsAttention` below. */
export function HeaderAvatar() {
  const { theme } = useTheme();
  const router = useRouter();
  const { uid } = useAuth();
  const { me, setUserField } = useMe();
  const plings = useMyPlings();
  const [open, setOpen] = useState(false);
  const pendingView = useRef<'schedule' | 'notif' | 'main' | null>(null); // settings view to open after the sheet fades

  // unread signal — live: unread plings (demo hidden unless dev data on); mock: no live unread.
  const unread = USE_FIREBASE
    ? plings.filter((p) => !p.read && (me?.devData ? true : !p.id.startsWith('demo_'))).length
    : 0;
  const needsAttention = unread > 0; // || pet?.needsAttention (future)

  // change your profile photo (same flow as the Friends "You" card + Home settings)
  const onChangePhoto = async () => {
    if (!USE_FIREBASE || !uid) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const res = await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.8 });
      if (res.canceled || !res.assets?.[0]) return;
      const url = await uploadAvatar(uid, res.assets[0].uri);
      await setUserField({ photoURL: url });
    } catch { /* best-effort */ }
  };

  // Open the Home settings sheet. The sheet is an RN Modal hosted INSIDE the Home screen, so it only
  // presents correctly when Home's tab is the active view controller — opening it from another tab
  // (the avatar is in every header) presented from a detached VC → blank screen. So we navigate to
  // Home, which both focuses it AND opens the right sub-view via its `settings` param effect.
  // We do this from onClosed (after THIS sheet's fade-out fully unmounts it) so the navigation can't
  // interrupt the Modal exit — the earlier freeze bug.
  const onNav = (view: 'schedule' | 'notif' | 'main') => {
    pendingView.current = view;
    setOpen(false);
  };
  const onClosed = () => {
    const v = pendingView.current;
    pendingView.current = null;
    if (v) router.navigate({ pathname: '/(tabs)', params: { settings: v } });
  };

  return (
    <>
      <Pressable style={[st.btn, { shadowColor: theme.accent }]} onPress={() => setOpen(true)} hitSlop={6}>
        {me?.photoURL
          ? <Image source={{ uri: me.photoURL }} style={st.avatar} />
          : <LinearGradient colors={gradForColor(me?.avatarColor)} start={GSTART} end={GEND} style={st.avatar}><Text style={st.initials}>{me?.initials ?? 'ME'}</Text></LinearGradient>}
        {needsAttention && <View style={st.badge} />}
      </Pressable>

      <SelfProfileSheet
        visible={open}
        onClose={() => setOpen(false)}
        me={me}
        onSave={(patch) => { setUserField(patch).catch(() => {}); }}
        onChangePhoto={onChangePhoto}
        onNav={onNav}
        fadeOut={pendingView.current != null}
        onClosed={onClosed}
      />
    </>
  );
}

const st = StyleSheet.create({
  // squircle matching the notification bell (same 42×42 footprint, radius 14, float shadow)
  btn: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#e1457e', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  // avatar fills the whole button (no white ring) — same rounded-square corners
  avatar: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#fff', fontSize: 15, fontWeight: '800' },
  badge: { position: 'absolute', top: -2, right: -2, width: 13, height: 13, borderRadius: 7, backgroundColor: '#ff3b30', borderWidth: 2, borderColor: 'rgba(255,255,255,0.92)' },
});
