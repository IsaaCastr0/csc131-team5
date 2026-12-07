import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { COOLDOWN, WARMUP } from '@/core/library';
import { useStore } from '@/state/store';
import { markWarmed } from '@/state/warmed';
import { useFrame } from '@/ui/frame';
import { Button, Eyebrow, Press, Row, T, tap } from '@/ui/kit';
import { C } from '@/ui/theme';

/** Guided dynamic warm-up or cool-down with a timer and spoken cue. */
export default function Warmup() {
  const { state } = useStore();
  const frame = useFrame();

  const params = useLocalSearchParams<{
    sessionId?: string;
    workoutId?: string;
    mode?: string;
  }>();

  const cool = params.mode === 'cooldown';
  const drills = cool ? COOLDOWN : WARMUP;

  const [i, setI] = useState(0);
  const [left, setLeft] = useState(drills[0].seconds);
  const [paused, setPaused] = useState(false);

  const drill = drills[i];
  const voice = state.profile?.voice ?? true;

  const done = () => {
    Speech.stop();

    if (!cool) {
      markWarmed();
    }

    router.back();
  };

  const next = () => {
    if (i + 1 >= drills.length) {
      return done();
    }

    tap('medium');
    setI(i + 1);
    setLeft(drills[i + 1].seconds);
  };

  const watchVideo = () => {
    const searchText = encodeURIComponent(
      `${drill.name} exercise proper form`
    );

    Linking.openURL(
      `https://www.youtube.com/results?search_query=${searchText}`
    );
  };

  useEffect(() => {
    if (voice) {
      Speech.speak(`${drill.name}. ${drill.cue}`, {
        rate: 1,
      });
    }
  }, [i]);

  useEffect(() => {
    if (paused) {
      return;
    }

    if (left <= 0) {
      return next();
    }

    const t = setTimeout(() => {
      setLeft((l) => l - 1);
    }, 1000);

    return () => clearTimeout(t);
  }, [left, paused]);

  const size = 240;
  const r = 108;
  const circ = 2 * Math.PI * r;
  const p = 1 - left / drill.seconds;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: C.bg,
        paddingTop: frame.insets.top + 10,
        paddingBottom: frame.insets.bottom + 16,
        paddingHorizontal: 22,
      }}
    >
      <View
        style={{
          flex: 1,
          maxWidth: 520,
          width: '100%',
          alignSelf: 'center',
        }}
      >
        <Row style={{ justifyContent: 'space-between' }}>
          <Press
            onPress={() => router.back()}
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: '#fff',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={20} color={C.ink} />
          </Press>

          <Eyebrow>{cool ? 'Cool down' : 'Warm up'}</Eyebrow>

          <Press
            onPress={done}
            style={{
              height: 40,
              paddingHorizontal: 14,
              borderRadius: 20,
              backgroundColor: '#fff',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T style={{ fontWeight: '700', fontSize: 14 }}>
              Skip all
            </T>
          </Press>
        </Row>

        <Row style={{ gap: 5, marginTop: 18 }}>
          {drills.map((_, k) => (
            <View
              key={k}
              style={{
                flex: 1,
                height: 5,
                borderRadius: 3,
                backgroundColor:
                  k < i
                    ? C.ink
                    : k === i
                      ? '#9A9AA0'
                      : C.fill2,
              }}
            />
          ))}
        </Row>

        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: size,
              height: size,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Svg
              width={size}
              height={size}
              style={{ position: 'absolute' }}
            >
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={C.fill2}
                strokeWidth={12}
                fill="none"
              />

              <Circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={C.ink}
                strokeWidth={12}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${circ}`}
                strokeDashoffset={circ * (1 - p)}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            </Svg>

            <Ionicons
              name={drill.icon as never}
              size={30}
              color={C.grey}
            />

            <T
              style={{
                fontSize: 72,
                fontWeight: '800',
                letterSpacing: -3,
                fontVariant: ['tabular-nums'],
              }}
            >
              {left}
            </T>

            <T style={{ color: C.grey, marginTop: -4 }}>
              seconds
            </T>
          </View>

          <T
            style={{
              color: C.grey,
              marginTop: 30,
              fontWeight: '600',
            }}
          >
            {`${i + 1} of ${drills.length}`}
          </T>

          <T
            style={{
              fontSize: 38,
              fontWeight: '800',
              letterSpacing: -1.4,
              marginTop: 4,
              textAlign: 'center',
            }}
          >
            {drill.name}
          </T>

          <T
            style={{
              color: C.ink2,
              fontSize: 17,
              lineHeight: 24,
              marginTop: 8,
              textAlign: 'center',
              maxWidth: 320,
            }}
          >
            {drill.cue}
          </T>

          <Button
            kind="secondary"
            label="Watch exercise video"
            icon="play"
            onPress={watchVideo}
            style={{ marginTop: 16 }}
          />

          {drills[i + 1] && (
            <T style={{ color: C.grey2, marginTop: 18 }}>
              {`Next: ${drills[i + 1].name}`}
            </T>
          )}
        </View>

        <Row style={{ gap: 10 }}>
          <Button
            kind="secondary"
            label={paused ? 'Resume' : 'Pause'}
            icon={paused ? 'play' : 'pause'}
            onPress={() => setPaused(!paused)}
            style={{ flex: 1 }}
          />

          <Button
            label={
              i + 1 >= drills.length
                ? cool
                  ? 'Done'
                  : 'Start run'
                : 'Next'
            }
            onPress={next}
            style={{ flex: 1 }}
          />
        </Row>
      </View>
    </View>
  );
}
