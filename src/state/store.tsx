import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useReducer, useRef, useState } from 'react';
import { Event, reduce } from '../core/coach';
import { emptyState, State } from '../core/types';
import { demoState } from '../core/demo';
import { Platform } from 'react-native';

const KEY = 'healthtrack/state/v1';

type Store = { state: State; dispatch: (e: Event) => void; ready: boolean };
const Ctx = createContext<Store | null>(null);

export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduce, emptyState);
  const [ready, setReady] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Share links: ?demo opens the sample app, ?fresh starts at onboarding.
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search);
      if (q.has('demo') || q.has('fresh')) {
        dispatch({ type: 'demoSeeded', state: q.has('demo') ? demoState(Date.now()) : emptyState });
        window.history.replaceState(null, '', window.location.pathname);
        setReady(true);
        return;
      }
    }
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw) as State;
          if (parsed?.version === 1) dispatch({ type: 'demoSeeded', state: parsed });
        }
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  // Throttled save: a live run changes state every second, so a debounce would never fire.
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    if (!ready || saveTimer.current) return;
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      AsyncStorage.setItem(KEY, JSON.stringify(latest.current)).catch(() => {});
    }, 800);
  }, [state, ready]);

  return <Ctx.Provider value={{ state, dispatch, ready }}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}

/** A clock that re-renders once a minute so "today" stays correct. */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
