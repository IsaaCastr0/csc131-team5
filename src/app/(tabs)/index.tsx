import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { dashboard, paceFor, planWeek, today } from '@/core/coach';
import { fmtShortDate, MON_FIRST, WEEKDAY_LETTER, WEEKDAY_LONG, weekday } from '@/core/dates';
import { fmtCompact, fmtDist, fmtDuration, fmtHours, fmtPace, unitMeters } from '@/core/format';
import { GOAL_INFO } from '@/core/planner';
import { useNow, useStore } from '@/state/store';
import { useColors } from '@/ui/appearance';
import { AreaChart, Bars, PillGrid, ProgressDots, RouteTrace } from '@/ui/charts';
import { useFrame } from '@/ui/frame';
import { Button, Card, CardHeader, Chip, CountUp, Delta, FadeUp, IconName, Press, Row, StatusPill, T } from '@/ui/kit';
import { SessionSheet, StatSheet, stepsSummary } from '@/ui/sheets';
import { useSheet } from '@/ui/sheet';
import { R } from '@/ui/theme';

export default function Home() {
  const { state } = useStore();
  const now = useNow();
  const frame = useFrame();
  const sheet = useSheet();
  const C = useColors();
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
      const pace = work?.pace && work.pace !== 'walk' ? fmtPace((paceFor(state, work.pace, now)[0] + paceFor(state, work.pace, now)[1]) / 2, u) : undefined;
      return (
        <Card style={{ padding: 24 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T style={{ color: C.grey, fontSize: 15 }}>Today</T>
            {t.done ? <StatusPill label="Completed" /> : t.carried ? <StatusPill label="Moved here" tone="blue" icon="arrow-redo" /> : <StatusPill label={`Week ${s.week + 1} of 6`} tone="grey" icon="calendar" />}
          </Row>
          <Press onPress={() => sheet.open(<SessionSheet session={s} state={state} now={now} />)} scale={0.98} accessibilityLabel="Session details">
            <Row style={{ gap: 6, marginTop: 10 }}>
              <T style={{ fontSize: 42, fontWeight: '800', letterSpacing: -1.6 }}>{s.title}</T>
              <Ionicons name="chevron-forward" size={20} color={C.grey2} style={{ marginTop: 6 }} />
            </Row>
            <T style={{ color: C.grey, fontSize: 15, marginTop: 4, lineHeight: 20 }} numberOfLines={2}>
              {t.done ? `${goal?.block ?? 'Plan'} · ${pw ? `week ${pw.week + 1} of ${pw.weeks}` : ''}` : t.why}
            </T>
          </Press>
          <Row style={{ gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
            {s.steps.filter((x) => x.kind === 'work').length > 1 ? <Chip icon="layers" label={stepsSummary(s.steps, u)} /> : <Chip icon="layers" label={`${s.steps.length > 1 ? s.steps.length + ' steps' : '1 block'}`} />}
            <Chip icon="time" label={`${s.estMinutes} min`} />
            {pace && <Chip icon="speedometer" label={`${pace}/${u}`} />}
          </Row>
          <Button style={{ marginTop: 20 }} icon="play" label={t.done ? 'Start another run' : 'Start today’s run'} onPress={() => router.push(t.done ? '/run/live' : { pathname: '/run/live', params: { sessionId: s.id } })} />
        </Card>
      );
    }
    const next = t.kind === 'rest' ? t.next : undefined;
    return (
      <Card style={{ padding: 24 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={{ color: C.grey, fontSize: 15 }}>Today</T>
          <StatusPill label={t.kind === 'finished' ? 'Block complete' : 'Rest day'} tone={t.kind === 'finished' ? 'green' : 'grey'} icon={t.kind === 'finished' ? 'trophy' : 'moon'} />
        </Row>
        <T style={{ fontSize: 42, fontWeight: '800', letterSpacing: -1.6, marginTop: 10 }}>{t.kind === 'finished' ? 'You did it.' : 'Recover'}</T>
        <T style={{ color: C.grey, fontSize: 15, marginTop: 4 }}>{next ? `Next: ${next.title}, ${WEEKDAY_LONG[weekday(next.date)]}` : 'Start a new block from the Plan tab.'}</T>
        <Row style={{ gap: 8, marginTop: 16 }}>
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
    <Card onPress={() => openStat('grid')} style={{ padding: 18 }}>
      <CardHeader title="Last 30 days" right={<T style={{ color: C.grey, fontSize: 15 }}>{`${ranCount} · goal ${d.goalPerWeek}/wk`}</T>} chevron />
      <View style={{ marginTop: 14 }}>
        <PillGrid cells={d.grid} animate />
      </View>
    </Card>
  );

  const weekMax = d.days.map((x) => +(x.distanceM / unitMeters(u)).toFixed(1));
  const halves = (
    <Row style={{ gap: 10, alignItems: 'stretch' }}>
      <Card onPress={() => openStat('distance')} style={{ flex: 1, padding: 0, overflow: 'hidden', minHeight: 180 }}>
        <View style={{ padding: 16, paddingBottom: 0 }}>
          <CardHeader icon="map" title="Distance" sub="8-week trend" />
          <Row style={{ alignItems: 'baseline', gap: 4, marginTop: 10 }}>
            <T style={{ fontSize: 22, fontWeight: '800', letterSpacing: -0.6 }}>{fmtDist(d.weekly.reduce((a, b) => a + b, 0), u, 1)}</T>
            <T style={{ color: C.grey, fontSize: 14 }}>{u}</T>
          </Row>
        </View>
        <AreaChart values={d.weekly.map((m) => m / unitMeters(u))} height={84} style={{ marginTop: 'auto' }} />
      </Card>
      <Card onPress={() => openStat('week')} style={{ flex: 1, padding: 16, minHeight: 180 }}>
        <CardHeader icon="bar-chart" title="This week" sub={`Daily ${u === 'mi' ? 'miles' : 'km'}`} />
        <Row style={{ alignItems: 'baseline', gap: 4, marginTop: 10, justifyContent: 'space-between' }}>
          <Row style={{ alignItems: 'baseline', gap: 4 }}>
            <T style={{ fontSize: 22, fontWeight: '800', letterSpacing: -0.6 }}>{fmtDist(d.weekTotal, u, 1)}</T>
            <T style={{ color: C.grey, fontSize: 14 }}>{u}</T>
          </Row>
          <Delta value={d.weekDelta} />
        </Row>
        <Bars values={weekMax} labels={MON_FIRST.map((x) => WEEKDAY_LETTER[x])} highlight={d.todayIndex} height={70} compact fmt={(v) => v.toFixed(1)} style={{ marginTop: 8 }} />
      </Card>
    </Row>
  );

  const f = d.fitness;
  const fitness = (
    <Card onPress={() => router.push('/you')} style={{ padding: 18 }}>
      <CardHeader icon="speedometer" title="Estimated 5K" chevron />
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 8 }}>
        <T style={{ fontSize: 26, fontWeight: '800', letterSpacing: -0.8 }}>{fmtDuration(f.est)}</T>
        <T style={{ color: C.ink2, fontSize: 14, marginBottom: 4 }}>
          {fmtDuration(f.goal)} goal · {f.est > f.goal ? `${fmtDuration(f.est - f.goal)} to go` : 'goal reached'}
        </T>
      </Row>
      <T style={{ color: C.grey, fontSize: 13, marginTop: 2, marginBottom: 12 }}>
        {f.fourWeeksAgo > f.est ? `Down ${fmtDuration(f.fourWeeksAgo - f.est)} in 4 weeks` : 'Run a benchmark to sharpen this'}
      </T>
      <ProgressDots value={f.est} start={f.start + 30} goal={f.goal} />
    </Card>
  );

  const recent = state.runs.slice(0, 3);
  const recentCard = recent.length ? (
    <Card style={{ padding: 8 }}>
      <View style={{ paddingHorizontal: 10, paddingTop: 10, paddingBottom: 4 }}>
        <CardHeader icon="list" title="Recent runs" />
      </View>
      {recent.map((r) => (
        <Press key={r.id} onPress={() => router.push(`/run/${r.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 20 }} scale={0.98}>
          <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: C.fill, overflow: 'hidden' }}>
            <RouteTrace track={r.track} width={48} height={48} strokeWidth={1.8} dots={false} />
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '700', fontSize: 15 }}>{r.title}</T>
            <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }}>{fmtShortDate(r.startedAt)}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T style={{ fontWeight: '700', fontSize: 15 }}>
              {fmtDist(r.distanceM, u)} {u}
            </T>
            <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }}>
              {fmtPace(r.movingS / (r.distanceM / 1000), u)} /{u}
            </T>
          </View>
        </Press>
      ))}
    </Card>
  ) : null;

  const pad = frame.insets.top + (frame.mode === 'web' ? 84 : 8);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: pad, paddingBottom: frame.mode === 'web' ? 60 : 130, paddingHorizontal: 16, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
      {wide ? (
        <View style={{ width: '100%', maxWidth: 1120 }}>
          <Greeting name={state.profile?.name} />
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

function Greeting({ name }: { name?: string }) {
  const C = useColors();
  const h = new Date().getHours();
  return (
    <View style={{ marginBottom: 18, marginTop: 4 }}>
      <T style={{ color: C.grey, fontSize: 15 }}>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</T>
      <T style={{ fontSize: 40, fontWeight: '800', letterSpacing: -1.6, marginTop: 2 }}>{`Good ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}, ${name ?? 'runner'}.`}</T>
    </View>
  );
}

function Col({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[{ flex: 1, gap: 12 }, style]}>{children}</View>;
}

function Tile({ icon, value, format, label, delta, onPress }: { icon: IconName; value: number; format: (n: number) => string; label: string; delta?: number; onPress: () => void }) {
  const C = useColors();
  return (
    <Press onPress={onPress} style={[{ flex: 1, backgroundColor: C.card, borderRadius: R.tile, paddingVertical: 18, alignItems: 'center' }, C.shadow]} accessibilityLabel={`${format(value)} ${label}`}>
      <View style={{ position: 'absolute', top: 10, right: 12 }}>
        <Delta value={delta} />
      </View>
      <Ionicons name={icon} size={18} color={C.ink2} style={{ marginTop: 4 }} />
      <CountUp value={value} format={format} delay={250} style={{ fontSize: 30, fontWeight: '800', letterSpacing: -1, marginTop: 8 }} />
      <T style={{ color: C.ink2, fontSize: 15, marginTop: 4, fontWeight: '500' }}>{label}</T>
    </Press>
  );
}
