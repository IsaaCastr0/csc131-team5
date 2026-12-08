import { ReactNode, useEffect, useRef } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { SPRING } from './motion';

/** Lands with a happy bounce from half size. Only for moments of joy: a new best, a finished run. */
export function JoyIn({ delay = 0, children, style }: { delay?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const a = useSharedValue(0);
  useEffect(() => {
    a.value = reduced ? withTiming(1, { duration: 160 }) : withDelay(delay, withSpring(1, SPRING.joy));
    return () => cancelAnimation(a);
  }, [a, delay, reduced]);
  const st = useAnimatedStyle(() => ({ opacity: Math.min(1, a.value * 2), transform: [{ scale: reduced ? 1 : 0.5 + 0.5 * a.value }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/**
 * Swaps its content with a short slide and fade whenever `k` changes.
 * dir -1 comes in from the left (going back in time), 1 from the right, 0 rises up.
 */
export function Swap({ k, dir = 0, children, style }: { k: string; dir?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const a = useSharedValue(1);
  const d = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    cancelAnimation(a);
    d.value = dir;
    a.value = 0;
    a.value = reduced ? withTiming(1, { duration: 140 }) : withSpring(1, SPRING.slide);
  }, [k, dir, reduced, a, d]);
  const st = useAnimatedStyle(() => ({
    opacity: 0.2 + 0.8 * a.value,
    transform: reduced ? [] : d.value === 0 ? [{ translateY: (1 - a.value) * 8 }] : [{ translateX: (1 - a.value) * 18 * d.value }],
  }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** A bar that grows to `width` (0..1 of its row) with a spring, after `delay`. */
export function GrowBar({ width, delay = 0, height = 4, color, animate = true }: { width: number; delay?: number; height?: number; color: string; animate?: boolean }) {
  const reduced = useReducedMotion();
  const w = useSharedValue(animate && !reduced ? 0 : width);
  useEffect(() => {
    w.value = animate && !reduced ? withDelay(delay, withSpring(width, SPRING.pop)) : width;
    return () => cancelAnimation(w);
  }, [w, width, delay, animate, reduced]);
  // The spring may overshoot; the bar never runs past its row into the numbers.
  const st = useAnimatedStyle(() => ({ width: `${Math.min(1, Math.max(0, w.value)) * 100}%` }));
  return (
    <View style={{ flex: 1, height: 12, justifyContent: 'center' }}>
      <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: color }, st]} />
    </View>
  );
}

/** Spaces out a stagger so long lists still finish fast: at most `cap` steps of `step` ms. */
export const staggerAt = (i: number, step = 45, cap = 7) => Math.min(i, cap) * step;
