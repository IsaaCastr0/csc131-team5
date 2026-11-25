import { MILE } from './format';
import type { SessionType, Step } from './types';

/** Dynamic warm-up: built in, so nobody needs a second app. */
export type Drill = { name: string; seconds: number; cue: string; icon: string };

export const WARMUP: Drill[] = [
  { name: 'Brisk walk', seconds: 60, cue: 'Swing your arms. Get the blood moving.', icon: 'walk' },
  { name: 'Leg swings', seconds: 40, cue: 'Hold something steady. 10 forward and back each leg.', icon: 'swap-vertical' },
  { name: 'Hip circles', seconds: 30, cue: 'Hands on hips, big slow circles, both directions.', icon: 'sync' },
  { name: 'Walking lunges', seconds: 40, cue: 'Long step, back knee low, chest tall.', icon: 'footsteps' },
  { name: 'High knees', seconds: 30, cue: 'Quick and light. Knees to hip height.', icon: 'trending-up' },
  { name: 'Butt kicks', seconds: 30, cue: 'Heels to glutes. Stay on your toes.', icon: 'repeat' },
  { name: 'A-skips', seconds: 30, cue: 'Skip, drive one knee up, land under your hips.', icon: 'flash' },
];

export const COOLDOWN: Drill[] = [
  { name: 'Easy walk', seconds: 90, cue: 'Let your breathing settle.', icon: 'walk' },
  { name: 'Calf stretch', seconds: 40, cue: 'Hands on a wall, back heel down. Switch at halfway.', icon: 'body' },
  { name: 'Quad stretch', seconds: 40, cue: 'Heel to glute, knees together. Switch at halfway.', icon: 'body' },
  { name: 'Hamstring fold', seconds: 30, cue: 'Soft knees, hang forward, breathe out.', icon: 'body' },
];

export const drillsSeconds = (d: Drill[]) => d.reduce((a, x) => a + x.seconds, 0);

export type Level = 'Beginner' | 'Intermediate' | 'Advanced';
export type Workout = { id: string; title: string; level: Level; type: SessionType; blurb: string; steps: Step[] };

const wu = (min = 10): Step => ({ kind: 'warmup', label: 'Warm up', durationS: min * 60, pace: 'easy' });
const cd = (min = 5): Step => ({ kind: 'cooldown', label: 'Cool down', durationS: min * 60, pace: 'easy' });
const reps = (n: number, work: Step, rest: Step) => Array.from({ length: n * 2 - 1 }, (_, i) => (i % 2 === 0 ? work : rest));

/** Preset workouts, beginner to advanced, startable any time. */
export const WORKOUTS: Workout[] = [
  {
    id: 'first-run',
    title: 'First run',
    level: 'Beginner',
    type: 'runwalk',
    blurb: '1 minute running, 90 seconds walking, 8 times. Everyone starts here.',
    steps: [{ kind: 'warmup', label: 'Brisk walk', durationS: 300, pace: 'walk' }, ...reps(8, { kind: 'work', label: 'Run', durationS: 60, pace: 'easy' }, { kind: 'recover', label: 'Walk', durationS: 90, pace: 'walk' }), { kind: 'cooldown', label: 'Walk', durationS: 180, pace: 'walk' }],
  },
  {
    id: 'twenty-easy',
    title: '20 minutes, easy',
    level: 'Beginner',
    type: 'easy',
    blurb: 'Slow enough to talk the whole way. The habit builder.',
    steps: [{ kind: 'work', label: 'Easy run', durationS: 1200, pace: 'easy' }],
  },
  {
    id: 'mile-check',
    title: 'Mile check',
    level: 'Beginner',
    type: 'benchmark',
    blurb: 'One honest mile. Sets every pace in the app.',
    steps: [wu(8), { kind: 'work', label: 'Best effort', distanceM: MILE, pace: 'benchmark' }, cd()],
  },
  {
    id: 'strides',
    title: 'Easy + strides',
    level: 'Intermediate',
    type: 'strides',
    blurb: '20 easy minutes, then 6 quick 20-second bursts.',
    steps: [{ kind: 'warmup', label: 'Easy run', durationS: 1200, pace: 'easy' }, ...reps(6, { kind: 'work', label: 'Stride', durationS: 20, pace: 'stride' }, { kind: 'recover', label: 'Walk back', durationS: 60, pace: 'walk' })],
  },
  {
    id: 'tempo-3x8',
    title: 'Tempo 3 × 8 min',
    level: 'Intermediate',
    type: 'tempo',
    blurb: 'Comfortably hard. The best stamina session there is.',
    steps: [wu(), ...reps(3, { kind: 'work', label: 'Tempo', durationS: 480, pace: 'tempo' }, { kind: 'recover', label: 'Jog', durationS: 120, pace: 'recovery' }), cd()],
  },
  {
    id: 'hills-8',
    title: 'Hill repeats 8 × 45 s',
    level: 'Intermediate',
    type: 'hills',
    blurb: 'Strength without a gym. Find any hill.',
    steps: [wu(), ...reps(8, { kind: 'work', label: 'Hill', durationS: 45, pace: 'hill' }, { kind: 'recover', label: 'Jog down', durationS: 90, pace: 'recovery' }), cd()],
  },
  {
    id: 'sprints-10x200',
    title: 'Sprints 10 × 200 m',
    level: 'Advanced',
    type: 'intervals',
    blurb: 'Pure speed. Full recovery, full effort.',
    steps: [wu(), ...reps(10, { kind: 'work', label: 'Sprint', distanceM: 200, pace: 'stride' }, { kind: 'recover', label: 'Walk', durationS: 90, pace: 'walk' }), cd()],
  },
  {
    id: 'yasso',
    title: '6 × 800 m',
    level: 'Advanced',
    type: 'intervals',
    blurb: 'The classic. Hold the same time on every rep.',
    steps: [wu(), ...reps(6, { kind: 'work', label: 'Interval', distanceM: 800, pace: 'interval' }, { kind: 'recover', label: 'Jog', durationS: 120, pace: 'recovery' }), cd()],
  },
  {
    id: 'long-progression',
    title: 'Progression long run',
    level: 'Advanced',
    type: 'long',
    blurb: '50 minutes. The last 10 at tempo.',
    steps: [{ kind: 'work', label: 'Steady', durationS: 2400, pace: 'long' }, { kind: 'work', label: 'Finish fast', durationS: 600, pace: 'tempo' }],
  },
];
