import { useMemo, useState } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { rng } from '@/core/demo';
import { useColors } from './appearance';

/**
 * Web stand-in for the Run tab map: quiet drawn streets, no dot (web does not
 * know where you are). Never imports react-native-maps, which has no web build.
 * The native file also uses QuietMap when location is off.
 */
export function RunMap({ style }: { granted: boolean; style?: StyleProp<ViewStyle>; dotOffset?: number }) {
  return <QuietMap style={style} />;
}

/**
 * A made-up, tilted street grid with one river. Drawn, so it works offline and never shows a wrong city.
 * `dot` marks that location is on (the streets stay made up).
 */
export function QuietMap({ style, dot, dotOffset = 0 }: { style?: StyleProp<ViewStyle>; dot?: boolean; dotOffset?: number }) {
  const C = useColors();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const { w, h } = box;
  const d = useMemo(() => {
    if (!w || !h) return null;
    const r = rng(11);
    const tilt = 0.32;
    const cos = Math.cos(tilt), sin = Math.sin(tilt);
    const rot = (x: number, y: number) => [w / 2 + (x - w / 2) * cos - (y - h / 2) * sin, h / 2 + (x - w / 2) * sin + (y - h / 2) * cos].map((n) => n.toFixed(1)).join(',');
    const minor: string[] = [];
    const major: string[] = [];
    const ext = Math.max(w, h) * 0.9;
    for (let x = -ext; x < w + ext; x += 46 + r() * 40) (r() < 0.18 ? major : minor).push(`M${rot(x, -ext)} L${rot(x, h + ext)}`);
    for (let y = -ext; y < h + ext; y += 42 + r() * 36) (r() < 0.18 ? major : minor).push(`M${rot(-ext, y)} L${rot(w + ext, y)}`);
    const river = `M${-20},${(h * 0.72).toFixed(1)} C${(w * 0.35).toFixed(1)},${(h * 0.6).toFixed(1)} ${(w * 0.6).toFixed(1)},${(h * 0.86).toFixed(1)} ${w + 20},${(h * 0.7).toFixed(1)}`;
    return { minor: minor.join(' '), major: major.join(' '), river };
  }, [w, h]);
  return (
    <View style={[{ backgroundColor: C.mapBg, overflow: 'hidden' }, style]} pointerEvents="none" onLayout={(e) => setBox({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })}>
      {d && (
        <Svg width={w} height={h}>
          <Path d={d.river} stroke={C.mapWater} strokeWidth={22} fill="none" strokeLinecap="round" />
          <Path d={d.minor} stroke={C.mapStreet} strokeOpacity={0.8} strokeWidth={1.4} fill="none" />
          <Path d={d.major} stroke={C.mapStreet} strokeWidth={4} fill="none" />
        </Svg>
      )}
      {dot && w > 0 && (
        <View style={{ position: 'absolute', left: w / 2 - 22, top: h / 2 + dotOffset - 22, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(10,132,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: C.today, borderWidth: 3, borderColor: '#FFFFFF' }} />
        </View>
      )}
    </View>
  );
}
