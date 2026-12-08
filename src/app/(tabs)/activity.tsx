import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { buckets, canGoBack, emptyLine, firstRunDay, fmtRunDay, fmtTotalTime, periodLabel, periodRange, runsIn, Span, totals } from '@/core/activity';
import { dayKey } from '@/core/dates';
import { fmtDist, fmtDuration, fmtPace, unitMeters } from '@/core/format';
import type { Run, Units } from '@/core/types';
import { useNow, useStore } from '@/state/store';
import { ActivityBars } from '@/ui/activitychart';
import { makeStyles, useColors } from '@/ui/appearance';
import { RouteTrace } from '@/ui/charts';
import { Button, Card, Press, Row, T, tap } from '@/ui/kit';
import { TabPage } from '@/ui/screen';
import { num } from '@/ui/theme';

const SPANS: { k: Span; label: string; a11y: string }[] = [
  { k: 'W', label: 'W', a11y: 'Week' },
  { k: 'M', label: 'M', a11y: 'Month' },
  { k: 'Y', label: 'Y', a11y: 'Year' },
  { k: 'All', label: 'All', a11y: 'All time' },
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
    tap();
    setSpan(k);
    setOffset(0);
  };

  return (
    <TabPage title="Activity">
      <View style={styles.seg} accessibilityRole="tablist">
        {SPANS.map((s) => {
          const on = s.k === span;
          return (
            <Press key={s.k} onPress={() => pick(s.k)} haptic={false} scale={0.97} style={[styles.segBtn, on && styles.segOn]} accessibilityLabel={s.a11y}>
              <T style={[styles.segText, on && { color: C.onInk }]}>{s.label}</T>
            </Press>
          );
        })}
      </View>

      <Row style={styles.periodRow}>
        <T style={styles.period} numberOfLines={1}>
          {periodLabel(range, today)}
        </T>
        {span !== 'All' && (
          <Row style={{ gap: 8 }}>
            <Press onPress={() => back && setOffset(offset - 1)} disabled={!back} style={[styles.navBtn, !back && { opacity: 0.35 }]} accessibilityLabel="Previous period">
              <Ionicons name="chevron-back" size={18} color={C.ink} />
            </Press>
            <Press onPress={() => fwd && setOffset(offset + 1)} disabled={!fwd} style={[styles.navBtn, !fwd && { opacity: 0.35 }]} accessibilityLabel="Next period">
              <Ionicons name="chevron-forward" size={18} color={C.ink} />
            </Press>
          </Row>
        )}
      </Row>

      <Card style={styles.summary}>
        <T style={styles.big} accessibilityLabel={`${fmtDist(t.distanceM, u, 1)} ${u === 'mi' ? 'miles' : 'kilometers'}`}>
          {fmtDist(t.distanceM, u, miles >= 1000 ? 0 : 1)}
        </T>
        <T style={styles.bigLabel}>{u === 'mi' ? 'Miles' : 'Kilometers'}</T>
        <Row style={styles.stats}>
          <Stat value={String(t.runs)} label={t.runs === 1 ? 'Run' : 'Runs'} />
          <Stat value={fmtPace(t.pace, u)} unit={`/${u}`} label="Avg. pace" />
          <Stat value={fmtTotalTime(t.movingS)} label="Time" />
        </Row>
        <ActivityBars values={b.values.map((m) => m / per)} labels={b.labels} current={b.current} unit={u} style={{ marginTop: 22 }} />
      </Card>

      {inPeriod.length === 0 ? (
        <Card style={styles.empty}>
          <Ionicons name="footsteps-outline" size={22} color={C.grey} />
          <T style={styles.emptyText}>{emptyLine(range)}</T>
          {offset === 0 && <Button label="Start a run" icon="play" onPress={() => router.push('/start')} style={{ alignSelf: 'stretch', marginTop: 14 }} />}
        </Card>
      ) : (
        <>
          <T style={styles.h2} accessibilityRole="header">
            {span === 'All' || offset === 0 ? 'Recent activity' : `Runs that ${span === 'W' ? 'week' : span === 'M' ? 'month' : 'year'}`}
          </T>
          {shown.map((r) => (
            <RunCard key={r.id} run={r} u={u} today={today} />
          ))}
          {inPeriod.length > LIST_CAP && <T style={styles.capNote}>{`Showing the ${LIST_CAP} most recent of ${inPeriod.length} runs.`}</T>}
        </>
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
  seg: { flexDirection: 'row', backgroundColor: C.fill, borderRadius: 999, padding: 4, gap: 2 },
  segBtn: { flex: 1, height: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.ink },
  segText: { color: C.grey, fontSize: 15, fontWeight: '600' },
  periodRow: { justifyContent: 'space-between', gap: 10, marginTop: 6, paddingHorizontal: 4, minHeight: 36 },
  period: { flex: 1, color: C.ink, fontSize: 17, fontWeight: '600', ...(num as object) },
  navBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  summary: { padding: 20, borderRadius: 28 },
  big: { ...(num as object), color: C.ink, fontSize: 64, lineHeight: 70, fontWeight: '800', letterSpacing: -2.4 },
  bigLabel: { color: C.grey, fontSize: 17, marginTop: -2 },
  stats: { marginTop: 18, gap: 8, alignItems: 'flex-start' },
  statValue: { ...(num as object), color: C.ink, fontSize: 22, fontWeight: '700', letterSpacing: -0.5 },
  statUnit: { color: C.grey, fontSize: 13, fontWeight: '600' },
  statLabel: { color: C.grey, fontSize: 13, marginTop: 1 },
  empty: { padding: 22, alignItems: 'center', gap: 6, borderRadius: 24 },
  emptyText: { color: C.ink2, fontSize: 16, fontWeight: '600' },
  h2: { color: C.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.6, marginTop: 14, paddingHorizontal: 4 },
  capNote: { color: C.grey, fontSize: 13, textAlign: 'center', marginTop: 4 },
  runCard: { padding: 16, borderRadius: 24 },
  thumb: { width: 56, height: 56, borderRadius: 14, backgroundColor: C.fill, overflow: 'hidden' },
  runDay: { color: C.ink, fontSize: 16, fontWeight: '700' },
  runTitle: { color: C.grey, fontSize: 15, marginTop: 2 },
  runStats: { marginTop: 14, gap: 8, alignItems: 'flex-start' },
}));
