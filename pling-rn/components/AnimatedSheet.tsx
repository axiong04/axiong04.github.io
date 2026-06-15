import { ReactNode, useEffect, useState } from 'react';
import { KeyboardAvoidingView, LayoutChangeEvent, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { colors } from '@/theme/tokens';
import { SHEET, EASE, D } from '@/theme/easings';

type Variant = 'base' | 'chooser';
type Props = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  variant?: Variant;
  scroll?: boolean;
  /* Optional node pinned at the panel bottom, OUTSIDE the scrollable body
     (flex-shrink:0). Existing callers pass none — backward compatible. */
  footer?: ReactNode;
  /* Optional absolutely-positioned node in the panel (e.g. a corner button) — the
     consumer supplies its own absolute style. Doesn't scroll with the body. */
  overlay?: ReactNode;
  /* When closing, fade the panel out IN PLACE (quick opacity fade, no downward slide) — used when
     handing off to another sheet that slides up, so the only visible motion is the new sheet rising. */
  fadeOut?: boolean;
  /* Fires once the exit animation completes (panel fully gone) — lets a caller chain the next sheet
     with no timing race (guaranteed this Modal has unmounted). */
  onClosed?: () => void;
};

const FADE_MS = 200; // quick fade-out duration when fadeOut is set

/* Bottom sheet that reproduces the prototype EXACTLY:
   panel translateY(110%→0) over its own duration + bezier(0.32,0.72,0,1);
   scrim opacity 0→1 over a SEPARATE (shorter) duration. Rendered in a Modal so it
   covers the bottom tab bar, with animationType="none" (we drive the motion). */
export function AnimatedSheet({ visible, onClose, children, variant = 'base', scroll = true, footer, overlay, fadeOut, onClosed }: Props) {
  const cfg = variant === 'chooser'
    ? { bg: '#fff', topRadius: 28, sheetDur: D.sheetChooser, scrim: 'rgba(36, 27, 38,0.4)', scrimDur: D.backdropChooser, padBottom: 22, padTop: 4, maxH: '90%' as const }
    : { bg: colors.appBg, topRadius: 32, sheetDur: D.sheetBase, scrim: 'rgba(36, 27, 38,0.42)', scrimDur: D.scrimBase, padBottom: 30, padTop: 8, maxH: '90%' as const };

  const [mounted, setMounted] = useState(visible);
  const p = useSharedValue(0);       // panel progress 0→1
  const sp = useSharedValue(0);      // scrim progress 0→1
  const h = useSharedValue(900);     // measured panel height (110% offset)
  const dragY = useSharedValue(0);   // finger drag offset (down only)
  const exitFade = useSharedValue(0); // 1 = this close is a fade-out (no downward slide)

  useEffect(() => {
    if (visible) {
      setMounted(true);
      dragY.value = 0;
      exitFade.value = 0;
      sp.value = withTiming(1, { duration: cfg.scrimDur, easing: EASE });
      p.value = withTiming(1, { duration: cfg.sheetDur, easing: SHEET });
    } else if (mounted) {
      exitFade.value = fadeOut ? 1 : 0;
      sp.value = withTiming(0, { duration: fadeOut ? FADE_MS : cfg.scrimDur, easing: EASE });
      p.value = withTiming(0, { duration: fadeOut ? FADE_MS : cfg.sheetDur, easing: fadeOut ? EASE : SHEET }, (fin) => {
        if (fin) { runOnJS(setMounted)(false); if (onClosed) runOnJS(onClosed)(); }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const dismiss = () => onClose();

  const pan = Gesture.Pan()
    .activeOffsetY(10)           // only activate on clear downward intent
    .onUpdate((e) => {
      dragY.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY > 80 || e.velocityY > 800) {
        runOnJS(dismiss)();
      } else {
        dragY.value = withTiming(0, { duration: 250, easing: SHEET });
      }
    });

  const scrimStyle = useAnimatedStyle(() => ({ opacity: sp.value }));
  const panelStyle = useAnimatedStyle(() =>
    exitFade.value === 1
      // fade-out: stay put, just fade (the next sheet provides the upward motion)
      ? { transform: [{ translateY: dragY.value }], opacity: p.value }
      : { transform: [{ translateY: (1 - p.value) * h.value * 1.1 + dragY.value }], opacity: 1 },
  );

  const onLayout = (e: LayoutChangeEvent) => { h.value = e.nativeEvent.layout.height; };

  if (!mounted) return null;
  const Body = scroll ? ScrollView : View;

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <AnimatedPressable style={[st.scrim, { backgroundColor: cfg.scrim }, scrimStyle]} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={st.kav}
        pointerEvents="box-none"
      >
        <GestureDetector gesture={pan}>
          <Animated.View
            onLayout={onLayout}
            style={[
              st.panel,
              { backgroundColor: cfg.bg, borderTopLeftRadius: cfg.topRadius, borderTopRightRadius: cfg.topRadius, paddingTop: cfg.padTop, paddingBottom: cfg.padBottom, maxHeight: cfg.maxH },
              panelStyle,
            ]}
          >
            <View style={st.handle} />
            <Body style={st.body} {...(scroll ? { showsVerticalScrollIndicator: false } : {})}>
              {children}
            </Body>
            {footer != null && <View style={st.footer}>{footer}</View>}
            {overlay}
          </Animated.View>
        </GestureDetector>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const st = StyleSheet.create({
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  kav: { flex: 1, justifyContent: 'flex-end' },
  panel: { paddingHorizontal: 22, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 50, shadowOffset: { width: 0, height: -20 }, elevation: 24 },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: '#ddd1d8', alignSelf: 'center', marginTop: 8, marginBottom: 16 },
  body: { flexGrow: 0, flexShrink: 1 },     // scrollable area shrinks so footer can pin
  footer: { flexShrink: 0 },                 // pinned at panel bottom
});
