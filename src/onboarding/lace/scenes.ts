// What sits behind each character. Static shapes are plain data (rendered by the app with
// react-native-svg and by the preview tool as SVG text); the few moving parts are worklets.
import { DIRS, TL } from './timeline';
import { legStyles, snkStyles, bunStyles, KINDS } from './rigs';

export const INK = '#0B0B0C';
export const PAPER = '#FFFFFF';

export type Shape =
  | { t: 'circle'; cx: number; cy: number; r: number; fill?: string; stroke?: string; w?: number; dash?: number[]; id?: string }
  | { t: 'rect'; x: number; y: number; w: number; h: number; rx: number; fill: string }
  | { t: 'path'; d: string; fill?: string; stroke?: string; w?: number; id?: string }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill: string; id?: string };

// ------------------------------------------------------------------ dot: the little planet hill

const D0 = DIRS[0];
export const HILL = { cx: D0.X, cy: D0.Y - 2 + 540, r: 540, ring: 492 };
/** One dash period per walk cycle, so the hill's dashes repeat exactly with the walk. */
const STRIDE_PER_CYCLE = (D0.stride / 0.58) * D0.S; // screen points of ground per cycle
export const DASH_PERIOD = (2 * STRIDE_PER_CYCLE * HILL.ring) / HILL.r; // repeats every two cycles
export const DASH = [30, DASH_PERIOD - 30];

export function dashOffset(ground: number): number {
  'worklet';
  // the hill turns: its surface moves back at the walking speed
  const v = (ground * HILL.ring) / HILL.r;
  return Math.round((v % DASH_PERIOD) * 1000) / 1000;
}

// ------------------------------------------------------------------ heart: the heartbeat line

const D3 = DIRS[3];
export const HEART_GY = 690;
const HEART_CYCLE = (D3.stride / 0.58) * D3.S;
export const SPIKE_SPACING = HEART_CYCLE * 4; // a beat every four walk cycles
const SPIKE: number[] = [0, 0, 14, -13, 28, 0, 43, -62, 61, 34, 73, 0];

/** The ground line with its travelling beats. The beat flattens out as it passes under the feet. */
function clamp01(v: number): number {
  'worklet';
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function heartLine(ground: number): string {
  'worklet';
  // the heart writes its own beat: each new beat appears from under its back foot
  // and slides away behind it with the ground; the line ahead of it is flat
  const gy = HEART_GY;
  const born = D3.X - 14; // a beat comes out from behind the back foot
  const x0 = born - 73 - Math.round((ground % SPIKE_SPACING) * 1000) / 1000;
  let d = 'M -10 ' + gy;
  for (let k = 0; k < 4; k++) {
    const xs = x0 - k * SPIKE_SPACING + SPIKE_SPACING;
    if (xs + 73 < -10 || xs > 412) continue;
    const mid = xs + 36;
    const a = clamp01((born - 36 - mid) / 60);
    const amp = a * a * (3 - 2 * a);
    if (amp <= 0.001) continue;
    d += ' L ' + Math.max(xs, -10).toFixed(2) + ' ' + gy;
    for (let i = 2; i < SPIKE.length; i += 2) d += ' L ' + (xs + SPIKE[i]).toFixed(2) + ' ' + (gy + SPIKE[i + 1] * amp).toFixed(2);
  }
  d += ' L 412 ' + gy;
  return d;
}

// ------------------------------------------------------------------ static scene per direction

function loopD(x: number, y: number, ang: number, L: number, W: number): string {
  const a = (ang * Math.PI) / 180;
  const R = (px: number, py: number) => {
    const dx = px;
    const dy = py;
    return `${(x + dx * Math.cos(a) - dy * Math.sin(a)).toFixed(2)} ${(y + dx * Math.sin(a) + dy * Math.cos(a)).toFixed(2)}`;
  };
  return `M ${x} ${y} C ${R(-W * 0.95, -L * 0.45)} ${R(-W * 0.85, -L)} ${R(0, -L)} C ${R(W * 0.85, -L)} ${R(W * 0.95, -L * 0.45)} ${x} ${y} Z`;
}

export function sceneShapes(di: number): Shape[] {
  const d = DIRS[di];
  if (d.kind === 'dot') {
    return [
      { t: 'circle', cx: HILL.cx, cy: HILL.cy, r: HILL.r, fill: '#EBEBEE' },
      { t: 'circle', cx: HILL.cx, cy: HILL.cy, r: HILL.ring, stroke: '#FFFFFF', w: 5, dash: DASH, id: 'dash' },
    ];
  }
  if (d.kind === 'bean') {
    const lw = 7.4;
    const st = 'M 24 716 H 106 Q 122 716 122 700 V 648 Q 122 632 138 632 H 256 Q 272 632 272 616 V 564 Q 272 548 288 548 H 412';
    return [
      { t: 'path', d: loopD(70, 716, -44, 58, 19), stroke: INK, w: lw },
      { t: 'path', d: loopD(70, 716, 44, 58, 19), stroke: INK, w: lw },
      { t: 'path', d: st, stroke: INK, w: lw },
      { t: 'path', d: 'M 36 711 L 36 721', stroke: '#FFFFFF', w: 2.4 },
    ];
  }
  if (d.kind === 'sneaker') {
    return [
      { t: 'rect', x: 16, y: 318, w: 370, h: 430, rx: 44, fill: '#FFFFFF' },
      { t: 'ellipse', cx: 204, cy: 644, rx: 130, ry: 9, fill: '#EFEFF2', id: 'shadow' },
    ];
  }
  if (d.kind === 'heart') {
    return [{ t: 'path', d: heartLine(0), stroke: INK, w: 6.5, id: 'heartline' }];
  }
  return [{ t: 'circle', cx: 201, cy: 560, r: 158, fill: '#F2F2F4' }];
}

export function shadowRx(hop: number): number {
  'worklet';
  return 130 * (1 - 0.22 * hop);
}

/** Character layer styles in colours: [fill, stroke, width]. */
export function charStyles(di: number): [string, string, number][] {
  const k = DIRS[di].kind;
  const raw = k === 'sneaker' ? snkStyles() : k === 'bunny' ? bunStyles() : legStyles(KINDS[k]);
  const col = (c: string) => (c === 'i' ? INK : c === 'p' ? PAPER : 'none');
  return raw.map(([f, s, w]) => [col(f), col(s), w]);
}

export { DIRS, TL };
