import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ComponentProps, ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleProp, Text, TextProps, TextStyle, View, ViewStyle } from 'react-native';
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

const APressable = Animated.createAnimatedComponent(Pressable);

/** A pressable that gently shrinks, like iOS cards. */
export function Press({ onPress, style, children, scale = 0.97, haptic = true, disabled, accessibilityLabel }: { onPress?: () => void; style?: StyleProp<ViewStyle>; children: ReactNode; scale?: number; haptic?: boolean; disabled?: boolean; accessibilityLabel?: string }) {
  const s = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(s, { toValue: v, useNativeDriver: Platform.OS !== 'web', speed: 40, bounciness: 6 }).start();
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
      style={[style, { transform: [{ scale: s }] }]}>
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
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 560, delay, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
  }, []);
  return <Animated.View style={[style, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) }] }]}>{children}</Animated.View>;
}

/** A number that counts up to its value. */
export function CountUp({ value, format, style, duration = 900, delay = 0 }: { value: number; format: (n: number) => string; style?: StyleProp<TextStyle>; duration?: number; delay?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const a = new Animated.Value(0);
    const id = a.addListener(({ value: v }) => setShown(v));
    Animated.timing(a, { toValue: value, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => setShown(value));
    return () => a.removeListener(id);
  }, [value]);
  return <T style={style}>{format(shown)}</T>;
}
