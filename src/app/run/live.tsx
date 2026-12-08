import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { AppState, Linking, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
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
import { SPRING } from '@/ui/motion';
import { Breathe, Bump, Dots, PopIn, Trail } from '@/ui/moves';
import { goalFromParams, goalFromTitle, goalProgress, goalShort, goalSpoken, goalTitle, type RunGoal } from '@/ui/rungoal';
import { Paywall } from '@/ui/sheets';
import { useSheet } from '@/ui/sheet';

type Source = { now: () => number; stop: (how?: 'finished' | 'discarded') => void; setPaused: (p: boolean) => void };

export default function LiveRun() {
  const { state: storeState, dispatch } = useStore();
  // Once the run is finished or discarded, hold its last frame so the next screen slides in over it.
  // Without this the store's "no active run" would flash the ready screen for a moment.
  const [leaving, setLeaving] = useState(false);
  const held = useRef(storeState);
  if (!leaving) held.current = storeState;
  const state = leaving ? held.current : storeState;
  const params = useLocalSearchParams<{ sessionId?: string; workoutId?: string; goal?: string; target?: string; go?: string }>();
  const frame = useFrame();
  const sheet = useSheet();
  const C = useColors();
  const styles = useStyles();
  const p = state.profile!;
  const u = p.units;
  const session = state.plan?.sessions.find((s) => s.id === (params.sessionId ?? state.active?.sessionId));
  const workout = WORKOUTS.find((w) => w.id === params.workoutId);
  const steps: Step[] = state.active?.steps ?? session?.steps ?? workout?.steps ?? [];
  // A goal run (time or distance) is a free run with one target. Once running, the goal is read back from the title.
  const paramGoal = !session && !workout ? goalFromParams(params.goal, params.target) : undefined;
  const a0 = state.active;
  const goal: RunGoal | undefined = a0 ? (!a0.sessionId && !a0.steps.length ? goalFromTitle(a0.title) : undefined) : paramGoal;
  const goalRunTitle = paramGoal ? goalTitle(paramGoal, u) : undefined;
  const title = session?.title ?? workout?.title ?? goalRunTitle ?? 'Free run';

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
  // The running page swipes between numbers (0) and the map (1).
  const [pageW, setPageW] = useState(0);
  const [page, setPage] = useState(0);
  const pager = useRef<ScrollView>(null);
  const onPagerScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!pageW) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / pageW);
    if (i !== page) setPage(i);
  };
  const goPage = (i: number) => {
    pager.current?.scrollTo({ x: i * pageW, animated: true });
    setPage(i);
  };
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
      // One simulated second per tick. The tick rate follows the Demo 1x / 5x / 20x pill, even mid-run.
      let timer: ReturnType<typeof setTimeout>;
      const loop = () => {
        vt += 1000;
        const s = stateRef.current;
        const l = live(s);
        const kind = s.active?.steps[s.active.stepIndex]?.pace ?? 'easy';
        const [a, b] = paceFor(s, kind === 'walk' ? 'recovery' : kind, vt);
        const pace = kind === 'walk' ? 720 : (a + b) / 2;
        dispatch({ type: 'sampled', fix: runner.step(vt, paused || l?.phase === 'paused' ? undefined : pace) });
        timer = setTimeout(loop, 1000 / speedRef.current);
      };
      timer = setTimeout(loop, 1000 / speedRef.current);
      source.current = { now: () => vt, stop: () => clearTimeout(timer), setPaused: (x) => (paused = x) };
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
      // "Go" holds for a beat, then the run starts.
      tap('medium');
      if (p.voice) say('Go', 1.1);
      const t = setTimeout(() => {
        setCount(null);
        markWarmed(false);
        dispatch({ type: 'runStarted', now: Date.now(), id: uid(), sessionId: session?.id, workout: workout ? { title: workout.title, type: workout.type, steps: workout.steps } : undefined, title: goalRunTitle });
        startSource();
      }, 450);
      return () => clearTimeout(t);
    }
    tap();
    if (p.voice) say(String(count), 1.1);
    const t = setTimeout(() => setCount((c) => (c === null ? null : c - 1)), 900);
    return () => clearTimeout(t);
  }, [count]);

  // go=1 (from the Run tab): skip the ready screen when location is already allowed or Demo GPS is on.
  const wantsGo = params.go === '1' && !state.active;
  const [goPending, setGoPending] = useState(wantsGo);
  const goChecked = useRef(false);
  useEffect(() => {
    if (!wantsGo || goChecked.current) return;
    goChecked.current = true;
    let alive = true;
    (async () => {
      let ok = p.demoGps;
      if (!ok) {
        try {
          ok = (await Location.getForegroundPermissionsAsync()).status === 'granted';
        } catch {
          ok = false;
        }
      }
      if (!alive) return;
      setGoPending(false);
      if (ok) begin();
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The progress dot bounces once for each joy moment: the goal, or a finished step of a guided run.
  const [hop, setHop] = useState(0);
  const stepMark = state.active ? state.active.stepIndex + (L?.stepsDone ? 1 : 0) : -1;
  const lastStep = useRef(stepMark);
  useEffect(() => {
    if (stepMark > lastStep.current && lastStep.current >= 0) setHop((h) => h + 1);
    lastStep.current = stepMark;
  }, [stepMark]);

  // Say "Goal reached" once. A run restored after the goal stays quiet.
  const goalKey = goal ? (goal.kind === 'time' ? `t${goal.seconds}` : `d${goal.meters}`) : '';
  const goalReached = goal && L ? goalProgress(goal, L.distanceM, L.movingS) >= 1 : false;
  const goalSaid = useRef<boolean | null>(null);
  useEffect(() => {
    if (!goal || !L) return;
    if (goalSaid.current === null) {
      goalSaid.current = goalReached;
      return;
    }
    if (goalReached && !goalSaid.current) {
      goalSaid.current = true;
      setHop((h) => h + 1);
      tap('success');
      if (p.voice) say(`Goal reached. ${goalSpoken(goal, u)}.`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goalKey, goalReached, !!L]);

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
    setLeaving(true);
    source.current?.stop('finished');
    source.current = null;
    hush();
    dispatch({ type: 'runFinished', now: clock() });
    tap('success');
    router.replace({ pathname: '/run/[id]', params: { id, fresh: '1' } });
  };
  const discard = () => {
    setLeaving(true);
    source.current?.stop('discarded');
    source.current = null;
    dispatch({ type: 'runDiscarded' });
    // Back to wherever the run was started from (Home, Plans or the Run tab). A restored run has nothing behind it.
    if (router.canGoBack()) router.back();
    else router.replace('/');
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

  // ───────── go=1: a plain screen while we check the permission, so the ready screen never flashes
  if (!L && goPending && count === null) {
    return (
      <View style={[styles.screen, { backgroundColor: C.runBg }]}>
        <StatusBar style={C.statusBar} />
      </View>
    );
  }

  // ───────── ready
  if (!L) {
    const planLines = compactSteps(steps, u);
    const why = session?.why ?? workout?.blurb ?? (paramGoal ? goalWhy(paramGoal, u) : 'No targets, just run. Distance, pace and splits are recorded.');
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
            <T style={styles.eyebrow}>{session ? 'Today’s session' : workout ? `${workout.level} workout` : paramGoal ? 'Goal run' : 'Free run'}</T>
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
            <Breathe on={count === null}>
              <Press onPress={begin} style={[styles.controlButton, styles.startControl]} scale={0.96} accessibilityLabel="Start run">
                <T style={styles.startText}>Start run</T>
              </Press>
            </Breathe>
          </View>
        </View>
        {count !== null && <Countdown n={count} />}
      </View>
    );
  }

  // ───────── recording: one run page. Swipe between the numbers and the map.
  const paused = L.phase !== 'running';
  const step = L.step;
  const guidance = paused ? undefined : L.guidance === 'on' ? 'right on pace' : L.guidance === 'fast' ? 'ease off a touch' : L.guidance === 'slow' ? 'pick it up gently' : undefined;
  const ghost = L.ghost;
  const bodyStats = bodyStatsOf(L, hrRef);
  const target = targetFor(state, steps, L, u);
  const hero = heroFor(L, goal, steps.length > 0, target.progress, u);
  const unitLong = u === 'mi' ? 'Miles' : 'Kilometers';
  const paceSec = L.pace ?? (paused ? L.avgPace : undefined);
  const emptyPace = !paceSec || !isFinite(paceSec) || paceSec > 3600;
  const paceText = fmtPace(emptyPace ? undefined : paceSec, u);
  const topStats: { label: string; value: string }[] =
    !goal && !steps.length
      ? [
          { label: `Pace /${u}`, value: paceText },
          { label: `Avg /${u}`, value: fmtPace(L.avgPace, u) },
          { label: 'Time', value: fmtDuration(L.movingS) },
        ]
      : [
          { label: unitLong, value: fmtDist(L.distanceM, u) },
          { label: `Pace /${u}`, value: paceText },
          { label: 'Time', value: fmtDuration(L.movingS) },
        ];
  const coachLine = paused
    ? 'Paused. Moving time is stopped.'
    : guidance
      ? `Lacey: ${guidance}`
      : step
        ? step.next
          ? `Lacey: next up, ${step.next.toLowerCase()}`
          : 'Lacey: keep it controlled.'
        : L.stepsDone
          ? 'Lacey: session complete. Pause, then hold to finish.'
          : goal
            ? goalReached
              ? 'Lacey: goal done. Keep going, or pause and hold to finish.'
              : 'Lacey: easy rhythm. I will tell you when you get there.'
            : 'Lacey: no target, just run.';
  const phaseLabel = L.phase === 'autopaused' ? 'AUTO-PAUSED' : paused ? 'PAUSED' : 'RUNNING';
  const mapStats = [demo ? `${bodyStats.hr} bpm` : '', `${bodyStats.kcal} kcal`, demo && bodyStats.cadence ? `${bodyStats.cadence} spm` : ''].filter(Boolean);
  const giantSize = Math.max(56, Math.min(compact ? 108 : 128, (pageW - 40) / (Math.max(4, hero.value.length) * 0.6 + 0.2)));
  const progressCaption = goal ? `Goal ${goalShort(goal, u)}` : steps.length ? `Workout · ${target.detail}` : '';

  return (
    <View style={[styles.screen, { backgroundColor: C.runBg }]}>
      <StatusBar style={C.statusBar} />
      <View style={[styles.runLayout, { paddingTop: top, paddingBottom: bottom }, wrap]}>
        <View style={[styles.topRow, { paddingHorizontal: 20 }]}>
          <Press onPress={() => setLocked(true)} style={styles.runRound} accessibilityLabel="Lock screen">
            <Ionicons name="lock-open" size={18} color={C.runInk} />
          </Press>
          <View style={styles.headerCenter}>
            <T style={styles.runTitle} numberOfLines={1}>{L.title}</T>
            <View style={styles.phaseRow}>
              <View style={[styles.runDot, paused && { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: C.runInk }]} />
              <T style={styles.runPhase}>{phaseLabel}</T>
            </View>
          </View>
          <GpsPill onPage demo={demo} speed={speed} onSpeed={() => setSpeed((x) => (x === 1 ? 5 : x === 5 ? 20 : 1))} fix={null} quality={L.gps} note={gpsHow === 'foreground' ? 'stops if locked' : undefined} />
        </View>

        <View style={{ flex: 1 }} onLayout={(e) => setPageW(Math.round(e.nativeEvent.layout.width))}>
          {pageW > 0 && (
            <ScrollView
              ref={pager}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={32}
              onScroll={onPagerScroll}
              style={{ flex: 1 }}>
              <View style={[styles.page, { width: pageW }]} accessibilityLabel="Run numbers">
                <View style={styles.topStats}>
                  {topStats.map((x) => (
                    <View key={x.label} style={styles.topStat}>
                      <T style={[styles.topStatValue, compact && styles.topStatValueCompact]} numberOfLines={1}>{x.value}</T>
                      <T style={styles.topStatLabel}>{x.label}</T>
                    </View>
                  ))}
                </View>

                <View style={styles.heroWrap}>
                  {hero.eyebrow ? (
                    <PopIn key={hero.eyebrow}>
                      <T style={styles.heroEyebrow} numberOfLines={1}>{hero.eyebrow}</T>
                    </PopIn>
                  ) : null}
                  <Dim paused={paused}>
                    <T
                      style={[styles.giant, { fontSize: giantSize, lineHeight: Math.round(giantSize * 1.06), letterSpacing: -giantSize * 0.03, paddingHorizontal: Math.round(giantSize * 0.08) }]}
                      numberOfLines={1}
                      accessibilityLabel={`${hero.value} ${hero.label}`}>
                      {hero.value}
                    </T>
                  </Dim>
                  <T style={styles.heroLabel}>{hero.label}</T>
                  {step?.pace ? <T style={styles.heroDetail}>{`Target ${fmtPaceRange(step.pace, u)} /${u}`}</T> : null}
                </View>

                <View style={styles.progressBlock}>
                  <Trail value={hero.progress === undefined ? undefined : clamp(hero.progress)} walking={!paused} hop={hop} size={compact ? 52 : 64} track={hero.progress === undefined ? C.line2 : C.runTrack} fill={C.runInk} />
                  {hero.progress !== undefined ? (
                    <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
                      <T style={styles.progressText} numberOfLines={1}>{progressCaption}</T>
                      <T style={styles.progressText}>{`${Math.min(100, Math.floor(clamp(hero.progress) * 100))}%`}</T>
                    </Row>
                  ) : null}
                </View>
                <T style={[styles.runCoach, compact && { marginTop: 8 }]} numberOfLines={2}>{coachLine}</T>
              </View>

              <View style={[styles.page, { width: pageW }]} accessibilityLabel="Run map">
                <View style={styles.mapTopStats}>
                  {[
                    { label: unitLong, value: fmtDist(L.distanceM, u) },
                    { label: `Pace /${u}`, value: paceText },
                    { label: 'Time', value: fmtDuration(L.movingS) },
                  ].map((x) => (
                    <View key={x.label} style={styles.topStat}>
                      <T style={[styles.topStatValue, compact && styles.topStatValueCompact]} numberOfLines={1}>{x.value}</T>
                      <T style={styles.topStatLabel}>{x.label}</T>
                    </View>
                  ))}
                </View>
                <View style={styles.mapCard}>
                  <LiveMap planned={planned} track={runTrack} here={here} style={{ flex: 1 }} padTop={22} padBottom={48} />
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
                      {mapStats.map((x) => <T key={x} style={styles.mapStatText}>{x}</T>)}
                    </View>
                  </View>
                </View>
              </View>
            </ScrollView>
          )}
        </View>

        <View style={[styles.runControls, compact && { paddingTop: 6 }]}>
          <Row style={{ gap: 18, alignItems: 'center', justifyContent: 'center' }}>
            {paused && (
              <PopIn from={0.85}>
                <HoldButton onDone={() => finish()} />
              </PopIn>
            )}
            <Bump trigger={paused} amount={0.06}>
              <Press onPress={paused ? resume : pause} style={[styles.bigRound, compact && styles.bigRoundCompact]} scale={0.94} accessibilityLabel={paused ? 'Resume' : 'Pause'}>
                <SwapIn key={paused ? 'play' : 'pause'}>
                  <Ionicons name={paused ? 'play' : 'pause'} size={compact ? 34 : 40} color={C.runBg} style={paused ? { marginLeft: 5 } : undefined} />
                </SwapIn>
              </Press>
            </Bump>
          </Row>
          <View style={styles.dots}>
            <Dots count={2} index={page} onPick={goPage} color={C.runInk} idle={C.quiet} />
          </View>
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

/** The giant number in the middle of the run page, by kind of run. */
function heroFor(L: LiveView, goal: RunGoal | undefined, guided: boolean, workoutProgress: number, u: Units): { eyebrow?: string; value: string; label: string; progress?: number } {
  const unitLong = u === 'mi' ? 'Miles' : 'Kilometers';
  if (goal) {
    const prog = goalProgress(goal, L.distanceM, L.movingS);
    if (goal.kind === 'time') {
      const left = goal.seconds - L.movingS;
      return left > 0
        ? { eyebrow: `${goalShort(goal, u)} goal`, value: fmtDuration(left), label: 'Time left', progress: prog }
        : { eyebrow: 'Goal reached', value: `+${fmtDuration(-left)}`, label: 'Over your goal', progress: 1 };
    }
    const left = goal.meters - L.distanceM;
    return left > 0
      ? { eyebrow: `${goalShort(goal, u)} goal`, value: fmtDist(left, u), label: `${unitLong} to go`, progress: prog }
      : { eyebrow: 'Goal reached', value: fmtDist(L.distanceM, u), label: unitLong, progress: 1 };
  }
  if (guided) {
    const step = L.step;
    if (!step) return { eyebrow: L.stepsDone ? 'Session complete' : undefined, value: fmtDist(L.distanceM, u), label: unitLong, progress: L.stepsDone ? 1 : workoutProgress };
    const eyebrow = step.index ? `${step.label} ${step.index} of ${step.of}` : step.label;
    if (step.remainingM !== undefined)
      return step.remainingM >= 1000
        ? { eyebrow, value: fmtDist(step.remainingM, u), label: `${unitLong} left`, progress: workoutProgress }
        : { eyebrow, value: String(Math.ceil(step.remainingM)), label: 'Meters left', progress: workoutProgress };
    if (step.remainingS !== undefined) return { eyebrow, value: fmtDuration(step.remainingS), label: 'Time left', progress: workoutProgress };
    return { eyebrow, value: fmtDist(L.distanceM, u), label: unitLong, progress: workoutProgress };
  }
  return { value: fmtDist(L.distanceM, u), label: unitLong };
}

function goalWhy(g: RunGoal, u: Units): string {
  if (g.kind === 'time') return `Run for ${goalSpoken(g, u)}. Lace counts the time down and tells you when you are done.`;
  return `Run ${goalSpoken(g, u)}. Lace counts the distance down and tells you when you get there.`;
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

function GpsPill({ demo, speed, onSpeed, fix, quality, note, onPage }: { demo: boolean; speed: number; onSpeed?: () => void; fix: Fix | null; quality?: 'none' | 'good' | 'ok' | 'poor'; note?: string; onPage?: boolean }) {
  const C = useColors();
  const styles = useStyles();
  const q = quality ?? (demo ? 'good' : !fix ? 'none' : fix.acc <= 10 ? 'good' : fix.acc <= 25 ? 'ok' : 'poor');
  const bars = q === 'good' ? 3 : q === 'ok' ? 2 : q === 'poor' ? 1 : 0;
  // On the run page every mark is dark; signal strength reads from how many bars are filled.
  const barColor = onPage ? C.runInk : q === 'good' ? C.good : q === 'none' ? C.fill2 : C.warn;
  const idle = onPage ? C.runTrack : C.fill2;
  return (
    <Pressable onPress={onSpeed} disabled={!onSpeed || !demo} style={[styles.gps, onPage && styles.gpsRun]} accessibilityLabel={demo ? `Demo GPS ${speed} times` : 'GPS status'}>
      <Row style={{ gap: 2, alignItems: 'flex-end' }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ width: 3.5, height: 5 + i * 4, borderRadius: 1.5, backgroundColor: i < bars ? barColor : idle }} />
        ))}
      </Row>
      <T style={[styles.gpsText, onPage && { color: C.runInk }]} numberOfLines={1}>{demo ? `Demo ${speed}×` : q === 'none' ? 'Finding GPS' : note ? `GPS · ${note}` : 'GPS'}</T>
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
      // Each number lands with a small overshoot, never from zero.
      opacity.value = 0;
      scale.value = 0.6;
      opacity.value = withTiming(1, { duration: 120 });
      scale.value = withSpring(1, SPRING.pop);
    }
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(scale);
    };
  }, [n, reduced, opacity, scale]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  const go = n <= 0;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.runBg, alignItems: 'center', justifyContent: 'center', zIndex: 30 }]}>
      <StatusBar style={C.statusBar} />
      <Animated.View style={animated}>
        <T style={[styles.countText, go && styles.countGo]} accessibilityLiveRegion="assertive">{go ? 'Go' : n}</T>
      </Animated.View>
      <T style={styles.countLabel}>{go ? 'Have a good run' : 'Get ready'}</T>
    </View>
  );
}

/** The giant number dims while paused, and breathes slowly so a paused run is obvious from arm's length. */
function Dim({ paused, children }: { paused: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    cancelAnimation(o);
    if (!paused) o.value = withTiming(1, { duration: 200 });
    else if (reduced) o.value = withTiming(0.45, { duration: 200 });
    else o.value = withSequence(withTiming(0.4, { duration: 240 }), withRepeat(withSequence(withTiming(0.7, { duration: 900 }), withTiming(0.4, { duration: 900 })), -1));
    return () => cancelAnimation(o);
  }, [paused, reduced, o]);
  const st = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={st}>{children}</Animated.View>;
}

/** Icons that swap in place: a quick scale-and-fade, no bounce. */
function SwapIn({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const a = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    a.value = withTiming(1, { duration: 160, easing: Easing.out(Easing.cubic) });
  }, [a]);
  const st = useAnimatedStyle(() => ({ opacity: a.value, transform: [{ scale: reduced ? 1 : 0.6 + 0.4 * a.value }] }));
  return <Animated.View style={st}>{children}</Animated.View>;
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
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.runTrack }, fill]} />
      <Ionicons name="stop" size={18} color={C.runInk} />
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
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.runTrack }, fill]} />
        <Ionicons name="lock-closed" size={16} color={C.runInk} />
        <T style={{ color: C.runInk, fontWeight: '800' }}>Hold to unlock</T>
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
  gpsRun: { backgroundColor: C.runTrack },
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
  headerCenter: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  phaseRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  startControl: { backgroundColor: C.ink },
  startText: { color: C.onInk, fontSize: 19, fontWeight: '900', letterSpacing: 0.4, textTransform: 'uppercase' },
  // the running page: paper and ink
  runRound: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.runTrack, alignItems: 'center', justifyContent: 'center' },
  runTitle: { color: C.runInk, fontWeight: '800', fontSize: 15, maxWidth: '100%' },
  runDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.runInk },
  runPhase: { color: C.runInk, fontSize: 12, fontWeight: '800', letterSpacing: 1.4 },
  page: { flex: 1, paddingHorizontal: 20 },
  topStats: { flexDirection: 'row', marginTop: 18 },
  mapTopStats: { flexDirection: 'row', marginTop: 18, marginBottom: 14 },
  topStat: { flex: 1, alignItems: 'center' },
  topStatValue: { color: C.runInk, fontSize: 30, lineHeight: 34, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  topStatValueCompact: { fontSize: 25, lineHeight: 29 },
  topStatLabel: { color: C.runInk, fontSize: 13, fontWeight: '600', marginTop: 2 },
  heroWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heroEyebrow: { color: C.runInk, fontSize: 16, fontWeight: '800', letterSpacing: 0.2, marginBottom: 2 },
  giant: { color: C.runInk, fontWeight: '900', fontVariant: ['tabular-nums'], textAlign: 'center', },
  heroLabel: { color: C.runInk2, fontSize: 22, fontWeight: '700', marginTop: 2 },
  heroDetail: { color: C.runInk, fontSize: 15, fontWeight: '600', marginTop: 8, fontVariant: ['tabular-nums'] },
  progressBlock: { marginTop: 6 },
  progressText: { color: C.runInk, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  runCoach: { color: C.runInk, fontSize: 15, lineHeight: 20, textAlign: 'center', marginTop: 14, marginBottom: 6 },
  mapCard: { flex: 1, borderRadius: 22, overflow: 'hidden', marginBottom: 6 },
  ghostChip: { position: 'absolute', top: 12, right: 12, minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: C.bar, paddingHorizontal: 10, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  ghostText: { fontWeight: '800', fontSize: 12, color: C.ink, fontVariant: ['tabular-nums'] },
  mapStatsWrap: { position: 'absolute', left: 0, right: 0, bottom: 11, alignItems: 'center' },
  mapStats: { flexDirection: 'row', alignItems: 'center', gap: 13, height: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: C.bar },
  mapStatText: { color: C.ink2, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  runControls: { alignItems: 'center', paddingTop: 10 },
  bigRound: { width: 96, height: 96, borderRadius: 48, backgroundColor: C.runInk, alignItems: 'center', justifyContent: 'center' },
  bigRoundCompact: { width: 84, height: 84, borderRadius: 42 },
  dots: { marginTop: 16 },
  finishBtn: { height: 64, paddingHorizontal: 20, borderRadius: 32, backgroundColor: C.runTrack, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  finishLabel: { color: C.runInk, fontSize: 15, fontWeight: '800' },
  unlockBtn: { width: 220, height: 60, borderRadius: 30, backgroundColor: C.runBg, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  countText: { color: C.runInk, fontSize: 180, lineHeight: 190, fontWeight: '900', letterSpacing: -7, fontVariant: ['tabular-nums'], textAlign: 'center', },
  countGo: { fontSize: 150, lineHeight: 190, letterSpacing: -5 },
  countLabel: { color: C.runInk2, fontSize: 22, fontWeight: '700', marginTop: 6 },
  dialogWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.scrim, alignItems: 'center', justifyContent: 'center', padding: 24, zIndex: 50 },
  dialog: { backgroundColor: C.card, borderRadius: 28, padding: 22, width: '100%', maxWidth: 380, ...(C.shadowFloat as object) } as object,
  dialogBtn: { flex: 1, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
}));
