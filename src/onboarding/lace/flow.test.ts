import { expect, test } from 'bun:test';
import { apply, canLeave, START, PACE, PACE_FROM, type Marks } from './flow';

const run = (evs: { k: string; i?: number }[]): Marks => evs.reduce((M, e, n) => apply(M, { ...e, at: 1 + n }), START);

test('goals: pick one, two or all three; Next waits for at least one', () => {
  const page1 = run([{ k: 'cont' }]);
  expect(canLeave(page1)).toBe(3);
  const two = run([{ k: 'cont' }, { k: 'goal', i: 0 }, { k: 'goal', i: 1 }]);
  expect(two.goalOn).toEqual([1, 1, 0]);
  expect(canLeave(two)).toBe(0);
  const off = run([{ k: 'cont' }, { k: 'goal', i: 0 }, { k: 'goal', i: 0 }]);
  expect(off.goalOn).toEqual([0, 0, 0]);
});

test("mile time: 'Not sure' is picked for newer runners, nothing for 30+ minutes, and a real pick sticks", () => {
  expect(PACE[0].v).toBe('unsure');
  const newer = run([{ k: 'level', i: 1 }]);
  expect(newer.pace).toBe(0);
  const more = run([{ k: 'level', i: 1 }, { k: 'level', i: PACE_FROM }]);
  expect(more.pace).toBe(-1);
  const back = run([{ k: 'level', i: PACE_FROM + 1 }, { k: 'level', i: 0 }]);
  expect(back.pace).toBe(0);
  const picked = run([{ k: 'level', i: PACE_FROM }, { k: 'pace', i: 2 }, { k: 'level', i: 0 }]);
  expect(picked.pace).toBe(2);
});
