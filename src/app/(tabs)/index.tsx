import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { View } from 'react-native';
import { paceFor, planWeek, today } from '@/core/coach';
import { dayKey, daysBetween, fmtDate, fmtTimeOfDay, MON_FIRST, WEEKDAY_LETTER, WEEKDAY_LONG, weekday } from '@/core/dates';
import { fmtDist, fmtDuration, fmtPace } from '@/core/format';
import { GOAL_INFO } from '@/core/planner';
import type { Run, Session, State, Units } from '@/core/types';
import { DayMark, thisWeek, weekRangeLabel } from '@/core/week';
import { useNow, useStore } from '@/state/store';
import { makeStyles, useColors } from '@/ui/appearance';
import { RouteTrace } from '@/ui/charts';
import { Button, Card, Chip, Eyebrow, FadeUp, Press, Row, StatusPill, T } from '@/ui/kit';
import { TabPage } from '@/ui/screen';
import { useSheet } from '@/ui/sheet';
import { GoalSheet, SessionSheet, stepsSummary } from '@/ui/sheets';
import { num, R } from '@/ui/theme';

// Home answers two questions: what do I run today, and am I on track this week.
export default function Home() {
  const { state } = useStore();
  const now = useNow();
  const u: Units = state.profile?.units ?? 'mi';
  const h = new Date(now).getHours();
  const name = state.profile?.name?.trim() || 'Runner';
  const greeting = `Good ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}, ${name}.`;
  // When today's run is done, the Today card already shows it, so this card shows the one before.
  const t = today(state, now);
  const shown = t.kind === 'session' && t.done ? (t.session.runId ?? state.runs.find((r) => r.sessionId === t.session.id)?.id) : undefined;
  const latest = state.runs.find((r) => r.id !== shown);

  return (
    <TabPage title={greeting} sub={fmtDate(now)}>
      <FadeUp delay={0}>
        <TodayCard state={state} now={now} u={u} />
      </FadeUp>
      <FadeUp delay={80}>
        <WeekCard state={state} now={now} u={u} />
      </FadeUp>
      {latest ? (
        <FadeUp delay={160}>
          <LatestRun run={latest} u={u} title={shown ? 'Previous run' : 'Latest run'} />
        </FadeUp>
      ) : null}
    </TabPage>
  );
}

function TodayCard({ state, now, u }: { state: State; now: number; u: Units }) {
  const C = useColors();
  const styles = useStyles();
  const sheet = useSheet();
  const t = today(state, now);
  const pw = planWeek(state, now);
  const weekPill = pw ? <StatusPill label={`Week ${pw.week + 1} of ${pw.weeks}`} tone="grey" icon="calendar" /> : null;

  if (t.kind === 'session' && t.done) {
    const s = t.session;
    const run = state.runs.find((r) => r.id === s.runId) ?? state.runs.find((r) => r.sessionId === s.id);
    return (
      <Card style={styles.hero}>
        <Row style={styles.between}>
          <Eyebrow>Today</Eyebrow>
          <StatusPill label="Done" />
        </Row>
        <T style={styles.title}>{s.title}</T>
        <T style={styles.why}>Nice work. That is today’s run done.</T>
        {run ? (
          <>
            <Stats
              items={[
                { value: fmtDist(run.distanceM, u), label: u === 'mi' ? 'Miles' : 'Kilometers' },
                { value: fmtPace(run.movingS / (run.distanceM / 1000), u), label: `Pace per ${u}` },
                { value: fmtDuration(run.movingS), label: 'Time' },
              ]}
              style={{ marginTop: 18 }}
            />
            <Button style={{ marginTop: 20 }} kind="secondary" label="See your run" onPress={() => router.push(`/run/${run.id}`)} />
          </>
        ) : null}
      </Card>
    );
  }

  if (t.kind === 'session') {
    const s = t.session;
    return (
      <Card style={styles.hero}>
        <Row style={styles.between}>
          <Eyebrow>Today</Eyebrow>
          {t.carried ? <StatusPill label="Moved here" tone="today" icon="arrow-redo" /> : weekPill}
        </Row>
        <Press onPress={() => sheet.open(<SessionSheet session={s} state={state} now={now} />)} scale={0.98} accessibilityLabel={`${s.title}. Session details`}>
          <Row style={{ gap: 4 }}>
            <T style={styles.title}>{s.title}</T>
            <Ionicons name="chevron-forward" size={20} color={C.grey2} style={{ marginTop: 12 }} />
          </Row>
          <T style={styles.why} numberOfLines={3}>
            {t.why}
          </T>
        </Press>
        <SessionChips session={s} state={state} now={now} u={u} />
        <Button style={{ marginTop: 20 }} icon="play" label="Start today’s run" onPress={() => router.push({ pathname: '/run/live', params: { sessionId: s.id } })} />
      </Card>
    );
  }

  if (t.kind === 'rest') {
    const next = t.next;
    return (
      <Card style={styles.hero}>
        <Row style={styles.between}>
          <Eyebrow>Today</Eyebrow>
          {weekPill}
        </Row>
        <T style={styles.title}>Rest day</T>
        <T style={styles.why}>Rest is when the training sinks in. An easy walk is fine.</T>
        {next ? <NextUp session={next} now={now} /> : null}
        <Button style={{ marginTop: 18 }} kind="secondary" label="Run anyway" onPress={() => router.push('/start')} />
      </Card>
    );
  }

  if (t.kind === 'finished') {
    const goal = state.plan ? GOAL_INFO[state.plan.goal] : undefined;
    return (
      <Card style={styles.hero}>
        <Row style={styles.between}>
          <Eyebrow>Today</Eyebrow>
          <StatusPill label="Plan complete" icon="trophy" />
        </Row>
        <T style={styles.title}>You finished it.</T>
        <T style={styles.why}>{`All ${state.plan?.weeks ?? 6} weeks of your ${goal ? goal.title.toLowerCase() : ''} plan are behind you. Pick what comes next.`}</T>
        <Button style={{ marginTop: 20 }} label="Start a new plan" onPress={() => sheet.open(<GoalSheet state={state} />)} />
        <Button style={{ marginTop: 8 }} kind="ghost" label="Start a free run" onPress={() => router.push('/start')} />
      </Card>
    );
  }

  return (
    <Card style={styles.hero}>
      <Row style={styles.between}>
        <Eyebrow>Today</Eyebrow>
        <StatusPill label="No plan yet" tone="grey" icon="calendar" />
      </Row>
      <T style={styles.title}>Build a plan</T>
      <T style={styles.why}>Pick a goal and your run days. Lace plans the next 6 weeks for you.</T>
      <Button style={{ marginTop: 20 }} label="Build my plan" onPress={() => sheet.open(<GoalSheet state={state} />)} />
      <Button style={{ marginTop: 8 }} kind="ghost" label="Start a free run" onPress={() => router.push('/start')} />
    </Card>
  );
}

function SessionChips({ session: s, state, now, u }: { session: Session; state: State; now: number; u: Units }) {
  const styles = useStyles();
  const work = s.steps.filter((x) => x.kind === 'work');
  const main = work[0];
  const range = main?.pace && main.pace !== 'walk' ? paceFor(state, main.pace, now) : undefined;
  const pace = range ? fmtPace((range[0] + range[1]) / 2, u) : undefined;
  return (
    <Row style={styles.chips}>
      <Chip icon="time" label={`${s.estMinutes} min`} />
      {pace ? <Chip icon="speedometer" label={`${pace} /${u} target`} /> : null}
      {work.length > 1 ? <Chip icon="layers" label={stepsSummary(s.steps, u)} /> : null}
    </Row>
  );
}

function NextUp({ session, now }: { session: Session; now: number }) {
  const C = useColors();
  const styles = useStyles();
  const sheet = useSheet();
  const { state } = useStore();
  const days = daysBetween(dayKey(now), session.date);
  const when = days === 1 ? 'Tomorrow' : WEEKDAY_LONG[weekday(session.date)];
  return (
    <Press onPress={() => sheet.open(<SessionSheet session={session} state={state} now={now} />)} style={styles.next} scale={0.98} accessibilityLabel={`Next run: ${session.title}, ${when}`}>
      <View style={{ flex: 1 }}>
        <T style={{ color: C.grey, fontSize: 13 }}>Next run</T>
        <T style={{ fontSize: 17, fontWeight: '700', marginTop: 2 }}>{session.title}</T>
      </View>
      <T style={{ color: C.ink2, fontSize: 15, fontWeight: '600' }}>{`${when} · ${session.estMinutes} min`}</T>
      <Ionicons name="chevron-forward" size={16} color={C.grey2} />
    </Press>
  );
}

const MARK_LABEL: Record<DayMark, string> = { done: 'Done', today: 'Today', planned: 'Planned', missed: 'Missed', skipped: 'Skipped', rest: 'Rest' };
const MARK_ORDER: DayMark[] = ['done', 'today', 'planned', 'missed', 'skipped', 'rest'];

function WeekCard({ state, now, u }: { state: State; now: number; u: Units }) {
  const C = useColors();
  const styles = useStyles();
  const w = thisWeek(state, now);
  const used = MARK_ORDER.filter((m) => w.days.some((d) => d.mark === m));
  const hasPlan = !!state.plan && w.planned > 0;

  return (
    <Card onPress={() => router.push('/plan')} style={styles.card}>
      <Row style={styles.between}>
        <T style={styles.cardTitle}>This week</T>
        <Row style={{ gap: 4 }}>
          <T style={{ color: C.grey, fontSize: 15 }}>{weekRangeLabel(w.start)}</T>
          <Ionicons name="chevron-forward" size={16} color={C.grey2} />
        </Row>
      </Row>

      <Row style={{ justifyContent: 'space-between', marginTop: 16 }}>
        {w.days.map((d, i) => (
          <View key={d.key} style={{ alignItems: 'center', gap: 8, flex: 1 }} accessible accessibilityLabel={`${WEEKDAY_LONG[d.day]}: ${MARK_LABEL[d.mark]}${d.isToday ? ', today' : ''}`}>
            <T style={[styles.letter, d.isToday && { color: C.accentInk, fontWeight: '800' }]}>{WEEKDAY_LETTER[MON_FIRST[i]]}</T>
            <Mark mark={d.mark} />
          </View>
        ))}
      </Row>

      {used.length > 1 ? (
        <Row style={styles.legend}>
          {used.map((m) => (
            <Row key={m} style={{ gap: 6 }}>
              <Mark mark={m} small />
              <T style={{ color: C.grey, fontSize: 13 }}>{MARK_LABEL[m]}</T>
            </Row>
          ))}
        </Row>
      ) : null}

      <View style={styles.rule} />

      <Stats
        items={[
          hasPlan ? { value: `${w.done} of ${w.planned}`, label: 'Runs done' } : { value: String(w.runs), label: w.runs === 1 ? 'Run' : 'Runs' },
          { value: fmtDist(w.distanceM, u, 1), label: u === 'mi' ? 'Miles run' : 'Km run' },
          { value: fmtMinutes(w.movingS), label: 'Time running' },
        ]}
      />
      {hasPlan && w.done < w.planned ? (
        <T style={{ color: C.grey, fontSize: 14, marginTop: 12 }}>{remainingLine(w.days, now)}</T>
      ) : hasPlan ? (
        <T style={{ color: C.goodInk, fontSize: 14, fontWeight: '600', marginTop: 12 }}>Every planned run this week is done.</T>
      ) : null}
    </Card>
  );
}

/** "45 min" or "1h 20m" */
function fmtMinutes(s: number): string {
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

function remainingLine(days: ReturnType<typeof thisWeek>['days'], now: number): string {
  const left = days.filter((d) => d.mark === 'today' || d.mark === 'planned');
  const missed = days.filter((d) => d.mark === 'missed').length;
  const mins = left.reduce((a, d) => a + (d.session?.estMinutes ?? 0), 0);
  const parts: string[] = [];
  if (left.length) parts.push(`${left.length} ${left.length === 1 ? 'run' : 'runs'} left this week, about ${mins} min in total.`);
  if (missed) parts.push(`${missed} missed. No need to make ${missed === 1 ? 'it' : 'them'} up.`);
  return parts.join(' ') || 'Nothing left to run this week.';
}

function Mark({ mark, small }: { mark: DayMark; small?: boolean }) {
  const C = useColors();
  const size = small ? 14 : 30;
  const base = { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' } as const;
  const icon = small ? 9 : 16;
  switch (mark) {
    case 'done':
      return (
        <View style={[base, { backgroundColor: C.good }]}>
          <Ionicons name="checkmark" size={icon} color={C.card} />
        </View>
      );
    case 'today':
      return (
        <View style={[base, { borderWidth: small ? 1.5 : 2.5, borderColor: C.accent }]}>
          <View style={{ width: size * 0.36, height: size * 0.36, borderRadius: size, backgroundColor: C.accent }} />
        </View>
      );
    case 'planned':
      return <View style={[base, { borderWidth: small ? 1.5 : 2, borderColor: C.quiet }]} />;
    case 'missed':
      return (
        <View style={[base, { backgroundColor: C.fill }]}>
          <Ionicons name="close" size={icon} color={C.grey} />
        </View>
      );
    case 'skipped':
      return (
        <View style={[base, { backgroundColor: C.fill }]}>
          <Ionicons name="remove" size={icon} color={C.grey} />
        </View>
      );
    default:
      return (
        <View style={base}>
          <View style={{ width: small ? 5 : 6, height: small ? 5 : 6, borderRadius: 3, backgroundColor: C.line2 }} />
        </View>
      );
  }
}

function LatestRun({ run, u, title }: { run: Run; u: Units; title: string }) {
  const C = useColors();
  const styles = useStyles();
  return (
    <Card onPress={() => router.push(`/run/${run.id}`)} style={styles.card}>
      <Row style={styles.between}>
        <T style={styles.cardTitle}>{title}</T>
        <Press onPress={() => router.push('/activity')} haptic={false} scale={0.96} accessibilityLabel="All activity" style={{ paddingVertical: 4, paddingLeft: 12 }}>
          <T style={{ color: C.grey, fontSize: 15 }}>All activity</T>
        </Press>
      </Row>
      <Row style={{ gap: 12, marginTop: 14 }}>
        <View style={styles.thumb}>
          <RouteTrace track={run.track} width={56} height={56} strokeWidth={1.8} dots={false} />
        </View>
        <View style={{ flex: 1 }}>
          <T style={{ fontSize: 17, fontWeight: '700' }} numberOfLines={1}>
            {run.title}
          </T>
          <T style={{ color: C.grey, fontSize: 14, marginTop: 2 }}>{`${fmtDate(run.startedAt)} · ${fmtTimeOfDay(run.startedAt)}`}</T>
        </View>
        <Ionicons name="chevron-forward" size={17} color={C.grey2} />
      </Row>
      <Stats
        style={{ marginTop: 16 }}
        items={[
          { value: fmtDist(run.distanceM, u), label: u === 'mi' ? 'Miles' : 'Kilometers' },
          { value: fmtPace(run.movingS / (run.distanceM / 1000), u), label: `Pace per ${u}` },
          { value: fmtDuration(run.movingS), label: 'Time' },
        ]}
      />
    </Card>
  );
}

function Stats({ items, style }: { items: { value: string; label: string }[]; style?: object }) {
  const styles = useStyles();
  return (
    <Row style={[{ alignItems: 'flex-start' }, style]}>
      {items.map((it) => (
        <View key={it.label} style={{ flex: 1 }}>
          <T style={styles.statValue}>{it.value}</T>
          <T style={styles.statLabel}>{it.label}</T>
        </View>
      ))}
    </Row>
  );
}

const useStyles = makeStyles((C) => ({
  hero: { padding: 22, borderRadius: R.cardLg },
  card: { padding: 18, borderRadius: R.cardLg },
  between: { justifyContent: 'space-between' },
  title: { color: C.ink, fontSize: 34, fontWeight: '800', letterSpacing: -1.2, marginTop: 10 },
  why: { color: C.grey, fontSize: 15, marginTop: 4, lineHeight: 21 },
  chips: { gap: 8, marginTop: 16, flexWrap: 'wrap' },
  next: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, padding: 14, borderRadius: R.tile, backgroundColor: C.fill },
  cardTitle: { color: C.ink, fontSize: 19, fontWeight: '700', letterSpacing: -0.3 },
  letter: { color: C.grey, fontSize: 13, fontWeight: '600' },
  legend: { flexWrap: 'wrap', gap: 14, rowGap: 6, marginTop: 14, justifyContent: 'center' },
  rule: { height: 1, backgroundColor: C.line, marginVertical: 16 },
  statValue: { ...num, color: C.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.6 },
  statLabel: { color: C.grey, fontSize: 13, marginTop: 2 },
  thumb: { width: 56, height: 56, borderRadius: 14, backgroundColor: C.fill, overflow: 'hidden' },
}));
