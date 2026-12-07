import { BlurView } from 'expo-blur';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { makeStyles, useColors } from './appearance';
import { useFrame } from './frame';

type SheetApi = { open: (node: ReactNode) => void; close: () => void };
const Ctx = createContext<SheetApi>({ open: () => {}, close: () => {} });
export const useSheet = () => useContext(Ctx);

const OPEN_SPRING = { duration: 320, dampingRatio: 1, overshootClamping: true } as const;
const CLOSE_SPRING = { duration: 220, dampingRatio: 1, overshootClamping: true } as const;
const DRAG_SPRING = { duration: 170, dampingRatio: 1, overshootClamping: true } as const;

/** Frosted-glass sheets that rise over a dimmed screen, like the reference. */
export function SheetHost({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<ReactNode>(null);
  const [visible, setVisible] = useState(false);
  const progress = useSharedValue(0);
  const drag = useSharedValue(0);
  const frame = useFrame();
  const reduced = useReducedMotion();
  const C = useColors();
  const styles = useStyles();
  const closeToken = useRef(0);

  const finishClose = useCallback(
    (token: number) => {
      if (token !== closeToken.current) return;
      closeToken.current += 1;
      setVisible(false);
      setContent(null);
      drag.value = 0;
      progress.value = 0;
    },
    [drag, progress],
  );

  const open = useCallback(
    (node: ReactNode) => {
      closeToken.current += 1;
      cancelAnimation(progress);
      cancelAnimation(drag);
      drag.value = 0;
      setContent(node);
      setVisible(true);
      progress.value = reduced ? withTiming(1, { duration: 140, reduceMotion: ReduceMotion.Never }) : withSpring(1, OPEN_SPRING);
    },
    [drag, progress, reduced],
  );

  const close = useCallback(() => {
    const token = closeToken.current;
    const distance = Math.max(1, frame.height);
    cancelAnimation(progress);
    cancelAnimation(drag);
    if (!reduced && drag.value > 0) {
      progress.value = Math.max(0, Math.min(1, progress.value - drag.value / distance));
      drag.value = 0;
    }
    if (progress.value <= 0.001) {
      finishClose(token);
      return;
    }
    const done = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(finishClose, token);
    };
    progress.value = reduced ? withTiming(0, { duration: 140, reduceMotion: ReduceMotion.Never }, done) : withSpring(0, CLOSE_SPRING, done);
    // Never leave an invisible overlay blocking taps, even if the animation is interrupted.
    setTimeout(() => finishClose(token), reduced ? 180 : 420);
  }, [drag, finishClose, frame.height, progress, reduced]);

  // Escape closes the sheet in a desktop browser.
  useEffect(() => {
    if (Platform.OS !== 'web' || !visible) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, close]);

  const closeRef = useRef(close);
  closeRef.current = close;
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: () => {
        if (reducedRef.current) return;
        cancelAnimation(progress);
        cancelAnimation(drag);
      },
      onPanResponderMove: (_, g) => {
        if (!reducedRef.current) drag.value = Math.max(0, g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 110 || g.vy > 0.9) closeRef.current();
        else if (!reducedRef.current) drag.value = withSpring(0, DRAG_SPRING);
      },
      onPanResponderTerminate: () => {
        if (!reducedRef.current) drag.value = withSpring(0, DRAG_SPRING);
      },
    }),
  ).current;

  const web = frame.mode === 'web';
  const distance = Math.max(1, frame.height);
  const panelStyle = useAnimatedStyle(
    () => ({
      opacity: reduced ? progress.value : 1,
      transform: [{ translateY: reduced ? 0 : (1 - progress.value) * distance + drag.value }],
    }),
    [drag, distance, progress, reduced],
  );
  const dimStyle = useAnimatedStyle(
    () => ({
      opacity: Math.max(0, Math.min(1, progress.value - (reduced ? 0 : drag.value / distance))),
    }),
    [drag, distance, progress, reduced],
  );

  return (
    <Ctx.Provider value={{ open, close }}>
      {children}
      {visible && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>
          <Animated.View style={[StyleSheet.absoluteFill, dimStyle]}>
            {Platform.OS === 'web' ? (
              <View style={[StyleSheet.absoluteFill, styles.dimWeb]} />
            ) : (
              <BlurView intensity={8} tint={C.blur} style={StyleSheet.absoluteFill} />
            )}
            <Pressable style={[StyleSheet.absoluteFill, Platform.OS !== 'web' && { backgroundColor: C.scrim }]} onPress={close} accessibilityLabel="Close" />
          </Animated.View>
          <Animated.View
            {...pan.panHandlers}
            style={[
              styles.panel,
              web ? styles.panelWeb : { left: 8, right: 8, bottom: Math.max(8, frame.insets.bottom - 20) },
              { maxHeight: frame.height - frame.insets.top - (web ? 80 : 18) },
              panelStyle,
            ]}>
            <BlurView intensity={60} tint={C.blur} style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bar }]} />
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

const useStyles = makeStyles((C) => ({
  dimWeb: { backgroundColor: C.scrim, backdropFilter: 'grayscale(0.6)' } as object,
  panel: {
    position: 'absolute',
    borderRadius: 44,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.line,
    ...(C.shadowFloat as object),
  } as object,
  panelWeb: { width: 480, alignSelf: 'center', left: '50%', marginLeft: -240, bottom: 24 } as object,
  handle: { width: 38, height: 5, borderRadius: 3, backgroundColor: C.handle, alignSelf: 'center', marginTop: 9, marginBottom: 12 },
}));
