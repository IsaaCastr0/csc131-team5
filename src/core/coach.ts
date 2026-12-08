import { addDays, dayKey, daysBetween, weekStart, WEEKDAY_LONG, weekday, DAY_MS } from './dates';
import { bestSegment, haversine } from './geo';
import { fmtDuration, MILE } from './format';
import { defaultGoal5k, fiveKFromAnswers, paceRange, riegel } from './paces';
import { buildPlan, goalsInfo, goalsOf, isHard, makeSession } from './planner';
import { currentPace, ghostDelta, pause, resume, sample, startActive, tick, workCount, workIndex } from './recorder';
import { ghostCandidate, learnRoute } from './routes';
import type { BestKind, CumPoint, Feel, Fix, Goal, LatLng, PaceKind, Profile, Run, Session, SessionType, State, Step } from './types';

export type OnboardingAnswers = Pick<Profile, 'name' | 'goal' | 'goals' | 'runDays' | 'nonstopMin' | 'easyMile' | 'units'>;

export type Event =
  | { type: 'onboarded'; now: number; answers: OnboardingAnswers }
  | { type: 'demoSeeded'; state: State }
  | { type: 'runStarted'; now: number; id: string; sessionId?: string; workout?: { title: string; type: SessionType; steps: Step[] }; /** Free runs only, e.g. "45 min run" for a goal run. */ title?: string }
  | { type: 'sampled'; fix: Fix }
  | { type: 'ticked'; now: number }
  | { type: 'paused'; now: number }
  | { type: 'resumed'; now: number }
  | { type: 'runFinished'; now: number }
  | { type: 'runDiscarded' }
  | { type: 'effortRated'; now: number; runId: string; feel: Feel }
  | { type: 'sessionSkipped'; sessionId: string }
  | { type: 'settingsChanged'; patch: Partial<Pick<Profile, 'units' | 'voice' | 'autoPause' | 'demoGps' | 'name' | 'goal5kSec'>> }
  | { type: 'planRebuilt'; now: number; goal?: Goal; goals?: Goal[]; runDays?: number[] }
  | { type: 'routeRenamed'; routeId: string; name: string }
  | { type: 'runDeleted'; runId: string }
  | { type: 'proUnlocked' }
  | { type: 'reset' };

export const FEEL_LABELS: Record<Feel, string> = { 1: 'Easy', 2: 'Comfortable', 3: 'Solid', 4: 'Hard', 5: 'Too much' };
const QUALITY = new Set(['intervals', 'tempo', 'hills', 'benchmark']);

// ───────────────────────── reducer

export function reduce(state: State, e: Event): State {
  const p = state.profile;
  const opts = { autoPause: p?.autoPause ?? true, units: p?.units ?? 'mi' };
  switch (e.type) {
    case 'onboarded': {
      const base5kSec = fiveKFromAnswers(e.answers.easyMile, e.answers.nonstopMin);
      const goals = goalsOf(e.answers);
      const profile: Profile = {
        ...e.answers,
        goal: goals[0],
        ...(goals.length > 1 ? { goals } : { goals: undefined }),
        voice: true,
        autoPause: true,
        demoGps: false,
        pro: false,
        paceScale: 1,
        base5kSec,
        goal5kSec: defaultGoal5k(base5kSec),
        joinedAt: e.now,
      };
      const plan = buildPlan(profile, dayKey(e.now), base5kSec);
      if (e.answers.easyMile === 'unsure' && plan.sessions[0]) {
        // No pace yet: the first session becomes a gentle benchmark so paces are real from week 1.
        const first = plan.sessions[0];
        // Always a mile here, even for "go longer": a first-day 5K time trial is too much.
        plan.sessions[0] = { ...makeSession('benchmark', first.date, 0, { ...profile, goal: 'faster' }, base5kSec), why: 'Run it comfortably hard. It shows where you start, and every pace builds from it.' };
      }
      return { version: 1, profile, plan, runs: [], routes: [], notes: [] };
    }
    case 'demoSeeded':
      return e.state;
    case 'runStarted': {
      if (!p) return state;
      const session = state.plan?.sessions.find((s) => s.id === e.sessionId);
      const active = startActive({
        id: e.id,
        now: e.now,
        title: session?.title ?? e.workout?.title ?? e.title ?? timeOfDayTitle(e.now),
        sessionId: session?.id,
        sessionType: session?.type ?? e.workout?.type,
        goalRun: !session && !e.workout && !!e.title,
        steps: session?.steps ?? e.workout?.steps ?? [],
        units: p.units,
      });
      return { ...state, active };
    }
    case 'sampled': {
      if (!state.active) return state;
      let a = sample(state.active, e.fix, opts);
      if (!a.ghostChecked && a.last) {
        const r = ghostCandidate(state.routes, [a.last.lat, a.last.lng]);
        const best = r && state.runs.find((x) => x.id === r.bestRunId);
        a = { ...a, ghostChecked: true, ghost: r && best ? { routeId: r.id, name: r.name, cum: best.cum } : undefined };
      }
      return { ...state, active: a };
    }
    case 'ticked':
      return state.active ? { ...state, active: tick(state.active, e.now, opts) } : state;
    case 'paused':
      return state.active ? { ...state, active: pause(state.active, e.now, opts) } : state;
    case 'resumed':
      return state.active ? { ...state, active: resume(state.active, e.now) } : state;
    case 'runDiscarded':
      return { ...state, active: undefined };
    case 'runFinished':
      return finishRun(state, e.now);
    case 'effortRated':
      return rate(state, e.runId, e.feel, e.now);
    case 'sessionSkipped':
      return state.plan
        ? { ...state, plan: { ...state.plan, sessions: state.plan.sessions.map((s) => (s.id === e.sessionId ? { ...s, skipped: true } : s)) } }
        : state;
    case 'settingsChanged':
      return p ? { ...state, profile: { ...p, ...e.patch } } : state;
    case 'planRebuilt': {
      if (!p) return state;
      const goals = e.goals?.length ? goalsOf({ goal: e.goals[0], goals: e.goals }) : e.goal ? [e.goal] : goalsOf(p);
      const profile: Profile = { ...p, goal: goals[0], goals: goals.length > 1 ? goals : undefined, runDays: e.runDays ?? p.runDays };
      const plan = buildPlan(profile, dayKey(e.now), fiveKEstimate(state, e.now));
      const note = { id: `note-${e.now}`, at: e.now, text: `New ${goalsInfo(goals).block.toLowerCase()} built around your ${profile.runDays.length} run days.` };
      return { ...state, profile, plan, notes: [note, ...state.notes] };
    }
    case 'routeRenamed':
      return { ...state, routes: state.routes.map((r) => (r.id === e.routeId ? { ...r, name: e.name } : r)) };
    case 'runDeleted': {
      const run = state.runs.find((r) => r.id === e.runId);
      return {
        ...state,
        runs: state.runs.filter((r) => r.id !== e.runId),
        routes: state.routes.map((r) => ({ ...r, runIds: r.runIds.filter((id) => id !== e.runId) })).filter((r) => r.runIds.length > 0),
        plan: state.plan && run?.sessionId ? { ...state.plan, sessions: state.plan.sessions.map((s) => (s.runId === e.runId ? { ...s, runId: undefined } : s)) } : state.plan,
      };
    }
    case 'proUnlocked':
      return p ? { ...state, profile: { ...p, pro: true } } : state;
    case 'reset':
      return { version: 1, runs: [], routes: [], notes: [] };
  }
}

/** Plan days an open run can stand in for: no reps, no target pace changes. */
const OPEN_RUN_FITS: SessionType[] = ['easy', 'long', 'recovery'];

function timeOfDayTitle(ms: number) {
  const h = new Date(ms).getHours();
  return h < 5 ? 'Night run' : h < 12 ? 'Morning run' : h < 17 ? 'Afternoon run' : h < 21 ? 'Evening run' : 'Night run';
}

export function bestsOf(run: Pick<Run, 'cum' | 'distanceM'>): Record<BestKind, number | undefined> {
  return { mile: bestSegment(run.cum, MILE), '5k': bestSegment(run.cum, 5000), longest: run.distanceM };
}

function finishRun(state: State, now: number): State {
  const a = state.active;
  if (!a || !state.profile) return state;
  const done = tick(a, now, { autoPause: state.profile.autoPause, units: state.profile.units });
  const track: LatLng[] = done.track.map(([lat, lng]) => [lat, lng]);
  if (done.last && track.length) track.push([done.last.lat, done.last.lng]);
  const cum: CumPoint[] = [[0, 0], ...done.track.map(([, , d, m]) => [d, m] as CumPoint), [done.distanceM, done.movingS]];

  // Link to a session: the one started from, or, for a plain open run, today's easy or long run.
  // Goal runs, guided workouts and structured days (intervals, tempo...) never get linked by accident,
  // so a 10 minute jog can't show up as "Intervals" or tick off a workout it wasn't.
  const todayKey = dayKey(a.startedAt);
  let sessionId = a.sessionId;
  if (!sessionId && !a.sessionType && !a.goalRun)
    sessionId = state.plan?.sessions.find((s) => s.date === todayKey && !s.runId && !s.skipped && OPEN_RUN_FITS.includes(s.type))?.id;
  const session = state.plan?.sessions.find((s) => s.id === sessionId);

  const run: Run = {
    id: a.id,
    startedAt: a.startedAt,
    endedAt: now,
    title: session?.title ?? a.title,
    sessionId,
    sessionType: session?.type ?? a.sessionType,
    distanceM: done.distanceM,
    movingS: done.movingS,
    elapsedS: (now - a.startedAt) / 1000,
    track,
    cum,
    reps: done.reps,
    bests: [],
  };

  // Personal bests against every earlier run.
  if (state.runs.length) {
    const mine = bestsOf(run);
    const prev = state.runs.map(bestsOf);
    if (mine.mile && prev.every((b) => !b.mile || mine.mile! < b.mile)) run.bests.push('mile');
    if (mine['5k'] && prev.every((b) => !b['5k'] || mine['5k']! < b['5k'])) run.bests.push('5k');
    if (prev.every((b) => (b.longest ?? 0) < run.distanceM)) run.bests.push('longest');
  }

  const learned = learnRoute(state.routes, run);
  if (learned.route && learned.deltaS !== undefined) {
    run.routeId = learned.route.id;
    run.ghostDeltaS = learned.deltaS;
    run.newRouteBest = learned.isNewBest;
  } else if (learned.route) run.routeId = learned.route.id;

  let profile = state.profile;
  const notes = [...state.notes];
  let sessions = state.plan?.sessions ?? [];
  if (session) {
    sessions = sessions.map((s) => (s.id === session.id ? { ...s, runId: run.id } : s));
    // A carried-over session replaces today's easy one.
    if (session.date < todayKey) {
      sessions = sessions.map((s) => (s.date === todayKey && !s.runId && !s.skipped ? { ...s, skipped: true, changed: `Swapped for the ${session.title.toLowerCase()} you moved here.` } : s));
    }
    if (session.type === 'benchmark') {
      const effort = run.reps.find((r) => r.pace === 'benchmark');
      if (effort && effort.distanceM > 1000) {
        const est = Math.round(riegel(effort.movingS, effort.distanceM, 5000));
        profile = { ...profile, base5kSec: est, paceScale: 1 };
        // Paces come from the best recent 5K, so say so when an older run still beats this one.
        const recent = fiveKEstimate({ ...state, profile, runs: [run, ...state.runs] }, now);
        const text =
          recent < est - 5
            ? `Benchmark logged: this mile points to a ${fmtDuration(est)} 5K. Your recent ${fmtDuration(recent)} 5K is faster, so your paces stay put.`
            : `Benchmark logged: this mile points to a ${fmtDuration(est)} 5K. Your paces now build from it.`;
        notes.unshift({ id: `note-${now}-bench`, at: now, runId: run.id, text });
      }
    }
  }

  return {
    ...state,
    profile,
    active: undefined,
    runs: [run, ...state.runs],
    routes: learned.routes,
    plan: state.plan ? { ...state.plan, sessions } : state.plan,
    notes,
  };
}

function rate(state: State, runId: string, feel: Feel, now: number): State {
  const run = state.runs.find((r) => r.id === runId);
  if (!run || !state.profile) return state;
  let profile = state.profile;
  let sessions = state.plan?.sessions ?? [];
  const runs = state.runs.map((r) => (r.id === runId ? { ...r, feel } : r));
  const type = run.sessionType ?? 'easy';
  const quality = QUALITY.has(type);
  const runDay = dayKey(run.startedAt);
  let text: string;

  if (feel === 5 || (feel >= 4 && !quality)) {
    const next = sessions.find((s) => s.date > runDay && isHard(s.type) && !s.runId && !s.skipped);
    if (next) {
      const eased = { ...makeSession('easy', next.date, next.week, profile, fiveKEstimate(state, now)), changed: `Eased after a run that felt ${FEEL_LABELS[feel].toLowerCase()}.` };
      sessions = sessions.map((s) => (s.id === next.id ? eased : s));
      text = `That felt ${FEEL_LABELS[feel].toLowerCase()}, so ${WEEKDAY_LONG[weekday(next.date)]}'s ${next.title.toLowerCase()} is now an easy run. Recover first.`;
    } else text = `That felt ${FEEL_LABELS[feel].toLowerCase()}. Take tomorrow easy.`;
  } else if (quality && feel <= 2) {
    const prev = runs.find((r) => r.id !== runId && r.startedAt < run.startedAt && QUALITY.has(r.sessionType ?? '') && r.feel !== undefined);
    if (prev && prev.feel! <= 2) {
      profile = { ...profile, paceScale: +(profile.paceScale * 0.98).toFixed(4) };
      text = 'Two hard sessions in a row felt easy. Target paces are 2% faster from now on.';
    } else text = 'Felt easy. One more like that and your paces move up.';
  } else if (quality) text = feel === 3 ? 'Right where it should be. The plan stays as it is.' : 'Hard is the point today. Your next run stays easy.';
  else text = feel <= 2 ? "Good. Easy runs should feel exactly like that." : 'Solid. Keep easy days honest and the hard days get better.';

  // A benchmark keeps its result in the note, so rating it never hides what the run changed.
  const bench = state.notes.find((n) => n.runId === runId && n.id.endsWith('-bench'));
  if (bench) text = `${bench.text} ${text}`;
  const notes = [{ id: `note-${now}-${runId}`, at: now, runId, text }, ...state.notes.filter((n) => n.runId !== runId)];
  return { ...state, profile, runs, notes, plan: state.plan ? { ...state.plan, sessions } : state.plan };
}

// ───────────────────────── selectors

/** Best 5K estimate: your benchmark, or better if recent runs say so. */
export function fiveKEstimate(state: State, now: number, windowDays = 42): number {
  const base = state.profile?.base5kSec ?? 1800;
  let best = base;
  for (const r of state.runs) {
    if (r.startedAt > now || r.startedAt < now - windowDays * DAY_MS) continue;
    const b = bestsOf(r);
    if (b['5k']) best = Math.min(best, b['5k']);
    if (b.mile) best = Math.min(best, riegel(b.mile, MILE, 5000));
  }
  return Math.round(best);
}

export function paceFor(state: State, kind: PaceKind, now: number): [number, number] {
  return paceRange(fiveKEstimate(state, now), kind, state.profile?.paceScale ?? 1);
}

export type SessionStatus = 'done' | 'skipped' | 'missed' | 'today' | 'upcoming';
export function statusOf(s: Session, today: string): SessionStatus {
  if (s.runId) return 'done';
  if (s.skipped) return 'skipped';
  if (s.date < today) return 'missed';
  if (s.date === today) return 'today';
  return 'upcoming';
}

export type Today =
  | { kind: 'none' }
  | { kind: 'session'; session: Session; done: boolean; carried?: boolean; why: string }
  | { kind: 'rest'; next?: Session }
  | { kind: 'finished' };

export function today(state: State, now: number): Today {
  const plan = state.plan;
  if (!plan) return { kind: 'none' };
  const key = dayKey(now);
  const runsToday = state.runs.filter((r) => dayKey(r.startedAt) === key);
  const doneSession = runsToday.map((r) => plan.sessions.find((s) => s.id === r.sessionId)).find(Boolean);
  if (doneSession) return { kind: 'session', session: doneSession, done: true, why: doneSession.why };

  const scheduled = plan.sessions.find((s) => s.date === key && !s.skipped);
  if (!scheduled || !isHard(scheduled.type)) {
    const yesterdayHard = state.runs.some((r) => dayKey(r.startedAt) === addDays(key, -1) && (isHard(r.sessionType ?? 'easy') || (r.feel ?? 0) >= 4));
    const missed = plan.sessions.find((s) => (s.date === addDays(key, -1) || s.date === addDays(key, -2)) && QUALITY.has(s.type) && !s.runId && !s.skipped);
    if (missed && !yesterdayHard && scheduled) {
      return {
        kind: 'session',
        session: missed,
        done: false,
        carried: true,
        why: `Moved from ${WEEKDAY_LONG[weekday(missed.date)]}. It matters more this week than today's easy run.`,
      };
    }
  }
  if (scheduled) return { kind: 'session', session: scheduled, done: false, why: scheduled.changed ?? scheduled.why };
  const next = plan.sessions.find((s) => s.date > key && !s.skipped);
  return next ? { kind: 'rest', next } : { kind: 'finished' };
}

export function planWeek(state: State, now: number) {
  const plan = state.plan;
  if (!plan) return undefined;
  const key = dayKey(now);
  const week = Math.min(plan.weeks - 1, Math.max(0, Math.floor(daysBetween(plan.startDate, key) / 7)));
  return { week, weeks: plan.weeks };
}

export type GridCell = { key: string; state: 'run' | 'rest' | 'missed'; today: boolean };

export function dashboard(state: State, now: number) {
  const units = state.profile?.units ?? 'mi';
  const key = dayKey(now);
  const inRange = (r: Run, from: number, to: number) => {
    const d = daysBetween(dayKey(r.startedAt), key);
    return d >= from && d <= to;
  };
  const cur = state.runs.filter((r) => inRange(r, 0, 29));
  const prev = state.runs.filter((r) => inRange(r, 30, 59));
  const sum = <X,>(rs: X[], f: (r: X) => number) => rs.reduce((a, r) => a + f(r), 0);
  const pct = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 100) : undefined);

  const runDaySet = new Set(state.runs.map((r) => dayKey(r.startedAt)));
  const grid: GridCell[] = [];
  for (let i = 29; i >= 0; i--) {
    const k = addDays(key, -i);
    const missed = state.plan?.sessions.some((s) => s.date === k && statusOf(s, key) === 'missed');
    grid.push({ key: k, state: runDaySet.has(k) ? 'run' : missed ? 'missed' : 'rest', today: i === 0 });
  }

  const thisWeek = weekStart(key);
  const weekly: number[] = [];
  for (let w = 7; w >= 0; w--) {
    const ws = addDays(thisWeek, -7 * w);
    weekly.push(sum(state.runs.filter((r) => weekStart(dayKey(r.startedAt)) === ws), (r) => r.distanceM));
  }
  const days: { key: string; distanceM: number; movingS: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const k = addDays(thisWeek, i);
    const rs = state.runs.filter((r) => dayKey(r.startedAt) === k);
    days.push({ key: k, distanceM: sum(rs, (r) => r.distanceM), movingS: sum(rs, (r) => r.movingS) });
  }
  const weekTotal = sum(days, (d) => d.distanceM);
  const lastWeekSoFar = sum(
    state.runs.filter((r) => {
      const k = dayKey(r.startedAt);
      return k >= addDays(thisWeek, -7) && k <= addDays(key, -7);
    }),
    (r) => r.distanceM,
  );

  const est = fiveKEstimate(state, now);
  const est4w = fiveKEstimate({ ...state, runs: state.runs.filter((r) => r.startedAt < now - 28 * DAY_MS) }, now - 28 * DAY_MS);

  return {
    units,
    tiles: {
      runs: { value: cur.length, delta: pct(cur.length, prev.length), prev: prev.length, days: new Set(cur.map((r) => dayKey(r.startedAt))).size },
      distance: { value: sum(cur, (r) => r.distanceM), delta: pct(sum(cur, (r) => r.distanceM), sum(prev, (r) => r.distanceM)), longest: Math.max(0, ...cur.map((r) => r.distanceM)) },
      time: { value: sum(cur, (r) => r.movingS), delta: pct(sum(cur, (r) => r.movingS), sum(prev, (r) => r.movingS)) },
    },
    grid,
    goalPerWeek: state.profile?.runDays.length ?? 3,
    weekly,
    days,
    weekTotal,
    weekDelta: pct(weekTotal, lastWeekSoFar),
    todayIndex: daysBetween(thisWeek, key),
    fitness: { est, goal: state.profile?.goal5kSec ?? est, fourWeeksAgo: est4w, start: Math.max(est, est4w, state.profile?.base5kSec ?? est) },
  };
}

export function live(state: State) {
  const a = state.active;
  if (!a) return undefined;
  const step = a.steps[a.stepIndex];
  const now = a.lastAt;
  let stepInfo:
    | { label: string; index?: number; of?: number; remainingM?: number; remainingS?: number; progress: number; pace?: [number, number]; next?: string }
    | undefined;
  if (step) {
    const dd = a.distanceM - a.stepStart[0];
    const dt = a.movingS - a.stepStart[1];
    const progress = step.distanceM ? dd / step.distanceM : step.durationS ? dt / step.durationS : 0;
    const nextStep = a.steps[a.stepIndex + 1];
    stepInfo = {
      label: step.label,
      index: step.kind === 'work' && workCount(a.steps) > 1 ? workIndex(a.steps, a.stepIndex) : undefined,
      of: step.kind === 'work' && workCount(a.steps) > 1 ? workCount(a.steps) : undefined,
      remainingM: step.distanceM ? Math.max(0, step.distanceM - dd) : undefined,
      remainingS: step.durationS ? Math.max(0, step.durationS - dt) : undefined,
      progress: Math.min(1, Math.max(0, progress)),
      pace: step.pace && step.pace !== 'walk' ? paceFor(state, step.pace, now) : undefined,
      next: nextStep ? nextStep.label : undefined,
    };
  }
  const pace = currentPace(a);
  let guidance: 'fast' | 'on' | 'slow' | undefined;
  if (stepInfo?.pace && pace) guidance = pace < stepInfo.pace[0] * 0.98 ? 'fast' : pace > stepInfo.pace[1] * 1.02 ? 'slow' : 'on';
  const gps = a.gpsAcc === undefined ? 'none' : a.gpsAcc <= 10 ? 'good' : a.gpsAcc <= 25 ? 'ok' : 'poor';
  return {
    phase: a.phase,
    movingS: a.movingS,
    elapsedS: (a.lastAt - a.startedAt) / 1000,
    distanceM: a.distanceM,
    pace,
    avgPace: a.distanceM > 50 ? a.movingS / (a.distanceM / 1000) : undefined,
    title: a.title,
    step: stepInfo,
    stepsDone: a.stepIndex >= a.steps.length && a.steps.length > 0,
    guidance,
    ghost: a.ghost ? { name: a.ghost.name, delta: ghostDelta(a) } : undefined,
    gps: gps as 'none' | 'good' | 'ok' | 'poor',
    cues: a.cues,
    track: a.track,
  };
}

export function records(state: State) {
  const bests = state.runs.map((r) => ({ r, b: bestsOf(r) }));
  const pick = (k: BestKind, better: (a: number, b: number) => boolean) => {
    let best: { value: number; run: Run } | undefined;
    for (const { r, b } of bests) {
      const v = b[k];
      if (v !== undefined && (!best || better(v, best.value))) best = { value: v, run: r };
    }
    return best;
  };
  const weeks = new Map<string, number>();
  for (const r of state.runs) {
    const w = weekStart(dayKey(r.startedAt));
    weeks.set(w, (weeks.get(w) ?? 0) + r.distanceM);
  }
  return {
    mile: pick('mile', (a, b) => a < b),
    fiveK: pick('5k', (a, b) => a < b),
    longest: pick('longest', (a, b) => a > b),
    bestWeekM: Math.max(0, ...weeks.values()),
    totals: {
      runs: state.runs.length,
      distanceM: state.runs.reduce((a, r) => a + r.distanceM, 0),
      movingS: state.runs.reduce((a, r) => a + r.movingS, 0),
    },
  };
}

export function raceEstimates(state: State, now: number) {
  const fiveK = fiveKEstimate(state, now);
  return [
    { label: 'Mile', distanceM: MILE, seconds: riegel(fiveK, 5000, MILE), pro: false },
    { label: '5K', distanceM: 5000, seconds: fiveK, pro: false },
    { label: '10K', distanceM: 10000, seconds: riegel(fiveK, 5000, 10000), pro: true },
    { label: 'Half marathon', distanceM: 21097.5, seconds: riegel(fiveK, 5000, 21097.5), pro: true },
  ];
}

export { haversine };
