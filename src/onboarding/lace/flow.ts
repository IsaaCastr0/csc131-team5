// The first-run flow: launch pop and zoom, the welcome walk, two bubble question pages, and setup.
// Like timeline.ts, every picture is a pure function of the clock t and a small "marks" object
// (when each tap happened). On a phone the marks come from real taps; when recording, they come
// from SCRIPT, so a recording is frame-exact and repeatable.
import { Mat, mul, tr, sc, str, seg, smooth, inOut, outCubic, wobble, lerp, clamp } from './geom';
import { KINDS, legStand, lerpPose, drawLeg, LegPose } from './rigs';
import { DIRS, DEFAULT_CFG, Cfg, frame, splashRoot, legWink, phaseOf, legWalk } from './timeline';

export const NEVER = 1e9;
export const LA = 1.6; // launch length: the welcome timeline (timeline.ts) starts here

/** Seconds after Continue: zoom into the dot, cover, then open a hole onto page 1. */
export const ZOOM = { z0: 0.1, z1: 0.6, cover0: 0.54, cover1: 0.6, iris0: 0.64, iris1: 1.12, page1: 0.72 };
const ENTER = 0.14; // later pages: the new page starts popping in this soon after the tap (low perceived latency)
const LEAVE = 0.18; // the old page pops out this fast
/** Hit stop: a tapped answer squashes and holds this long (3 frames), then springs. */
export const HIT = 0.05;

// ------------------------------------------------------------------ marks

export type Marks = {
  cont: number; // welcome Continue tapped
  page: number; // 0 welcome, 1 about you, 2 your running, 3 setup
  pageFrom: number;
  pageAt: number;
  focus: number; // name field focused / blurred
  blur: number;
  typeAt: number[]; // keystroke times (the mascot nods)
  goalOn: number[]; goalAt: number[]; // one entry per GOALS item: pick as many as you like
  dayOn: number[]; dayAt: number[]; // Monday-first, 7 entries
  ns: number; nsPrev: number; nsAt: number; // index into LEVELS (sets nonstopMin)
  pace: number; pacePrev: number; paceAt: number; // index into PACE (sets easyMile), -1 none
  paceUser: number; // 1 once the runner picks a mile time themselves (then a level change keeps it)
  react: number; // last pick: the mascot hops
  pressId: string; press: number; // last button press (squish)
  nudge: number; nudgeWhat: number; // Next tapped too early: 1 days, 2 level, 3 goal, 4 day cap
  hint: number; // days hint: 0 default, 1 one more, 2 at least two, 3 five max
};

export const START: Marks = {
  cont: NEVER, page: 0, pageFrom: 0, pageAt: 0, focus: NEVER, blur: NEVER, typeAt: [],
  goalOn: [0, 0, 0], goalAt: [0, 0, 0], dayOn: [0, 0, 0, 0, 0, 0, 0], dayAt: [0, 0, 0, 0, 0, 0, 0],
  ns: -1, nsPrev: -1, nsAt: 0, pace: -1, pacePrev: -1, paceAt: 0, paceUser: 0, react: NEVER, pressId: '', press: NEVER,
  nudge: NEVER, nudgeWhat: 0, hint: 0,
};

// ------------------------------------------------------------------ the questions (same data the app saves)

/** Goal ids and words from src/core/planner.ts GOAL_INFO (GOAL_ORDER order). `word` names it in a mix on the setup chip. */
export const GOALS = [
  { id: 'faster', title: 'Get faster', sub: 'quicker runs', word: 'Faster' },
  { id: 'longer', title: 'Go longer', sub: 'longer runs', word: 'Longer' },
  { id: 'consistent', title: 'Run consistently', sub: 'make it a habit', word: 'Habit' },
];
export const DAYS = [
  { label: 'M', name: 'Mon', v: 1 }, { label: 'T', name: 'Tue', v: 2 }, { label: 'W', name: 'Wed', v: 3 },
  { label: 'T', name: 'Thu', v: 4 }, { label: 'F', name: 'Fri', v: 5 }, { label: 'S', name: 'Sat', v: 6 },
  { label: 'S', name: 'Sun', v: 0 },
];
/** "Which is most like you?" Things people remember doing, not guesses. Each sets Profile.nonstopMin. */
export const LEVELS = [
  { v: 5, label: 'Just starting out', short: 'Just starting' },
  { v: 10, label: 'I can jog about 10 minutes', short: '10 min nonstop' },
  { v: 20, label: 'I run 20 to 30 minutes sometimes', short: '20–30 min runs' },
  { v: 30, label: 'I run 30+ minutes most weeks', short: '30+ min runs' },
  { v: 45, label: 'I run 45+ minutes easily', short: '45+ min runs' },
];
/** From this level on, nothing is picked for you in the mile-time row: people who run 30+ minutes usually know it.
 *  Below it 'Not sure' is picked for you: a guess that is too fast would stick, because runs only make the 5K estimate faster. */
export const PACE_FROM = 3;
/** Profile.easyMile. The row shows for every level once one is picked. */
export const PACE = [
  { v: 'unsure', label: 'Not sure', w: 82 },
  { v: 'under8', label: 'under 8', w: 72 },
  { v: '8to10', label: '8–10', w: 58 },
  { v: '10to12', label: '10–12', w: 64 },
  { v: 'over12', label: '12+', w: 50 },
];

// ------------------------------------------------------------------ layout (402 x 874 design points)

export const L = {
  mascot: { x: 66, y: 196, s: 0.34 }, // small mascot on pages 1 and 2 (ground point, scale)
  setup: { x: 201, y: 600, s: 0.74 }, // mascot on the setup page
  goal: [
    { x: 112, y: 508, d: 138, ph: 0.0 },
    { x: 288, y: 534, d: 138, ph: 0.37 },
    { x: 176, y: 658, d: 138, ph: 0.71 },
  ],
  day: { y: 250, d: 42, x0: 50, dx: 50.33 },
  hintY: 282,
  qY: 328,
  level: { y0: 374, h: 48, gap: 8, x: 26, w: 350 },
  slotY: 664, // note line, or the mile-time row
  nameY: 232,
};
export const PACE_X = (() => {
  const gap = 6;
  const total = PACE.reduce((a, b) => a + b.w, 0) + gap * (PACE.length - 1);
  let x = 201 - total / 2;
  return PACE.map((p) => {
    const x0 = x;
    x += p.w + gap;
    return x0;
  });
})();

// ------------------------------------------------------------------ one reducer for taps (live and scripted)

/** An input event. Live taps and the recording script both go through apply(), in order, so what
 *  you see is always the result of the taps so far, in the order they happened (linearizable). */
export type Ev = { k: string; at: number; i?: number; id?: string; x?: number; y?: number };

function dayCount(M: Marks): number {
  'worklet';
  let c = 0;
  for (let i = 0; i < 7; i++) c += M.dayOn[i];
  return c;
}

export function canLeave(M: Marks): number {
  'worklet';
  // 0 = ok; else what is missing (same codes as nudgeWhat)
  if (M.page === 1) return M.goalOn[0] + M.goalOn[1] + M.goalOn[2] > 0 ? 0 : 3;
  if (M.page === 2) {
    if (dayCount(M) < 2) return 1;
    if (M.ns < 0) return 2;
  }
  return 0;
}

export function apply(M0: Marks, e: Ev): Marks {
  'worklet';
  const M: Marks = { ...M0, goalOn: M0.goalOn.slice(), goalAt: M0.goalAt.slice(), dayOn: M0.dayOn.slice(), dayAt: M0.dayAt.slice(), typeAt: M0.typeAt.slice() };
  const at = e.at;
  const i = e.i ?? 0;
  if (e.k === 'press') { M.pressId = e.id ?? ''; M.press = at; }
  else if (e.k === 'cont') {
    if (M.page === 0) { M.cont = at; M.page = 1; M.pageFrom = 0; M.pageAt = at; }
  } else if (e.k === 'focus') { M.focus = at; M.blur = NEVER; }
  else if (e.k === 'blur') { M.blur = at; }
  else if (e.k === 'type') { M.typeAt = [at]; }
  else if (e.k === 'goal') {
    M.goalOn[i] = M.goalOn[i] ? 0 : 1;
    M.goalAt[i] = at;
    if (M.goalOn[i]) M.react = at;
  } else if (e.k === 'day') {
    const c = dayCount(M);
    if (!M.dayOn[i] && c >= 5) {
      // a 6th day: not taken, say why (no silent dead end)
      M.nudge = at; M.nudgeWhat = 4; M.hint = 3;
    } else {
      M.dayOn[i] = M.dayOn[i] ? 0 : 1;
      M.dayAt[i] = at;
      if (M.dayOn[i]) M.react = at;
      const n = dayCount(M);
      M.hint = n === 1 ? 1 : 0;
    }
  } else if (e.k === 'level') {
    if (M.ns !== i) {
      M.nsPrev = M.ns; M.ns = i; M.nsAt = at; M.react = at;
      // until the runner picks a mile time, 'Not sure' is picked for newer runners and nothing for the rest
      const want = i < PACE_FROM ? 0 : -1;
      if (!M.paceUser && M.pace !== want) { M.pace = want; M.pacePrev = -1; M.paceAt = at - 10; }
    }
  } else if (e.k === 'pace') {
    M.paceUser = 1;
    if (M.pace !== i) { M.pacePrev = M.pace; M.pace = i; M.paceAt = at; M.react = at; }
  } else if (e.k === 'next') {
    if (at - M.pageAt < 0.25 || M.page < 1 || M.page > 2) return M; // no double advance
    const miss = canLeave(M);
    if (miss) {
      M.nudge = at; M.nudgeWhat = miss;
      if (miss === 1) M.hint = dayCount(M) === 1 ? 1 : 2;
    } else { M.pageFrom = M.page; M.page = M.page + 1; M.pageAt = at; M.nudgeWhat = 0; }
  } else if (e.k === 'back') {
    if (M.page === 2 && at - M.pageAt > 0.15) { M.pageFrom = 2; M.page = 1; M.pageAt = at; M.nudgeWhat = 0; }
  }
  return M;
}

// ------------------------------------------------------------------ motion helpers

/** Damped spring from 0 to 1 (f in Hz, z damping ratio). */
export function spring(tau: number, f: number, z: number): number {
  'worklet';
  if (tau <= 0) return 0;
  // settle exactly on 1, so things at rest are never a hair off scale 1 (text stays pixel sharp)
  if (Math.exp(-z * 2 * Math.PI * f * tau) < 0.001) return 1;
  const w = 2 * Math.PI * f;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * tau) * (Math.cos(wd * tau) + ((z * w) / wd) * Math.sin(wd * tau));
}

function inBack(k: number): number {
  'worklet';
  const s = 1.9;
  return (s + 1) * k * k * k - s * k * k;
}

export function bump(tau: number, d: number): number {
  'worklet';
  return tau <= 0 || tau >= d ? 0 : Math.sin((Math.PI * tau) / d);
}

/** When page q's elements start popping in. */
function enterAt(M: Marks, q: number, rm: boolean): number {
  'worklet';
  if (q === 1 && M.pageFrom === 0) return M.cont + (rm ? 0.25 : ZOOM.page1); // Reduce Motion: no zoom, so no wait
  return M.pageAt + ENTER;
}

/** 0..1 (with overshoot) presence of an element on page q, popping in after `dl` seconds. */
export function appear(t: number, M: Marks, q: number, dl: number, rm: boolean): number {
  'worklet';
  if (M.page === q) {
    const tau = t - enterAt(M, q, rm) - dl;
    return rm ? smooth(seg(tau, 0, 0.22)) : spring(tau, 2.4, 0.52);
  }
  if (M.pageFrom === q) {
    const tau = t - M.pageAt - dl * 0.25;
    return 1 - (rm ? smooth(seg(tau, 0, LEAVE)) : inBack(seg(tau, 0, LEAVE)));
  }
  return 0;
}

/** Selected amount (0..1) of item i in a single-choice group. Jumps halfway on the first frame, so a tap shows at once. */
export function selAmt(t: number, cur: number, prev: number, at: number, i: number): number {
  'worklet';
  const tau = t - at;
  const k = tau < 0 ? 0 : 0.55 + 0.45 * smooth(seg(tau, 0, 0.1));
  if (cur === i) return k;
  if (prev === i) return 1 - k;
  return 0;
}

/** Scale for a tapped answer: squash on the first frame, hold (hit stop), then spring up to `big`. */
export function boing(t: number, at: number, on: boolean, rm: boolean, big: number): number {
  'worklet';
  if (rm) return 1;
  const tau = t - at;
  if (tau < 0) return on ? 1 : big;
  if (!on) return 1 + (big - 1) * (1 - smooth(seg(tau, 0, 0.18)));
  if (tau < HIT) return 0.92;
  return 0.92 + (big - 0.92) * spring(tau - HIT, 3.4, 0.36);
}

/** Impact frame: a ring that shows at full strength for 2 frames right after the hit stop, then spreads and fades.
 *  Returns [opacity, grow 0..1]. */
export function impact(t: number, at: number, rm: boolean, lite: number): number[] {
  'worklet';
  const tau = t - at - HIT;
  if (rm || lite > 0 || tau < 0 || tau > 0.32) return [0, 0];
  const o = tau < 0.034 ? 1 : 1 - smooth(seg(tau, 0.034, 0.32));
  return [o * 0.9, 1 - Math.pow(1 - seg(tau, 0, 0.32), 3)];
}

/** Sideways shake for whatever is missing when Next is tapped too early. */
export function shake(t: number, M: Marks, what: number, rm: boolean): number {
  'worklet';
  if (M.nudgeWhat !== what) return 0;
  const tau = t - M.nudge;
  if (tau < 0 || tau > 0.42) return 0;
  return (rm ? 0 : 7) * Math.sin(2 * Math.PI * 9 * tau) * (1 - tau / 0.42);
}

/** A slow float so the bubbles never sit dead still (off with Reduce Motion or on a slow phone). */
export function float(t: number, ph: number, rm: boolean, lite: number): number[] {
  'worklet';
  if (rm || lite > 0) return [0, 0];
  const a = 2 * Math.PI * (t / 3.4 + ph);
  return [1.6 * Math.cos(a * 0.77 + ph * 4), 3.2 * Math.sin(a)];
}

// ------------------------------------------------------------------ the character

/** Setup page beats (optimistic: the plan is built locally, so nothing waits on a server). */
export const SETUP = { chips: 0.25, catch0: 0.78, gap: 0.16, walk: 1.5, title: 0.95, btn: 1.2 };

const D = DIRS[0];
const K = KINDS.dot;

/** Launch: blank, then the small dot pops in, waves, and the camera pushes in to the welcome's frame 0. */
function launchPaths(t: number, rm: boolean): { d: string[]; k: number; o: number } {
  'worklet';
  const sp = splashRoot(D); // [x, y, s]: welcome frame 0 placement (feet point and scale)
  const cx = 201;
  const cy = 437;
  const A0 = 0.36;
  let a = 1;
  let o = 1;
  let sx = 1;
  let sy = 1;
  let P: LegPose = legStand(K);
  P.Rb = 0; // front shoe untied, as in the welcome's frame 0
  if (rm) {
    o = smooth(seg(t, 0.1, 0.5));
  } else {
    const pop = spring(t - 0.12, 2.0, 0.42);
    const zk = inOut(seg(t, 1.0, LA));
    a = lerp(A0 * pop, 1, zk) * (1 - 0.05 * bump(t - 0.94, 0.16));
    o = pop > 0 ? 1 : 0;
    const w = wobble(seg(t, 0.12, 0.9), 1.6);
    sy = 1 + 0.16 * w;
    sx = 1 - 0.12 * w;
    // wave and wink while small
    const kw = smooth(seg(t, 0.55, 0.68)) * (1 - smooth(seg(t, 0.86, 0.98)));
    if (kw > 0) {
      P = lerpPose(P, legWink(K), kw);
      P.Rb = 0;
      if (t > 0.6 && t < 0.92) {
        P.face = 1;
        P.pop = clamp((t - 0.6) / 0.1, 0, 1);
      }
    }
  }
  const S = sp[2];
  const feet: Mat = mul(tr(sp[0], sp[1]), mul(sc(sx, sy), tr(-sp[0], -sp[1])));
  const cam: Mat = mul(tr(cx, cy), mul(sc(a, a), tr(-cx, -cy)));
  const root = mul(cam, mul(feet, mul(tr(sp[0], sp[1]), sc(S, S))));
  const paths = drawLeg(K, P, root);
  const out: string[] = [];
  for (let i = 0; i < paths.length; i++) out.push(str(paths[i]));
  return { d: out, k: S * a, o };
}

/** The small mascot on the question pages and the setup page. */
function mascotPaths(t: number, M: Marks, rm: boolean): { d: string[]; k: number; o: number; fade: number } {
  'worklet';
  // where: small top-left on pages 1-2, bigger in the middle on setup
  let x = L.mascot.x;
  let y = L.mascot.y;
  let s = L.mascot.s;
  let hopY = 0;
  if (M.page === 3) {
    const k = rm ? (t >= M.pageAt + 0.3 ? 1 : 0) : inOut(seg(t, M.pageAt + 0.05, M.pageAt + 0.7));
    x = lerp(L.mascot.x, L.setup.x, k);
    y = lerp(L.mascot.y, L.setup.y, k);
    s = lerp(L.mascot.s, L.setup.s, k);
    if (!rm) hopY -= 120 * Math.sin(Math.PI * k);
  }
  // pops in with page 1, stays after that
  const a0 = M.page >= 1 && M.pageFrom === 0 ? appear(t, M, 1, 0.12, rm) : M.page >= 1 ? 1 : 0;
  const a = rm ? (a0 > 0.001 ? 1 : 0) : a0; // Reduce Motion: fades in (see fade below), never grows
  let P: LegPose = legStand(K);
  // breathing
  const br = rm ? 0 : Math.sin((2 * Math.PI * t) / 2.4);
  P.sx = 1 + 0.018 * br;
  P.sy = 1 - 0.018 * br;
  // looking up while you type your name
  const typing = t >= M.focus && t < M.blur && M.page === 1;
  if (typing) P.face = 2;
  // keystrokes: a tiny nod each
  let last = -NEVER;
  for (let i = 0; i < M.typeAt.length; i++) if (M.typeAt[i] <= t && M.typeAt[i] > last) last = M.typeAt[i];
  if (!rm) hopY -= 5 * bump(t - last, 0.16);
  // Next tapped too early: looks at you and shakes no
  const nz = t - M.nudge;
  if (nz >= 0 && nz < 0.6 && M.nudgeWhat > 0) {
    P.face = 2;
    if (!rm) P.rot = 6 * Math.sin(2 * Math.PI * 4 * nz) * (1 - nz / 0.6);
  }
  // a pick: hop, wave, wink (starts after the hit stop)
  const r = t - M.react - HIT;
  if (r >= 0 && r < 0.9) {
    if (!rm) hopY -= 22 * Math.sin(Math.PI * seg(r, 0, 0.32));
    const kw = smooth(seg(r, 0.0, 0.12)) * (1 - smooth(seg(r, 0.62, 0.86)));
    P = lerpPose(P, legWink(K), kw);
    if (r > 0.06 && r < 0.72) {
      P.face = 1;
      P.pop = clamp((r - 0.06) / 0.1, 0, 1);
    }
  }
  const land = rm ? 0 : wobble(seg(r, 0.3, 0.75), 1.5) * 0.08;
  // setup: catches the three answers (squash on each), then a happy walk in place
  if (M.page === 3) {
    const t3 = t - M.pageAt;
    let q = 0;
    for (let i = 0; i < 3; i++) q += wobble(seg(t3, SETUP.catch0 + i * SETUP.gap, SETUP.catch0 + i * SETUP.gap + 0.45), 1.4) * 0.1;
    if (!rm && t3 > SETUP.walk) {
      const amp = smooth(seg(t3, SETUP.walk, SETUP.walk + 0.5));
      P = legWalk(K, D, phaseOf(t3, SETUP.walk, DEFAULT_CFG.T), amp, DEFAULT_CFG);
    }
    P.sx *= 1 + q;
    P.sy *= 1 - q;
  }
  const sq = land;
  const root = mul(tr(x, y + hopY * s), sc(s * a * (1 + sq), s * a * (1 - sq)));
  const paths = drawLeg(K, P, root);
  const out: string[] = [];
  for (let i = 0; i < paths.length; i++) out.push(str(paths[i]));
  return { d: out, k: s * a, o: a > 0.001 ? 1 : 0, fade: rm ? clamp(a0, 0, 1) : 1 };
}


/** Camera push into the dot's body after Continue (screen-space matrix for frame()). */
export function zoomMat(t: number, M: Marks): Mat | undefined {
  'worklet';
  const u = seg(t, M.cont + ZOOM.z0, M.cont + ZOOM.z1);
  if (u <= 0) return undefined;
  const Z = Math.exp(Math.log(40) * u * u * u);
  const fx = 201;
  const fy = 438;
  return mul(tr(fx, fy), mul(sc(Z, Z), tr(-fx, -fy)));
}

export type Char = { d: string[]; k: number; o: number; ui: number; ground: number; hop: number; fade?: number };

/** Every frame's character and welcome-scene state. */
export function charFrame(t: number, M: Marks, cfg: Cfg): Char {
  'worklet';
  const rm = cfg.reduced > 0;
  const tw = Math.max(0, t - LA);
  if (t < LA && rm) {
    // Reduce Motion: no pop, no zoom; the dot fades in where the welcome has it
    const f = frame(0, 0, cfg);
    return { d: f.d, k: f.k, o: 1, ui: 0, ground: f.ground, hop: 0, fade: smooth(seg(t, 0.1, 0.5)) };
  }
  if (t < LA) {
    const f = frame(0, 0, cfg);
    const l = launchPaths(t, rm);
    return { d: l.d, k: l.k, o: l.o, ui: 0, ground: f.ground, hop: 0 };
  }
  if (t < M.cont + (rm ? 0.3 : ZOOM.cover1 + 0.02)) {
    const pre = rm ? undefined : zoomMat(t, M);
    const f = frame(0, tw, cfg, pre);
    const out = rm ? 1 - smooth(seg(t, M.cont, M.cont + 0.3)) : 1 - smooth(seg(t, M.cont, M.cont + 0.22));
    return { d: f.d, k: f.k, o: 1, ui: f.ui * out, ground: f.ground, hop: f.hop };
  }
  const m = mascotPaths(t, M, rm);
  return { d: m.d, k: m.k, o: m.o, ui: 0, ground: 0, hop: 0, fade: m.fade };
}

/** Black cover after the zoom and the growing hole that opens page 1 (radius, opacity). */
export function iris(t: number, M: Marks, rm: boolean): number[] {
  'worklet';
  if (rm) return [0, 0];
  const c = M.cont;
  const o = smooth(seg(t, c + ZOOM.cover0, c + ZOOM.cover1));
  const r = 1100 * Math.pow(outCubic(seg(t, c + ZOOM.iris0, c + ZOOM.iris1)), 1.4);
  if (r >= 1099) return [0, 0];
  return [r, o];
}

// ------------------------------------------------------------------ the recording scripts

/** Taps for the recordings (seconds from launch), as events for apply(). variant: main (the demo),
 *  beginner (stops after "Just starting out"), nudge (one day, then Next), fresh (page 2 untouched). */
function buildScript(variant: string) {
  const ev: Ev[] = [];
  const tap = (e: Ev, x: number, y: number) => ev.push({ ...e, x, y });
  const cont = 7.8;
  const p1 = cont + ZOOM.page1;
  tap({ k: 'press', at: cont - 0.08, id: 'cont' }, 201, 796);
  ev.push({ k: 'cont', at: cont });
  const focus = p1 + 1.0;
  tap({ k: 'focus', at: focus }, 160, L.nameY + 32);
  const name = 'Maya';
  const typed: number[] = [];
  for (let i = 0; i < name.length; i++) {
    typed.push(focus + 0.45 + i * 0.17);
    ev.push({ k: 'type', at: typed[i] });
  }
  const blur = typed[typed.length - 1] + 0.45;
  ev.push({ k: 'blur', at: blur });
  const goalAt = blur + 0.75;
  tap({ k: 'goal', at: goalAt, i: 1 }, L.goal[1].x, L.goal[1].y);
  const next1 = goalAt + 1.2;
  tap({ k: 'press', at: next1 - 0.08, id: 'next' }, 201, 796);
  ev.push({ k: 'next', at: next1 });
  const p2 = next1 + ENTER;
  const levelY = (i: number) => L.level.y0 + i * (L.level.h + L.level.gap) + L.level.h / 2;
  let end = p2 + 2.2;
  if (variant === 'nudge') {
    tap({ k: 'day', at: p2 + 0.8, i: 1 }, L.day.x0 + L.day.dx, L.day.y);
    tap({ k: 'press', at: p2 + 1.5, id: 'next' }, 201, 796);
    ev.push({ k: 'next', at: p2 + 1.58 });
    end = p2 + 1.85;
  } else if (variant !== 'fresh') {
    [1, 3, 5].forEach((di, n) => tap({ k: 'day', at: p2 + 0.8 + n * 0.3, i: di }, L.day.x0 + di * L.day.dx, L.day.y));
    const lvl = variant === 'beginner' ? 0 : 3;
    const levelAt = p2 + 1.85;
    tap({ k: 'level', at: levelAt, i: lvl }, 150, levelY(lvl));
    end = levelAt + 0.9;
    if (variant === 'main') {
      const paceAt = levelAt + 0.95;
      tap({ k: 'pace', at: paceAt, i: 2 }, PACE_X[2] + PACE[2].w / 2, L.slotY + 44);
      const next2 = paceAt + 0.85;
      tap({ k: 'press', at: next2 - 0.08, id: 'next' }, 201, 796);
      ev.push({ k: 'next', at: next2 });
      end = next2 + 2.6;
    }
  }
  ev.sort((a, b) => a.at - b.at);
  const touches = ev.filter((e) => e.x !== undefined).map((e) => ({ at: e.at - 0.04, x: e.x as number, y: e.y as number }));
  return { ev, name, typed, touches, end, p2 };
}

export const SCRIPTS: Record<string, ReturnType<typeof buildScript>> = {
  main: buildScript('main'),
  beginner: buildScript('beginner'),
  nudge: buildScript('nudge'),
  fresh: buildScript('fresh'),
};

/** Marks at script time t: replay every event up to t through the same reducer as live taps. */
export function marksAt(t: number, ev: Ev[]): Marks {
  'worklet';
  let M: Marks = START;
  for (let i = 0; i < ev.length; i++) {
    if (ev[i].at > t) break;
    M = apply(M, ev[i]);
  }
  return M;
}
