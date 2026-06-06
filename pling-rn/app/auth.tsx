import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { router } from 'expo-router';
import { auth, db } from '@/lib/firebase';
import { colors } from '@/theme/tokens';

/* Minimal email sign-in for the functionality phase. Swap to phone auth before
   launch (expo-firebase-recaptcha; watch the 10k/mo SMS cap). On first sign-up
   we create the user's Firestore doc. */
export default function Auth() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');

  const submit = async () => {
    setErr('');
    try {
      if (mode === 'up') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), pw);
        const initials = name.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
        await setDoc(doc(db, 'users', cred.user.uid), {
          name: name.trim() || 'You', phone: '', initials: initials || 'ME',
          status: 'busy', freeUntil: null, location: null, shareLocationWith: [],
        });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), pw);
      }
      router.replace('/(tabs)');
    } catch (e: any) {
      setErr(e?.message ?? 'Something went wrong');
    }
  };

  return (
    <SafeAreaView style={st.screen}>
      <View style={st.body}>
        <Text style={st.brand}>Pling!</Text>
        <Text style={st.sub}>{mode === 'in' ? 'Welcome back' : 'Create your account'}</Text>
        {mode === 'up' && <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={colors.textGray} style={st.input} />}
        <TextInput value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={colors.textGray} autoCapitalize="none" keyboardType="email-address" style={st.input} />
        <TextInput value={pw} onChangeText={setPw} placeholder="Password" placeholderTextColor={colors.textGray} secureTextEntry style={st.input} />
        {!!err && <Text style={st.err}>{err}</Text>}
        <Pressable style={st.btn} onPress={submit}><Text style={st.btnTxt}>{mode === 'in' ? 'Sign in' : 'Sign up'}</Text></Pressable>
        <Pressable onPress={() => setMode((m) => (m === 'in' ? 'up' : 'in'))}>
          <Text style={st.switch}>{mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  body: { flex: 1, justifyContent: 'center', paddingHorizontal: 28, gap: 12 },
  brand: { fontSize: 40, fontWeight: '800', color: colors.accent, textAlign: 'center' },
  sub: { fontSize: 15, color: colors.textGray, textAlign: 'center', marginBottom: 12 },
  input: { backgroundColor: '#fff', borderRadius: 14, padding: 15, fontSize: 15, color: colors.textDark },
  err: { color: '#ff3b30', fontSize: 13, textAlign: 'center' },
  btn: { backgroundColor: colors.accent, borderRadius: 16, padding: 16, alignItems: 'center', marginTop: 6 },
  btnTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  switch: { color: colors.accent, textAlign: 'center', fontWeight: '600', marginTop: 8 },
});
