import { MILE } from './format';
import type { EasyMile, NonstopMinutes, PaceKind } from './types';

/** Multipliers on 5K pace. [fast end, slow end] */
const FACTORS: Record<PaceKind, [number, number]> = {
  stride: [0.82, 0.88],
  interval: [0.95, 0.99],
  benchmark: [0.96, 1.02],
  hill: [0.95, 1.08],
  tempo: [1.05, 1.1],
  long: [1.22, 1.32],
  easy: [1.24, 1.36],
  recovery: [1.36, 1.5],
  walk: [2.2, 3.2],
};

/** Target pace range in seconds per km. */
export function paceRange(fiveKSec: number, kind: PaceKind, scale = 1): [number, number] {
  const p = (fiveKSec / 5) * scale;
  const [a, b] = FACTORS[kind];
  return [p * a, p * b];
}

export const paceMid = (fiveKSec: number, kind: PaceKind, scale = 1) => {
  const [a, b] = paceRange(fiveKSec, kind, scale);
  return (a + b) / 2;
};

/** Riegel's formula: predict time at `toM` from a result of `t` seconds over `dM` meters. */
export function riegel(t: number, dM: number, toM: number): number {
  return t * Math.pow(toM / dM, 1.06);
}

const EASY_MILE_SEC: Record<Exclude<EasyMile, 'unsure'>, number> = {
  under8: 7.5 * 60,
  '8to10': 9 * 60,
  '10to12': 11 * 60,
  over12: 13 * 60,
};

/** First guess at a 5K time from the onboarding answers. */
export function fiveKFromAnswers(easyMile: EasyMile, nonstop: NonstopMinutes): number {
  const mile = easyMile === 'unsure' ? (nonstop <= 10 ? 14 * 60 : 11 * 60) : EASY_MILE_SEC[easyMile];
  const easyPerKm = mile / (MILE / 1000);
  return Math.round(((easyPerKm / 1.15) * 5) / 5) * 5;
}

/** A goal 8% faster than where you start, rounded to 15 s. */
export const defaultGoal5k = (fiveK: number) => Math.round((fiveK * 0.92) / 15) * 15;
