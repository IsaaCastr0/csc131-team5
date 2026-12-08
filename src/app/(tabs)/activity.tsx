import { Ionicons } from '@expo/vector-icons';
import { router, useIsFocused } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { buckets, canGoBack, emptyLine, firstRunDay, fmtRunDay, fmtTotalTime, periodLabel, periodRange, runsIn, Span, totals } from '@/core/activity';
import { dayKey } from '@/core/dates';
import { fmtDist, fmtDuration, fmtPace, unitMeters } from '@/core/format';
import type { Run, Units } from '@/core/types';
import { useNow, useStore } from '@/state/store';
import { ActivityBars } from '@/ui/activitychart';
import { makeStyles, useColors } from '@/ui/appearance';
import { RouteTrace } from '@/ui/charts';
import { Button, Card, CountUp, FadeUp, Press, Row, T } from '@/ui/kit';
import { Swap, staggerAt } from '@/ui/joy';
import { PopIn, Segmented } from '@/ui/moves';
import { TabPage } from '@/ui/screen';
import { num } from '@/ui/theme';

const SPANS: { key: Span; label: string }[] = [
  { key: 'W', label: 'W' },
  { key: 'M', label: 'M' },
  { key: 'Y', label: 'Y' },
  { key: 'All', label: 'All' },
];
const LIST_CAP = 30;

// Activity: pick a week, month, year or all time, and every number on the page covers exactly that.
export default function Activity() {
  const { state } = useStore();
  const now = useNow();
  const C = useColors();
  const styles = useStyles();
  const [span, setSpan] = useState<Span>('W');
  const [offset, setOffset] = useState(0);
  // Which way the last step went, so the period line slides in from that side.
  const dir = useRef(0);
  const focused = useIsFocused();
  const u: Units = state.profile?.units ?? 'mi';
  const today = dayKey(now);
  const first = useMemo(() => firstRunDay(state.runs), [state.runs]);

  const range = useMemo(() => periodRange(span, offset, today, first), [span, offset, today, first]);
  const inPeriod = useMemo(() => runsIn(state.runs, range), [state.runs, range]);
  const t = totals(inPeriod);
  const b = useMemo(() => buckets(state.runs, range, today), [state.runs, range, today]);
  const per = unitMeters(u);
  const miles = t.distanceM / per;
  const back = canGoBack(span, offset, today, first);
  const fwd = span !== 'All' && offset < 0;
  const shown = inPeriod.slice(0, LIST_CAP);

  const pick = (k: Span) => {
    if (k === span) return;
    dir.current = 0;
    setSpan(k);
    setOffset(0);
  };
  const step = (by: number) => {
    dir.current = by;
    setOffset(offset + by);
  };
  const periodKey = `${span}:${offset}`;
  const digits = miles >= 1000 ? 0 : 1;

  return (
    <TabPage title="Activity">
      <Segmented options={SPANS} value={span} onChange={pick} />

      <Row style={styles.periodRow}>
        <Swap k={periodKey} dir={dir.current} style={{ flex: 1 }}>
          <T style={styles.period} numberOfLines={1}>
            {periodLabel(range, today)}
          </T>
        </Swap>
        {span !== 'All' && (
          <Row style={{ gap: 8 }}>
            <Press onPress={() => back && step(-1)} disabled={!back} scale={0.88} style={[styles.navBtn, !back && { opacity: 0.35 }]} accessibilityLabel="Previous period">
              <Ionicons name="chevron-back" size={18} color={C.ink} />
            </Press>
            <Press onPress={() => fwd && step(1)} disabled={!fwd} scale={0.88} style={[styles.navBtn, !fwd && { opacity: 0.35 }]} accessibilityLabel="Next period">
              <Ionicons name="chevron-forward" size={18} color={C.ink} />
            </Press>
          </Row>
        )}
      </Row>

      <Card style={styles.summary}>
        <CountUp
          value={t.distanceM}
          format={(m) => fmtDist(m, u, digits)}
          duration={620}
          style={styles.big}
        />
        <T style={styles.bigLabel}>{u === 'mi' ? 'Miles' : 'Kilometers'}</T>
        <Row style={styles.stats}>
          <View style={{ flex: 1 }}>
            <CountUp value={t.runs} format={(n) => String(Math.round(n))} duration={520} style={styles.statValue} />
            <T style={styles.statLabel}>{t.runs === 1 ? 'Run' : 'Runs'}</T>
          </View>
          <View style={{ flex: 1 }}>
            <Swap k={`${periodKey}:${t.pace ?? 0}`}>
              <Row style={{ alignItems: 'baseline', gap: 3 }}>
                <T style={styles.statValue}>{fmtPace(t.pace, u)}</T>
                <T style={styles.statUnit}>{`/${u}`}</T>
              </Row>
            </Swap>
            <T style={styles.statLabel}>Avg. pace</T>
          </View>
          <View style={{ flex: 1 }}>
            <CountUp value={t.movingS} format={fmtTotalTime} duration={620} style={styles.statValue} />
            <T style={styles.statLabel}>Time</T>
          </View>
        </Row>
        <ActivityBars values={b.values.map((m) => m / per)} labels={b.labels} current={b.current} unit={u} regrow={span} style={{ marginTop: 22 }} />
      </Card>

      {inPeriod.length === 0 ? (
        <PopIn key={`empty:${periodKey}`}>
          <Card style={styles.empty}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center', marginBottom: 4 }}>
              <Ionicons name="footsteps-outline" size={26} color={C.ink} />
            </View>
            <T style={styles.emptyText}>{emptyLine(range)}</T>
            {offset === 0 && <Button label="Start a run" icon="play" onPress={() => router.push('/start')} style={{ alignSelf: 'stretch', marginTop: 14 }} />}
          </Card>
        </PopIn>
      ) : (
        <View key={`list:${periodKey}`} style={{ gap: 12 }}>
          <FadeUp>
            <T style={styles.h2} accessibilityRole="header">
              {span === 'All' || offset === 0 ? 'Recent activity' : `Runs that ${span === 'W' ? 'week' : span === 'M' ? 'month' : 'year'}`}
            </T>
          </FadeUp>
          {shown.map((r, i) => (
            <FadeUp key={r.id} delay={staggerAt(i + 1)}>
              <RunCard run={r} u={u} today={today} />
            </FadeUp>
          ))}
          {inPeriod.length > LIST_CAP && <T style={styles.capNote}>{`Showing the ${LIST_CAP} most recent of ${inPeriod.length} runs.`}</T>}
        </View>
      )}
    </TabPage>
  );
}

function Stat({ value, unit, label }: { value: string; unit?: string; label: string }) {
  const styles = useStyles();
  return (
    <View style={{ flex: 1 }}>
      <Row style={{ alignItems: 'baseline', gap: 3 }}>
        <T style={styles.statValue}>{value}</T>
        {unit ? <T style={styles.statUnit}>{unit}</T> : null}
      </Row>
      <T style={styles.statLabel}>{label}</T>
    </View>
  );
}

function RunCard({ run, u, today }: { run: Run; u: Units; today: string }) {
  const styles = useStyles();
  const day = fmtRunDay(run.startedAt, today);
  return (
    <Card onPress={() => router.push(`/run/${run.id}`)} style={styles.runCard}>
      <View accessible accessibilityLabel={`${day}, ${run.title}, ${fmtDist(run.distanceM, u)} ${u}`}>
        <Row style={{ gap: 14 }}>
          <View style={styles.thumb}>
            <RouteTrace track={run.track} width={56} height={56} strokeWidth={1.8} dots={false} />
          </View>
          <View style={{ flex: 1 }}>
            <T style={styles.runDay}>{day}</T>
            <T style={styles.runTitle} numberOfLines={1}>
              {run.title}
            </T>
          </View>
        </Row>
        <Row style={styles.runStats}>
          <Stat value={fmtDist(run.distanceM, u)} label={u === 'mi' ? 'Miles' : 'Kilometers'} />
          <Stat value={fmtPace(run.distanceM > 0 ? run.movingS / (run.distanceM / 1000) : undefined, u)} unit={`/${u}`} label="Avg. pace" />
          <Stat value={fmtDuration(run.movingS)} label="Time" />
        </Row>
      </View>
    </Card>
  );
}

const useStyles = makeStyles((C) => ({
  periodRow: { justifyContent: 'space-between', gap: 10, marginTop: 6, paddingHorizontal: 4, minHeight: 36 },
  period: { color: C.ink, fontSize: 17, fontWeight: '600', ...(num as object) },
  navBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  summary: { padding: 20, borderRadius: 28 },
  big: { ...(num as object), color: C.ink, fontSize: 64, lineHeight: 70, fontWeight: '800', letterSpacing: -2.4 },
  bigLabel: { color: C.grey, fontSize: 17, marginTop: -2 },
  stats: { marginTop: 18, gap: 8, alignItems: 'flex-start' },
  statValue: { ...(num as object), color: C.ink, fontSize: 22, fontWeight: '700', letterSpacing: -0.5 },
  statUnit: { color: C.grey, fontSize: 13, fontWeight: '600' },
  statLabel: { color: C.grey, fontSize: 13, marginTop: 1 },
  empty: { padding: 22, paddingTop: 16, alignItems: 'center', gap: 8, borderRadius: 24 },
  emptyText: { color: C.ink2, fontSize: 16, fontWeight: '600' },
  h2: { color: C.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.6, marginTop: 14, paddingHorizontal: 4 },
  capNote: { color: C.grey, fontSize: 13, textAlign: 'center', marginTop: 4 },
  runCard: { padding: 16, borderRadius: 24 },
  thumb: { width: 56, height: 56, borderRadius: 14, backgroundColor: C.fill, overflow: 'hidden' },
  runDay: { color: C.ink, fontSize: 16, fontWeight: '700' },
  runTitle: { color: C.grey, fontSize: 15, marginTop: 2 },
  runStats: { marginTop: 14, gap: 8, alignItems: 'flex-start' },
}));
