import { addDays, dayKey, dayStart, weekday, weekStart } from './dates';
import { haversine, offset } from './geo';
import { MILE } from './format';
import { paceMid } from './paces';
import { BRIDGES_LOOP, HORNET_TRACK, RIVER_TRAIL } from './places';
import { buildPlan } from './planner';
import type { CumPoint, Fix, LatLng, PaceKind, Profile, RepResult, Route, Run, Session, State, Step } from './types';

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A closed, organic-looking loop of the given length. */
export function loopPath(center: LatLng, lengthM: number, seed: number, aspect = 0.62, wobble = 1, rotation = 0.4): LatLng[] {
  const r = rng(seed);
  const ph = [r() * 6.28, r() * 6.28, r() * 6.28];
  const N = 900;
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const th = (2 * Math.PI * i) / N;
    const rad = 1 + wobble * (0.13 * Math.sin(2 * th + ph[0]) + 0.06 * Math.sin(3 * th + ph[1]) + 0.035 * Math.sin(5 * th + ph[2]));
    const x = rad * Math.cos(th);
    const y = aspect * rad * Math.sin(th);
    pts.push([x * Math.cos(rotation) - y * Math.sin(rotation), x * Math.sin(rotation) + y * Math.cos(rotation)]);
  }
  let perim = 0;
  for (let i = 0; i < N; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % N];
    perim += Math.hypot(bx - ax, by - ay);
  }
  const s = lengthM / perim;
  const out = pts.map(([x, y]) => offset(center, x * s, y * s));
  out.push(out[0]);
  return out;
}

/** Walks a closed path, lapping when needed. */
export function pathWalker(path: LatLng[]) {
  const cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + haversine(path[i - 1], path[i]));
  const total = cum[cum.length - 1];
  return {
    total,
    at(d: number): LatLng {
      const x = ((d % total) + total) % total;
      let lo = 0;
      let hi = cum.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] < x) lo = mid;
        else hi = mid;
      }
      const f = cum[hi] === cum[lo] ? 0 : (x - cum[lo]) / (cum[hi] - cum[lo]);
      return [path[lo][0] + f * (path[hi][0] - path[lo][0]), path[lo][1] + f * (path[hi][1] - path[lo][1])];
    },
  };
}

/** Where the sample runs happen: real paths at Sacramento State (see places.ts). */
export const DEMO_PLACES = { park: BRIDGES_LOOP, long: RIVER_TRAIL, track: HORNET_TRACK };

export const demoPath = (k: keyof typeof DEMO_PLACES): LatLng[] => DEMO_PLACES[k];

type Seg = { distanceM: number; pace: number; step?: Step };

/** Build a finished run from segments of distance and pace (s/km). */
function synthRun(o: { id: string; startedAt: number; title: string; path: LatLng[]; segs: Seg[]; r: () => number; session?: Session }): Run {
  const walker = pathWalker(o.path);
  const cum: CumPoint[] = [[0, 0]];
  const track: LatLng[] = [walker.at(0)];
  const reps: RepResult[] = [];
  let d = 0;
  let t = 0;
  for (const seg of o.segs) {
    const startD = d;
    const startT = t;
    const pace = seg.pace * (0.97 + o.r() * 0.06);
    const n = Math.max(1, Math.round(seg.distanceM / 20));
    for (let i = 0; i < n; i++) {
      const dd = seg.distanceM / n;
      d += dd;
      t += (dd / 1000) * pace * (0.93 + o.r() * 0.14);
      cum.push([d, t]);
      if (d - (track.length - 1) * 15 >= 15 || i === n - 1) track.push(walker.at(d));
    }
    if (seg.step?.kind === 'work') reps.push({ label: seg.step.label, distanceM: d - startD, movingS: t - startT, pace: seg.step.pace });
  }
  return {
    id: o.id,
    startedAt: o.startedAt,
    endedAt: o.startedAt + t * 1000 + 60_000,
    title: o.session?.title ?? o.title,
    sessionId: o.session?.id,
    sessionType: o.session?.type,
    distanceM: d,
    movingS: t,
    elapsedS: t + 60,
    track,
    cum,
    reps,
    bests: [],
  };
}

function segsForSteps(steps: Step[], fiveK: number): Seg[] {
  return steps.map((st) => {
    const pace = paceMid(fiveK, (st.pace ?? 'easy') as PaceKind);
    const distanceM = st.distanceM ?? ((st.durationS ?? 600) / pace) * 1000;
    return { distanceM, pace, step: st };
  });
}

/** Eight weeks of believable training, a plan in week 3, and a session waiting today. */
export function demoState(now: number): State {
  const r = rng(42);
  const todayKey = dayKey(now);
  const wd = weekday(todayKey);
  const runDays = [wd, (wd + 5) % 7, (wd + 3) % 7].sort();
  const profile: Profile = {
    name: 'Alex',
    goal: 'faster',
    runDays,
    nonstopMin: 30,
    easyMile: '8to10',
    units: 'mi',
    voice: true,
    autoPause: true,
    demoGps: true,
    pro: false,
    paceScale: 1,
    base5kSec: 26 * 60 + 40,
    goal5kSec: 24 * 60,
    joinedAt: now - 60 * 86_400_000,
  };
  const planStart = addDays(weekStart(todayKey), -14);
  const plan = buildPlan(profile, planStart, profile.base5kSec);
  const park = demoPath('park');
  const long = demoPath('long');
  const track = demoPath('track');
  // One lap of each real path, to the metre, so every easy run and long run lines up as a route.
  const parkM = Math.round(pathWalker(park).total);
  const longM = Math.round(pathWalker(long).total);
  const runs: Run[] = [];
  const at = (key: string, hour: number) => dayStart(key) + hour * 3_600_000 + Math.floor(r() * 40) * 60_000;
  const fitnessAt = (key: string) => {
    const daysAgo = (dayStart(todayKey) - dayStart(key)) / 86_400_000;
    return 25 * 60 + 40 + daysAgo * 1.4; // getting fitter
  };

  // Before the plan: easy laps of the bridges loop and weekend long runs on the river trail.
  for (let i = 56; i > 14; i--) {
    const key = addDays(todayKey, -i);
    if (!runDays.includes(weekday(key)) || dayStart(key) >= dayStart(planStart)) continue;
    if (r() < 0.15) continue;
    const f = fitnessAt(key);
    const isLong = weekday(key) === Math.max(...runDays);
    runs.push(
      synthRun({
        id: `demo-${key}`,
        startedAt: at(key, isLong ? 8 : 7),
        title: isLong ? 'Morning run' : r() < 0.5 ? 'Morning run' : 'Evening run',
        path: isLong ? long : park,
        segs: [{ distanceM: isLong ? longM : parkM, pace: paceMid(f, isLong ? 'long' : 'easy') }],
        r,
      }),
    );
  }
  // One race-pace 5K, three weeks ago.
  const raceKey = addDays(todayKey, -22);
  runs.push(synthRun({ id: `demo-${raceKey}-race`, startedAt: at(raceKey, 9), title: 'Saturday 5K', path: park, segs: [{ distanceM: 5000, pace: (25 * 60 + 52) / 5 }], r: () => 0.5 }));

  // In the plan: do the sessions, miss one, leave today open.
  const missedKey = plan.sessions.filter((s) => s.date < todayKey).slice(-3)[0]?.date;
  for (const s of plan.sessions) {
    if (s.date >= todayKey || s.date === missedKey) continue;
    const f = fitnessAt(s.date);
    const onTrack = s.type === 'intervals';
    const onPark = s.type === 'easy' || s.type === 'strides' || s.type === 'recovery';
    const segs = onPark ? [{ distanceM: parkM, pace: paceMid(f, 'easy') }] : segsForSteps(s.steps, f);
    const run = synthRun({ id: `demo-${s.date}`, startedAt: at(s.date, 7), title: s.title, path: onTrack ? track : s.type === 'long' ? long : park, segs, r, session: s });
    run.feel = s.type === 'intervals' ? 4 : s.type === 'tempo' ? 3 : 2;
    runs.push(run);
    s.runId = run.id;
  }

  runs.sort((a, b) => b.startedAt - a.startedAt);
  const routes: Route[] = [];
  const mkRoute = (id: string, name: string, path: LatLng[], dist: number, pathRuns: Run[]) => {
    if (!pathRuns.length) return;
    const best = [...pathRuns].sort((a, b) => a.movingS - b.movingS)[0];
    for (const run of pathRuns) run.routeId = id;
    routes.push({ id, name, start: path[0], end: path[0], distanceM: dist, track: best.track, runIds: pathRuns.map((x) => x.id), bestRunId: best.id, bestS: best.movingS });
  };
  mkRoute('route-park', 'Bridges loop', park, parkM, runs.filter((x) => Math.abs(x.distanceM - parkM) < 30 && !x.sessionType?.match(/tempo|intervals|benchmark/)));
  mkRoute('route-long', 'River trail', long, longM, runs.filter((x) => Math.abs(x.distanceM - longM) < 50));

  const notes = [
    { id: 'demo-n1', at: now - 5 * 86_400_000, text: 'Hard is the point today. Your next run stays easy.', runId: runs.find((x) => x.sessionType === 'intervals')?.id },
    { id: 'demo-n0', at: now - 16 * 86_400_000, text: 'New speed block built around your 3 run days.' },
  ];
  return { version: 1, profile, plan, runs, routes, notes };
}

/** Demo GPS: a runner who follows the workout's target pace, stops once at a crossing, and wobbles a bit. */
export function demoRunner(path: LatLng[], seed = 9) {
  const walker = pathWalker(path);
  const r = rng(seed);
  let d = 0;
  let stoppedFor = 0;
  let stopped = false;
  let jitter = 1;
  return {
    /** Advance one second at `pace` s/km (undefined = standing still). */
    step(t: number, pace: number | undefined): Fix {
      if (!stopped && d > 1300 && d < 1320) stopped = true;
      if (stopped && stoppedFor < 18) stoppedFor += 1;
      else if (pace) {
        jitter = jitter * 0.85 + (0.9 + r() * 0.2) * 0.15;
        d += (1000 / pace) * jitter;
        if (d > 1320) stopped = false;
      }
      const [lat, lng] = walker.at(d);
      const [nlat, nlng] = offset([lat, lng], (r() - 0.5) * 3, (r() - 0.5) * 3);
      return { t, lat: nlat, lng: nlng, acc: 4 + r() * 5 };
    },
    get distance() {
      return d;
    },
  };
}

export { MILE };
