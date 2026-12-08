import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { COOLDOWN, WARMUP } from '@/core/library';
import { useStore } from '@/state/store';
import { markWarmed } from '@/state/warmed';
import { makeStyles, useColors } from '@/ui/appearance';
import { useFrame } from '@/ui/frame';
import { Button, Eyebrow, Press, Row, T, tap } from '@/ui/kit';

/** Guided dynamic warm-up (or cool-down): one drill at a time with a timer and a spoken cue. */
export default function Warmup() {
  const { state } = useStore();
  const frame = useFrame();
  const C = useColors();
  const styles = useStyles();
  const params = useLocalSearchParams<{ sessionId?: string; workoutId?: string; mode?: string }>();
  const cool = params.mode === 'cooldown';
  const drills = cool ? COOLDOWN : WARMUP;
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(drills[0].seconds);
  const [paused, setPaused] = useState(false);
  const drill = drills[i];
  const voice = state.profile?.voice ?? true;

  const done = () => {
    Speech.stop();
    if (!cool) markWarmed();
    router.back();
  };
  const next = () => {
    if (i + 1 >= drills.length) return done();
    tap('medium');
    setI(i + 1);
    setLeft(drills[i + 1].seconds);
  };
  // Opens a YouTube search for the current drill's form.
  const watchVideo = () => {
    Linking.openURL(`https://www.youtube.com/results?search_query=${encodeURIComponent(`${drill.name} exercise proper form`)}`);
  };

  useEffect(() => {
    if (voice) Speech.speak(`${drill.name}. ${drill.cue}`, { rate: 1 });
  }, [i]);
  useEffect(() => {
    if (paused) return;
    if (left <= 0) return next();
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left, paused]);

  const size = 252;
  const r = 116;
  const circ = 2 * Math.PI * r;
  const p = 1 - left / drill.seconds;
  return (
    <View style={[styles.screen, { paddingTop: frame.insets.top + 10, paddingBottom: frame.insets.bottom + 16 }]}>
      <View style={styles.content}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Press onPress={() => router.back()} style={styles.closeBtn} accessibilityLabel="Close">
            <Ionicons name="close" size={20} color={C.ink} />
          </Press>
          <Eyebrow>{cool ? 'Cool down' : 'Warm up'}</Eyebrow>
          <Press onPress={done} style={styles.skipBtn} accessibilityLabel="Skip all">
            <T style={styles.skipText}>Skip all</T>
          </Press>
        </Row>

        <Row style={styles.segments}>
          {drills.map((_, k) => (
            <View key={k} style={[styles.segment, { backgroundColor: k < i ? C.ink : k === i ? C.accent : C.fill2 }]} />
          ))}
        </Row>

        <View style={styles.middle}>
          <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={size} height={size} style={{ position: 'absolute' }}>
              <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.fill2} strokeWidth={5} fill="none" />
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={paused ? C.grey2 : C.accent}
                strokeWidth={5}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${circ}`}
                strokeDashoffset={circ * (1 - p)}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            </Svg>
            <Ionicons name={drill.icon as never} size={25} color={C.grey} />
            <T style={[styles.timer, paused && { color: C.grey }]}>{left}</T>
            <T style={styles.seconds}>{paused ? 'paused' : 'seconds'}</T>
          </View>

          <T style={styles.count}>{`${i + 1} of ${drills.length}`}</T>
          <T style={styles.drillName}>{drill.name}</T>
          <T style={styles.cue}>{drill.cue}</T>
          <Button kind="secondary" label="Watch exercise video" icon="play" onPress={watchVideo} style={styles.video} />
          {drills[i + 1] && <T style={styles.next}>{`Next: ${drills[i + 1].name}`}</T>}
        </View>

        <Row style={{ gap: 10 }}>
          <Button kind={paused ? 'primary' : 'secondary'} label={paused ? 'Resume' : 'Pause'} onPress={() => setPaused(!paused)} style={styles.action} />
          <Button kind={paused ? 'secondary' : 'primary'} label={i + 1 >= drills.length ? (cool ? 'Done' : 'Start run') : 'Next'} onPress={next} style={styles.action} />
        </Row>
      </View>
    </View>
  );
}

const useStyles = makeStyles((C) => ({
  screen: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 22 },
  content: { flex: 1, maxWidth: 520, width: '100%', alignSelf: 'center' },
  closeBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  skipBtn: { minWidth: 64, height: 40, alignItems: 'center', justifyContent: 'center' },
  skipText: { color: C.ink2, fontWeight: '600', fontSize: 15 },
  segments: { gap: 5, marginTop: 20 },
  segment: { flex: 1, height: 3, borderRadius: 2 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 22 },
  timer: { color: C.ink, fontSize: 82, lineHeight: 88, fontWeight: '800', letterSpacing: -3.4, fontVariant: ['tabular-nums'], marginTop: 2 },
  seconds: { color: C.grey, fontSize: 14, marginTop: -3 },
  count: { color: C.grey, marginTop: 26, fontSize: 13, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
  drillName: { color: C.ink, fontSize: 36, lineHeight: 40, fontWeight: '800', letterSpacing: -1.4, marginTop: 5, textAlign: 'center' },
  cue: { color: C.ink2, fontSize: 17, lineHeight: 24, marginTop: 8, textAlign: 'center', maxWidth: 320 },
  video: { marginTop: 16 },
  next: { color: C.grey, marginTop: 18, fontSize: 15 },
  action: { flex: 1, height: 62, borderRadius: 31 },
}));
