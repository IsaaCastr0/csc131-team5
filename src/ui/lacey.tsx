import { useEffect, useMemo } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Ellipse, Path } from 'react-native-svg';
import { charStyles, INK, PAPER } from '@/onboarding/lace/scenes';
import { Cfg, DEFAULT_CFG, frame, TL } from '@/onboarding/lace/timeline';
import { useColors } from './appearance';

const APath = Animated.createAnimatedComponent(Path);

/**
 * Lacey, the dot from the onboarding, as a small live sticker.
 * walk: walks in place (speed = seconds per two steps). wink: stands and winks now and then.
 * tie: crouches, ties the loose lace, pops the bow, stands, repeats. still: one calm pose.
 * Reduce Motion shows the still pose. Pass active={useIsFocused()} so she stops drawing on hidden tabs.
 */
export type Mood = 'walk' | 'wink' | 'tie' | 'still';

// The dot stands at (201, 617) in the onboarding's 402 x 874 canvas; this box frames her with room for the bob and the hop.
const VB = { x: 66, y: 384, w: 270, h: 246 };
const STAND = 1.04; // after she lands, before the wink
const LAYERS = charStyles(0);

export function Lacey({ mood = 'wink', size = 96, speed = 1, hop = 0, style, shadow = true, active = true }: { mood?: Mood; /** pass useIsFocused() so hidden tabs stop drawing */ active?: boolean; size?: number; speed?: number; /** change this number to make her hop once */ hop?: number; style?: StyleProp<ViewStyle>; shadow?: boolean }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const clock = useSharedValue(0);
  const cfg = useMemo<Cfg>(() => ({ ...DEFAULT_CFG, T: speed, walkOnly: mood === 'walk' ? 1 : 0 }), [mood, speed]);
  const still = reduced || mood === 'still';
  const calm = useMemo<Cfg>(() => ({ ...DEFAULT_CFG }), []);

  const cb = useFrameCallback((fi) => {
    clock.value += Math.min(fi.timeSincePreviousFrame ?? 16, 64) / 1000;
  }, false);
  useEffect(() => {
    cb.setActive(!still && active);
    return () => cb.setActive(false);
  }, [cb, still, active]);

  const ch = useDerivedValue(() => {
    const u = clock.value;
    let t = STAND;
    if (!still) {
      if (mood === 'walk') t = u;
      else if (mood === 'wink') {
        const k = u % 4.2;
        t = k < 0.76 ? STAND + k : STAND;
      } else if (mood === 'tie') {
        const k = u % 3.6;
        // tie runs ti0..w0, then she stands and winks before the next go
        t = k < TL.w0 - TL.ti0 ? TL.ti0 + k : k < TL.w0 - TL.ti0 + 0.76 ? STAND + (k - (TL.w0 - TL.ti0)) : STAND;
      }
    }
    // Still (or Reduce Motion): the standing pose, never a frozen mid-step.
    return frame(0, t, still ? calm : cfg);
  });
  const first = useMemo(() => frame(0, STAND, still ? calm : cfg), [cfg, calm, still]);

  // A hop: up, squash on landing, settle. Springs, so a second hop mid-air just carries on.
  const y = useSharedValue(0);
  const sq = useSharedValue(1);
  useEffect(() => {
    if (!hop || reduced) return;
    y.value = withSequence(withTiming(-size * 0.22, { duration: 170 }), withSpring(0, { damping: 9, stiffness: 260 }));
    sq.value = withSequence(withTiming(1, { duration: 170 }), withTiming(0.86, { duration: 90 }), withSpring(1, { damping: 7, stiffness: 300 }));
  }, [hop, reduced, size, y, sq]);
  const hopStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }, { scaleY: sq.value }, { scaleX: 2 - sq.value }], transformOrigin: '50% 100%' }));

  const col = (c: string) => (c === INK ? C.ink : c === PAPER ? C.card : c);
  const h = (size * VB.h) / VB.w;
  return (
    <Animated.View style={[{ width: size, height: h }, hopStyle, style]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={h} viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`}>
        {shadow && <Ellipse cx={201} cy={620} rx={78} ry={8} fill={C.fill2} />}
        {LAYERS.map(([fill, stroke, w], i) => (
          <Layer key={i} i={i} ch={ch} fill={col(fill)} stroke={col(stroke)} w={w} d0={first.d[i]} />
        ))}
      </Svg>
    </Animated.View>
  );
}

function Layer({ ch, i, fill, stroke, w, d0 }: { ch: { value: { d: string[]; k: number } }; i: number; fill: string; stroke: string; w: number; d0: string }) {
  const ap = useAnimatedProps(() => ({ d: ch.value.d[i], strokeWidth: w * ch.value.k }));
  return <APath animatedProps={ap} d={d0} fill={fill} stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
}
