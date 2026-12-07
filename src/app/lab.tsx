import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { type LabResult, summarize, suggestedVariant, type Variant } from '@/core/abtest';
import { analyzeLog, rankFilters, type TrackLog } from '@/core/filters';
import { armTrackRun, clearLogs, getGpsMode, GPS_MODES, type GpsMode, loadLogs, setGpsMode } from '@/state/gps';
import { lab } from '@/state/lab';
import { useStore } from '@/state/store';
import { useColors } from '@/ui/appearance';
import { useFrame } from '@/ui/frame';
import { Button, Card, Press, Row, T, tap } from '@/ui/kit';

/** 4 laps of lane 1 on a 400 m track. */
const TRACK_M = 1600;
const TESTERS = [1, 2, 3, 4, 5, 6];
const TRACK_STEPS = [
  'Stand on the finish line in lane 1.',
  'Tap Start track run, wait for 3 GPS bars, then Start.',
  'Lock the phone. Run 4 laps in lane 1.',
  'Stop on the line, unlock, finish the run.',
  'Switch GPS mode and repeat for battery.',
];

/**
 * Test lab. Two tests the owner runs before changing the app:
 * 1. Onboarding A/B: classmates set up and start today's run, timed automatically.
 * 2. Track test: 4 laps with the phone locked, replayed through each GPS filter.
 */
export default function Lab() {
  const { state, dispatch } = useStore();
  const frame = useFrame();
  const C = useColors();
  const params = useLocalSearchParams<{ done?: string }>();
  const [results, setResults] = useState<LabResult[]>([]);
  const [logs, setLogs] = useState<TrackLog[]>([]);
  const [tester, setTester] = useState(1);
  const [variant, setVariant] = useState<Variant>('A');
  const [mode, setMode] = useState<GpsMode>('best');
  const [restored, setRestored] = useState(false);

  const refresh = useCallback(async () => {
    const [r, l, m] = await Promise.all([lab.results(), loadLogs(), getGpsMode()]);
    setResults(r);
    setLogs(l.filter((x) => x.track));
    setMode(m);
    return r;
  }, []);

  // A finished or abandoned try leaves test data in the app. Put the owner's data back.
  useEffect(() => {
    (async () => {
      if (!lab.current) {
        const real = await lab.takeBackup();
        if (real) {
          dispatch({ type: 'demoSeeded', state: real });
          setRestored(true);
        }
      }
      const r = await refresh();
      const next = r.length ? Math.max(...r.map((x) => x.tester)) : 1;
      const t = r.filter((x) => x.tester === next).length >= 2 ? next + 1 : next;
      setTester(t);
      setVariant(suggestedVariant(r, t));
    })();
  }, []);

  const pickTester = (t: number) => {
    setTester(t);
    setVariant(suggestedVariant(results, t));
  };

  const startTest = async () => {
    await lab.begin(variant, tester, state);
    tap('heavy');
    dispatch({ type: 'reset' });
    router.replace('/onboarding');
  };

  const sum = summarize(results);
  const reports = logs.map((l) => ({ log: l, rep: analyzeLog(l, TRACK_M) }));
  const ranked = rankFilters(reports.map((x) => x.rep));
  const batteryBy = (m: GpsMode) => {
    const xs = reports.filter((x) => x.log.mode === m && x.rep.batteryPerHourPct !== undefined).map((x) => x.rep.batteryPerHourPct!);
    return xs.length ? { n: xs.length, perHour: xs.reduce((a, b) => a + b, 0) / xs.length } : undefined;
  };
  const done = params.done ? Number(params.done) : undefined;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: frame.insets.top + 14, paddingBottom: frame.insets.bottom + 48, paddingHorizontal: 16, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <Row style={{ justifyContent: 'space-between', paddingHorizontal: 2 }}>
        <T style={{ fontSize: 34, fontWeight: '800', letterSpacing: -1.2 }}>Test lab</T>
        <Press onPress={() => router.replace('/you')} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Close">
          <Ionicons name="close" size={19} color={C.ink2} />
        </Press>
      </Row>

      {done !== undefined && (
        <Card style={{ padding: 20 }}>
          <T style={{ color: C.grey, fontSize: 13, fontWeight: '700' }}>Try saved</T>
          <T style={{ fontSize: 44, fontWeight: '800', letterSpacing: -1.5, marginTop: 6, fontVariant: ['tabular-nums'] }}>{`${done.toFixed(1)} s`}</T>
          <T style={{ color: C.grey, marginTop: 4 }}>{restored ? 'Your own data is back.' : 'Hand the phone back to the owner.'}</T>
        </Card>
      )}

      <Card style={{ padding: 20 }}>
        <SectionTitle title="Onboarding test" sub="Times setup until the tester taps Start" />
        <T style={{ color: C.grey, fontSize: 14, marginTop: 12, lineHeight: 21 }}>{'Say only: "Set up the app and start today\'s run." Don\'t help. Each tester does both versions; the order flips each time. Your data is saved first and put back after.'}</T>

        <FieldLabel>Tester</FieldLabel>
        <ChoiceTrack>
          {TESTERS.map((t) => (
            <Choice key={t} selected={tester === t} compact onPress={() => pickTester(t)}>
              <T style={{ fontWeight: tester === t ? '800' : '600', fontSize: 14, color: tester === t ? C.ink : C.grey }}>{t}</T>
            </Choice>
          ))}
        </ChoiceTrack>

        <FieldLabel>Version</FieldLabel>
        <ChoiceTrack>
          {(['A', 'B'] as const).map((v) => (
            <Choice key={v} selected={variant === v} onPress={() => setVariant(v)}>
              <T style={{ fontWeight: variant === v ? '800' : '600', fontSize: 15, color: variant === v ? C.ink : C.grey }}>{v === 'A' ? 'A: full setup' : 'B: quick start'}</T>
              <T style={{ fontSize: 12, marginTop: 3, color: C.grey, textAlign: 'center' }}>{v === 'A' ? '8 screens, then Today' : 'Goal, 1 question, run'}</T>
            </Choice>
          ))}
        </ChoiceTrack>
        <Button label={`Start: tester ${tester}, version ${variant}`} style={{ marginTop: 18 }} onPress={startTest} />

        {results.length > 0 && (
          <View style={{ marginTop: 20, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }}>
            <T style={{ fontWeight: '800', fontSize: 18, letterSpacing: -0.3 }}>{sum.verdict}</T>
            <T style={{ color: C.grey, fontSize: 13, marginTop: 4, lineHeight: 19 }}>{`Median A: ${sum.a.median !== undefined ? sum.a.median.toFixed(1) + ' s' : '-'} (${sum.a.n})   Median B: ${sum.b.median !== undefined ? sum.b.median.toFixed(1) + ' s' : '-'} (${sum.b.n})`}</T>
            <View style={{ marginTop: 8 }}>
              {results.map((r, i) => (
                <View key={i}>
                  <View style={{ minHeight: 52, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T style={{ fontWeight: '700' }}>{`Tester ${r.tester} · ${r.variant}`}</T>
                      <T style={{ color: C.grey, fontSize: 12, marginTop: 2 }}>{`${r.backs} back${r.backs === 1 ? '' : 's'}${r.explored ? ' · used sample data' : ''}`}</T>
                    </View>
                    <T style={{ fontWeight: '800', fontVariant: ['tabular-nums'] }}>{`${r.seconds.toFixed(1)} s`}</T>
                  </View>
                  {i < results.length - 1 && <Hairline inset={0} />}
                </View>
              ))}
            </View>
            <Row style={{ gap: 10, marginTop: 12 }}>
              <Button kind="secondary" label="Share results" style={{ flex: 1 }} onPress={() => Share.share({ message: JSON.stringify(results) })} />
              <Button kind="ghost" label="Clear" style={{ flex: 1 }} onPress={() => lab.clearResults().then(refresh)} />
            </Row>
          </View>
        )}
      </Card>

      <Card style={{ padding: 20 }}>
        <SectionTitle title="Track test" sub={`4 laps in lane 1 = ${TRACK_M} m, phone locked`} />
        <View style={{ marginTop: 12, gap: 8 }}>
          {TRACK_STEPS.map((step, i) => (
            <View key={step} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <T style={{ color: C.grey, width: 18, fontSize: 14, fontVariant: ['tabular-nums'] }}>{i + 1}</T>
              <T style={{ color: C.grey, flex: 1, fontSize: 14, lineHeight: 21 }}>{step}</T>
            </View>
          ))}
        </View>

        <FieldLabel>GPS mode for the next run</FieldLabel>
        <ChoiceTrack>
          {(Object.keys(GPS_MODES) as GpsMode[]).map((m) => (
            <Choice
              key={m}
              selected={mode === m}
              onPress={() => {
                setMode(m);
                setGpsMode(m);
              }}>
              <T style={{ fontWeight: mode === m ? '800' : '600', fontSize: 15, color: mode === m ? C.ink : C.grey }}>{GPS_MODES[m].label}</T>
              <T style={{ fontSize: 12, marginTop: 3, color: C.grey, textAlign: 'center', lineHeight: 16 }}>{GPS_MODES[m].blurb}</T>
            </Choice>
          ))}
        </ChoiceTrack>
        <Button
          label="Start track run"
          style={{ marginTop: 18 }}
          onPress={() => {
            armTrackRun();
            router.push('/run/live');
          }}
        />

        {reports.length > 0 && (
          <View style={{ marginTop: 20, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }}>
            <T style={{ fontWeight: '800', fontSize: 18, letterSpacing: -0.3 }}>{`Best filter: ${ranked[0].label}, off by ${ranked[0].meanAbsPct.toFixed(1)}% on average`}</T>
            <View style={{ marginTop: 8 }}>
              {ranked.map((f, i) => (
                <View key={f.id}>
                  <Row style={{ minHeight: 36, justifyContent: 'space-between' }}>
                    <T style={{ flex: 1, color: C.ink2 }}>{f.label}</T>
                    <T style={{ fontWeight: '800', fontVariant: ['tabular-nums'] }}>{`${f.meanAbsPct.toFixed(1)}%`}</T>
                  </Row>
                  {i < ranked.length - 1 && <Hairline inset={0} />}
                </View>
              ))}
            </View>

            <T style={{ color: C.grey, fontSize: 13, fontWeight: '700', marginTop: 16 }}>Battery per hour</T>
            <View style={{ marginTop: 4 }}>
              {(Object.keys(GPS_MODES) as GpsMode[]).map((m) => {
                const b = batteryBy(m);
                return (
                  <Row key={m} style={{ minHeight: 30, justifyContent: 'space-between' }}>
                    <T style={{ color: C.grey }}>{GPS_MODES[m].label}</T>
                    <T style={{ color: C.ink2, fontSize: 14, fontVariant: ['tabular-nums'] }}>{b ? `${b.perHour.toFixed(1)}%/h · ${b.n} run${b.n === 1 ? '' : 's'}` : 'no runs yet'}</T>
                  </Row>
                );
              })}
            </View>

            {reports.map(({ log, rep }) => (
              <View key={log.runId} style={{ marginTop: 16, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }}>
                <T style={{ fontWeight: '700' }}>{`${new Date(log.startedAt).toLocaleString()} · ${GPS_MODES[log.mode as GpsMode]?.label ?? log.mode}`}</T>
                <T style={{ color: log.how === 'background' && rep.longestGapS <= 10 ? C.grey : C.danger, fontSize: 13, marginTop: 4, lineHeight: 18 }}>{`${rep.minutes.toFixed(1)} min · ${rep.fixes} fixes · longest gap ${rep.longestGapS} s · ${log.how === 'background' ? 'kept going when locked' : 'stopped when locked'}`}</T>
                <T style={{ color: C.grey, fontSize: 13, marginTop: 2, lineHeight: 18 }}>{`Battery ${rep.batteryUsedPct !== undefined ? `${rep.batteryUsedPct.toFixed(0)}% used` : 'unknown'}${log.lowPower ? ' · Low Power Mode on' : ''} · median accuracy ${rep.medianAcc.toFixed(0)} m`}</T>
                <View style={{ marginTop: 8 }}>
                  {rep.rows.map((x) => (
                    <Row key={x.id} style={{ minHeight: 28, justifyContent: 'space-between' }}>
                      <T style={{ flex: 1, fontSize: 14, color: C.ink2 }}>{x.label}</T>
                      <T style={{ fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{`${Math.round(x.distanceM)} m (${x.errorM >= 0 ? '+' : ''}${x.errorPct.toFixed(1)}%)`}</T>
                    </Row>
                  ))}
                </View>
              </View>
            ))}
            <Row style={{ gap: 10, marginTop: 16 }}>
              <Button kind="secondary" label="Share raw logs" style={{ flex: 1 }} onPress={() => Share.share({ message: JSON.stringify(logs) })} />
              <Button kind="ghost" label="Clear" style={{ flex: 1 }} onPress={() => clearLogs().then(refresh)} />
            </Row>
          </View>
        )}
      </Card>
    </ScrollView>
  );
}

function SectionTitle({ title, sub }: { title: string; sub: string }) {
  const C = useColors();
  return (
    <View>
      <T style={{ fontSize: 20, fontWeight: '800', letterSpacing: -0.5 }}>{title}</T>
      <T style={{ color: C.grey, fontSize: 14, marginTop: 2 }}>{sub}</T>
    </View>
  );
}

function FieldLabel({ children }: { children: ReactNode }) {
  const C = useColors();
  return <T style={{ color: C.grey, fontSize: 13, fontWeight: '700', marginTop: 18, marginBottom: 8 }}>{children}</T>;
}

function ChoiceTrack({ children }: { children: ReactNode }) {
  const C = useColors();
  return <View style={{ flexDirection: 'row', backgroundColor: C.fill, borderRadius: 18, padding: 3, gap: 3 }}>{children}</View>;
}

function Choice({ selected, onPress, compact, children }: { selected: boolean; onPress: () => void; compact?: boolean; children: ReactNode }) {
  const C = useColors();
  return (
    <Press
      onPress={onPress}
      haptic={false}
      style={{
        flex: 1,
        minHeight: compact ? 38 : 62,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 7,
        paddingVertical: compact ? 0 : 8,
        backgroundColor: selected ? (C.scheme === 'dark' ? C.line2 : C.card) : 'transparent',
        borderWidth: selected ? StyleSheet.hairlineWidth : 0,
        borderColor: C.line2,
      }}>
      {children}
    </Press>
  );
}

function Hairline({ inset = 0 }: { inset?: number }) {
  const C = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginLeft: inset }} />;
}
