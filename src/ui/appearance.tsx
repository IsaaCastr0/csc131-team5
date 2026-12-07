import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, StyleSheet, useColorScheme } from 'react-native';
import { Palette, palettes, Scheme } from './theme';

// System / Light / Dark. Saved on its own key so app state (src/state) stays untouched.
export type Mode = 'system' | 'light' | 'dark';
const KEY = 'lace/appearance/v1';

type Ctx = { mode: Mode; setMode: (m: Mode) => void; scheme: Scheme; C: Palette };
const AppearanceCtx = createContext<Ctx | null>(null);

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<Mode | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => setModeState(v === 'light' || v === 'dark' ? v : 'system'))
      .catch(() => setModeState('system'));
  }, []);

  // Tell iOS too, so native parts (keyboard, alerts, pickers) match the app.
  useEffect(() => {
    if (mode === null || process.env.EXPO_OS === 'web') return;
    Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode);
  }, [mode]);

  const system = useColorScheme();
  const scheme: Scheme = mode === 'light' || mode === 'dark' ? mode : system === 'dark' ? 'dark' : 'light';

  const setMode = useCallback((m: Mode) => {
    setModeState(m);
    AsyncStorage.setItem(KEY, m).catch(() => {});
  }, []);

  const value = useMemo<Ctx>(() => ({ mode: mode ?? 'system', setMode, scheme, C: palettes[scheme] }), [mode, setMode, scheme]);

  // Wait for the saved mode (a few ms) so a Light user never sees a dark flash.
  if (mode === null) return null;
  return <AppearanceCtx.Provider value={value}>{children}</AppearanceCtx.Provider>;
}

export function useAppearance(): Ctx {
  const v = useContext(AppearanceCtx);
  if (!v) throw new Error('useAppearance must be inside <AppearanceProvider>');
  return v;
}

/** The current palette. Re-renders when the scheme changes. */
export function useColors(): Palette {
  return useAppearance().C;
}

/**
 * Themed styles. Define once at module level, call the hook inside the component:
 *   const useStyles = makeStyles((C) => ({ card: { backgroundColor: C.card } }));
 *   function Card() { const s = useStyles(); ... }
 * Styles are built once per palette and cached.
 */
export function makeStyles<T extends StyleSheet.NamedStyles<T>>(build: (C: Palette) => T) {
  const cache = new Map<Palette, T>();
  return function useStyles(): T {
    const C = useColors();
    let s = cache.get(C);
    if (!s) {
      s = StyleSheet.create(build(C));
      cache.set(C, s);
    }
    return s;
  };
}
