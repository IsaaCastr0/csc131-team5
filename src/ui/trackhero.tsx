import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useColors } from './appearance';

const APath = Animated.createAnimatedComponent(Path);
const ACircle = Animated.createAnimatedComponent(Circle);
const ALine = Animated.createAnimatedComponent(Line);

/** How long the lap takes before the run details come in. */
export const TRACK_LAP_MS = 2200;
const FADE_MS = 280;

/**
 * The benchmark's opening: a running track fades in, a runner dot laps it and inks the lane
 * behind it, and a finish line lands where it started. Ink on paper, like the rest of the app.
 */
export function TrackHero({ width }: { width: number }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const sw = Math.max(8, Math.round(width * 0.034));
  const pad = sw;
  const W = width - pad * 2;
  const H = Math.round(W * 0.46);
  const r = H / 2;
  const L = W - H;
  const P = 2 * L + 2 * Math.PI * r;
  // Start and finish at the middle of the bottom straight, then counterclockwise like a real track.
  const d = `M ${pad + W / 2} ${pad + H} L ${pad + r + L} ${pad + H} A ${r} ${r} 0 0 0 ${pad + r + L} ${pad} L ${pad + r} ${pad} A ${r} ${r} 0 0 0 ${pad + r} ${pad + H} Z`;

  const show = useSharedValue(reduced ? 1 : 0);
  const lap = useSharedValue(reduced ? 1 : 0);
  const done = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    show.value = withTiming(1, { duration: FADE_MS });
    lap.value = withDelay(FADE_MS, withTiming(1, { duration: TRACK_LAP_MS - FADE_MS, easing: Easing.inOut(Easing.cubic) }));
    done.value = withDelay(TRACK_LAP_MS - 60, withTiming(1, { duration: 260, easing: Easing.out(Easing.back(2.2)) }));
  }, [reduced, show, lap, done]);

  const box = useAnimatedStyle(() => ({ opacity: show.value, transform: [{ scale: 0.96 + 0.04 * show.value }] }));
  const ink = useAnimatedProps(() => ({ strokeDashoffset: P * (1 - lap.value) }));
  const dot = useAnimatedProps(() => {
    'worklet';
    let s = lap.value * P;
    let x = 0;
    let y = 0;
    const half = L / 2;
    const arc = Math.PI * r;
    if (s <= half) {
      x = pad + W / 2 + s;
      y = pad + H;
    } else if ((s -= half) <= arc) {
      const a = Math.PI / 2 - s / r;
      x = pad + r + L + r * Math.cos(a);
      y = pad + r + r * Math.sin(a);
    } else if ((s -= arc) <= L) {
      x = pad + r + L - s;
      y = pad;
    } else if ((s -= L) <= arc) {
      const a = -Math.PI / 2 - s / r;
      x = pad + r + r * Math.cos(a);
      y = pad + r + r * Math.sin(a);
    } else {
      s -= arc;
      x = pad + r + s;
      y = pad + H;
    }
    return { cx: x, cy: y, r: (sw / 2) * (1.35 - 0.35 * done.value) };
  });
  const finish = useAnimatedProps(() => ({ y1: pad + H - sw * 1.3 * done.value, y2: pad + H + sw * 1.3 * done.value, opacity: done.value }));

  return (
    <Animated.View style={box} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={{ width, height: H + pad * 2 }}>
        <Svg width={width} height={H + pad * 2}>
          <Path d={d} stroke={C.fill} strokeWidth={sw} fill="none" />
          <APath d={d} stroke={C.ink} strokeWidth={sw * 0.42} strokeLinecap="round" fill="none" strokeDasharray={`${P} ${P}`} animatedProps={ink} />
          <ALine x1={pad + W / 2} x2={pad + W / 2} stroke={C.ink} strokeWidth={Math.max(2, sw * 0.22)} strokeLinecap="round" animatedProps={finish} />
          <ACircle fill={C.ink} animatedProps={dot} />
        </Svg>
      </View>
    </Animated.View>
  );
}
