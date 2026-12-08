import { expect, test } from 'bun:test';
import { buckets, canGoBack, emptyLine, firstRunDay, fmtRunDay, fmtTotalTime, niceMax, periodLabel, periodRange, runsIn, totals } from './activity';

const at = (y: number, m: number, d: number, h = 7) => new Date(y, m - 1, d, h).getTime();
const run = (ms: number, distanceM = 5000, movingS = 1800) => ({ startedAt: ms, distanceM, movingS });

test('a week runs Monday to Sunday, whether today is a Monday or a Sunday', () => {
  expect(periodRange('W', 0, '2026-12-07')).toMatchObject({ from: '2026-12-07', to: '2026-12-13' }); // Monday
  expect(periodRange('W', 0, '2026-12-13')).toMatchObject({ from: '2026-12-07', to: '2026-12-13' }); // Sunday
  expect(periodRange('W', 0, '2026-12-14')).toMatchObject({ from: '2026-12-14', to: '2026-12-20' }); // next Monday
  expect(periodRange('W', -1, '2026-12-09')).toMatchObject({ from: '2026-11-30', to: '2026-12-06' });
});

test('a late Sunday run counts in its week, an early Monday run in the next', () => {
  const wk = periodRange('W', 0, '2026-12-10');
  const sundayNight = run(at(2026, 12, 13, 23));
  const mondayEarly = run(at(2026, 12, 14, 0));
  const prevSunday = run(at(2026, 12, 6, 23));
  expect(runsIn([sundayNight, mondayEarly, prevSunday], wk)).toEqual([sundayNight]);
});

test('week labels say which week and the dates it covers', () => {
  expect(periodLabel(periodRange('W', 0, '2026-12-08'), '2026-12-08')).toBe('This week · Dec 7 – 13');
  expect(periodLabel(periodRange('W', -1, '2026-12-08'), '2026-12-08')).toBe('Last week · Nov 30 – Dec 6');
  expect(periodLabel(periodRange('W', -2, '2026-12-08'), '2026-12-08')).toBe('Nov 23 – 29');
  // A week in last year says its year.
  expect(periodLabel(periodRange('W', -1, '2027-01-05'), '2027-01-05')).toBe('Last week · Dec 28, 2026 – Jan 3');
  expect(periodLabel(periodRange('W', -2, '2027-01-05'), '2027-01-05')).toBe('Dec 21 – 27, 2026');
});

test('month, year and all-time labels', () => {
  expect(periodLabel(periodRange('M', 0, '2026-12-08'), '2026-12-08')).toBe('December 2026');
  expect(periodLabel(periodRange('M', -12, '2026-12-08'), '2026-12-08')).toBe('December 2025');
  expect(periodLabel(periodRange('Y', -1, '2026-12-08'), '2026-12-08')).toBe('2025');
  expect(periodLabel(periodRange('All', 0, '2026-12-08', '2026-10-01'), '2026-12-08')).toBe('All time');
});

test('a month with no runs has zero totals and one empty bar per day', () => {
  const runs = [run(at(2026, 10, 3)), run(at(2026, 12, 2))];
  const nov = periodRange('M', -1, '2026-12-08');
  expect(nov).toMatchObject({ from: '2026-11-01', to: '2026-11-30' });
  expect(runsIn(runs, nov)).toEqual([]);
  expect(totals(runsIn(runs, nov))).toEqual({ runs: 0, distanceM: 0, movingS: 0, pace: undefined });
  const b = buckets(runs, nov, '2026-12-08');
  expect(b.values.length).toBe(30);
  expect(b.values.every((v) => v === 0)).toBe(true);
  expect(b.current).toBe(-1);
  expect(b.labels.filter(Boolean)).toEqual(['1', '8', '15', '22', '29']);
  expect(emptyLine(nov)).toBe('No runs that month');
  expect(emptyLine(periodRange('W', 0, '2026-12-08'))).toBe('No runs this week yet');
});

test('February gets 28 bars and the right last day', () => {
  expect(periodRange('M', 2, '2026-12-08')).toMatchObject({ from: '2027-02-01', to: '2027-02-28' });
  expect(buckets([], periodRange('M', -10, '2026-12-08'), '2026-12-08').values.length).toBe(28);
});

test('totals add up and pace is seconds per km', () => {
  const t = totals([run(0, 5000, 1500), run(0, 3000, 900)]);
  expect(t).toEqual({ runs: 2, distanceM: 8000, movingS: 2400, pace: 300 });
});

test('week bars sum each day and mark today', () => {
  const runs = [run(at(2026, 12, 7), 5000), run(at(2026, 12, 7, 18), 2000), run(at(2026, 12, 9), 3000)];
  const b = buckets(runs, periodRange('W', 0, '2026-12-09'), '2026-12-09');
  expect(b.values).toEqual([7000, 0, 3000, 0, 0, 0, 0]);
  expect(b.labels).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
  expect(b.current).toBe(2);
  expect(buckets(runs, periodRange('W', -1, '2026-12-09'), '2026-12-09').current).toBe(-1);
});

test('year bars are months', () => {
  const runs = [run(at(2026, 1, 5), 1000), run(at(2026, 12, 2), 2000), run(at(2025, 12, 2), 9000)];
  const b = buckets(runs, periodRange('Y', 0, '2026-12-08'), '2026-12-08');
  expect(b.values.length).toBe(12);
  expect(b.values[0]).toBe(1000);
  expect(b.values[11]).toBe(2000);
  expect(b.current).toBe(11);
});

test('all time: months from the first run, years past 24 months', () => {
  const runs = [run(at(2026, 10, 12), 1000), run(at(2026, 12, 1), 4000)];
  const first = firstRunDay(runs)!;
  const all = periodRange('All', 0, '2026-12-08', first);
  expect(all).toMatchObject({ from: '2026-10-12', to: '2026-12-08' });
  const b = buckets(runs, all, '2026-12-08');
  expect(b).toEqual({ values: [1000, 0, 4000], labels: ['Oct', 'Nov', 'Dec'], current: 2 });

  const old = [run(at(2023, 5, 1), 1000), ...runs];
  const bAll = buckets(old, periodRange('All', 0, '2026-12-08', firstRunDay(old)), '2026-12-08');
  expect(bAll.labels).toEqual(['2023', '2024', '2025', '2026']);
  expect(bAll.values).toEqual([1000, 0, 0, 5000]);
});

test('no runs: all time is just today, and you cannot step back', () => {
  expect(periodRange('All', 0, '2026-12-08')).toMatchObject({ from: '2026-12-08', to: '2026-12-08' });
  expect(canGoBack('W', 0, '2026-12-08')).toBe(false);
  expect(canGoBack('M', 0, '2026-12-08', '2026-11-20')).toBe(true);
  expect(canGoBack('M', -1, '2026-12-08', '2026-11-20')).toBe(false);
  expect(canGoBack('All', 0, '2026-12-08', '2020-01-01')).toBe(false);
});

test('nice chart tops and readable totals', () => {
  expect(niceMax(0)).toBe(1);
  expect(niceMax(0.7)).toBe(1);
  expect(niceMax(3.2)).toBe(5);
  expect(niceMax(4.1)).toBe(5);
  expect(niceMax(12)).toBe(20);
  expect(niceMax(22)).toBe(25);
  expect(niceMax(100)).toBe(100);
  expect(fmtTotalTime(27720)).toBe('7h 42m');
  expect(fmtTotalTime(2520)).toBe('42m');
  expect(fmtTotalTime(0)).toBe('0m');
  expect(fmtRunDay(at(2026, 12, 7), '2026-12-08')).toBe('Mon, Dec 7');
  expect(fmtRunDay(at(2025, 12, 7), '2026-12-08')).toBe('Sun, Dec 7, 2025');
});
