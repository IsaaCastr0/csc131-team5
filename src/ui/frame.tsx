import { Ionicons } from '@expo/vector-icons';
import { createContext, ReactNode, useContext, useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useColors } from './appearance';
import { T } from './kit';
import { font } from './theme';

type Mode = 'native' | 'phone' | 'web';
type Frame = { mode: Mode; width: number; height: number; insets: { top: number; bottom: number } };

const Ctx = createContext<Frame>({ mode: 'native', width: 390, height: 844, insets: { top: 47, bottom: 34 } });
export const useFrame = () => useContext(Ctx);

const PHONE_W = 393;
const PHONE_H = 852;
const NAV_H = 68;

/**
 * On a phone the app fills the screen. On a desktop browser the page offers two views:
 * the app inside an iPhone, or a full website layout.
 */
export function Shell({ children }: { children: ReactNode }) {
  const win = useWindowDimensions();
  const real = useSafeAreaInsets();
  const C = useColors();
  const styles = useStyles();
  const wide = Platform.OS === 'web' && win.width >= 760;
  const [mode, setMode] = useState<'phone' | 'web'>('phone');
  const [intro, setIntroState] = useState(() => {
    try {
      return globalThis.localStorage?.getItem('ht.intro') !== 'off';
    } catch {
      return true;
    }
  });
  const setIntro = (on: boolean) => {
    setIntroState(on);
    try {
      globalThis.localStorage?.setItem('ht.intro', on ? 'on' : 'off');
    } catch {}
  };

  if (!wide) {
    return <Ctx.Provider value={{ mode: 'native', width: win.width, height: win.height, insets: { top: Math.max(real.top, Platform.OS === 'web' ? 12 : 0), bottom: real.bottom } }}>{children}</Ctx.Provider>;
  }

  const nav = (
    <View style={styles.nav}>
      <View style={styles.brand}>
        <View style={styles.logo}>
          <Ionicons name="pulse" size={16} color={C.onInk} />
        </View>
        <T style={{ fontSize: 17, fontWeight: '800', letterSpacing: -0.4 }}>Lace</T>
      </View>
      <View style={styles.toggle}>
        {(['phone', 'web'] as const).map((m) => (
          <Pressable key={m} onPress={() => setMode(m)} style={[styles.toggleItem, mode === m && styles.toggleOn]} accessibilityRole="button">
            <Ionicons name={m === 'phone' ? 'phone-portrait-outline' : 'desktop-outline'} size={15} color={mode === m ? C.ink : C.grey} />
            <T style={{ fontSize: 14, fontWeight: '600', color: mode === m ? C.ink : C.grey }}>{m === 'phone' ? 'Mobile' : 'Website'}</T>
          </Pressable>
        ))}
      </View>
      <View style={{ width: 280, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 14 }}>
        <T style={{ color: C.grey, fontSize: 13 }}>CSC 131 · Team 5</T>
        {mode === 'phone' && win.width >= 1180 && (
          <Pressable onPress={() => setIntro(!intro)} style={styles.introBtn} accessibilityRole="button" accessibilityLabel={intro ? 'Hide intro' : 'Show intro'}>
            <Ionicons name={intro ? 'eye-off-outline' : 'eye-outline'} size={15} color={C.ink2} />
            <T style={{ fontSize: 13, fontWeight: '600', color: C.ink2 }}>{intro ? 'Hide intro' : 'Show intro'}</T>
          </Pressable>
        )}
      </View>
    </View>
  );

  if (mode === 'web') {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        {nav}
        <View style={{ flex: 1 }}>
          <Ctx.Provider value={{ mode: 'web', width: win.width, height: win.height - NAV_H, insets: { top: 0, bottom: 0 } }}>{children}</Ctx.Provider>
        </View>
      </View>
    );
  }

  const avail = win.height - NAV_H - 40;
  const scale = Math.min(1, avail / (PHONE_H + 24));
  const showPitch = win.width >= 1180 && intro;
  return (
    <View style={styles.page}>
      {nav}
      <View style={styles.stage}>
        {showPitch && (
          <View style={styles.pitch}>
            <T style={styles.kicker}>Running, planned for you</T>
            <T style={styles.headline}>Know what to run today.</T>
            <T style={styles.body}>
              Lace builds a 6-week plan around your schedule, warms you up, coaches every rep, and adapts after each run. Open it, press start, go.
            </T>
            {[
              ['flash-outline', 'Adaptive plans that ease off when you need it'],
              ['body-outline', 'Built-in warm-ups and cool-downs'],
              ['footsteps-outline', 'Ghost runs: race your best on any route'],
              ['lock-closed-outline', 'Private by default. No feed, no account'],
            ].map(([icon, text]) => (
              <View key={text} style={styles.point}>
                <Ionicons name={icon as never} size={17} color={C.ink} />
                <T style={{ fontSize: 15, color: C.ink2 }}>{text}</T>
              </View>
            ))}
          </View>
        )}
        <View style={{ width: (PHONE_W + 24) * scale, height: (PHONE_H + 24) * scale }}>
          <View style={[styles.phone, { transform: [{ scale }], transformOrigin: 'top left' } as object]}>
            <View style={styles.screen}>
              <Ctx.Provider value={{ mode: 'phone', width: PHONE_W, height: PHONE_H, insets: { top: 54, bottom: 30 } }}>{children}</Ctx.Provider>
              <View pointerEvents="none" style={styles.statusBar}>
                <T style={{ fontSize: 16, fontWeight: '700', width: 64, textAlign: 'center', color: C.ink }}>9:41</T>
                <View style={styles.island} />
                <View style={{ flexDirection: 'row', gap: 5, width: 64, justifyContent: 'center', alignItems: 'center' }}>
                  <Ionicons name="cellular" size={14} color={C.ink} />
                  <Ionicons name="wifi" size={15} color={C.ink} />
                  <Ionicons name="battery-full" size={20} color={C.ink} />
                </View>
              </View>
              <View pointerEvents="none" style={styles.homeBar} />
            </View>
          </View>
        </View>
        {showPitch && <View style={{ width: 360 }} />}
      </View>
    </View>
  );
}

const useStyles = makeStyles((C) => ({
  page: { flex: 1, backgroundColor: C.page },
  nav: { height: NAV_H, paddingHorizontal: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.bar, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line, zIndex: 10 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, width: 280 },
  logo: { width: 30, height: 30, borderRadius: 9, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  toggle: { flexDirection: 'row', backgroundColor: C.fill, borderRadius: 999, padding: 3 },
  toggleItem: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 16, height: 36, borderRadius: 999 },
  toggleOn: { backgroundColor: C.card, ...(C.shadow as object) } as object,
  stage: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 72, paddingVertical: 20 },
  pitch: { width: 360, gap: 14 },
  kicker: { color: C.grey, fontSize: 13, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
  headline: { fontSize: 46, fontWeight: '800', letterSpacing: -1.8, lineHeight: 50 },
  body: { fontSize: 17, lineHeight: 25, color: C.ink2, marginBottom: 8 },
  introBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 999, backgroundColor: C.fill },
  point: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  phone: { width: PHONE_W + 24, height: PHONE_H + 24, borderRadius: 68, backgroundColor: C.device, padding: 12, borderWidth: 2, borderColor: C.deviceEdge, ...(C.shadowFloat as object) } as object,
  screen: { flex: 1, borderRadius: 56, overflow: 'hidden', backgroundColor: C.bg },
  statusBar: { position: 'absolute', top: 0, left: 0, right: 0, height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 4, zIndex: 100 },
  island: { width: 124, height: 36, borderRadius: 20, backgroundColor: C.device },
  homeBar: { position: 'absolute', bottom: 8, alignSelf: 'center', width: 136, height: 5, borderRadius: 3, backgroundColor: C.ink, opacity: 0.85, zIndex: 100 },
}));

export { font };
