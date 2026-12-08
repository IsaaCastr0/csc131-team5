import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { live, paceFor } from '@/core/coach';
import { demoPath, demoRunner, loopPath } from '@/core/demo';
import { fmtDelta, fmtDist, fmtDuration, fmtPace, fmtPaceRange, fmtStepAmount } from '@/core/format';
import { WORKOUTS } from '@/core/library';
import type { Fix, LatLng, State, Step, Units } from '@/core/types';
import { startRunGps, stopRunGps } from '@/state/gps';
import { lab } from '@/state/lab';
import { uid, useStore } from '@/state/store';
import { hush, say } from '@/state/voice';
import { isWarmed, markWarmed } from '@/state/warmed';
import { makeStyles, useColors } from '@/ui/appearance';
import { LiveMap } from '@/ui/livemap';
import { useFrame } from '@/ui/frame';
import { Press, Row, T, tap } from '@/ui/kit';
import { Paywall } from '@/ui/sheets';
import { useSheet } from '@/ui/sheet';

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
  const session = state.plan?.sessions.find((s) => s.id === (params.sessionId ?? state.active?.sessionId));
  const workout = WORKOUTS.find((w) => w.id === params.workoutId);
  const steps: Step[] = state.active?.steps ?? session?.steps ?? workout?.steps ?? [];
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
  // Demo GPS only when it is switched on. A denied permission says so instead of faking a run.
  const demo = p.demoGps;
  // Coming back from Settings re-checks the location permission.
  const [permTick, setPermTick] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setPermTick((n) => n + 1);
    });
    return () => sub.remove();
  }, []);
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
        setGpsDenied(false);
        sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 }, (loc) => {
          const fix = { t: loc.timestamp, lat: loc.coords.latitude, lng: loc.coords.longitude, acc: loc.coords.accuracy ?? 50 };
          setGpsFix(fix);
        });
      } catch {
        setGpsDenied(true);
      }
    })();
    return () => sub?.remove();
  }, [p.demoGps, running, permTick]);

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

  const activeTrack = state.active?.track;
  const runTrack = useMemo<LatLng[]>(() => (activeTrack ? activeTrack.map(([lat, lng]) => [lat, lng]) : []), [activeTrack]);
  const hereLat = state.active?.last?.lat;
  const hereLng = state.active?.last?.lng;
  const here = useMemo<LatLng | undefined>(() => (hereLat === undefined || hereLng === undefined ? undefined : [hereLat, hereLng]), [hereLat, hereLng]);
  const top = frame.insets.top + 8;
  const bottom = frame.insets.bottom + 18;
  const wrap = frame.mode === 'web' ? { maxWidth: 520, width: '100%' as const, alignSelf: 'center' as const } : undefined;
  const compact = frame.height < 740;
  const showMap = frame.height >= 560;
  const mapHeight = Math.min(compact ? 220 : 280, frame.height * (compact ? 0.3 : 0.34));

  // ───────── ready
  if (!L) {
    const planLines = compactSteps(steps, u);
    const why = session?.why ?? workout?.blurb ?? 'No targets, just run. Distance, pace and splits are recorded.';
    return (
      <View style={styles.screen}>
        <View style={[{ flex: 1, paddingTop: top, paddingBottom: bottom, paddingHorizontal: 20 }, wrap]}>
          <View style={styles.topRow}>
            <Press onPress={() => router.back()} style={styles.roundBtn} accessibilityLabel="Close">
              <Ionicons name="close" size={21} color={C.ink} />
            </Press>
            <View style={styles.stateMark}>
              <View style={styles.stateDot} />
              <T style={styles.stateText}>READY</T>
            </View>
            <GpsPill demo={demo} speed={speed} onSpeed={() => setSpeed((s) => (s === 1 ? 5 : s === 5 ? 20 : 1))} fix={gpsFix} />
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.readyScroll} showsVerticalScrollIndicator={false}>
            <T style={styles.eyebrow}>{session ? 'Today’s session' : workout ? `${workout.level} workout` : 'Free run'}</T>
            <T style={styles.readyTitle}>{title}</T>
            {session ? <T style={styles.readyMeta}>{`${session.estMinutes} min target`}</T> : null}
            <View style={styles.coachRow}>
              <View style={styles.coachDot} />
              <T style={styles.coachCopy}>{why}</T>
            </View>

            {planLines.length > 0 && (
              <View style={styles.planList}>
                <T style={styles.planLabel}>PLAN</T>
                {planLines.map((line, i) => (
                  <Row key={i} style={[styles.planRow, i > 0 && styles.planRowLine]}>
                    <T style={styles.planStep} numberOfLines={2}>{line.label}</T>
                    <T style={styles.planPace}>{line.pace ? fmtPaceRange(paceFor(state, line.pace, Date.now()), u) : ''}</T>
                  </Row>
                ))}
              </View>
            )}

            {gpsDenied && !demo && (
              <Press onPress={() => Linking.openSettings().catch(() => {})} style={styles.warmRow} accessibilityLabel="Location is off. Open Settings">
                <View style={styles.warmIcon}>
                  <Ionicons name="location" size={21} color={C.danger} />
                </View>
                <View style={{ flex: 1 }}>
                  <T style={styles.warmTitle}>Location is off</T>
                  <T style={styles.warmSub}>Turn it on in Settings so Lace can measure distance and pace.</T>
                </View>
                <Ionicons name="chevron-forward" size={18} color={C.grey2} />
              </Press>
            )}

            <Press onPress={() => router.push({ pathname: '/warmup', params: { sessionId: params.sessionId ?? '', workoutId: params.workoutId ?? '' } })} style={styles.warmRow} accessibilityLabel={warmed ? 'Warmed up' : 'Warm up first'}>
              <View style={[styles.warmIcon, warmed && { backgroundColor: C.goodBg }]}>
                <Ionicons name={warmed ? 'checkmark' : 'body'} size={21} color={warmed ? C.goodInk : C.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <T style={styles.warmTitle}>{warmed ? 'Warmed up' : 'Warm up first'}</T>
                <T style={styles.warmSub}>{warmed ? 'Legs are ready. Go.' : '7 dynamic drills · 4 min, guided'}</T>
              </View>
              {!warmed && <Ionicons name="chevron-forward" size={18} color={C.grey2} />}
            </Press>
          </ScrollView>

          <View style={styles.footer}>
            <Press onPress={begin} style={[styles.controlButton, styles.primaryControl]} scale={0.98} accessibilityLabel="Start run">
              <T style={styles.controlText}>Start run</T>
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
  const guidance = paused ? undefined : L.guidance === 'on' ? { text: 'right on pace', color: C.goodInk } : L.guidance === 'fast' ? { text: 'ease off a touch', color: C.warn } : L.guidance === 'slow' ? { text: 'pick it up gently', color: C.warn } : undefined;
  const ghost = L.ghost;
  const bodyStats = bodyStatsOf(L, hrRef);
  const target = targetFor(state, steps, L, u);
  const remaining = step ? remainingText(step, u) : '';
  const stepLine = step ? `${step.index ? `${step.label} ${step.index} of ${step.of}` : step.label} · ${remaining} left` : L.stepsDone ? 'Session complete' : target.label;
  const coachLine = paused
    ? 'Paused. Moving time is stopped.'
    : guidance
      ? `Lacey: ${guidance.text}`
      : step
        ? step.next
          ? `Lacey: next up, ${step.next.toLowerCase()}`
          : 'Lacey: keep it controlled.'
        : L.stepsDone
          ? 'Lacey: session complete. Finish when you are ready.'
          : 'Lacey: no target, just run.';
  const phaseLabel = L.phase === 'autopaused' ? 'AUTO-PAUSED' : paused ? 'PAUSED' : 'RUNNING';
  const paceCaption = step?.pace ? `min / ${u} · target ${fmtPaceRange(step.pace, u)}` : `min / ${u}${L.avgPace ? ` · avg ${fmtPace(L.avgPace, u)}` : ''}`;
  const mapStats = [demo ? `${bodyStats.hr} bpm` : '', `${bodyStats.kcal} kcal`, demo && bodyStats.cadence ? `${bodyStats.cadence} spm` : ''].filter(Boolean);
  const paceSec = L.pace ?? (paused ? L.avgPace : undefined);
  const emptyPace = !paceSec || !isFinite(paceSec) || paceSec > 3600;
  const paceText = fmtPace(emptyPace ? undefined : paceSec, u);

  return (
    <View style={styles.screen}>
      <View style={[styles.runLayout, { paddingTop: top, paddingBottom: bottom, paddingHorizontal: 20 }, wrap]}>
        <View style={styles.topRow}>
          <Press onPress={() => setLocked(true)} style={styles.roundBtn} accessibilityLabel="Lock screen">
            <Ionicons name="lock-open" size={18} color={C.ink} />
          </Press>
          <View style={styles.headerCenter}>
            <T style={styles.runTitle} numberOfLines={1}>{L.title}</T>
            <View style={styles.phaseRow}>
              <View style={[styles.stateDot, paused && { backgroundColor: C.warn }]} />
              <T style={[styles.stateText, paused && { color: C.warn }]}>{phaseLabel}</T>
            </View>
          </View>
          <GpsPill demo={demo} speed={speed} fix={null} quality={L.gps} note={gpsHow === 'foreground' ? 'stops if locked' : undefined} />
        </View>

        <View style={[styles.metrics, compact && styles.metricsCompact]}>
          <T style={styles.eyebrow}>CURRENT PACE</T>
          <T style={[styles.heroPace, compact && styles.heroPaceCompact, (paused || emptyPace) && { color: C.grey }]} accessibilityLabel={`Pace ${paceText} per ${u}`}>
            {paceText}
          </T>
          <T style={styles.paceCaption} numberOfLines={1}>{paceCaption}</T>
          <View style={[styles.statsRow, compact && styles.statsRowCompact]}>
            <RunStat label={u === 'mi' ? 'MILES' : 'KILOMETERS'} value={fmtDist(L.distanceM, u)} compact={compact} />
            <View style={styles.statDivider} />
            <RunStat label="TIME" value={fmtDuration(L.movingS)} compact={compact} />
          </View>
        </View>

        <View style={[styles.targetBlock, compact && styles.targetBlockCompact]}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T style={styles.targetLabel} numberOfLines={1}>{stepLine}</T>
            <T style={styles.targetDetail}>{target.detail}</T>
          </Row>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${target.progress * 100}%` }]} />
          </View>
          <T style={[styles.coachLine, compact && styles.coachLineCompact, guidance && { color: guidance.color }]} numberOfLines={2}>{coachLine}</T>
        </View>

        {showMap ? (
          <View style={[styles.mapWrap, compact && styles.mapWrapCompact, { height: mapHeight }]}>
            <LiveMap planned={planned} track={runTrack} here={here} style={{ flex: 1 }} padTop={compact ? 16 : 22} padBottom={compact ? 40 : 48} />
            {ghost && (
              <Press onPress={() => !p.pro && sheet.open(<Paywall />)} style={styles.ghostChip} accessibilityLabel="Ghost run">
                {p.pro ? (
                  <T style={[styles.ghostText, { color: ghost.delta === undefined ? C.grey : ghost.delta <= 0 ? C.goodInk : C.danger }]}>
                    {ghost.delta === undefined ? 'Ghost' : `Ghost · ${fmtDelta(ghost.delta)} ${ghost.delta <= 0 ? 'ahead' : 'behind'}`}
                  </T>
                ) : (
                  <>
                    <T style={styles.ghostText}>Ghost</T>
                    <Ionicons name="lock-closed" size={10} color={C.grey} />
                  </>
                )}
              </Press>
            )}
            <View style={styles.mapStatsWrap} pointerEvents="none">
              <View style={styles.mapStats}>
                {mapStats.map((s) => <T key={s} style={styles.mapStatText}>{s}</T>)}
              </View>
            </View>
          </View>
        ) : null}

        <View style={{ flex: 1 }} />
        <View style={[styles.controls, compact && styles.controlsCompact]}>
          {paused ? (
            <View style={styles.controlRow}>
              <HoldButton onDone={() => finish()} />
              <Press onPress={resume} style={[styles.controlButton, styles.primaryControl, styles.resumeControl]} scale={0.98} accessibilityLabel="Resume">
                <T style={styles.controlText}>Resume</T>
              </Press>
            </View>
          ) : (
            <Press onPress={pause} style={[styles.controlButton, styles.primaryControl]} scale={0.98} accessibilityLabel="Pause">
              <T style={styles.controlText}>Pause</T>
            </Press>
          )}
        </View>
      </View>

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

function closeLoop(track: LatLng[]): LatLng[] {
  return [...track, track[0]];
}

function compactSteps(steps: Step[], u: Units) {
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
      out.push({ label: `${n} × ${s.label} ${fmtStepAmount(s, u)} · ${rec.label.toLowerCase()} ${fmtStepAmount(rec, u)}`, pace: s.pace === 'walk' ? undefined : s.pace });
    } else out.push({ label: `${s.label} · ${fmtStepAmount(s, u)}`, pace: s.pace === 'walk' ? undefined : s.pace });
  }
  return out;
}

type LiveView = NonNullable<ReturnType<typeof live>>;

function remainingText(step: NonNullable<LiveView['step']>, u: Units) {
  if (step.remainingM !== undefined) return step.remainingM >= 1000 ? `${fmtDist(step.remainingM, u)} ${u}` : `${Math.ceil(step.remainingM)} m`;
  if (step.remainingS !== undefined) return fmtDuration(step.remainingS);
  return 'open';
}

/**
 * One thin target line for the screen: the whole session when there is one,
 * or the next split on a free run. Distance steps are weighted by target pace,
 * which is an estimate for layout only; recording logic stays in the core.
 */
function targetFor(state: State, steps: Step[], L: LiveView, u: Units) {
  const a = state.active!;
  if (!steps.length) {
    const base = Math.max(0, a.nextSplitM - a.unitM);
    const left = Math.max(0, a.nextSplitM - a.distanceM);
    return {
      progress: clamp((a.distanceM - base) / a.unitM),
      label: u === 'mi' ? 'Next mile' : 'Next kilometer',
      detail: `${fmtDist(left, u)} ${u} left`,
    };
  }

  let total = 0;
  let done = 0;
  steps.forEach((s, i) => {
    let estimate = s.durationS ?? 0;
    if (!estimate && s.distanceM) {
      const [fast, slow] = paceFor(state, s.pace ?? 'easy', a.lastAt);
      estimate = (s.distanceM / 1000) * ((fast + slow) / 2);
    }
    total += estimate;
    if (i < a.stepIndex || L.stepsDone) done += estimate;
    else if (i === a.stepIndex) done += estimate * (L.step?.progress ?? 0);
  });
  const minutes = Math.max(1, Math.round(total / 60));
  return { progress: total ? clamp(done / total) : 0, label: 'Session target', detail: `${minutes} min target` };
}

function clamp(n: number) {
  return Math.min(1, Math.max(0, n));
}

function RunStat({ label, value, compact }: { label: string; value: string; compact?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.runStat}>
      <T style={[styles.statValue, compact && styles.statValueCompact]}>{value}</T>
      <T style={styles.statLabel}>{label}</T>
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
    <Pressable onPress={onSpeed} disabled={!onSpeed || !demo} style={styles.gps} accessibilityLabel={demo ? `Demo GPS ${speed} times` : 'GPS status'}>
      <Row style={{ gap: 2, alignItems: 'flex-end' }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ width: 3.5, height: 5 + i * 4, borderRadius: 1.5, backgroundColor: i < bars ? barColor : C.fill2 }} />
        ))}
      </Row>
      <T style={styles.gpsText} numberOfLines={1}>{demo ? `Demo ${speed}×` : q === 'none' ? 'Finding GPS' : note ? `GPS · ${note}` : 'GPS'}</T>
    </Pressable>
  );
}

function Countdown({ n }: { n: number }) {
  const C = useColors();
  const styles = useStyles();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);
  const scale = useSharedValue(1);
  useEffect(() => {
    cancelAnimation(opacity);
    cancelAnimation(scale);
    if (reduced) {
      scale.value = 1;
      opacity.value = 0.35;
      opacity.value = withTiming(1, { duration: 120 });
    } else {
      opacity.value = 0;
      scale.value = 1.12;
      opacity.value = withTiming(1, { duration: 140 });
      scale.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) });
    }
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(scale);
    };
  }, [n, reduced, opacity, scale]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.scrimStrong, alignItems: 'center', justifyContent: 'center', zIndex: 30 }]}>
      <Animated.View style={animated}>
        <T style={styles.countText}>{n}</T>
      </Animated.View>
    </View>
  );
}

function HoldButton({ onDone }: { onDone: () => void }) {
  const C = useColors();
  const styles = useStyles();
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  const start = () => {
    tap('light');
    cancelAnimation(progress);
    progress.value = 0;
    progress.value = withTiming(1, { duration: 900, easing: Easing.linear }, (finished) => {
      if (finished) runOnJS(onDone)();
    });
  };
  const cancel = () => {
    cancelAnimation(progress);
    progress.value = withTiming(0, { duration: 120 });
  };
  const fill = useAnimatedStyle(() => reduced ? { opacity: progress.value * 0.7, width: '100%' } : { opacity: 1, width: `${progress.value * 100}%` });
  return (
    <Pressable onPressIn={start} onPressOut={cancel} accessibilityLabel="Hold to finish" accessibilityRole="button" style={styles.finishBtn}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.fill2 }, fill]} />
      <T style={styles.finishLabel}>Hold to finish</T>
    </Pressable>
  );
}

function LockOverlay({ onUnlock, bottom }: { onUnlock: () => void; bottom: number }) {
  const C = useColors();
  const styles = useStyles();
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  const unlock = () => {
    tap('medium');
    onUnlock();
  };
  const start = () => {
    cancelAnimation(progress);
    progress.value = 0;
    progress.value = withTiming(1, { duration: 800, easing: Easing.linear }, (finished) => {
      if (finished) runOnJS(unlock)();
    });
  };
  const cancel = () => {
    cancelAnimation(progress);
    progress.value = withTiming(0, { duration: 120 });
  };
  const fill = useAnimatedStyle(() => reduced ? { opacity: progress.value * 0.7, width: '100%' } : { opacity: 1, width: `${progress.value * 100}%` });
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.scrim, zIndex: 40, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: bottom + 20 }]}>
      <Pressable onPressIn={start} onPressOut={cancel} accessibilityLabel="Hold to unlock" accessibilityRole="button" style={styles.unlockBtn}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.fill2 }, fill]} />
        <Ionicons name="lock-closed" size={16} color={C.ink} />
        <T style={{ color: C.ink, fontWeight: '700' }}>Hold to unlock</T>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((C) => ({
  screen: { flex: 1, backgroundColor: C.bg },
  runLayout: { flex: 1 },
  topRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: C.grey, fontSize: 12, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
  roundBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  stateMark: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stateDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.accent },
  stateText: { color: C.grey, fontSize: 12, fontWeight: '800', letterSpacing: 1.4 },
  gps: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 32, paddingHorizontal: 9, borderRadius: 16, backgroundColor: C.fill, maxWidth: 132 },
  gpsText: { color: C.ink2, fontWeight: '700', fontSize: 12 },
  readyScroll: { paddingTop: 30, paddingBottom: 24 },
  readyTitle: { color: C.ink, fontSize: 42, lineHeight: 46, fontWeight: '800', letterSpacing: -1.8, marginTop: 8 },
  readyMeta: { color: C.grey, fontSize: 16, marginTop: 5, fontVariant: ['tabular-nums'] },
  coachRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginTop: 22, paddingRight: 10 },
  coachDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.accent, marginTop: 8 },
  coachCopy: { flex: 1, color: C.ink2, fontSize: 17, lineHeight: 24 },
  planList: { marginTop: 32 },
  planLabel: { color: C.grey, fontSize: 12, fontWeight: '700', letterSpacing: 1.5, marginBottom: 2 },
  planRow: { justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 10, gap: 14 },
  planRowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  planStep: { flex: 1, color: C.ink, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  planPace: { color: C.grey, fontSize: 14, fontVariant: ['tabular-nums'], marginTop: 2 },
  warmRow: { marginTop: 24, backgroundColor: C.card, borderRadius: 20, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 13 },
  warmIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  warmTitle: { color: C.ink, fontWeight: '700', fontSize: 16 },
  warmSub: { color: C.grey, marginTop: 2, fontSize: 14 },
  footer: { paddingTop: 10 },
  controlButton: { height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  primaryControl: { backgroundColor: C.ink },
  controlText: { color: C.onInk, fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  headerCenter: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  runTitle: { color: C.ink, fontWeight: '700', fontSize: 15, maxWidth: '100%' },
  phaseRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  metrics: { alignItems: 'center', marginTop: 8 },
  metricsCompact: { marginTop: 4 },
  heroPace: { color: C.ink, fontSize: 78, lineHeight: 84, fontWeight: '800', letterSpacing: -3.2, fontVariant: ['tabular-nums'], marginTop: 1 },
  heroPaceCompact: { fontSize: 64, lineHeight: 70, letterSpacing: -2.6 },
  paceCaption: { color: C.grey, fontSize: 14, marginTop: 1, fontVariant: ['tabular-nums'] },
  statsRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', marginTop: 11 },
  statsRowCompact: { marginTop: 7 },
  runStat: { flex: 1, alignItems: 'center' },
  statValue: { color: C.ink, fontSize: 34, lineHeight: 38, fontWeight: '800', letterSpacing: -1.3, fontVariant: ['tabular-nums'] },
  statValueCompact: { fontSize: 29, lineHeight: 33, letterSpacing: -1.1 },
  statLabel: { color: C.grey, fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginTop: 2 },
  statDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: C.line, marginVertical: 3 },
  targetBlock: { marginTop: 10 },
  targetBlockCompact: { marginTop: 6 },
  targetLabel: { flex: 1, color: C.ink2, fontSize: 12, fontWeight: '700', marginRight: 14 },
  targetDetail: { color: C.grey, fontSize: 12, fontVariant: ['tabular-nums'] },
  progressTrack: { height: 3, borderRadius: 2, backgroundColor: C.fill, marginTop: 8, overflow: 'hidden' },
  progressFill: { height: 3, borderRadius: 2, backgroundColor: C.accent },
  coachLine: { color: C.grey, fontSize: 15, lineHeight: 20, textAlign: 'center', marginTop: 9 },
  coachLineCompact: { marginTop: 6 },
  mapWrap: { marginTop: 9, position: 'relative', flexShrink: 1 },
  mapWrapCompact: { marginTop: 7 },
  ghostChip: { position: 'absolute', top: 12, right: 12, minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: C.bar, paddingHorizontal: 10, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  ghostText: { fontWeight: '800', fontSize: 12, color: C.ink, fontVariant: ['tabular-nums'] },
  mapStatsWrap: { position: 'absolute', left: 0, right: 0, bottom: 11, alignItems: 'center' },
  mapStats: { flexDirection: 'row', alignItems: 'center', gap: 13, height: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: C.bar },
  mapStatText: { color: C.ink2, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  controls: { paddingTop: 10 },
  controlsCompact: { paddingTop: 8 },
  controlRow: { flexDirection: 'row', alignItems: 'center' },
  resumeControl: { flex: 1, marginLeft: 10 },
  finishBtn: { width: 132, height: 68, borderRadius: 34, backgroundColor: C.fill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  finishLabel: { color: C.accentInk, fontSize: 15, lineHeight: 18, fontWeight: '800', textAlign: 'center', paddingHorizontal: 10 },
  unlockBtn: { width: 220, height: 60, borderRadius: 30, backgroundColor: C.fill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  countText: { color: C.ink, fontSize: 180, lineHeight: 190, fontWeight: '800', letterSpacing: -7, fontVariant: ['tabular-nums'], textAlign: 'center' },
  dialogWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.scrim, alignItems: 'center', justifyContent: 'center', padding: 24, zIndex: 50 },
  dialog: { backgroundColor: C.card, borderRadius: 28, padding: 22, width: '100%', maxWidth: 380, ...(C.shadowFloat as object) } as object,
  dialogBtn: { flex: 1, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
}));
