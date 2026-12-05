import { haversine } from './geo';
import { DEFAULT_FILTER, type FilterCfg, sample, startActive } from './recorder';
import type { Fix } from './types';

export type FilterId = 'raw' | 'current' | 'strict' | 'loose' | 'smooth';

/** GPS filter settings the track test compares. They only change the math, not the GPS chip, so they don't change battery. */
export const FILTERS: { id: FilterId; label: string; cfg: FilterCfg }[] = [
  { id: 'raw', label: 'No filter', cfg: { maxAcc: Infinity, maxSpeed: Infinity, minMove: 0 } },
  { id: 'current', label: 'Current: drop >30 m, 3 m steps', cfg: DEFAULT_FILTER },
  { id: 'strict', label: 'Strict: drop >15 m, 5 m steps', cfg: { maxAcc: 15, maxSpeed: 9, minMove: 5 } },
  { id: 'loose', label: 'Loose: drop >50 m, 1 m steps', cfg: { maxAcc: 50, maxSpeed: 9, minMove: 1 } },
  { id: 'smooth', label: 'Smoothed (Kalman), 1 m steps', cfg: { maxAcc: 30, maxSpeed: 9, minMove: 1, smooth: 3 } },
];

/**
 * Kalman smoothing for GPS fixes. `q` is how fast the runner can move, in m/s.
 * Noisy fixes (big accuracy radius) move the estimate less than clean ones.
 */
export function smoothFixes(fixes: Fix[], q: number): Fix[] {
  const out: Fix[] = [];
  let lat = 0;
  let lng = 0;
  let variance = -1;
  let t = 0;
  for (const f of fixes) {
    const acc = Math.max(f.acc, 1);
    if (variance < 0) {
      lat = f.lat;
      lng = f.lng;
      variance = acc * acc;
    } else {
      const dt = (f.t - t) / 1000;
      if (dt > 0) variance += dt * q * q;
      const k = variance / (variance + acc * acc);
      lat += k * (f.lat - lat);
      lng += k * (f.lng - lng);
      variance = (1 - k) * variance;
    }
    t = f.t;
    out.push({ t: f.t, lat, lng, acc: Math.sqrt(variance) });
  }
  return out;
}

/** Distance in meters the recorder would report for these fixes with this filter. */
export function replayDistance(fixes: Fix[], cfg: FilterCfg): number {
  if (!fixes.length) return 0;
  const input = cfg.smooth ? smoothFixes(fixes, cfg.smooth) : fixes;
  const opts = { autoPause: false, units: 'km' as const, filter: cfg };
  let a = startActive({ id: 'replay', now: input[0].t, title: 'replay', steps: [], units: 'km' });
  for (const f of input) a = sample(a, f, opts);
  return a.distanceM;
}

export type TrackLog = {
  runId: string;
  mode: string;
  startedAt: number;
  endedAt?: number;
  /** 0..1, -1 when unknown */
  batteryStart: number;
  batteryEnd?: number;
  lowPower?: boolean;
  /** 'background' keeps working when the phone locks, 'foreground' does not */
  how: 'background' | 'foreground';
  /** Started from the track test, so the known distance applies */
  track?: boolean;
  fixes: Fix[];
};

export type LogReport = {
  minutes: number;
  fixes: number;
  longestGapS: number;
  gapsOver10s: number;
  medianAcc: number;
  batteryUsedPct?: number;
  batteryPerHourPct?: number;
  rows: { id: FilterId; label: string; distanceM: number; errorM: number; errorPct: number }[];
};

export function analyzeLog(log: TrackLog, knownM: number): LogReport {
  const fx = log.fixes;
  const end = log.endedAt ?? fx[fx.length - 1]?.t ?? log.startedAt;
  const minutes = (end - log.startedAt) / 60000;
  let longest = 0;
  let over10 = 0;
  for (let i = 1; i < fx.length; i++) {
    const g = (fx[i].t - fx[i - 1].t) / 1000;
    longest = Math.max(longest, g);
    if (g > 10) over10 += 1;
  }
  if (fx.length) longest = Math.max(longest, (fx[0].t - log.startedAt) / 1000, (end - fx[fx.length - 1].t) / 1000);
  const accs = fx.map((f) => f.acc).sort((a, b) => a - b);
  const used = log.batteryStart >= 0 && log.batteryEnd !== undefined && log.batteryEnd >= 0 ? (log.batteryStart - log.batteryEnd) * 100 : undefined;
  return {
    minutes,
    fixes: fx.length,
    longestGapS: Math.round(longest),
    gapsOver10s: over10,
    medianAcc: accs.length ? accs[Math.floor(accs.length / 2)] : 0,
    batteryUsedPct: used,
    batteryPerHourPct: used !== undefined && minutes > 0 ? (used / minutes) * 60 : undefined,
    rows: FILTERS.map((f) => {
      const d = replayDistance(fx, f.cfg);
      return { id: f.id, label: f.label, distanceM: d, errorM: d - knownM, errorPct: ((d - knownM) / knownM) * 100 };
    }),
  };
}

/** Mean absolute error per filter across several track runs. Lowest first. */
export function rankFilters(reports: LogReport[]): { id: FilterId; label: string; meanAbsPct: number }[] {
  if (!reports.length) return [];
  return FILTERS.map((f) => {
    const errs = reports.map((r) => Math.abs(r.rows.find((x) => x.id === f.id)!.errorPct));
    return { id: f.id, label: f.label, meanAbsPct: errs.reduce((a, b) => a + b, 0) / errs.length };
  }).sort((a, b) => a.meanAbsPct - b.meanAbsPct);
}

/** Straight-line check used by tests. */
export function pathLength(fixes: Fix[]) {
  let d = 0;
  for (let i = 1; i < fixes.length; i++) d += haversine([fixes[i - 1].lat, fixes[i - 1].lng], [fixes[i].lat, fixes[i].lng]);
  return d;
}