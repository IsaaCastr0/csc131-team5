import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Redirect } from 'expo-router';
import { TabList, Tabs, TabSlot, TabTrigger, TabTriggerSlotProps } from 'expo-router/ui';
import { forwardRef, useEffect, useState } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useStore } from '@/state/store';
import { makeStyles, useColors } from '@/ui/appearance';
import { useFrame } from '@/ui/frame';
import { IconName, T, tap } from '@/ui/kit';
import { SPRING } from '@/ui/motion';

type Slot = { x: number; w: number };
type Btn = TabTriggerSlotProps & { icon: IconName; iconOn: IconName; label: string; web: boolean; index: number; slots: SharedValue<Slot[]>; sel: SharedValue<number>; big?: boolean };

const TabButton = forwardRef<View, Btn>(({ icon, iconOn, label, web, index, slots, sel, big, isFocused, onPress, ...props }, ref) => {
  const C = useColors();
  const styles = useStyles();
  const reduced = useReducedMotion();
  const pop = useSharedValue(1);
  const press = useSharedValue(1);

  // The ink pill slides to whichever tab is focused, and the icon gives a small bounce as it lands.
  useEffect(() => {
    if (!isFocused) return;
    sel.value = index;
    if (!reduced) pop.value = withSequence(withTiming(0.78, { duration: 90 }), withSpring(1, { damping: 8, stiffness: 320 }));
  }, [isFocused, index, sel, pop, reduced]);

  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value * press.value }] }));
  const onLayout = (e: LayoutChangeEvent) => {
    if (!web) return; // phone buttons have fixed sizes, so their slots are known up front
    const { x, width } = e.nativeEvent.layout;
    const next = slots.value.slice();
    next[index] = { x, w: width };
    slots.value = next;
  };
  const color = isFocused ? C.onInk : C.grey;
  return (
    <Pressable
      ref={ref}
      {...props}
      onLayout={onLayout}
      onPressIn={() => {
        if (!reduced) press.value = withSpring(0.88, SPRING.press);
      }}
      onPressOut={() => {
        press.value = withSpring(1, SPRING.press);
      }}
      onPress={(e) => {
        tap();
        onPress?.(e);
      }}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={[styles.btn, web && styles.btnWeb]}>
      <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: 7 }, iconStyle]}>
        <Ionicons name={isFocused ? iconOn : icon} size={web ? 17 : big ? 23 : 21} color={color} />
        {web && <T style={{ fontSize: 14, fontWeight: '600', color }}>{label}</T>}
      </Animated.View>
    </Pressable>
  );
});

export default function TabsLayout() {
  const { state } = useStore();
  const frame = useFrame();
  const C = useColors();
  const styles = useStyles();
  const reduced = useReducedMotion();
  // Phone: five fixed 58-point buttons, 2 apart, inside 5 points of padding. Web measures its labelled buttons.
  const slots = useSharedValue<Slot[]>(frame.mode === 'web' ? [] : Array.from({ length: 5 }, (_, i) => ({ x: 5 + i * 60, w: 58 })));
  const sel = useSharedValue(0);
  const pill = useAnimatedStyle(() => {
    const s = slots.value[sel.value];
    if (!s) return { opacity: 0 };
    const to = (v: number) => (reduced ? v : withSpring(v, SPRING.slide));
    return { opacity: 1, transform: [{ translateX: to(s.x) }], width: to(s.w) };
  });
  // A run left going when the app closed opens straight to it. Only on cold start: a run started from a tab
  // keeps the tabs mounted underneath, so finishing goes back to them instead of rebuilding them.
  const [openedMidRun] = useState(() => !!state.active);
  if (!state.profile) return <Redirect href="/onboarding" />;
  if (openedMidRun && state.active) return <Redirect href="/run/live" />;
  const web = frame.mode === 'web';
  const items = [
    { name: 'index', href: '/', icon: 'home-outline', iconOn: 'home', label: 'Home' },
    { name: 'plan', href: '/plan', icon: 'calendar-outline', iconOn: 'calendar', label: 'Plans' },
    { name: 'start', href: '/start', icon: 'footsteps-outline', iconOn: 'footsteps', label: 'Run', big: true },
    { name: 'activity', href: '/activity', icon: 'stats-chart-outline', iconOn: 'stats-chart', label: 'Activity' },
    { name: 'you', href: '/you', icon: 'person-outline', iconOn: 'person', label: 'You' },
  ] as const;
  return (
    <Tabs>
      <TabSlot style={{ flex: 1, minHeight: 0 }} />
      <View pointerEvents="box-none" style={[styles.wrap, web ? { top: 14, bottom: undefined } : { bottom: frame.insets.bottom + 10 }]}>
        <View style={[styles.bar, web && { padding: 4 }]}>
          {Platform.OS === 'ios' && <BlurView intensity={40} tint={C.blur} style={StyleSheet.absoluteFill} />}
          <Animated.View pointerEvents="none" style={[styles.pill, web ? { top: 4, bottom: 4 } : { top: 5, bottom: 5 }, pill]} />
          {items.map((it, i) => (
            <TabTrigger key={it.name} name={it.name} asChild>
              <TabButton icon={it.icon} iconOn={it.iconOn} label={it.label} web={web} index={i} slots={slots} sel={sel} big={'big' in it && it.big} />
            </TabTrigger>
          ))}
        </View>
      </View>
      <TabList style={{ display: 'none' }}>
        {items.map((it) => (
          <TabTrigger key={it.name} name={it.name} href={it.href} />
        ))}
      </TabList>
    </Tabs>
  );
}

const useStyles = makeStyles((C) => ({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 20 },
  bar: {
    flexDirection: 'row',
    gap: 2,
    padding: 5,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: Platform.OS === 'android' ? C.card : C.bar,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.line2,
    ...(C.shadow as object),
    ...(Platform.OS === 'web' ? { backdropFilter: 'blur(18px)' } : {}),
  } as object,
  pill: { position: 'absolute', left: 0, borderRadius: 999, backgroundColor: C.ink },
  btn: { width: 58, height: 46, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  btnWeb: { width: 'auto', flexDirection: 'row', gap: 7, paddingHorizontal: 16, height: 38 },
}));
