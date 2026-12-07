import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { type LabResult, summarize, suggestedVariant, type Variant } from '@/core/abtest';
import { analyzeLog, rankFilters, type TrackLog } from '@/core/filters';
import { armTrackRun, clearLogs, getGpsMode, GPS_MODES, type GpsMode, loadLogs, setGpsMode } from '@/state/gps';
import { lab } from '@/state/lab';
import { useStore } from '@/state/store';
import { useColors } from '@/ui/appearance';
import { useFrame } from '@/ui/frame';
import { Button, Card, CardHeader, Dashed, Press, Row, T, tap } from '@/ui/kit';

/** 4 laps of lane 1 on a 400 m track. */
const TRACK_M = 1600;
const TESTERS = [1, 2, 3, 4, 5, 6];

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
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: frame.insets.top + 10, paddingBottom: frame.insets.bottom + 40, paddingHorizontal: 16, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T style={{ fontSize: 30, fontWeight: '800', letterSpacing: -1 }}>Test lab</T>
        <Press onPress={() => router.replace('/you')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Close">
          <Ionicons name="close" size={20} color={C.ink} />
        </Press>
      </Row>

      {done !== undefined && (
        <Card style={{ padding: 18, backgroundColor: C.ink }}>
          <T style={{ color: C.onInk, fontSize: 15, fontWeight: '600' }}>Try saved</T>
          <T style={{ color: C.onInk, fontSize: 44, fontWeight: '800', letterSpacing: -1.5 }}>{`${done.toFixed(1)} s`}</T>
          <T style={{ color: C.onInk2, marginTop: 4 }}>{restored ? 'Your own data is back.' : 'Hand the phone back to the owner.'}</T>
        </Card>
      )}

      <Card style={{ padding: 18 }}>
        <CardHeader icon="stopwatch" title="Onboarding test" sub="Times setup until the tester taps Start" />
        <T style={{ color: C.grey, marginTop: 10, lineHeight: 20 }}>Say only: "Set up the app and start today's run." Don't help. Each tester does both versions; the order flips each time. Your data is saved first and put back after.</T>
        <T style={{ fontWeight: '700', marginTop: 14 }}>Tester</T>
        <Row style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          {TESTERS.map((t) => (
            <Press key={t} onPress={() => pickTester(t)} style={{ width: 44, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: tester === t ? C.ink : C.fill }}>
              <T style={{ fontWeight: '700', color: tester === t ? C.onInk : C.ink }}>{t}</T>
            </Press>
          ))}
        </Row>
        <T style={{ fontWeight: '700', marginTop: 14 }}>Version</T>
        <Row style={{ gap: 8, marginTop: 8 }}>
          {(['A', 'B'] as const).map((v) => (
            <Press key={v} onPress={() => setVariant(v)} style={{ flex: 1, padding: 12, borderRadius: 14, backgroundColor: variant === v ? C.ink : C.fill }}>
              <T style={{ fontWeight: '800', color: variant === v ? C.onInk : C.ink }}>{v === 'A' ? 'A: full setup' : 'B: quick start'}</T>
              <T style={{ fontSize: 13, marginTop: 2, color: variant === v ? C.onInk2 : C.grey }}>{v === 'A' ? '6 steps, then Today' : 'Goal, 1 question, run'}</T>
            </Press>
          ))}
        </Row>
        <Button label={`Start: tester ${tester}, version ${variant}`} icon="play" style={{ marginTop: 14 }} onPress={startTest} />

        {results.length > 0 && (
          <>
            <Dashed style={{ marginVertical: 14 }} />
            <T style={{ fontWeight: '800', fontSize: 17 }}>{sum.verdict}</T>
            <T style={{ color: C.grey, marginTop: 4 }}>{`Median A: ${sum.a.median !== undefined ? sum.a.median.toFixed(1) + ' s' : '-'} (${sum.a.n})   Median B: ${sum.b.median !== undefined ? sum.b.median.toFixed(1) + ' s' : '-'} (${sum.b.n})`}</T>
            <View style={{ marginTop: 10 }}>
              {results.map((r, i) => (
                <Row key={i} style={{ paddingVertical: 6, justifyContent: 'space-between' }}>
                  <T>{`Tester ${r.tester} · ${r.variant}`}</T>
                  <T style={{ color: C.grey }}>{`${r.backs} back${r.backs === 1 ? '' : 's'}${r.explored ? ' · used sample data' : ''}`}</T>
                  <T style={{ fontWeight: '700' }}>{`${r.seconds.toFixed(1)} s`}</T>
                </Row>
              ))}
            </View>
            <Row style={{ gap: 10, marginTop: 8 }}>
              <Button kind="secondary" label="Share results" style={{ flex: 1 }} onPress={() => Share.share({ message: JSON.stringify(results) })} />
              <Button kind="ghost" label="Clear" style={{ flex: 1 }} onPress={() => lab.clearResults().then(refresh)} />
            </Row>
          </>
        )}
      </Card>

      <Card style={{ padding: 18 }}>
        <CardHeader icon="navigate" title="Track test" sub={`4 laps in lane 1 = ${TRACK_M} m, phone locked`} />
        <T style={{ color: C.grey, marginTop: 10, lineHeight: 20 }}>{'1. Stand on the finish line in lane 1.\n2. Tap Start track run, wait for 3 GPS bars, then Start.\n3. Lock the phone. Run 4 laps in lane 1.\n4. Stop on the line, unlock, finish the run.\n5. Switch GPS mode and repeat for battery.'}</T>
        <T style={{ fontWeight: '700', marginTop: 14 }}>GPS mode for the next run</T>
        <Row style={{ gap: 8, marginTop: 8 }}>
          {(Object.keys(GPS_MODES) as GpsMode[]).map((m) => (
            <Press
              key={m}
              onPress={() => {
                setMode(m);
                setGpsMode(m);
              }}
              style={{ flex: 1, padding: 12, borderRadius: 14, backgroundColor: mode === m ? C.ink : C.fill }}>
              <T style={{ fontWeight: '800', color: mode === m ? C.onInk : C.ink }}>{GPS_MODES[m].label}</T>
              <T style={{ fontSize: 13, marginTop: 2, color: mode === m ? C.onInk2 : C.grey }}>{GPS_MODES[m].blurb}</T>
            </Press>
          ))}
        </Row>
        <Button
          label="Start track run"
          icon="walk"
          style={{ marginTop: 14 }}
          onPress={() => {
            armTrackRun();
            router.push('/run/live');
          }}
        />

        {reports.length > 0 && (
          <>
            <Dashed style={{ marginVertical: 14 }} />
            <T style={{ fontWeight: '800', fontSize: 17 }}>{`Best filter: ${ranked[0].label}, off by ${ranked[0].meanAbsPct.toFixed(1)}% on average`}</T>
            {ranked.map((f) => (
              <Row key={f.id} style={{ paddingVertical: 4, justifyContent: 'space-between' }}>
                <T style={{ flex: 1 }}>{f.label}</T>
                <T style={{ fontWeight: '700' }}>{`${f.meanAbsPct.toFixed(1)}%`}</T>
              </Row>
            ))}
            <T style={{ fontWeight: '700', marginTop: 12 }}>Battery per hour</T>
            {(Object.keys(GPS_MODES) as GpsMode[]).map((m) => {
              const b = batteryBy(m);
              return <T key={m} style={{ color: C.grey, marginTop: 2 }}>{`${GPS_MODES[m].label}: ${b ? `${b.perHour.toFixed(1)}%/h over ${b.n} run${b.n === 1 ? '' : 's'}` : 'no runs yet'}`}</T>;
            })}
            {reports.map(({ log, rep }) => (
              <View key={log.runId} style={{ marginTop: 14, padding: 12, borderRadius: 16, backgroundColor: C.fill }}>
                <T style={{ fontWeight: '700' }}>{`${new Date(log.startedAt).toLocaleString()} · ${GPS_MODES[log.mode as GpsMode]?.label ?? log.mode}`}</T>
                <T style={{ color: log.how === 'background' && rep.longestGapS <= 10 ? C.grey : C.danger, marginTop: 2 }}>{`${rep.minutes.toFixed(1)} min · ${rep.fixes} fixes · longest gap ${rep.longestGapS} s · ${log.how === 'background' ? 'kept going when locked' : 'stopped when locked'}`}</T>
                <T style={{ color: C.grey, marginTop: 2 }}>{`Battery ${rep.batteryUsedPct !== undefined ? `${rep.batteryUsedPct.toFixed(0)}% used` : 'unknown'}${log.lowPower ? ' · Low Power Mode on' : ''} · median accuracy ${rep.medianAcc.toFixed(0)} m`}</T>
                {rep.rows.map((x) => (
                  <Row key={x.id} style={{ marginTop: 4, justifyContent: 'space-between' }}>
                    <T style={{ flex: 1, fontSize: 14 }}>{x.label}</T>
                    <T style={{ fontSize: 14, fontWeight: '700' }}>{`${Math.round(x.distanceM)} m (${x.errorM >= 0 ? '+' : ''}${x.errorPct.toFixed(1)}%)`}</T>
                  </Row>
                ))}
              </View>
            ))}
            <Row style={{ gap: 10, marginTop: 12 }}>
              <Button kind="secondary" label="Share raw logs" style={{ flex: 1 }} onPress={() => Share.share({ message: JSON.stringify(logs) })} />
              <Button kind="ghost" label="Clear" style={{ flex: 1 }} onPress={() => clearLogs().then(refresh)} />
            </Row>
          </>
        )}
      </Card>
    </ScrollView>
  );
}