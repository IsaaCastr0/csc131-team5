import { haversine, timeAtDistance } from './geo';
import { fmtDelta, fmtDuration, fmtStepAmount, speakDuration, unitMeters, unitWord } from './format';
import type { ActiveRun, Fix, Step, Units } from './types';

export const MAX_ACC_M = 30;
export const MAX_SPEED_MS = 9;
export const MIN_MOVE_M = 3;

/** How GPS fixes are cleaned before they count as distance. */
export type FilterCfg = {
  /** Drop fixes with an accuracy radius above this, in meters */
  maxAcc: number;
  /** Treat faster movement than this (m/s) as a GPS jump */
  maxSpeed: number;
  /** Only add distance once you've moved this far from the last counted fix */
  minMove: number;
  /** Kalman smoothing, runner speed in m/s. Off when unset. Used by the track test replay. */
  smooth?: number;
};
export const DEFAULT_FILTER: FilterCfg = { maxAcc: MAX_ACC_M, maxSpeed: MAX_SPEED_MS, minMove: MIN_MOVE_M };
export const AUTOPAUSE_AFTER_S = 8;
export const AUTOPAUSE_BELOW_MS = 0.6;
export const RESUME_ABOVE_MS = 1.0;

export function startActive(o: {
  id: string;
  now: number;
  title: string;
  sessionId?: string;
  sessionType?: ActiveRun['sessionType'];
  goalRun?: boolean;
  steps: Step[];
  units: Units;
}): ActiveRun {
  const unitM = unitMeters(o.units);
  const a: ActiveRun = {
    id: o.id,
    startedAt: o.now,
    title: o.title,
    sessionId: o.sessionId,
    sessionType: o.sessionType,
    ...(o.goalRun ? { goalRun: true } : {}),
    phase: 'running',
    lastAt: o.now,
    movingS: 0,
    distanceM: 0,
    rawM: 0,
    rejectStreak: 0,
    recent: [],
    track: [],
    steps: o.steps,
    stepIndex: 0,
    stepStart: [0, 0],
    reps: [],
    cues: [],
    cueSeq: 0,
    nextSplitM: unitM,
    unitM,
    ghostChecked: false,
  };
  if (o.steps.length) cue(a, stepCue(a, o.units), 'step');
  return a;
}

function cue(a: ActiveRun, text: string, kind: 'step' | 'split' | 'done') {
  a.cueSeq += 1;
  a.cues = [...a.cues.slice(-4), { id: a.cueSeq, text, kind }];
}

export function workCount(steps: Step[]) {
  return steps.filter((s) => s.kind === 'work').length;
}

export function workIndex(steps: Step[], i: number) {
  return steps.slice(0, i + 1).filter((s) => s.kind === 'work').length;
}

function stepCue(a: ActiveRun, units: Units): string {
  const s = a.steps[a.stepIndex];
  const amount = fmtStepAmount(s, units).replace(' m', ' meters').replace(' s', ' seconds').replace(' min', ' minutes').replace(' mi', ' mile');
  if (s.kind === 'work' && workCount(a.steps) > 1) return `${s.label} ${workIndex(a.steps, a.stepIndex)} of ${workCount(a.steps)}. ${amount}. Go.`;
  return `${s.label}. ${amount}.`;
}

function speedOver(a: ActiveRun, seconds: number, now: number): number | undefined {
  const pts = a.recent.filter((p) => p.t >= now - seconds * 1000);
  if (pts.length < 2) return undefined;
  const span = (pts[pts.length - 1].t - pts[0].t) / 1000;
  if (span < seconds * 0.75) return undefined;
  return (pts[pts.length - 1].d - pts[0].d) / span;
}

/** Seconds per km over the last 20 s, if moving. */
export function currentPace(a: ActiveRun): number | undefined {
  const v = speedOver(a, 20, a.lastAt);
  return v && v > 0.5 ? 1000 / v : undefined;
}

/** Advance the clock. Moving time only counts while running. */
export function tick(a: ActiveRun, now: number, opts: { autoPause: boolean; units: Units }): ActiveRun {
  if (now <= a.lastAt) return a;
  const next: ActiveRun = { ...a };
  if (next.phase === 'running') next.movingS += (now - a.lastAt) / 1000;
  next.lastAt = now;

  if (opts.autoPause && next.phase === 'running' && next.movingS > AUTOPAUSE_AFTER_S + 2) {
    const v = speedOver(next, AUTOPAUSE_AFTER_S, now);
    if (v !== undefined && v < AUTOPAUSE_BELOW_MS) {
      next.phase = 'autopaused';
      next.movingS = Math.max(next.stepStart[1], next.movingS - AUTOPAUSE_AFTER_S);
    }
  }
  advanceSteps(next, opts.units);
  return next;
}

function advanceSteps(a: ActiveRun, units: Units) {
  const s = a.steps[a.stepIndex];
  if (s) {
    const dd = a.distanceM - a.stepStart[0];
    const dt = a.movingS - a.stepStart[1];
    const done = s.distanceM ? dd >= s.distanceM : s.durationS ? dt >= s.durationS : false;
    if (done) {
      if (s.kind === 'work') a.reps = [...a.reps, { label: s.label, distanceM: dd, movingS: dt, pace: s.pace }];
      a.stepIndex += 1;
      a.stepStart = [a.distanceM, a.movingS];
      if (a.stepIndex < a.steps.length) cue(a, stepCue(a, units), 'step');
      else cue(a, 'Session complete. Nice work. Keep going easy, or finish whenever you like.', 'done');
    }
  }
  while (a.distanceM >= a.nextSplitM) {
    const n = Math.round(a.nextSplitM / a.unitM);
    const t = a.movingS;
    let text = `${n} ${unitWord(units, n)}. ${speakDuration(t)}. Average pace ${fmtDuration(t / n)}.`;
    if (a.ghost) {
      const g = timeAtDistance(a.ghost.cum, a.nextSplitM);
      if (g !== undefined) {
        const d = t - g;
        text += Math.abs(d) < 1 ? ' Level with your best.' : ` ${fmtDelta(d).replace(' s', ' seconds')} ${d < 0 ? 'ahead of' : 'behind'} your best.`;
      }
    }
    cue(a, text, 'split');
    a.nextSplitM += a.unitM;
  }
}

/** Feed one GPS fix through the filters. */
export function sample(a: ActiveRun, f: Fix, opts: { autoPause: boolean; units: Units; filter?: FilterCfg }): ActiveRun {
  const F = opts.filter ?? DEFAULT_FILTER;
  let next: ActiveRun = { ...a, gpsAcc: f.acc };
  if (f.acc > F.maxAcc) return tick(next, f.t, opts);
  if (next.phase === 'paused') {
    next.anchor = undefined;
    next.last = f;
    return next;
  }
  if (next.last) {
    const dt = (f.t - next.last.t) / 1000;
    const jump = haversine([next.last.lat, next.last.lng], [f.lat, f.lng]);
    if (dt <= 0) return next;
    if (jump / dt > F.maxSpeed && next.rejectStreak < 5) {
      next.rejectStreak += 1;
      return tick(next, f.t, opts);
    }
    if (jump / dt > F.maxSpeed) next.anchor = undefined; // a real relocation: re-anchor without adding distance
  }
  next.rejectStreak = 0;
  next.last = f;

  if (!next.anchor) next.anchor = f;
  else {
    const moved = haversine([next.anchor.lat, next.anchor.lng], [f.lat, f.lng]);
    if (moved >= F.minMove) {
      next.rawM += moved;
      if (next.phase === 'running') next.distanceM += moved;
      next.anchor = f;
    }
  }
  next.recent = [...next.recent.filter((p) => p.t >= f.t - 30_000), { t: f.t, d: next.rawM }];

  if (next.phase === 'autopaused') {
    const v = speedOver(next, 3, f.t);
    if (v !== undefined && v > RESUME_ABOVE_MS) {
      next.phase = 'running';
      next.lastAt = f.t;
    }
  }

  const lastPt = next.track[next.track.length - 1];
  if (!lastPt || next.distanceM - lastPt[2] >= 10) next.track = [...next.track, [f.lat, f.lng, next.distanceM, next.movingS]];
  next = tick(next, f.t, opts);
  return next;
}

export function pause(a: ActiveRun, now: number, opts: { autoPause: boolean; units: Units }): ActiveRun {
  return { ...tick(a, now, opts), phase: 'paused' };
}

export function resume(a: ActiveRun, now: number): ActiveRun {
  return { ...a, phase: 'running', lastAt: Math.max(now, a.lastAt), anchor: undefined, recent: [] };
}

export function ghostDelta(a: ActiveRun): number | undefined {
  if (!a.ghost || a.distanceM < 100) return undefined;
  const g = timeAtDistance(a.ghost.cum, a.distanceM);
  return g === undefined ? undefined : a.movingS - g;
}
