import { expect, test } from 'bun:test';
import { contrastPairs, palettes } from './theme';

const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex: string) => {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

for (const scheme of ['light', 'dark'] as const) {
  const C = palettes[scheme];
  for (const [fg, bg, min] of contrastPairs) {
    test(`${scheme}: ${fg} on ${bg} >= ${min}`, () => {
      const r = ratio(C[fg] as string, C[bg] as string);
      expect(r).toBeGreaterThanOrEqual(min);
    });
  }
}

test('both palettes have the same keys', () => {
  expect(Object.keys(palettes.dark).sort()).toEqual(Object.keys(palettes.light).sort());
});
