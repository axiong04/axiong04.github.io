import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { colors } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

/* Custom frosted bottom nav — exact port of .nav (00-foundation §7).
   92px panel + safe-area inset, rgba(255,255,255,0.92) over a blur(20px) backdrop,
   1px top hairline, space-around. Each item: 24×24 SVG icon (active strokeWidth 2.2 vs 2),
   10.5/600 label (#71636c inactive → #e1457e active), 5px accent nav-dot when active. */

const INACTIVE = colors.textGray; // #71636c

/* SVG glyphs, 24×24 viewBox, fill none, stroke=currentColor, round caps/joins. */
function NavIcon({ name, color, sw }: { name: string; color: string; sw: number }) {
  const common = { stroke: color, strokeWidth: sw, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      {name === 'index' && <Path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V9.5z" {...common} />}
      {name === 'groups' && (
        <>
          <Rect x={3} y={3} width={8} height={8} rx={2.2} {...common} />
          <Rect x={13} y={3} width={8} height={8} rx={2.2} {...common} />
          <Rect x={3} y={13} width={8} height={8} rx={2.2} {...common} />
          <Rect x={13} y={13} width={8} height={8} rx={2.2} {...common} />
        </>
      )}
      {name === 'plans' && (
        <>
          <Rect x={3} y={4.5} width={18} height={16} rx={2.5} {...common} />
          <Path d="M3 9h18" {...common} />
          <Path d="M8 2.5v4M16 2.5v4" {...common} />
        </>
      )}
      {name === 'friends' && (
        <>
          <Circle cx={9} cy={8} r={3.2} {...common} />
          <Path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" {...common} />
          <Path d="M16.5 5.2a3 3 0 0 1 0 5.6M19 19.5c0-2.5-1.3-4.3-3.2-5" {...common} />
        </>
      )}
    </Svg>
  );
}

export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  return (
    <View style={[st.nav, { paddingBottom: Math.max(insets.bottom - 8, 6) }]}>
      <BlurView intensity={20} tint="light" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, st.tint]} />
      <View style={[StyleSheet.absoluteFill, st.hairline]} pointerEvents="none" />
      <View style={st.row}>
        {state.routes.map((route, i) => {
          const { options } = descriptors[route.key];
          const label = (options.title ?? route.name) as string;
          const active = state.index === i;
          const color = active ? theme.accent : INACTIVE;
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!active && !event.defaultPrevented) navigation.navigate(route.name);
          };
          return (
            <Pressable key={route.key} style={st.item} onPress={onPress} accessibilityRole="button" accessibilityState={active ? { selected: true } : {}}>
              <NavIcon name={route.name} color={color} sw={active ? 2.2 : 2} />
              <Text style={[st.label, { color }]}>{label}</Text>
              <View style={[st.dot, active && { backgroundColor: theme.accent }]} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  // minHeight (not fixed height): tighter bottom slack; still grows for large safe-insets so
  // the items never clip.
  nav: { position: 'absolute', left: 0, right: 0, bottom: 0, minHeight: 80 },
  tint: { backgroundColor: 'rgba(255,255,255,0.92)' },
  hairline: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(0,0,0,0.04)' },
  row: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-start', paddingTop: 14, paddingHorizontal: 12 },
  item: { flex: 1, alignItems: 'center', rowGap: 5 },
  label: { fontSize: 10.5, fontWeight: '600' },
  dot: { width: 5, height: 5, borderRadius: 2.5, marginTop: 1, backgroundColor: 'transparent' },
});
