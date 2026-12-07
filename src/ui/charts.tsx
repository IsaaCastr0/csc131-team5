import { useEffect, useId, useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleProp, View, ViewStyle } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import type { GridCell } from '../core/coach';
import { rng } from '../core/demo';
import type { LatLng } from '../core/types';
import { useColors } from './appearance';
import { T } from './kit';
import type { Palette } from './theme';

const SVG_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", system-ui, sans-serif';
const TABULAR = '"tnum"';

function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [w, setW] = useState(0);
  return [w, (e) => setW(Math.round(e.nativeEvent.layout.width))];
}

function areaDomain(values: number[]): [number, number] {
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  const roughSpan = max - min || Math.max(Math.abs(max), 0.0001);
  const floor = Math.max(max * 1.02, 0.0001);
  return [min, Math.max(floor, max + roughSpan * 0.08)];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Smooth path through points (Catmull-Rom to Bezier). */
function smooth(pts: [number, number][]): string {
  if (pts.length < 2) return '';
  const rounded = pts.map(([x, y]) => [round1(x), round1(y)] as [number, number]);
  const q: [number, number][] = [rounded[0]];
  for (let i = 1; i < rounded.length - 1; i++) {
    const point = rounded[i];
    const last = q[q.length - 1];
    const dx = point[0] - last[0];
    const dy = point[1] - last[1];
    if (dx * dx + dy * dy >= 1) q.push(point);
  }
  const end = rounded[rounded.length - 1];
  const last = q[q.length - 1];
  if (end[0] !== last[0] || end[1] !== last[1]) q.push(end);
  if (q.length < 2) return '';

  let d = `M${q[0][0]},${q[0][1]}`;
  for (let i = 0; i < q.length - 1; i++) {
    const p0 = q[i - 1] ?? q[i];
    const p1 = q[i];
    const p2 = q[i + 1];
    const p3 = q[i + 2] ?? p2;
    const c1 = [round1(p1[0] + (p2[0] - p0[0]) / 6), round1(p1[1] + (p2[1] - p0[1]) / 6)];
    const c2 = [round1(p2[0] - (p3[0] - p1[0]) / 6), round1(p2[1] - (p3[1] - p1[1]) / 6)];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/** A quiet area trend: thin ink line, a whisper of fill, and accent only on the latest point. */
export function AreaChart({ values, height = 84, dots = false, labels, style, classic }: { values: number[]; height?: number; dots?: boolean; labels?: string[]; style?: StyleProp<ViewStyle>; /** the grey hill of the classic Today card: bleeds to the card edges */ classic?: boolean }) {
  const C = useColors();
  const [w, onLayout] = useWidth();
  const gradientId = `area-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (!values.length) return <View style={style} onLayout={onLayout} />;

  const labelH = labels ? 17 : 0;
  const top = 8;
  const base = height - labelH - (classic ? 0 : 4);
  const plot = Math.max(1, base - top);
  const [min, domainMax] = areaDomain(values);
  const span = domainMax - min || 1;
  const pad = dots ? 12 : classic ? 0 : 1;
  const pts: [number, number][] = values.map((v, i) => [
    pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2),
    top + (1 - (v - min) / span) * plot,
  ]);
  const line = smooth(pts);

  return (
    <View style={style} onLayout={onLayout}>
      {w > 0 && (
        <Svg width={w} height={height}>
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={classic ? C.quiet : C.ink} stopOpacity={classic ? 0.85 : 0.1} />
              <Stop offset="1" stopColor={classic ? C.grey2 : C.ink} stopOpacity={classic ? 0.45 : 0.015} />
            </LinearGradient>
          </Defs>
          {pts.length > 1 ? (
            <>
              <Path d={`${line} L${pts[pts.length - 1][0]},${base} L${pts[0][0]},${base} Z`} fill={`url(#${gradientId})`} />
              <Path d={line} stroke={C.ink2} strokeWidth={classic ? 2.2 : 1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ) : (
            <Circle cx={pts[0][0]} cy={pts[0][1]} r={3} fill={C.accent} />
          )}
          {dots &&
            pts.map(([x, y], i) => {
              const latest = i === pts.length - 1;
              return <Circle key={i} cx={x} cy={y} r={latest ? 3.5 : 2.2} fill={latest ? C.accent : C.card} stroke={latest ? C.accent : C.grey2} strokeWidth={latest ? 1.4 : 1} />;
            })}
          {labels?.map((l, i) => (
            <SvgText
              fontFamily={SVG_FONT}
              key={i}
              x={pts[i]?.[0] ?? 0}
              y={height - 3}
              fontSize={10.5}
              fill={C.grey}
              textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'}
              fontWeight="500"
              fontFeatureSettings={TABULAR}>
              {l}
            </SvgText>
          ))}
        </Svg>
      )}
    </View>
  );
}

/** Slim bars on an empty baseline; clay marks only the highlighted value. */
export function Bars({ values, labels, highlight, height = 96, fmt = (v: number) => String(v), style, compact, classic }: { values: number[]; labels: string[]; highlight?: number; height?: number; fmt?: (v: number) => string; style?: StyleProp<ViewStyle>; compact?: boolean; /** full-width rounded bars, today in ink (classic Today card) */ classic?: boolean }) {
  const C = useColors();
  const [w, onLayout] = useWidth();
  if (!values.length) return <View style={style} onLayout={onLayout} />;

  const max = Math.max(...values, 0.0001);
  const gap = compact ? 5 : 8;
  const slot = Math.max(1, (w - gap * (values.length - 1)) / values.length);
  const bw = classic ? slot : Math.min(slot, compact ? 14 : 24);
  const labelH = 16;
  const valH = compact ? 14 : 16;
  const plot = Math.max(1, height - labelH - valH - 2);
  const baseY = valH + plot;

  return (
    <View style={style} onLayout={onLayout}>
      {w > 0 && (
        <Svg width={w} height={height}>
          {values.map((v, i) => {
            const isH = i === highlight;
            const bh = v > 0 ? Math.max(classic ? (isH ? 5 : 8) : 3.5, (v / max) * plot) : 0;
            const x = i * (slot + gap) + (slot - bw) / 2;
            const y = baseY - bh;
            return (
              <G key={i}>
                {v > 0 ? (
                  <Rect x={x} y={y} width={bw} height={bh} rx={classic ? (compact ? 4 : 6) : Math.min(5, bw / 2)} fill={classic ? (isH ? C.ink : C.barIdle) : isH ? C.accent : C.quiet} />
                ) : (
                  <Line x1={x + 1} x2={x + bw - 1} y1={baseY - 0.5} y2={baseY - 0.5} stroke={classic ? C.fill2 : C.line2} strokeWidth={classic ? 2 : 1} strokeLinecap="round" opacity={classic ? 1 : 0.8} />
                )}
                {v > 0 && (
                  <SvgText
                    fontFamily={SVG_FONT}
                    x={x + bw / 2}
                    y={y - 4}
                    fontSize={compact ? 9.5 : 10.5}
                    fontWeight={classic || isH ? '700' : '500'}
                    fill={classic ? C.ink2 : isH ? C.accentInk : C.grey}
                    textAnchor="middle"
                    fontFeatureSettings={TABULAR}>
                    {fmt(v)}
                  </SvgText>
                )}
                <SvgText fontFamily={SVG_FONT} x={x + bw / 2} y={height - 2} fontSize={compact ? 9.5 : 10.5} fill={C.grey} textAnchor="middle" fontWeight="500" fontFeatureSettings={TABULAR}>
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
export function PillGrid({ cells, animate, classic }: { cells: GridCell[]; animate?: boolean; /** taller pills with the blue today ring (classic Today card) */ classic?: boolean }) {
  const rows = [cells.slice(0, 10), cells.slice(10, 20), cells.slice(20, 30)];
  return (
    <View style={{ gap: 7 }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 6 }}>
          {row.map((c, i) => (
            <Pill key={c.key} cell={c} index={r * 10 + i} animate={animate} classic={classic} />
          ))}
        </View>
      ))}
    </View>
  );
}

function Pill({ cell, index, animate, classic }: { cell: GridCell; index: number; animate?: boolean; classic?: boolean }) {
  const C = useColors();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(animate && !reduceMotion ? 0 : 1);

  useEffect(() => {
    if (!animate || reduceMotion) {
      opacity.value = 1;
      return;
    }
    opacity.value = 0;
    opacity.value = withDelay(index * 10, withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }));
  }, [animate, index, opacity, reduceMotion]);

  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Reanimated.View
      accessibilityLabel={`${cell.key}: ${cell.state}${cell.today ? ', today' : ''}`}
      style={[
        {
          flex: 1,
          height: classic ? 21 : 19,
          borderRadius: classic ? 11 : 10,
          backgroundColor: cell.state === 'run' ? C.ink : cell.state === 'missed' ? 'transparent' : C.fill,
          borderWidth: classic ? (cell.today ? 2.5 : cell.state === 'missed' ? 1.4 : cell.state === 'rest' ? 1 : 0) : cell.today ? 1.8 : cell.state === 'run' ? 0 : 1,
          borderStyle: cell.state === 'missed' && !cell.today ? 'dashed' : 'solid',
          borderColor: classic ? (cell.today ? C.today : cell.state === 'missed' ? C.grey2 : C.line2) : cell.today ? C.accent : cell.state === 'rest' ? C.quiet : C.grey2,
        },
        fade,
      ]}
    />
  );
}

/** A route drawn as a single clean line, fitted to the box. `surface` adds a faint editorial street grid. */
export function RouteTrace({
  track,
  height = 200,
  stroke,
  width: fixedW,
  strokeWidth = 3,
  dots = true,
  bg,
  surface = false,
}: {
  track: LatLng[];
  height?: number;
  stroke?: string;
  width?: number;
  strokeWidth?: number;
  dots?: boolean;
  bg?: string;
  surface?: boolean;
}) {
  const C = useColors();
  const lineColor = stroke ?? C.mapRoute;
  const [mw, onLayout] = useWidth();
  const w = fixedW ?? mw;
  const surfaceBg = bg ?? (surface ? C.mapBg : undefined);
  const streets = useMemo(() => (surface && w > 0 ? streetGrid(w, height, C) : null), [C, height, surface, w]);

  const trace = useMemo<{ d: string; s?: [number, number]; e?: [number, number] }>(() => {
    if (track.length < 2 || w <= 0) return { d: '' };
    const lat0 = track[0][0];
    const k = Math.cos((lat0 * Math.PI) / 180);
    const xs = track.map((p) => p[1] * k);
    const ys = track.map((p) => -p[0]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const pad = surface ? Math.max(14, strokeWidth * 4) : strokeWidth * 3 + 6;
    const scale = Math.min(Math.max(1, w - pad * 2) / (maxX - minX || 1e-9), Math.max(1, height - pad * 2) / (maxY - minY || 1e-9));
    const ox = (w - (maxX - minX) * scale) / 2;
    const oy = (height - (maxY - minY) * scale) / 2;
    const points: [number, number][] = xs.map((x, i) => [ox + (x - minX) * scale, oy + (ys[i] - minY) * scale]);
    return { d: smooth(points), s: points[0], e: points[points.length - 1] };
  }, [height, strokeWidth, surface, track, w]);
  const { d, s, e } = trace;

  return (
    <View onLayout={fixedW ? undefined : onLayout} style={{ height, width: fixedW, backgroundColor: surfaceBg }}>
      {w > 0 && (
        <Svg width={w} height={height}>
          {streets}
          {d ? <Path d={d} stroke={lineColor} strokeWidth={strokeWidth} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
          {dots && s && e && (
            <>
              <Circle cx={e[0]} cy={e[1]} r={Math.max(3.5, strokeWidth * 1.45)} fill={lineColor} stroke={surfaceBg ?? C.card} strokeWidth={2} />
              <Circle cx={s[0]} cy={s[1]} r={Math.max(4, strokeWidth * 1.8)} fill={C.accent} stroke={surfaceBg ?? C.card} strokeWidth={2} />
            </>
          )}
        </Svg>
      )}
    </View>
  );
}

function streetGrid(w: number, h: number, C: Palette) {
  const r = rng(17);
  const tilt = 0.3;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const rot = (x: number, y: number): [number, number] => [w / 2 + (x - w / 2) * cos - (y - h / 2) * sin, h / 2 + (x - w / 2) * sin + (y - h / 2) * cos];
  const minor: string[] = [];
  const major: string[] = [];
  const ext = Math.max(w, h) * 0.9;

  for (let x = -ext; x < w + ext; x += 86 + r() * 48) {
    const a = rot(x, -ext);
    const b = rot(x, h + ext);
    (r() < 0.16 ? major : minor).push(`M${a[0].toFixed(1)},${a[1].toFixed(1)} L${b[0].toFixed(1)},${b[1].toFixed(1)}`);
  }
  for (let y = -ext; y < h + ext; y += 82 + r() * 46) {
    const a = rot(-ext, y);
    const b = rot(w + ext, y);
    (r() < 0.16 ? major : minor).push(`M${a[0].toFixed(1)},${a[1].toFixed(1)} L${b[0].toFixed(1)},${b[1].toFixed(1)}`);
  }

  return (
    <>
      <Path d={minor.join(' ')} stroke={C.mapStreet} strokeWidth={1.5} fill="none" strokeLinecap="round" />
      <Path d={major.join(' ')} stroke={C.mapStreet} strokeWidth={4} fill="none" strokeLinecap="round" />
    </>
  );
}

export function ProgressDots({ value, start, goal, classic }: { value: number; start: number; goal: number; /** ink line, ring knob and a green goal dot (classic Today card) */ classic?: boolean }) {
  const C = useColors();
  // A dashed track with a dot showing where you are between where you started and your goal.
  const span = start - goal || 1;
  const p = Math.min(1, Math.max(0, (start - value) / span));
  if (classic)
    return (
      <View style={{ height: 18, justifyContent: 'center' }}>
        <View style={{ borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: C.line2 }} />
        <View style={{ position: 'absolute', left: 0, width: `${p * 100}%`, height: 3, borderRadius: 2, backgroundColor: C.ink }} />
        <View style={{ position: 'absolute', left: `${p * 100}%`, marginLeft: -7, width: 14, height: 14, borderRadius: 7, backgroundColor: C.card, borderWidth: 3, borderColor: C.ink }} />
        <View style={{ position: 'absolute', right: 0, width: 8, height: 8, borderRadius: 4, backgroundColor: C.good }} />
      </View>
    );
  return (
    <View style={{ height: 18, justifyContent: 'center' }}>
      <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: C.line2 }} />
      <View style={{ position: 'absolute', left: 0, width: `${p * 100}%`, height: 2, borderRadius: 1, backgroundColor: C.accent }} />
      <View style={{ position: 'absolute', left: `${p * 100}%`, marginLeft: -6, width: 12, height: 12, borderRadius: 6, backgroundColor: C.card, borderWidth: 2, borderColor: C.accent }} />
      <View style={{ position: 'absolute', right: 0, width: 2, height: 10, borderRadius: 1, backgroundColor: C.grey2 }} />
    </View>
  );
}

export { T };
