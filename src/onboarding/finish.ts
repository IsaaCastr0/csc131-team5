import { router } from 'expo-router';
import { useCallback } from 'react';
import { useStore } from '@/state/store';
import { tap } from '@/ui/kit';
import { planFor, type OnboardingAnswers } from './answers';

/** Save the answers and open the first run right away: no plan screen, no paywall. */
export function useFinishOnboarding() {
  const { dispatch } = useStore();
  return useCallback(
    (answers: OnboardingAnswers) => {
      const { state, first } = planFor(answers);
      dispatch({ type: 'demoSeeded', state });
      tap('success');
      // Today sits underneath, so closing the run screen lands somewhere useful.
      router.replace('/');
      router.push(first ? { pathname: '/run/live', params: { sessionId: first.id } } : '/run/live');
    },
    [dispatch]
  );
}
