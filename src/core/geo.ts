import type { CumPoint, LatLng } from './types';

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

export function haversine(a: LatLng, b: LatLng): number {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Move `origin` by dx meters east and dy meters north. */
export function offset(origin: LatLng, dx: number, dy: number): LatLng {
  return [origin[0] + dy / 111_320, origin[1] + dx / (111_320 * Math.cos(rad(origin[0])))];
}

/** Moving time at distance d, interpolated. Undefined past the end. */
export function timeAtDistance(cum: CumPoint[], d: number): number | undefined {
  if (!cum.length || d > cum[cum.length - 1][0]) return undefined;
  if (d <= cum[0][0]) return cum[0][1];
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid][0] < d) lo = mid;
    else hi = mid;
  }
  const [d0, t0] = cum[lo];
  const [d1, t1] = cum[hi];
  return d1 === d0 ? t1 : t0 + ((d - d0) / (d1 - d0)) * (t1 - t0);
}

/** Fastest time to cover `dist` meters anywhere in the run. */
export function bestSegment(cum: CumPoint[], dist: number): number | undefined {
  if (!cum.length || cum[cum.length - 1][0] - cum[0][0] < dist) return undefined;
  let best = Infinity;
  for (const [d, t] of cum) {
    const end = timeAtDistance(cum, d + dist);
    if (end === undefined) break;
    best = Math.min(best, end - t);
  }
  return best === Infinity ? undefined : best;
}

/** Split times for each full unit, plus the partial last split. */
export function splits(cum: CumPoint[], unitM: number): { distanceM: number; movingS: number }[] {
  const total = cum.length ? cum[cum.length - 1][0] : 0;
  const out: { distanceM: number; movingS: number }[] = [];
  let prevT = 0;
  for (let d = unitM; d <= total; d += unitM) {
    const t = timeAtDistance(cum, d) ?? 0;
    out.push({ distanceM: unitM, movingS: t - prevT });
    prevT = t;
  }
  const rest = total - out.length * unitM;
  if (rest > unitM * 0.1) out.push({ distanceM: rest, movingS: cum[cum.length - 1][1] - prevT });
  return out;
}

/** Drop the first and last `meters` of a track so it never shows where you live. */
export function trimEnds(track: LatLng[], meters: number): LatLng[] {
  if (track.length < 3) return track;
  const dist = [0];
  for (let i = 1; i < track.length; i++) dist.push(dist[i - 1] + haversine(track[i - 1], track[i]));
  const total = dist[dist.length - 1];
  if (total < meters * 3) return track;
  return track.filter((_, i) => dist[i] >= meters && dist[i] <= total - meters);
}

export function trackLength(track: LatLng[]): number {
  let d = 0;
  for (let i = 1; i < track.length; i++) d += haversine(track[i - 1], track[i]);
  return d;
}
