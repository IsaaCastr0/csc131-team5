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

type Btn = TabTriggerSlotProps & { icon: IconName; iconOn: IconName; label: string; web: boolean };

const TabButton = forwardRef<View, Btn>(({ icon, iconOn, label, web, isFocused, onPress, ...props }, ref) => {
  const C = useColors();
  const styles = useStyles();
  return (
    <Pressable
      ref={ref}
      {...props}
      onPress={(e) => {
        tap();
        onPress?.(e);
      }}
      accessibilityLabel={label}
      style={[styles.btn, web && styles.btnWeb, isFocused && styles.btnOn]}>
      <Ionicons name={isFocused ? iconOn : icon} size={web ? 17 : 22} color={isFocused ? C.ink : C.grey} />
      {web && <T style={{ fontSize: 14, fontWeight: '600', color: isFocused ? C.ink : C.grey }}>{label}</T>}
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
    { name: 'index', href: '/', icon: 'stats-chart-outline', iconOn: 'stats-chart', label: 'Today' },
    { name: 'plan', href: '/plan', icon: 'barbell-outline', iconOn: 'barbell', label: 'Plan' },
    { name: 'you', href: '/you', icon: 'person-outline', iconOn: 'person', label: 'You' },
  ] as const;
  return (
    <Tabs>
      <TabSlot style={{ flex: 1, minHeight: 0 }} />
      <View pointerEvents="box-none" style={[styles.wrap, web ? { top: 14, bottom: undefined } : { bottom: frame.insets.bottom + (frame.mode === 'native' ? 0 : 6) }]}>
        <View style={[styles.bar, web && { padding: 4 }]}>
          {Platform.OS !== 'web' && <BlurView intensity={40} tint={C.blur} style={StyleSheet.absoluteFill} />}
          {items.map((it) => (
            <TabTrigger key={it.name} name={it.name} asChild>
              <TabButton icon={it.icon} iconOn={it.iconOn} label={it.label} web={web} />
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
    gap: 4,
    padding: 6,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: C.bar,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.line,
    ...(C.shadowFloat as object),
    ...(Platform.OS === 'web' ? { backdropFilter: 'blur(20px) saturate(1.6)' } : {}),
  } as object,
  btn: { width: 62, height: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  btnWeb: { width: 'auto', flexDirection: 'row', gap: 7, paddingHorizontal: 18, height: 40 },
  btnOn: { backgroundColor: C.fill },
}));
