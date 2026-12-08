import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Redirect } from 'expo-router';
import { TabList, Tabs, TabSlot, TabTrigger, TabTriggerSlotProps } from 'expo-router/ui';
import { forwardRef } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useStore } from '@/state/store';
import { makeStyles, useColors } from '@/ui/appearance';
import { useFrame } from '@/ui/frame';
import { IconName, T, tap } from '@/ui/kit';

type Btn = TabTriggerSlotProps & { icon: IconName; iconOn: IconName; label: string; web: boolean; clay?: boolean };

const TabButton = forwardRef<View, Btn>(({ icon, iconOn, label, web, clay, isFocused, onPress, ...props }, ref) => {
  const C = useColors();
  const styles = useStyles();
  // The Run button is always clay, so starting a run is one obvious tap from any tab.
  const fg = clay ? C.onClay : isFocused ? C.onInk : C.grey;
  return (
    <Pressable
      ref={ref}
      {...props}
      onPress={(e) => {
        tap();
        onPress?.(e);
      }}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={[styles.btn, web && styles.btnWeb, isFocused && styles.btnOn, clay && styles.btnClay, clay && isFocused && styles.btnClayOn]}>
      <Ionicons name={isFocused ? iconOn : icon} size={web ? 17 : 21} color={fg} />
      {web && <T style={{ fontSize: 14, fontWeight: '600', color: fg }}>{label}</T>}
    </Pressable>
  );
});

export default function TabsLayout() {
  const { state } = useStore();
  const frame = useFrame();
  const C = useColors();
  const styles = useStyles();
  if (!state.profile) return <Redirect href="/onboarding" />;
  if (state.active) return <Redirect href="/run/live" />;
  const web = frame.mode === 'web';
  const items = [
    { name: 'index', href: '/', icon: 'home-outline', iconOn: 'home', label: 'Home' },
    { name: 'plan', href: '/plan', icon: 'calendar-outline', iconOn: 'calendar', label: 'Plans' },
    { name: 'start', href: '/start', icon: 'footsteps-outline', iconOn: 'footsteps', label: 'Run', clay: true },
    { name: 'activity', href: '/activity', icon: 'stats-chart-outline', iconOn: 'stats-chart', label: 'Activity' },
    { name: 'you', href: '/you', icon: 'person-outline', iconOn: 'person', label: 'You' },
  ] as const;
  return (
    <Tabs>
      <TabSlot style={{ flex: 1, minHeight: 0 }} />
      <View pointerEvents="box-none" style={[styles.wrap, web ? { top: 14, bottom: undefined } : { bottom: frame.insets.bottom + 10 }]}>
        <View style={[styles.bar, web && { padding: 4 }]}>
          {Platform.OS !== 'web' && <BlurView intensity={40} tint={C.blur} style={StyleSheet.absoluteFill} />}
          {items.map((it) => (
            <TabTrigger key={it.name} name={it.name} asChild>
              <TabButton icon={it.icon} iconOn={it.iconOn} label={it.label} web={web} clay={'clay' in it && it.clay} />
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
    backgroundColor: C.bar,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.line2,
    ...(C.shadow as object),
    ...(Platform.OS === 'web' ? { backdropFilter: 'blur(18px)' } : {}),
  } as object,
  btn: { width: 56, height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  btnWeb: { width: 'auto', flexDirection: 'row', gap: 7, paddingHorizontal: 16, height: 38 },
  btnOn: { backgroundColor: C.ink },
  btnClay: { backgroundColor: C.clay, marginHorizontal: 4 },
  btnClayOn: { transform: [{ scale: 1.06 }] },
}));
