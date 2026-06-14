import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  auth, db, functions, signInWithPhoneNumber, onAuthStateChanged, doc, getDoc, setDoc, httpsCallable,
  type ConfirmationResult, type User,
} from '@/lib/firebase';
import { USE_FIREBASE } from '@/lib/config';
import { colors, gradForColor, AVATAR_KEYS } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { findContactsOnPling, sendInviteText, type ContactMatch, type ContactInvite } from '@/lib/contacts';
import { addFriendByPhone } from '@/lib/hooks/useFriends';

/* Auth — PHONE/SMS only (the contact graph is built from phone numbers). Reached only when
   USE_FIREBASE=true & signed out.

   Flow: phone sign-in  ->  if the user has no profile yet, a "Set up profile" step
   (name + avatar color) writes users/{uid}  ->  /(tabs). Existing users skip straight in.

   Phone verification:
   - Native (iOS/Android): @react-native-firebase verifies via APNs silent push / SafetyNet — no
     reCAPTCHA UI, real SMS to any number (this is why we migrated off the JS SDK on device).
   - Web (react-native-web): JS SDK with app verification disabled + a stub verifier — fine for the
     beta and Firebase test numbers; wire a real reCAPTCHA before any public web launch. */

const deriveInitials = (name: string) =>
  name.trim().split(/\s+/).map((p) => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'ME';

// normalize to E.164 (default US +1 if no country code) — must match lib/hooks/useFriends e164
const e164 = (p: string) => { const d = p.replace(/[^\d+]/g, ''); return d.startsWith('+') ? d : '+1' + d; };

export default function Auth() {
  const { theme } = useTheme();

  const [step, setStep] = useState<'auth' | 'profile' | 'contacts'>('auth');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // pending profile (between sign-in success and profile save)
  const [pendingUid, setPendingUid] = useState('');
  const [pendingPhone, setPendingPhone] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_KEYS[0]);

  // contacts onboarding step (after profile save) — seed the friend graph from the address book
  const [cxBusy, setCxBusy] = useState(false);
  const [cxScanned, setCxScanned] = useState(false);
  const [cxMatches, setCxMatches] = useState<ContactMatch[]>([]);
  const [cxInvitable, setCxInvitable] = useState<ContactInvite[]>([]);
  const [cxAdded, setCxAdded] = useState<Set<string>>(new Set());
  const [cxMsg, setCxMsg] = useState('');


  // After any successful sign-in: route to tabs if the profile is complete, else onboarding.
  const afterSignIn = async (u: User, fallbackName = '') => {
    // Self-heal the phoneIndex entry on EVERY sign-in (idempotent merge write). Accounts that
    // onboarded before phoneIndex existed (or whose onboarding write silently failed) were
    // unaddable by phone — "No Pling user with that number yet" for everyone who tried.
    if (u.phoneNumber) setDoc(doc(db, 'phoneIndex', u.phoneNumber), { uid: u.uid }, { merge: true }).catch(() => {});
    const snap = await getDoc(doc(db, 'users', u.uid));
    const data = snap.exists() ? (snap.data() as Partial<import('@/lib/types').UserDoc>) : null;
    if (data?.name && data?.avatarColor && data?.username) { router.replace('/(tabs)'); return; }
    setPendingUid(u.uid);
    setPendingPhone(u.phoneNumber ?? (phone ? e164(phone) : ''));
    setName(data?.name || fallbackName || name);
    setUsername(data?.username || '');
    setAvatarColor(data?.avatarColor || AVATAR_KEYS[0]);
    setStep('profile');
  };

  // Already signed in when this screen mounts (or the session restores asynchronously on cold
  // start) → resolve onboarding vs tabs. Using onAuthStateChanged (not a one-time currentUser
  // read) so a session that restores AFTER mount still routes a complete user straight to the
  // app instead of leaving them on the onboarding step until a manual reload.
  useEffect(() => {
    if (!USE_FIREBASE || !auth) return;
    if (auth.currentUser) { afterSignIn(auth.currentUser); return; }
    return onAuthStateChanged(auth, (u) => { if (u) afterSignIn(u); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendCode = async () => {
    setErr(''); setBusy(true);
    try {
      // Soft daily SMS cap (cost guard). ONLY block if it explicitly reports the cap is hit —
      // if the function isn't deployed yet or errors transiently, proceed with the SMS anyway.
      // (This is what was silently blocking signup when functions weren't deployed.)
      try {
        await httpsCallable(functions, 'precheckSignup')();
      } catch (pc: any) {
        if (pc?.code === 'functions/resource-exhausted') {
          setErr(pc.message || "We're at capacity for new signups today — try again tomorrow.");
          setBusy(false);
          return;
        }
        // not-deployed / transient → ignore, don't block signup
      }
      // Native (@react-native-firebase): NO verifier needed — APNs silent push / SafetyNet handle
      // verification on-device. Web (JS SDK): still needs a verifier, so disable app verification
      // and hand it a stub (fine for the beta + Firebase test numbers; restore a real reCAPTCHA
      // before public web launch).
      const signIn = signInWithPhoneNumber as unknown as (a: typeof auth, p: string, v?: unknown) => Promise<ConfirmationResult>;
      let conf: ConfirmationResult;
      if (Platform.OS === 'web') {
        (auth as any).settings.appVerificationDisabledForTesting = true;
        const webStub = { type: 'recaptcha', verify: () => Promise.resolve('disabled-for-beta'), _reset: () => {} };
        conf = await signIn(auth, e164(phone), webStub);
      } else {
        conf = await signIn(auth, e164(phone));
      }
      setConfirmation(conf);
    } catch (e: any) {
      setErr(e?.message ?? 'Could not send code');
    }
    setBusy(false);
  };

  const verifyCode = async () => {
    if (!confirmation) return;
    setErr(''); setBusy(true);
    try {
      const cred = await confirmation.confirm(code.trim());
      await afterSignIn(cred.user);
    } catch (e: any) {
      setErr(e?.message ?? 'Invalid code');
    }
    setBusy(false);
  };

  const saveProfile = async () => {
    if (!pendingUid) return;
    const nm = name.trim() || 'You';
    const handle = username.trim().toLowerCase();
    // username: 3–20 chars, letters/numbers/underscore. Required so every account has a stable @handle.
    if (!/^[a-z0-9_]{3,20}$/.test(handle)) {
      setErr('Pick a username: 3–20 letters, numbers, or _'); return;
    }
    setErr(''); setBusy(true);
    try {
      const idxRef = doc(db, 'usernameIndex', handle);
      const existing = await getDoc(idxRef);
      if (existing.exists() && existing.get('uid') !== pendingUid) {
        setErr('That username is taken — try another'); setBusy(false); return;
      }
      // claim the handle first; rules deny if someone else already owns it (enforces uniqueness)
      await setDoc(idxRef, { uid: pendingUid }, { merge: true });

      // merge: don't clobber an existing doc's status on re-onboarding. NOTE: phone is NOT stored on
      // the (openly-readable) user doc — it goes only into the function-only phoneIndex below.
      await setDoc(doc(db, 'users', pendingUid), {
        name: nm, username: handle, initials: deriveInitials(nm), avatarColor,
        status: 'busy', freeUntil: null, shareLocationWith: [],
      }, { merge: true });
      // register the verified number for friend-by-phone lookup (rules require it match your auth
      // token's phone_number, so you can only claim a number you actually verified).
      if (pendingPhone) await setDoc(doc(db, 'phoneIndex', pendingPhone), { uid: pendingUid }, { merge: true }).catch(() => {});
      // profile saved → friend-finding step (the network-effect lever) before entering the app
      setStep('contacts');
    } catch (e: any) {
      setErr(e?.code === 'permission-denied' ? 'That username is taken — try another' : (e?.message ?? 'Could not save profile'));
    }
    setBusy(false);
  };

  // ---- contacts onboarding handlers ----
  const scanContacts = async () => {
    setCxBusy(true); setCxMsg('');
    const r = await findContactsOnPling();
    setCxBusy(false); setCxScanned(true);
    if (!r.ok) {
      setCxMsg(r.reason === 'denied' ? 'Allow contacts access to find friends here.'
        : r.reason === 'empty' ? 'No phone numbers found in your contacts.'
        : "Couldn't check contacts — try again.");
      return;
    }
    setCxMatches(r.matches);
    setCxInvitable(r.invitable.slice(0, 12)); // cap the invite list so the screen stays scannable
    if (!r.matches.length) setCxMsg(`Scanned ${r.scanned} — none are on Pling yet. Invite a few below!`);
  };
  const addOneContact = async (m: ContactMatch) => {
    if (!pendingUid || cxAdded.has(m.uid)) return;
    setCxAdded((s) => new Set(s).add(m.uid)); // optimistic
    const r = await addFriendByPhone(pendingUid, m.phone);
    if (!r.ok) setCxAdded((s) => { const n = new Set(s); n.delete(m.uid); return n; }); // roll back
  };
  const addAllContacts = async () => { for (const m of cxMatches) await addOneContact(m); };
  const finishOnboarding = () => router.replace('/(tabs)');

  // Mock mode never initializes Firebase, so the verifier has no app to bind to.
  // This screen is only reached when USE_FIREBASE=true; guard so it can't crash if navigated to.
  if (!USE_FIREBASE) {
    return (
      <SafeAreaView style={st.screen}>
        <View style={st.body}>
          <Text style={[st.brand, { color: theme.accent }]}>Pling!</Text>
          <Text style={st.sub}>Running on demo data. Set USE_FIREBASE = true (lib/config.ts) and finish FIREBASE_SETUP.md to enable phone sign-in.</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ---------- Profile onboarding step ----------
  if (step === 'profile') {
    return (
      <SafeAreaView style={st.screen}>
        <ScrollView contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
          <Text style={[st.brand, { color: theme.accent }]}>Create your profile</Text>
          <Text style={st.sub}>This is how your circle sees you.</Text>

          <LinearGradient colors={gradForColor(avatarColor)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.preview}>
            <Text style={st.previewTxt}>{deriveInitials(name)}</Text>
          </LinearGradient>

          <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={colors.textGray} style={st.input} autoFocus />
          <View style={st.handleWrap}>
            <Text style={st.handleAt}>@</Text>
            <TextInput
              value={username}
              onChangeText={(v) => setUsername(v.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())}
              placeholder="username" placeholderTextColor={colors.textGray}
              autoCapitalize="none" autoCorrect={false} maxLength={20} style={st.handleInput}
            />
          </View>

          <Text style={st.swatchLabel}>Avatar color</Text>
          <View style={st.swatchRow}>
            {AVATAR_KEYS.map((k) => (
              <Pressable key={k} onPress={() => setAvatarColor(k)} style={[st.swatchWrap, avatarColor === k && [st.swatchWrapOn, { borderColor: theme.accent }]]}>
                <LinearGradient colors={gradForColor(k)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.swatch} />
              </Pressable>
            ))}
          </View>

          {!!err && <Text style={st.err}>{err}</Text>}
          <Pressable style={[st.btn, { backgroundColor: theme.accent }, busy && st.btnBusy]} disabled={busy} onPress={saveProfile}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={st.btnTxt}>Save & continue</Text>}
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ---------- Contacts onboarding step ----------
  if (step === 'contacts') {
    return (
      <SafeAreaView style={st.screen}>
        <ScrollView contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
          <Text style={[st.brand, { color: theme.accent }]}>Find your friends</Text>
          <Text style={st.sub}>Pling is better with your circle. We&apos;ll check which contacts are already here — your address book never leaves your phone.</Text>

          {!cxScanned ? (
            <>
              <Pressable style={[st.btn, { backgroundColor: theme.accent }, cxBusy && st.btnBusy]} disabled={cxBusy} onPress={scanContacts}>
                {cxBusy ? <ActivityIndicator color="#fff" /> : <Text style={st.btnTxt}>Sync contacts</Text>}
              </Pressable>
              <Pressable onPress={finishOnboarding}><Text style={[st.switch, { color: theme.accent }]}>Skip for now</Text></Pressable>
            </>
          ) : (
            <>
              {!!cxMsg && <Text style={st.note}>{cxMsg}</Text>}

              {cxMatches.length > 0 && (
                <>
                  <View style={st.cxHead}>
                    <Text style={st.cxHeadTxt}>On Pling · {cxMatches.length}</Text>
                    <Pressable onPress={addAllContacts}><Text style={[st.cxAddAll, { color: theme.accent }]}>Add all</Text></Pressable>
                  </View>
                  {cxMatches.map((m) => {
                    const added = cxAdded.has(m.uid);
                    return (
                      <View key={m.uid} style={st.cxRow}>
                        <Text style={st.cxName} numberOfLines={1}>{m.name}</Text>
                        <Pressable style={[st.cxBtn, { backgroundColor: added ? '#eadfe6' : theme.accent }]} disabled={added} onPress={() => addOneContact(m)}>
                          <Text style={[st.cxBtnTxt, { color: added ? colors.textGray : '#fff' }]}>{added ? 'Added' : 'Add'}</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </>
              )}

              {cxInvitable.length > 0 && (
                <>
                  <Text style={[st.cxHeadTxt, { marginTop: 16 }]}>Invite to Pling</Text>
                  {cxInvitable.map((c) => (
                    <View key={c.phone} style={st.cxRow}>
                      <Text style={st.cxName} numberOfLines={1}>{c.name}</Text>
                      <Pressable style={[st.cxBtn, st.cxInviteBtn, { borderColor: theme.accent }]} onPress={() => sendInviteText(c.phone)}>
                        <Text style={[st.cxBtnTxt, { color: theme.accent }]}>Invite</Text>
                      </Pressable>
                    </View>
                  ))}
                </>
              )}

              <Pressable style={[st.btn, { backgroundColor: theme.accent }]} onPress={finishOnboarding}>
                <Text style={st.btnTxt}>{cxAdded.size > 0 ? `Continue with ${cxAdded.size} friend${cxAdded.size === 1 ? '' : 's'}` : 'Continue'}</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ---------- Sign-in step ----------
  return (
    <SafeAreaView style={st.screen}>
      <View style={st.body}>
        <Text style={[st.brand, { color: theme.accent }]}>Pling!</Text>
        <Text style={st.sub}>Sign in with your phone to keep up with your circle</Text>

        {!confirmation ? (
          <TextInput value={phone} onChangeText={setPhone} placeholder="Phone number" placeholderTextColor={colors.textGray} keyboardType="phone-pad" style={st.input} autoFocus />
        ) : (
          <TextInput value={code} onChangeText={setCode} placeholder="6-digit code" placeholderTextColor={colors.textGray} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp" style={st.input} autoFocus />
        )}
        {!!err && <Text style={st.err}>{err}</Text>}
        <Pressable style={[st.btn, { backgroundColor: theme.accent }, busy && st.btnBusy]} disabled={busy} onPress={confirmation ? verifyCode : sendCode}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={st.btnTxt}>{confirmation ? 'Verify' : 'Send code'}</Text>}
        </Pressable>
        {confirmation && (
          <Pressable onPress={() => { setConfirmation(null); setCode(''); setErr(''); }}>
            <Text style={[st.switch, { color: theme.accent }]}>Change number</Text>
          </Pressable>
        )}
        <Text style={st.note}>We&apos;ll text you a 6-digit code. Standard rates may apply.</Text>
      </View>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  body: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 28, gap: 12 },
  brand: { fontSize: 40, fontWeight: '800', color: colors.accent, textAlign: 'center' },
  sub: { fontSize: 15, color: colors.textGray, textAlign: 'center', marginBottom: 12 },
  seg: { flexDirection: 'row', backgroundColor: '#f1e7ec', borderRadius: 13, padding: 3, gap: 3, alignSelf: 'center', marginBottom: 4 },
  segBtn: { paddingVertical: 7, paddingHorizontal: 26, borderRadius: 10 },
  segBtnOn: { backgroundColor: '#fff' },
  segTxt: { fontSize: 13.5, fontWeight: '700', color: colors.textGray },
  segTxtOn: { color: colors.accent },
  input: { backgroundColor: '#fff', borderRadius: 14, padding: 15, fontSize: 15, color: colors.textDark },
  captcha: { alignItems: 'center', minHeight: 78, justifyContent: 'center' },
  handleWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 15 },
  handleAt: { fontSize: 15, color: colors.textGray, fontWeight: '700', marginRight: 2 },
  handleInput: { flex: 1, paddingVertical: 15, fontSize: 15, color: colors.textDark },
  err: { color: '#ff3b30', fontSize: 13, textAlign: 'center' },
  btn: { backgroundColor: colors.accent, borderRadius: 16, padding: 16, alignItems: 'center', marginTop: 6, minHeight: 54, justifyContent: 'center' },
  btnBusy: { opacity: 0.7 },
  btnTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  switch: { color: colors.accent, textAlign: 'center', fontWeight: '600', marginTop: 8 },
  note: { color: colors.textGray, fontSize: 12, textAlign: 'center', marginTop: 8 },
  // profile step
  preview: { width: 92, height: 92, borderRadius: 46, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  previewTxt: { color: '#fff', fontWeight: '800', fontSize: 32 },
  swatchLabel: { fontSize: 13, fontWeight: '700', color: colors.textGray, marginTop: 6 },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' },
  swatchWrap: { padding: 3, borderRadius: 24, borderWidth: 2, borderColor: 'transparent' },
  swatchWrapOn: { borderColor: colors.accent },
  swatch: { width: 38, height: 38, borderRadius: 19 },
  // contacts step
  cxHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, marginBottom: 2 },
  cxHeadTxt: { fontSize: 13, fontWeight: '800', color: colors.textGray, letterSpacing: 0.2 },
  cxAddAll: { fontSize: 13.5, fontWeight: '700' },
  cxRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 13, paddingVertical: 11, paddingHorizontal: 14, columnGap: 10 },
  cxName: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.textDark },
  cxBtn: { borderRadius: 11, paddingVertical: 7, paddingHorizontal: 16, minWidth: 64, alignItems: 'center' },
  cxInviteBtn: { backgroundColor: 'transparent', borderWidth: 1.5 },
  cxBtnTxt: { fontSize: 13.5, fontWeight: '700' },
});
