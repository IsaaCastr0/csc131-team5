import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LabResult, Variant } from '@/core/abtest';
import type { State } from '@/core/types';

/**
 * Onboarding test: a classmate sets up the app and starts today's run.
 * The timer starts when the welcome screen opens and stops when the run starts.
 * The owner's real data is backed up first and put back after each try.
 */

const RESULTS_KEY = 'healthtrack/lab/results/v1';
const BACKUP_KEY = 'healthtrack/lab/backup/v1';

type Current = { variant: Variant; tester: number; startedAt?: number; backs: number; screens: [string, number][]; explored: boolean };
let current: Current | null = null;

export const lab = {
  get current() {
    return current;
  },
  /** Back up the real data once, then arm a test. The caller resets the app. */
  async begin(variant: Variant, tester: number, real: State) {
    const had = await AsyncStorage.getItem(BACKUP_KEY);
    // Never overwrite a backup with test data: an abandoned try leaves test data in the store.
    if (!had) await AsyncStorage.setItem(BACKUP_KEY, JSON.stringify(real));
    current = { variant, tester, backs: 0, screens: [], explored: false };
  },
  /** The welcome screen calls this when it first shows. */
  started() {
    if (current && !current.startedAt) current.startedAt = Date.now();
  },
  screen(name: string) {
    if (current?.startedAt) current.screens.push([name, (Date.now() - current.startedAt) / 1000]);
  },
  back() {
    if (current) current.backs += 1;
  },
  explored() {
    if (current) current.explored = true;
  },
  /** The run screen calls this when a run starts. Returns the result if a test was running. */
  stop(): LabResult | null {
    if (!current?.startedAt) return null;
    const r: LabResult = { at: Date.now(), tester: current.tester, variant: current.variant, seconds: (Date.now() - current.startedAt) / 1000, backs: current.backs, screens: current.screens, explored: current.explored };
    current = null;
    return r;
  },
  cancel() {
    current = null;
  },
  async save(r: LabResult) {
    const all = await this.results();
    await AsyncStorage.setItem(RESULTS_KEY, JSON.stringify([...all, r]));
  },
  async results(): Promise<LabResult[]> {
    try {
      const raw = await AsyncStorage.getItem(RESULTS_KEY);
      return raw ? (JSON.parse(raw) as LabResult[]) : [];
    } catch {
      return [];
    }
  },
  async clearResults() {
    await AsyncStorage.removeItem(RESULTS_KEY);
  },
  async hasBackup() {
    return !!(await AsyncStorage.getItem(BACKUP_KEY));
  },
  /** The real data, and removes the backup. Undefined if there was none. */
  async takeBackup(): Promise<State | undefined> {
    const raw = await AsyncStorage.getItem(BACKUP_KEY);
    if (!raw) return undefined;
    await AsyncStorage.removeItem(BACKUP_KEY);
    return JSON.parse(raw) as State;
  },
};
