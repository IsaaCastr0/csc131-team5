import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ComponentProps, ReactNode, useEffect, useRef } from 'react';
import { Platform, Pressable, StyleProp, Text, TextInput, TextProps, TextStyle, View, ViewStyle } from 'react-native';
import Animated, { cancelAnimation, createAnimatedComponent, Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { makeStyles, useColors } from './appearance';
import { font, R } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function tap(kind: 'light' | 'medium' | 'success' | 'heavy' = 'light') {
  if (Platform.OS === 'web') return;
  if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : kind === 'heavy' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function T({ style, ...p }: TextProps & { style?: StyleProp<TextStyle> }) {
  const C = useColors();
  return <Text {...p} style={[{ color: C.ink, fontSize: 15 }, font, style]} />;
}

const APressable = createAnimatedComponent(Pressable);
const AnimatedTextInput = createAnimatedComponent(TextInput);

/** A pressable that gently shrinks, like iOS cards. */
export function Press({ onPress, style, children, scale = 0.97, haptic = true, disabled, accessibilityLabel }: { onPress?: () => void; style?: StyleProp<ViewStyle>; children: ReactNode; scale?: number; haptic?: boolean; disabled?: boolean; accessibilityLabel?: string }) {
  const reduced = useReducedMotion();
  const pressed = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: pressed.value }] }), [pressed]);

  useEffect(() => () => cancelAnimation(pressed), [pressed]);

  const to = (v: number) => {
    if (reduced) return;
    pressed.value = withSpring(v, { duration: 170, dampingRatio: 1, overshootClamping: true });
  };
  return (
    <APressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPressIn={() => to(scale)}
      onPressOut={() => to(1)}
      onPress={() => {
        if (haptic) tap();
        onPress?.();
      }}
      style={[style, animatedStyle]}>
      {children}
    </APressable>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const C = useColors();
  const styles = useStyles();
  const st = [styles.card, C.shadow, style];
  return onPress ? (
    <Press onPress={onPress} style={st} scale={0.985}>
      {children}
    </Press>
  ) : (
    <View style={st}>{children}</View>
  );
}

export function Chip({ icon, label, style, dark }: { icon?: IconName; label: string; style?: StyleProp<ViewStyle>; dark?: boolean }) {
  const C = useColors();
  const styles = useStyles();
  return (
    <View style={[styles.chip, dark && { backgroundColor: C.ink }, style]}>
      {icon && <Ionicons name={icon} size={14} color={dark ? C.onInk : C.ink2} />}
      <T style={[styles.chipText, dark && { color: C.onInk }]}>{label}</T>
    </View>
  );
}

export function StatusPill({ label, tone = 'green', icon = 'checkmark-circle' }: { label: string; tone?: 'green' | 'grey' | 'blue' | 'dark'; icon?: IconName }) {
  const C = useColors();
  const styles = useStyles();
  const bg = tone === 'green' ? C.goodBg : tone === 'blue' ? C.accentBg : tone === 'dark' ? C.ink : C.fill;
  const fg = tone === 'green' ? C.goodInk : tone === 'blue' ? C.accentInk : tone === 'dark' ? C.onInk : C.grey;
  return (
    <View style={[styles.status, { backgroundColor: bg }]}>
      <Ionicons name={icon} size={15} color={fg} />
      <T style={{ color: fg, fontSize: 13, fontWeight: '700' }}>{label}</T>
    </View>
  );
}

export function Button({ label, icon, onPress, kind = 'primary', style, disabled }: { label: string; icon?: IconName; onPress?: () => void; kind?: 'primary' | 'secondary' | 'ghost' | 'light'; style?: StyleProp<ViewStyle>; disabled?: boolean }) {
  const C = useColors();
  const styles = useStyles();
  const bg = kind === 'primary' ? C.ink : kind === 'secondary' ? C.fill : kind === 'light' ? C.card : 'transparent';
  const fg = kind === 'primary' ? C.onInk : C.ink;
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityLabel={label} style={[styles.button, { backgroundColor: bg, opacity: disabled ? 0.35 : 1 }, style]}>
      {icon && (
        <View style={kind === 'primary' ? styles.btnIcon : undefined}>
          <Ionicons name={icon} size={kind === 'primary' ? 12 : 17} color={kind === 'primary' ? C.ink : fg} />
        </View>
      )}
      <T style={{ color: fg, fontSize: 16, fontWeight: '700', letterSpacing: -0.2 }}>{label}</T>
    </Press>
  );
}

export function Delta({ value, suffix = '%' }: { value?: number; suffix?: string }) {
  const C = useColors();
  if (value === undefined || !isFinite(value)) return null;
  const up = value >= 0;
  return <T style={{ color: up ? C.goodInk : C.grey, fontSize: 13, fontWeight: '700' }}>{`${up ? '+' : ''}${value}${suffix}`}</T>;
}

export function Eyebrow({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const C = useColors();
  return <T style={[{ color: C.grey, fontSize: 13, fontWeight: '600', letterSpacing: 1.6, textTransform: 'uppercase' }, style]}>{children}</T>;
}

export function CardHeader({ icon, title, sub, right, chevron }: { icon?: IconName; title: string; sub?: string; right?: ReactNode; chevron?: boolean }) {
  const C = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {icon && <Ionicons name={icon} size={15} color={C.grey} />}
          <T style={{ color: C.grey, fontSize: 15, fontWeight: '500' }}>{title}</T>
        </View>
        {sub ? <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }}>{sub}</T> : null}
      </View>
      {right}
      {chevron && <Ionicons name="chevron-forward" size={17} color={C.grey2} style={{ marginLeft: 6, marginTop: 1 }} />}
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;
}

export function Dashed({ style, color }: { style?: StyleProp<ViewStyle>; color?: string }) {
  const C = useColors();
  return <View style={[{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: color ?? C.line, height: 0 }, style]} />;
}

const useStyles = makeStyles((C) => ({
  card: { backgroundColor: C.card, borderRadius: R.card, padding: 20 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.fill, borderRadius: R.pill, paddingHorizontal: 13, height: 34 },
  chipText: { fontSize: 14, fontWeight: '500', color: C.ink2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: R.pill, paddingHorizontal: 12, height: 30 },
  button: { height: 54, borderRadius: R.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 22 },
  btnIcon: { width: 20, height: 20, borderRadius: 6, backgroundColor: C.onInk, alignItems: 'center', justifyContent: 'center', paddingLeft: 1 },
}));

/** Content that fades up into place, staggered by `delay`. */
export function FadeUp({ delay = 0, children, style }: { delay?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const a = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      a.value = 1;
      return;
    }
    a.value = withDelay(delay, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }));
    return () => cancelAnimation(a);
  }, [a, delay, reduced]);
  const animatedStyle = useAnimatedStyle(
    () => ({
      opacity: a.value,
      transform: [{ translateY: reduced ? 0 : (1 - a.value) * 18 }],
    }),
    [a, reduced],
  );
  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

const COUNT_FRAMES = 24;

function countFrames(from: number, to: number, format: (n: number) => string): string[] {
  const frames: string[] = [];
  for (let i = 0; i < COUNT_FRAMES; i++) {
    const t = i / (COUNT_FRAMES - 1);
    const eased = 1 - Math.pow(1 - t, 3);
    frames.push(format(from + (to - from) * eased));
  }
  frames[COUNT_FRAMES - 1] = format(to);
  return frames;
}

/** A number that counts up to its value. */
export function CountUp({ value, format, style, duration = 900, delay = 0 }: { value: number; format: (n: number) => string; style?: StyleProp<TextStyle>; duration?: number; delay?: number }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const initialFrames = useRef<string[] | null>(null);
  if (initialFrames.current === null) initialFrames.current = countFrames(0, value, format);
  const frames = useSharedValue(initialFrames.current);
  const progress = useSharedValue(reduced ? 1 : 0);
  const target = useRef(0);
  const formatRef = useRef(format);
  formatRef.current = format;

  useEffect(() => {
    const from = target.current;
    target.current = value;
    frames.value = countFrames(from, value, formatRef.current);
    cancelAnimation(progress);
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withDelay(delay, withTiming(1, { duration, easing: Easing.linear }));
  }, [value, duration, delay, reduced, frames, progress]);

  useEffect(() => () => cancelAnimation(progress), [progress]);

  const animatedProps = useAnimatedProps(() => {
    const all = frames.value;
    const index = Math.max(0, Math.min(all.length - 1, Math.round(progress.value * (all.length - 1))));
    const text = all[index] ?? all[all.length - 1] ?? '';
    return { text, defaultValue: text };
  }, [frames, progress]);

  return (
    <AnimatedTextInput
      editable={false}
      caretHidden
      pointerEvents="none"
      accessibilityLabel={format(value)}
      animatedProps={animatedProps}
      style={[{ color: C.ink, fontSize: 15, padding: 0, borderWidth: 0, backgroundColor: 'transparent' }, font, style]}
    />
  );
}
