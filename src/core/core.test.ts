import { expect, test } from 'bun:test';
import { reduce, today, dashboard, live, fiveKEstimate } from './coach';
import { demoState, demoRunner, demoPath } from './demo';
import { emptyState } from './types';
import { isHard } from './planner';
import { MON_FIRST } from './dates';

const NOW = new Date(2026, 9, 8, 9, 0).getTime();

test('onboarding builds a 6-week plan with no back-to-back hard days and a benchmark last', () => {
  const s = reduce(emptyState, { type: 'onboarded', now: NOW, answers: { name: 'Sam', goal: 'faster', runDays: [1, 2, 3], nonstopMin: 30, easyMile: '8to10', units: 'mi' } });
  const ss = s.plan!.sessions;
  expect(ss.at(-1)!.type).toBe('benchmark');
  for (let i = 1; i < ss.length; i++) {
    const gap = (new Date(ss[i].date).getTime() - new Date(ss[i - 1].date).getTime()) / 864e5;
    if (gap === 1) expect(isHard(ss[i].type) && isHard(ss[i - 1].type)).toBe(false);
  }
});

test('demo state has a session today and a lively dashboard', () => {
  const s = demoState(NOW);
  const t = today(s, NOW);
  expect(t.kind).toBe('session');
  const d = dashboard(s, NOW);
  expect(d.tiles.runs.value).toBeGreaterThan(8);
  expect(d.grid.some((c) => c.state === 'missed')).toBe(true);
  expect(fiveKEstimate(s, NOW)).toBeLessThan(s.profile!.base5kSec);
});

test('sample runs happen at Sacramento State and line up as two routes', () => {
  const s = demoState(NOW);
  for (const r of s.runs)
    for (const [lat, lng] of r.track) {
      expect(lat).toBeGreaterThan(38.55);
      expect(lat).toBeLessThan(38.575);
      expect(lng).toBeGreaterThan(-121.435);
      expect(lng).toBeLessThan(-121.37);
    }
  expect(s.routes.map((r) => r.name)).toEqual(['Bridges loop', 'River trail']);
  expect(s.routes[0].runIds.length).toBeGreaterThan(5);
  expect(s.routes[1].runIds.length).toBeGreaterThan(2);
});

test('demo day: a new runner with no mile time runs the benchmark on Demo GPS, and every pace moves to match it', () => {
  let s = reduce(emptyState, { type: 'onboarded', now: NOW, answers: { name: 'Sam', goal: 'faster', runDays: [2, 4, 6], nonstopMin: 30, easyMile: 'unsure', units: 'mi' } });
  const first = s.plan!.sessions[0];
  expect(first.type).toBe('benchmark');
  const before = s.profile!.base5kSec;
  s = reduce(s, { type: 'runStarted', now: NOW, id: 'b1', sessionId: first.id });
  const runner = demoRunner(demoPath('park'));
  // Like the live screen: easy pace for warm-up and cool-down, a hard 7:30 mile for the effort.
  for (let i = 1; i <= 3000 && s.active; i++) {
    const kind = s.active.steps[s.active.stepIndex]?.pace;
    if (s.active.stepIndex >= s.active.steps.length) break;
    s = reduce(s, { type: 'sampled', fix: runner.step(NOW + i * 1000, kind === 'benchmark' ? 280 : 400) });
  }
  s = reduce(s, { type: 'runFinished', now: NOW + 3001 * 1000 });
  const run = s.runs[0];
  expect(run.sessionId).toBe(first.id);
  const effort = run.reps.find((r) => r.pace === 'benchmark')!;
  expect(effort.distanceM).toBeGreaterThan(1500);
  expect(s.profile!.base5kSec).not.toBe(before);
  // A mile at about 7:20 predicts a 5K near 24 minutes.
  expect(s.profile!.base5kSec).toBeGreaterThan(23 * 60);
  expect(s.profile!.base5kSec).toBeLessThan(25.5 * 60);
  expect(s.notes[0].text).toMatch(/^Benchmark logged: this mile points to a 2\d:\d\d 5K\. Your paces now build from it\.$/);
  // Rating the benchmark keeps its result on the summary.
  s = reduce(s, { type: 'effortRated', now: NOW + 3100 * 1000, runId: 'b1', feel: 4 });
  const note = s.notes.find((n) => n.runId === 'b1')!;
  expect(note.text).toStartWith('Benchmark logged: this mile points to a ');
  expect(note.text).toEndWith('Hard is the point today. Your next run stays easy.');
  expect(s.notes.filter((n) => n.runId === 'b1')).toHaveLength(1);
});

test('demo day with sample runs: a slower benchmark says the recent faster 5K still sets the paces', () => {
  const sample = demoState(NOW);
  let s = reduce(emptyState, { type: 'onboarded', now: NOW, answers: { name: 'Sam', goal: 'faster', runDays: [2, 4, 6], nonstopMin: 30, easyMile: 'unsure', units: 'mi' } });
  // Replay onboarding keeps runs and routes (useFinishOnboarding).
  s = { ...s, runs: sample.runs, routes: sample.routes };
  const before = fiveKEstimate(s, NOW);
  s = reduce(s, { type: 'runStarted', now: NOW, id: 'b2', sessionId: s.plan!.sessions[0].id });
  const runner = demoRunner(demoPath('park'));
  for (let i = 1; i <= 3000 && s.active; i++) {
    if (s.active.stepIndex >= s.active.steps.length) break;
    const kind = s.active.steps[s.active.stepIndex]?.pace;
    s = reduce(s, { type: 'sampled', fix: runner.step(NOW + i * 1000, kind === 'benchmark' ? 310 : 400) });
  }
  s = reduce(s, { type: 'runFinished', now: NOW + 3001 * 1000 });
  expect(fiveKEstimate(s, NOW + 3001 * 1000)).toBe(before);
  expect(s.notes[0].text).toMatch(/^Benchmark logged: this mile points to a 2\d:\d\d 5K\. Your recent 2\d:\d\d 5K is faster, so your paces stay put\.$/);
});

test('a replayed run records distance, auto-pauses at the stop, races the ghost and links to today', () => {
  let s = demoState(NOW);
  const t = today(s, NOW);
  if (t.kind !== 'session') throw new Error('no session');
  s = reduce(s, { type: 'runStarted', now: NOW, id: 'r1', sessionId: t.session.id });
  const runner = demoRunner(demoPath('park'));
  let sawAuto = false;
  let sawGhost = false;
  for (let i = 1; i <= 1800; i++) {
    s = reduce(s, { type: 'sampled', fix: runner.step(NOW + i * 1000, 340) });
    const l = live(s)!;
    if (l.phase === 'autopaused') sawAuto = true;
    if (l.ghost?.delta !== undefined) sawGhost = true;
  }
  const l = live(s)!;
  expect(Math.abs(l.distanceM - runner.distance)).toBeLessThan(runner.distance * 0.05);
  expect(sawAuto).toBe(true);
  expect(sawGhost).toBe(true);
  expect(l.movingS).toBeLessThan(1800 - 8);
  s = reduce(s, { type: 'runFinished', now: NOW + 1801 * 1000 });
  expect(s.runs[0].id).toBe('r1');
  expect(today(s, NOW).kind === 'session' && (today(s, NOW) as any).done).toBe(true);
});

test('rating an easy run as too much eases the next hard session', () => {
  let s = reduce(emptyState, { type: 'onboarded', now: NOW, answers: { name: 'Sam', goal: 'faster', runDays: MON_FIRST.slice(0, 5), nonstopMin: 30, easyMile: '8to10', units: 'mi' } });
  s = reduce(s, { type: 'runStarted', now: NOW, id: 'r1' });
  const runner = demoRunner(demoPath('park'));
  for (let i = 1; i <= 600; i++) s = reduce(s, { type: 'sampled', fix: runner.step(NOW + i * 1000, 360) });
  s = reduce(s, { type: 'runFinished', now: NOW + 601000 });
  const before = s.plan!.sessions.filter((x) => x.date > '2026-10-08' && isHard(x.type))[0];
  s = reduce(s, { type: 'effortRated', now: NOW + 700000, runId: 'r1', feel: 5 });
  const after = s.plan!.sessions.find((x) => x.date === before.date)!;
  expect(after.type).toBe('easy');
  expect(s.notes[0].text).toContain('easy run');
});

test('a goal run keeps its own name and never ticks off a plan session; an open run counts for an easy day only', () => {
  const finishOn = (type: 'intervals' | 'easy', start: { title?: string }) => {
    let s = demoState(NOW);
    const t = today(s, NOW);
    if (t.kind !== 'session') throw new Error('no session');
    s = { ...s, plan: { ...s.plan!, sessions: s.plan!.sessions.map((x) => (x.id === t.session.id ? { ...x, type, title: type === 'easy' ? 'Easy run' : 'Intervals' } : x)) } };
    s = reduce(s, { type: 'runStarted', now: NOW, id: 'r1', ...start });
    const runner = demoRunner(demoPath('park'));
    for (let i = 1; i <= 300; i++) s = reduce(s, { type: 'sampled', fix: runner.step(NOW + i * 1000, 340) });
    s = reduce(s, { type: 'runFinished', now: NOW + 301 * 1000 });
    return { run: s.runs.find((r) => r.id === 'r1')!, session: s.plan!.sessions.find((x) => x.id === t.session.id)! };
  };
  const goal = finishOn('easy', { title: '30 min run' });
  expect(goal.run.title).toBe('30 min run');
  expect(goal.run.sessionId).toBeUndefined();
  const openOnIntervals = finishOn('intervals', {});
  expect(openOnIntervals.run.sessionId).toBeUndefined();
  expect(openOnIntervals.run.title).not.toBe('Intervals');
  const openOnEasy = finishOn('easy', {});
  expect(openOnEasy.run.sessionId).toBe(openOnEasy.session.id);
});

test('more than one goal: the plan mixes them, the lead goal picks the benchmark, and a rebuild keeps the mix', () => {
  const answers = { name: 'Sam', goal: 'longer' as const, goals: ['longer' as const, 'faster' as const], runDays: [1, 3, 6], nonstopMin: 30 as const, easyMile: '8to10' as const, units: 'mi' as const };
  const s = reduce(emptyState, { type: 'onboarded', now: NOW, answers });
  expect(s.profile!.goal).toBe('faster');
  expect(s.profile!.goals).toEqual(['faster', 'longer']);
  expect(s.plan!.goals).toEqual(['faster', 'longer']);
  const week1 = new Set(s.plan!.sessions.filter((x) => x.week === 1).map((x) => x.type));
  expect(week1.has('intervals')).toBe(true);
  expect(week1.has('long')).toBe(true);
  expect(s.plan!.sessions.at(-1)!.title).toBe('Benchmark mile');
  const r = reduce(s, { type: 'planRebuilt', now: NOW, goals: ['consistent', 'longer'] });
  expect(r.profile!.goal).toBe('longer');
  expect(r.profile!.goals).toEqual(['longer', 'consistent']);
  const one = reduce(s, { type: 'planRebuilt', now: NOW, goals: ['consistent'] });
  expect(one.profile!.goals).toBeUndefined();
  expect(one.plan!.goal).toBe('consistent');
});

test('no mile time yet: the first run is a gentle benchmark mile, even when the goal is to go longer', () => {
  const s = reduce(emptyState, { type: 'onboarded', now: NOW, answers: { name: 'Sam', goal: 'longer', runDays: [1, 3, 6], nonstopMin: 20, easyMile: 'unsure', units: 'mi' } });
  expect(s.plan!.sessions[0].title).toBe('Benchmark mile');
  expect(s.plan!.sessions.at(-1)!.title).toBe('Benchmark 5K');
});
