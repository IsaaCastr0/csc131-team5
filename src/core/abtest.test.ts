import { describe, expect, test } from 'bun:test';
import { type LabResult, median, suggestedVariant, summarize } from './abtest';

const r = (tester: number, variant: 'A' | 'B', seconds: number, explored = false): LabResult => ({ at: 0, tester, variant, seconds, backs: 0, screens: [], explored });

describe('onboarding A/B', () => {
  test('median', () => {
    expect(median([])).toBeUndefined();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });

  test('testers alternate the first version and then get the other one', () => {
    expect(suggestedVariant([], 1)).toBe('A');
    expect(suggestedVariant([], 2)).toBe('B');
    expect(suggestedVariant([r(1, 'A', 30)], 1)).toBe('B');
    expect(suggestedVariant([r(2, 'B', 30)], 2)).toBe('A');
  });

  test('not enough data gives no winner', () => {
    const s = summarize([r(1, 'A', 40), r(1, 'B', 20)]);
    expect(s.winner).toBeUndefined();
    expect(s.verdict).toContain('Need at least 2');
  });

  test('picks the lower median and counts paired wins', () => {
    const s = summarize([r(1, 'A', 45), r(1, 'B', 20), r(2, 'B', 25), r(2, 'A', 40), r(3, 'A', 50), r(3, 'B', 60)]);
    expect(s.winner).toBe('B');
    expect(s.a.median).toBe(45);
    expect(s.b.median).toBe(25);
    expect(s.verdict).toContain('2 of 3');
  });

  test('sample-data shortcuts do not count', () => {
    const s = summarize([r(1, 'A', 40), r(2, 'A', 42), r(1, 'B', 5, true), r(2, 'B', 30), r(3, 'B', 31)]);
    expect(s.b.n).toBe(2);
    expect(s.winner).toBe('B');
  });
});