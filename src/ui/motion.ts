// Motion tokens. One feel across the app, taken from the onboarding:
// springs (so every animation can be interrupted and redirected), small press scales,
// entrances that start near full size, bounce only for moments of joy.
// Reduce Motion: callers drop travel and scale and keep fades.

export const SPRING = {
  /** finger down / up on anything pressable */
  press: { damping: 22, stiffness: 420, mass: 0.8 },
  /** things sliding to a new place: tab pill, segment pill, progress */
  slide: { damping: 22, stiffness: 240, mass: 0.9 },
  /** entrances and selection: a little overshoot */
  pop: { damping: 13, stiffness: 240, mass: 0.9 },
  /** celebration: hop, check, goal reached */
  joy: { damping: 8, stiffness: 300, mass: 0.8 },
  /** big calm moves: sheets, the giant number */
  soft: { damping: 20, stiffness: 140, mass: 1 },
} as const;

export const DUR = { fast: 160, base: 240, slow: 420 } as const;

/** Delay between items that enter together (cards, rows, bars). */
export const STAGGER = 45;
