import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, TSpan, Text as SvgText } from 'react-native-svg';
import { APP_NAME } from '@/theme/config';

// Browsers default SVG <text> to Times (serif). Match the app's system font on web; leave
// undefined on native (react-native-svg already defaults to the system font there) — same as
// every other RN <Text> in the app, which sets no fontFamily.
const SVG_FONT = Platform.OS === 'web'
  ? '-apple-system, system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
  : undefined;

/* Gradient app-name logo. CSS: linear-gradient(120deg, #e1457e, #a96cf0) clipped to text,
   font 30 / 800 / -0.5. The trailing "!" is solid #a96cf0 — the gradient's end color — so
   spanning the gradient across the word keeps it visually exact.

   react-native-svg (not MaskedView): masked-view doesn't apply the mask on react-native-web
   (renders the bare mask text), whereas SVG <Text fill="url(#grad)"> renders the same on web
   AND native. Width is a font-metric estimate (keeps the CLAUDE.md rename rule — scales with
   APP_NAME length); a hidden RN <Text> refines it via onLayout where that fires. */
const LABEL = `${APP_NAME}!`;
const FS = 36; // 30 * 1.2 — 20% larger
const H = 48; // room for the 'g' descender below the baseline at y=FS
const EST_W = Math.round(LABEL.length * FS * 0.62) + 18; // generous so the trailing '!' never clips

export function AppName() {
  const [measured, setMeasured] = useState(0);
  const w = measured || EST_W;
  return (
    <View style={{ height: H, justifyContent: 'center' }}>
      <Text style={st.measure} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>{LABEL}</Text>
      <Svg width={w + 16} height={H}>
        <Defs>
          {/* 120deg = 30deg below horizontal → y2 = tan(30deg)*w ≈ 0.577*w (was too shallow) */}
          <LinearGradient id="appNameGrad" x1="0" y1="0" x2={w} y2={w * 0.5774} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#e1457e" />
            <Stop offset="1" stopColor="#a96cf0" />
          </LinearGradient>
        </Defs>
        <SvgText x="0" y={FS} fontSize={FS} fontWeight="800" fontFamily={SVG_FONT} letterSpacing={-0.5} textAnchor="start">
          <TSpan fill="url(#appNameGrad)">{APP_NAME}</TSpan>
          <TSpan fill="#a96cf0">!</TSpan>
        </SvgText>
      </Svg>
    </View>
  );
}

const st = StyleSheet.create({
  measure: { position: 'absolute', opacity: 0, fontSize: FS, fontWeight: '800', letterSpacing: -0.5, color: '#000' },
});
