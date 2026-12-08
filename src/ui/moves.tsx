import { ReactNode, useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleProp, View, ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { makeStyles, useColors } from './appearance';
import { T, tap } from './kit';
import { Lacey } from './lacey';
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
 * Lacey on a trail: the bar fills to `value` and she walks along it to the front edge.
 * With no value she walks in place over a moving dashed ground (open runs).
 */
export function Trail({ value, walking, hop = 0, size = 64, track, fill }: { value?: number; walking: boolean; hop?: number; size?: number; track?: string; fill?: string }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const v = useSharedValue(0);
  const dash = useSharedValue(0);
  const has = value !== undefined;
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
  const fillSt = useAnimatedStyle(() => ({ width: v.value * w }));
  const lacey = useAnimatedStyle(() => ({ transform: [{ translateX: has ? Math.max(-size * 0.2, Math.min(w - size * 0.8, v.value * w - size / 2)) : (w - size) / 2 }] }));
  const dashSt = useAnimatedStyle(() => ({ transform: [{ translateX: dash.value }] }));
  const h = (size * 246) / 270;
  return (
    <View style={{ height: h + 8 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <>
          <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, lacey]}>
            <Lacey mood={walking ? 'walk' : 'wink'} speed={0.62} size={size} hop={hop} shadow={false} />
          </Animated.View>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: has ? track ?? C.fill : 'transparent' }}>
            {has ? (
              <Animated.View style={[{ height: 6, borderRadius: 3, backgroundColor: fill ?? C.ink }, fillSt]} />
            ) : (
              <Animated.View style={[{ flexDirection: 'row', gap: 12, width: w + 48 }, dashSt]}>
                {Array.from({ length: Math.ceil((w + 48) / 24) }, (_, i) => (
                  <View key={i} style={{ width: 12, height: 6, borderRadius: 3, backgroundColor: track ?? C.fill2 }} />
                ))}
              </Animated.View>
            )}
          </View>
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
