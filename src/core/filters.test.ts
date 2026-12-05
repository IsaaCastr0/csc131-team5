import { describe, expect, test } from 'bun:test';
import { analyzeLog, FILTERS, rankFilters, replayDistance, smoothFixes } from './filters';
import { offset } from './geo';
import type { Fix, LatLng } from './types';

/** A 400 m track: two 84.39 m straights and two semicircles of radius 36.5 m. */
function trackPoint(origin: LatLng, s: number): LatLng {
  const straight = 84.39;
  const r = 36.5;
  const curve = Math.PI * r;
  const lap = 2 * straight + 2 * curve;
  let d = ((s % lap) + lap) % lap;
  if (d < straight) return offset(origin, d, 0);
  d -= straight;
  if (d < curve) {
    const a = -Math.PI / 2 + d / r;
    return offset(origin, straight + r * Math.cos(a), r + r * Math.sin(a));
  }
  d -= curve;
  if (d < straight) return offset(origin, straight - d, 2 * r);
  d -= straight;
  const a = Math.PI / 2 + d / r;
  return offset(origin, r * Math.cos(a), r + r * Math.sin(a));
}

/** Seeded noise so tests are stable. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function lapsRun(laps: number, noiseM: number, seed = 1, speed = 3.5): Fix[] {
  const o: LatLng = [38.5616, -121.4241];
  const r = rng(seed);
  const total = 400 * laps;
  const out: Fix[] = [];
  for (let t = 0; t * speed <= total; t++) {
    const [lat, lng] = trackPoint(o, t * speed);
    const g = () => (r() + r() + r() - 1.5) * noiseM * 1.4;
    const [nl, ng] = offset([lat, lng], g(), g());
    out.push({ t: 1_000_000 + t * 1000, lat: nl, lng: ng, acc: Math.max(4, noiseM * 1.5) });
  }
  return out;
}

describe('gps filters', () => {
  test('clean fixes: every filter is within 3% of 1600 m', () => {
    const fx = lapsRun(4, 0);
    for (const f of FILTERS) {
      const d = replayDistance(fx, f.cfg);
      expect(Math.abs(d - 1600) / 1600).toBeLessThan(0.03);
    }
  });

  test('noisy fixes: no filter overcounts, the current filter does better', () => {
    const fx = lapsRun(4, 4, 7);
    const raw = replayDistance(fx, FILTERS[0].cfg);
    const cur = replayDistance(fx, FILTERS[1].cfg);
    expect(raw).toBeGreaterThan(1650);
    expect(Math.abs(cur - 1600)).toBeLessThan(Math.abs(raw - 1600));
  });

  test('smoothing keeps the same number of fixes', () => {
    const fx = lapsRun(1, 4, 3);
    expect(smoothFixes(fx, 3)).toHaveLength(fx.length);
  });

  test('report finds a locked-phone gap', () => {
    const fx = lapsRun(1, 2, 5).filter((f, i) => i < 20 || i > 60);
    const rep = analyzeLog({ runId: 'x', mode: 'best', startedAt: fx[0].t, endedAt: fx[fx.length - 1].t, batteryStart: 0.8, batteryEnd: 0.78, how: 'background', fixes: fx }, 400);
    expect(rep.gapsOver10s).toBe(1);
    expect(rep.longestGapS).toBeGreaterThanOrEqual(40);
    expect(rep.batteryUsedPct).toBeCloseTo(2, 5);
    expect(rankFilters([rep])).toHaveLength(FILTERS.length);
  });
});