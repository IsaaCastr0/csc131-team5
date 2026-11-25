import type { Units } from './types';

export const MILE = 1609.344;
export const unitMeters = (u: Units) => (u === 'mi' ? MILE : 1000);

export function fmtDist(m: number, u: Units, digits = 2): string {
  return (m / unitMeters(u)).toFixed(digits);
}

export function fmtDuration(s: number): string {
  const t = Math.max(0, Math.round(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

/** Pace in the user's unit from seconds per km. */
export function fmtPace(secPerKm: number | undefined, u: Units): string {
  if (!secPerKm || !isFinite(secPerKm) || secPerKm > 3600) return '–:––';
  return fmtDuration(secPerKm * (unitMeters(u) / 1000));
}

export function fmtPaceRange(range: [number, number], u: Units): string {
  return `${fmtPace(range[0], u)}–${fmtPace(range[1], u)}`;
}

export function fmtCompact(n: number): string {
  if (n >= 10_000) return `${(n / 1000).toFixed(1)}k`;
  if (n >= 100) return String(Math.round(n));
  if (n >= 10) return n.toFixed(1);
  return n.toFixed(n % 1 === 0 ? 0 : 1);
}

export function fmtHours(s: number): string {
  const h = s / 3600;
  return h >= 10 ? Math.round(h).toString() : h.toFixed(1);
}

export function fmtStepAmount(step: { distanceM?: number; durationS?: number }, u: Units): string {
  if (step.distanceM) {
    if (step.distanceM < 1000 && step.distanceM % 100 === 0) return `${step.distanceM} m`;
    if (step.distanceM === MILE) return u === 'mi' ? '1 mi' : '1.61 km';
    return `${fmtDist(step.distanceM, u, step.distanceM % unitMeters(u) === 0 ? 0 : 1)} ${u}`;
  }
  if (step.durationS) {
    return step.durationS < 120 ? `${step.durationS} s` : `${Math.round(step.durationS / 60)} min`;
  }
  return 'open';
}

export function fmtDelta(s: number): string {
  const a = Math.abs(Math.round(s));
  return a >= 60 ? fmtDuration(a) : `${a} s`;
}

/** "9 minutes 41" for speech */
export function speakDuration(s: number): string {
  const t = Math.round(s);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  const parts = [];
  if (h) parts.push(`${h} hour${h > 1 ? 's' : ''}`);
  if (m) parts.push(`${m} minute${m > 1 ? 's' : ''}`);
  if (sec || !parts.length) parts.push(`${sec}`);
  return parts.join(' ');
}

export const unitWord = (u: Units, n = 2) => (u === 'mi' ? (n === 1 ? 'mile' : 'miles') : n === 1 ? 'kilometer' : 'kilometers');
