import { ReactNode } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextStyle, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradForColor } from '@/theme/tokens';

/* ---------- Avatar ---------- */
/* Initials avatar over a gradient. `color` picks the palette (theme/tokens AVATAR_GRADIENTS);
   `uri` (a picked photo) overrides the gradient+initials placeholder. */
export function Avatar({ initials, size = 44, uri, color }: { initials: string; size?: number; uri?: string | null; color?: string }) {
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  return (
    <LinearGradient colors={gradForColor(color)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.34 }}>{initials}</Text>
    </LinearGradient>
  );
}

/* ---------- Status dot ---------- */
export function Dot({ status, size = 13 }: { status: string; size?: number }) {
  const c = status === 'free' ? colors.free : status === 'busy' ? colors.busy : colors.offline;
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c }} />;
}

/* ---------- Section label ---------- */
export function SectionLabel({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.section, style]}>{children}</Text>;
}

/* ---------- Segmented control ---------- */
export function Segmented<T extends string>({ options, value, onChange }: {
  options: { key: T; label: string }[]; value: T; onChange: (k: T) => void;
}) {
  return (
    <View style={s.seg}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable key={o.key} onPress={() => onChange(o.key)} style={[s.segBtn, active && s.segBtnActive]}>
            <Text style={[s.segText, active && s.segTextActive]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- Bottom sheet (Modal slide) ---------- */
export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.backdrop} onPress={onClose} />
      <View style={s.sheet}>
        <View style={s.handle} />
        <ScrollView showsVerticalScrollIndicator={false}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  section: { fontSize: 13, fontWeight: '700', color: colors.textGray, letterSpacing: 0.3, marginTop: 22, marginBottom: 10, marginLeft: 2 },
  seg: { flexDirection: 'row', backgroundColor: '#e6e8f5', borderRadius: 13, padding: 3, gap: 3, alignSelf: 'center' },
  segBtn: { paddingVertical: 7, paddingHorizontal: 22, borderRadius: 10 },
  segBtnActive: { backgroundColor: '#fff', shadowColor: colors.accent, shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  segText: { fontSize: 13.5, fontWeight: '700', color: colors.textGray },
  segTextActive: { color: colors.accent },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,18,40,0.42)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '90%', backgroundColor: colors.appBg, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: 22, paddingBottom: 30, paddingTop: 8 },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: '#d3d6e6', alignSelf: 'center', marginVertical: 10 },
});
