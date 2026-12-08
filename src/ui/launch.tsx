import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useColors } from './appearance';
import { Lacey } from './lacey';
import { SPRING } from './motion';

// The native splash shows Lacey standing, 200 points wide, centred. We take over in the same spot.
SplashScreen.preventAutoHideAsync().catch(() => {});
// Never strand anyone on the splash: if the app is slow to load, let it go after 4 s anyway.
setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 4000);

const SPLASH_W = 200; // imageWidth in app.json
const LACEY_W = (SPLASH_W * 0.9 * 270) / 238; // her box is 90% of the splash image; the sticker frames 270 units for 238 of body

let shownThisLaunch = false;

/**
 * The opening moment, once per cold start: Lacey winks where the splash left her,
 * gives a little hop, and the app fades in behind her. Tap to skip. Reduce Motion: a quick fade.
 * First-time users go straight to the onboarding, which has its own Lacey intro.
 */
export function Launch({ ready, play }: { ready: boolean; play: boolean }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [done, setDone] = useState(shownThisLaunch);
  const [hop, setHop] = useState(0);
  const o = useSharedValue(1);
  const s = useSharedValue(1);
  const leaving = useRef(false);

  const finish = () => {
    shownThisLaunch = true;
    setDone(true);
  };
  const leave = (delay: number) => {
    if (leaving.current) return;
    leaving.current = true;
    s.value = withDelay(delay, withSequence(withTiming(0.92, { duration: 120 }), withSpring(1.12, SPRING.soft)));
    o.value = withDelay(delay + 120, withTiming(0, { duration: 280 }, (f) => f && runOnJS(finish)()));
  };

  useEffect(() => {
    if (!ready || done) return;
    SplashScreen.hideAsync().catch(() => {});
    if (!play || reduced) {
      leave(play ? 250 : 0);
      return;
    }
    const a = setTimeout(() => setHop(1), 820);
    leave(1050);
    return () => clearTimeout(a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, play, reduced, done]);

  const fade = useAnimatedStyle(() => ({ opacity: o.value }));
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  if (done) return null;
  const h = (LACEY_W * 246) / 270;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.scheme === 'dark' ? '#161513' : '#FFFFFF', zIndex: 100 }, fade]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => leave(0)} accessibilityLabel="Skip intro" accessibilityRole="button">
        {ready && play && (
          <Animated.View style={[{ position: 'absolute', left: (width - LACEY_W) / 2, top: (height - h) / 2 + 1 }, grow]}>
            <Lacey mood="wink" size={LACEY_W} hop={hop} />
          </Animated.View>
        )}
      </Pressable>
    </Animated.View>
  );
}
