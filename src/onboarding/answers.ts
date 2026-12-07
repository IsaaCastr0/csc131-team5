import { reduce, type OnboardingAnswers } from '@/core/coach';
import { dayKey } from '@/core/dates';
import type { NonstopMinutes, Session, State, Units } from '@/core/types';
import { emptyState } from '@/core/types';

export type { OnboardingAnswers };

/** Units from the phone's region, so nobody is asked. */
export function defaultUnits(): Units {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale;
    return /-(US|LR|MM)\b/.test(loc) ? 'mi' : 'km';
  } catch {
    return 'mi';
  }
}

/** Every variant starts from these and overwrites what it asks. Name and easy pace are optional. */
export function defaultAnswers(): OnboardingAnswers {
  return { name: 'Runner', goal: 'consistent', runDays: [2, 4, 6], nonstopMin: 10, easyMile: 'unsure', units: defaultUnits() };
}

export const NONSTOP_MINUTES: readonly NonstopMinutes[] = [5, 10, 20, 30, 45];

/** Run days for "n days a week" (2 to 5), spread out. Sunday is 0. */
export function spreadDays(n: number): number[] {
  const k = Math.min(5, Math.max(2, Math.round(n)));
  return ({ 2: [2, 6], 3: [2, 4, 6], 4: [0, 1, 3, 5], 5: [0, 1, 2, 4, 5] } as Record<number, number[]>)[k];
}

/** The saved state these answers produce, and the run they start with: today's session, or else the next one. */
export function planFor(answers: OnboardingAnswers, now = Date.now()): { state: State; first?: Session } {
  // Someone who can't run 5 minutes yet starts with run/walk, not a hard benchmark mile (same rule as the quick start).
  const a: OnboardingAnswers = answers.easyMile === 'unsure' && answers.nonstopMin <= 5 ? { ...answers, easyMile: 'over12' } : answers;
  const state = reduce(emptyState, { type: 'onboarded', now, answers: a });
  const sessions = state.plan?.sessions ?? [];
  const today = dayKey(now);
  const first = sessions.find((s) => s.date === today) ?? sessions.find((s) => s.date >= today);
  return { state, first };
}
