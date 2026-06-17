import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image'; // memory + disk cache, keyed by URL → a PFP loads once, then instant
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradForColor } from '@/theme/tokens';

/* ---------- Avatar ---------- */
/* Initials avatar over a gradient. `color` picks the palette (theme/tokens AVATAR_GRADIENTS);
   `uri` (a picked photo) overrides the gradient+initials placeholder. */
export function Avatar({ initials, size = 44, uri, color }: { initials: string; size?: number; uri?: string | null; color?: string }) {
  if (uri) return <Image source={uri} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" cachePolicy="memory-disk" transition={120} />;
  return (
    <LinearGradient colors={gradForColor(color)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.34 }}>{initials}</Text>
    </LinearGradient>
  );
}

/* ---------- Overlapping face stack ---------- */
/* Row of overlapping avatars (photo when present, else initials gradient) + a "+N" overflow chip.
   Each face gets a white ring so the overlap reads cleanly. */
export function FaceStack({ faces, max = 5, size = 30, overlap = 8 }: {
  faces: { i: string; uri?: string; color?: string }[];
  max?: number; size?: number; overlap?: number;
}) {
  const shown = faces.slice(0, max);
  const more = faces.length - shown.length;
  return (
    <View style={{ flexDirection: 'row' }}>
      {shown.map((f, k) => (
        <View key={k} style={{ marginLeft: k > 0 ? -overlap : 0, borderRadius: size / 2, borderWidth: 2, borderColor: '#fff', backgroundColor: '#fff' }}>
          <Avatar initials={f.i} size={size} color={f.color} uri={f.uri} />
        </View>
      ))}
      {more > 0 && (
        <View style={{ marginLeft: -overlap, width: size, height: size, borderRadius: size / 2, backgroundColor: '#ece2e8', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' }}>
          <Text style={{ color: colors.textGray, fontWeight: '700', fontSize: size * 0.32 }}>+{more}</Text>
        </View>
      )}
    </View>
  );
}

/* ---------- Status dot ---------- */
export function Dot({ status, size = 13 }: { status: string; size?: number }) {
  const c = status === 'free' ? colors.free : status === 'busy' ? colors.busy : colors.offline;
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c }} />;
}

/* ---------- Empty state ---------- */
/* Friendly placeholder for an empty list (no friends, no circles, …). The CTA copy points at the
   control already on screen (the add bar / create button), so no extra button is needed. */
export function EmptyState({ emoji, title, sub }: { emoji: string; title: string; sub: string }) {
  return (
    <View style={es.wrap}>
      <Text style={es.emoji}>{emoji}</Text>
      <Text style={es.title}>{title}</Text>
      <Text style={es.sub}>{sub}</Text>
    </View>
  );
}
const es = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 34, paddingHorizontal: 30 },
  emoji: { fontSize: 40, marginBottom: 12 },
  title: { fontSize: 17, fontWeight: '800', color: colors.textDark, letterSpacing: -0.3, marginBottom: 5 },
  sub: { fontSize: 13.5, color: colors.textGray, textAlign: 'center', lineHeight: 19 },
});
