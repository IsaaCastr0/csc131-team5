import { expect, test } from 'bun:test';
import { addDays, dayKey, dayStart, weekStart } from './dates';
import { demoState } from './demo';
import { emptyState } from './types';
import { thisWeek, weekRangeLabel } from './week';

const NOW = new Date(2026, 11, 9, 18, 0).getTime(); // Wednesday, Dec 9 2026, 6 PM

test('week runs Monday to Sunday and marks today', () => {
  const w = thisWeek(demoState(NOW), NOW);
  expect(w.start).toBe('2026-12-07');
  expect(w.days.map((d) => d.day)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  expect(w.days.filter((d) => d.isToday).map((d) => d.key)).toEqual(['2026-12-09']);
});

test('counts match the plan and the runs', () => {
  const s = demoState(NOW);
  const w = thisWeek(s, NOW);
  const start = weekStart(dayKey(NOW));
  const inWeek = (k: string) => k >= start && k <= addDays(start, 6);
  expect(w.planned).toBe(s.plan!.sessions.filter((x) => inWeek(x.date)).length);
  expect(w.done).toBe(s.plan!.sessions.filter((x) => inWeek(x.date) && x.runId).length);
  const runs = s.runs.filter((r) => inWeek(dayKey(r.startedAt)));
  expect(w.runs).toBe(runs.length);
  expect(Math.round(w.distanceM)).toBe(Math.round(runs.reduce((a, r) => a + r.distanceM, 0)));
  expect(w.done).toBeLessThanOrEqual(w.planned);
});

test('the demo leaves today open, so today is marked today', () => {
  const w = thisWeek(demoState(NOW), NOW);
  const today = w.days.find((d) => d.isToday)!;
  expect(today.session).toBeDefined();
  expect(today.mark).toBe('today');
});

test('a past planned day with no run is missed; a free run on a rest day counts as done', () => {
  const s = demoState(NOW);
  const today = dayKey(NOW);
  const past = s.plan!.sessions.find((x) => x.date < today && x.date >= weekStart(today));
  if (past) {
    past.runId = undefined;
    s.runs = s.runs.filter((r) => dayKey(r.startedAt) !== past.date);
    expect(thisWeek(s, NOW).days.find((d) => d.key === past.date)!.mark).toBe('missed');
  }
  const restDay = thisWeek(s, NOW).days.find((d) => d.mark === 'rest' && d.key < today);
  if (restDay) {
    s.runs.push({ ...s.runs[0], id: 'free', sessionId: undefined, startedAt: dayStart(restDay.key) + 8 * 3_600_000 });
    expect(thisWeek(s, NOW).days.find((d) => d.key === restDay.key)!.mark).toBe('done');
  }
});

test('no plan and no runs: all rest, zero counts', () => {
  const w = thisWeek(emptyState, NOW);
  expect(w.days.every((d) => d.mark === 'rest')).toBe(true);
  expect([w.planned, w.done, w.runs, w.distanceM]).toEqual([0, 0, 0, 0]);
});

test('week range labels', () => {
  expect(weekRangeLabel('2026-12-07')).toBe('Dec 7 – 13');
  expect(weekRangeLabel('2026-11-30')).toBe('Nov 30 – Dec 6');
});

test('a free run today leaves today open while its session is still to do', () => {
  const s = demoState(NOW);
  const w0 = thisWeek(s, NOW);
  const t = w0.days.find((d) => d.isToday)!;
  s.runs.push({ ...s.runs[0], id: 'free-today', sessionId: undefined, startedAt: dayStart(t.key) + 7 * 3_600_000 });
  const w = thisWeek(s, NOW);
  expect(w.days.find((d) => d.isToday)!.mark).toBe('today');
  expect(w.runs).toBe(w0.runs + 1);
  expect(w.done).toBe(w0.done);
});
