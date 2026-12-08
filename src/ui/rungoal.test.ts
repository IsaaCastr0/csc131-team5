import { expect, test } from 'bun:test';
import { MILE } from '../core/format';
import { goalFromParams, goalFromTitle, goalProgress, goalSpoken, goalTitle } from './rungoal';

test('params: time and distance goals, bad input is an open run', () => {
  expect(goalFromParams('time', '2700')).toEqual({ kind: 'time', seconds: 2700 });
  expect(goalFromParams('distance', String(MILE))).toEqual({ kind: 'distance', meters: MILE });
  expect(goalFromParams('time', '0')).toBeUndefined();
  expect(goalFromParams('time', 'abc')).toBeUndefined();
  expect(goalFromParams(undefined, '100')).toBeUndefined();
  expect(goalFromParams('distance', undefined)).toBeUndefined();
});

test('titles round-trip so a restored run keeps its goal', () => {
  const cases = [
    { g: { kind: 'time' as const, seconds: 2700 }, title: '45 min run' },
    { g: { kind: 'distance' as const, meters: 3 * MILE }, title: '3 mi run' },
    { g: { kind: 'distance' as const, meters: 1.5 * MILE }, title: '1.5 mi run' },
    { g: { kind: 'distance' as const, meters: 5000 }, title: '5K run' },
    { g: { kind: 'distance' as const, meters: 10000 }, title: '10K run' },
  ];
  for (const c of cases) {
    expect(goalTitle(c.g, 'mi')).toBe(c.title);
    const back = goalFromTitle(c.title)!;
    expect(back.kind).toBe(c.g.kind);
    if (back.kind === 'time' && c.g.kind === 'time') expect(back.seconds).toBe(c.g.seconds);
    if (back.kind === 'distance' && c.g.kind === 'distance') expect(Math.abs(back.meters - c.g.meters)).toBeLessThan(1);
  }
  expect(goalTitle({ kind: 'distance', meters: 8000 }, 'km')).toBe('8 km run');
  expect(goalFromTitle('8 km run')).toEqual({ kind: 'distance', meters: 8000 });
});

test('session and time-of-day titles are not goals', () => {
  for (const t of ['Morning run', 'Easy run', 'Tempo', '20 minutes, easy', 'Long run', 'Saturday 5K']) expect(goalFromTitle(t)).toBeUndefined();
});

test('spoken goal and progress', () => {
  expect(goalSpoken({ kind: 'time', seconds: 2700 }, 'mi')).toBe('45 minutes');
  expect(goalSpoken({ kind: 'distance', meters: MILE }, 'mi')).toBe('1 mile');
  expect(goalSpoken({ kind: 'distance', meters: 5000 }, 'mi')).toBe('5 K');
  expect(goalProgress({ kind: 'time', seconds: 600 }, 0, 300)).toBe(0.5);
  expect(goalProgress({ kind: 'distance', meters: 1000 }, 1500, 0)).toBe(1.5);
});
