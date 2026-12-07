import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { live, paceFor } from '@/core/coach';
import { demoPath, demoRunner, loopPath } from '@/core/demo';
import { fmtDelta, fmtDist, fmtDuration, fmtPace, fmtPaceRange, fmtStepAmount } from '@/core/format';
import { WORKOUTS } from '@/core/library';
import type { Fix, LatLng, Step } from '@/core/types';
import { startRunGps, stopRunGps } from '@/state/gps';
import { lab } from '@/state/lab';
import { uid, useStore } from '@/state/store';
import { hush, say } from '@/state/voice';
import { isWarmed, markWarmed } from '@/state/warmed';
import { makeStyles, useColors } from '@/ui/appearance';
import { LiveMap } from '@/ui/livemap';
import { useFrame } from '@/ui/frame';
import { Press, Row, T, tap } from '@/ui/kit';
import { Paywall, stepsSummary } from '@/ui/sheets';
import { useSheet } from '@/ui/sheet';

const native = Platform.OS !== 'web';
type Source = { now: () => number; stop: (how?: 'finished' | 'discarded') => void; setPaused: (p: boolean) => void };

export default function LiveRun() {
  const { state, dispatch } = useStore();
  const params = useLocalSearchParams<{ sessionId?: string; workoutId?: string }>();
  const frame = useFrame();
  const sheet = useSheet();
  const C = useColors();
  const styles = useStyles();
  const p = state.profile!;
  const u = p.units;
  const session = state.plan?.sessions.find((s) => s.id === params.sessionId);
  const workout = WORKOUTS.find((w) => w.id === params.workoutId);
  const steps: Step[] = session?.steps ?? workout?.steps ?? [];
  const title = session?.title ?? workout?.title ?? 'Free run';

  const [count, setCount] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [confirmShort, setConfirmShort] = useState(false);
  const [gpsFix, setGpsFix] = useState<Fix | null>(null);
  const [gpsDenied, setGpsDenied] = useState(false);
  /** 'foreground' means GPS stops when the phone locks. */
  const [gpsHow, setGpsHow] = useState<'background' | 'foreground' | 'failed' | null>(null);
  const [speed, setSpeed] = useState(5);
  const [warmed, setWarmed] = useState(false);
  const [planned, setPlanned] = useState<LatLng[] | undefined>();
  const hrRef = useRef(84);
  useFocusEffect(useCallback(() => setWarmed(isWarmed()), []));
  const demo = p.demoGps || gpsDenied;
  const source = useRef<Source | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const spoken = useRef(0);
  const L = live(state);

  // Keep the screen awake while this screen is open.
  useEffect(() => {
    activateKeepAwakeAsync('run').catch(() => {});
    return () => {
      deactivateKeepAwake('run').catch(() => {});
    };
  }, []);

  // Warm GPS up on the ready screen so the first fix is good. The run GPS takes over once running.
  const running = !!state.active;
  useEffect(() => {
    if (p.demoGps || running) return;
    let sub: Location.LocationSubscription | undefined;
    (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== 'granted') return setGpsDenied(true);
        sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 }, (loc) => {
          const fix = { t: loc.timestamp, lat: loc.coords.latitude, lng: loc.coords.longitude, acc: loc.coords.accuracy ?? 50 };
          setGpsFix(fix);
        });
      } catch {
        setGpsDenied(true);
      }
    })();
    return () => sub?.remove();
  }, [p.demoGps, running]);

  const startSource = () => {
    if (demo) {
      const best = [...state.routes].sort((a, b) => b.runIds.length - a.runIds.length)[0];
      const path: LatLng[] = best?.track.length ? closeLoop(best.track) : gpsFix ? loopPath([gpsFix.lat, gpsFix.lng], 5000, 3) : demoPath('park');
      setPlanned(path);
      const runner = demoRunner(path, Math.floor(Math.random() * 1000));
      let vt = Date.now();
      let paused = false;
      const timer = setInterval(() => {
        vt += 1000;
        const s = stateRef.current;
        const l = live(s);
        const kind = s.active?.steps[s.active.stepIndex]?.pace ?? 'easy';
        const [a, b] = paceFor(s, kind === 'walk' ? 'recovery' : kind, vt);
        const pace = kind === 'walk' ? 720 : (a + b) / 2;
        dispatch({ type: 'sampled', fix: runner.step(vt, paused || l?.phase === 'paused' ? undefined : pace) });
      }, 1000 / speedRef.current);
      source.current = { now: () => vt, stop: () => clearInterval(timer), setPaused: (x) => (paused = x) };
    } else {
      const timer = setInterval(() => dispatch({ type: 'ticked', now: Date.now() }), 1000);
      const runId = stateRef.current.active?.id ?? 'unknown';
      startRunGps({
        runId,
        onFix: (fix) => {
          setGpsFix(fix);
          if (stateRef.current.active?.id === runId) dispatch({ type: 'sampled', fix });
        },
      }).then(setGpsHow);
      source.current = {
        now: () => Date.now(),
        stop: (how) => {
          clearInterval(timer);
          stopRunGps(how ?? 'detached');
        },
        setPaused: () => {},
      };
    }
  };
  const speedRef = useRef(speed);
  speedRef.current = speed;

  // A run restored after the app closed resumes its source.
  useEffect(() => {
    if (state.active && !source.current) startSource();
    return () => source.current?.stop();
  }, []);

  // Speak and buzz new cues.
  useEffect(() => {
    const cues = L?.cues ?? [];
    const fresh = cues.filter((c) => c.id > spoken.current);
    if (!fresh.length) return;
    spoken.current = fresh[fresh.length - 1].id;
    tap(fresh.some((c) => c.kind === 'step') ? 'heavy' : 'medium');
    if (p.voice) say(fresh[fresh.length - 1].text);
  }, [L?.cues]);

  const begin = () => {
    tap('medium');
    // Onboarding test: tapping Start is the finish line. Save the time and skip the run.
    const result = lab.stop();
    if (result) {
      lab.save(result).then(() => router.replace({ pathname: '/lab', params: { done: String(result.seconds) } }));
      return;
    }
    setCount(3);
  };
  useEffect(() => {
    if (count === null) return;
    if (count === 0) {
      setCount(null);
      markWarmed(false);
      dispatch({ type: 'runStarted', now: Date.now(), id: uid(), sessionId: session?.id, workout: workout ? { title: workout.title, type: workout.type, steps: workout.steps } : undefined });
      startSource();
      tap('success');
      return;
    }
    if (p.voice) say(String(count), 1.1);
    const t = setTimeout(() => setCount((c) => (c === null ? null : c - 1)), 900);
    return () => clearTimeout(t);
  }, [count]);

  const clock = () => source.current?.now() ?? Date.now();
  const pause = () => {
    dispatch({ type: 'paused', now: clock() });
    source.current?.setPaused(true);
    tap('medium');
  };
  const resume = () => {
    dispatch({ type: 'resumed', now: clock() });
    source.current?.setPaused(false);
    tap('medium');
  };
  const finish = (force = false) => {
    if (!force && (L?.distanceM ?? 0) < 100) return setConfirmShort(true);
    const id = state.active!.id;
    source.current?.stop('finished');
    source.current = null;
    hush();
    dispatch({ type: 'runFinished', now: clock() });
    tap('success');
    router.replace({ pathname: '/run/[id]', params: { id, fresh: '1' } });
  };
  const discard = () => {
    source.current?.stop('discarded');
    source.current = null;
    dispatch({ type: 'runDiscarded' });
    router.replace('/');
  };

  const top = frame.insets.top + 8;
  const bottom = frame.insets.bottom + 18;
  const wrap = frame.mode === 'web' ? { maxWidth: 520, width: '100%' as const, alignSelf: 'center' as const } : undefined;

  // ───────── ready
  if (!L) {
    return (
      <View style={[styles.screen]}>
        <View style={[{ flex: 1, paddingTop: top, paddingBottom: bottom, paddingHorizontal: 20 }, wrap]}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Press onPress={() => router.back()} style={styles.roundBtn} accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={C.ink} />
            </Press>
            <GpsPill demo={demo} speed={speed} onSpeed={() => setSpeed((s) => (s === 1 ? 5 : s === 5 ? 20 : 1))} fix={gpsFix} />
          </Row>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 26 }} showsVerticalScrollIndicator={false}>
            <T style={styles.eyebrow}>{session ? 'Today’s session' : workout ? `${workout.level} workout` : 'Free run'}</T>
            <T style={{ color: C.ink, fontSize: 46, fontWeight: '800', letterSpacing: -1.8, marginTop: 8 }}>{title}</T>
            <T style={{ color: C.grey, fontSize: 16, lineHeight: 22, marginTop: 6 }}>{session?.why ?? workout?.blurb ?? 'No targets, just run. Distance, pace and splits are recorded.'}</T>
            {steps.length > 0 && (
              <View style={styles.card}>
                {compactSteps(steps).map((line, i) => (
                  <Row key={i} style={{ justifyContent: 'space-between', paddingVertical: 9, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: C.line }}>
                    <T style={{ color: C.ink, fontSize: 15, fontWeight: '600' }}>{line.label}</T>
                    <T style={{ color: C.grey, fontSize: 15, fontVariant: ['tabular-nums'] }}>{line.pace ? fmtPaceRange(paceFor(state, line.pace, Date.now()), u) : ''}</T>
                  </Row>
                ))}
              </View>
            )}
            <Press onPress={() => router.push({ pathname: '/warmup', params: { sessionId: params.sessionId ?? '', workoutId: params.workoutId ?? '' } })} style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 14 }]}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: warmed ? C.goodBg : C.fill, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={warmed ? 'checkmark' : 'body'} size={22} color={warmed ? C.goodInk : C.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <T style={{ color: C.ink, fontWeight: '700', fontSize: 16 }}>{warmed ? 'Warmed up' : 'Warm up first'}</T>
                <T style={{ color: C.grey, marginTop: 2 }}>{warmed ? 'Legs are ready. Go.' : '7 dynamic drills · 4 min, guided'}</T>
              </View>
              {!warmed && <Ionicons name="chevron-forward" size={18} color={C.grey2} />}
            </Press>
          </ScrollView>
          <View style={{ alignItems: 'center', paddingTop: 10 }}>
            <Press onPress={begin} style={styles.goBtn} scale={0.93} accessibilityLabel="Start run">
              <T style={{ color: C.onInk, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 }}>GO</T>
            </Press>
          </View>
        </View>
        {count !== null && <Countdown n={count} />}
      </View>
    );
  }

  // ───────── recording
  const paused = L.phase !== 'running';
  const step = L.step;
  const guidance = paused ? undefined : L.guidance === 'on' ? { text: 'On pace', color: C.goodInk } : L.guidance === 'fast' ? { text: 'Ease off a little', color: C.warn } : L.guidance === 'slow' ? { text: 'Pick it up', color: C.warn } : undefined;
  const ghost = L.ghost;
  const here = state.active?.last ? ([state.active.last.lat, state.active.last.lng] as LatLng) : undefined;
  const bodyStats = bodyStatsOf(L, hrRef);
  return (
    <View style={styles.screen}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[{ flexGrow: 1, paddingTop: top, paddingBottom: bottom, paddingHorizontal: 20 }, wrap]} showsVerticalScrollIndicator={false}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Press onPress={() => setLocked(true)} style={styles.roundBtn} accessibilityLabel="Lock screen">
            <Ionicons name="lock-open" size={19} color={C.ink} />
          </Press>
          <View style={{ alignItems: 'center', flex: 1 }}>
            <T style={{ color: C.ink, fontWeight: '700', fontSize: 16 }} numberOfLines={1}>
              {L.title}
            </T>
            {L.phase === 'autopaused' ? <T style={{ color: C.warn, fontWeight: '700', fontSize: 13, marginTop: 1 }}>Auto-paused</T> : L.phase === 'paused' ? <T style={{ color: C.warn, fontWeight: '700', fontSize: 13, marginTop: 1 }}>Paused</T> : <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }}>Recording</T>}
          </View>
          <GpsPill demo={demo} speed={speed} fix={null} quality={L.gps} note={gpsHow === 'foreground' ? 'stops if locked' : undefined} />
        </Row>

        <View style={{ alignItems: 'center', marginTop: 6 }}>
          <T style={styles.eyebrow}>Time</T>
          <T style={[styles.hero, paused && { opacity: 0.45 }]} accessibilityLabel={`Time ${fmtDuration(L.movingS)}`}>
            {fmtDuration(L.movingS)}
          </T>
        </View>
        <Row style={{ marginTop: 2 }}>
          <Stat label={u === 'mi' ? 'Miles' : 'Kilometers'} value={fmtDist(L.distanceM, u)} />
          <View style={{ width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: C.line }} />
          <Stat label={`Pace /${u}`} value={fmtPace(L.pace ?? (paused ? L.avgPace : undefined), u)} sub={`avg ${fmtPace(L.avgPace, u)}`} />
        </Row>

        <View style={{ flex: 1, minHeight: 210, marginTop: 10 }}>
          <LiveMap planned={planned} track={L.track.map(([a, b]) => [a, b] as LatLng)} here={here} style={{ flex: 1 }} padTop={48} padBottom={66} />
          <View style={styles.mapTop} pointerEvents="none">
            <View style={[styles.liveDot, paused && { backgroundColor: C.warn }]} />
            <T style={{ color: C.ink, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 }}>{paused ? 'PAUSED' : 'LIVE'}</T>
          </View>
          <View style={styles.mapStats} pointerEvents="none">
            {demo && <MapStat icon="heart" color={C.danger} value={String(bodyStats.hr)} unit="bpm" />}
            <MapStat icon="flame" color={C.warn} value={String(bodyStats.kcal)} unit="kcal" />
            {demo && <MapStat icon="footsteps" color={C.accent} value={bodyStats.cadence ? String(bodyStats.cadence) : '–'} unit="spm" />}
          </View>
          {ghost && (
            <Press onPress={() => !p.pro && sheet.open(<Paywall />)} style={[styles.ghostChip, ghost.delta !== undefined && p.pro && { borderColor: ghost.delta <= 0 ? C.good : C.danger }]} accessibilityLabel="Ghost run">
              <Ionicons name="footsteps" size={13} color={C.ink} />
              {p.pro ? (
                <T style={{ color: ghost.delta === undefined ? C.grey : ghost.delta <= 0 ? C.goodInk : C.danger, fontWeight: '800', fontSize: 12 }}>
                  {ghost.delta === undefined ? 'Ghost' : `${fmtDelta(ghost.delta)} ${ghost.delta <= 0 ? 'ahead' : 'behind'}`}
                </T>
              ) : (
                <>
                  <T style={{ color: C.ink, fontWeight: '700', fontSize: 12 }}>Ghost</T>
                  <Ionicons name="lock-closed" size={11} color={C.grey} />
                </>
              )}
            </Press>
          )}
        </View>

        {step ? (
            <View style={[styles.stepCard, { marginTop: 12 }]}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T style={[styles.eyebrow, { color: C.ink }]}>{step.index ? `${step.label} ${step.index} of ${step.of}` : step.label}</T>
                {step.pace && <T style={{ color: C.grey, fontSize: 14, fontVariant: ['tabular-nums'] }}>{`${fmtPaceRange(step.pace, u)} /${u}`}</T>}
              </Row>
              <T style={{ color: C.ink, fontSize: 34, fontWeight: '800', letterSpacing: -1.2, marginTop: 0, fontVariant: ['tabular-nums'] }}>
                {step.remainingM !== undefined ? (step.remainingM >= 1000 ? `${fmtDist(step.remainingM, u)} ${u}` : `${Math.ceil(step.remainingM)} m`) : fmtDuration(step.remainingS ?? 0)}
              </T>
              <View style={styles.track}>
                <View style={[styles.trackFill, { width: `${step.progress * 100}%` }]} />
              </View>
              <Row style={{ justifyContent: 'space-between', marginTop: 9 }}>
                {guidance ? (
                  <Row style={{ gap: 7 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: guidance.color }} />
                    <T style={{ color: guidance.color, fontWeight: '700' }}>{guidance.text}</T>
                  </Row>
                ) : (
                  <T style={{ color: C.grey }}>left in this step</T>
                )}
                {step.next && <T style={{ color: C.grey }}>{`Next: ${step.next}`}</T>}
              </Row>
            </View>
          ) : L.stepsDone ? (
            <View style={[styles.stepCard, { alignItems: 'center', marginTop: 12 }]}>
              <Ionicons name="checkmark-circle" size={34} color={C.good} />
              <T style={{ color: C.ink, fontSize: 22, fontWeight: '800', marginTop: 8 }}>Session complete</T>
              <T style={{ color: C.grey, marginTop: 4 }}>Keep going easy, or hold finish.</T>
            </View>
          ) : null}

        <View style={{ alignItems: 'center', minHeight: 112, paddingTop: 12, justifyContent: 'center' }}>
          {paused ? (
            <Row style={{ gap: 34 }}>
              <HoldButton onDone={() => finish()} />
              <Press onPress={resume} style={styles.bigBtn} scale={0.92} accessibilityLabel="Resume">
                <Ionicons name="play" size={36} color={C.onInk} style={{ marginLeft: 4 }} />
              </Press>
            </Row>
          ) : (
            <Press onPress={pause} style={styles.bigBtn} scale={0.92} accessibilityLabel="Pause">
              <Ionicons name="pause" size={36} color={C.onInk} />
            </Press>
          )}
        </View>
      </ScrollView>

      {locked && <LockOverlay onUnlock={() => setLocked(false)} bottom={bottom} />}
      {confirmShort && (
        <View style={styles.dialogWrap}>
          <View style={styles.dialog}>
            <T style={{ color: C.ink, fontSize: 20, fontWeight: '800' }}>Too short to save?</T>
            <T style={{ color: C.grey, marginTop: 6, lineHeight: 20 }}>Under 100 m. Discard it, or keep running.</T>
            <Row style={{ gap: 10, marginTop: 18 }}>
              <Press onPress={() => setConfirmShort(false)} style={[styles.dialogBtn, { backgroundColor: C.fill }]}>
                <T style={{ color: C.ink, fontWeight: '700' }}>Keep running</T>
              </Press>
              <Press onPress={discard} style={[styles.dialogBtn, { backgroundColor: C.danger }]}>
                <T style={{ color: C.onInk, fontWeight: '700' }}>Discard</T>
              </Press>
            </Row>
          </View>
        </View>
      )}
    </View>
  );
}

/** Heart rate, cadence and calories. On demo GPS heart rate and cadence are simulated from pace. */
function bodyStatsOf(L: NonNullable<ReturnType<typeof live>>, hrRef: { current: number }) {
  const pace = L.pace;
  const running = L.phase === 'running' && !!pace;
  const effort = pace ? Math.min(1.4, Math.max(0.55, 330 / pace)) : 0.55;
  const t = L.movingS;
  const target = running ? 104 + 62 * effort + 3 * Math.sin(t / 9) : 98;
  hrRef.current += (target - hrRef.current) * (running ? 0.05 : 0.03);
  const cadence = running ? Math.round(146 + 26 * effort + 2 * Math.sin(t / 4.3)) : 0;
  return { hr: Math.round(hrRef.current), cadence, kcal: Math.round((L.distanceM / 1000) * 70 * 1.04) };
}

function MapStat({ icon, color, value, unit }: { icon: 'heart' | 'flame' | 'footsteps'; color: string; value: string; unit: string }) {
  const C = useColors();
  const styles = useStyles();
  return (
    <View style={styles.mapStat}>
      <Ionicons name={icon} size={15} color={color} />
      <T style={{ color: C.ink, fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{value}</T>
      <T style={{ color: C.grey, fontSize: 12, fontWeight: '600' }}>{unit}</T>
    </View>
  );
}

function closeLoop(track: LatLng[]): LatLng[] {
  return [...track, track[0]];
}

function compactSteps(steps: Step[]) {
  const out: { label: string; pace?: Step['pace'] }[] = [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.kind === 'work' && steps[i + 1]?.kind === 'recover') {
      let n = 0;
      while (steps[i]?.kind === 'work' && steps[i].label === s.label) {
        n++;
        i += steps[i + 1]?.kind === 'recover' ? 2 : 1;
      }
      i--;
      const rec = steps.find((x) => x.kind === 'recover')!;
      out.push({ label: `${n} × ${s.label} ${fmtStepAmount(s, 'mi')} · ${rec.label.toLowerCase()} ${fmtStepAmount(rec, 'mi')}`, pace: s.pace === 'walk' ? undefined : s.pace });
    } else out.push({ label: `${s.label} · ${fmtStepAmount(s, 'mi')}`, pace: s.pace === 'walk' ? undefined : s.pace });
  }
  return out;
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  const C = useColors();
  return (
    <View style={{ flex: 1, alignItems: 'center', paddingVertical: 8 }}>
      <T style={{ color: C.ink, fontSize: 42, fontWeight: '800', letterSpacing: -1.5, fontVariant: ['tabular-nums'] }}>{value}</T>
      <T style={{ color: C.grey, fontSize: 14, marginTop: 2 }}>{label}</T>
      {sub && <T style={{ color: C.grey, fontSize: 12, marginTop: 1 }}>{sub}</T>}
    </View>
  );
}

function GpsPill({ demo, speed, onSpeed, fix, quality, note }: { demo: boolean; speed: number; onSpeed?: () => void; fix: Fix | null; quality?: 'none' | 'good' | 'ok' | 'poor'; note?: string }) {
  const C = useColors();
  const styles = useStyles();
  const q = quality ?? (demo ? 'good' : !fix ? 'none' : fix.acc <= 10 ? 'good' : fix.acc <= 25 ? 'ok' : 'poor');
  const bars = q === 'good' ? 3 : q === 'ok' ? 2 : q === 'poor' ? 1 : 0;
  const barColor = q === 'good' ? C.good : q === 'none' ? C.fill2 : C.warn;
  return (
    <Pressable onPress={onSpeed} disabled={!onSpeed || !demo} style={styles.gps}>
      <Row style={{ gap: 2, alignItems: 'flex-end' }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ width: 4, height: 6 + i * 4, borderRadius: 1.5, backgroundColor: i < bars ? barColor : C.fill2 }} />
        ))}
      </Row>
      <T style={{ color: C.ink, fontWeight: '700', fontSize: 13 }}>{demo ? `Demo GPS ${speed}×` : q === 'none' ? 'Finding GPS' : note ? `GPS, ${note}` : 'GPS'}</T>
    </Pressable>
  );
}

function Countdown({ n }: { n: number }) {
  const C = useColors();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 850, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [n]);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.scrimStrong, alignItems: 'center', justifyContent: 'center', zIndex: 30 }]}>
      <Animated.Text style={{ color: C.ink, fontSize: 200, fontWeight: '800', letterSpacing: -8, opacity: a.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0.2] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1.4, 0.85] }) }] }}>
        {n}
      </Animated.Text>
    </View>
  );
}

function HoldButton({ onDone }: { onDone: () => void }) {
  const C = useColors();
  const styles = useStyles();
  const p = useRef(new Animated.Value(0)).current;
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const start = () => {
    tap('light');
    anim.current = Animated.timing(p, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: false });
    anim.current.start(({ finished }) => finished && onDone());
  };
  const cancel = () => {
    anim.current?.stop();
    Animated.timing(p, { toValue: 0, duration: 150, useNativeDriver: false }).start();
  };
  return (
    <View style={{ alignItems: 'center' }}>
      <Pressable onPressIn={start} onPressOut={cancel} accessibilityLabel="Hold to finish" style={[styles.bigBtn, { backgroundColor: C.danger, overflow: 'hidden' }]}>
        <Animated.View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: p.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), backgroundColor: C.scrim }} />
        <Ionicons name="stop" size={30} color={C.onInk} />
      </Pressable>
      <T style={{ color: C.grey, fontSize: 12, marginTop: 8, position: 'absolute', bottom: -22 }}>Hold to finish</T>
    </View>
  );
}

function LockOverlay({ onUnlock, bottom }: { onUnlock: () => void; bottom: number }) {
  const C = useColors();
  const p = useRef(new Animated.Value(0)).current;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.scrim, zIndex: 40, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: bottom + 20 }]}>
      <Pressable
        onPressIn={() => Animated.timing(p, { toValue: 1, duration: 800, useNativeDriver: false }).start(({ finished }) => finished && (tap('medium'), onUnlock()))}
        onPressOut={() => Animated.timing(p, { toValue: 0, duration: 150, useNativeDriver: false }).start()}
        style={{ width: 220, height: 60, borderRadius: 30, backgroundColor: C.fill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: p.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), backgroundColor: C.fill2 }} />
        <Ionicons name="lock-closed" size={17} color={C.ink} />
        <T style={{ color: C.ink, fontWeight: '700' }}>Hold to unlock</T>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((C) => ({
  screen: { flex: 1, backgroundColor: C.bg },
  eyebrow: { color: C.grey, fontSize: 13, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
  hero: { color: C.ink, fontSize: 76, fontWeight: '800', letterSpacing: -3, fontVariant: ['tabular-nums'], lineHeight: 84 },
  ghostChip: { position: 'absolute', top: 14, right: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.bar, paddingHorizontal: 11, height: 28, borderRadius: 14, borderWidth: 1, borderColor: C.line },
  mapTop: { position: 'absolute', flexDirection: 'row', alignItems: 'center', top: 14, left: 14, gap: 7, backgroundColor: C.bar, paddingHorizontal: 11, height: 28, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.accent },
  mapStats: { position: 'absolute', flexDirection: 'row', left: 12, right: 12, bottom: 12, gap: 8 },
  mapStat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, height: 42, paddingHorizontal: 12, borderRadius: 16, backgroundColor: C.bar, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  roundBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  gps: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: C.fill },
  card: { backgroundColor: C.card, borderRadius: 26, padding: 18, marginTop: 18 },
  goBtn: { width: 112, height: 112, borderRadius: 56, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', ...(C.shadowFloat as object) } as object,
  bigBtn: { width: 88, height: 88, borderRadius: 44, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  stepCard: { backgroundColor: C.card, borderRadius: 26, paddingHorizontal: 18, paddingVertical: 14 },
  track: { height: 8, borderRadius: 4, backgroundColor: C.fill, marginTop: 8, overflow: 'hidden' },
  trackFill: { height: 8, borderRadius: 4, backgroundColor: C.accent },
  dialogWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.scrim, alignItems: 'center', justifyContent: 'center', padding: 24, zIndex: 50 },
  dialog: { backgroundColor: C.card, borderRadius: 28, padding: 22, width: '100%', maxWidth: 380, ...(C.shadowFloat as object) } as object,
  dialogBtn: { flex: 1, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
}));

export { stepsSummary, useMemo };
