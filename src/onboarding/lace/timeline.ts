// One shared timeline for all five characters, and the per-body walk cycles.
// frame(dir, t, cfg) is a pure function of time: the same t always gives the same picture,
// which is what makes the loop seamless and the recordings frame-exact.
import {
  Mat, mul, tr, sc, str, seg, smooth, inOut, outBack, wobble, lerp, fract, clamp, rotPt, Path,
} from './geom';
import {
  KINDS, legStand, lerpPose, drawLeg, LegPose, snkStand, drawSnk, SnkPose, bunStand, drawBun, BunPose,
} from './rigs';

/** Beats, in seconds from the first frame (which matches the splash). */
export const TL = {
  arr0: 0.3, arr1: 0.95,     // splash hold, then the character settles into the scene
  ui0: 0.45, ui1: 1.0,       // text, dots, button and scene fade in (no movement)
  wk0: 1.05, wk1: 1.75,      // wink
  ti0: 1.8, ti1: 3.15,       // tie
  w0: 3.15, ramp: 0.5,       // walk starts, eases in over the first half step
};

export type Cfg = {
  T: number;       // seconds per walk cycle (two steps)
  B: number;       // bob multiplier (1 = default)
  held: number;    // 0 = smooth; else poses held and updated `held` times a second
  reduced: number; // 1 = Reduce Motion: no travel, no walk, one wink
  walkOnly: number; // 1 = skip the intro (experiments)
};

export const DEFAULT_CFG: Cfg = { T: 1.0, B: 1.4, held: 0, reduced: 0, walkOnly: 0 }; // picked in evidence/01-cadence-bob

const BETA = 0.58; // share of the cycle a foot is planted

// ------------------------------------------------------------------ directions

export type Dir = {
  slug: string; kind: string; X: number; Y: number; S: number; bg: string; splashW: number;
  title: string; line: string; align: string; travel: number; stride: number; lift: number; bob: number;
  side?: number; // side-view walk: hips and feet near the middle, legs pass each other
};

export const DIRS: Dir[] = [
  { slug: '01-dot', kind: 'dot', X: 201, Y: 617, S: 1.0, bg: '#FFFFFF', splashW: 0, travel: 1, stride: 24, lift: 15, bob: 7,
    title: 'Runners live about 3 years longer.', line: 'Lace builds you a plan that fits your week.', align: 'left' },
  { slug: '02-bean', kind: 'bean', X: 176, Y: 628.8, S: 0.8, bg: '#FFFFFF', splashW: 0, travel: 0, stride: 0, lift: 20, bob: 7,
    title: 'Start with your laces', line: 'Tying them is the hard part. The rest is one easy run at a time.', align: 'left' },
  { slug: '03-sneaker', kind: 'sneaker', X: 200, Y: 640, S: 1.22, bg: '#F2F2F4', splashW: 0, travel: 0, stride: 0, lift: 11, bob: 0,
    title: 'Your shoes are ready', line: 'Take them somewhere nice. A slow lap around the block counts.', align: 'left' },
  { slug: '04-heart', kind: 'heart', X: 262, Y: 686.75, S: 1.04, bg: '#FFFFFF', splashW: 0, travel: 1, stride: 24, lift: 15, bob: 7,
    title: 'Five minutes is a run', line: 'Just 5 to 10 minutes of running a day is linked to a 45% lower risk of dying from heart disease.', align: 'left' },
  { slug: '05-bow', kind: 'bunny', X: 201, Y: 672, S: 1.06, bg: '#FFFFFF', splashW: 0, travel: 0, stride: 0, lift: 15, bob: 7,
    title: 'Tie a bow, then go', line: 'That’s the whole warm-up. Short and easy is a fine place to start.', align: 'center' },
];

/** Neutral-pose bounding boxes in local units [x0, y0, x1, y1] (stroke included); filled by bbox.ts at build time. */
export const BOX: Record<string, number[]> = {
  dot: [-119, -212, 119, 0],
  bean: [-87.5, -234.5, 87.5, 0],
  sneaker: [-102.3, -191.3, 112.2, 0],
  heart: [-119, -195, 119, 0],
  bunny: [-84, -276.6, 125.5, 2.5],
};

/** Splash image size relative to the scene size. */
const SPLASH_K = 0.82;
export const SPLASH_CX = 201;
export const SPLASH_CY = 437;

export function splashRoot(d: Dir): number[] {
  'worklet';
  const b = BOX[d.kind];
  const s = d.S * SPLASH_K;
  const cx = (b[0] + b[2]) / 2;
  const cy = (b[1] + b[3]) / 2;
  return [SPLASH_CX - s * cx, SPLASH_CY - s * cy, s];
}

// ------------------------------------------------------------------ shared helpers

/** Step phase helpers: bob is 0 at the low point (just after contact) and -1 at the top. */
function bobShape(s: number): number {
  'worklet';
  return -(0.5 - 0.5 * Math.cos(2 * Math.PI * (s - 0.12)));
}

function lowness(s: number): number {
  'worklet';
  const c = Math.cos(2 * Math.PI * (s - 0.12));
  return c > 0 ? Math.pow(c, 4) : 0;
}

/** Ground travelled (local units) since the walk began, with the ease-in ramp integrated exactly. */
export function groundDist(t: number, d: Dir, cfg: Cfg): number {
  'worklet';
  if (!d.travel || cfg.reduced) return 0;
  const w0 = cfg.walkOnly ? 0 : TL.w0;
  const R = cfg.walkOnly ? 0.0001 : TL.ramp;
  const v = d.stride / (BETA * cfg.T);
  const u = t - w0;
  if (u <= 0) return 0;
  if (u < R) {
    const k = u / R;
    return v * R * (k * k * k - (k * k * k * k) / 2);
  }
  return v * (R / 2 + (u - R));
}

/** Walk phase 0..1, snapped to a fixed grid so t and t + one cycle give bit-identical poses. */
export function phaseOf(t: number, w0: number, T: number): number {
  'worklet';
  const p = Math.round(fract((t - w0) / T) * 1e6) / 1e6;
  return p >= 1 ? 0 : p;
}

function hermite(x0: number, x1: number, m0: number, m1: number, u: number): number {
  'worklet';
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * x0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * x1 + (u3 - u2) * m1;
}

/** Shoe roll: how far the ankle moves when the shoe rotates about its heel (r < 0) or toe (r > 0). */
function rollDev(r: number, ss: number): number[] {
  'worklet';
  const px = r < 0 ? -18 * ss : 34 * ss;
  const py = 22 * ss;
  const a = (r * Math.PI) / 180;
  return [px - (px * Math.cos(a) - py * Math.sin(a)), py - (px * Math.sin(a) + py * Math.cos(a))];
}

/** One foot of the legged walk. ph = this foot's phase. Returns [x offset, y offset, rotation]. */
function legFoot(ph: number, S: number, H: number, travel: number, ss: number, amp: number): number[] {
  'worklet';
  if (ph < BETA) {
    const u = ph / BETA;
    const x = travel ? S / 2 - S * u : 0;
    const r = travel
      ? (-10 * (1 - smooth(seg(u, 0, 0.22))) + 20 * smooth(seg(u, 0.74, 1))) * amp
      : 0;
    const dv = rollDev(r, ss);
    return [x * amp + dv[0], dv[1], r];
  }
  const u = (ph - BETA) / (1 - BETA);
  const m = travel ? -S * (1 - BETA) / BETA * 0.6 : 0;
  const x = travel ? hermite(-S / 2, S / 2, m, m, u) : 0;
  const lift = H * Math.pow(Math.sin(Math.PI * u), 0.9);
  if (!travel) {
    const r = 10 * Math.sin(Math.PI * u) * amp;
    return [0, -lift * amp, r];
  }
  const r = lerp(20, -10, smooth(u)) * amp;
  const d0 = rollDev(20 * amp, ss);
  const d1 = rollDev(-10 * amp, ss);
  const k = smooth(u);
  return [x * amp + lerp(d0[0], d1[0], k), -lift * amp + lerp(d0[1], d1[1], k), r];
}

// ------------------------------------------------------------------ legged: dot, bean, heart

export function legWalk(K: any, d: Dir, ph: number, amp: number, cfg: Cfg): LegPose {
  'worklet';
  const P = legStand(K);
  P.Lf = 1;
  const s = fract(ph * 2);
  const B = d.bob * cfg.B;
  P.by = K.by + B * bobShape(s) * amp;
  const q = 0.035 * lowness(s) * amp * cfg.B;
  P.sx = 1 + q;
  P.sy = 1 - q + 0.012 * amp * cfg.B * (1 - lowness(s));
  if (K.code === 2) {
    const beat = Math.exp(-Math.pow((s - 0.06) / 0.07, 2)) * amp;
    P.sx += 0.045 * beat;
    P.sy += 0.03 * beat;
  }
  const sw = Math.sin(2 * Math.PI * (ph + 0.04));
  P.rot = (3 * K.lean - 3 * sw) * amp;
  P.bx = -2.5 * sw * amp;
  P.fox = 0.06 * amp;
  P.foy = 0.012 * Math.sin(2 * Math.PI * (s - 0.3)) * amp;
  const A = (26 * Math.PI) / 180 * amp;
  const swing = Math.cos(2 * Math.PI * ph);
  const rotv = (x: number, y: number, a: number) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const aR = rotv(22, 20, -A * swing);
  const aL = rotv(-22, 20, A * swing);
  P.aRx = aR[0]; P.aRy = aR[1]; P.aLx = aL[0]; P.aLy = aL[1];
  const ss = K.shoe;
  if (d.side) {
    // side view: both hips near the middle, the near (right) leg passes in front of the far one
    P.hLx = lerp(-K.hip * 0.9, -d.side, amp);
    P.hRx = lerp(K.hip * 0.9, d.side, amp);
    P.Lx = lerp(-K.hip - 2, -6, amp);
    P.Rx = lerp(K.hip + 2, 6, amp);
  }
  const fL = legFoot(ph, d.stride, d.lift, d.travel, ss, amp);
  const fR = legFoot(fract(ph + 0.5), d.stride, d.lift, d.travel, ss, amp);
  P.Lx += fL[0]; P.Ly += fL[1]; P.Lr = fL[2];
  P.Rx += fR[0]; P.Ry += fR[1]; P.Rr = fR[2];
  P.Lw = 12 * Math.sin(2 * Math.PI * (ph - 0.12)) * amp;
  P.Rw = 12 * Math.sin(2 * Math.PI * (ph + 0.38)) * amp;
  return P;
}

export function legWink(K: any): LegPose {
  'worklet';
  const P = legStand(K);
  P.rot = -5;
  P.aRx = 25; P.aRy = -24;
  P.Rb = 0;
  return P;
}

export function legTie(K: any, pull: number): LegPose {
  'worklet';
  const P = legStand(K);
  const w = K.w;
  const h = K.h;
  const ss = K.shoe;
  const a = -22 * ss - K.line / 2;
  P.by = K.by * 0.42 - K.line / 2; // a crouch: legs still show
  P.rot = K.tierot;
  P.sx = 1.03; P.sy = 0.95;
  P.fox = 0.13; P.foy = 0.05;
  P.Lx = -(w * 0.275 + 8); P.Ly = a;
  P.Rx = w / 2 + K.sit; P.Ry = -33 * ss - K.line / 2; P.Rr = -35; P.Rb = 0;
  P.hRx = w * 0.3; P.hRy = -h * 0.17;
  P.aLx = -22; P.aLy = 18;
  // right hand: from the knot up to where lib.py holds the lace
  const kp = rotPt(15 * ss, -2 * ss, -35, 0, 0);
  const kx = kp[0] + P.Rx;
  const ky = kp[1] + P.Ry;
  const s0 = rotPt(w / 2 - K.armin, P.by - h * K.army, P.rot, 0, P.by);
  const hx = Math.max(s0[0] + 22, kx + 4);
  const hy = Math.min(s0[1] - 16, ky - 44);
  const gx = lerp(kx + 6, hx, pull);
  const gy = lerp(ky - 10, hy, pull);
  P.aRx = gx - s0[0]; P.aRy = gy - s0[1];
  return P;
}

function legFrame(d: Dir, t: number, cfg: Cfg): { P: LegPose; land: number } {
  'worklet';
  const K = KINDS[d.kind];
  const stand = legStand(K);
  stand.Rb = 0; // the front shoe starts untied
  let P: LegPose = stand;
  if (cfg.reduced) {
    const fin = legStand(K);
    const wk = legWink(K);
    wk.Rb = 1; wk.rot = 0; wk.aRx = 22; wk.aRy = 20;
    const on = t > 1.1 && t < 1.55 ? 1 : 0;
    P = on ? wk : fin;
    P.face = on ? 1 : 0;
    P.pop = 1;
    return { P, land: 0 };
  }
  if (cfg.walkOnly) {
    return { P: legWalk(K, d, phaseOf(t, 0, cfg.T), 1, cfg), land: 0 };
  }
  // wink
  const kw = smooth(seg(t, TL.wk0, TL.wk0 + 0.16)) * (1 - smooth(seg(t, TL.wk1 - 0.22, TL.wk1)));
  if (kw > 0) {
    P = lerpPose(stand, legWink(K), kw);
    if (t > TL.wk0 + 0.07 && t < TL.wk1 - 0.12) {
      P.face = 1;
      P.pop = outBack(seg(t, TL.wk0 + 0.07, TL.wk0 + 0.19), 2.2);
    }
  }
  // tie: crouch, pull, pop, stand
  const t0 = TL.ti0;
  if (t >= t0 && t < TL.w0) {
    const crouch = inOut(seg(t, t0, t0 + 0.3));
    const pull = smooth(seg(t, t0 + 0.28, t0 + 0.68));
    const popT = t0 + 0.8;
    const up = inOut(seg(t, t0 + 1.0, TL.w0));
    const tie = legTie(K, pull);
    P = lerpPose(stand, tie, crouch);
    if (t < popT) {
      P.face = crouch > 0.5 ? 2 : 0;
      P.str = crouch > 0.6 ? 1 : 0;
      P.lw = Math.sin((t - t0) * 18) * (1 - pull * 0.6);
    } else {
      const b = outBack(seg(t, popT, popT + 0.2), 2.4);
      const tied = legTie(K, 1);
      tied.Rb = b;
      tied.face = 0;
      // a little hop of joy as the bow pops
      tied.by -= 6 * Math.sin(Math.PI * seg(t, popT, popT + 0.22));
      tied.aRx = 22; tied.aRy = -20;
      const settle = smooth(seg(t, popT, popT + 0.18));
      const pulled = lerpPose(legTie(K, 1), tied, settle);
      pulled.Rb = b;
      pulled.face = 0;
      const fin = legStand(K);
      P = lerpPose(pulled, fin, up);
      // the left foot turns to face the way it will walk: a quick 5-frame turn while lifted
      const tk = seg(t, TL.w0 - 0.16, TL.w0 - 0.08);
      P.Lf = tk <= 0 ? -1 : tk >= 1 ? 1 : (tk < 0.5 ? -1 : 1) * Math.max(0.12, Math.abs(Math.cos(Math.PI * tk)));
      P.Ly -= 7 * Math.sin(Math.PI * seg(t, TL.w0 - 0.22, TL.w0 - 0.02));
      P.Rb = b;
      P.face = 0;
    }
  }
  if (t >= TL.w0) {
    const amp = smooth(seg(t, TL.w0, TL.w0 + TL.ramp));
    P = legWalk(K, d, phaseOf(t, TL.w0, cfg.T), amp, cfg);
  }
  const land = wobble(seg(t, TL.arr1 - 0.04, TL.arr1 + 0.4), 1.5);
  return { P, land };
}

// ------------------------------------------------------------------ sneaker

function snkWalk(d: Dir, ph: number, amp: number): SnkPose {
  'worklet';
  const P = snkStand();
  const s = fract(ph * 2);
  const HEEL = -82; // ends of the flat sole, so the shoe rolls on its own corners
  const TOE = 80;
  let r = 0;
  let x = 0;
  let y = 0;
  let q = 0;
  const RB = -6 * amp;
  const RF = 9 * amp;
  const off = (deg: number, px: number) => {
    const a = (deg * Math.PI) / 180;
    return [px - px * Math.cos(a), -px * Math.sin(a)];
  };
  if (s < 0.14) {
    const u = s / 0.14;
    r = lerp(RB, 0, smooth(u));
    const o = off(r, HEEL);
    x = o[0]; y = o[1];
  } else if (s < 0.42) {
    r = 0;
  } else if (s < 0.7) {
    r = lerp(0, RF, smooth((s - 0.42) / 0.28));
    const o = off(r, TOE);
    x = o[0]; y = o[1];
  } else {
    const u = (s - 0.7) / 0.3;
    r = lerp(RF, RB, smooth(u));
    const o1 = off(RF, TOE);
    const o2 = off(RB, HEEL);
    const k = smooth(u);
    const oc = off(r, 0);
    x = lerp(o1[0], o2[0], k) + oc[0];
    y = lerp(o1[1], o2[1], k) + oc[1] - d.lift * Math.sin(Math.PI * u) * amp;
  }
  q = 0.06 * Math.exp(-Math.pow((s - 0.09) / 0.07, 2)) * amp;
  P.x = x; P.y = y; P.rot = r; P.px = 0; P.py = 0;
  // squash is vertical only: a wider sole would slide its planted corners
  P.sx = 1; P.sy = 1 - q * 1.2;
  const fl = Math.sin(2 * Math.PI * (s - 0.22));
  P.a1 = -8 + 12 * fl * amp + 6 * Math.sin(2 * Math.PI * ph) * amp;
  P.a2 = 60 - 12 * fl * amp + 6 * Math.sin(2 * Math.PI * ph) * amp;
  return P;
}

function snkFrame(d: Dir, t: number, cfg: Cfg): { P: SnkPose; land: number; hop: number } {
  'worklet';
  const stand = snkStand();
  stand.tie = 1;
  if (cfg.reduced) {
    const P = snkStand();
    if (t > 1.1 && t < 1.55) { P.face = 1; }
    return { P, land: 0, hop: 0 };
  }
  if (cfg.walkOnly) {
    const P = snkWalk(d, phaseOf(t, 0, cfg.T), 1);
    return { P, land: 0, hop: -P.y / d.lift };
  }
  let P: SnkPose = stand;
  // wink: rock back on the heel
  const kw = smooth(seg(t, TL.wk0, TL.wk0 + 0.16)) * (1 - smooth(seg(t, TL.wk1 - 0.22, TL.wk1)));
  if (kw > 0) {
    P = { ...stand };
    P.rot = -7 * kw; P.px = -80; P.py = 0;
    if (t > TL.wk0 + 0.07 && t < TL.wk1 - 0.12) {
      P.face = 1;
      P.pop = outBack(seg(t, TL.wk0 + 0.07, TL.wk0 + 0.19), 2.2);
    }
  }
  const t0 = TL.ti0;
  if (t >= t0 && t < TL.w0) {
    P = { ...stand };
    const popT = t0 + 0.8;
    if (t < popT) {
      P.face = 2;
      // the loose ends wave, faster and bigger, as if it is trying
      const k = seg(t, t0, popT);
      P.wv = Math.sin((t - t0) * 16) * (0.4 + 0.8 * k);
      P.rot = 3 * Math.sin((t - t0) * 8) * k; P.px = 0;
    } else {
      const b = seg(t, popT, popT + 0.22);
      P.tie = 1 - outBack(b, 1.6);
      P.face = 0;
      // a small hop as the bow snaps
      P.y = -10 * Math.sin(Math.PI * seg(t, popT, popT + 0.26));
      const sq = wobble(seg(t, popT + 0.24, popT + 0.6), 1.2) * 0.05;
      P.sx = 1 + sq; P.sy = 1 - sq;
    }
  }
  if (t >= TL.w0) {
    const amp = smooth(seg(t, TL.w0, TL.w0 + TL.ramp));
    P = snkWalk(d, phaseOf(t, TL.w0, cfg.T), amp);
    P.tie = 0;
  }
  const land = wobble(seg(t, TL.arr1 - 0.04, TL.arr1 + 0.4), 1.5);
  return { P, land, hop: clamp(-P.y / 12, 0, 1.5) };
}

// ------------------------------------------------------------------ bow bunny

function bunWalk(d: Dir, ph: number, amp: number, cfg: Cfg): BunPose {
  'worklet';
  const P = bunStand();
  const s = fract(ph * 2);
  const B = d.bob * cfg.B;
  P.hy = B * bobShape(s) * amp;
  const q = 0.03 * lowness(s) * amp * cfg.B;
  P.hsx = 1 + q; P.hsy = 1 - q;
  const sw = Math.sin(2 * Math.PI * (ph + 0.04));
  P.hx = -3.5 * sw * amp;
  P.hr = -4 * sw * amp;
  const lag = Math.sin(2 * Math.PI * (ph - 0.16));
  P.e1 = -19 + 7 * lag * amp;
  P.e2 = 19 + 7 * lag * amp;
  const st = Math.sin(2 * Math.PI * (s - 0.36));
  P.l1 = 96 * (1 + 0.035 * st * amp * cfg.B);
  P.l2 = 96 * (1 + 0.035 * st * amp * cfg.B);
  const foot = (fp: number) => {
    if (fp < BETA) return [0, 0];
    const u = (fp - BETA) / (1 - BETA);
    const k = Math.pow(Math.sin(Math.PI * u), 0.9);
    return [d.lift * k * amp, 16 * k * amp];
  };
  const fL = foot(ph);
  const fR = foot(fract(ph + 0.5));
  P.Ly -= fL[0]; P.La = -fL[1];
  P.Ry -= fR[0]; P.Ra = fR[1];
  return P;
}

function bunFrame(d: Dir, t: number, cfg: Cfg): { P: BunPose; land: number } {
  'worklet';
  const stand = bunStand();
  stand.tie = 1;
  if (cfg.reduced) {
    const P = bunStand();
    if (t > 1.1 && t < 1.55) { P.face = 1; P.hr = 0; }
    return { P, land: 0 };
  }
  if (cfg.walkOnly) return { P: bunWalk(d, phaseOf(t, 0, cfg.T), 1, cfg), land: 0 };
  let P: BunPose = { ...stand };
  // the loose lace end sways a little while it waits
  P.e1 = -19 + 2 * Math.sin(t * 3);
  const kw = smooth(seg(t, TL.wk0, TL.wk0 + 0.16)) * (1 - smooth(seg(t, TL.wk1 - 0.22, TL.wk1)));
  if (kw > 0) {
    P.hr = -5 * kw;
    P.e1 = -17;
    if (t > TL.wk0 + 0.07 && t < TL.wk1 - 0.12) {
      P.face = 1;
      P.pop = outBack(seg(t, TL.wk0 + 0.07, TL.wk0 + 0.19), 2.2);
    }
  }
  const t0 = TL.ti0;
  if (t >= t0 && t < TL.w0) {
    const look = smooth(seg(t, t0, t0 + 0.2));
    const popT = t0 + 0.8;
    P.hr = 4 * look;
    if (t < popT) {
      P.face = 2;
      P.fox = 10 * look; P.foy = -8 * look;
      // the lace end lifts and starts to curl
      P.tie = 1 - 0.35 * smooth(seg(t, t0 + 0.25, popT));
    } else {
      const b = seg(t, popT, popT + 0.24);
      P.tie = 0.65 * (1 - outBack(b, 1.8));
      P.face = 0;
      P.hy = -8 * Math.sin(Math.PI * seg(t, popT, popT + 0.24));
      P.hr = 4 * (1 - smooth(seg(t, popT, popT + 0.4)));
      const sq = wobble(seg(t, popT + 0.22, popT + 0.6), 1.2) * 0.05;
      P.hsx = 1 + sq; P.hsy = 1 - sq;
    }
  }
  if (t >= TL.w0) {
    const amp = smooth(seg(t, TL.w0, TL.w0 + TL.ramp));
    P = bunWalk(d, phaseOf(t, TL.w0, cfg.T), amp, cfg);
  }
  const land = wobble(seg(t, TL.arr1 - 0.04, TL.arr1 + 0.4), 1.5);
  return { P, land };
}

// ------------------------------------------------------------------ the frame

export type Frame = {
  d: string[];    // one path per character layer, screen coordinates (402 x 874 points)
  k: number;      // character scale, multiplies stroke widths
  ground: number; // ground travelled, screen points
  hop: number;    // 0..1 height for the shadow
  ui: number;     // opacity of text, dots, button and scene
  ghost: number;  // Reduce Motion: opacity of the still splash copy
  main: number;   // opacity of the live character
};

export function quantize(t: number, cfg: Cfg): number {
  'worklet';
  if (cfg.held > 0 && t >= (cfg.walkOnly ? 0 : TL.w0)) return Math.floor(t * cfg.held + 1e-6) / cfg.held;
  return t;
}

/** `pre` (optional) is an extra screen-space matrix applied last, e.g. a camera zoom. */
export function frame(di: number, t0: number, cfg: Cfg, pre?: Mat): Frame {
  'worklet';
  const d = DIRS[di];
  const t = quantize(t0, cfg);
  // placement: splash spot -> scene spot, with a small hop and a squash on landing
  const sp = splashRoot(d);
  let X = d.X;
  let Y = d.Y;
  let S = d.S;
  let ui = 1;
  let ghost = 0;
  let main = 1;
  if (cfg.reduced) {
    const k = smooth(seg(t, TL.arr0, TL.arr0 + 0.3));
    ghost = 1 - k; main = k; ui = k;
  } else if (!cfg.walkOnly) {
    const k = inOut(seg(t, TL.arr0, TL.arr1));
    X = lerp(sp[0], d.X, k);
    Y = lerp(sp[1], d.Y, k) - 26 * Math.sin(Math.PI * k);
    S = lerp(sp[2], d.S, k);
    ui = smooth(seg(t, TL.ui0, TL.ui1));
  }
  let land = 0;
  let hop = 0;
  let paths: Path[] = [];
  let root: Mat;
  const sqm = (q: number): Mat => (pre ? mul(pre, mul(tr(X, Y), sc(S * (1 + q), S * (1 - q)))) : mul(tr(X, Y), sc(S * (1 + q), S * (1 - q))));
  if (d.kind === 'sneaker') {
    const f = snkFrame(d, t, cfg);
    land = f.land * 0.08;
    hop = f.hop;
    root = sqm(land);
    paths = drawSnk(f.P, root);
  } else if (d.kind === 'bunny') {
    const f = bunFrame(d, t, cfg);
    land = f.land * 0.08;
    root = sqm(land);
    paths = drawBun(f.P, root);
  } else {
    const f = legFrame(d, t, cfg);
    land = f.land * 0.08;
    root = sqm(land);
    paths = drawLeg(KINDS[d.kind], f.P, root);
  }
  const out: string[] = [];
  for (let i = 0; i < paths.length; i++) out.push(str(paths[i]));
  return { d: out, k: pre ? S * pre[0] : S, ground: groundDist(t, d, cfg) * d.S, hop, ui, ghost, main };
}

/** The splash picture: frame 0 paths at the splash spot (also the still copy for Reduce Motion). */
export function splashFrame(di: number): string[] {
  'worklet';
  return frame(di, 0, DEFAULT_CFG).d;
}

export { lerp };
