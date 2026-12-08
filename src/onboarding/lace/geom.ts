// Path geometry that runs on the Reanimated UI thread (every function is a worklet)
// and in plain Bun/Node for the preview tools. No classes, no closures over mutable state.
//
// A path is a flat number array: [cmd, ...args, cmd, ...args]
//   0 = M x y    1 = L x y    2 = C x1 y1 x2 y2 x y    3 = Q x1 y1 x y    4 = Z
// A matrix is the SVG [a, b, c, d, e, f].

export type Path = number[];
export type Mat = number[];

const NARGS = [2, 2, 6, 4, 0];

export const I: Mat = [1, 0, 0, 1, 0, 0];

export function mul(m: Mat, n: Mat): Mat {
  'worklet';
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export function tr(x: number, y: number): Mat {
  'worklet';
  return [1, 0, 0, 1, x, y];
}

export function sc(sx: number, sy: number): Mat {
  'worklet';
  return [sx, 0, 0, sy, 0, 0];
}

/** Rotation in degrees, clockwise on screen (SVG convention), about (ox, oy). */
export function rot(deg: number, ox: number, oy: number): Mat {
  'worklet';
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, s, -s, c, ox - c * ox + s * oy, oy - s * ox - c * oy];
}

export function ap(m: Mat, x: number, y: number): number[] {
  'worklet';
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

export function rotPt(x: number, y: number, deg: number, ox: number, oy: number): number[] {
  'worklet';
  const a = (deg * Math.PI) / 180;
  const dx = x - ox;
  const dy = y - oy;
  return [ox + dx * Math.cos(a) - dy * Math.sin(a), oy + dx * Math.sin(a) + dy * Math.cos(a)];
}

/** Apply a matrix to every point of a path. */
export function tf(p: Path, m: Mat): Path {
  'worklet';
  const out: number[] = [];
  let i = 0;
  while (i < p.length) {
    const c = p[i];
    out.push(c);
    const n = NARGS[c];
    for (let k = 0; k < n; k += 2) {
      const x = p[i + 1 + k];
      const y = p[i + 2 + k];
      out.push(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
    }
    i += 1 + n;
  }
  return out;
}

export function cat(a: Path, b: Path): Path {
  'worklet';
  return a.concat(b);
}

const LET = ['M', 'L', 'C', 'Q', 'Z'];

function f2(v: number): string {
  'worklet';
  const r = Math.round(v * 100) / 100;
  return r === 0 ? '0' : String(r);
}

export function str(p: Path): string {
  'worklet';
  if (p.length === 0) return 'M 0 0';
  let s = '';
  let i = 0;
  while (i < p.length) {
    const c = p[i];
    s += (i ? ' ' : '') + LET[c];
    const n = NARGS[c];
    for (let k = 0; k < n; k++) s += ' ' + f2(p[i + 1 + k]);
    i += 1 + n;
  }
  return s;
}

// ------------------------------------------------------------------ builders

export function line(pts: number[]): Path {
  'worklet';
  const o: number[] = [0, pts[0], pts[1]];
  for (let i = 2; i < pts.length; i += 2) o.push(1, pts[i], pts[i + 1]);
  return o;
}

const K = 0.5522847498;

export function ellipse(cx: number, cy: number, rx: number, ry: number): Path {
  'worklet';
  const kx = rx * K;
  const ky = ry * K;
  return [
    0, cx + rx, cy,
    2, cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry,
    2, cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy,
    2, cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry,
    2, cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy,
    4,
  ];
}

export function circle(cx: number, cy: number, r: number): Path {
  'worklet';
  return ellipse(cx, cy, r, r);
}

export function rrect(x: number, y: number, w: number, h: number, r: number): Path {
  'worklet';
  const k = r * (1 - K);
  return [
    0, x + r, y,
    1, x + w - r, y,
    2, x + w - k, y, x + w, y + k, x + w, y + r,
    1, x + w, y + h - r,
    2, x + w, y + h - k, x + w - k, y + h, x + w - r, y + h,
    1, x + r, y + h,
    2, x + k, y + h, x, y + h - k, x, y + h - r,
    1, x, y + r,
    2, x, y + k, x + k, y, x + r, y,
    4,
  ];
}

/** Teardrop lace loop starting at (x, y), pointing `ang` degrees clockwise from up (same as lib.py loop_d). */
export function loop(x: number, y: number, ang: number, L: number, W: number): Path {
  'worklet';
  const m = rot(ang, x, y);
  const p: Path = [
    0, x, y,
    2, x - W * 0.95, y - L * 0.45, x - W * 0.85, y - L, x, y - L,
    2, x + W * 0.85, y - L, x + W * 0.95, y - L * 0.45, x, y,
    4,
  ];
  return tf(p, m);
}

/** Rubber-hose limb from a to b with rest length L: bends sideways (sign = +1 bends to the
 *  left of the a->b direction in screen space) when the ends get closer than L. */
export function hose(ax: number, ay: number, bx: number, by: number, L: number, sign: number): Path {
  'worklet';
  const dx = bx - ax;
  const dy = by - ay;
  const d = Math.sqrt(dx * dx + dy * dy) || 0.001;
  const slack = L > d ? Math.sqrt(L * L - d * d) * 0.5 : 0;
  const mx = (ax + bx) / 2 + (dy / d) * slack * sign;
  const my = (ay + by) / 2 - (dx / d) * slack * sign;
  return [0, ax, ay, 3, mx, my, bx, by];
}

/** Linear blend of two paths with the same command structure. */
export function blend(a: Path, b: Path, k: number): Path {
  'worklet';
  const o: number[] = [];
  let i = 0;
  while (i < a.length) {
    const c = a[i];
    o.push(c);
    const n = NARGS[c];
    for (let j = 1; j <= n; j++) o.push(a[i + j] + (b[i + j] - a[i + j]) * k);
    i += 1 + n;
  }
  return o;
}

// ------------------------------------------------------------------ easing and timing

export function clamp(v: number, a: number, b: number): number {
  'worklet';
  return v < a ? a : v > b ? b : v;
}

export function lerp(a: number, b: number, k: number): number {
  'worklet';
  return a + (b - a) * k;
}

/** 0..1 progress of t through [a, b]. */
export function seg(t: number, a: number, b: number): number {
  'worklet';
  return clamp((t - a) / (b - a), 0, 1);
}

export function smooth(k: number): number {
  'worklet';
  return k * k * (3 - 2 * k);
}

export function inOut(k: number): number {
  'worklet';
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

export function outCubic(k: number): number {
  'worklet';
  return 1 - Math.pow(1 - k, 3);
}

/** Ease out with a small overshoot (back). */
export function outBack(k: number, s: number): number {
  'worklet';
  const c3 = s + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2);
}

/** A damped spring settle from 1 to 0 over k in 0..1 (for squash recoveries). */
export function wobble(k: number, cycles: number): number {
  'worklet';
  if (k <= 0 || k >= 1) return 0;
  return Math.cos(k * Math.PI * 2 * cycles) * Math.pow(1 - k, 2);
}

export function fract(v: number): number {
  'worklet';
  return v - Math.floor(v);
}
