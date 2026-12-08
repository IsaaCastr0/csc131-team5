import { ReactNode, useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleProp, View, ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { makeStyles, useColors } from './appearance';
import { T, tap } from './kit';
import { SPRING } from './motion';

/** Pops in from 94% with a little overshoot. Use for cards, chips and marks that arrive together (stagger the delay). */
export function PopIn({ delay = 0, children, style, from = 0.94 }: { delay?: number; children: ReactNode; style?: StyleProp<ViewStyle>; from?: number }) {
  const reduced = useReducedMotion();
  const a = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    a.value = reduced ? withTiming(1, { duration: 160 }) : withDelay(delay, withSpring(1, SPRING.pop));
    return () => cancelAnimation(a);
  }, [a, delay, reduced]);
  const st = useAnimatedStyle(() => ({ opacity: Math.min(1, a.value * 1.6), transform: [{ scale: reduced ? 1 : from + (1 - from) * a.value }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** Gives one happy bounce every time `trigger` changes (a check landing, a pick, a new record). */
export function Bump({ trigger, children, style, amount = 0.14 }: { trigger: unknown; children: ReactNode; style?: StyleProp<ViewStyle>; amount?: number }) {
  const reduced = useReducedMotion();
  const s = useSharedValue(1);
  const [first, setFirst] = useState(true);
  useEffect(() => {
    if (first) {
      setFirst(false);
      return;
    }
    if (reduced) return;
    s.value = withSequence(withTiming(1 + amount, { duration: 110 }), withSpring(1, SPRING.joy));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** A slow, small breath for the one thing we want tapped (Start). */
export function Breathe({ children, style, on = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; on?: boolean }) {
  const reduced = useReducedMotion();
  const s = useSharedValue(1);
  useEffect(() => {
    if (reduced || !on) {
      s.value = withTiming(1, { duration: 200 });
      return;
    }
    s.value = withRepeat(withSequence(withTiming(1.035, { duration: 1300 }), withTiming(1, { duration: 1300 })), -1);
    return () => cancelAnimation(s);
  }, [on, reduced, s]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** A thin bar that springs to `value` (0..1). */
export function Progress({ value, height = 6, color, track, style, delay = 0 }: { value: number; height?: number; color?: string; track?: string; style?: StyleProp<ViewStyle>; delay?: number }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    const to = Math.max(0, Math.min(1, value));
    v.value = reduced ? to : withDelay(delay, withSpring(to, SPRING.slide));
  }, [value, reduced, v, delay]);
  const st = useAnimatedStyle(() => ({ width: `${v.value * 100}%` }));
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: track ?? C.fill, overflow: 'hidden' }, style]}>
      <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: color ?? C.ink }, st]} />
    </View>
  );
}

/** A segmented control whose ink pill slides to the picked option. */
export function Segmented<K extends string>({ options, value, onChange, style }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const C = useColors();
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o.key === value));
  const x = useSharedValue(0);
  const segW = w > 0 ? (w - 8) / options.length : 0;
  useEffect(() => {
    x.value = reduced ? idx * segW : withSpring(idx * segW, SPRING.slide);
  }, [idx, segW, reduced, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={[styles.seg, style]} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} accessibilityRole="tablist">
      {segW > 0 && <Animated.View style={[styles.segPill, { width: segW }, pill]} />}
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => {
              if (!on) {
                tap();
                onChange(o.key);
              }
            }}
            style={styles.segBtn}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}>
            <T style={[styles.segText, { color: on ? C.onInk : C.grey }]}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Page dots that stretch into a bar for the current page, like the onboarding. */
export function Dots({ count, index, onPick, color, idle }: { count: number; index: number; onPick?: (i: number) => void; color?: string; idle?: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
      {Array.from({ length: count }, (_, i) => (
        <Dot key={i} on={i === index} onPress={onPick ? () => onPick(i) : undefined} color={color} idle={idle} i={i} />
      ))}
    </View>
  );
}

function Dot({ on, onPress, color, idle, i }: { on: boolean; onPress?: () => void; color?: string; idle?: string; i: number }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const k = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    k.value = reduced ? (on ? 1 : 0) : withSpring(on ? 1 : 0, SPRING.slide);
  }, [on, reduced, k]);
  const on1 = color ?? C.ink;
  const off = idle ?? C.fill2;
  const st = useAnimatedStyle(() => ({ width: 7 + 15 * k.value, opacity: 0.45 + 0.55 * k.value }));
  return (
    <Pressable onPress={onPress} hitSlop={10} disabled={!onPress} accessibilityLabel={`Page ${i + 1}`} accessibilityState={{ selected: on }}>
      <Animated.View style={[{ height: 7, borderRadius: 4, backgroundColor: on ? on1 : off }, st]} />
    </Pressable>
  );
}

/**
 * The run's progress line: the bar fills to `value` and an ink dot rides its front edge,
 * with a soft halo while you move. Each change of `hop` gives the dot one happy bounce (goal, finished step).
 * With no value (open runs) dashes slide under a still dot, so the screen still feels like movement.
 */
export function Trail({ value, walking, hop = 0, size = 18, track, fill }: { value?: number; walking: boolean; hop?: number; size?: number; track?: string; fill?: string }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const v = useSharedValue(0);
  const dash = useSharedValue(0);
  const halo = useSharedValue(0);
  const bump = useSharedValue(1);
  const has = value !== undefined;
  const dot = Math.max(14, Math.min(22, size));
  useEffect(() => {
    const to = Math.max(0, Math.min(1, value ?? 0));
    v.value = reduced ? to : withSpring(to, SPRING.soft);
  }, [value, reduced, v]);
  useEffect(() => {
    if (has || reduced || !walking) {
      cancelAnimation(dash);
      return;
    }
    dash.value = 0;
    dash.value = withRepeat(withTiming(-24, { duration: 420 }), -1);
    return () => cancelAnimation(dash);
  }, [has, reduced, walking, dash]);
  useEffect(() => {
    if (reduced || !walking) {
      cancelAnimation(halo);
      halo.value = withTiming(0, { duration: 200 });
      return;
    }
    halo.value = 0;
    halo.value = withRepeat(withTiming(1, { duration: 1400 }), -1);
    return () => cancelAnimation(halo);
  }, [reduced, walking, halo]);
  useEffect(() => {
    if (!hop || reduced) return;
    bump.value = withSequence(withTiming(1.6, { duration: 120 }), withSpring(1, SPRING.joy));
  }, [hop, reduced, bump]);
  const fillSt = useAnimatedStyle(() => ({ width: v.value * w }));
  const dotSt = useAnimatedStyle(() => ({ transform: [{ translateX: (has ? Math.max(0, Math.min(w, v.value * w)) : w / 2) - dot / 2 }, { scale: bump.value }] }));
  const haloSt = useAnimatedStyle(() => ({ opacity: 0.3 * (1 - halo.value), transform: [{ scale: 1 + 1.4 * halo.value }] }));
  const dashSt = useAnimatedStyle(() => ({ transform: [{ translateX: dash.value }] }));
  const ink = fill ?? C.ink;
  return (
    <View style={{ height: dot + 20, justifyContent: 'center' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <>
          <View style={{ height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: has ? track ?? C.fill : 'transparent' }}>
            {has ? (
              <Animated.View style={[{ height: 6, borderRadius: 3, backgroundColor: ink }, fillSt]} />
            ) : (
              <Animated.View style={[{ flexDirection: 'row', gap: 12, width: w + 48 }, dashSt]}>
                {Array.from({ length: Math.ceil((w + 48) / 24) }, (_, i) => (
                  <View key={i} style={{ width: 12, height: 6, borderRadius: 3, backgroundColor: track ?? C.fill2 }} />
                ))}
              </Animated.View>
            )}
          </View>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, width: dot, height: dot }, dotSt]}>
            <Animated.View style={[{ position: 'absolute', width: dot, height: dot, borderRadius: dot / 2, backgroundColor: ink }, haloSt]} />
            <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: ink, borderWidth: 3, borderColor: C.runBg }} />
          </Animated.View>
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((C) => ({
  seg: { flexDirection: 'row', backgroundColor: C.fill, borderRadius: 999, padding: 4 },
  segPill: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 999, backgroundColor: C.ink },
  segBtn: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center' },
  segText: { fontSize: 15, fontWeight: '700' },
}));
