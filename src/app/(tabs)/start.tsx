import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { paceFor, today } from '@/core/coach';
import { WEEKDAY_LONG, weekday } from '@/core/dates';
import { MILE, unitMeters } from '@/core/format';
import { WORKOUTS, type Level, type Workout } from '@/core/library';
import type { PaceKind, State, Step, Units } from '@/core/types';
import { useNow, useStore } from '@/state/store';
import { isWarmed } from '@/state/warmed';
import { makeStyles, useColors } from '@/ui/appearance';
import { useFrame } from '@/ui/frame';
import { Button, Chip, Eyebrow, IconName, Press, Row, StatusPill, T, tap } from '@/ui/kit';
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

  const start = () => {
    tap('heavy');
    const params: Record<string, string> = { go: '1' };
    if (mode === 'time') Object.assign(params, { goal: 'time', target: String(timeS) });
    if (mode === 'distance') Object.assign(params, { goal: 'distance', target: String(Math.round(distM)) });
    router.push({ pathname: '/run/live', params });
  };

  const editGoal = () => {
    if (mode === 'time') sheet.open(<GoalEditor kind="time" value={timeS} units={u} onChange={setTime} />);
    if (mode === 'distance') sheet.open(<GoalEditor kind="distance" value={distM} units={u} onChange={setDist} />);
  };

  const showOff = perm === 'denied' && !p?.demoGps;
  const h = frame.height || 800;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {tab === 'start' && (
        <>
          <RunMap granted={perm === 'granted'} style={StyleSheet.absoluteFill} dotOffset={Math.round(h * 0.06)} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, opacity: 0.22 }]} />
          <LinearGradient pointerEvents="none" colors={[C.bg, C.bg, `${C.bg}00`]} locations={[0, 0.55, 1]} style={[styles.fade, { top: 0, height: top + 150 }]} />
          <LinearGradient pointerEvents="none" colors={[`${C.bg}00`, `${C.bg}D9`, C.bg]} locations={[0, 0.45, 1]} style={[styles.fade, { bottom: 0, height: bottom + 260 }]} />
        </>
      )}

      <View style={{ paddingTop: top, paddingHorizontal: 20 }}>
        <T style={styles.title} accessibilityRole="header">
          Run
        </T>
        <Row style={{ gap: 26, marginTop: 14 }}>
          <TextTab label="Start a Run" on={tab === 'start'} onPress={() => setTab('start')} />
          <TextTab label="Guided Runs" on={tab === 'guided'} onPress={() => setTab('guided')} />
        </Row>
      </View>

      {tab === 'start' ? (
        <View style={{ flex: 1, paddingBottom: bottom }}>
          <View style={styles.middle}>
            {mode === 'open' ? (
              <View style={{ alignItems: 'center' }}>
                <T style={styles.openTitle}>Open run</T>
                <T style={styles.openSub}>No target. Stop whenever you like.</T>
              </View>
            ) : (
              <Pressable onPress={editGoal} accessibilityRole="button" accessibilityLabel={mode === 'time' ? `Time goal ${fmtGoalTime(timeS)}. Change` : `Distance goal ${fmtGoalDist(distM, u)} ${u}. Change`} style={{ alignItems: 'center' }}>
                <T style={styles.big}>{mode === 'time' ? fmtGoalTime(timeS) : fmtGoalDist(distM, u)}</T>
                <View style={styles.underline} />
                <T style={styles.bigLabel}>{mode === 'time' ? 'Hours : Minutes' : u === 'mi' ? 'Miles' : 'Kilometers'}</T>
              </Pressable>
            )}
          </View>

          {showOff && (
            <Press onPress={() => Linking.openSettings()} style={[styles.offRow, lift(C)]} accessibilityLabel="Location is off. Open Settings">
              <Ionicons name="location" size={18} color={C.danger} />
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '700', fontSize: 15 }}>Location is off</T>
                <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }}>Turn it on in Settings so Lace can measure your run.</T>
              </View>
              <Ionicons name="chevron-forward" size={17} color={C.grey} />
            </Press>
          )}

          <View style={styles.controls}>
            <RoundButton icon="settings-sharp" label="Run settings" onPress={() => sheet.open(<RunSettingsSheet />)} />
            <Pressable onPress={start} accessibilityRole="button" accessibilityLabel="Start run" style={({ pressed }) => [styles.startBtn, Platform.OS === 'android' ? lift(C, true) : C.shadowFloat, pressed && { transform: [{ scale: 0.96 }] }]}>
              <T style={styles.startLabel}>START</T>
            </Pressable>
            <RoundButton icon={warmed ? 'checkmark' : 'flame'} label={warmed ? 'Warmed up' : 'Warm up'} onPress={() => router.push('/warmup')} />
          </View>
          <View style={{ alignItems: 'center', marginTop: 18 }}>
            <ModePicker value={mode} onChange={setMode} />
          </View>
        </View>
      ) : (
        <Guided state={state} bottom={bottom} />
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

function TextTab({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const C = useColors();
  return (
    <Press onPress={onPress} accessibilityLabel={label} scale={0.97} style={{ paddingVertical: 4 }}>
      <T style={{ fontSize: 18, fontWeight: on ? '700' : '500', color: on ? C.ink : C.grey }}>{label}</T>
      <View style={{ height: 2.5, borderRadius: 2, marginTop: 6, backgroundColor: on ? C.ink : 'transparent' }} />
    </Press>
  );
}

function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const C = useColors();
  const styles = useStyles();
  return (
    <Press onPress={onPress} accessibilityLabel={label} scale={0.92} style={[styles.round, lift(C)]}>
      <Ionicons name={icon} size={24} color={C.ink} />
    </Press>
  );
}

function ModePicker({ value, onChange }: { value: Mode; onChange: (m: Mode) => void }) {
  const C = useColors();
  const styles = useStyles();
  const opts: { v: Mode; label: string }[] = [
    { v: 'open', label: 'Open' },
    { v: 'distance', label: 'Distance' },
    { v: 'time', label: 'Time' },
  ];
  return (
    <View style={[styles.modes, lift(C)]} accessibilityRole="tablist">
      {opts.map((o) => {
        const on = o.v === value;
        return (
          <Press
            key={o.v}
            onPress={() => onChange(o.v)}
            accessibilityLabel={`${o.label} goal`}
            scale={0.95}
            style={[styles.mode, on && { backgroundColor: C.ink }]}>
            <T style={{ fontSize: 15, fontWeight: '700', color: on ? C.onInk : C.grey }}>{o.label}</T>
          </Press>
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
          <T style={[styles.editValue, num]}>{kind === 'time' ? fmtGoalTime(v) : fmtGoalDist(v, units)}</T>
          <T style={{ color: C.grey, fontSize: 15 }}>{kind === 'time' ? 'Hours : Minutes' : units === 'mi' ? 'Miles' : 'Kilometers'}</T>
        </View>
        <Press onPress={up} accessibilityLabel={kind === 'time' ? 'Five minutes more' : 'More distance'} style={styles.stepBtn}>
          <Ionicons name="add" size={26} color={C.ink} />
        </Press>
      </Row>
      <Row style={{ gap: 8, marginTop: 22, flexWrap: 'wrap', justifyContent: 'center' }}>
        {presets.map((pr) => {
          const on = Math.abs(pr.m - v) < 1;
          return (
            <Press key={pr.label} onPress={() => set(pr.m)} accessibilityLabel={pr.label} scale={0.95} style={[styles.preset, on && { backgroundColor: C.ink }]}>
              <T style={{ fontWeight: '700', fontSize: 15, color: on ? C.onInk : C.ink }}>{pr.label}</T>
            </Press>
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
  return (
    <View accessibilityRole="switch" accessibilityState={{ checked: on }} style={{ width: 50, height: 30, borderRadius: 15, backgroundColor: on ? C.good : C.fill2, padding: 2, justifyContent: 'center', alignItems: on ? 'flex-end' : 'flex-start' }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: on ? C.onInk : C.scheme === 'dark' ? C.ink : C.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 }} />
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
        {todayCard}
        {LEVELS.map((level) => (
          <View key={level}>
            <T style={styles.levelTitle}>{level}</T>
            <View style={[styles.list, C.shadow]}>
              {WORKOUTS.filter((w) => w.level === level).map((w, i, arr) => (
                <WorkoutRow key={w.id} w={w} minutes={minutesFor(w.steps, state, now)} last={i === arr.length - 1} onPress={() => sheet.open(<WorkoutSheet w={w} state={state} now={now} />)} />
              ))}
            </View>
          </View>
        ))}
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
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 },
  big: { ...num, color: C.ink, fontSize: 104, lineHeight: 112, fontWeight: '900', letterSpacing: -4 },
  underline: { width: 250, height: 3, borderRadius: 2, backgroundColor: C.ink, marginTop: 2 },
  bigLabel: { color: C.ink2, fontSize: 18, fontWeight: '500', marginTop: 10 },
  openTitle: { color: C.ink, fontSize: 34, fontWeight: '800', letterSpacing: -1 },
  openSub: { color: C.ink2, fontSize: 16, marginTop: 6 },
  offRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginBottom: 16, padding: 14, borderRadius: R.tile, backgroundColor: C.card },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28 },
  startBtn: { width: 150, height: 150, borderRadius: 75, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  startLabel: { color: C.onInk, fontSize: 30, fontWeight: '900', letterSpacing: 0.5 },
  round: { width: 62, height: 62, borderRadius: 31, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  modes: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 999, padding: 4 },
  mode: { height: 38, paddingHorizontal: 18, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  stepBtn: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  editValue: { color: C.ink, fontSize: 64, lineHeight: 70, fontWeight: '900', letterSpacing: -2.5 },
  preset: { height: 40, paddingHorizontal: 16, borderRadius: 999, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  todayCard: { backgroundColor: C.card, borderRadius: R.cardLg, padding: 20 },
  todayTitle: { color: C.ink, fontSize: 30, fontWeight: '800', letterSpacing: -1, marginTop: 8 },
  levelTitle: { color: C.ink, fontSize: 20, fontWeight: '800', letterSpacing: -0.4, marginBottom: 10, paddingHorizontal: 4 },
  list: { backgroundColor: C.card, borderRadius: R.card, overflow: 'hidden' },
}));
