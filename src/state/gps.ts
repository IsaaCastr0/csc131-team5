import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Battery from 'expo-battery';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import type { TrackLog } from '@/core/filters';
import type { Fix } from '@/core/types';

/**
 * Run GPS. Uses iOS background location so distance keeps counting with the phone locked.
 * Every fix of a run is also kept raw, so the track test can replay it through each filter.
 */

export const RUN_TASK = 'healthtrack-run-location';
/** Expo Go has no background location on a phone: the calls only warn and no fix ever arrives. */
const EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const LOGS_KEY = 'healthtrack/tracklogs/v1';
const MODE_KEY = 'healthtrack/gpsmode/v1';
const MAX_LOGS = 12;

export type GpsMode = 'best' | 'saver';
export const GPS_MODES: Record<GpsMode, { label: string; blurb: string; opts: Location.LocationTaskOptions }> = {
  best: { label: 'Best', blurb: 'Best accuracy, a fix every second', opts: { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 } },
  saver: { label: 'Saver', blurb: 'High accuracy, a fix every 5 m', opts: { accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 5 } },
};

/** GPS mode for the next run. The track test switches it to compare battery. */
export async function getGpsMode(): Promise<GpsMode> {
  const m = await AsyncStorage.getItem(MODE_KEY).catch(() => null);
  return m === 'saver' ? 'saver' : 'best';
}

export async function setGpsMode(m: GpsMode) {
  await AsyncStorage.setItem(MODE_KEY, m).catch(() => {});
}

let nextIsTrack = false;
/** The next run is a track test run. */
export function armTrackRun() {
  nextIsTrack = true;
}

let listener: ((fix: Fix) => void) | null = null;
let log: TrackLog | null = null;
let watch: Location.LocationSubscription | null = null;

const toFix = (l: Location.LocationObject): Fix => ({ t: l.timestamp, lat: l.coords.latitude, lng: l.coords.longitude, acc: l.coords.accuracy ?? 50 });

function deliver(fix: Fix) {
  const last = log?.fixes[log.fixes.length - 1];
  if (last && fix.t <= last.t) return; // iOS can repeat a fix when switching to background
  log?.fixes.push(fix);
  listener?.(fix);
}

// Must run at app start, outside any component, so iOS can wake the task.
if (Platform.OS !== 'web') {
  TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(RUN_TASK, async ({ data, error }) => {
    if (error || !data?.locations) return;
    for (const l of data.locations) deliver(toFix(l));
  });
}

async function battery() {
  try {
    return await Battery.getBatteryLevelAsync();
  } catch {
    return -1;
  }
}

/** Start run GPS. Returns 'background' when it will survive a locked phone. */
export async function startRunGps(o: { runId: string; onFix: (f: Fix) => void }): Promise<'background' | 'foreground' | 'failed'> {
  listener = o.onFix;
  if (Platform.OS === 'web') return 'failed';
  const mode = log?.runId === o.runId ? (log.mode as GpsMode) : await getGpsMode();
  const [b, low] = await Promise.all([battery(), Battery.isLowPowerModeEnabledAsync().catch(() => undefined)]);
  // A restored run (app reopened) keeps its earlier fixes.
  if (!log || log.runId !== o.runId) {
    log = { runId: o.runId, mode, startedAt: Date.now(), batteryStart: b, lowPower: low, how: 'background', track: nextIsTrack, fixes: [] };
    nextIsTrack = false;
  }
  try {
    // In Expo Go use the foreground watch; a real build (Xcode, EAS) takes the background path.
    if (EXPO_GO) throw new Error('Expo Go');
    if (await Location.hasStartedLocationUpdatesAsync(RUN_TASK)) await Location.stopLocationUpdatesAsync(RUN_TASK);
    await Location.startLocationUpdatesAsync(RUN_TASK, {
      ...GPS_MODES[mode].opts,
      activityType: Location.ActivityType.Fitness,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: { notificationTitle: 'Recording your run', notificationBody: 'Distance and pace keep counting with the screen off.' },
    });
    log.how = 'background';
    return 'background';
  } catch {
    // Fallback: works with the app open, stops when the phone locks.
    try {
      watch = await Location.watchPositionAsync({ ...GPS_MODES[mode].opts }, (l) => deliver(toFix(l)));
      log.how = 'foreground';
      return 'foreground';
    } catch {
      return 'failed';
    }
  }
}

/**
 * Stop run GPS. 'finished' saves the raw log for the track test, 'discarded' drops it,
 * 'detached' (screen closed mid-run) keeps it in memory so a resumed run carries on.
 */
export async function stopRunGps(how: 'finished' | 'discarded' | 'detached') {
  listener = null;
  watch?.remove();
  watch = null;
  if (Platform.OS !== 'web' && !EXPO_GO) {
    try {
      if (await Location.hasStartedLocationUpdatesAsync(RUN_TASK)) await Location.stopLocationUpdatesAsync(RUN_TASK);
    } catch {}
  }
  if (how === 'detached') return;
  const done = log;
  log = null;
  if (how === 'discarded' || !done) return;
  done.endedAt = Date.now();
  done.batteryEnd = await battery();
  const logs = await loadLogs();
  await AsyncStorage.setItem(LOGS_KEY, JSON.stringify([done, ...logs.filter((l) => l.runId !== done.runId)].slice(0, MAX_LOGS))).catch(() => {});
}

export async function loadLogs(): Promise<TrackLog[]> {
  try {
    const raw = await AsyncStorage.getItem(LOGS_KEY);
    return raw ? (JSON.parse(raw) as TrackLog[]) : [];
  } catch {
    return [];
  }
}

export async function clearLogs() {
  await AsyncStorage.removeItem(LOGS_KEY).catch(() => {});
}