import { useEffect, useMemo, useState } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Reanimated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { rng } from '../core/demo';
import type { LatLng } from '../core/types';
import { useColors } from './appearance';
import { R, type Palette } from './theme';

type Pt = [number, number];

/**
 * A quiet, map-like card that draws the run live: the planned loop dashed,
 * the part you have run as one ink line, and a pulsing dot where you are now.
 * The streets and park are drawn, not fetched, so it works offline.
 */
export function LiveMap({ planned, track, here, style, padTop = 26, padBottom = 26 }: { planned?: LatLng[]; track: LatLng[]; here?: LatLng; style?: StyleProp<ViewStyle>; padTop?: number; padBottom?: number }) {
  const C = useColors();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const { w, h } = box;

  // Fit the map to the planned loop when we have one, so it stays still while you run.
  const frame = useMemo(() => {
    const ref = planned && planned.length > 2 ? planned : track.length > 1 ? track : here ? [here] : [];
    if (!ref.length || !w || !h) return null;
    const lat0 = ref[0][0];
    const k = Math.cos((lat0 * Math.PI) / 180);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [la, ln] of ref) {
      const x = ln * k, y = -la;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    // At least ~400 m across so a fresh run is not zoomed in to nothing.
    const minSpan = 0.0036;
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const sx = Math.max(maxX - minX, minSpan), sy = Math.max(maxY - minY, minSpan);
    const pad = 26;
    const usableH = h - padTop - padBottom;
    const scale = Math.min((w - pad * 2) / sx, usableH / sy);
    const midY = padTop + usableH / 2;
    return (p: LatLng): Pt => [w / 2 + (p[1] * k - cx) * scale, midY + (-p[0] - cy) * scale];
  }, [planned, track, here, w, h, padTop, padBottom]);

  const hasPlanned = !!(planned && planned.length > 2);
  const streets = useMemo(() => (w && h ? drawStreets(w, h, hasPlanned, C) : null), [w, h, hasPlanned, C]);

  const plannedPts: Pt[] = frame && planned && planned.length > 2 ? planned.map(frame) : [];
  const plannedD = plannedPts.length > 2 ? toPath(plannedPts) : '';
  const runPts: Pt[] = frame ? [...track, ...(here ? [here] : [])].map(frame) : [];
  const ranD = frame && runPts.length ? toPath(visibleRunPath(runPts, plannedPts)) : '';
  const start = frame && (track[0] ?? planned?.[0]) ? frame((track[0] ?? planned![0]) as LatLng) : null;
  const dot = frame && (here ?? track[track.length - 1]) ? frame((here ?? track[track.length - 1]) as LatLng) : null;

  return (
    <View
      style={[{ borderRadius: R.card, overflow: 'hidden', backgroundColor: C.mapBg }, style]}
      onLayout={(e) => setBox({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })}>
      {w > 0 && h > 0 && (
        <Svg width={w} height={h} style={{ position: 'absolute' }}>
          <Defs>
            <RadialGradient id="vig" cx="50%" cy="50%" r="75%">
              <Stop offset="0.55" stopColor={C.mapBg} stopOpacity="0" />
              <Stop offset="1" stopColor={C.mapBg} stopOpacity="0.95" />
            </RadialGradient>
          </Defs>
          {streets}
          {plannedD ? <Path d={plannedD} stroke={C.mapPlanned} strokeOpacity={0.62} strokeWidth={2.5} strokeDasharray="2 8" strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
          {ranD ? (
            <>
              <Path d={ranD} stroke={C.mapBg} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <Path d={ranD} stroke={C.mapRoute} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </>
          ) : null}
          {start ? <StartMark x={start[0]} y={start[1]} /> : null}
          <Rect x={0} y={0} width={w} height={h} fill="url(#vig)" />
        </Svg>
      )}
      {dot && <Pulse x={dot[0]} y={dot[1]} />}
    </View>
  );
}

function Pulse({ x, y }: { x: number; y: number }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const a = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    a.value = 0;
    a.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.cubic) }), -1, false);
    return () => cancelAnimation(a);
  }, [reduced, a]);
  const ring = useAnimatedStyle(() => ({
    opacity: 0.28 * (1 - a.value),
    transform: [{ scale: 0.25 + 0.75 * a.value }],
  }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x - 30, top: y - 30, width: 60, height: 60, alignItems: 'center', justifyContent: 'center' }}>
      {reduced ? (
        <View style={{ position: 'absolute', width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: C.accent, opacity: 0.45 }} />
      ) : (
        <Reanimated.View style={[{ position: 'absolute', width: 60, height: 60, borderRadius: 30, backgroundColor: C.accent }, ring]} />
      )}
      <View style={[{ width: 17, height: 17, borderRadius: 9, backgroundColor: C.accent, borderWidth: 3, borderColor: C.mapBg }, C.shadow] as object} />
    </View>
  );
}

function toPath(pts: Pt[]) {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
}

function StartMark({ x, y }: { x: number; y: number }) {
  const C = useColors();
  return (
    <>
      <Path d={`M${x.toFixed(1)},${(y - 2).toFixed(1)} L${x.toFixed(1)},${(y - 10).toFixed(1)}`} stroke={C.mapRoute} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={x} cy={y - 14} r={4.8} fill={C.mapBg} stroke={C.mapRoute} strokeWidth={2.2} />
    </>
  );
}

/**
 * GPS tracks start as a point, which makes the ink route invisible just when the
 * runner most needs confirmation. Give a tiny trace a 28 pt tail, in the direction
 * of travel when we know it, without changing the underlying track data.
 */
function visibleRunPath(run: Pt[], planned: Pt[]): Pt[] {
  if (run.length < 2) {
    if (!run.length) return run;
    const end = run[run.length - 1];
    const d = direction(end, end, planned);
    const tail: Pt = [end[0] - d[0] * 28, end[1] - d[1] * 28];
    return [tail, end];
  }
  let length = 0;
  for (let i = 1; i < run.length; i++) length += Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]);
  if (length >= 28) return run;
  const end = run[run.length - 1];
  const d = direction(run[0], end, planned);
  const tail: Pt = [end[0] - d[0] * 28, end[1] - d[1] * 28];
  return [tail, end];
}

function direction(start: Pt, end: Pt, planned: Pt[]): Pt {
  let dx = end[0] - start[0];
  let dy = end[1] - start[1];
  if (Math.hypot(dx, dy) < 0.5 && planned.length > 1) {
    dx = planned[1][0] - planned[0][0];
    dy = planned[1][1] - planned[0][1];
  }
  if (Math.hypot(dx, dy) < 0.5) return [1, 0];
  const len = Math.hypot(dx, dy);
  return [dx / len, dy / len];
}

/** A quiet, made-up street map: a park, a river and a tilted street grid. */
function drawStreets(w: number, h: number, routePark: boolean, C: Palette) {
  const r = rng(7);
  const tilt = 0.32;
  const cos = Math.cos(tilt), sin = Math.sin(tilt);
  const rot = (x: number, y: number): Pt => [w / 2 + (x - w / 2) * cos - (y - h / 2) * sin, h / 2 + (x - w / 2) * sin + (y - h / 2) * cos];
  const lines: string[] = [];
  const major: string[] = [];
  const ext = Math.max(w, h) * 0.9;
  for (let x = -ext; x < w + ext; x += 44 + r() * 36) {
    const a = rot(x, -ext), b = rot(x, h + ext);
    (r() < 0.16 ? major : lines).push(`M${a[0].toFixed(1)},${a[1].toFixed(1)} L${b[0].toFixed(1)},${b[1].toFixed(1)}`);
  }
  for (let y = -ext; y < h + ext; y += 40 + r() * 34) {
    const a = rot(-ext, y), b = rot(w + ext, y);
    (r() < 0.16 ? major : lines).push(`M${a[0].toFixed(1)},${a[1].toFixed(1)} L${b[0].toFixed(1)},${b[1].toFixed(1)}`);
  }
  const park = `M${w * 0.18},${h * 0.3} C${w * 0.3},${h * 0.12} ${w * 0.72},${h * 0.14} ${w * 0.82},${h * 0.34} C${w * 0.92},${h * 0.56} ${w * 0.78},${h * 0.86} ${w * 0.5},${h * 0.84} C${w * 0.24},${h * 0.82} ${w * 0.06},${h * 0.52} ${w * 0.18},${h * 0.3} Z`;
  const river = `M${-20},${h * 0.92} C${w * 0.3},${h * 0.78} ${w * 0.55},${h * 1.02} ${w + 20},${h * 0.86}`;
  return (
    <>
      <Path d={lines.join(' ')} stroke={C.mapStreet} strokeOpacity={0.75} strokeWidth={1.2} fill="none" />
      <Path d={major.join(' ')} stroke={C.mapStreet} strokeOpacity={0.85} strokeWidth={3.2} fill="none" />
      {!routePark && <Path d={park} fill={C.mapPark} stroke={C.mapPlanned} strokeWidth={0.8} />}
      <Path d={river} stroke={C.mapWater} strokeOpacity={0.8} strokeWidth={16} fill="none" strokeLinecap="round" />
    </>
  );
}
