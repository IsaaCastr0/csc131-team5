import { addDays, MON_FIRST, weekStart } from './dates';
import { MILE } from './format';
import { paceMid } from './paces';
import type { Goal, Plan, Profile, Session, SessionType, Step } from './types';

export const PLAN_WEEKS = 6;
const VOLUME = [1, 1.1, 1.2, 0.8, 1.25, 1.3];
const HARD = new Set<SessionType>(['intervals', 'tempo', 'hills', 'benchmark', 'long']);
export const isHard = (t: SessionType) => HARD.has(t);

/** Goals in priority order: the first one picked leads (faster picks a mile benchmark, longer a 5K). */
export const GOAL_ORDER: Goal[] = ['faster', 'longer', 'consistent'];

/** Every goal a profile or plan has, in GOAL_ORDER (older saves only have `goal`). */
export function goalsOf(x: { goal: Goal; goals?: Goal[] }): Goal[] {
  const picked = x.goals?.length ? GOAL_ORDER.filter((g) => x.goals!.includes(g)) : [];
  return picked.length ? picked : [x.goal];
}

/** One week of sessions for each mix of goals, by run days a week. Mixed goals share the week:
 *  one fast session for "faster", a long run for "longer", easy runs and strides for "consistent". */
const TEMPLATES: Record<string, Record<number, SessionType[]>> = {
  faster: {
    2: ['intervals', 'easy'],
    3: ['intervals', 'easy', 'tempo'],
    4: ['intervals', 'easy', 'tempo', 'strides'],
    5: ['intervals', 'easy', 'tempo', 'strides', 'long'],
  },
  longer: {
    2: ['easy', 'long'],
    3: ['easy', 'tempo', 'long'],
    4: ['easy', 'tempo', 'easy', 'long'],
    5: ['easy', 'hills', 'easy', 'tempo', 'long'],
  },
  consistent: {
    2: ['easy', 'long'],
    3: ['easy', 'strides', 'long'],
    4: ['easy', 'strides', 'easy', 'long'],
    5: ['easy', 'strides', 'recovery', 'easy', 'long'],
  },
  'faster+longer': {
    2: ['intervals', 'long'],
    3: ['intervals', 'easy', 'long'],
    4: ['intervals', 'easy', 'tempo', 'long'],
    5: ['intervals', 'easy', 'tempo', 'easy', 'long'],
  },
  'faster+consistent': {
    2: ['easy', 'tempo'],
    3: ['easy', 'intervals', 'strides'],
    4: ['easy', 'intervals', 'easy', 'strides'],
    5: ['easy', 'intervals', 'easy', 'tempo', 'strides'],
  },
  'longer+consistent': {
    2: ['easy', 'long'],
    3: ['easy', 'strides', 'long'],
    4: ['easy', 'strides', 'easy', 'long'],
    5: ['easy', 'tempo', 'easy', 'strides', 'long'],
  },
  'faster+longer+consistent': {
    2: ['intervals', 'long'],
    3: ['easy', 'intervals', 'long'],
    4: ['easy', 'intervals', 'strides', 'long'],
    5: ['easy', 'intervals', 'easy', 'tempo', 'long'],
  },
};

export const GOAL_INFO: Record<Goal, { title: string; block: string; blurb: string }> = {
  faster: { title: 'Get faster', block: 'Speed block', blurb: 'Intervals, tempo and strides. Ends with a benchmark mile.' },
  longer: { title: 'Go longer', block: 'Endurance block', blurb: 'Long runs, hills and tempo. Ends with a benchmark 5K.' },
  consistent: { title: 'Run consistently', block: 'Habit block', blurb: 'Easy running that sticks. Run/walk if you need it.' },
};

const MIXED_INFO: Record<string, { title: string; block: string; blurb: string }> = {
  'faster+longer': { title: 'Faster and longer', block: 'Speed and endurance block', blurb: 'A fast session and a long run each week. Ends with a benchmark mile.' },
  'faster+consistent': { title: 'Faster, every week', block: 'Speed and habit block', blurb: 'Easy runs that stick, plus one fast session. Ends with a benchmark mile.' },
  'longer+consistent': { title: 'Longer, every week', block: 'Endurance and habit block', blurb: 'Easy runs that stick and a long run that grows. Ends with a benchmark 5K.' },
  'faster+longer+consistent': { title: 'Faster, longer, every week', block: 'All-round block', blurb: 'Easy runs, one fast session and a long run each week. Ends with a benchmark mile.' },
};

/** Title, block name and blurb for one goal or a mix. */
export function goalsInfo(goals: Goal[]): { title: string; block: string; blurb: string } {
  const g = GOAL_ORDER.filter((x) => goals.includes(x));
  if (g.length <= 1) return GOAL_INFO[g[0] ?? 'consistent'];
  return MIXED_INFO[g.join('+')];
}

export const SESSION_INFO: Record<SessionType, { title: string; why: string }> = {
  easy: { title: 'Easy run', why: 'Conversational pace. Most of your fitness is built here.' },
  recovery: { title: 'Recovery run', why: 'Slower than feels right. It helps your hard days pay off.' },
  long: { title: 'Long run', why: 'Builds your endurance. Steady, never straining.' },
  strides: { title: 'Easy + strides', why: 'Short, fast bursts keep your legs quick without tiring you.' },
  tempo: { title: 'Tempo', why: 'Comfortably hard. Teaches you to hold a faster pace for longer.' },
  intervals: { title: 'Intervals', why: 'Fast reps with rests. This is the session that makes you quicker.' },
  hills: { title: 'Hill repeats', why: 'Strength work in disguise. Drive your arms, take short, quick steps.' },
  runwalk: { title: 'Run / walk', why: 'Short runs with planned walks. The walks are part of the plan.' },
  benchmark: { title: 'Benchmark', why: 'Your before-and-after number. Run it like a race.' },
};

const BASE_EASY_MIN: Record<number, number> = { 5: 20, 10: 20, 20: 25, 30: 30, 45: 40 };
const round5 = (m: number) => Math.max(10, Math.round(m / 5) * 5);

const TEMPO = [
  [3, 5],
  [3, 6],
  [2, 10],
  [2, 6],
  [3, 8],
  [1, 20],
];
const INTERVALS = [
  [6, 400],
  [8, 400],
  [5, 800],
  [4, 400],
  [6, 800],
  [4, 1000],
];
const HILLS = [6, 8, 8, 5, 10, 10];
const RUNWALK = [
  [60, 90],
  [90, 90],
  [120, 60],
  [90, 60],
  [180, 60],
  [240, 60],
];

function repeat(count: number, work: Step, recover: Step): Step[] {
  const out: Step[] = [];
  for (let i = 0; i < count; i++) {
    out.push(work);
    if (i < count - 1) out.push(recover);
  }
  return out;
}

const warmup = (min = 10): Step => ({ kind: 'warmup', label: 'Warm up', durationS: min * 60, pace: 'easy' });
const cooldown = (min = 5): Step => ({ kind: 'cooldown', label: 'Cool down', durationS: min * 60, pace: 'easy' });

export function buildSteps(type: SessionType, week: number, profile: Pick<Profile, 'nonstopMin' | 'goal'>, longVariant = false): Step[] {
  const f = VOLUME[week] ?? 1;
  const base = BASE_EASY_MIN[profile.nonstopMin] ?? 25;
  switch (type) {
    case 'easy':
      return [{ kind: 'work', label: 'Easy run', durationS: round5(base * f) * 60, pace: 'easy' }];
    case 'recovery':
      return [{ kind: 'work', label: 'Recovery run', durationS: round5(base * 0.7) * 60, pace: 'recovery' }];
    case 'long':
      return [{ kind: 'work', label: 'Long run', durationS: Math.min(100, round5(base * 1.5 * f)) * 60, pace: 'long' }];
    case 'strides':
      return [
        { kind: 'warmup', label: 'Easy run', durationS: round5(base * 0.8 * f) * 60, pace: 'easy' },
        ...repeat(6, { kind: 'work', label: 'Stride', durationS: 20, pace: 'stride' }, { kind: 'recover', label: 'Walk back', durationS: 60, pace: 'walk' }),
      ];
    case 'tempo': {
      const [n, min] = TEMPO[week];
      return [
        warmup(),
        ...repeat(n, { kind: 'work', label: 'Tempo', durationS: min * 60, pace: 'tempo' }, { kind: 'recover', label: 'Jog', durationS: 120, pace: 'recovery' }),
        cooldown(),
      ];
    }
    case 'intervals': {
      const [n, m] = INTERVALS[week];
      return [
        warmup(),
        ...repeat(n, { kind: 'work', label: 'Interval', distanceM: m, pace: 'interval' }, { kind: 'recover', label: 'Jog', durationS: m <= 400 ? 90 : 120, pace: 'recovery' }),
        cooldown(),
      ];
    }
    case 'hills':
      return [
        warmup(),
        ...repeat(HILLS[week], { kind: 'work', label: 'Hill', durationS: 45, pace: 'hill' }, { kind: 'recover', label: 'Jog down', durationS: 90, pace: 'recovery' }),
        cooldown(),
      ];
    case 'runwalk': {
      const [run, walk] = RUNWALK[week];
      const minutes = (longVariant ? 32 : 22) * Math.min(f, 1.15);
      const n = Math.max(4, Math.round((minutes * 60) / (run + walk)));
      return [
        { kind: 'warmup', label: 'Brisk walk', durationS: 300, pace: 'walk' },
        ...repeat(n, { kind: 'work', label: 'Run', durationS: run, pace: 'easy' }, { kind: 'recover', label: 'Walk', durationS: walk, pace: 'walk' }),
        { kind: 'cooldown', label: 'Walk', durationS: 180, pace: 'walk' },
      ];
    }
    case 'benchmark':
      return [
        warmup(),
        { kind: 'work', label: 'Best effort', distanceM: profile.goal === 'longer' ? 5000 : MILE, pace: 'benchmark' },
        cooldown(),
      ];
  }
}

export function estimateMinutes(steps: Step[], fiveK: number, scale: number): number {
  let s = 0;
  for (const st of steps) {
    if (st.durationS) s += st.durationS;
    else if (st.distanceM) s += (st.distanceM / 1000) * paceMid(fiveK, st.pace ?? 'easy', scale);
  }
  return Math.round(s / 60);
}

/** Adjacent weekday pairs in Monday-first order, including Sunday→Monday. */
function adjacent(a: number, b: number) {
  const ia = MON_FIRST.indexOf(a);
  const ib = MON_FIRST.indexOf(b);
  return Math.abs(ia - ib) === 1 || (ia === 6 && ib === 0) || (ia === 0 && ib === 6);
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  const out: T[][] = [];
  xs.forEach((x, i) => {
    for (const rest of permutations([...xs.slice(0, i), ...xs.slice(i + 1)])) out.push([x, ...rest]);
  });
  return out;
}

/** Put session types on run days so hard days never touch, long runs prefer weekends. */
export function assignDays(runDays: number[], types: SessionType[]): [number, SessionType][] {
  const days = MON_FIRST.filter((d) => runDays.includes(d));
  const indexed = types.map((t, i) => ({ t, i }));
  let best: { score: number; order: typeof indexed } | undefined;
  for (const order of permutations(indexed)) {
    let score = 0;
    for (let i = 0; i < days.length; i++) {
      const a = order[i];
      score += Math.abs(a.i - i);
      if (a.t === 'long' && days[i] !== 0 && days[i] !== 6 && days.some((d) => d === 0 || d === 6)) score += 10;
      for (let j = 0; j < days.length; j++) {
        if (j > i && adjacent(days[i], days[j]) && isHard(a.t) && isHard(order[j].t)) score += 100;
      }
    }
    if (!best || score < best.score) best = { score, order };
  }
  return days.map((d, i) => [d, best!.order[i].t]);
}

export function makeSession(type: SessionType, date: string, week: number, profile: Profile, fiveK: number, slot?: SessionType): Session {
  const beginner = profile.nonstopMin <= 5;
  const realType: SessionType = beginner && type !== 'benchmark' ? 'runwalk' : type;
  const steps = buildSteps(realType, week, profile, slot === 'long' || type === 'long');
  const info = SESSION_INFO[realType];
  const title =
    realType === 'benchmark' ? (profile.goal === 'longer' ? 'Benchmark 5K' : 'Benchmark mile') : beginner && type === 'long' ? 'Longer run / walk' : info.title;
  return {
    id: `${date}-${realType}`,
    date,
    type: realType,
    title,
    why: info.why,
    steps,
    week,
    estMinutes: estimateMinutes(steps, fiveK, profile.paceScale),
  };
}

export function buildPlan(profile: Profile, today: string, fiveK: number): Plan {
  const start = weekStart(today);
  const n = Math.min(5, Math.max(2, profile.runDays.length));
  const goals = goalsOf(profile);
  const assignment = assignDays(profile.runDays.slice(0, 5), TEMPLATES[goals.join('+')][n]);
  const sessions: Session[] = [];
  for (let w = 0; w < PLAN_WEEKS; w++) {
    for (const [day, type] of assignment) {
      const date = addDays(start, w * 7 + MON_FIRST.indexOf(day));
      if (date < today) continue;
      sessions.push(makeSession(type, date, w, profile, fiveK));
    }
  }
  // The block ends with a benchmark in place of the last hard session of week 6.
  const last = sessions.filter((s) => s.week === PLAN_WEEKS - 1);
  const target = [...last].reverse().find((s) => isHard(s.type)) ?? last[last.length - 1];
  if (target) {
    const i = sessions.indexOf(target);
    sessions[i] = makeSession('benchmark', target.date, target.week, profile, fiveK);
  }
  return { goal: goals[0], ...(goals.length > 1 ? { goals } : {}), startDate: start, weeks: PLAN_WEEKS, sessions };
}
