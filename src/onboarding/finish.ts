import { router } from 'expo-router';
import { useCallback } from 'react';
import { useStore } from '@/state/store';
import { tap } from '@/ui/kit';
import { planFor, type OnboardingAnswers } from './answers';

/**
 * Save the answers and open the first run right away: no plan screen, no paywall.
 * Doing onboarding again (You > Replay onboarding) builds a new plan but keeps runs,
 * routes and device settings.
 */
export function useFinishOnboarding() {
  const { state: prev, dispatch } = useStore();
  return useCallback(
    (answers: OnboardingAnswers) => {
      const { state: next, first } = planFor(answers);
      const old = prev.profile;
      const state =
        old && next.profile
          ? {
              ...next,
              profile: { ...next.profile, voice: old.voice, autoPause: old.autoPause, demoGps: old.demoGps, pro: old.pro, joinedAt: old.joinedAt },
              runs: prev.runs,
              routes: prev.routes,
              notes: [...next.notes, ...prev.notes],
            }
          : next;
      dispatch({ type: 'demoSeeded', state });
      tap('success');
      // Today sits underneath, so closing the run screen lands somewhere useful.
      router.replace('/');
      router.push(first ? { pathname: '/run/live', params: { sessionId: first.id } } : '/run/live');
    },
    [dispatch, prev]
  );
}
