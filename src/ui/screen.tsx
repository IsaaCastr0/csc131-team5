import { BlurView } from 'expo-blur';
import { useIsFocused } from 'expo-router';
import { ReactNode, useEffect } from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { Extrapolation, interpolate, scrollTo, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { makeStyles, useColors } from './appearance';
import { useFrame } from './frame';
import { T } from './kit';
import { SPRING } from './motion';

/** Top padding every tab screen uses, so titles line up across tabs. */
export function useTopPad() {
  const frame = useFrame();
  return frame.insets.top + (frame.mode === 'web' ? 84 : 12);
}

/** Bottom padding that clears the floating pill tab bar. */
export function useBottomPad() {
  const frame = useFrame();
  return frame.mode === 'web' ? 60 : frame.insets.bottom + 110;
}

/** The big tab title ("Home", "Activity"...) with an optional small line under it and something on the right. */
export function ScreenHeader({ title, sub, right, style }: { title: string; sub?: string; right?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[styles.head, style]}>
      <View style={{ flex: 1 }}>
        {sub ? <T style={styles.sub}>{sub}</T> : null}
        <T style={styles.title} accessibilityRole="header">
          {title}
        </T>
      </View>
      {right}
    </View>
  );
}

/** Scroll offset where the small glass bar is fully in. */
const BAR_AT = 72;

/**
 * A scrolling tab page with the shared header and paddings.
 * Motion: the page glides in each time its tab is picked; the big title stretches when you pull down,
 * fades as you scroll, and a small glass bar with the title takes over at the top (like iOS large titles).
 */
export function TabPage({ title, sub, right, children, contentStyle, barTitle }: { title: string; sub?: string; right?: ReactNode; children: ReactNode; contentStyle?: StyleProp<ViewStyle>; /** short title for the glass bar, when the big one is a sentence */ barTitle?: string }) {
  const C = useColors();
  const styles = useStyles();
  const frame = useFrame();
  const top = useTopPad();
  const bottom = useBottomPad();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const web = frame.mode === 'web';

  const y = useSharedValue(0);
  const ref = useAnimatedRef<Animated.ScrollView>();
  // Like iOS large titles: never rest half-faded. Settle fully open or fully tucked into the bar.
  const settle = (at: number) => {
    'worklet';
    if (at > 0 && at < BAR_AT) scrollTo(ref, 0, at < BAR_AT / 2 ? 0 : BAR_AT, true);
  };
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      y.value = e.contentOffset.y;
    },
    onEndDrag: (e) => {
      if (Math.abs(e.velocity?.y ?? 0) < 0.05) settle(e.contentOffset.y);
    },
    onMomentumEnd: (e) => settle(e.contentOffset.y),
  });

  const enter = useSharedValue(1);
  useEffect(() => {
    if (!focused || reduced) return;
    enter.value = 0;
    enter.value = withSpring(1, SPRING.slide);
  }, [focused, reduced, enter]);

  const pageSt = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * enter.value, transform: [{ translateY: (1 - enter.value) * 12 }] }));
  const titleSt = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [0, 56], [1, 0], Extrapolation.CLAMP),
    transform: reduced ? [] : [{ scale: interpolate(y.value, [-120, 0], [1.1, 1], Extrapolation.CLAMP) }],
  }));
  const barSt = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [40, BAR_AT], [0, 1], Extrapolation.CLAMP) }));
  const barTextSt = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(y.value, [40, BAR_AT], [6, 0], Extrapolation.CLAMP) }] }));

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Animated.ScrollView
        ref={ref}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
        contentContainerStyle={[{ paddingTop: top, paddingBottom: bottom, paddingHorizontal: 16, alignItems: 'center' }, contentStyle]}
        showsVerticalScrollIndicator={false}>
        <Animated.View style={[{ width: '100%', maxWidth: 560, gap: 12 }, pageSt]}>
          <Animated.View style={[{ transformOrigin: 'left bottom' }, titleSt]}>
            <ScreenHeader title={title} sub={sub} right={right} />
          </Animated.View>
          {children}
        </Animated.View>
      </Animated.ScrollView>
      {!web && (
        <Animated.View pointerEvents="none" style={[styles.bar, { height: frame.insets.top + 44 }, barSt]}>
          {Platform.OS === 'ios' && <BlurView intensity={50} tint={C.blur} style={StyleSheet.absoluteFill} />}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: Platform.OS === 'ios' ? C.bar : C.bg }]} />
          <Animated.View style={[{ paddingTop: frame.insets.top, height: frame.insets.top + 44, alignItems: 'center', justifyContent: 'center' }, barTextSt]}>
            <T style={styles.barTitle} numberOfLines={1}>
              {barTitle ?? title}
            </T>
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

const useStyles = makeStyles((C) => ({
  head: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginBottom: 6, paddingHorizontal: 4 },
  sub: { color: C.grey, fontSize: 15, marginBottom: 2 },
  title: { color: C.ink, fontSize: 36, fontWeight: '800', letterSpacing: -1.2 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  barTitle: { color: C.ink, fontSize: 17, fontWeight: '700', paddingHorizontal: 60 },
}));
