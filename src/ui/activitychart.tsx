import { useState } from 'react';
import { LayoutChangeEvent, StyleProp, View, ViewStyle } from 'react-native';
import Svg, { G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { niceMax } from '../core/activity';
import { useColors } from './appearance';

const SVG_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", system-ui, sans-serif';
const TABULAR = '"tnum"';
const AXIS_W = 40;
const LABEL_H = 20;

/**
 * Period bars on light gridlines with the scale on the right: top, middle and "0 mi".
 * The bar holding today is ink, the rest are quiet. Values are already in the user's unit.
 */
export function ActivityBars({ values, labels, current, unit, height = 168, style }: { values: number[]; labels: string[]; current: number; unit: string; height?: number; style?: StyleProp<ViewStyle> }) {
  const C = useColors();
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(Math.round(e.nativeEvent.layout.width));

  const top = niceMax(Math.max(...values, 0));
  const plotW = Math.max(1, w - AXIS_W);
  const plotTop = 8;
  const plotH = Math.max(1, height - LABEL_H - plotTop);
  const base = plotTop + plotH;
  const n = Math.max(1, values.length);
  const slot = plotW / n;
  const bw = Math.max(2, Math.min(n > 20 ? slot * 0.62 : slot * 0.5, 22));
  const fmtTick = (v: number) => (v >= 10 || v % 1 === 0 ? String(Math.round(v)) : v.toFixed(1));
  const grid = [top, top / 2, 0];

  return (
    <View style={[{ height }, style]} onLayout={onLayout} accessibilityLabel={`Chart, highest bar ${fmtTick(Math.max(...values, 0))} ${unit}`}>
      {w > 0 && (
        <Svg width={w} height={height}>
          {grid.map((g, i) => {
            const y = base - (g / top) * plotH;
            return (
              <G key={i}>
                <Line x1={0} x2={plotW} y1={y} y2={y} stroke={i === 2 ? C.line2 : C.line} strokeWidth={1} />
                <SvgText fontFamily={SVG_FONT} x={plotW + 6} y={y + 4} fontSize={11} fill={C.grey} fontFeatureSettings={TABULAR}>
                  {i === 2 ? `0 ${unit}` : fmtTick(g)}
                </SvgText>
              </G>
            );
          })}
          {values.map((v, i) => {
            const h = v > 0 ? Math.max(3, (v / top) * plotH) : 0;
            const x = i * slot + (slot - bw) / 2;
            return (
              <G key={i}>
                {h > 0 && <Rect x={x} y={base - h} width={bw} height={h} rx={Math.min(4, bw / 2)} fill={i === current ? C.ink : C.quiet} />}
                {labels[i] ? (
                  <SvgText fontFamily={SVG_FONT} x={x + bw / 2} y={height - 4} fontSize={11} fill={i === current ? C.ink : C.grey} fontWeight={i === current ? '700' : '500'} textAnchor="middle" fontFeatureSettings={TABULAR}>
                    {labels[i]}
                  </SvgText>
                ) : null}
              </G>
            );
          })}
        </Svg>
      )}
    </View>
  );
}
