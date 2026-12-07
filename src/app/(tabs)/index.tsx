import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { dashboard, paceFor, planWeek, today } from '@/core/coach';
import { fmtShortDate, MON_FIRST, WEEKDAY_LETTER, WEEKDAY_LONG, weekday } from '@/core/dates';
import { fmtCompact, fmtDist, fmtDuration, fmtHours, fmtPace, unitMeters } from '@/core/format';
import { GOAL_INFO } from '@/core/planner';
import { useNow, useStore } from '@/state/store';
import { makeStyles, useColors } from '@/ui/appearance';
import { AreaChart, Bars, PillGrid, ProgressDots, RouteTrace } from '@/ui/charts';
import { useFrame } from '@/ui/frame';
import { Button, Card, CardHeader, Chip, CountUp, Delta, FadeUp, IconName, Press, Row, StatusPill, T } from '@/ui/kit';
import { GoalSheet, SessionSheet, StatSheet, stepsSummary } from '@/ui/sheets';
import { useSheet } from '@/ui/sheet';
import { num, R } from '@/ui/theme';

// The classic card-style Today screen: white rounded cards on the grey page.
export default function Home() {
  const { state } = useStore();
  const now = useNow();
  const frame = useFrame();
  const sheet = useSheet();
  const C = useColors();
  const styles = useStyles();
  const t = today(state, now);
  const d = dashboard(state, now);
  const u = d.units;
  const pw = planWeek(state, now);
  const goal = state.profile ? GOAL_INFO[state.profile.goal] : undefined;
  const wide = frame.mode === 'web' && frame.width >= 980;
  const openStat = (kind: Parameters<typeof StatSheet>[0]['kind']) => sheet.open(<StatSheet kind={kind} state={state} now={now} />);

  const todayCard = (() => {
    if (t.kind === 'session') {
      const s = t.session;
      const work = s.steps.find((x) => x.kind === 'work');
      const range = work?.pace && work.pace !== 'walk' ? paceFor(state, work.pace, now) : undefined;
      const pace = range ? fmtPace((range[0] + range[1]) / 2, u) : undefined;
      return (
        <Card style={styles.hero}>
          <Row style={styles.between}>
            <T style={styles.label}>Today</T>
            {t.done ? (
              <StatusPill label="Completed" />
            ) : t.carried ? (
              <StatusPill label="Moved here" tone="today" icon="arrow-redo" />
            ) : (
              <StatusPill label={`Week ${s.week + 1} of ${pw?.weeks ?? 6}`} tone="grey" icon="calendar" />
            )}
          </Row>
          <Press onPress={() => sheet.open(<SessionSheet session={s} state={state} now={now} />)} scale={0.98} accessibilityLabel="Session details">
            <Row style={{ gap: 6, marginTop: 10 }}>
              <T style={styles.title}>{s.title}</T>
              <Ionicons name="chevron-forward" size={20} color={C.grey2} style={{ marginTop: 6 }} />
            </Row>
            <T style={styles.why} numberOfLines={2}>
              {t.done ? `${goal?.block ?? 'Plan'} · ${pw ? `week ${pw.week + 1} of ${pw.weeks}` : ''}` : t.why}
            </T>
          </Press>
          <Row style={styles.chips}>
            {s.steps.filter((x) => x.kind === 'work').length > 1 ? <Chip icon="layers" label={stepsSummary(s.steps, u)} /> : <Chip icon="layers" label={`${s.steps.length > 1 ? s.steps.length + ' steps' : '1 block'}`} />}
            <Chip icon="time" label={`${s.estMinutes} min`} />
            {pace && <Chip icon="speedometer" label={`${pace}/${u}`} />}
          </Row>
          <Button style={{ marginTop: 20 }} icon="play" label={t.done ? 'Start another run' : 'Start today’s run'} onPress={() => router.push(t.done ? '/run/live' : { pathname: '/run/live', params: { sessionId: s.id } })} />
        </Card>
      );
    }
    if (t.kind === 'none') {
      return (
        <Card style={styles.hero}>
          <Row style={styles.between}>
            <T style={styles.label}>Today</T>
            <StatusPill label="No plan yet" tone="grey" icon="calendar" />
          </Row>
          <T style={[styles.title, { marginTop: 10 }]}>Build a plan</T>
          <T style={styles.why}>Choose a goal and the next six weeks take shape.</T>
          <Button style={{ marginTop: 20 }} label="Build my plan" onPress={() => sheet.open(<GoalSheet state={state} />)} />
          <Button style={{ marginTop: 8 }} kind="ghost" label="Start a free run" onPress={() => router.push('/run/live')} />
        </Card>
      );
    }
    const next = t.kind === 'rest' ? t.next : undefined;
    return (
      <Card style={styles.hero}>
        <Row style={styles.between}>
          <T style={styles.label}>Today</T>
          <StatusPill label={t.kind === 'finished' ? 'Block complete' : 'Rest day'} tone={t.kind === 'finished' ? 'green' : 'grey'} icon={t.kind === 'finished' ? 'trophy' : 'moon'} />
        </Row>
        <T style={[styles.title, { marginTop: 10 }]}>{t.kind === 'finished' ? 'You did it.' : 'Recover'}</T>
        <T style={styles.why}>{next ? `Next: ${next.title}, ${WEEKDAY_LONG[weekday(next.date)]}` : 'Start a new block from the Plan tab.'}</T>
        <Row style={styles.chips}>
          <Chip icon="moon" label="Rest counts" />
          {next && <Chip icon="calendar" label={fmtShortDate(new Date(next.date + 'T12:00').getTime())} />}
        </Row>
        <Button style={{ marginTop: 20 }} icon="play" label="Start a free run" onPress={() => router.push('/run/live')} />
      </Card>
    );
  })();

  const tiles = (
    <Row style={{ gap: 10 }}>
      <Tile icon="footsteps" value={d.tiles.runs.value} format={(n) => String(Math.round(n))} label="runs" delta={d.tiles.runs.delta} onPress={() => openStat('runs')} />
      <Tile icon="map" value={d.tiles.distance.value / unitMeters(u)} format={(n) => fmtCompact(+n.toFixed(1))} label={u === 'mi' ? 'miles' : 'km'} delta={d.tiles.distance.delta} onPress={() => openStat('distance')} />
      <Tile icon="time" value={d.tiles.time.value} format={fmtHours} label="hours" delta={d.tiles.time.delta} onPress={() => openStat('time')} />
    </Row>
  );

  const ranCount = d.grid.filter((c) => c.state === 'run').length;
  const grid = (
    <Card onPress={() => openStat('grid')} style={styles.card}>
      <CardHeader title="Last 30 days" right={<T style={styles.label}>{`${ranCount} · goal ${d.goalPerWeek}/wk`}</T>} chevron />
      <View style={{ marginTop: 14 }}>
        <PillGrid cells={d.grid} animate classic />
      </View>
    </Card>
  );

  const dayValues = d.days.map((x) => +(x.distanceM / unitMeters(u)).toFixed(1));
  const halves = (
    <Row style={{ gap: 10, alignItems: 'stretch' }}>
      <Card onPress={() => openStat('distance')} style={[styles.half, { padding: 0, overflow: 'hidden' }]}>
        <View style={{ padding: 16, paddingBottom: 0 }}>
          <CardHeader icon="map" title="Distance" sub="8-week trend" />
          <Row style={styles.baseline}>
            <T style={styles.halfValue}>{fmtDist(d.weekly.reduce((a, b) => a + b, 0), u, 1)}</T>
            <T style={styles.unit}>{u}</T>
          </Row>
        </View>
        <AreaChart values={d.weekly.map((m) => m / unitMeters(u))} height={84} style={{ marginTop: 'auto' }} classic />
      </Card>
      <Card onPress={() => openStat('week')} style={[styles.half, { padding: 16 }]}>
        <CardHeader icon="bar-chart" title="This week" sub={`Daily ${u === 'mi' ? 'miles' : 'km'}`} />
        <Row style={[styles.baseline, { justifyContent: 'space-between' }]}>
          <Row style={{ alignItems: 'baseline', gap: 4 }}>
            <T style={styles.halfValue}>{fmtDist(d.weekTotal, u, 1)}</T>
            <T style={styles.unit}>{u}</T>
          </Row>
          <Delta value={d.weekDelta} />
        </Row>
        <Bars values={dayValues} labels={MON_FIRST.map((x) => WEEKDAY_LETTER[x])} highlight={d.todayIndex} height={70} compact classic fmt={(v) => v.toFixed(1)} style={{ marginTop: 8 }} />
      </Card>
    </Row>
  );

  const f = d.fitness;
  const fitness = (
    <Card onPress={() => router.push('/you')} style={styles.card}>
      <CardHeader icon="speedometer" title="Estimated 5K" chevron />
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 8 }}>
        <T style={styles.fitnessValue}>{fmtDuration(f.est)}</T>
        <T style={{ color: C.ink2, fontSize: 14, marginBottom: 4 }}>
          {fmtDuration(f.goal)} goal · {f.est > f.goal ? `${fmtDuration(f.est - f.goal)} to go` : 'goal reached'}
        </T>
      </Row>
      <T style={styles.fitnessNote}>{f.fourWeeksAgo > f.est ? `Down ${fmtDuration(f.fourWeeksAgo - f.est)} in 4 weeks` : 'Run a benchmark to sharpen this'}</T>
      <ProgressDots value={f.est} start={f.start + 30} goal={f.goal} classic />
    </Card>
  );

  const recent = state.runs.slice(0, 3);
  const recentCard = recent.length ? (
    <Card style={styles.recent}>
      <View style={{ paddingHorizontal: 10, paddingTop: 10, paddingBottom: 4 }}>
        <CardHeader icon="list" title="Recent runs" />
      </View>
      {recent.map((r) => (
        <Press key={r.id} onPress={() => router.push(`/run/${r.id}`)} style={styles.recentRow} scale={0.98} accessibilityLabel={`${r.title}, ${fmtShortDate(r.startedAt)}`}>
          <View style={styles.routeThumb}>
            <RouteTrace track={r.track} width={48} height={48} strokeWidth={1.8} dots={false} />
          </View>
          <View style={{ flex: 1 }}>
            <T style={styles.recentTitle}>{r.title}</T>
            <T style={styles.recentMeta}>{fmtShortDate(r.startedAt)}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T style={[styles.recentTitle, num]}>
              {fmtDist(r.distanceM, u)} {u}
            </T>
            <T style={[styles.recentMeta, num]}>
              {fmtPace(r.movingS / (r.distanceM / 1000), u)} /{u}
            </T>
          </View>
        </Press>
      ))}
    </Card>
  ) : null;

  const pad = frame.insets.top + (frame.mode === 'web' ? 84 : 8);
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ paddingTop: pad, paddingBottom: frame.mode === 'web' ? 60 : frame.insets.bottom + 124, paddingHorizontal: 16, alignItems: 'center' }}
      showsVerticalScrollIndicator={false}>
      {wide ? (
        <View style={{ width: '100%', maxWidth: 1120 }}>
          <Greeting name={state.profile?.name} now={now} />
          <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
            <Col>
              <FadeUp delay={0}>{todayCard}</FadeUp>
              <FadeUp delay={80}>{tiles}</FadeUp>
              <FadeUp delay={160}>{grid}</FadeUp>
            </Col>
            <Col>
              <FadeUp delay={240}>{halves}</FadeUp>
              <FadeUp delay={320}>{fitness}</FadeUp>
              <FadeUp delay={400}>{recentCard}</FadeUp>
            </Col>
          </View>
        </View>
      ) : (
        <Col style={{ width: '100%', maxWidth: 560 }}>
          <FadeUp delay={0}>{todayCard}</FadeUp>
          <FadeUp delay={80}>{tiles}</FadeUp>
          <FadeUp delay={160}>{grid}</FadeUp>
          <FadeUp delay={240}>{halves}</FadeUp>
          <FadeUp delay={320}>{fitness}</FadeUp>
          <FadeUp delay={400}>{recentCard}</FadeUp>
        </Col>
      )}
    </ScrollView>
  );
}

function Greeting({ name, now }: { name?: string; now: number }) {
  const C = useColors();
  const styles = useStyles();
  const date = new Date(now);
  const h = date.getHours();
  return (
    <View style={{ marginBottom: 18, marginTop: 4 }}>
      <T style={{ color: C.grey, fontSize: 15 }}>{date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</T>
      <T style={[styles.title, { fontSize: 40, marginTop: 2 }]}>{`Good ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}, ${name?.trim() || 'Runner'}.`}</T>
    </View>
  );
}

function Col({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[{ flex: 1, gap: 12 }, style]}>{children}</View>;
}

function Tile({ icon, value, format, label, delta, onPress }: { icon: IconName; value: number; format: (n: number) => string; label: string; delta?: number; onPress: () => void }) {
  const C = useColors();
  const styles = useStyles();
  return (
    <Press onPress={onPress} style={[styles.tile, C.shadow]} accessibilityLabel={`${format(value)} ${label}`}>
      <View style={{ position: 'absolute', top: 10, right: 12 }}>
        <Delta value={delta} />
      </View>
      <Ionicons name={icon} size={18} color={C.ink2} style={{ marginTop: 4 }} />
      <CountUp value={value} format={format} delay={250} style={styles.tileValue} />
      <T style={styles.tileLabel}>{label}</T>
    </Press>
  );
}

const useStyles = makeStyles((C) => ({
  hero: { padding: 24, borderRadius: R.cardLg },
  card: { padding: 18, borderRadius: R.cardLg },
  half: { flex: 1, minHeight: 180, borderRadius: R.cardLg },
  recent: { padding: 8, borderRadius: R.cardLg },
  between: { justifyContent: 'space-between' },
  baseline: { alignItems: 'baseline', gap: 4, marginTop: 10 },
  label: { color: C.grey, fontSize: 15 },
  title: { color: C.ink, fontSize: 42, fontWeight: '800', letterSpacing: -1.6 },
  why: { color: C.grey, fontSize: 15, marginTop: 4, lineHeight: 20 },
  chips: { gap: 8, marginTop: 16, flexWrap: 'wrap' },
  halfValue: { ...num, color: C.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.6 },
  unit: { color: C.grey, fontSize: 14 },
  fitnessValue: { ...num, color: C.ink, fontSize: 26, fontWeight: '800', letterSpacing: -0.8 },
  fitnessNote: { color: C.grey, fontSize: 13, marginTop: 2, marginBottom: 12 },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 20 },
  routeThumb: { width: 48, height: 48, borderRadius: 14, backgroundColor: C.fill, overflow: 'hidden' },
  recentTitle: { color: C.ink, fontWeight: '700', fontSize: 15 },
  recentMeta: { color: C.grey, fontSize: 13, marginTop: 1 },
  tile: { flex: 1, backgroundColor: C.card, borderRadius: R.tileLg, paddingVertical: 18, alignItems: 'center' },
  tileValue: { ...num, color: C.ink, fontSize: 30, fontWeight: '800', letterSpacing: -1, marginTop: 8 },
  tileLabel: { color: C.ink2, fontSize: 15, marginTop: 4, fontWeight: '500' },
}));
