/** Onboarding A/B test math. Pure, so it is unit tested. */

export type Variant = 'A' | 'B';
export type LabResult = { at: number; tester: number; variant: Variant; seconds: number; backs: number; screens: [string, number][]; explored: boolean };

export function median(xs: number[]) {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Testers alternate which version they see first, so learning the task doesn't favor one version. */
export function suggestedVariant(results: LabResult[], tester: number): Variant {
  const mine = results.filter((r) => r.tester === tester).map((r) => r.variant);
  const first: Variant = tester % 2 === 1 ? 'A' : 'B';
  if (!mine.length) return first;
  if (mine.includes('A') && !mine.includes('B')) return 'B';
  if (mine.includes('B') && !mine.includes('A')) return 'A';
  return first;
}

export type AbSummary = {
  a: { n: number; median?: number };
  b: { n: number; median?: number };
  /** Testers who tried both, with B minus A in seconds (first try of each). */
  pairs: { tester: number; diff: number }[];
  winner?: Variant;
  verdict: string;
};

const s1 = (x: number) => `${Math.round(x)} s`;

export function summarize(results: LabResult[]): AbSummary {
  // Sample-data shortcuts skip setup, so they don't count.
  const real = results.filter((r) => !r.explored);
  const of = (v: Variant) => real.filter((r) => r.variant === v).map((r) => r.seconds);
  const a = of('A');
  const b = of('B');
  const testers = [...new Set(real.map((r) => r.tester))].sort((x, y) => x - y);
  const pairs = testers.flatMap((t) => {
    const ra = real.find((r) => r.tester === t && r.variant === 'A');
    const rb = real.find((r) => r.tester === t && r.variant === 'B');
    return ra && rb ? [{ tester: t, diff: rb.seconds - ra.seconds }] : [];
  });
  const out: AbSummary = { a: { n: a.length, median: median(a) }, b: { n: b.length, median: median(b) }, pairs, verdict: '' };
  if (a.length < 2 || b.length < 2) {
    out.verdict = `Need at least 2 tries of each version. Have A: ${a.length}, B: ${b.length}.`;
    return out;
  }
  const ma = out.a.median!;
  const mb = out.b.median!;
  out.winner = mb <= ma ? 'B' : 'A';
  const fast = out.winner === 'B' ? mb : ma;
  const slow = out.winner === 'B' ? ma : mb;
  const wins = pairs.filter((p) => (out.winner === 'B' ? p.diff < 0 : p.diff > 0)).length;
  const paired = pairs.length ? ` Faster for ${wins} of ${pairs.length} testers who tried both.` : '';
  out.verdict = `Version ${out.winner} is faster: ${s1(fast)} vs ${s1(slow)} median.${paired}`;
  return out;
}