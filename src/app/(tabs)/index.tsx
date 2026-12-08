import { Ionicons } from '@expo/vector-icons';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { paceFor, planWeek, today } from '@/core/coach';
import { dayKey, daysBetween, fmtDate, fmtTimeOfDay, MON_FIRST, WEEKDAY_LETTER, WEEKDAY_LONG, weekday } from '@/core/dates';
import { fmtDist, fmtDuration, fmtPace } from '@/core/format';
import { goalsInfo, goalsOf } from '@/core/planner';
import type { Run, Session, State, Units } from '@/core/types';
import { DayMark, thisWeek, weekRangeLabel } from '@/core/week';
import { useNow, useStore } from '@/state/store';
import { makeStyles, useColors } from '@/ui/appearance';
import { RouteTrace } from '@/ui/charts';
import { Button, Card, Chip, CountUp, Eyebrow, FadeUp, IconName, Press, Row, StatusPill, T, tap } from '@/ui/kit';
import { STAGGER } from '@/ui/motion';
import { Bump, PopIn } from '@/ui/moves';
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
    <TabPage title={greeting} sub={fmtDate(now)} barTitle="Home">
      <FadeUp delay={0}>
        <TodayCard state={state} now={now} u={u} />
      </FadeUp>
      <FadeUp delay={STAGGER * 2}>
        <WeekCard state={state} now={now} u={u} />
      </FadeUp>
      {latest ? (
        <FadeUp delay={STAGGER * 4}>
          <LatestRun run={latest} u={u} title={shown ? 'Previous run' : 'Latest run'} />
        </FadeUp>
      ) : null}
    </TabPage>
  );
}

function TodayCard({ state, now, u }: { state: State; now: number; u: Units }) {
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
          <PopIn delay={STAGGER * 3} from={0.6}>
            <StatusPill label="Done" />
          </PopIn>
        </Row>
        <HeroHead title={s.title} why="Nice work. That is today’s run done." hop />
        {run ? (
          <>
            <Stats
              items={[
                { value: fmtDist(run.distanceM, u), label: u === 'mi' ? 'Miles' : 'Kilometers', n: run.distanceM / unitM(u), format: (v) => v.toFixed(2) },
                { value: fmtPace(run.movingS / (run.distanceM / 1000), u), label: `Pace per ${u}` },
                { value: fmtDuration(run.movingS), label: 'Time', n: run.movingS, format: fmtDuration },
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
          <HeroHead title={s.title} why={t.why} chevron />
        </Press>
        <SessionChips session={s} state={state} now={now} u={u} />
        <StartButton style={{ marginTop: 20 }} icon="play" label="Start today’s run" onPress={() => router.push({ pathname: '/run/live', params: { sessionId: s.id } })} />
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
        <HeroHead title="Rest day" why="Rest is part of the plan. A walk is fine." />
        {next ? <NextUp session={next} now={now} /> : null}
        <Button style={{ marginTop: 18 }} kind="secondary" label="Run anyway" onPress={() => router.push('/start')} />
      </Card>
    );
  }

  if (t.kind === 'finished') {
    const goal = state.plan ? goalsInfo(goalsOf(state.plan)) : undefined;
    return (
      <Card style={styles.hero}>
        <Row style={styles.between}>
          <Eyebrow>Today</Eyebrow>
          <StatusPill label="Plan complete" icon="trophy" />
        </Row>
        <HeroHead title="You finished it." why={`All ${state.plan?.weeks ?? 6} weeks of your ${goal ? goal.title.toLowerCase() : ''} plan are behind you. Pick what comes next.`} hop />
        <StartButton style={{ marginTop: 20 }} label="Start a new plan" onPress={() => sheet.open(<GoalSheet state={state} />)} />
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
      <HeroHead title="Build a plan" why="Pick a goal and your run days. Lace plans the next 6 weeks for you." />
      <StartButton style={{ marginTop: 20 }} label="Build my plan" onPress={() => sheet.open(<GoalSheet state={state} />)} />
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
      <PopIn delay={STAGGER * 3}>
        <Chip icon="time" label={`${s.estMinutes} min`} />
      </PopIn>
      {pace ? (
        <PopIn delay={STAGGER * 4}>
          <Chip icon="speedometer" label={`${pace} /${u} target`} />
        </PopIn>
      ) : null}
      {work.length > 1 ? (
        <PopIn delay={STAGGER * 5}>
          <Chip icon="layers" label={stepsSummary(s.steps, u)} />
        </PopIn>
      ) : null}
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
        {/* Small line on top (label left, day right, same baseline), the run's name gets the full width below. */}
        <Row style={{ alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
          <T style={{ color: C.grey, fontSize: 13 }}>Next run</T>
          <T style={{ color: C.grey, fontSize: 13, fontWeight: '600' }}>{`${when} · ${session.estMinutes} min`}</T>
        </Row>
        <T style={{ fontSize: 17, fontWeight: '700', marginTop: 2 }} numberOfLines={1}>{session.title}</T>
      </View>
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
  // Marks land one by one after the card arrives, then today's mark gives one small nudge.
  const base = STAGGER * 4;
  const landed = useLanded(base + STAGGER * 7 + 260);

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
            <T style={[styles.letter, d.isToday && { color: C.ink, fontWeight: '800' }]}>{WEEKDAY_LETTER[MON_FIRST[i]]}</T>
            <PopIn delay={base + i * STAGGER} from={0.5}>
              <Bump trigger={d.isToday ? landed : 0} amount={0.18}>
                <Mark mark={d.mark} />
              </Bump>
            </PopIn>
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
          hasPlan
            ? { value: `${w.done} of ${w.planned}`, label: 'Plan runs done', n: w.done, format: (v) => `${Math.round(v)} of ${w.planned}` }
            : { value: String(w.runs), label: w.runs === 1 ? 'Run' : 'Runs', n: w.runs, format: (v) => String(Math.round(v)) },
          { value: fmtDist(w.distanceM, u, 1), label: u === 'mi' ? 'Miles run' : 'Km run', n: w.distanceM / unitM(u), format: (v) => v.toFixed(1) },
          { value: fmtMinutes(w.movingS), label: 'Time running', n: w.movingS, format: fmtMinutes },
        ]}
        delay={base}
      />
      {hasPlan && w.done < w.planned ? (
        <T style={{ color: C.grey, fontSize: 14, marginTop: 12 }}>{remainingLine(w.days, now)}</T>
      ) : hasPlan ? (
        <T style={{ color: C.ink, fontSize: 14, fontWeight: '600', marginTop: 12 }}>Every planned run this week is done.</T>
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
        <View style={[base, { backgroundColor: C.ink }]}>
          <Ionicons name="checkmark" size={icon} color={C.card} />
        </View>
      );
    case 'today':
      return (
        <View style={[base, { borderWidth: small ? 1.5 : 2.5, borderColor: C.ink }]}>
          <View style={{ width: size * 0.36, height: size * 0.36, borderRadius: size, backgroundColor: C.ink }} />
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
        delay={STAGGER * 6}
        items={[
          { value: fmtDist(run.distanceM, u), label: u === 'mi' ? 'Miles' : 'Kilometers', n: run.distanceM / unitM(u), format: (v) => v.toFixed(2) },
          { value: fmtPace(run.movingS / (run.distanceM / 1000), u), label: `Pace per ${u}` },
          { value: fmtDuration(run.movingS), label: 'Time', n: run.movingS, format: fmtDuration },
        ]}
      />
    </Card>
  );
}

type Stat = { value: string; label: string; /** when set, the number counts up to it */ n?: number; format?: (v: number) => string };

function Stats({ items, style, delay = 0 }: { items: Stat[]; style?: object; delay?: number }) {
  const styles = useStyles();
  return (
    <Row style={[{ alignItems: 'flex-start' }, style]}>
      {items.map((it) => (
        <View key={it.label} style={{ flex: 1 }}>
          {it.n !== undefined && it.format ? <CountUp value={it.n} format={it.format} delay={delay} duration={700} style={styles.statValue} /> : <T style={styles.statValue}>{it.value}</T>}
          <T style={styles.statLabel}>{it.label}</T>
        </View>
      ))}
    </Row>
  );
}

const unitM = (u: Units) => (u === 'mi' ? 1609.344 : 1000);

/** True once, `ms` after mount (never under Reduce Motion), so a mark can nudge after the others land. */
function useLanded(ms: number) {
  const reduced = useReducedMotion();
  const [on, setOn] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const id = setTimeout(() => setOn(1), ms);
    return () => clearTimeout(id);
  }, [ms, reduced]);
  return on;
}

/** The big card title. When there is something to celebrate, an ink check pops in beside it with one bounce. */
function HeroHead({ title, why, hop, chevron }: { title: string; why: string; hop?: boolean; chevron?: boolean }) {
  const C = useColors();
  const styles = useStyles();
  const landed = useLanded(STAGGER * 6 + 200);
  return (
    <Row style={{ alignItems: 'flex-end', gap: 8 }}>
      <View style={{ flex: 1 }}>
        <Row style={{ gap: 4, alignItems: 'flex-start' }}>
          <T style={[styles.title, { flexShrink: 1 }]}>{title}</T>
          {chevron ? <Ionicons name="chevron-forward" size={20} color={C.grey2} style={{ marginTop: 22 }} /> : null}
        </Row>
        <T style={styles.why} numberOfLines={3}>
          {why}
        </T>
      </View>
      {hop ? (
        <PopIn delay={STAGGER * 4} from={0.4} style={{ marginBottom: 6 }}>
          <Bump trigger={landed} amount={0.18}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="checkmark" size={30} color={C.onInk} />
            </View>
          </Bump>
        </PopIn>
      ) : null}
    </Row>
  );
}

/** The ink primary button with a firmer tap, for the one thing to do next. */
function StartButton({ label, icon, onPress, style }: { label: string; icon?: IconName; onPress: () => void; style?: object }) {
  const C = useColors();
  const styles = useStyles();
  return (
    <Press
      onPress={() => {
        tap('medium');
        onPress();
      }}
      haptic={false}
      scale={0.96}
      accessibilityLabel={label}
      style={[styles.start, style]}>
      {icon ? (
        <View style={styles.startIcon}>
          <Ionicons name={icon} size={12} color={C.ink} />
        </View>
      ) : null}
      <T style={{ color: C.onInk, fontSize: 16, fontWeight: '700', letterSpacing: -0.2 }}>{label}</T>
    </Press>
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
  start: { height: 54, borderRadius: R.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 22, backgroundColor: C.ink },
  startIcon: { width: 20, height: 20, borderRadius: 6, backgroundColor: C.onInk, alignItems: 'center', justifyContent: 'center', paddingLeft: 1 },
}));
