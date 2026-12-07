import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { dashboard, paceFor, planWeek, statusOf, today } from '@/core/coach';
import { addDays, dayKey, fmtShortDate, MON_FIRST, WEEKDAY_LETTER, WEEKDAY_LONG, weekday } from '@/core/dates';
import { fmtCompact, fmtDist, fmtDuration, fmtHours, fmtPace, unitMeters } from '@/core/format';
import type { Session, SessionType, State, Units } from '@/core/types';
import { useNow, useStore } from '@/state/store';
import { makeStyles, useColors } from '@/ui/appearance';
import { AreaChart, Bars, PillGrid, ProgressDots, RouteTrace } from '@/ui/charts';
import { useFrame } from '@/ui/frame';
import { Delta, Press, Row, T } from '@/ui/kit';
import { GoalSheet, SessionSheet, StatSheet, stepsSummary } from '@/ui/sheets';
import { useSheet } from '@/ui/sheet';
import { num, R, serif } from '@/ui/theme';

const SESSION_WORD: Record<SessionType, string> = {
  easy: 'easy',
  recovery: 'recovery',
  long: 'long',
  tempo: 'tempo',
  intervals: 'intervals',
  hills: 'hills',
  strides: 'easy + strides',
  runwalk: 'run/walk',
  benchmark: 'benchmark',
};

type HeroModel = {
  eyebrow: string;
  title: string;
  secondary: string;
  coach: string;
  button: string;
  buttonLabel: string;
  onStart: () => void;
  status?: string;
  onDetails?: () => void;
  textAction?: { label: string; onPress: () => void };
};

function heroTitle(session: Session): string {
  if (session.type === 'benchmark') return session.title.charAt(0).toLowerCase() + session.title.slice(1);
  return `${session.estMinutes} min ${SESSION_WORD[session.type]}`;
}

function heroSize(title: string): number {
  if (title.length <= 12) return 56;
  if (title.length <= 15) return 46;
  if (title.length <= 19) return 43;
  return 34;
}

function targetLine(session: Session, state: State, now: number, u: Units): string {
  const work = session.steps.find((x) => x.kind === 'work' && x.pace && x.pace !== 'walk');
  const detail = session.steps.length > 1 ? stepsSummary(session.steps, u) : undefined;
  if (!work?.pace) return detail ?? 'No pace target';
  const range = paceFor(state, work.pace, now);
  const pace = `around ${fmtPace((range[0] + range[1]) / 2, u)}/${u}`;
  return detail ? `${detail} · ${pace}` : pace;
}

function doneLine(session: Session, state: State, u: Units): string {
  const run = state.runs.find((r) => r.id === session.runId);
  if (!run || run.distanceM <= 0) return 'Logged today';
  return `Logged ${fmtDist(run.distanceM, u, 1)} ${u} in ${fmtDuration(run.movingS)}`;
}

export default function Home() {
  const { state } = useStore();
  const now = useNow();
  const frame = useFrame();
  const sheet = useSheet();
  const C = useColors();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const pressScale = reduceMotion ? 1 : 0.985;
  const t = today(state, now);
  const d = dashboard(state, now);
  const u = d.units;
  const pw = planWeek(state, now);
  const key = dayKey(now);
  const openStat = (kind: Parameters<typeof StatSheet>[0]['kind']) => sheet.open(<StatSheet kind={kind} state={state} now={now} />);

  const hero: HeroModel = (() => {
    if (t.kind === 'session') {
      const s = t.session;
      return {
        eyebrow: 'Your run today',
        status: t.done ? 'Completed' : t.carried ? 'Moved here' : undefined,
        title: heroTitle(s),
        secondary: t.done ? doneLine(s, state, u) : targetLine(s, state, now, u),
        coach: t.done ? 'Done for today. Anything extra is a bonus.' : t.why,
        button: 'Start',
        buttonLabel: t.done ? 'Start another run' : 'Start today’s run',
        onStart: () => router.push(t.done ? '/run/live' : { pathname: '/run/live', params: { sessionId: s.id } }),
        onDetails: () => sheet.open(<SessionSheet session={s} state={state} now={now} />),
      };
    }
    if (t.kind === 'rest') {
      const next = t.next;
      return {
        eyebrow: 'Today',
        title: 'Rest day',
        secondary: next ? `Next: ${next.title}, ${WEEKDAY_LONG[weekday(next.date)]}` : 'No more sessions in this block.',
        coach: 'Recovery is part of the plan.',
        button: 'Start',
        buttonLabel: 'Start a free run',
        onStart: () => router.push('/run/live'),
      };
    }
    if (t.kind === 'finished') {
      return {
        eyebrow: 'Today',
        title: 'Block complete',
        secondary: 'Start a new block from the Plan tab.',
        coach: 'Six weeks of work, banked.',
        button: 'Start',
        buttonLabel: 'Start a free run',
        onStart: () => router.push('/run/live'),
      };
    }
    return {
      eyebrow: 'Today',
      title: 'No plan yet',
      secondary: 'Choose a goal and the next six weeks take shape.',
      coach: 'Start simple. Lace adapts from the first run.',
      button: 'Build my plan',
      buttonLabel: 'Build my plan',
      onStart: () => sheet.open(<GoalSheet state={state} />),
      textAction: { label: 'Start a free run', onPress: () => router.push('/run/live') },
    };
  })();

  const pagePad = frame.width < 360 ? 20 : 26;
  const titleSize = Math.round(heroSize(hero.title) * Math.min(1, (frame.width - pagePad * 2) / 350));
  const heroText = (
    <View>
      <T
        numberOfLines={2}
        style={[
          styles.heroTitle,
          {
            fontSize: titleSize,
            lineHeight: Math.round(titleSize * 1.04),
            letterSpacing: -titleSize * 0.045,
          },
        ]}>
        {hero.title}
      </T>
      <T numberOfLines={2} style={styles.heroSecondary}>
        {hero.secondary}
      </T>
    </View>
  );

  const date = new Date(now).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase();
  const padTop = frame.insets.top + (frame.mode === 'web' ? 90 : 24);
  const bottomReserve = frame.mode === 'web' ? 44 : frame.insets.bottom + (frame.mode === 'phone' ? 90 : 84);
  const heroMin = Math.max(500, frame.height - padTop - bottomReserve);
  const secondaryGap = frame.mode === 'web' ? 64 : frame.insets.bottom + (frame.mode === 'phone' ? 102 : 96);
  const ranCount = d.grid.filter((c) => c.state === 'run').length;
  const plan = state.plan;
  const week = plan && pw ? { keys: MON_FIRST.map((_, i) => addDays(plan.startDate, pw.week * 7 + i)), week: pw.week, weeks: pw.weeks, sessions: plan.sessions } : undefined;
  const currentWeek = week && key >= week.keys[0] && key <= week.keys[6] ? week : undefined;
  const dayValues = d.days.map((x) => +(x.distanceM / unitMeters(u)).toFixed(1));
  const f = d.fitness;
  const recent = state.runs.slice(0, 3);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ paddingTop: padTop, paddingBottom: frame.mode === 'web' ? 70 : frame.insets.bottom + 124, paddingHorizontal: pagePad, alignItems: 'center' }}
      showsVerticalScrollIndicator={false}>
      <View style={styles.measure}>
        <View style={[styles.hero, { minHeight: heroMin }]}>
          <View style={styles.heroHeader}>
            <T style={styles.wordmark}>lace</T>
            <T style={styles.date} numberOfLines={1}>
              {date}
            </T>
          </View>
          <View style={styles.heroCenter}>
            <View style={styles.eyebrowRow}>
              <T style={styles.eyebrow}>{hero.eyebrow}</T>
              {hero.status ? <T style={[styles.status, { color: hero.status === 'Completed' ? C.goodInk : C.accentInk }]}>{hero.status}</T> : null}
            </View>
            {hero.onDetails ? (
              <Press onPress={hero.onDetails} scale={pressScale} accessibilityLabel="Session details" style={styles.heroPress}>
                {heroText}
              </Press>
            ) : (
              heroText
            )}
            <View style={styles.coachLine}>
              <View style={styles.coachDot} />
              <T style={styles.coachText} numberOfLines={2}>
                {hero.coach}
              </T>
            </View>
          </View>
          <View>
            <InkButton label={hero.button} accessibilityLabel={hero.buttonLabel} onPress={hero.onStart} scale={pressScale} />
            {hero.textAction ? (
              <Press onPress={hero.textAction.onPress} scale={pressScale} accessibilityLabel={hero.textAction.label} style={styles.textAction}>
                <T style={styles.textActionLabel}>{hero.textAction.label}</T>
              </Press>
            ) : null}
          </View>
        </View>

        <View style={[styles.secondary, { paddingTop: secondaryGap }]}>
          <View style={styles.statsRow}>
            <StatBlock value={String(d.tiles.runs.value)} label="runs" delta={d.tiles.runs.delta} onPress={() => openStat('runs')} scale={pressScale} />
            <StatBlock value={fmtCompact(+(d.tiles.distance.value / unitMeters(u)).toFixed(1))} label={u === 'mi' ? 'miles' : 'km'} delta={d.tiles.distance.delta} onPress={() => openStat('distance')} scale={pressScale} split />
            <StatBlock value={fmtHours(d.tiles.time.value)} label="hours" delta={d.tiles.time.delta} onPress={() => openStat('time')} scale={pressScale} split />
          </View>

          <Press onPress={() => openStat('grid')} scale={pressScale} accessibilityLabel="Last 30 days" style={styles.section}>
            <SectionHead title="Last 30 days" meta={`${ranCount} · goal ${d.goalPerWeek}/wk`} />
            <View style={styles.grid}>
              <PillGrid cells={d.grid} />
            </View>
          </Press>

          <View style={styles.section}>
            <SectionHead title="This week" meta={currentWeek ? `Week ${currentWeek.week + 1} of ${currentWeek.weeks}` : undefined} />
            {currentWeek ? (
              <View style={styles.weekDays}>
                {currentWeek.keys.map((k) => {
                  const s = currentWeek.sessions.find((x) => x.date === k);
                  const st = s ? statusOf(s, key) : undefined;
                  const isToday = k === key;
                  return (
                    <Press
                      key={k}
                      disabled={!s}
                      onPress={() => s && sheet.open(<SessionSheet session={s} state={state} now={now} />)}
                      scale={pressScale}
                      accessibilityLabel={s ? `${WEEKDAY_LONG[weekday(k)]}: ${s.title}` : `${WEEKDAY_LONG[weekday(k)]}: rest`}
                      style={styles.weekDay}>
                      <T style={styles.weekLetter}>{WEEKDAY_LETTER[weekday(k)]}</T>
                      <T style={[styles.weekNum, isToday && { color: C.accentInk }]}>{Number(k.slice(8))}</T>
                      <View
                        style={[
                          styles.weekMarker,
                          !s && styles.weekMarkerRest,
                          st === 'done' && { backgroundColor: C.ink },
                          st === 'today' && { borderWidth: 1.4, borderColor: C.accent, backgroundColor: C.fill },
                          (st === 'missed' || st === 'skipped') && { borderWidth: 1.2, borderColor: C.grey2, backgroundColor: 'transparent' },
                          st === 'missed' && { borderStyle: 'dashed' },
                        ]}
                      />
                    </Press>
                  );
                })}
              </View>
            ) : null}
            <Press onPress={() => openStat('week')} scale={pressScale} accessibilityLabel="This week summary" style={styles.weekChart}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T style={styles.chartCaption}>{`Daily distance · ${fmtDist(d.weekTotal, u, 1)} ${u}`}</T>
                <Delta value={d.weekDelta} />
              </Row>
              <Bars values={dayValues} labels={MON_FIRST.map((x) => WEEKDAY_LETTER[x])} highlight={d.todayIndex} height={76} compact fmt={(v) => (v > 0 ? v.toFixed(1) : '')} style={{ marginTop: 8 }} />
            </Press>
          </View>

          <Press onPress={() => openStat('distance')} scale={pressScale} accessibilityLabel="Distance trend" style={styles.section}>
            <SectionHead title="Distance trend" meta={`${fmtDist(d.weekly.reduce((a, b) => a + b, 0), u, 1)} ${u} · 8 weeks`} />
            <AreaChart values={d.weekly.map((m) => m / unitMeters(u))} height={82} style={styles.trend} />
          </Press>

          <Press onPress={() => router.push('/you')} scale={pressScale} accessibilityLabel="Estimated 5K" style={styles.section}>
            <SectionHead title="Estimated 5K" meta={`${fmtDuration(f.goal)} goal`} />
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 12 }}>
              <T style={styles.fitnessValue}>{fmtDuration(f.est)}</T>
              <T style={styles.sectionMeta}>{f.est > f.goal ? `${fmtDuration(f.est - f.goal)} to go` : 'goal reached'}</T>
            </Row>
            <T style={styles.fitnessNote}>{f.fourWeeksAgo > f.est ? `Down ${fmtDuration(f.fourWeeksAgo - f.est)} in 4 weeks` : 'Run a benchmark to sharpen this'}</T>
            <ProgressDots value={f.est} start={f.start + 30} goal={f.goal} />
          </Press>

          {recent.length ? (
            <View style={styles.section}>
              <SectionHead title="Recent runs" meta={`${state.runs.length} total`} />
              <View style={{ marginTop: 4 }}>
                {recent.map((r) => (
                  <Press key={r.id} onPress={() => router.push(`/run/${r.id}`)} scale={pressScale} accessibilityLabel={`${r.title}, ${fmtShortDate(r.startedAt)}`} style={styles.recentRow}>
                    <View style={styles.routeThumb}>
                      <RouteTrace track={r.track} width={46} height={46} strokeWidth={1.7} dots={false} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <T style={styles.recentTitle}>{r.title}</T>
                      <T style={styles.recentMeta}>{fmtShortDate(r.startedAt)}</T>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <T style={styles.recentValue}>
                        {fmtDist(r.distanceM, u)} {u}
                      </T>
                      <T style={styles.recentMeta}>
                        {fmtPace(r.movingS / (r.distanceM / 1000), u)} /{u}
                      </T>
                    </View>
                  </Press>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </View>
    </ScrollView>
  );
}

function InkButton({ label, accessibilityLabel, onPress, scale }: { label: string; accessibilityLabel: string; onPress: () => void; scale: number }) {
  const styles = useStyles();
  return (
    <Press onPress={onPress} scale={scale} accessibilityLabel={accessibilityLabel} style={styles.startButton}>
      <T style={styles.startLabel}>{label}</T>
    </Press>
  );
}

function SectionHead({ title, meta }: { title: string; meta?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.sectionHead}>
      <T style={styles.sectionTitle}>{title}</T>
      {meta ? (
        <T style={styles.sectionMeta} numberOfLines={1}>
          {meta}
        </T>
      ) : null}
    </View>
  );
}

function StatBlock({ value, label, delta, onPress, scale, split }: { value: string; label: string; delta?: number; onPress: () => void; scale: number; split?: boolean }) {
  const styles = useStyles();
  return (
    <Press onPress={onPress} scale={scale} accessibilityLabel={`${value} ${label}`} style={[styles.stat, split && styles.statSplit]}>
      <T style={styles.statValue}>{value}</T>
      <Row style={{ gap: 6, marginTop: 4 }}>
        <T style={styles.statLabel}>{label}</T>
        <Delta value={delta} />
      </Row>
    </Press>
  );
}

const useStyles = makeStyles((C) => ({
  measure: { width: '100%', maxWidth: 680, alignSelf: 'center' },
  hero: {},
  heroHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 20 },
  wordmark: { ...serif, color: C.ink, fontSize: 34, lineHeight: 38, letterSpacing: -0.7 },
  date: { color: C.grey, fontSize: 12, fontWeight: '600', letterSpacing: 1.8, textTransform: 'uppercase', textAlign: 'right', flexShrink: 1 },
  heroCenter: { flex: 1, justifyContent: 'center', paddingBottom: 36 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 20, gap: 12 },
  eyebrow: { color: C.grey, fontSize: 12, fontWeight: '700', letterSpacing: 1.8, textTransform: 'uppercase' },
  status: { fontSize: 13, fontWeight: '700' },
  heroPress: { width: '100%' },
  heroTitle: { ...num, color: C.ink, fontWeight: '800', marginTop: 10 },
  heroSecondary: { ...num, color: C.grey, fontSize: 23, lineHeight: 29, letterSpacing: -0.5, marginTop: 7 },
  coachLine: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 30, paddingRight: 12 },
  coachDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.accent },
  coachText: { color: C.ink2, fontSize: 17, lineHeight: 23, flex: 1 },
  startButton: { height: 62, borderRadius: R.pill, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  startLabel: { color: C.onInk, fontSize: 18, fontWeight: '700', letterSpacing: -0.2 },
  textAction: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 18 },
  textActionLabel: { color: C.grey, fontSize: 14, fontWeight: '600' },
  secondary: { paddingTop: 44 },
  statsRow: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  stat: { flex: 1, paddingVertical: 22, paddingRight: 10 },
  statSplit: { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: C.line, paddingLeft: 16 },
  statValue: { ...num, color: C.ink, fontSize: 27, fontWeight: '700', letterSpacing: -0.9 },
  statLabel: { color: C.grey, fontSize: 13 },
  section: { marginTop: 44 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 16 },
  sectionTitle: { color: C.ink, fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  sectionMeta: { color: C.grey, fontSize: 13, textAlign: 'right', flexShrink: 1 },
  grid: { marginTop: 18 },
  weekDays: { flexDirection: 'row', marginTop: 12 },
  weekDay: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 12 },
  weekLetter: { color: C.grey, fontSize: 11, fontWeight: '600' },
  weekNum: { ...num, color: C.ink, fontSize: 16, fontWeight: '700', marginTop: 3 },
  weekMarker: { width: 18, height: 6, borderRadius: 3, backgroundColor: C.fill2, marginTop: 7 },
  weekMarkerRest: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.grey2 },
  weekChart: { marginTop: 12, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  chartCaption: { color: C.grey, fontSize: 13 },
  trend: { marginTop: 12, opacity: 0.68 },
  fitnessValue: { ...num, color: C.ink, fontSize: 38, fontWeight: '800', letterSpacing: -1.4 },
  fitnessNote: { color: C.grey, fontSize: 13, marginTop: 2, marginBottom: 12 },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  routeThumb: { width: 46, height: 46, borderRadius: 14, backgroundColor: C.fill, overflow: 'hidden' },
  recentTitle: { color: C.ink, fontSize: 15, fontWeight: '700' },
  recentMeta: { color: C.grey, fontSize: 13, marginTop: 2 },
  recentValue: { ...num, color: C.ink, fontSize: 15, fontWeight: '700' },
}));
