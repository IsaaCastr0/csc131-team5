import { haversine } from './geo';
import type { LatLng, Route, Run } from './types';

export const START_RADIUS_M = 75;
export const END_RADIUS_M = 150;

export function matchRoute(routes: Route[], track: LatLng[], distanceM: number): Route | undefined {
  if (track.length < 2 || distanceM < 800) return undefined;
  const start = track[0];
  const end = track[track.length - 1];
  return routes
    .filter(
      (r) =>
        haversine(r.start, start) <= START_RADIUS_M &&
        haversine(r.end, end) <= END_RADIUS_M &&
        Math.abs(r.distanceM - distanceM) / r.distanceM <= 0.1,
    )
    .sort((a, b) => Math.abs(a.distanceM - distanceM) - Math.abs(b.distanceM - distanceM))[0];
}

/** The route you're most likely starting, judged by where you are. */
export function ghostCandidate(routes: Route[], at: LatLng): Route | undefined {
  return routes
    .filter((r) => r.runIds.length >= 1 && haversine(r.start, at) <= START_RADIUS_M)
    .sort((a, b) => b.runIds.length - a.runIds.length)[0];
}

/** Attach a finished run to a route, creating one when it's new. */
export function learnRoute(routes: Route[], run: Run): { routes: Route[]; route?: Route; isNewBest: boolean; deltaS?: number } {
  if (run.track.length < 2 || run.distanceM < 800) return { routes, isNewBest: false };
  const match = matchRoute(routes, run.track, run.distanceM);
  if (!match) {
    const route: Route = {
      id: `route-${run.id}`,
      name: `Route ${routes.length + 1}`,
      start: run.track[0],
      end: run.track[run.track.length - 1],
      distanceM: run.distanceM,
      track: run.track,
      runIds: [run.id],
      bestRunId: run.id,
      bestS: run.movingS,
    };
    return { routes: [...routes, route], route, isNewBest: false };
  }
  const isNewBest = run.movingS < match.bestS;
  const updated: Route = {
    ...match,
    runIds: [...match.runIds, run.id],
    ...(isNewBest ? { bestRunId: run.id, bestS: run.movingS, track: run.track } : {}),
  };
  return { routes: routes.map((r) => (r.id === match.id ? updated : r)), route: updated, isNewBest, deltaS: run.movingS - match.bestS };
}
