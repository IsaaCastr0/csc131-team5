import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, LayoutChangeEvent, Linking, Platform, Pressable, ScrollView, StyleProp, StyleSheet, TextStyle, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { paceFor, today } from '@/core/coach';
import { WEEKDAY_LONG, weekday } from '@/core/dates';
import { MILE, unitMeters } from '@/core/format';
import { WORKOUTS, type Level, type Workout } from '@/core/library';
import type { PaceKind, State, Step, Units } from '@/core/types';
import { useNow, useStore } from '@/state/store';
import { isWarmed } from '@/state/warmed';
import { makeStyles, useColors } from '@/ui/appearance';
import { useFrame } from '@/ui/frame';
import { Button, Chip, Eyebrow, FadeUp, IconName, Press, Row, StatusPill, T, tap } from '@/ui/kit';
import { Lacey } from '@/ui/lacey';
import { SPRING, STAGGER } from '@/ui/motion';
import { Breathe, Bump, PopIn } from '@/ui/moves';
import { RunMap } from '@/ui/runmap';
import { useBottomPad, useTopPad } from '@/ui/screen';
import { useSheet } from '@/ui/sheet';
import { stepsSummary, WorkoutSheet } from '@/ui/sheets';
import { num, R } from '@/ui/theme';

type Mode = 'open' | 'distance' | 'time';
type Tab = 'start' | 'guided';

// Remembered while the app is open, so the Run tab comes back the way you left it.
const memo: { tab: Tab; mode: Mode; timeS: number; distM?: number } = { tab: 'start', mode: 'time', timeS: 30 * 60 };

const TIME_PRESETS = [20, 30, 45, 60, 90].map((m) => m * 60);
const DIST_PRESETS: Record<Units, { m: number; label: string }[]> = {
  mi: [
    { m: MILE, label: '1 mi' },
    { m: 2 * MILE, label: '2 mi' },
    { m: 5000, label: '5K' },
    { m: 5 * MILE, label: '5 mi' },
    { m: 10000, label: '10K' },
  ],
  km: [
    { m: 2000, label: '2 km' },
    { m: 3000, label: '3 km' },
    { m: 5000, label: '5K' },
    { m: 8000, label: '8 km' },
    { m: 10000, label: '10K' },
  ],
};
const TIME_STEP = 5 * 60;
const TIME_MIN = 5 * 60;
const TIME_MAX = 5 * 3600;
const distStep = (u: Units) => (u === 'mi' ? MILE / 4 : 500);
const DIST_MAX = 50 * MILE;

const defaultDist = (u: Units) => (u === 'mi' ? 3 * MILE : 5000);
const fmtGoalTime = (s: number) => `${Math.floor(s / 3600)}:${String(Math.round((s % 3600) / 60)).padStart(2, '0')}`;
const fmtGoalDist = (m: number, u: Units) => (m / unitMeters(u)).toFixed(2);

export default function Start() {
  const { state } = useStore();
  const C = useColors();
  const styles = useStyles();
  const frame = useFrame();
  const sheet = useSheet();
  const top = useTopPad();
  const bottom = useBottomPad();
  const p = state.profile;
  const u: Units = p?.units ?? 'mi';

  const [tab, setTabState] = useState<Tab>(memo.tab);
  const [mode, setModeState] = useState<Mode>(memo.mode);
  const [timeS, setTimeState] = useState(memo.timeS);
  const [distM, setDistState] = useState(memo.distM ?? defaultDist(u));
  const setTab = (t: Tab) => {
    memo.tab = t;
    setTabState(t);
  };
  const setMode = (m: Mode) => {
    memo.mode = m;
    setModeState(m);
  };
  const setTime = (s: number) => {
    memo.timeS = s;
    setTimeState(s);
  };
  const setDist = (m: number) => {
    memo.distM = m;
    setDistState(m);
  };

  const perm = useLocationPermission();
  const [warmed, setWarmed] = useState(isWarmed());
  useFocusEffect(useCallback(() => setWarmed(isWarmed()), []));

  const focused = useIsFocused();
  const reduced = useReducedMotion();

  // START: Lacey hops, the circle squashes, then we go. One run per press, however fast the taps.
  const [hop, setHop] = useState(0);
  const going = useRef(false);
  const press = useSharedValue(1);
  const sx = useSharedValue(1);
  const sy = useSharedValue(1);
  const startStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: press.value * sx.value }, { scaleY: press.value * sy.value }] }));
  const start = () => {
    if (going.current) return;
    going.current = true;
    tap('medium');
    setHop((h) => h + 1);
    const params: Record<string, string> = { go: '1' };
    if (mode === 'time') Object.assign(params, { goal: 'time', target: String(timeS) });
    if (mode === 'distance') Object.assign(params, { goal: 'distance', target: String(Math.round(distM)) });
    const go = () => {
      router.push({ pathname: '/run/live', params });
      setTimeout(() => (going.current = false), 600);
    };
    if (reduced) return go();
    sx.value = withSequence(withTiming(1.07, { duration: 90 }), withSpring(1, SPRING.joy));
    sy.value = withSequence(withTiming(0.9, { duration: 90 }), withSpring(1, SPRING.joy));
    setTimeout(go, 260);
  };

  // The map fades out under Guided Runs instead of popping; it stays mounted so it keeps its place.
  const mapOn = useSharedValue(memo.tab === 'start' ? 1 : 0);
  useEffect(() => {
    mapOn.value = withTiming(tab === 'start' ? 1 : 0, { duration: 240 });
  }, [tab, mapOn]);
  const mapStyle = useAnimatedStyle(() => ({ opacity: mapOn.value }));
  const [dir, setDir] = useState(0);
  const pickTab = (t: Tab) => {
    if (t === tab) return;
    setDir(t === 'guided' ? 1 : -1);
    setTab(t);
  };

  const editGoal = () => {
    if (mode === 'time') sheet.open(<GoalEditor kind="time" value={timeS} units={u} onChange={setTime} />);
    if (mode === 'distance') sheet.open(<GoalEditor kind="distance" value={distM} units={u} onChange={setDist} />);
  };

  const showOff = perm === 'denied' && !p?.demoGps;
  const h = frame.height || 800;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, mapStyle]}>
        <RunMap granted={perm === 'granted'} style={StyleSheet.absoluteFill} dotOffset={Math.round(h * 0.06)} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, opacity: 0.22 }]} />
        <LinearGradient colors={[C.bg, C.bg, `${C.bg}00`]} locations={[0, 0.55, 1]} style={[styles.fade, { top: 0, height: top + 150 }]} />
        <LinearGradient colors={[`${C.bg}00`, `${C.bg}D9`, C.bg]} locations={[0, 0.45, 1]} style={[styles.fade, { bottom: 0, height: bottom + 260 }]} />
      </Animated.View>

      <View style={{ paddingTop: top, paddingHorizontal: 20 }}>
        <T style={styles.title} accessibilityRole="header">
          Run
        </T>
        <TextTabs value={tab} onChange={pickTab} />
      </View>

      {tab === 'start' ? (
        <SlideIn key="start" dir={dir} style={{ flex: 1, paddingBottom: bottom }}>
          <View style={styles.middle}>
            <PopIn key={mode} from={0.96}>
              {mode === 'open' ? (
                <View style={{ alignItems: 'center' }}>
                  <T style={styles.openTitle}>Open run</T>
                  <T style={styles.openSub}>No target. Stop whenever you like.</T>
                </View>
              ) : (
                <Pressable onPress={editGoal} accessibilityRole="button" accessibilityLabel={mode === 'time' ? `Time goal ${fmtGoalTime(timeS)}. Change` : `Distance goal ${fmtGoalDist(distM, u)} ${u}. Change`} style={{ alignItems: 'center' }}>
                  <SwapNumber value={mode === 'time' ? timeS : distM} text={mode === 'time' ? fmtGoalTime(timeS) : fmtGoalDist(distM, u)} style={styles.big} />
                  <View style={styles.underline} />
                  <T style={styles.bigLabel}>{mode === 'time' ? 'Hours : Minutes' : u === 'mi' ? 'Miles' : 'Kilometers'}</T>
                </Pressable>
              )}
            </PopIn>
          </View>

          {showOff && (
            <PopIn>
              <Press onPress={() => Linking.openSettings()} style={[styles.offRow, lift(C)]} accessibilityLabel="Location is off. Open Settings">
                <Ionicons name="location" size={18} color={C.danger} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '700', fontSize: 15 }}>Location is off</T>
                  <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }}>Turn it on in Settings so Lace can measure your run.</T>
                </View>
                <Ionicons name="chevron-forward" size={17} color={C.grey} />
              </Press>
            </PopIn>
          )}

          <View style={styles.controls}>
            <SpinButton icon="settings-sharp" label="Run settings" onPress={() => sheet.open(<RunSettingsSheet />)} />
            <View style={{ alignItems: 'center' }}>
              {/* Lacey ties her laces on top of the button while you pick a goal: she is getting ready with you. */}
              <Lacey mood="tie" size={88} hop={hop} active={focused && tab === 'start'} style={{ marginBottom: 6 }} />
              <Breathe on={focused}>
                <Animated.View style={startStyle}>
                  <Pressable
                    onPress={start}
                    onPressIn={() => {
                      if (!reduced) press.value = withSpring(0.95, SPRING.press);
                    }}
                    onPressOut={() => {
                      press.value = withSpring(1, SPRING.press);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Start run"
                    style={[styles.startBtn, Platform.OS === 'android' ? lift(C, true) : C.shadowFloat]}>
                    <T style={styles.startLabel}>START</T>
                  </Pressable>
                </Animated.View>
              </Breathe>
            </View>
            <Bump trigger={warmed} style={styles.sideSlot}>
              <RoundButton icon={warmed ? 'checkmark' : 'flame'} label={warmed ? 'Warmed up' : 'Warm up'} onPress={() => router.push('/warmup')} />
            </Bump>
          </View>
          <View style={{ alignItems: 'center', marginTop: 18 }}>
            <ModePicker value={mode} onChange={setMode} />
          </View>
        </SlideIn>
      ) : (
        <SlideIn key="guided" dir={dir} style={{ flex: 1 }}>
          <Guided state={state} bottom={bottom} />
        </SlideIn>
      )}
    </View>
  );
}

/** Slides the new tab's content in from the side it lives on, with a fade. */
function SlideIn({ dir, children, style }: { dir: number; children: ReactNode; style?: object }) {
  const reduced = useReducedMotion();
  const a = useSharedValue(dir === 0 ? 1 : 0);
  useEffect(() => {
    if (dir === 0) return;
    a.value = reduced ? withTiming(1, { duration: 160 }) : withSpring(1, SPRING.slide);
    return () => cancelAnimation(a);
  }, [a, dir, reduced]);
  const st = useAnimatedStyle(() => ({ opacity: a.value, transform: [{ translateX: reduced ? 0 : (1 - a.value) * 28 * dir }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** A number that rolls: the new value slides up into place when it grew, down when it shrank, and the old one leaves the other way. */
function SwapNumber({ value, text, style }: { value: number; text: string; style?: StyleProp<TextStyle> }) {
  const reduced = useReducedMotion();
  const [cur, setCur] = useState({ text, value, prev: null as string | null, dir: 1, n: 0 });
  if (text !== cur.text) setCur({ text, value, prev: cur.text, dir: value >= cur.value ? 1 : -1, n: cur.n + 1 });
  const p = useSharedValue(1);
  const d = useSharedValue(1);
  useEffect(() => {
    if (!cur.n) return;
    d.value = cur.dir;
    p.value = 0;
    p.value = withTiming(1, { duration: reduced ? 140 : 260, easing: Easing.out(Easing.cubic) });
    return () => cancelAnimation(p);
  }, [cur.n, cur.dir, reduced, p, d]);
  const travel = reduced ? 0 : 30;
  const inSt = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: d.value * (1 - p.value) * travel }] }));
  const outSt = useAnimatedStyle(() => ({ opacity: 1 - p.value, transform: [{ translateY: -d.value * p.value * travel }] }));
  return (
    <View style={{ alignItems: 'center' }}>
      <Animated.View style={inSt}>
        <T style={style}>{cur.text}</T>
      </Animated.View>
      {cur.prev !== null && (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: -200, right: -200, alignItems: 'center' }, outSt]}>
          <T style={style}>{cur.prev}</T>
        </Animated.View>
      )}
    </View>
  );
}

/** Asks for While Using on the first visit; rechecks when you come back from Settings. */
function useLocationPermission() {
  const [perm, setPerm] = useState<'granted' | 'denied' | 'unknown'>('unknown');
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let alive = true;
    const check = async (ask: boolean) => {
      try {
        let r = await Location.getForegroundPermissionsAsync();
        if (ask && r.status === 'undetermined' && r.canAskAgain) r = await Location.requestForegroundPermissionsAsync();
        if (alive) setPerm(r.granted ? 'granted' : r.status === 'undetermined' ? 'unknown' : 'denied');
      } catch {
        if (alive) setPerm('unknown');
      }
    };
    check(true);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check(false));
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return perm;
}

const TABS: { key: Tab; label: string }[] = [
  { key: 'start', label: 'Start a Run' },
  { key: 'guided', label: 'Guided Runs' },
];

/** Two text tabs; the ink underline springs from one to the other. */
function TextTabs({ value, onChange }: { value: Tab; onChange: (t: Tab) => void }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const [lay, setLay] = useState<Record<string, { x: number; w: number }>>({});
  const x = useSharedValue(0);
  const w = useSharedValue(0);
  const placed = useRef(false);
  const l = lay[value];
  useEffect(() => {
    if (!l) return;
    if (!placed.current || reduced) {
      x.value = l.x;
      w.value = l.w;
      placed.current = true;
      return;
    }
    x.value = withSpring(l.x, SPRING.slide);
    w.value = withSpring(l.w, SPRING.slide);
  }, [l, reduced, x, w]);
  const line = useAnimatedStyle(() => ({ width: w.value, transform: [{ translateX: x.value }] }));
  return (
    <View style={{ flexDirection: 'row', gap: 26, marginTop: 14, paddingBottom: 8 }} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.key === value;
        return (
          <View
            key={t.key}
            onLayout={(e: LayoutChangeEvent) => {
              const { x: lx, width } = e.nativeEvent.layout;
              setLay((prev) => ({ ...prev, [t.key]: { x: lx, w: width } }));
            }}>
            <Press onPress={() => onChange(t.key)} accessibilityLabel={t.label} scale={0.96} style={{ paddingVertical: 4 }}>
              <T style={{ fontSize: 18, fontWeight: '700', color: on ? C.ink : C.grey }}>{t.label}</T>
            </Press>
          </View>
        );
      })}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, bottom: 0, height: 2.5, borderRadius: 2, backgroundColor: C.ink }, line]} />
    </View>
  );
}

function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const C = useColors();
  const styles = useStyles();
  return (
    <Press onPress={onPress} accessibilityLabel={label} scale={0.9} style={[styles.round, lift(C)]}>
      <Ionicons name={icon} size={24} color={C.ink} />
    </Press>
  );
}

/** The settings gear turns a little each time you press it, so the press feels like it did something. */
function SpinButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const C = useColors();
  const styles = useStyles();
  const reduced = useReducedMotion();
  const turn = useSharedValue(0);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  return (
    <View style={styles.sideSlot}>
      <Press
        onPress={() => {
          if (!reduced) turn.value = withSpring(turn.value + 90, SPRING.pop);
          onPress();
        }}
        accessibilityLabel={label}
        scale={0.9}
        style={[styles.round, lift(C)]}>
        <Animated.View style={st}>
          <Ionicons name={icon} size={24} color={C.ink} />
        </Animated.View>
      </Press>
    </View>
  );
}

/** Open / Distance / Time. The ink pill slides to the pick. */
function ModePicker({ value, onChange }: { value: Mode; onChange: (m: Mode) => void }) {
  const C = useColors();
  const styles = useStyles();
  const reduced = useReducedMotion();
  const opts: { v: Mode; label: string }[] = [
    { v: 'open', label: 'Open' },
    { v: 'distance', label: 'Distance' },
    { v: 'time', label: 'Time' },
  ];
  const [lay, setLay] = useState<Record<string, { x: number; w: number }>>({});
  const x = useSharedValue(0);
  const w = useSharedValue(0);
  const placed = useRef(false);
  const l = lay[value];
  useEffect(() => {
    if (!l) return;
    if (!placed.current || reduced) {
      x.value = l.x;
      w.value = l.w;
      placed.current = true;
      return;
    }
    x.value = withSpring(l.x, SPRING.slide);
    w.value = withSpring(l.w, SPRING.slide);
  }, [l, reduced, x, w]);
  const pill = useAnimatedStyle(() => ({ width: w.value, opacity: w.value > 0 ? 1 : 0, transform: [{ translateX: x.value }] }));
  return (
    <View style={[styles.modes, lift(C)]} accessibilityRole="tablist">
      <Animated.View pointerEvents="none" style={[styles.modePill, pill]} />
      {opts.map((o) => {
        const on = o.v === value;
        return (
          <View
            key={o.v}
            onLayout={(e: LayoutChangeEvent) => {
              const { x: lx, width } = e.nativeEvent.layout;
              setLay((prev) => ({ ...prev, [o.v]: { x: lx, w: width } }));
            }}>
            <Press onPress={() => !on && onChange(o.v)} accessibilityLabel={`${o.label} goal`} scale={0.94} style={styles.mode}>
              <T style={{ fontSize: 15, fontWeight: '700', color: on ? C.onInk : C.grey }}>{o.label}</T>
            </Press>
          </View>
        );
      })}
    </View>
  );
}

// ───────── goal editor sheet

function GoalEditor({ kind, value, units, onChange }: { kind: 'time' | 'distance'; value: number; units: Units; onChange: (v: number) => void }) {
  const C = useColors();
  const styles = useStyles();
  const sheet = useSheet();
  const [v, setV] = useState(value);
  const set = (n: number) => {
    const next = kind === 'time' ? clamp(n, TIME_MIN, TIME_MAX) : clamp(n, distStep(units), DIST_MAX);
    setV(next);
    onChange(next);
    tap('light');
  };
  const step = kind === 'time' ? TIME_STEP : distStep(units);
  // Step from presets like 5K to the nearest clean quarter (or half km), not 3.36.
  const down = () => set(Math.ceil(v / step - 1e-6) * step - step);
  const up = () => set(Math.floor(v / step + 1e-6) * step + step);
  const presets = kind === 'time' ? TIME_PRESETS.map((s) => ({ m: s, label: s >= 3600 ? fmtGoalTime(s) + ' h' : `${s / 60} min` })) : DIST_PRESETS[units];
  return (
    <View>
      <Eyebrow style={{ fontSize: 12, letterSpacing: 1.3 }}>{kind === 'time' ? 'Time goal' : 'Distance goal'}</Eyebrow>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
        <Press onPress={down} accessibilityLabel={kind === 'time' ? 'Five minutes less' : 'Less distance'} style={styles.stepBtn}>
          <Ionicons name="remove" size={26} color={C.ink} />
        </Press>
        <View style={{ alignItems: 'center' }}>
          <Bump trigger={v} amount={0.08}>
            <T style={[styles.editValue, num]}>{kind === 'time' ? fmtGoalTime(v) : fmtGoalDist(v, units)}</T>
          </Bump>
          <T style={{ color: C.grey, fontSize: 15 }}>{kind === 'time' ? 'Hours : Minutes' : units === 'mi' ? 'Miles' : 'Kilometers'}</T>
        </View>
        <Press onPress={up} accessibilityLabel={kind === 'time' ? 'Five minutes more' : 'More distance'} style={styles.stepBtn}>
          <Ionicons name="add" size={26} color={C.ink} />
        </Press>
      </Row>
      <Row style={{ gap: 8, marginTop: 22, flexWrap: 'wrap', justifyContent: 'center' }}>
        {presets.map((pr, i) => {
          const on = Math.abs(pr.m - v) < 1;
          return (
            <PopIn key={pr.label} delay={80 + i * STAGGER}>
              <Press onPress={() => set(pr.m)} accessibilityLabel={pr.label} scale={0.93} style={[styles.preset, on && { backgroundColor: C.ink }]}>
                <T style={{ fontWeight: '700', fontSize: 15, color: on ? C.onInk : C.ink }}>{pr.label}</T>
              </Press>
            </PopIn>
          );
        })}
      </Row>
      <Button style={{ marginTop: 24 }} label="Done" onPress={() => sheet.close()} />
    </View>
  );
}

// ───────── run settings sheet

function RunSettingsSheet() {
  const { state, dispatch } = useStore();
  const C = useColors();
  const p = state.profile;
  if (!p) return null;
  const rows: { label: string; sub: string; on: boolean; key: 'voice' | 'autoPause' | 'demoGps' }[] = [
    { label: 'Voice coaching', sub: 'Spoken cues for steps and splits', on: p.voice, key: 'voice' },
    { label: 'Auto-pause', sub: 'Stops the clock at crossings', on: p.autoPause, key: 'autoPause' },
    { label: 'Demo GPS', sub: 'Replays a route for indoor testing', on: p.demoGps, key: 'demoGps' },
  ];
  return (
    <View>
      <Eyebrow style={{ fontSize: 12, letterSpacing: 1.3 }}>Run settings</Eyebrow>
      <View style={{ marginTop: 10 }}>
        {rows.map((r, i) => (
          <Press
            key={r.key}
            onPress={() => dispatch({ type: 'settingsChanged', patch: { [r.key]: !r.on } })}
            accessibilityLabel={r.label}
            scale={0.99}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: C.line }}>
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 16, fontWeight: '600' }}>{r.label}</T>
              <T style={{ color: C.grey, fontSize: 13, marginTop: 2 }}>{r.sub}</T>
            </View>
            <Switch on={r.on} />
          </Press>
        ))}
      </View>
    </View>
  );
}

function Switch({ on }: { on: boolean }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const k = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    k.value = reduced ? (on ? 1 : 0) : withSpring(on ? 1 : 0, SPRING.slide);
  }, [on, reduced, k]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: k.value * 20 }] }));
  return (
    <View accessibilityRole="switch" accessibilityState={{ checked: on }} style={{ width: 50, height: 30, borderRadius: 15, backgroundColor: on ? C.ink : C.fill2, padding: 2, justifyContent: 'center' }}>
      <Animated.View style={[{ width: 26, height: 26, borderRadius: 13, backgroundColor: on ? C.onInk : C.scheme === 'dark' ? C.ink : C.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 }, knob]} />
    </View>
  );
}

// ───────── guided runs

const LEVELS: Level[] = ['Beginner', 'Intermediate', 'Advanced'];
const TYPE_ICON: Record<string, IconName> = {
  runwalk: 'walk',
  easy: 'leaf',
  benchmark: 'stopwatch',
  strides: 'flash',
  tempo: 'speedometer',
  hills: 'trending-up',
  intervals: 'repeat',
  long: 'infinite',
  recovery: 'leaf',
};

function minutesFor(steps: Step[], state: State, now: number) {
  let s = 0;
  for (const st of steps) {
    if (st.durationS) s += st.durationS;
    else if (st.distanceM) {
      const [a, b] = paceFor(state, (st.pace ?? 'easy') as PaceKind, now);
      s += (st.distanceM / 1000) * ((a + b) / 2);
    }
  }
  return Math.max(5, Math.round(s / 300) * 5);
}

function Guided({ state, bottom }: { state: State; bottom: number }) {
  const now = useNow();
  const C = useColors();
  const styles = useStyles();
  const sheet = useSheet();
  const t = today(state, now);
  const u = state.profile?.units ?? 'mi';

  let todayCard: ReactNode = null;
  if (t.kind === 'session') {
    const s = t.session;
    todayCard = (
      <View style={[styles.todayCard, C.shadow]}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Eyebrow style={{ fontSize: 12, letterSpacing: 1.3 }}>Today's plan</Eyebrow>
          {t.done ? <StatusPill label="Done" /> : t.carried ? <StatusPill label="Moved here" tone="today" icon="arrow-redo" /> : null}
        </Row>
        <T style={styles.todayTitle}>{s.title}</T>
        <T style={{ color: C.grey, fontSize: 15, lineHeight: 20, marginTop: 4 }} numberOfLines={2}>
          {t.why}
        </T>
        <Row style={{ gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
          <Chip icon="layers" label={stepsSummary(s.steps, u)} />
          <Chip icon="time" label={`${s.estMinutes} min`} />
        </Row>
        {t.done ? (
          s.runId ? <Button style={{ marginTop: 16 }} kind="secondary" label="See the run" onPress={() => router.push(`/run/${s.runId}`)} /> : null
        ) : (
          <Button style={{ marginTop: 16 }} icon="play" label="Start today's run" onPress={() => router.push({ pathname: '/run/live', params: { sessionId: s.id } })} />
        )}
      </View>
    );
  } else if (t.kind === 'rest') {
    todayCard = (
      <View style={[styles.todayCard, C.shadow]}>
        <Eyebrow style={{ fontSize: 12, letterSpacing: 1.3 }}>Today's plan</Eyebrow>
        <T style={styles.todayTitle}>Rest day</T>
        <T style={{ color: C.grey, fontSize: 15, lineHeight: 20, marginTop: 4 }}>
          {t.next ? `Next: ${t.next.title} on ${WEEKDAY_LONG[weekday(t.next.date)]}. Pick a workout below if you want to move anyway.` : 'Pick any workout below.'}
        </T>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: bottom }} showsVerticalScrollIndicator={false}>
      <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', gap: 22 }}>
        {todayCard && <PopIn>{todayCard}</PopIn>}
        {LEVELS.map((level, li) => {
          const base = (todayCard ? 90 : 0) + li * 110;
          return (
            <FadeUp key={level} delay={base}>
              <T style={styles.levelTitle}>{level}</T>
              <View style={[styles.list, C.shadow]}>
                {WORKOUTS.filter((w) => w.level === level).map((w, i, arr) => (
                  <FadeUp key={w.id} delay={base + 40 + i * STAGGER}>
                    <WorkoutRow w={w} minutes={minutesFor(w.steps, state, now)} last={i === arr.length - 1} onPress={() => sheet.open(<WorkoutSheet w={w} state={state} now={now} />)} />
                  </FadeUp>
                ))}
              </View>
            </FadeUp>
          );
        })}
      </View>
    </ScrollView>
  );
}

function WorkoutRow({ w, minutes, last, onPress }: { w: Workout; minutes: number; last: boolean; onPress: () => void }) {
  const C = useColors();
  return (
    <View>
      <Press onPress={onPress} accessibilityLabel={`${w.title}, about ${minutes} minutes`} scale={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={TYPE_ICON[w.type] ?? 'walk'} size={20} color={C.ink} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T style={{ fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
            {w.title}
          </T>
          <T style={{ color: C.grey, fontSize: 13, lineHeight: 18, marginTop: 2 }} numberOfLines={2}>
            {w.blurb}
          </T>
        </View>
        <T style={[{ color: C.ink2, fontSize: 14, fontWeight: '600' }, num]}>{`${minutes} min`}</T>
      </Press>
      {!last && <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginLeft: 74 }} />}
    </View>
  );
}

// Android draws a pale box around boxShadow views that sit over the map fade, so it gets a plain elevation shadow.
const lift = (C: { shadow: object }, float = false) => (Platform.OS === 'android' ? { elevation: float ? 10 : 4 } : C.shadow);

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}

const useStyles = makeStyles((C) => ({
  fade: { position: 'absolute', left: 0, right: 0 },
  title: { color: C.ink, fontSize: 36, fontWeight: '800', letterSpacing: -1.2 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 12 },
  big: { ...num, color: C.ink, fontSize: 104, lineHeight: 112, fontWeight: '900', letterSpacing: -4 },
  underline: { width: 250, height: 3, borderRadius: 2, backgroundColor: C.ink, marginTop: 2 },
  bigLabel: { color: C.ink2, fontSize: 18, fontWeight: '500', marginTop: 10 },
  openTitle: { color: C.ink, fontSize: 34, fontWeight: '800', letterSpacing: -1 },
  openSub: { color: C.ink2, fontSize: 16, marginTop: 6 },
  offRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginBottom: 16, padding: 14, borderRadius: R.tile, backgroundColor: C.card },
  controls: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 28 },
  // side buttons line up with the START circle's middle, not with Lacey on top of it
  sideSlot: { marginBottom: (150 - 62) / 2 },
  startBtn: { width: 150, height: 150, borderRadius: 75, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  startLabel: { color: C.onInk, fontSize: 30, fontWeight: '900', letterSpacing: 0.5 },
  round: { width: 62, height: 62, borderRadius: 31, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  modes: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 999, padding: 4 },
  modePill: { position: 'absolute', top: 4, bottom: 4, left: 0, borderRadius: 999, backgroundColor: C.ink },
  mode: { height: 38, paddingHorizontal: 18, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  stepBtn: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  editValue: { color: C.ink, fontSize: 64, lineHeight: 70, fontWeight: '900', letterSpacing: -2.5 },
  preset: { height: 40, paddingHorizontal: 16, borderRadius: 999, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  todayCard: { backgroundColor: C.card, borderRadius: R.cardLg, padding: 20 },
  todayTitle: { color: C.ink, fontSize: 30, fontWeight: '800', letterSpacing: -1, marginTop: 8 },
  levelTitle: { color: C.ink, fontSize: 20, fontWeight: '800', letterSpacing: -0.4, marginBottom: 10, paddingHorizontal: 4 },
  list: { backgroundColor: C.card, borderRadius: R.card, overflow: 'hidden' },
}));
