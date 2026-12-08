import { MILE, unitMeters, unitWord } from '@/core/format';
import type { Units } from '@/core/types';

/**
 * A free run with one target: run for a time, or run a distance.
 * The goal lives in the run's title ("45 min run", "3 mi run", "5K run"),
 * so a run restored after the app closes still knows its goal.
 */
export type RunGoal = { kind: 'time'; seconds: number } | { kind: 'distance'; meters: number };

const RACES = [
  { m: 5000, name: '5K', spoken: '5 K' },
  { m: 10000, name: '10K', spoken: '10 K' },
  { m: 21097.5, name: 'Half marathon', spoken: 'half marathon' },
  { m: 42195, name: 'Marathon', spoken: 'marathon' },
];

const trim = (n: number) => String(+n.toFixed(2));

/** Reads the /run/live params: goal=time|distance, target in seconds or meters. */
export function goalFromParams(goal?: string, target?: string): RunGoal | undefined {
  const n = Number(target);
  if (!target || !isFinite(n) || n <= 0) return undefined;
  if (goal === 'time') return { kind: 'time', seconds: Math.round(n) };
  if (goal === 'distance') return { kind: 'distance', meters: n };
  return undefined;
}

export function goalTitle(g: RunGoal, u: Units): string {
  if (g.kind === 'time') return `${Math.max(1, Math.round(g.seconds / 60))} min run`;
  const race = RACES.find((r) => Math.abs(r.m - g.meters) < 5);
  if (race) return `${race.name} run`;
  return `${trim(g.meters / unitMeters(u))} ${u} run`;
}

export function goalFromTitle(title: string): RunGoal | undefined {
  const t = /^(\d+) min run$/.exec(title);
  if (t) return { kind: 'time', seconds: Number(t[1]) * 60 };
  const d = /^(\d+(?:\.\d+)?) (mi|km) run$/.exec(title);
  if (d) return { kind: 'distance', meters: Number(d[1]) * (d[2] === 'mi' ? MILE : 1000) };
  const race = RACES.find((r) => title === `${r.name} run`);
  return race ? { kind: 'distance', meters: race.m } : undefined;
}

/** Short form for labels: "45 min", "3 mi", "5K". */
export function goalShort(g: RunGoal, u: Units): string {
  return goalTitle(g, u).replace(/ run$/, '');
}

/** What the voice says: "45 minutes", "3 miles", "5 K". */
export function goalSpoken(g: RunGoal, u: Units): string {
  if (g.kind === 'time') {
    const min = Math.max(1, Math.round(g.seconds / 60));
    return `${min} ${min === 1 ? 'minute' : 'minutes'}`;
  }
  const race = RACES.find((r) => Math.abs(r.m - g.meters) < 5);
  if (race) return race.spoken;
  const n = +(g.meters / unitMeters(u)).toFixed(2);
  return `${trim(n)} ${unitWord(u, n)}`;
}

/** 0 at the start, 1 at the goal, above 1 after it. */
export function goalProgress(g: RunGoal, distanceM: number, movingS: number): number {
  return g.kind === 'time' ? movingS / g.seconds : distanceM / g.meters;
}
