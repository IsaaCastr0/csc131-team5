// Lace onboarding (the dot): /onboarding
//   launch (the dot pops in small, waves, camera pushes in) -> welcome (01-dot walks) ->
//   Continue zooms into the dot -> page 1 (name, one or more goals) -> page 2 (days, "which is most like you",
//   optional easy-mile time) -> setup (the dot catches your answers, plan ready).
// "Let's go" saves the answers and opens the first run (useFinishOnboarding).
// Query params: rec=1 replays a script on window.__recT (frame-exact recording; script=main|beginner|nudge|fresh),
// reduced=1 Reduce Motion. Miles only for now (kilometers later, in settings).
//
// Feel rules this screen follows:
// - Perceived latency: answers react on finger down (onPressIn), on the next frame, before any React work.
// - Hit stop + impact frame: a picked answer squashes and holds 3 frames, then a ring flashes for 2 frames and spreads.
// - Coyote time: hit areas reach past the drawn shapes, and Continue takes taps while it is still fading in.
// - Optimistic UI: Next and Build my plan move on at once; nothing waits on saving.
// - Progressive disclosure: the mile-time row appears once a level is picked ('Not sure' picked for newer runners).
// - Information scent: the last button says "Build my plan".
// - Sharp text: the 402 x 874 design is drawn at scale 1 on phones within 3% of it, floats move in whole
//   device pixels and springs settle exactly on 1, so nothing at rest is resampled (no soft or jagged text).
// - Liveness / deadlock freedom: Next is never dead. Tapped too early, it shakes what is missing and says why.
// - Linearizability: every tap is an event through one reducer (apply in motion/flow.ts), in order; the
//   recording replays the same events through the same reducer, and text on screen is derived from that state.
// - Graceful degradation: Reduce Motion gets fades only; if frames drop (slow phone), floats and rings switch off.
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, Platform, Keyboard, BackHandler, PixelRatio } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path, Circle, G } from 'react-native-svg';
import Animated, {
  SharedValue, interpolateColor, runOnJS, useAnimatedProps, useAnimatedReaction, useAnimatedStyle,
  useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue,
} from 'react-native-reanimated';
import { useFrame } from '@/ui/frame';
import { tap } from '@/ui/kit';
import { font } from '@/ui/theme';
import type { OnboardingAnswers } from '../answers';
import { useFinishOnboarding } from '../finish';
import { DEFAULT_CFG, Cfg } from './timeline';
import { sceneShapes, charStyles, dashOffset, INK, Shape } from './scenes';
import { seg, smooth, clamp } from './geom';
import {
  Marks, Ev, START, LA, GOALS, DAYS, LEVELS, PACE, PACE_X, L, SETUP, SCRIPTS,
  apply, canLeave, appear, selAmt, boing, impact, shake, float, bump, spring, charFrame, iris, marksAt, Char,
} from './flow';

const APath = Animated.createAnimatedComponent(Path);
const ACircle = Animated.createAnimatedComponent(Circle);
const AG = Animated.createAnimatedComponent(G);
const ATextInput = Animated.createAnimatedComponent(TextInput);

const SOFT = '#F2F2F4'; // bubble fill (same family as the welcome hill)
const GREY = '#55555B'; // secondary text: 7.4:1 on white
const MUTE = '#8A8A90'; // placeholders only
// react-native-web only starts a press when onPress is set; the work happens in onPressIn (finger down)
const noop = () => {};
// System font, like the rest of the app (SF Pro on iOS). Display weight for headings.
const TIGHT = font;
const BODY = font;
// Floats move in whole device pixels: text that sits between pixels gets resampled and looks soft.
const PX = PixelRatio.get();
function snap(v: number): number {
  'worklet';
  return Math.round(v * PX) / PX;
}

type TV = SharedValue<number>;
type MV = SharedValue<Marks>;
type CV = SharedValue<Char>;
type Fx = { t: TV; m: MV; rm: boolean; lite: TV };

// ------------------------------------------------------------------ character + welcome scene

function Layer({ ch, i, fill, stroke, w, d0 }: { ch: CV; i: number; fill: string; stroke: string; w: number; d0: string }) {
  const ap = useAnimatedProps(() => ({ d: ch.value.d[i], strokeWidth: w * ch.value.k }));
  return <APath animatedProps={ap} d={d0} fill={fill} stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
}

function SceneShape({ s, ch }: { s: Shape; ch: CV }) {
  const dashP = useAnimatedProps(() => ({ strokeDashoffset: dashOffset(ch.value.ground) }));
  if (s.t === 'circle' && s.id === 'dash') {
    return <ACircle animatedProps={dashP} cx={s.cx} cy={s.cy} r={s.r} fill="none" stroke={s.stroke} strokeWidth={s.w} strokeDasharray={s.dash} strokeLinecap="round" />;
  }
  if (s.t === 'circle') return <Circle cx={s.cx} cy={s.cy} r={s.r} fill={s.fill || 'none'} stroke={s.stroke || 'none'} strokeWidth={s.w || 0} />;
  return null;
}

// ------------------------------------------------------------------ pieces

/** Anything that pops in with a page and pops out when the page leaves. */
function Pop({ fx, q, dl, style, origin, children, pe }: {
  fx: Fx; q: number; dl: number; style: object; origin?: string; children?: ReactNode; pe?: boolean;
}) {
  const { t, m, rm } = fx;
  const a = useAnimatedStyle(() => {
    const v = appear(t.value, m.value, q, dl, rm);
    return { opacity: clamp(v * 3, 0, 1), transform: [{ scale: rm ? 1 : Math.max(0, v) }] };
  });
  return (
    <Animated.View pointerEvents={pe === false ? 'none' : 'box-none'} style={[style, { transformOrigin: origin || '50% 50%' }, a]}>
      {children}
    </Animated.View>
  );
}

function Speech({ fx, q, children }: { fx: Fx; q: number; children: ReactNode }) {
  return (
    <Pop fx={fx} q={q} dl={0.04} origin="0% 60%" style={st.speech}>
      <View style={st.tail} />
      <Text style={st.speechT}>{children}</Text>
    </Pop>
  );
}

/** The impact ring for a picked answer (sits on top of it, same shape). */
function Ring({ fx, group, i, radius, gx, gy }: { fx: Fx; group: 'goal' | 'day' | 'ns'; i: number; radius: number; gx: number; gy: number }) {
  const { t, m, rm, lite } = fx;
  const s = useAnimatedStyle(() => {
    const M = m.value;
    const on = group === 'day' ? M.dayOn[i] === 1 : group === 'goal' ? M.goalOn[i] === 1 : M.ns === i;
    if (!on) return { opacity: 0 };
    const at = group === 'day' ? M.dayAt[i] : group === 'goal' ? M.goalAt[i] : M.nsAt;
    const [o, g] = impact(t.value, at, rm, lite.value);
    return { opacity: o, transform: [{ scaleX: 1 + gx * g }, { scaleY: 1 + gy * g }] };
  });
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 2, borderColor: INK }, s]} />;
}

/** A round answer bubble (page 1 goals, pick one or more): pops in, floats, squashes and fills with ink when picked. */
function Bubble({ fx, dl, i, x, y, d, ph, big, sub, onPick }: {
  fx: Fx; dl: number; i: number; x: number; y: number; d: number; ph: number; big: string; sub: string; onPick: (i: number) => void;
}) {
  const { t, m, rm, lite } = fx;
  const sel = useDerivedValue(() => {
    const M = m.value;
    const tau = t.value - M.goalAt[i];
    const k = M.goalAt[i] > 0 && tau >= 0 ? 0.55 + 0.45 * smooth(seg(tau, 0, 0.1)) : 1;
    return M.goalOn[i] ? k : M.goalAt[i] > 0 ? 1 - k : 0;
  });
  const box = useAnimatedStyle(() => {
    const M = m.value;
    const v = appear(t.value, M, 1, dl, rm);
    const b = M.goalAt[i] > 0 ? boing(t.value, M.goalAt[i], M.goalOn[i] === 1, rm, 1.0) : 1;
    const f = float(t.value, ph, rm, lite.value);
    return {
      opacity: clamp(v * 3, 0, 1),
      backgroundColor: interpolateColor(sel.value, [0, 1], [SOFT, INK]),
      transform: [{ translateX: snap(f[0] + shake(t.value, M, 3, rm)) }, { translateY: snap(f[1]) }, { scale: (rm ? 1 : Math.max(0, v)) * b }],
    };
  });
  const tc = useAnimatedStyle(() => ({ color: interpolateColor(sel.value, [0, 1], [INK, '#FFFFFF']) }));
  const sc = useAnimatedStyle(() => ({ color: interpolateColor(sel.value, [0, 1], [GREY, '#C9C9CE']) }));
  return (
    <Animated.View style={[{ position: 'absolute', left: x - d / 2, top: y - d / 2, width: d, height: d, borderRadius: d / 2 }, box]}>
      <Pressable onPressIn={() => onPick(i)} onPress={noop} style={st.bubbleIn}>
        <Animated.Text style={[st.bubbleBig, tc]}>{big}</Animated.Text>
        <Animated.Text style={[st.bubbleSub, sc]}>{sub}</Animated.Text>
      </Pressable>
      <Ring fx={fx} group="goal" i={i} radius={d / 2} gx={0.2} gy={0.2} />
    </Animated.View>
  );
}

function DayBubble({ fx, i, onToggle }: { fx: Fx; i: number; onToggle: (i: number) => void }) {
  const { t, m, rm } = fx;
  const sel = useDerivedValue(() => {
    const M = m.value;
    const tau = t.value - M.dayAt[i];
    const k = M.dayAt[i] > 0 && tau >= 0 ? 0.55 + 0.45 * smooth(seg(tau, 0, 0.1)) : 1;
    return M.dayOn[i] ? k : M.dayAt[i] > 0 ? 1 - k : 0;
  });
  const box = useAnimatedStyle(() => {
    const M = m.value;
    const v = appear(t.value, M, 2, 0.1 + i * 0.035, rm);
    const b = M.dayAt[i] > 0 ? boing(t.value, M.dayAt[i], M.dayOn[i] === 1, rm, 1.0) : 1;
    const sh = shake(t.value, M, 1, rm) + shake(t.value, M, 4, rm);
    return {
      opacity: clamp(v * 3, 0, 1),
      backgroundColor: interpolateColor(sel.value, [0, 1], [SOFT, INK]),
      transform: [{ translateX: sh }, { scale: (rm ? 1 : Math.max(0, v)) * b }],
    };
  });
  const tc = useAnimatedStyle(() => ({ color: interpolateColor(sel.value, [0, 1], [INK, '#FFFFFF']) }));
  const D = L.day;
  return (
    <Animated.View style={[{ position: 'absolute', left: D.x0 + i * D.dx - D.d / 2, top: D.y - D.d / 2, width: D.d, height: D.d, borderRadius: D.d / 2 }, box]}>
      <Pressable onPressIn={() => onToggle(i)} onPress={noop} hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }} style={st.bubbleIn}>
        <Animated.Text style={[st.day, tc]}>{DAYS[i].label}</Animated.Text>
      </Pressable>
      <Ring fx={fx} group="day" i={i} radius={D.d / 2} gx={0.4} gy={0.4} />
    </Animated.View>
  );
}

/** A full-width answer capsule (page 2 "which is most like you"). */
function LevelPill({ fx, i, onPick }: { fx: Fx; i: number; onPick: (i: number) => void }) {
  const { t, m, rm, lite } = fx;
  const G = L.level;
  const sel = useDerivedValue(() => selAmt(t.value, m.value.ns, m.value.nsPrev, m.value.nsAt, i));
  const box = useAnimatedStyle(() => {
    const M = m.value;
    const v = appear(t.value, M, 2, 0.3 + i * 0.05, rm);
    const on = M.ns === i;
    const b = on || M.nsPrev === i ? boing(t.value, M.nsAt, on, rm, 1.0) : 1;
    const f = float(t.value, i * 0.21, rm, lite.value);
    return {
      opacity: clamp(v * 3, 0, 1),
      backgroundColor: interpolateColor(sel.value, [0, 1], [SOFT, INK]),
      transform: [{ translateX: snap(shake(t.value, M, 2, rm)) }, { translateY: snap(f[1] * 0.35) }, { scale: (rm ? 1 : Math.max(0, v)) * b }],
    };
  });
  const tc = useAnimatedStyle(() => ({ color: interpolateColor(sel.value, [0, 1], [INK, '#FFFFFF']) }));
  return (
    <Animated.View style={[{ position: 'absolute', left: G.x, width: G.w, top: G.y0 + i * (G.h + G.gap), height: G.h, borderRadius: G.h / 2 }, box]}>
      <Pressable onPressIn={() => onPick(i)} onPress={noop} hitSlop={{ top: 4, bottom: 4 }} style={st.pillIn}>
        <Animated.Text style={[st.pillLabel, tc]}>{LEVELS[i].label}</Animated.Text>
      </Pressable>
      <Ring fx={fx} group="ns" i={i} radius={G.h / 2} gx={0.03} gy={0.3} />
    </Animated.View>
  );
}

function PaceChip({ fx, i, onPick }: { fx: Fx; i: number; onPick: (i: number) => void }) {
  const { t, m, rm } = fx;
  const sel = useDerivedValue(() => selAmt(t.value, m.value.pace, m.value.pacePrev, m.value.paceAt, i));
  const box = useAnimatedStyle(() => {
    const M = m.value;
    const b = M.pace === i || M.pacePrev === i ? boing(t.value, M.paceAt, M.pace === i, rm, 1.0) : 1;
    return { backgroundColor: interpolateColor(sel.value, [0, 1], [SOFT, INK]), transform: [{ scale: b }] };
  });
  const tc = useAnimatedStyle(() => ({ color: interpolateColor(sel.value, [0, 1], [INK, '#FFFFFF']) }));
  return (
    <Animated.View style={[{ position: 'absolute', left: PACE_X[i], top: L.slotY + 26, width: PACE[i].w, height: 38, borderRadius: 19 }, box]}>
      <Pressable onPressIn={() => onPick(i)} onPress={noop} hitSlop={{ top: 8, bottom: 8, left: 3, right: 3 }} style={st.bubbleIn}>
        <Animated.Text style={[st.chipT, tc]}>{PACE[i].label}</Animated.Text>
      </Pressable>
    </Animated.View>
  );
}

// ------------------------------------------------------------------ the screen

export default function LaceOnboarding() {
  const p = useLocalSearchParams<Record<string, string>>();
  const rec = p.rec === '1';
  const S = SCRIPTS[p.script ?? 'main'] ?? SCRIPTS.main;
  const evs = S.ev;
  const sysReduced = useReducedMotion();
  const rm = p.reduced !== undefined ? p.reduced === '1' : sysReduced;
  const cfg: Cfg = useMemo(() => ({ ...DEFAULT_CFG, reduced: rm ? 1 : 0 }), [rm]);

  const t = useSharedValue(0);
  const t0 = useSharedValue(-1); // first frame's timestamp: the callback is re-registered on every render, so keep the start here
  const ema = useSharedValue(16.7);
  const lite = useSharedValue(0); // 1 = frames are dropping: switch off floats and rings
  const m = useSharedValue<Marks>(START);
  const mj = useRef<Marks>(START);
  useFrameCallback((fi) => {
    'worklet';
    if (rec) {
      const g: any = globalThis;
      const tt = typeof g.__recT === 'number' ? g.__recT : 0;
      t.value = tt;
      m.value = marksAt(tt, evs);
      return;
    }
    if (t0.value < 0) t0.value = fi.timestamp;
    t.value = (fi.timestamp - t0.value) / 1000;
    const dt = fi.timeSincePreviousFrame ?? 16.7;
    ema.value = ema.value * 0.95 + Math.min(dt, 100) * 0.05;
    if (t.value > 3 && ema.value > 24 && lite.value === 0) lite.value = 1;
  });
  const fx: Fx = { t, m, rm, lite };
  const ch = useDerivedValue(() => charFrame(t.value, m.value, cfg));
  const first = useMemo(() => charFrame(0, START, cfg), [cfg]);
  const styles = useMemo(() => charStyles(0), []);
  const shapes = useMemo(() => sceneShapes(0), []);

  // React state is only a copy of the marks (for text and for which page takes taps), never a second source.
  const [ans, setAns] = useState<Marks>(START);
  useAnimatedReaction(
    () => {
      const M = m.value;
      return [M.page, M.goalOn.join(''), M.dayOn.join(''), M.ns, M.pace, M.hint, M.nudge, M.nudgeWhat].join('|');
    },
    (key, prev) => {
      if (key !== prev) runOnJS(setAns)(m.value);
    },
  );
  const [name, setName] = useState('');
  const [typed, setTyped] = useState(0);
  const input = useRef<TextInput>(null);
  useAnimatedReaction(
    () => {
      if (!rec) return -1;
      let n = 0;
      for (let i = 0; i < S.typed.length; i++) if (t.value >= S.typed[i]) n++;
      return n;
    },
    (n, prev) => {
      if (n >= 0 && n !== prev) runOnJS(setTyped)(n);
    },
  );
  const who = (rec ? S.name.slice(0, typed) : name).trim();
  const page = ans.page;

  // Every input is one event through the shared reducer, applied to the JS-side copy and then
  // published. Writes from JS reach the UI thread later, so reading m back here could drop an
  // event that was sent a moment earlier (two taps close together). mj is the only writer's copy.
  const send = (e: Omit<Ev, 'at'>) => {
    mj.current = apply(mj.current, { ...e, at: t.get() } as Ev);
    m.set(mj.current);
  };
  // picks: haptic on finger down too, and the keyboard gets out of the way
  const pick = (e: Omit<Ev, 'at'>) => {
    send(e);
    tap('light');
    if (e.k === 'goal') Keyboard.dismiss();
  };
  const next = () => {
    const before = mj.current.page;
    send({ k: 'next' });
    if (mj.current.page !== before) {
      Keyboard.dismiss();
      tap('medium');
    } else tap('light');
  };
  // Android back: page 2 goes back to page 1, like the on-screen arrow
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const M = mj.current;
      if (M.page !== 2) return M.page === 3;
      mj.current = apply(M, { k: 'back', at: t.get() });
      m.set(mj.current);
      return true;
    });
    return () => sub.remove();
  }, [m, t]);

  // "Let's go": save the answers and open the first run. Once only.
  const finish = useFinishOnboarding();
  const done = useRef(false);
  const go = () => {
    if (rec || done.current || mj.current.page !== 3) return;
    done.current = true;
    const M = mj.current;
    const goals = GOALS.filter((_, i) => M.goalOn[i]).map((g) => g.id) as NonNullable<OnboardingAnswers['goals']>;
    const answers: OnboardingAnswers = {
      name: who || 'Runner',
      goal: goals[0] ?? 'consistent',
      goals: goals.length ? goals : ['consistent'],
      runDays: DAYS.filter((_, i) => M.dayOn[i]).map((d) => d.v),
      nonstopMin: (LEVELS[M.ns]?.v ?? 10) as OnboardingAnswers['nonstopMin'],
      easyMile: (M.pace >= 0 ? PACE[M.pace].v : 'unsure') as OnboardingAnswers['easyMile'],
      units: 'mi', // miles for now; kilometers come later, in settings
    };
    finish(answers);
  };

  // ---- animated styles
  const uiStyle = useAnimatedStyle(() => ({ opacity: ch.value.ui }));
  const uiProps = useAnimatedProps(() => ({ opacity: ch.value.ui }));
  const charProps = useAnimatedProps(() => ({ opacity: ch.value.o * (ch.value.fade ?? 1) }));
  const contStyle = useAnimatedStyle(() => {
    const M = m.value;
    const s = M.pressId === 'cont' ? 1 - 0.05 * bump(t.value - M.press, 0.22) : 1;
    return { opacity: ch.value.ui, transform: [{ scale: s }] };
  });
  const irisProps = useAnimatedProps(() => {
    const [r, o] = iris(t.value, m.value, rm);
    const cx = 201;
    const cy = 437;
    const hole = r > 0.5 ? ` M ${cx} ${cy - r} A ${r} ${r} 0 1 0 ${cx} ${cy + r} A ${r} ${r} 0 1 0 ${cx} ${cy - r} Z` : '';
    return { d: `M -1200 -1200 H 1600 V 2100 H -1200 Z${hole}`, opacity: o };
  });
  const nextStyle = useAnimatedStyle(() => {
    const M = m.value;
    let a = 0;
    if (M.page === 1 || M.page === 2) a = M.pageFrom === 0 ? appear(t.value, M, 1, 0.45, rm) : 1;
    else if (M.page === 3 && M.pageFrom === 2) a = appear(t.value, M, 2, 0.1, rm);
    const ready = M.page === 3 ? 1 : canLeave(M) === 0 ? 1 : 0;
    const s = M.pressId === 'next' ? 1 - 0.05 * bump(t.value - M.press, 0.2) : 1;
    const sh = M.nudgeWhat > 0 && M.nudgeWhat !== 4 ? 0.5 * shake(t.value, M, M.nudgeWhat, rm) : 0;
    return {
      opacity: clamp(a * 3, 0, 1),
      backgroundColor: interpolateColor(ready, [0, 1], ['#C4C4C8', INK]),
      transform: [{ translateX: sh }, { scale: (rm ? 1 : Math.max(0, a)) * s }],
    };
  });
  const progStyle = useAnimatedStyle(() => {
    const M = m.value;
    let a = 0;
    if (M.page === 1 || M.page === 2) a = M.pageFrom === 0 ? appear(t.value, M, 1, 0.0, rm) : 1;
    else if (M.page === 3 && M.pageFrom === 2) a = appear(t.value, M, 2, 0.0, rm);
    return { opacity: clamp(a * 2, 0, 1) };
  });
  const useDotW = (i: number) =>
    useAnimatedStyle(() => {
      const M = m.value;
      const k = smooth(seg(t.value, M.pageAt + 0.05, M.pageAt + 0.3));
      const act = M.page === i ? (M.pageFrom === 0 ? 1 : k) : M.pageFrom === i ? 1 - k : 0;
      return { width: 6 + 12 * act, backgroundColor: interpolateColor(act, [0, 1], ['#D6D6DA', INK]) };
    });
  const d0 = useDotW(0);
  const d1 = useDotW(1);
  const d2 = useDotW(2);
  const pillStyle = useAnimatedStyle(() => {
    const M = m.value;
    const on = t.value >= M.focus && t.value < M.blur;
    const k = t.value < M.focus ? 0 : on ? smooth(seg(t.value, M.focus, M.focus + 0.12)) : smooth(1 - seg(t.value, M.blur, M.blur + 0.15));
    return { borderColor: interpolateColor(k, [0, 1], [SOFT, INK]) };
  });
  const caretStyle = useAnimatedStyle(() => {
    const M = m.value;
    const on = t.value >= M.focus && t.value < M.blur;
    let last = M.focus;
    for (let i = 0; i < M.typeAt.length; i++) if (M.typeAt[i] <= t.value) last = Math.max(last, M.typeAt[i]);
    const blink = (t.value - last) % 1.0 < 0.55 ? 1 : 0;
    return { opacity: on ? blink : 0 };
  });
  // the slot under the fitness answers: the optional mile time, once a level is picked
  const paceStyle = useAnimatedStyle(() => {
      const M = m.value;
      const show = M.ns >= 0;
      let a = 0;
      if (show && M.page === 2) {
        const at = Math.max(M.nsAt + 0.08, M.pageFrom === 1 ? M.pageAt + 0.5 : 0);
        a = rm ? smooth(seg(t.value - at, 0, 0.2)) : spring(t.value - at, 2.6, 0.6);
      } else if (show && M.page === 3 && M.pageFrom === 2) a = appear(t.value, M, 2, 0.4, rm);
      return { opacity: clamp(a * 3, 0, 1), transform: [{ translateY: rm ? 0 : (1 - Math.min(1, a)) * 10 }] };
    });
  const levelHint = useAnimatedStyle(() => {
    const M = m.value;
    const on = M.nudgeWhat === 2 && M.ns < 0 && M.page === 2;
    return { opacity: on ? smooth(seg(t.value - M.nudge, 0, 0.12)) : 0 };
  });
  // setup: three answer chips pop in around the dot, then fly into it
  const useChipStyle = (i: number, x: number, y: number) =>
    useAnimatedStyle(() => {
      const M = m.value;
      if (M.page !== 3) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0 }] };
      const t3 = t.value - M.pageAt;
      const v = rm ? smooth(seg(t3 - SETUP.chips - i * 0.06, 0, 0.22)) : spring(t3 - SETUP.chips - i * 0.06, 2.4, 0.5);
      const c0 = SETUP.catch0 + i * SETUP.gap - 0.26;
      const k = smooth(seg(t3, c0, c0 + 0.26));
      // Reduce Motion: the chips fade in place instead of flying
      const tx = rm ? 0 : (201 - x) * k;
      const ty = rm ? 0 : (L.setup.y - 96 - y) * k - 40 * Math.sin(Math.PI * k);
      const f = float(t.value, i * 0.3, rm, lite.value);
      return {
        opacity: clamp(v * 3, 0, 1) * (1 - seg(k, 0.75, 1)),
        transform: [{ translateX: tx + f[0] * (1 - k) }, { translateY: ty + f[1] * (1 - k) }, { scale: rm ? 1 : Math.max(0, v) * (1 - 0.75 * k) }],
      };
    });
  const useSetupText = (dl: number) =>
    useAnimatedStyle(() => {
      const M = m.value;
      if (M.page !== 3) return { opacity: 0, transform: [{ translateY: 12 }] };
      const k = smooth(seg(t.value - M.pageAt, dl, dl + 0.35));
      return { opacity: k, transform: [{ translateY: rm ? 0 : (1 - k) * 12 }] };
    });
  const s1 = useSetupText(SETUP.title);
  const s2 = useSetupText(SETUP.title + 0.1);
  const s3 = useSetupText(SETUP.title + 0.2);
  const goBtn = useAnimatedStyle(() => {
    const M = m.value;
    if (M.page !== 3) return { opacity: 0, transform: [{ scale: 0 }] };
    const v = rm ? smooth(seg(t.value - M.pageAt - SETUP.btn, 0, 0.22)) : spring(t.value - M.pageAt - SETUP.btn, 2.4, 0.5);
    return { opacity: clamp(v * 3, 0, 1), transform: [{ scale: rm ? 1 : Math.max(0, v) }] };
  });
  const chipPos = [
    { x: 96, y: 372 },
    { x: 300, y: 352 },
    { x: 208, y: 286 },
  ];
  const c0 = useChipStyle(0, chipPos[0].x, chipPos[0].y);
  const c1 = useChipStyle(1, chipPos[1].x, chipPos[1].y);
  const c2 = useChipStyle(2, chipPos[2].x, chipPos[2].y);
  const touchStyle = useAnimatedStyle(() => {
    if (!rec) return { opacity: 0 };
    let best = -1;
    for (let i = 0; i < S.touches.length; i++) if (S.touches[i].at <= t.value) best = i;
    if (best < 0) return { opacity: 0 };
    const tc = S.touches[best];
    const tau = t.value - tc.at;
    const o = (1 - seg(tau, 0.18, 0.42)) * smooth(seg(tau, 0, 0.04));
    return { opacity: o, transform: [{ translateX: tc.x - 22 }, { translateY: tc.y - 22 }, { scale: 0.85 + 0.25 * seg(tau, 0, 0.42) }] };
  });

  // Size from the page's own layout: on Android the window can stop short of the gesture bar,
  // and on a wide web page the app sits inside a phone frame.
  const fr = useFrame();
  const [box, setBox] = useState({ width: fr.width, height: fr.height });
  const { width, height } = box;
  // Within 3% of the design size, draw at scale 1 and let the page crop the few spare points at the edges:
  // any other scale resamples every glyph, which reads as soft or pixelated text on a phone.
  const kFit = Math.min(width / 402, height / 874);
  const k = kFit >= 0.97 && kFit <= 1.03 ? 1 : kFit;
  const ox = Math.max(0, (width / k - 402) / 2);
  const oy = Math.max(0, (height / k - 874) / 2);
  const full = { position: 'absolute' as const, left: -ox, top: -oy, width: 402 + 2 * ox, height: 874 + 2 * oy };
  const fullBox = `${-ox} ${-oy} ${402 + 2 * ox} ${874 + 2 * oy}`;

  const dayNames = DAYS.filter((_, i) => ans.dayOn[i]).map((d) => d.name);
  const pickedGoals = GOALS.filter((_, i) => ans.goalOn[i]);
  const summary = [
    pickedGoals.length === 3 ? 'All 3 goals' : pickedGoals.length === 2 ? pickedGoals.map((g) => g.word).join(' + ') : pickedGoals[0]?.title ?? '',
    dayNames.length > 3 ? `${dayNames.length} days a week` : dayNames.join(', '),
    ans.ns >= 0 ? LEVELS[ans.ns].short : '',
  ].filter(Boolean);
  const dayHint = ['Pick 2 to 5. I’ll space out the hard days.', 'Pick 1 more day.', 'Pick at least 2 days.', '5 days max. Rest days help too.'][ans.hint];

  return (
    <View
      style={[st.page, { backgroundColor: '#FFFFFF' }]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        if (Math.abs(w - width) > 0.5 || Math.abs(h - height) > 0.5) setBox({ width: w, height: h });
      }}>
      <StatusBar style="dark" />
      <View style={[st.frame, { transform: [{ scale: k }] }]}>
        {/* welcome scene */}
        <View pointerEvents="none" style={full}>
          <Svg viewBox={fullBox} style={{ width: '100%', height: '100%' }}>
            <AG animatedProps={uiProps} opacity={0}>
              {shapes.map((s, i) => (
                <SceneShape key={i} s={s} ch={ch} />
              ))}
            </AG>
          </Svg>
        </View>
        {/* welcome copy (readability pass: bigger, darker body) */}
        <Animated.View style={[st.copy, { opacity: 0 }, uiStyle]} pointerEvents="none">
          <Text style={st.h1}>Runners live about 3 years longer.</Text>
          <Text style={st.p}>Lace builds you a plan that fits your week.</Text>
          <View style={st.dots}>
            <View style={[st.dot, st.on]} />
            <View style={st.dot} />
            <View style={st.dot} />
          </View>
        </Animated.View>
        <Animated.View style={[st.btn, { opacity: 0 }, contStyle]} pointerEvents={page === 0 ? 'auto' : 'none'}>
          {/* coyote time: takes the tap as soon as the button starts to fade in */}
          <Pressable style={st.btnIn} onPressIn={() => send({ k: 'press', id: 'cont' })} onPress={() => { if (t.value > LA + 0.45) { send({ k: 'cont' }); tap('medium'); } }}>
            <Text style={st.btnT}>Continue</Text>
          </Pressable>
        </Animated.View>

        {/* progress + back (pages 1 and 2) */}
        <Animated.View pointerEvents="none" style={[st.prog, progStyle]}>
          <Animated.View style={[st.pdot, d0]} />
          <Animated.View style={[st.pdot, d1]} />
          <Animated.View style={[st.pdot, d2]} />
        </Animated.View>
        <Pop fx={fx} q={2} dl={0} style={st.back} pe={page === 2}>
          <Pressable onPress={() => send({ k: 'back' })} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={14} height={22} viewBox="0 0 14 22">
              <Path d="M 11 2 L 3 11 L 11 20" stroke={INK} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </Pressable>
        </Pop>

        {/* page 1: about you */}
        <View style={StyleSheet.absoluteFill} pointerEvents={page === 1 ? 'box-none' : 'none'}>
          <Speech fx={fx} q={1}>{'Hi there!\nWhat’s your name?'}</Speech>
          <Pop fx={fx} q={1} dl={0.14} style={[st.pillWrap, { top: L.nameY }]}>
            <Animated.View style={[st.name, pillStyle]}>
              {rec ? (
                <View style={st.nameRow}>
                  <Text style={[st.nameT, !who && { color: MUTE }]}>{who || 'Your first name'}</Text>
                  {who ? <Animated.View style={[st.caret, caretStyle]} /> : null}
                </View>
              ) : (
                <ATextInput
                  ref={input as any}
                  value={name}
                  onChangeText={(v: string) => {
                    send({ k: 'type' });
                    setName(v);
                  }}
                  onFocus={() => send({ k: 'focus' })}
                  onBlur={() => send({ k: 'blur' })}
                  placeholder="Your first name"
                  placeholderTextColor={MUTE}
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={() => Keyboard.dismiss()}
                  maxLength={24}
                  selectionColor={INK}
                  style={[st.nameT, st.input, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
                />
              )}
            </Animated.View>
            <Text style={st.help}>Or skip it. I&apos;ll call you Runner.</Text>
          </Pop>
          <Pop fx={fx} q={1} dl={0.22} origin="0% 50%" style={[st.q, { top: 356 }]} pe={false}>
            <Text style={st.qT}>What do you want from running?</Text>
            <Text style={[st.hint, { marginTop: 4 }]}>Pick one or more.</Text>
          </Pop>
          {GOALS.map((g, i) => (
            <Bubble key={g.id} fx={fx} dl={0.3 + i * 0.07} i={i} x={L.goal[i].x} y={L.goal[i].y} d={L.goal[i].d} ph={L.goal[i].ph}
              big={g.title} sub={g.sub} onPick={(j) => pick({ k: 'goal', i: j })} />
          ))}
        </View>

        {/* page 2: your running */}
        <View style={StyleSheet.absoluteFill} pointerEvents={page === 2 ? 'box-none' : 'none'}>
          <Speech fx={fx} q={2}>{who ? `Which days can you run, ${who}?` : 'Which days can you run?'}</Speech>
          {DAYS.map((_, i) => (
            <DayBubble key={i} fx={fx} i={i} onToggle={(j) => pick({ k: 'day', i: j })} />
          ))}
          <Pop fx={fx} q={2} dl={0.22} origin="0% 50%" style={[st.hintWrap, { top: L.hintY }]} pe={false}>
            <Text style={[st.hint, ans.hint > 0 && st.hintOn]}>{dayHint}</Text>
          </Pop>
          <Pop fx={fx} q={2} dl={0.26} origin="0% 50%" style={[st.q, { top: L.qY }]} pe={false}>
            <Text style={st.qT}>Which is most like you?</Text>
          </Pop>
          {LEVELS.map((_, i) => (
            <LevelPill key={i} fx={fx} i={i} onPick={(j) => pick({ k: 'level', i: j })} />
          ))}
          <Animated.View style={[st.slot, levelHint]} pointerEvents="none">
            <Text style={[st.note, st.hintOn]}>Pick the one that fits best.</Text>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, paceStyle]} pointerEvents={page === 2 && ans.ns >= 0 ? 'box-none' : 'none'}>
            <Text style={[st.hint, st.paceL, { top: L.slotY }]}>Easy mile time in minutes (optional)</Text>
            {PACE.map((_, i) => (
              <PaceChip key={i} fx={fx} i={i} onPick={(j) => pick({ k: 'pace', i: j })} />
            ))}
          </Animated.View>
        </View>

        {/* page 3: setup */}
        <View style={StyleSheet.absoluteFill} pointerEvents={page === 3 ? 'box-none' : 'none'}>
          {/* one column, so a long name that wraps pushes the lines below it down instead of covering them */}
          <View style={st.setCol} pointerEvents="none">
            <Animated.Text style={[st.setH, s1]}>{who ? `You’re all set, ${who}.` : 'You’re all set.'}</Animated.Text>
            <Animated.Text style={[st.setP, s2]}>Your 6-week plan is ready.</Animated.Text>
            <Animated.Text style={[st.setS, s3]}>{summary.join('  ·  ')}</Animated.Text>
          </View>
          {[c0, c1, c2].map((cs, i) => (
            <Animated.View key={i} style={[st.ansChip, { left: chipPos[i].x - 90, top: chipPos[i].y - 22 }, cs]}>
              <Text style={st.ansT} numberOfLines={1}>{summary[i] ?? ''}</Text>
            </Animated.View>
          ))}
          <Animated.View style={[st.btn, goBtn]} pointerEvents={page === 3 ? 'auto' : 'none'}>
            <Pressable style={st.btnIn} onPressIn={() => tap('medium')} onPress={go} accessibilityRole="button">
              <Text style={st.btnT}>Let&apos;s go</Text>
            </Pressable>
          </Animated.View>
        </View>

        {/* Next is never dead: tapped too early, it shakes what is missing (liveness, no deadlock) */}
        <Animated.View style={[st.btn, nextStyle]} pointerEvents={page === 1 || page === 2 ? 'auto' : 'none'}>
          <Pressable style={st.btnIn} onPressIn={() => send({ k: 'press', id: 'next' })} onPress={next}>
            <Text style={st.btnT}>{page === 2 ? 'Build my plan' : 'Next'}</Text>
          </Pressable>
        </Animated.View>

        {/* the character, then the black cover with the opening hole */}
        <View pointerEvents="none" style={full}>
          <Svg viewBox={fullBox} style={{ width: '100%', height: '100%' }}>
            <AG animatedProps={charProps} opacity={first.o}>
              {styles.map(([fill, stroke, w], i) => (
                <Layer key={i} ch={ch} i={i} fill={fill} stroke={stroke} w={w} d0={first.d[i]} />
              ))}
            </AG>
            <APath animatedProps={irisProps} d="M 0 0" fill={INK} fillRule="evenodd" opacity={0} />
          </Svg>
        </View>
        <Animated.View pointerEvents="none" style={[st.touch, touchStyle]} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  frame: { width: 402, height: 874 },
  copy: { position: 'absolute', left: 28, right: 28, top: 100 },
  h1: { ...TIGHT, fontWeight: '600', fontSize: 40, lineHeight: 44, letterSpacing: -0.9, color: INK, maxWidth: 346 },
  p: { ...BODY, fontWeight: '400', fontSize: 19, lineHeight: 27, letterSpacing: -0.25, color: '#3C3C41', marginTop: 14, maxWidth: 336 },
  dots: { flexDirection: 'row', gap: 7, marginTop: 26 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D6D6DA' },
  on: { width: 18, backgroundColor: INK },
  btn: { position: 'absolute', left: 24, right: 24, top: 768, height: 56, borderRadius: 28, backgroundColor: INK },
  btnIn: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  btnT: { ...BODY, fontWeight: '600', fontSize: 17, letterSpacing: -0.2, color: '#FFFFFF' },
  prog: { position: 'absolute', top: 80, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 7 },
  pdot: { height: 6, borderRadius: 3 },
  back: { position: 'absolute', left: 14, top: 61 },
  speech: { position: 'absolute', left: 120, right: 26, top: 112, backgroundColor: SOFT, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 15 },
  tail: { position: 'absolute', left: -6, top: 44, width: 18, height: 18, borderRadius: 3, backgroundColor: SOFT, transform: [{ rotate: '45deg' }] },
  speechT: { ...TIGHT, fontWeight: '600', fontSize: 24, lineHeight: 29, letterSpacing: -0.45, color: INK },
  pillWrap: { position: 'absolute', left: 26, right: 26 },
  name: { height: 64, borderRadius: 32, backgroundColor: SOFT, borderWidth: 2, borderColor: SOFT, paddingHorizontal: 24, justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  nameT: { ...BODY, fontWeight: '600', fontSize: 22, letterSpacing: -0.3, color: INK },
  input: { padding: 0, margin: 0, height: 60 },
  caret: { width: 2.5, height: 27, borderRadius: 1, backgroundColor: INK, marginLeft: 2 },
  help: { ...BODY, fontWeight: '400', fontSize: 15, lineHeight: 21, color: GREY, marginTop: 10, marginLeft: 6 },
  hintWrap: { position: 'absolute', left: 28, right: 28 },
  hint: { ...BODY, fontWeight: '400', fontSize: 13, lineHeight: 18, letterSpacing: -0.05, color: GREY },
  hintOn: { color: INK, fontWeight: '600' },
  q: { position: 'absolute', left: 28, right: 28 },
  qT: { ...TIGHT, fontWeight: '600', fontSize: 26, lineHeight: 31, letterSpacing: -0.5, color: INK },
  bubbleIn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  bubbleBig: { ...TIGHT, fontWeight: '600', fontSize: 19, lineHeight: 21, letterSpacing: -0.3, textAlign: 'center' },
  bubbleSub: { ...BODY, fontWeight: '500', fontSize: 13, lineHeight: 16, marginTop: 3, textAlign: 'center' },
  pillIn: { flex: 1, justifyContent: 'center', paddingHorizontal: 22 },
  pillLabel: { ...BODY, fontWeight: '600', fontSize: 17, letterSpacing: -0.2 },
  day: { ...BODY, fontWeight: '600', fontSize: 16 },
  chipT: { ...BODY, fontWeight: '600', fontSize: 14, letterSpacing: -0.1 },
  slot: { position: 'absolute', left: 28, right: 28, top: L.slotY + 2 },
  note: { ...BODY, fontWeight: '500', fontSize: 15, lineHeight: 21, color: GREY, textAlign: 'center' },
  paceL: { position: 'absolute', left: 0, right: 0, textAlign: 'center' },
  setCol: { position: 'absolute', left: 28, right: 28, top: 104 },
  setH: { ...TIGHT, fontWeight: '600', fontSize: 36, lineHeight: 40, letterSpacing: -0.8, color: INK },
  setP: { ...BODY, fontSize: 19, lineHeight: 27, letterSpacing: -0.25, color: '#3C3C41', marginTop: 12 },
  setS: { ...BODY, fontWeight: '500', fontSize: 15, lineHeight: 21, color: GREY, marginTop: 6 },
  ansChip: { position: 'absolute', width: 180, paddingHorizontal: 12, height: 44, borderRadius: 22, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
  ansT: { ...BODY, fontWeight: '600', fontSize: 15, color: '#FFFFFF' },
  touch: { position: 'absolute', left: 0, top: 0, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(11,11,12,0.16)', borderWidth: 1.5, borderColor: 'rgba(11,11,12,0.28)' },
});
