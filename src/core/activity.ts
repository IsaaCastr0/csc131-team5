import { addDays, dayKey, dayStart, daysBetween, fmtShortDate, weekday, weekStart } from './dates';

// The Activity tab's math: which days a period covers, what ran inside it, and the bars for its chart.
// Pure functions on day keys (YYYY-MM-DD, local), so the screen stays a thin view.

export type Span = 'W' | 'M' | 'Y' | 'All';
export type Range = { span: Span; offset: number; from: string; to: string };
type RunLike = { startedAt: number; distanceM: number; movingS: number };

const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LETTER = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => dayKey(new Date(y, m, d).getTime());
const parts = (key: string) => key.split('-').map(Number) as [number, number, number];

/** The earliest day any run happened, or undefined with no runs. */
export function firstRunDay(runs: RunLike[]): string | undefined {
  if (!runs.length) return undefined;
  return dayKey(Math.min(...runs.map((r) => r.startedAt)));
}

/**
 * The days a period covers. `offset` 0 is the current week, month or year; -1 the one before.
 * All runs from the first run to today (just today when there are none).
 */
export function periodRange(span: Span, offset: number, today: string, first?: string): Range {
  const [y, m] = parts(today);
  if (span === 'W') {
    const from = addDays(weekStart(today), offset * 7);
    return { span, offset, from, to: addDays(from, 6) };
  }
  if (span === 'M') {
    return { span, offset, from: ymd(y, m - 1 + offset, 1), to: ymd(y, m + offset, 0) };
  }
  if (span === 'Y') {
    return { span, offset: offset, from: `${y + offset}-01-01`, to: `${y + offset}-12-31` };
  }
  return { span, offset: 0, from: first && first < today ? first : today, to: today };
}

/** Can the user step back one more period without landing before their first run? */
export function canGoBack(span: Span, offset: number, today: string, first?: string): boolean {
  if (span === 'All' || !first) return false;
  return periodRange(span, offset - 1, today).to >= first;
}

/** "This week · Dec 7 – 13", "December 2026", "2026", "All time". Says exactly what the numbers cover. */
export function periodLabel(r: Range, today: string): string {
  if (r.span === 'All') return 'All time';
  const [fy, fm] = parts(r.from);
  if (r.span === 'Y') return String(fy);
  if (r.span === 'M') return `${MONTH_LONG[fm - 1]} ${fy}`;
  const [ty, tm, td] = parts(r.to);
  const ny = parts(today)[0];
  // A week across New Year names the first year; a week in another year ends with its year.
  const range =
    fy !== ty
      ? `${fmtShortDate(dayStart(r.from))}, ${fy} – ${fmtShortDate(dayStart(r.to))}`
      : fm === tm
        ? `${MONTH_SHORT[fm - 1]} ${parts(r.from)[2]} – ${td}`
        : `${fmtShortDate(dayStart(r.from))} – ${fmtShortDate(dayStart(r.to))}`;
  const year = ty !== ny ? `, ${ty}` : '';
  const lead = r.offset === 0 ? 'This week · ' : r.offset === -1 ? 'Last week · ' : '';
  return `${lead}${range}${year}`;
}

/** Runs that started inside the range, newest first. */
export function runsIn<R extends RunLike>(runs: R[], r: Range): R[] {
  return runs
    .filter((run) => {
      const k = dayKey(run.startedAt);
      return k >= r.from && k <= r.to;
    })
    .sort((a, b) => b.startedAt - a.startedAt);
}

export type Totals = { runs: number; distanceM: number; movingS: number; /** seconds per km, undefined with no distance */ pace?: number };

export function totals(runs: RunLike[]): Totals {
  const distanceM = runs.reduce((a, r) => a + r.distanceM, 0);
  const movingS = runs.reduce((a, r) => a + r.movingS, 0);
  return { runs: runs.length, distanceM, movingS, pace: distanceM > 0 ? movingS / (distanceM / 1000) : undefined };
}

export type Buckets = { values: number[]; labels: string[]; /** index of the bar holding today, -1 when today is outside */ current: number };

/**
 * Distance (meters) per bar. W: 7 days Mon to Sun. M: one per day. Y: 12 months.
 * All: one per month from the first run's month, or one per year when that spans more than 24 months.
 */
export function buckets(runs: RunLike[], r: Range, today: string): Buckets {
  const inRange = runsIn(runs, r);
  if (r.span === 'W' || r.span === 'M') {
    const n = daysBetween(r.from, r.to) + 1;
    const values = Array.from({ length: n }, () => 0);
    for (const run of inRange) values[daysBetween(r.from, dayKey(run.startedAt))] += run.distanceM;
    const labels = r.span === 'W' ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : values.map((_, i) => ([0, 7, 14, 21, 28].includes(i) ? String(i + 1) : ''));
    const current = today >= r.from && today <= r.to ? daysBetween(r.from, today) : -1;
    return { values, labels, current };
  }
  if (r.span === 'Y') {
    const values = Array.from({ length: 12 }, () => 0);
    for (const run of inRange) values[new Date(run.startedAt).getMonth()] += run.distanceM;
    const [ty, tm] = parts(today);
    return { values, labels: [...MONTH_LETTER], current: ty === parts(r.from)[0] ? tm - 1 : -1 };
  }
  // All time
  const [fy, fm] = parts(r.from);
  const [ty, tm] = parts(r.to);
  const months = (ty - fy) * 12 + (tm - fm) + 1;
  if (months > 24) {
    const values = Array.from({ length: ty - fy + 1 }, () => 0);
    for (const run of inRange) values[new Date(run.startedAt).getFullYear() - fy] += run.distanceM;
    return { values, labels: values.map((_, i) => String(fy + i)), current: values.length - 1 };
  }
  const values = Array.from({ length: months }, () => 0);
  for (const run of inRange) {
    const d = new Date(run.startedAt);
    values[(d.getFullYear() - fy) * 12 + d.getMonth() - (fm - 1)] += run.distanceM;
  }
  const labels = values.map((_, i) => {
    const mi = (fm - 1 + i) % 12;
    if (months <= 6) return MONTH_SHORT[mi];
    if (months <= 12) return MONTH_LETTER[mi];
    // Over a year: mark each January with its year, and the first bar with its month.
    if (i === 0) return MONTH_SHORT[mi];
    return mi === 0 ? String(fy + Math.floor((fm - 1 + i) / 12)) : '';
  });
  return { values, labels, current: months - 1 };
}

/** A round chart top at or above `v`: 1, 2, 2.5, 5, 10, 20... */
export function niceMax(v: number): number {
  if (!(v > 0)) return 1;
  const mag = 10 ** Math.floor(Math.log10(v));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * mag >= v - 1e-9) return step * mag;
  return 10 * mag;
}

/** "7h 42m", "42m", "0m": a total of moving time, unambiguous at a glance. */
export function fmtTotalTime(s: number): string {
  const m = Math.round(Math.max(0, s) / 60);
  const h = Math.floor(m / 60);
  return h ? `${h}h ${pad(m % 60)}m` : `${m}m`;
}

/** "Mon, Dec 7", with the year when it is not this year. */
export function fmtRunDay(ms: number, today: string): string {
  const k = dayKey(ms);
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekday(k)];
  const y = parts(k)[0];
  return `${wd}, ${fmtShortDate(ms)}${y !== parts(today)[0] ? `, ${y}` : ''}`;
}

/** What to say when a period has no runs. */
export function emptyLine(r: Range): string {
  const word = r.span === 'W' ? 'week' : r.span === 'M' ? 'month' : 'year';
  if (r.span === 'All') return 'No runs yet';
  return r.offset === 0 ? `No runs this ${word} yet` : `No runs that ${word}`;
}
