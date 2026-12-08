export type LatLng = [number, number];
/** [distance in meters, moving seconds] */
export type CumPoint = [number, number];

export type Units = 'mi' | 'km';
export type Goal = 'faster' | 'longer' | 'consistent';
export type NonstopMinutes = 5 | 10 | 20 | 30 | 45;
export type EasyMile = 'under8' | '8to10' | '10to12' | 'over12' | 'unsure';

export type Profile = {
  name: string;
  /** The lead goal: it picks the benchmark (mile or 5K). The first of `goals` in GOAL_ORDER. */
  goal: Goal;
  /** Every goal picked (one or more), in GOAL_ORDER. Older saves only have `goal`. */
  goals?: Goal[];
  /** 0 = Sunday ... 6 = Saturday */
  runDays: number[];
  nonstopMin: NonstopMinutes;
  easyMile: EasyMile;
  units: Units;
  voice: boolean;
  autoPause: boolean;
  demoGps: boolean;
  pro: boolean;
  /** Multiplies every target pace. Below 1 means faster paces. */
  paceScale: number;
  /** Benchmark-based 5K estimate in seconds. Runs can only improve on it. */
  base5kSec: number;
  goal5kSec: number;
  joinedAt: number;
};

export type SessionType =
  | 'easy'
  | 'long'
  | 'tempo'
  | 'intervals'
  | 'hills'
  | 'strides'
  | 'runwalk'
  | 'recovery'
  | 'benchmark';

export type PaceKind = 'easy' | 'long' | 'tempo' | 'interval' | 'stride' | 'recovery' | 'benchmark' | 'walk' | 'hill';

export type Step = {
  kind: 'warmup' | 'work' | 'recover' | 'cooldown';
  label: string;
  distanceM?: number;
  durationS?: number;
  pace?: PaceKind;
};

export type Session = {
  id: string;
  /** YYYY-MM-DD, local */
  date: string;
  type: SessionType;
  title: string;
  why: string;
  steps: Step[];
  estMinutes: number;
  week: number;
  skipped?: boolean;
  runId?: string;
  /** Set when the coach changed this session after it was planned. */
  changed?: string;
};

export type Plan = {
  goal: Goal;
  goals?: Goal[];
  startDate: string;
  weeks: number;
  sessions: Session[];
};

export type RepResult = {
  label: string;
  distanceM: number;
  movingS: number;
  pace?: PaceKind;
};

export type BestKind = 'mile' | '5k' | 'longest';
export type Feel = 1 | 2 | 3 | 4 | 5;

export type Run = {
  id: string;
  startedAt: number;
  endedAt: number;
  title: string;
  sessionId?: string;
  sessionType?: SessionType;
  distanceM: number;
  movingS: number;
  elapsedS: number;
  track: LatLng[];
  cum: CumPoint[];
  reps: RepResult[];
  feel?: Feel;
  routeId?: string;
  ghostDeltaS?: number;
  newRouteBest?: boolean;
  bests: BestKind[];
};

export type Route = {
  id: string;
  name: string;
  start: LatLng;
  end: LatLng;
  distanceM: number;
  track: LatLng[];
  runIds: string[];
  bestRunId: string;
  bestS: number;
};

export type Fix = { t: number; lat: number; lng: number; acc: number };

export type Cue = { id: number; text: string; kind: 'step' | 'split' | 'done' };

export type ActiveRun = {
  id: string;
  startedAt: number;
  title: string;
  sessionId?: string;
  sessionType?: SessionType;
  /** Started from the Run tab with a time or distance goal: it keeps its own name and never counts as a plan session. */
  goalRun?: boolean;
  phase: 'running' | 'paused' | 'autopaused';
  lastAt: number;
  movingS: number;
  distanceM: number;
  /** Odometer including auto-paused movement, for speed checks */
  rawM: number;
  /** Last fix used to add distance */
  anchor?: Fix;
  /** Last accepted fix, for jump detection */
  last?: Fix;
  rejectStreak: number;
  gpsAcc?: number;
  /** Recent accepted fixes with cumulative distance, ~30 s */
  recent: { t: number; d: number }[];
  /** Thinned track: lat, lng, distance, moving seconds */
  track: [number, number, number, number][];
  steps: Step[];
  stepIndex: number;
  stepStart: CumPoint;
  reps: RepResult[];
  cues: Cue[];
  cueSeq: number;
  nextSplitM: number;
  unitM: number;
  ghostChecked: boolean;
  ghost?: { routeId: string; name: string; cum: CumPoint[] };
};

export type CoachNote = { id: string; at: number; text: string; runId?: string };

export type State = {
  version: 1;
  profile?: Profile;
  plan?: Plan;
  runs: Run[];
  routes: Route[];
  active?: ActiveRun;
  notes: CoachNote[];
};

export const emptyState: State = { version: 1, runs: [], routes: [], notes: [] };
