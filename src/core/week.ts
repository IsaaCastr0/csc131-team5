import { statusOf } from './coach';
import { addDays, dayKey, dayStart, fmtShortDate, weekStart } from './dates';
import type { Run, Session, State } from './types';

/** What one day of the current week looks like on Home. */
export type DayMark = 'done' | 'today' | 'planned' | 'missed' | 'skipped' | 'rest';

export type WeekDay = {
  key: string;
  /** 0 = Sunday ... 6 = Saturday */
  day: number;
  isToday: boolean;
  mark: DayMark;
  session?: Session;
  runs: Run[];
};

export type WeekSummary = {
  /** Monday of this week */
  start: string;
  days: WeekDay[];
  /** Plan sessions dated this week */
  planned: number;
  /** Of those, how many have a run */
  done: number;
  /** All runs this week, planned or not */
  runs: number;
  distanceM: number;
  movingS: number;
  /** Planned minutes this week, from the sessions' estimates */
  plannedMin: number;
};

/** Monday to Sunday of the week that holds `now`: what was planned, what was run. */
export function thisWeek(state: State, now: number): WeekSummary {
  const today = dayKey(now);
  const start = weekStart(today);
  const days: WeekDay[] = [];
  for (let i = 0; i < 7; i++) {
    const key = addDays(start, i);
    const session = state.plan?.sessions.find((s) => s.date === key);
    const runs = state.runs.filter((r) => dayKey(r.startedAt) === key);
    const status = session ? statusOf(session, today) : undefined;
    // A plan day follows its session: a free run on an intervals day doesn't make the intervals done.
    // A run still fills a rest day, and a past day you ran on instead of the session.
    let mark: DayMark;
    if (status === 'done') mark = 'done';
    else if (status === 'skipped') mark = 'skipped';
    else if (status === 'missed') mark = runs.length ? 'done' : 'missed';
    else if (status === 'today') mark = 'today';
    else if (status === 'upcoming') mark = 'planned';
    else mark = runs.length ? 'done' : 'rest';
    days.push({ key, day: (i + 1) % 7, isToday: key === today, mark, session, runs });
  }
  const sessions = days.flatMap((d) => (d.session ? [d.session] : []));
  const runs = days.flatMap((d) => d.runs);
  return {
    start,
    days,
    planned: sessions.length,
    done: sessions.filter((s) => s.runId).length,
    runs: runs.length,
    distanceM: runs.reduce((a, r) => a + r.distanceM, 0),
    movingS: runs.reduce((a, r) => a + r.movingS, 0),
    plannedMin: sessions.reduce((a, s) => a + s.estMinutes, 0),
  };
}

/** "Dec 7 – 13", or "Nov 30 – Dec 6" when the week crosses a month. */
export function weekRangeLabel(startKey: string): string {
  const [am, ad] = fmtShortDate(dayStart(startKey)).split(' ');
  const [bm, bd] = fmtShortDate(dayStart(addDays(startKey, 6))).split(' ');
  return am === bm ? `${am} ${ad} – ${bd}` : `${am} ${ad} – ${bm} ${bd}`;
}
