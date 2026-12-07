import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleProp, View, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { rng } from '../core/demo';
import type { LatLng } from '../core/types';
import { useColors } from './appearance';
import type { Palette } from './theme';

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
  }, [planned, track.length > 1, here !== undefined, w, h, padTop, padBottom]);

  const streets = useMemo(() => (w && h ? drawStreets(w, h, !!(planned && planned.length > 2), C) : null), [w, h, !!planned, C]);

  const plannedD = frame && planned && planned.length > 2 ? toPath(planned.map(frame)) : '';
  const ranD = frame && track.length > 1 ? toPath([...track, ...(here ? [here] : [])].map(frame)) : '';
  const start = frame && (track[0] ?? planned?.[0]) ? frame((track[0] ?? planned![0]) as LatLng) : null;
  const dot = frame && (here ?? track[track.length - 1]) ? frame((here ?? track[track.length - 1]) as LatLng) : null;

  return (
    <View
      style={[{ borderRadius: 28, overflow: 'hidden', backgroundColor: C.mapBg }, style]}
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
          {plannedD ? <Path d={plannedD + ' Z'} fill={C.mapPlanned} fillOpacity={0.1} stroke={C.mapPlanned} strokeOpacity={0.16} strokeWidth={34} strokeLinejoin="round" /> : null}
          {plannedD ? <Path d={plannedD} stroke={C.mapPlanned} strokeOpacity={0.75} strokeWidth={3} strokeDasharray="2 7" strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
          {ranD ? (
            <>
              <Path d={ranD} stroke={C.mapRoute} strokeOpacity={0.14} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <Path d={ranD} stroke={C.mapRoute} strokeOpacity={0.3} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <Path d={ranD} stroke={C.mapRoute} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </>
          ) : null}
          {start ? <Circle cx={start[0]} cy={start[1]} r={5} fill={C.mapRoute} stroke={C.mapBg} strokeWidth={2.5} /> : null}
          <Rect x={0} y={0} width={w} height={h} fill="url(#vig)" />
        </Svg>
      )}
      {dot && <Pulse x={dot[0]} y={dot[1]} />}
    </View>
  );
}

function Pulse({ x, y }: { x: number; y: number }) {
  const C = useColors();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 1600, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x - 30, top: y - 30, width: 60, height: 60, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: 60, height: 60, borderRadius: 30, backgroundColor: C.accent, opacity: a.interpolate({ inputRange: [0, 1], outputRange: [0.28, 0] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }) }] }} />
      <View style={[{ width: 18, height: 18, borderRadius: 9, backgroundColor: C.accent, borderWidth: 3, borderColor: C.mapBg }, C.shadow] as object} />
    </View>
  );
}

function toPath(pts: Pt[]) {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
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
  for (let x = -ext; x < w + ext; x += 34 + r() * 30) {
    const a = rot(x, -ext), b = rot(x, h + ext);
    (r() < 0.18 ? major : lines).push(`M${a[0].toFixed(1)},${a[1].toFixed(1)} L${b[0].toFixed(1)},${b[1].toFixed(1)}`);
  }
  for (let y = -ext; y < h + ext; y += 30 + r() * 28) {
    const a = rot(-ext, y), b = rot(w + ext, y);
    (r() < 0.18 ? major : lines).push(`M${a[0].toFixed(1)},${a[1].toFixed(1)} L${b[0].toFixed(1)},${b[1].toFixed(1)}`);
  }
  const park = `M${w * 0.18},${h * 0.3} C${w * 0.3},${h * 0.12} ${w * 0.72},${h * 0.14} ${w * 0.82},${h * 0.34} C${w * 0.92},${h * 0.56} ${w * 0.78},${h * 0.86} ${w * 0.5},${h * 0.84} C${w * 0.24},${h * 0.82} ${w * 0.06},${h * 0.52} ${w * 0.18},${h * 0.3} Z`;
  const river = `M${-20},${h * 0.92} C${w * 0.3},${h * 0.78} ${w * 0.55},${h * 1.02} ${w + 20},${h * 0.86}`;
  return (
    <>
      <Path d={lines.join(' ')} stroke={C.mapStreet} strokeWidth={2} fill="none" />
      <Path d={major.join(' ')} stroke={C.mapStreet} strokeWidth={5} fill="none" />
      {!routePark && <Path d={park} fill={C.mapPark} stroke={C.mapPlanned} strokeWidth={1} />}
      <Path d={river} stroke={C.mapWater} strokeWidth={22} fill="none" strokeLinecap="round" />
    </>
  );
}
