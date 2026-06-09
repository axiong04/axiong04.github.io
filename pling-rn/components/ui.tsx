import { Image, Text, View } from 'react-native';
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
