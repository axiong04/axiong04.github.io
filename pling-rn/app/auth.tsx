import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { FirebaseRecaptchaVerifierModal } from 'expo-firebase-recaptcha';
import {
  signInWithPhoneNumber, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  RecaptchaVerifier, onAuthStateChanged, type ConfirmationResult, type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { router } from 'expo-router';
import { auth, db, functions, firebaseConfig } from '@/lib/firebase';
import { httpsCallable } from 'firebase/functions';
import { USE_FIREBASE } from '@/lib/config';
import { colors, gradForColor, AVATAR_KEYS } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

/* Auth — PHONE/SMS first (the primary path). Email/password kept as a fallback toggle
   (CLAUDE.md allows email to defer SMS cost). Reached only when USE_FIREBASE=true & signed out.

   Flow: phone/email sign-in  ->  if the user has no profile yet, a "Set up profile" step
   (name + avatar color) writes users/{uid}  ->  /(tabs). Existing users skip straight in.

   Phone verifier:
   - Native (Expo Go / device): invisible reCAPTCHA via expo-firebase-recaptcha (modal).
   - Web (react-native-web): Firebase's DOM RecaptchaVerifier bound to #recaptcha-container.
     Web also needs the domain under console -> Auth -> Settings -> Authorized domains. */

const deriveInitials = (name: string) =>
  name.trim().split(/\s+/).map((p) => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'ME';

// normalize to E.164 (default US +1 if no country code) — must match lib/hooks/useFriends e164
const e164 = (p: string) => { const d = p.replace(/[^\d+]/g, ''); return d.startsWith('+') ? d : '+1' + d; };

export default function Auth() {
  const { theme } = useTheme();
  const recaptcha = useRef<FirebaseRecaptchaVerifierModal>(null);
  const webVerifier = useRef<RecaptchaVerifier | null>(null);

  const [step, setStep] = useState<'auth' | 'profile'>('auth');
  const [channel, setChannel] = useState<'phone' | 'email'>('phone'); // phone first
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // pending profile (between sign-in success and profile save)
  const [pendingUid, setPendingUid] = useState('');
  const [pendingPhone, setPendingPhone] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_KEYS[0]);

  // Native uses the modal ref; web lazily builds a DOM RecaptchaVerifier bound to a real <div>.
  const getVerifier = () => {
    if (Platform.OS === 'web') {
      if (!webVerifier.current) {
        webVerifier.current = new RecaptchaVerifier(auth, 'recaptcha-container', { size: 'invisible' });
      }
      return webVerifier.current;
    }
    return recaptcha.current as any; // implements ApplicationVerifier
  };

  // After any successful sign-in: route to tabs if the profile is complete, else onboarding.
  const afterSignIn = async (u: User, fallbackName = '') => {
    const snap = await getDoc(doc(db, 'users', u.uid));
    const data = snap.exists() ? (snap.data() as any) : null;
    if (data?.name && data?.avatarColor) { router.replace('/(tabs)'); return; }
    setPendingUid(u.uid);
    setPendingPhone(u.phoneNumber ?? (phone ? e164(phone) : ''));
    setName(data?.name || fallbackName || name);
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
      // Soft daily SMS cap — bails before sending if we've hit the day's signup ceiling (cost guard).
      await httpsCallable(functions, 'precheckSignup')();
      const conf = await signInWithPhoneNumber(auth, e164(phone), getVerifier());
      setConfirmation(conf);
    } catch (e: any) {
      setErr(e?.message ?? 'Could not send code');
      webVerifier.current = null; // let it rebuild on retry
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

  const submitEmail = async () => {
    setErr(''); setBusy(true);
    try {
      const cred = mode === 'up'
        ? await createUserWithEmailAndPassword(auth, email.trim(), pw)
        : await signInWithEmailAndPassword(auth, email.trim(), pw);
      await afterSignIn(cred.user, name);
    } catch (e: any) {
      setErr(e?.message ?? 'Something went wrong');
    }
    setBusy(false);
  };

  const saveProfile = async () => {
    if (!pendingUid) return;
    setErr(''); setBusy(true);
    try {
      const nm = name.trim() || 'You';
      // merge: don't clobber an existing doc's status on re-onboarding. NOTE: phone is NOT stored on
      // the (openly-readable) user doc — it goes only into the function-only phoneIndex below.
      await setDoc(doc(db, 'users', pendingUid), {
        name: nm, initials: deriveInitials(nm), avatarColor,
        status: 'busy', freeUntil: null, shareLocationWith: [],
      }, { merge: true });
      // register the verified number for friend-by-phone lookup (rules require it match your auth
      // token's phone_number, so you can only claim a number you actually verified).
      if (pendingPhone) await setDoc(doc(db, 'phoneIndex', pendingPhone), { uid: pendingUid }, { merge: true }).catch(() => {});
      router.replace('/(tabs)');
    } catch (e: any) {
      setErr(e?.message ?? 'Could not save profile');
    }
    setBusy(false);
  };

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
          <Text style={[st.brand, { color: theme.accent }]}>Set up your profile</Text>
          <Text style={st.sub}>This is how your circle sees you.</Text>

          <LinearGradient colors={gradForColor(avatarColor)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.preview}>
            <Text style={st.previewTxt}>{deriveInitials(name)}</Text>
          </LinearGradient>

          <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={colors.textGray} style={st.input} autoFocus />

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

  // ---------- Sign-in step ----------
  return (
    <SafeAreaView style={st.screen}>
      {Platform.OS === 'web'
        // DOM container the web RecaptchaVerifier mounts into (invisible).
        ? <View nativeID="recaptcha-container" />
        : <FirebaseRecaptchaVerifierModal ref={recaptcha} firebaseConfig={firebaseConfig} attemptInvisibleVerification />}
      <View style={st.body}>
        <Text style={[st.brand, { color: theme.accent }]}>Pling!</Text>
        <Text style={st.sub}>{mode === 'in' ? 'Sign in to keep up with your circle' : 'Create your account'}</Text>

        <View style={st.seg}>
          {(['phone', 'email'] as const).map((c) => (
            <Pressable key={c} style={[st.segBtn, channel === c && st.segBtnOn]} onPress={() => { setChannel(c); setErr(''); setConfirmation(null); }}>
              <Text style={[st.segTxt, channel === c && [st.segTxtOn, { color: theme.accent }]]}>{c === 'phone' ? 'Phone' : 'Email'}</Text>
            </Pressable>
          ))}
        </View>

        {channel === 'phone' ? (
          <>
            {!confirmation ? (
              <TextInput value={phone} onChangeText={setPhone} placeholder="Phone number" placeholderTextColor={colors.textGray} keyboardType="phone-pad" style={st.input} autoFocus />
            ) : (
              <TextInput value={code} onChangeText={setCode} placeholder="6-digit code" placeholderTextColor={colors.textGray} keyboardType="number-pad" style={st.input} autoFocus />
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
          </>
        ) : (
          <>
            {mode === 'up' && <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={colors.textGray} style={st.input} />}
            <TextInput value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={colors.textGray} autoCapitalize="none" keyboardType="email-address" style={st.input} />
            <TextInput value={pw} onChangeText={setPw} placeholder="Password" placeholderTextColor={colors.textGray} secureTextEntry style={st.input} />
            {!!err && <Text style={st.err}>{err}</Text>}
            <Pressable style={[st.btn, { backgroundColor: theme.accent }, busy && st.btnBusy]} disabled={busy} onPress={submitEmail}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={st.btnTxt}>{mode === 'in' ? 'Sign in' : 'Sign up'}</Text>}
            </Pressable>
            <Pressable onPress={() => setMode((m) => (m === 'in' ? 'up' : 'in'))}>
              <Text style={[st.switch, { color: theme.accent }]}>{mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}</Text>
            </Pressable>
          </>
        )}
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
});
