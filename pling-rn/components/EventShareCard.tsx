import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import QRCodeStyled from 'react-native-qrcode-styled';
import { Avatar } from '@/components/ui';
import type { DiscoverPost } from '@/lib/types';

/* Branded, shareable event card rendered OFF-SCREEN and snapshotted to a PNG (react-native-view-shot
   on native, html2canvas on web) for the share sheet — see PostCard.share() in app/(tabs)/discover.tsx.
   This is NOT the live feed card; it's a fixed-width (FRAME_W) social-share graphic that always looks
   the same regardless of device. Layout mirrors the design mock exactly:
     faint-pink frame → white event card (header · banner · description · interested) → pink footer
     with the gradient "Pling!" wordmark + tagline on the left and a scannable deep-link QR on the right.

   The wordmark gradient and the QR are both drawn with react-native-svg (NOT a CSS mask) so they survive
   the html2canvas web snapshot, which can't rasterize CSS masks. */

const FRAME_W = 408;            // fixed canvas width — share images are device-independent
const PINK_FRAME = '#FCE4EF';   // faint pink frame + footer
const PINK_TEXT = '#D4537E';    // "+N interested" / category badge text
const PLING_GRAD = ['#E8409A', '#B06EE0'] as const; // wordmark gradient (pink → purple)
const BANNER_GRAD = ['#F97316', '#C084FC', '#818CF8'] as const; // fallback banner when no image
const QR_SIZE = 60;

/** Public deep link encoded in the QR (web fallback resolves to the event). */
export function eventShareUrl(postId: string): string {
  return `https://pling.social/e/${postId}`;
}

export function EventShareCard({ post, whenLabel, distLabel, interestedCount }: {
  post: DiscoverPost;
  /** preformatted event time, e.g. "Fri 9pm" */
  whenLabel: string;
  /** preformatted distance, e.g. "0.2 mi" or "" when unknown */
  distLabel: string;
  interestedCount: number;
}) {
  const sub = [distLabel, whenLabel].filter(Boolean).join(' · ');
  return (
    <View style={st.frame}>
      {/* ---- white event card ---- */}
      <View style={st.card}>
        <View style={st.headRow}>
          <Avatar initials={post.authorInitials} color={post.authorColor} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={st.org} numberOfLines={1}>{post.authorName}</Text>
            {!!sub && <Text style={st.meta} numberOfLines={1}>{sub}</Text>}
            {!!post.place && <Text style={st.meta} numberOfLines={1}>📍 {post.place} ↗</Text>}
          </View>
          <View style={st.badge}><Text style={st.badgeTxt}>{post.category || 'Other'}</Text></View>
        </View>

        {post.imageUrl ? (
          <Image source={{ uri: post.imageUrl }} style={st.banner} />
        ) : (
          <LinearGradient colors={BANNER_GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.banner}>
            <Text style={st.bannerTitle} numberOfLines={2}>{post.textContent}</Text>
          </LinearGradient>
        )}

        <Text style={st.desc} numberOfLines={2}>{post.textContent}</Text>
        {interestedCount > 0 && (
          <Text style={st.interested}>+{interestedCount} interested</Text>
        )}
      </View>

      {/* ---- pink footer ---- */}
      <View style={st.footer}>
        <View style={{ flex: 1 }}>
          {/* gradient wordmark via SVG so it survives both native and html2canvas web snapshots */}
          <Svg width={146} height={40}>
            <Defs>
              <SvgLinearGradient id="plingGrad" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={PLING_GRAD[0]} />
                <Stop offset="1" stopColor={PLING_GRAD[1]} />
              </SvgLinearGradient>
            </Defs>
            <SvgText x={0} y={33} fontSize={37} fontWeight="900" fill="url(#plingGrad)" letterSpacing={-1}>Pling!</SvgText>
          </Svg>
          <Text style={st.tagline}>See more &amp; join your friends →</Text>
          <Text style={st.domain}>pling.social</Text>
        </View>
        <View style={st.qrBox}>
          <QRCodeStyled
            data={eventShareUrl(post.postId)}
            size={QR_SIZE}
            color="#222"
            pieceBorderRadius={3}            // rounded data modules ("dots"), each piece independent
            outerEyesOptions={{ borderRadius: 8, color: '#222' }}
            innerEyesOptions={{ borderRadius: 4, color: '#222' }}
          />
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  frame: { width: FRAME_W, backgroundColor: PINK_FRAME, borderRadius: 24, padding: 14 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 14 },

  headRow: { flexDirection: 'row', alignItems: 'center', columnGap: 12 },
  org: { fontSize: 15, fontWeight: '700', color: '#111' },
  meta: { fontSize: 12, color: '#888', marginTop: 2 },
  badge: { backgroundColor: '#FDE8F0', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5 },
  badgeTxt: { fontSize: 12, fontWeight: '600', color: PINK_TEXT },

  banner: { width: '100%', height: 180, borderRadius: 14, marginTop: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: 16 },
  bannerTitle: { color: '#fff', fontSize: 22, fontWeight: '900', textAlign: 'center', letterSpacing: 1 },

  desc: { fontSize: 14, color: '#111', marginTop: 14, lineHeight: 19 },
  interested: { fontSize: 13, fontWeight: '600', color: PINK_TEXT, marginTop: 8 },

  // compact footer — Pling! stays big, supporting text + QR scaled down, balanced margins
  footer: { flexDirection: 'row', alignItems: 'center', columnGap: 12, paddingTop: 12, paddingHorizontal: 14, paddingBottom: 4 },
  tagline: { fontSize: 13, fontWeight: '500', color: '#C9568A', marginTop: 2 },
  domain: { fontSize: 11.5, color: '#D687AC', marginTop: 3 },
  qrBox: { width: 76, height: 76, borderRadius: 11, backgroundColor: '#fff', borderWidth: 1, borderColor: '#F4C6DC', alignItems: 'center', justifyContent: 'center' },
});
