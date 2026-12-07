import { useEffect, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, Platform, View, ViewStyle, StyleProp } from 'react-native';
import Svg, { Circle, G, Defs, LinearGradient, Path, Stop, Line, Rect, Text as SvgText } from 'react-native-svg';
import type { GridCell } from '../core/coach';
import type { LatLng } from '../core/types';
import { useColors } from './appearance';
import { T } from './kit';

const SVG_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", system-ui, sans-serif';

function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [w, setW] = useState(0);
  return [w, (e) => setW(Math.round(e.nativeEvent.layout.width))];
}

/** Smooth path through points (Catmull-Rom to Bezier). */
function smooth(pts: [number, number][]): string {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/** The grey hill from the reference: an area chart that bleeds to the card edges. */
export function AreaChart({ values, height = 84, dots = false, labels, style }: { values: number[]; height?: number; dots?: boolean; labels?: string[]; style?: StyleProp<ViewStyle> }) {
  const C = useColors();
  const [w, onLayout] = useWidth();
  const max = Math.max(...values, 1);
  const min = Math.min(...values);
  const pad = dots ? 14 : 0;
  const top = 10;
  const h = height - (labels ? 18 : 0);
  const pts: [number, number][] = values.map((v, i) => [pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2), top + (1 - (v - min * 0.6) / (max - min * 0.6 || 1)) * (h - top - 6)]);
  const line = smooth(pts);
  return (
    <View style={style} onLayout={onLayout}>
      {w > 0 && (
        <Svg width={w} height={height}>
          <Defs>
            <LinearGradient id="g" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={C.grey} stopOpacity="0.85" />
              <Stop offset="1" stopColor={C.grey2} stopOpacity="0.45" />
            </LinearGradient>
          </Defs>
          <Path d={`${line} L${pts[pts.length - 1][0]},${h} L${pts[0][0]},${h} Z`} fill="url(#g)" />
          <Path d={line} stroke={C.ink2} strokeWidth={2.2} fill="none" strokeLinecap="round" />
          {dots && pts.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 4.5 : 3} fill={i === pts.length - 1 ? C.card : C.ink2} stroke={C.ink2} strokeWidth={2} />)}
          {labels?.map((l, i) => (
            <SvgText fontFamily={SVG_FONT} key={i} x={pts[i]?.[0] ?? 0} y={height - 3} fontSize={10.5} fill={C.grey} textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'} fontWeight="500">
              {l}
            </SvgText>
          ))}
        </Svg>
      )}
    </View>
  );
}

/** Rounded bars with values on top; the highlighted bar is black. */
export function Bars({ values, labels, highlight, height = 96, fmt = (v: number) => String(v), style, compact }: { values: number[]; labels: string[]; highlight?: number; height?: number; fmt?: (v: number) => string; style?: StyleProp<ViewStyle>; compact?: boolean }) {
  const C = useColors();
  const [w, onLayout] = useWidth();
  const max = Math.max(...values, 0.0001);
  const gap = compact ? 5 : 8;
  const bw = (w - gap * (values.length - 1)) / values.length;
  const labelH = 16;
  const valH = 15;
  const plot = height - labelH - valH;
  return (
    <View style={style} onLayout={onLayout}>
      {w > 0 && (
        <Svg width={w} height={height}>
          {values.map((v, i) => {
            const isH = i === highlight;
            const bh = v > 0 ? Math.max(isH ? 5 : 8, (v / max) * plot) : 0;
            const x = i * (bw + gap);
            const y = valH + plot - bh;
            return (
              <G key={i}>
                {v > 0 ? (
                  <Rect x={x} y={y} width={bw} height={bh} rx={compact ? 4 : 6} fill={isH ? C.ink : C.grey2} />
                ) : (
                  <Line x1={x + 2} x2={x + bw - 2} y1={valH + plot - 1} y2={valH + plot - 1} stroke={C.fill2} strokeWidth={2} strokeLinecap="round" />
                )}
                {v > 0 && (
                  <SvgText fontFamily={SVG_FONT} x={x + bw / 2} y={y - 4} fontSize={compact ? 9.5 : 11} fontWeight="700" fill={C.ink2} textAnchor="middle">
                    {fmt(v)}
                  </SvgText>
                )}
                <SvgText fontFamily={SVG_FONT} x={x + bw / 2} y={height - 2} fontSize={compact ? 9.5 : 11} fill={C.grey} textAnchor="middle" fontWeight="500">
                  {labels[i]}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      )}
    </View>
  );
}

/** 30 days as 3 rows of 10 pills: ink = ran, quiet fill = rest, dashed = missed, accent ring = today. */
export function PillGrid({ cells, animate }: { cells: GridCell[]; animate?: boolean }) {
  const C = useColors();
  const rows = [cells.slice(0, 10), cells.slice(10, 20), cells.slice(20, 30)];
  const anims = useRef(cells.map(() => new Animated.Value(animate ? 0 : 1))).current;
  useEffect(() => {
    if (!animate) return;
    Animated.stagger(18, anims.map((a) => Animated.spring(a, { toValue: 1, useNativeDriver: Platform.OS !== 'web', speed: 16, bounciness: 9 }))).start();
  }, []);
  return (
    <View style={{ gap: 7 }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 6 }}>
          {row.map((c, i) => (
            <Animated.View
              key={c.key}
              accessibilityLabel={`${c.key}: ${c.state}${c.today ? ', today' : ''}`}
              style={{
                flex: 1,
                height: 21,
                borderRadius: 11,
                backgroundColor: c.state === 'run' ? C.ink : c.state === 'missed' ? 'transparent' : C.fill,
                borderWidth: c.today ? 2.5 : c.state === 'missed' ? 1.4 : c.state === 'rest' ? 1 : 0,
                borderStyle: c.state === 'missed' && !c.today ? 'dashed' : 'solid',
                borderColor: c.today ? C.accent : c.state === 'missed' ? C.grey2 : C.line,
                opacity: anims[r * 10 + i] ?? 1,
                transform: [{ scale: (anims[r * 10 + i] ?? new Animated.Value(1)).interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

/** A route drawn as a single clean line, fitted to the box. */
export function RouteTrace({ track, height = 200, stroke, width: fixedW, strokeWidth = 3.5, dots = true, bg }: { track: LatLng[]; height?: number; stroke?: string; width?: number; strokeWidth?: number; dots?: boolean; bg?: string }) {
  const C = useColors();
  const lineColor = stroke ?? C.mapRoute;
  const [mw, onLayout] = useWidth();
  const w = fixedW ?? mw;
  if (track.length < 2) return <View style={{ height }} onLayout={onLayout} />;
  const lat0 = track[0][0];
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xs = track.map((p) => p[1] * k);
  const ys = track.map((p) => -p[0]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const pad = strokeWidth * 3 + 6;
  const scale = Math.min((w - pad * 2) / (maxX - minX || 1e-9), (height - pad * 2) / (maxY - minY || 1e-9));
  const ox = (w - (maxX - minX) * scale) / 2;
  const oy = (height - (maxY - minY) * scale) / 2;
  const P = xs.map((x, i) => [ox + (x - minX) * scale, oy + (ys[i] - minY) * scale]);
  const d = P.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const s = P[0];
  const e = P[P.length - 1];
  return (
    <View onLayout={fixedW ? undefined : onLayout} style={{ height, width: fixedW, backgroundColor: bg }}>
      {w > 0 && (
        <Svg width={w} height={height}>
          <Path d={d} stroke={lineColor} strokeOpacity={0.12} strokeWidth={strokeWidth * 3.2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <Path d={d} stroke={lineColor} strokeWidth={strokeWidth} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {dots && (
            <>
              <Circle cx={s[0]} cy={s[1]} r={strokeWidth * 1.9} fill={C.good} stroke={C.card} strokeWidth={2.5} />
              <Circle cx={e[0]} cy={e[1]} r={strokeWidth * 1.9} fill={lineColor} stroke={C.card} strokeWidth={2.5} />
            </>
          )}
        </Svg>
      )}
    </View>
  );
}

export function ProgressDots({ value, start, goal }: { value: number; start: number; goal: number }) {
  const C = useColors();
  // A dashed track with a dot showing where you are between where you started and your goal.
  const span = start - goal || 1;
  const p = Math.min(1, Math.max(0, (start - value) / span));
  return (
    <View style={{ height: 18, justifyContent: 'center' }}>
      <View style={{ borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: C.grey2 }} />
      <View style={{ position: 'absolute', left: 0, width: `${p * 100}%`, height: 3, borderRadius: 2, backgroundColor: C.ink }} />
      <View style={{ position: 'absolute', left: `${p * 100}%`, marginLeft: -7, width: 14, height: 14, borderRadius: 7, backgroundColor: C.card, borderWidth: 3, borderColor: C.ink }} />
      <View style={{ position: 'absolute', right: 0, width: 8, height: 8, borderRadius: 4, backgroundColor: C.good }} />
    </View>
  );
}

export { T };
