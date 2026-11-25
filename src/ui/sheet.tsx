import { BlurView } from 'expo-blur';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFrame } from './frame';
import { C } from './theme';

type SheetApi = { open: (node: ReactNode) => void; close: () => void };
const Ctx = createContext<SheetApi>({ open: () => {}, close: () => {} });
export const useSheet = () => useContext(Ctx);

const native = Platform.OS !== 'web';

/** Frosted-glass sheets that rise over a dimmed screen, like the reference. */
export function SheetHost({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<ReactNode>(null);
  const [visible, setVisible] = useState(false);
  const y = useRef(new Animated.Value(1)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const frame = useFrame();

  const open = useCallback((node: ReactNode) => {
    drag.setValue(0);
    setContent(node);
    setVisible(true);
    y.setValue(1);
    Animated.spring(y, { toValue: 0, useNativeDriver: native, damping: 26, stiffness: 260, mass: 0.9 }).start();
  }, []);

  const close = useCallback(() => {
    const finish = () => {
      setVisible(false);
      setContent(null);
      drag.setValue(0);
    };
    Animated.timing(y, { toValue: 1, duration: 240, easing: Easing.in(Easing.cubic), useNativeDriver: native }).start(finish);
    // Never leave an invisible overlay blocking taps, even if the animation is interrupted.
    setTimeout(finish, 300);
  }, []);

  // Escape closes the sheet in a desktop browser.
  useEffect(() => {
    if (Platform.OS !== 'web' || !visible) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 110 || g.vy > 0.9) close();
        else Animated.spring(drag, { toValue: 0, useNativeDriver: native, bounciness: 6 }).start();
      },
    }),
  ).current;

  const web = frame.mode === 'web';
  const translateY = Animated.add(y.interpolate({ inputRange: [0, 1], outputRange: [0, 900] }), drag);
  const dim = y.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });

  return (
    <Ctx.Provider value={{ open, close }}>
      {children}
      {visible && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: dim }]}>
            {Platform.OS === 'web' ? (
              <View style={[StyleSheet.absoluteFill, styles.dimWeb]} />
            ) : (
              <BlurView intensity={8} tint="dark" style={StyleSheet.absoluteFill} />
            )}
            <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(30,30,34,0.12)' }]} onPress={close} accessibilityLabel="Close" />
          </Animated.View>
          <Animated.View
            {...pan.panHandlers}
            style={[
              styles.panel,
              web ? styles.panelWeb : { left: 8, right: 8, bottom: Math.max(8, frame.insets.bottom - 20) },
              { maxHeight: frame.height - frame.insets.top - (web ? 80 : 18), transform: [{ translateY }] },
            ]}>
            <BlurView intensity={60} tint="light" style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(250,250,252,0.80)' }]} />
            <View style={styles.handle} />
            <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: 22 }}>
              {content}
            </ScrollView>
          </Animated.View>
        </View>
      )}
    </Ctx.Provider>
  );
}

const styles = StyleSheet.create({
  dimWeb: { backgroundColor: 'rgba(118,118,124,0.30)', backdropFilter: 'grayscale(0.6)' } as object,
  panel: {
    position: 'absolute',
    borderRadius: 44,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.9)',
    boxShadow: '0px -4px 40px rgba(0,0,0,0.12)',
  } as object,
  panelWeb: { width: 480, alignSelf: 'center', left: '50%', marginLeft: -240, bottom: 24 } as object,
  handle: { width: 38, height: 5, borderRadius: 3, backgroundColor: 'rgba(60,60,67,0.25)', alignSelf: 'center', marginTop: 9, marginBottom: 12 },
});

export const sheetColors = C;
