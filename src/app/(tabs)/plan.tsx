import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import { planWeek, statusOf, type SessionStatus } from '@/core/coach';
import { addDays, dayKey, daysBetween, fmtShortDate, MON_FIRST, WEEKDAY_SHORT } from '@/core/dates';
import { goalsInfo, goalsOf } from '@/core/planner';
import type { Session, State, Step } from '@/core/types';
import { useNow, useStore } from '@/state/store';
import { useColors } from '@/ui/appearance';
import { Button, Card, Eyebrow, FadeUp, Press, Row, T } from '@/ui/kit';
import { SPRING, STAGGER } from '@/ui/motion';
import { Bump, PopIn } from '@/ui/moves';
import { TabPage } from '@/ui/screen';
import { useSheet } from '@/ui/sheet';
import { GoalSheet, SessionSheet } from '@/ui/sheets';
import { R } from '@/ui/theme';

export default function Plan() {
  const { state } = useStore();
  const now = useNow();
  const sheet = useSheet();
  const C = useColors();
  const plan = state.plan;
  const pw = planWeek(state, now);
  const change = (
    <Press onPress={() => sheet.open(<GoalSheet state={state} />)} accessibilityLabel="Change plan" scale={0.96} style={[styles.change, { backgroundColor: C.card }]}>
      <T style={{ color: C.ink, fontSize: 14, fontWeight: '700' }}>Change</T>
    </Press>
  );

  if (!plan || !pw) {
    return (
      <TabPage title="Plans">
        <Card style={{ padding: 22, borderRadius: R.cardLg }}>
          <PopIn delay={STAGGER} from={0.6} style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
            <NoPlanBadge />
          </PopIn>
          <T style={{ fontSize: 28, fontWeight: '800', letterSpacing: -0.9 }}>No plan yet</T>
          <T style={{ color: C.grey, fontSize: 15, lineHeight: 21, marginTop: 6 }}>Pick a goal and your run days. Lace plans 6 weeks of runs around them.</T>
          <Button style={{ marginTop: 20 }} label="Build my plan" onPress={() => sheet.open(<GoalSheet state={state} />)} />
        </Card>
      </TabPage>
    );
  }

  const goal = goalsInfo(goalsOf(plan));
  const key = dayKey(now);
  const weekStartKey = addDays(plan.startDate, pw.week * 7);
  const benchmark = [...plan.sessions].reverse().find((s) => s.type === 'benchmark');
  const daysToBenchmark = benchmark ? daysBetween(key, benchmark.date) : undefined;
  const benchmarkLine = benchmarkCopy(daysToBenchmark);
  const runsPerWeek = state.profile?.runDays.length ?? 0;
  const weekDays = MON_FIRST.map((day, i) => {
    const date = addDays(weekStartKey, i);
    return {
      day,
      date,
      isToday: date === key,
      session: plan.sessions.find((s) => s.date === date),
    };
  });
  const weeks = Array.from({ length: pw.weeks }, (_, w) => {
    const sessions = plan.sessions.filter((s) => s.week === w);
    return { w, planned: sessions.length, done: sessions.filter((s) => s.runId).length };
  });
  // Runs due by today: how many were run. Honest about missed ones, no "weeks done" when a week had gaps.
  const due = plan.sessions.filter((s) => s.date < key || (s.date === key && s.runId));
  const ran = due.filter((s) => s.runId).length;
  const toCome = pw.weeks - pw.week - 1;
  const progressLine = [due.length ? `${ran} of ${due.length} runs done so far.` : 'Your first run is coming up.', toCome ? `${toCome} more ${toCome === 1 ? 'week' : 'weeks'} after this one.` : 'This is the last week.'].join(' ');

  return (
    <TabPage title="Plans" right={change}>
      <Card style={{ padding: 20, borderRadius: R.cardLg }}>
        <T style={{ color: C.grey, fontSize: 14 }}>{`Your ${pw.weeks}-week plan · ${runsPerWeek} runs a week`}</T>
        <T style={{ fontSize: 30, fontWeight: '800', letterSpacing: -1, marginTop: 4 }}>{goal.title}</T>
        <T style={{ color: C.ink2, fontSize: 15, lineHeight: 21, marginTop: 4 }}>{goal.blurb}</T>

        <Journey weeks={weeks} current={pw.week} label={`Week ${pw.week + 1} of ${pw.weeks}. ${progressLine}`} />
        <T style={{ color: C.grey, fontSize: 14, marginTop: 10 }}>{progressLine}</T>
      </Card>

      <Card style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8, borderRadius: R.cardLg }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T style={{ fontSize: 19, fontWeight: '700', letterSpacing: -0.3 }}>{`Week ${pw.week + 1} of ${pw.weeks}`}</T>
          <T style={{ color: C.grey, fontSize: 15 }}>{weekRange(weekStartKey)}</T>
        </Row>
        <View style={{ marginTop: 8 }}>
          {weekDays.map((d, i) => (
            <FadeUp key={d.date} delay={STAGGER * (4 + i)}>
              <WeekRow
                day={d.day}
                session={d.session}
                isToday={d.isToday}
                todayKey={key}
                delay={STAGGER * (4 + i)}
                onPress={() => d.session && sheet.open(<SessionSheet session={d.session} state={state} now={now} />)}
              />
              {i < weekDays.length - 1 && !d.isToday && !weekDays[i + 1].isToday && <Hairline />}
            </FadeUp>
          ))}
        </View>
      </Card>

      {benchmarkLine ? <T style={{ color: C.grey, fontSize: 15, marginTop: 4, paddingHorizontal: 4 }}>{benchmarkLine}</T> : null}

      <Row style={{ gap: 26, paddingHorizontal: 4 }}>
        <FooterLink label="Plan details" onPress={() => sheet.open(<PlanDetailsSheet state={state} now={now} />)} />
      </Row>
    </TabPage>
  );
}

function WeekRow({ day, session, isToday, todayKey, onPress, delay }: { day: number; session?: Session; isToday: boolean; todayKey: string; onPress: () => void; delay: number }) {
  const C = useColors();
  const status = session ? statusOf(session, todayKey) : undefined;
  const label = session ? shortSession(session) : 'Rest';
  const statusLabel = status ? copyForStatus(status, session?.changed) : '';
  const statusColor = status === 'done' || status === 'today' || statusLabel === 'Adjusted' ? C.ink : C.grey;
  const rowStyle = [styles.dayRow, isToday && { borderWidth: 1.5, borderColor: C.ink, borderRadius: R.tile, paddingHorizontal: 12, marginHorizontal: -12 }];
  const content = (
    <>
      <T style={[styles.weekday, { color: isToday ? C.ink : C.grey, fontWeight: isToday ? '700' : '500' }]}>{WEEKDAY_SHORT[day]}</T>
      <T style={[styles.dayTitle, { color: status === 'skipped' ? C.grey : C.ink }]} numberOfLines={1}>
        {label}
      </T>
      <View style={styles.statusWrap}>
        {status === 'done' ? (
          <DoneCheck delay={delay + 160} />
        ) : statusLabel ? (
          <T
            style={{
              color: statusColor,
              fontSize: status === 'today' ? 12 : 13,
              fontWeight: status === 'today' ? '800' : '600',
              letterSpacing: status === 'today' ? 1.3 : 0,
            }}>
            {statusLabel}
          </T>
        ) : null}
      </View>
    </>
  );

  if (!session) return <View style={rowStyle}>{content}</View>;
  return (
    <Press onPress={onPress} accessibilityLabel={`${WEEKDAY_SHORT[day]}, ${label}${statusLabel ? `, ${statusLabel}` : ''}`} scale={0.985} style={rowStyle}>
      {content}
    </Press>
  );
}

/** Ink check that pops in after its row lands, then gives one small happy bounce. */
function DoneCheck({ delay }: { delay: number }) {
  const C = useColors();
  const landed = useAfter(delay + 220);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessible accessibilityLabel="Done">
      <PopIn delay={delay} from={0.4}>
        <Bump trigger={landed} amount={0.2}>
          <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark" size={13} color={C.card} />
          </View>
        </Bump>
      </PopIn>
      <T style={{ color: C.ink, fontSize: 13, fontWeight: '600' }}>Done</T>
    </View>
  );
}

/** 1 once `ms` have passed since mount (0 under Reduce Motion). */
function useAfter(ms: number) {
  const reduced = useReducedMotion();
  const [on, setOn] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const id = setTimeout(() => setOn(1), ms);
    return () => clearTimeout(id);
  }, [ms, reduced]);
  return on;
}

function NoPlanBadge() {
  const C = useColors();
  return (
    <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="calendar-outline" size={26} color={C.ink} />
    </View>
  );
}

type WeekDone = { w: number; planned: number; done: number };
const LS = 22; // the you-are-here marker on the journey

/**
 * The plan as a little trail: one stop per week. An ink marker slides from week 1 to this week
 * as the line fills behind it, then breathes a soft halo. Past weeks are ink, the rest are quiet rings.
 */
function Journey({ weeks, current, label }: { weeks: WeekDone[]; current: number; label: string }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const n = weeks.length;
  const lh = 0;
  const cx = (i: number) => ((i + 0.5) / n) * w;
  const x = useSharedValue(0);
  useEffect(() => {
    if (!w) return;
    const to = cx(current) - LS / 2;
    if (reduced || current === 0) {
      x.value = to;
      return;
    }
    x.value = cx(0) - LS / 2;
    x.value = withDelay(STAGGER * 3, withSpring(to, SPRING.soft));
    // cx depends only on w and n
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, current, reduced, n, x]);
  const x0 = w ? cx(0) : 0;
  const lacey = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const fill = useAnimatedStyle(() => ({ width: Math.max(0, x.value + LS / 2 - x0) }));
  const nodeTop = lh + 10;
  return (
    <View style={{ marginTop: 18 }} accessible accessibilityLabel={label} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={{ height: nodeTop + 18 }}>
        {w > 0 && (
          <>
            <View style={{ position: 'absolute', top: nodeTop + 6, left: x0, width: cx(n - 1) - x0, height: 4, borderRadius: 2, backgroundColor: C.fill2 }} />
            <Animated.View style={[{ position: 'absolute', top: nodeTop + 6, left: x0, height: 4, borderRadius: 2, backgroundColor: C.ink }, fill]} />
            {weeks.map((wk, i) => {
              const past = i < current;
              const cur = i === current;
              const full = wk.planned > 0 && wk.done >= wk.planned;
              return (
                <PopIn key={wk.w} delay={STAGGER * (1 + i)} from={0.4} style={{ position: 'absolute', top: nodeTop, left: cx(i) - 8 }}>
                  <View
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: 8,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: past ? (full ? C.ink : C.card) : C.card,
                      borderWidth: past && full ? 0 : cur ? 3 : 2,
                      borderColor: past || cur ? C.ink : C.quiet,
                    }}>
                    {past && full ? <Ionicons name="checkmark" size={10} color={C.card} /> : null}
                  </View>
                </PopIn>
              );
            })}
            <Animated.View style={[{ position: 'absolute', top: nodeTop + 8 - LS / 2, left: 0, width: LS, height: LS }, lacey]}>
              <Halo size={LS} />
              <View style={{ width: LS, height: LS, borderRadius: LS / 2, backgroundColor: C.ink, borderWidth: 4, borderColor: C.card }} />
            </Animated.View>
          </>
        )}
      </View>
      <View style={{ flexDirection: 'row', marginTop: 6 }}>
        {weeks.map((wk, i) => (
          <T key={wk.w} style={{ flex: 1, fontSize: 12, textAlign: 'center', color: i === current ? C.ink : C.grey, fontWeight: i === current ? '800' : '500' }}>{`Wk ${wk.w + 1}`}</T>
        ))}
      </View>
    </View>
  );
}

/** A soft ring that grows and fades behind the marker, on a slow loop. */
function Halo({ size }: { size: number }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const k = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    k.value = withRepeat(withTiming(1, { duration: 1600 }), -1);
    return () => cancelAnimation(k);
  }, [k, reduced]);
  const st = useAnimatedStyle(() => ({ opacity: 0.28 * (1 - k.value), transform: [{ scale: 1 + 1.1 * k.value }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: C.ink }, st]} />;
}

function FooterLink({ label, onPress }: { label: string; onPress: () => void }) {
  const C = useColors();
  return (
    <Press onPress={onPress} accessibilityLabel={label} scale={0.96} style={{ paddingVertical: 9, paddingRight: 4 }}>
      <T style={{ color: C.grey, fontSize: 13, fontWeight: '600' }}>{label}</T>
    </Press>
  );
}

function PlanDetailsSheet({ state, now }: { state: State; now: number }) {
  const C = useColors();
  const plan = state.plan;
  const pw = planWeek(state, now);
  if (!plan || !pw) return null;

  const goal = goalsInfo(goalsOf(plan));
  const notes = state.notes.slice(0, 3);
  const futureWeeks = Array.from({ length: Math.max(0, pw.weeks - pw.week - 1) }, (_, i) => pw.week + 1 + i);

  return (
    <View>
      <Eyebrow style={{ marginTop: 4 }}>Plan details</Eyebrow>
      <T style={{ fontSize: 34, fontWeight: '800', letterSpacing: -1.2, marginTop: 10 }}>{goal.title}</T>
      <T style={{ color: C.ink2, fontSize: 15, lineHeight: 21, marginTop: 6 }}>{`${pw.weeks} weeks · ${state.profile?.runDays.length ?? 0} runs a week. ${goal.blurb}`}</T>

      <View style={{ marginTop: 24 }}>
        <Eyebrow>Coming up</Eyebrow>
        <View style={{ marginTop: 4 }}>
          {futureWeeks.length ? (
            futureWeeks.map((w, i) => {
              const sessions = plan.sessions.filter((s) => s.week === w);
              const mins = sessions.reduce((a, s) => a + s.estMinutes, 0);
              return (
                <View key={w}>
                  {i > 0 && <Hairline />}
                  <Row style={{ paddingVertical: 12, alignItems: 'flex-start', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1, paddingRight: 16 }}>
                      <T style={{ fontWeight: '700' }}>{`Week ${w + 1}${w === 3 ? ' · lighter' : w === pw.weeks - 1 ? ' · benchmark' : ''}`}</T>
                      <T style={{ color: C.grey, fontSize: 13, lineHeight: 18, marginTop: 2 }} numberOfLines={2}>
                        {sessions.map((s) => s.title).join(' · ')}
                      </T>
                    </View>
                    <T style={{ color: C.ink2, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{`${mins} min`}</T>
                  </Row>
                </View>
              );
            })
          ) : (
            <T style={{ color: C.grey, marginTop: 8 }}>Final week. Finish with the benchmark.</T>
          )}
        </View>
      </View>

      {notes.length ? (
        <View style={{ marginTop: 24 }}>
          <Eyebrow>Coach notes</Eyebrow>
          {notes.map((n, i) => (
            <T key={n.id} style={{ color: C.ink2, fontSize: 15, lineHeight: 21, marginTop: i ? 10 : 8 }}>
              {n.text}
            </T>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Hairline() {
  const C = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.line }} />;
}

function copyForStatus(status: SessionStatus, changed?: string): string {
  if (status === 'today') return 'TODAY';
  if (status === 'done') return 'Done';
  if (status === 'missed') return 'Missed';
  if (status === 'skipped') return 'Skipped';
  return changed ? 'Adjusted' : '';
}

function benchmarkCopy(days?: number): string | undefined {
  if (days === undefined || days < 0) return undefined;
  if (days === 0) return 'Benchmark day is today';
  if (days === 1) return 'Benchmark day is tomorrow';
  if (days < 10) return `${days} days to your benchmark`;
  const weeks = Math.round(days / 7);
  return `${weeks} week${weeks === 1 ? '' : 's'} to your benchmark`;
}

function weekRange(startKey: string): string {
  const start = fmtShortDate(new Date(startKey + 'T12:00').getTime());
  const end = fmtShortDate(new Date(addDays(startKey, 6) + 'T12:00').getTime());
  const [startMonth, startDay] = start.split(' ');
  const [endMonth, endDay] = end.split(' ');
  return startMonth === endMonth ? `${startMonth} ${startDay} – ${endDay}` : `${start} – ${end}`;
}

function shortSession(s: Session): string {
  if (s.type === 'benchmark') return s.title;
  const names: Record<Session['type'], string> = {
    easy: 'Easy',
    recovery: 'Recovery',
    long: 'Long',
    strides: 'Strides',
    tempo: 'Tempo',
    intervals: 'Intervals',
    hills: 'Hills',
    runwalk: 'Run/walk',
    benchmark: 'Benchmark',
  };
  const work = s.steps.filter((step) => step.kind === 'work');
  const repeated = work.length > 1 && work.every((step) => step.label === work[0].label && step.distanceM === work[0].distanceM && step.durationS === work[0].durationS);
  if (repeated && (s.type === 'intervals' || s.type === 'tempo' || s.type === 'hills' || s.type === 'strides')) {
    return `${names[s.type]} ${work.length}×${compactStepAmount(work[0])}`;
  }
  return `${names[s.type]} ${s.estMinutes} min`;
}

function compactStepAmount(step: Step): string {
  if (step.distanceM) {
    if (step.distanceM < 1000) return String(step.distanceM);
    if (step.distanceM % 1000 === 0) return `${step.distanceM / 1000}K`;
    return String(Math.round(step.distanceM));
  }
  if (step.durationS) return step.durationS < 120 ? `${step.durationS}s` : `${Math.round(step.durationS / 60)} min`;
  return 'open';
}

const styles = StyleSheet.create({
  dayRow: {
    minHeight: 62,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
  },
  weekday: {
    width: 52,
    fontSize: 16,
    fontWeight: '500',
  },
  dayTitle: {
    flex: 1,
    fontSize: 22,
    fontWeight: '500',
    letterSpacing: -0.4,
  },
  statusWrap: {
    width: 74,
    alignItems: 'flex-end',
  },
  change: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, marginBottom: 6 },
});
