// The five lace characters as rigs. A pose is a flat object of numbers; draw* turns a pose into
// one path per layer (fixed count and order per kind), all in the character's local space:
// facing right, x = 0 at its centre, y = 0 on the ground, y negative going up.
// Ported from art/fable/_src/lib.py (same shapes, same numbers), so frame 0 matches the stills.
import {
  Path, Mat, I, mul, tr, sc, rot, tf, line, circle, ellipse, rrect, loop, hose, rotPt, blend, cat,
} from './geom';

// ------------------------------------------------------------------ constant paths (parsed once, JS thread)

function parse(d: string): Path {
  const toks = d.match(/[MLCQZ]|-?\d*\.?\d+/g) || [];
  const out: number[] = [];
  const codes: Record<string, number> = { M: 0, L: 1, C: 2, Q: 3, Z: 4 };
  for (const t of toks) out.push(t in codes ? codes[t] : parseFloat(t));
  return out;
}

const SHOE_UPPER = parse('M -23 13 L -23 8 C -23 -1 -16 -7 -5 -7 C 4 -7 10 -3 17 0 C 28 4 39 6 39 13 Z');
const SHOE_LINE = parse('M -14 22 C -21 22 -24 17 -24 10 C -24 0 -17 -8 -5 -8 C 4 -8 10 -4 17 0 C 29 4 40 7 40 15 C 40 20 36 22 31 22 Z');
const SHOE_SOLE = rrect(-24, 16.6, 64, 5.4, 2.7);
const KNOT = [15, -2];
const SNK = parse('M -80 0 L 78 0 C 102 0 112 -16 112 -40 C 112 -68 92 -86 64 -88 C 42 -90 28 -102 10 -120 C -6 -136 -26 -146 -50 -146 C -84 -146 -102 -126 -102 -94 L -102 -24 C -102 -8 -94 0 -80 0 Z');

export const EMPTY: Path = [];

// ------------------------------------------------------------------ face

/** Headspace face. mode 0 happy, 1 wink, 2 look. Returns [strokes, fills, pupils]. */
export function face(cx: number, cy: number, mode: number, s: number, dx: number, ring: boolean, pop: number, m: Mat): Path[] {
  'worklet';
  const ew = 20 * s;
  const ed = 9 * s;
  const mw = 28 * s;
  const md = 11 * s;
  const my = 16 * s;
  const cup = (x: number, y: number, ww: number, d: number): Path => [0, x - ww / 2, y, 2, x - ww / 2, y + d * 1.33, x + ww / 2, y + d * 1.33, x + ww / 2, y];
  const cap = (x: number, y: number, ww: number, d: number): Path => [0, x - ww / 2, y + d, 2, x - ww / 2, y - d * 0.33, x + ww / 2, y - d * 0.33, x + ww / 2, y + d];
  let st: Path = [];
  let fl: Path = [];
  let pu: Path = [];
  if (mode === 0) {
    st = cup(cx - dx, cy, ew, ed).concat(cup(cx + dx, cy, ew, ed), cup(cx, cy + my, mw, md));
  } else if (mode === 1) {
    const k = 0.35 + 0.65 * pop;
    if (ring) {
      fl = circle(cx - dx, cy + 4 * s, 10.5 * s * k);
      pu = circle(cx - dx + 1.8 * s * k, cy + 5.2 * s, 5 * s * k);
    } else {
      fl = circle(cx - dx, cy + 4 * s, 7 * s * k);
    }
    st = cap(cx + dx, cy - 1 * s, ew * 1.05, ed).concat(cup(cx + 1 * s, cy + my, mw * 1.1, md * 1.15));
  } else {
    fl = circle(cx - dx, cy + 4 * s, 6 * s).concat(circle(cx + dx, cy + 4 * s, 6 * s));
    st = cup(cx, cy + my + 2 * s, mw * 0.5, md * 0.6);
  }
  return [tf(st, m), tf(fl, m), tf(pu, m)];
}

// ------------------------------------------------------------------ legged rig: dot, bean, heart

export type Kind = 'dot' | 'bean' | 'heart';

export const KINDS: Record<string, any> = {
  dot: { w: 200, h: 168, by: -44, hip: 33, legw: 19, legy: 10, shoe: 1.04, fy: 0.44, fdx: 33, fs: 1.08,
    armw: 18, army: 0.4, armin: 12, lean: 1.0, line: 0, sit: 22, facew: 6.2 * 1.08, tierot: 0, code: 0 },
  bean: { w: 128, h: 190, by: -40, hip: 31, legw: 9, legy: 10, shoe: 0.8, fy: 0.63, fdx: 25, fs: 1.0,
    armw: 9, army: 0.4, armin: 3, lean: 1.1, line: 9, sit: 28, facew: 7.6, tierot: 9, code: 1 },
  heart: { w: 204, h: 180, by: -15, hip: 33, legw: 19, legy: 44, shoe: 1.0, fy: 0.6, fdx: 33, fs: 1.08,
    armw: 18, army: 0.55, armin: 14, lean: 0.9, line: 0, sit: -4, facew: 6.2 * 1.08, tierot: 7, code: 2 },
};

function bodyPath(code: number, cx: number, by: number, w: number, h: number): Path {
  'worklet';
  const t = by - h;
  const hw = w / 2;
  if (code === 0) {
    return [0, cx - hw, by - h * 0.4,
      2, cx - hw, by - h * 0.8, cx - w * 0.29, t, cx, t,
      2, cx + w * 0.29, t, cx + hw, by - h * 0.8, cx + hw, by - h * 0.4,
      2, cx + hw, by - h * 0.1, cx + w * 0.33, by, cx, by,
      2, cx - w * 0.33, by, cx - hw, by - h * 0.1, cx - hw, by - h * 0.4, 4];
  }
  if (code === 1) {
    return [0, cx, t,
      2, cx + 0.36 * w, t, cx + 0.52 * w, t + 0.17 * h, cx + 0.52 * w, t + 0.38 * h,
      2, cx + 0.52 * w, t + 0.52 * h, cx + 0.57 * w, by - 0.34 * h, cx + 0.53 * w, by - 0.2 * h,
      2, cx + 0.48 * w, by - 0.05 * h, cx + 0.3 * w, by, cx, by,
      2, cx - 0.32 * w, by, cx - 0.5 * w, by - 0.1 * h, cx - 0.5 * w, by - 0.27 * h,
      2, cx - 0.5 * w, by - 0.42 * h, cx - 0.42 * w, by - 0.5 * h, cx - 0.44 * w, t + 0.36 * h,
      2, cx - 0.46 * w, t + 0.15 * h, cx - 0.32 * w, t, cx, t, 4];
  }
  const P = (fx: number, fy: number) => [cx + fx * w, t + fy * h];
  const q = (a: number[], b: number[], c: number[]) => [2, a[0], a[1], b[0], b[1], c[0], c[1]];
  const s0 = P(0, 0.17);
  return [0, s0[0], s0[1]].concat(
    q(P(0.07, 0.05), P(0.17, 0), P(0.27, 0)), q(P(0.41, 0), P(0.5, 0.11), P(0.5, 0.29)),
    q(P(0.5, 0.56), P(0.25, 0.79), P(0.075, 0.962)), q(P(0.035, 1.0), P(-0.035, 1.0), P(-0.075, 0.962)),
    q(P(-0.25, 0.79), P(-0.5, 0.56), P(-0.5, 0.29)), q(P(-0.5, 0.11), P(-0.41, 0), P(-0.27, 0)),
    q(P(-0.17, 0), P(-0.07, 0.05), P(0, 0.17)), [4]);
}

/** Legged pose. Ankles are absolute local positions; arms are hand offsets from the shoulder. */
export type LegPose = {
  bx: number; by: number; rot: number; sx: number; sy: number; fox: number; foy: number;
  face: number; pop: number;
  aLx: number; aLy: number; aRx: number; aRy: number;
  Lx: number; Ly: number; Lr: number; Lf: number; Lb: number; Lw: number;
  Rx: number; Ry: number; Rr: number; Rf: number; Rb: number; Rw: number;
  hLx: number; hRx: number; hRy: number; // hips, relative to (bx, by)
  str: number; hx: number; hy: number; lw: number; // lace strand to the hand (tie)
  arm: number;                  // 1 = right arm goes to (hx, hy) instead of its offset
};

export function legStand(K: any): LegPose {
  'worklet';
  const a = -22 * K.shoe - K.line / 2;
  return {
    bx: 0, by: K.by, rot: 0, sx: 1, sy: 1, fox: 0, foy: 0, face: 0, pop: 1,
    aLx: -22, aLy: 20, aRx: 22, aRy: 20,
    Lx: -K.hip - 2, Ly: a, Lr: 0, Lf: -1, Lb: 1, Lw: 0,
    Rx: K.hip + 2, Ry: a, Rr: 0, Rf: 1, Rb: 1, Rw: 0,
    hLx: -K.hip * 0.9, hRx: K.hip * 0.9, hRy: -K.legy, str: 0, hx: 0, hy: 0, lw: 0, arm: 0,
  };
}

export function lerpPose(a: any, b: any, k: number): any {
  'worklet';
  const o: any = {};
  for (const key in a) o[key] = a[key] + (b[key] - a[key]) * k;
  return o;
}

function shoeM(ax: number, ay: number, r: number, flip: number, s: number): Mat {
  'worklet';
  return mul(mul(tr(ax, ay), rot(r, 0, 0)), sc(flip * s, s));
}

/** One shoe: [loops, upper, sole]. b = bow scale (0 untied), wig = loop wiggle degrees. */
function shoePaths(ax: number, ay: number, r: number, flip: number, s: number, lineStyle: boolean, b: number, wig: number): Path[] {
  'worklet';
  const m = shoeM(ax, ay, r, flip, s);
  let loops: Path = [];
  if (b > 0.01) {
    const L = lineStyle ? 27 : 17;
    const W = lineStyle ? 11.5 : 7.5;
    const km = mul(mul(tr(KNOT[0], KNOT[1]), sc(b, b)), tr(-KNOT[0], -KNOT[1]));
    loops = tf(loop(KNOT[0], KNOT[1], 4 + wig, L, W).concat(loop(KNOT[0], KNOT[1], 66 + wig * 0.7, L, W)), mul(m, km));
  }
  if (lineStyle) return [loops, tf(SHOE_LINE, m), []];
  return [loops, tf(SHOE_UPPER, m), tf(SHOE_SOLE, m)];
}

/** Layers: legL, loopsL, upperL, soleL, legR, loopsR, upperR, soleR, strand, armL, armR, body, faceStroke, faceFill, pupil */
export function drawLeg(K: any, P: LegPose, root: Mat): Path[] {
  'worklet';
  const w = K.w;
  const h = K.h;
  const ln = K.line > 0;
  const ss = K.shoe;
  const a = -22 * ss - K.line / 2;
  const L0 = Math.sqrt(Math.pow(K.hip * 0.9 - K.hip - 2, 2) + Math.pow(K.by - K.legy - a, 2)) * 1.04;
  const hipL = [P.bx + P.hLx, P.by - K.legy];
  const hipR = [P.bx + P.hRx, P.by + P.hRy];
  const legL = hose(hipL[0], hipL[1], P.Lx, P.Ly, L0, 1);
  const legR = hose(hipR[0], hipR[1], P.Rx, P.Ry, L0, 1);
  const shL = shoePaths(P.Lx, P.Ly, P.Lr, P.Lf, ss, ln, P.Lb, P.Lw);
  const shR = shoePaths(P.Rx, P.Ry, P.Rr, P.Rf, ss, ln, P.Rb, P.Rw);
  // shoulders turn with the body
  const sh = (side: number) => rotPt(P.bx + side * (w / 2 - K.armin), P.by - h * K.army, P.rot, P.bx, P.by);
  const sL = sh(-1);
  const sR = sh(1);
  const armL = line([sL[0], sL[1], sL[0] + P.aLx, sL[1] + P.aLy]);
  const handR = [sR[0] + P.aRx, sR[1] + P.aRy];
  const armR = line([sR[0], sR[1], handR[0], handR[1]]);
  // lace strand from the knot of the right shoe to the hand, plus the loose end
  let strand: Path = [];
  if (P.str > 0.01) {
    const kp = rotPt(KNOT[0] * ss, KNOT[1] * ss, P.Rr, 0, 0);
    const kx = kp[0] + P.Rx;
    const ky = kp[1] + P.Ry;
    const hx = handR[0];
    const hy = handR[1];
    const wg = P.lw;
    strand = [0, kx, ky, 1, hx, hy, 0, kx, ky, 2, kx + 14, ky - 22 + wg * 4, kx + 40, ky - 28 + wg * 6, kx + 46, ky - 6 + wg * 5];
  }
  // body and face, rotated together about the body's bottom centre
  const W = w * P.sx;
  const H = h * P.sy;
  const bm = rot(P.rot, P.bx, P.by);
  const body = tf(bodyPath(K.code, P.bx, P.by, W, H), bm);
  const fx = P.bx + P.fox * w;
  const fy = P.by - H * K.fy + P.foy * h;
  const f = face(fx, fy, P.face, K.fs, K.fdx, !ln, P.pop, bm);
  const out = [legL, shL[0], shL[1], shL[2], legR, shR[0], shR[1], shR[2], strand, armL, armR, body, f[0], f[1], f[2]];
  for (let i = 0; i < out.length; i++) out[i] = tf(out[i], root);
  return out;
}

/** Layer styles for the legged rig: [fill, stroke, width] with 'i' ink, 'p' paper, '' none. */
export function legStyles(K: any): [string, string, number][] {
  const ln = K.line > 0;
  const ss = K.shoe;
  const lwc = ln ? K.line * 0.78 : 6.4 * ss;
  const shoe: [string, string, number][] = ln
    ? [['', 'i', K.line * 0.62], ['p', 'i', K.line], ['', '', 0]]
    : [['', 'i', 4.6 * ss], ['i', 'i', 2 * ss], ['i', '', 0]];
  return [
    ['', 'i', K.legw], ...shoe, ['', 'i', K.legw], ...shoe, ['', 'i', lwc],
    ['', 'i', K.armw], ['', 'i', K.armw],
    ln ? ['p', 'i', K.line] : ['i', '', 0],
    ln ? ['', 'i', K.facew] : ['', 'p', K.facew],
    ln ? ['i', '', 0] : ['p', '', 0],
    ['i', '', 0],
  ];
}

// ------------------------------------------------------------------ sneaker

export type SnkPose = {
  x: number; y: number; rot: number; px: number; py: number; sx: number; sy: number;
  face: number; pop: number; a1: number; a2: number; b: number; tie: number; wv: number;
};

export function snkStand(): SnkPose {
  'worklet';
  return { x: 0, y: 0, rot: 0, px: 0, py: 0, sx: 1, sy: 1, face: 0, pop: 1, a1: -8, a2: 60, b: 1, tie: 0, wv: 0 };
}

/** The two loose lace ends (tie = 1) or the two bow loops (tie = 0), same command structure so they morph. */
function snkLace(kx: number, ky: number, a: number, Lw: number, Ww: number, side: number, tie: number, wv: number): Path {
  'worklet';
  // bow loop: M k C .. .. top C .. .. k  (as lib.py loop_d)
  const lp = loop(kx, ky, a, Lw, Ww);
  const loopOpen: Path = lp.slice(0, lp.length - 1);
  // loose end: rises from the knot, arcs over and droops down beside the shoe
  const w = wv * 6;
  const loose: Path = side < 0
    ? [0, kx, ky, 2, kx - 4, ky - 40 + w, kx + 30, ky - 66 - w, kx + 46, ky - 42, 2, kx + 54, ky - 30, kx + 50, ky - 14 + w, kx + 58, ky - 2 + w]
    : [0, kx, ky, 2, kx + 30, ky - 26 - w, kx + 62, ky - 30 + w, kx + 82, ky - 6, 2, kx + 90, ky + 4, kx + 88, ky + 16 - w, kx + 96, ky + 26 - w];
  return blend(loopOpen, loose, tie);
}

/** Layers: body, sole line, lace marks, faceStroke, faceFill, pupil, laces */
export function drawSnk(P: SnkPose, root: Mat): Path[] {
  'worklet';
  const m = mul(root, mul(mul(tr(P.x, P.y), rot(P.rot, P.px, P.py)), sc(P.sx, P.sy)));
  const body = tf(SNK, m);
  const sole = tf([0, -99, -26.5, 2, -40, -21, 50, -21, 109, -30.2], m);
  const marks = tf(line([30, -114, 17, -94]).concat(line([46, -103, 33, -83]), line([62, -96, 49, -76])), m);
  const fx = P.face === 2 ? -38 : -44;
  const fy = P.face === 2 ? -88 : -86;
  const f = face(fx, fy, P.face, 1.12, 28, true, P.pop, m);
  const kx = 7;
  const ky = -121;
  const km = mul(m, mul(mul(tr(kx, ky), sc(P.b, P.b)), tr(-kx, -ky)));
  const laces = tf(snkLace(kx, ky, P.a1, 42, 15, -1, P.tie, P.wv).concat(snkLace(kx, ky, P.a2, 42, 15, 1, P.tie, -P.wv)), km);
  return [body, sole, marks, f[0], f[1], f[2], laces];
}

export function snkStyles(): [string, string, number][] {
  return [['i', '', 0], ['', 'p', 6.5], ['', 'p', 6], ['', 'p', 6.2 * 1.12], ['p', '', 0], ['i', '', 0], ['', 'i', 8.5]];
}

// ------------------------------------------------------------------ bow bunny (front view)

export type BunPose = {
  hx: number; hy: number; hr: number;        // head centre offset from rest and tilt
  e1: number; e2: number; l1: number; l2: number; // ear angles and lengths
  tie: number;                                // 1 = right ear is still a loose lace end
  face: number; pop: number; fox: number; foy: number; hsx: number; hsy: number;
  Lx: number; Ly: number; La: number;         // left ankle + toe droop
  Rx: number; Ry: number; Ra: number;
  hipX: number;                               // hip half-spacing
};

const BHY = -101;

export function bunStand(): BunPose {
  'worklet';
  return { hx: 0, hy: 0, hr: 0, e1: -19, e2: 19, l1: 96, l2: 96, tie: 0, face: 0, pop: 1, fox: 0, foy: 0, hsx: 1, hsy: 1,
    Lx: -26, Ly: -7.5, La: 0, Rx: 26, Ry: -7.5, Ra: 0, hipX: 26 };
}

function bunLeg(hx: number, hy: number, ax: number, ay: number, toeDir: number, ang: number, sign: number): Path[] {
  'worklet';
  const L0 = 96;
  const legP = hose(hx, hy, ax, ay, L0 * 0.75, sign);
  const tp = rotPt(ax + toeDir * 21, ay, ang, ax, ay);
  const leg = legP.concat([1, tp[0], tp[1]]);
  // aglet band just before the tip, across the lace end
  const ux = (tp[0] - ax) / 21;
  const uy = (tp[1] - ay) / 21;
  const bx = tp[0] - ux * 5;
  const by = tp[1] - uy * 5;
  const hh = 15 / 2 + 1;
  const band: Path = [0, bx - uy * hh, by + ux * hh, 1, bx + uy * hh, by - ux * hh];
  return [leg, band];
}

/** Layers: legs, ears, aglet bands, head, faceStroke, faceFill, pupil */
export function drawBun(P: BunPose, root: Mat): Path[] {
  'worklet';
  const cx = P.hx;
  const cy = BHY + P.hy;
  const hm = rot(P.hr, cx, cy + 60);
  const lh = rotPt(cx - P.hipX, cy + 66, P.hr, cx, cy + 60);
  const rh = rotPt(cx + P.hipX, cy + 66, P.hr, cx, cy + 60);
  const lL = bunLeg(lh[0], lh[1], P.Lx, P.Ly, -1, P.La, -1);
  const lR = bunLeg(rh[0], rh[1], P.Rx, P.Ry, 1, P.Ra, 1);
  const ey = cy - 71;
  const ear1 = loop(cx - 14, ey, P.e1, P.l1, 23);
  const lp = loop(cx + 14, ey, P.e2, P.l2, 23);
  const ear2loop: Path = lp.slice(0, lp.length - 1);
  const loose: Path = [0, cx + 14, ey, 2, cx + 22, ey - 50, cx + 84, ey - 62, cx + 104, ey - 26, 2, cx + 118, ey, cx + 100, ey + 22, cx + 112, ey + 44];
  const ear2 = blend(ear2loop, loose, P.tie);
  let band2: Path = [];
  if (P.tie > 0.3) {
    const x1 = cx + 104.5;
    const x2 = cx + 121.5;
    band2 = [0, x1, ey + 36.5, 1, x2, ey + 30.5];
  }
  const ears = tf(ear1.concat(ear2), hm);
  const head = tf(ellipse(cx, cy + 79 * (1 - P.hsy), 84 * P.hsx, 79 * P.hsy), hm);
  const f = face(cx + P.fox, cy + 8 + P.foy, P.face, 1.06, 33, true, P.pop, hm);
  const out = [lL[0].concat(lR[0]), ears, lL[1].concat(lR[1], tf(band2, hm)), head, f[0], f[1], f[2]];
  for (let i = 0; i < out.length; i++) out[i] = tf(out[i], root);
  return out;
}

export function bunStyles(): [string, string, number][] {
  return [['', 'i', 15], ['', 'i', 15], ['', 'p', 3], ['i', '', 0], ['', 'p', 6.2 * 1.06], ['p', '', 0], ['i', '', 0]];
}

export { I, cat };
