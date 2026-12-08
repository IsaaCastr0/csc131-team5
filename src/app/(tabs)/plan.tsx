import { StyleSheet, View } from 'react-native';
import { planWeek, statusOf, type SessionStatus } from '@/core/coach';
import { addDays, dayKey, daysBetween, fmtShortDate, MON_FIRST, WEEKDAY_SHORT } from '@/core/dates';
import { GOAL_INFO } from '@/core/planner';
import type { Session, State, Step } from '@/core/types';
import { useNow, useStore } from '@/state/store';
import { useColors } from '@/ui/appearance';
import { Button, Card, Eyebrow, Press, Row, T } from '@/ui/kit';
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
          <T style={{ fontSize: 28, fontWeight: '800', letterSpacing: -0.9 }}>No plan yet</T>
          <T style={{ color: C.grey, fontSize: 15, lineHeight: 21, marginTop: 6 }}>Pick a goal and your run days. Lace plans 6 weeks of runs around them.</T>
          <Button style={{ marginTop: 20 }} label="Build my plan" onPress={() => sheet.open(<GoalSheet state={state} />)} />
        </Card>
      </TabPage>
    );
  }

  const goal = GOAL_INFO[plan.goal];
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

        <View style={{ flexDirection: 'row', gap: 5, marginTop: 20 }} accessible accessibilityLabel={`Week ${pw.week + 1} of ${pw.weeks}. ${progressLine}`}>
          {weeks.map(({ w, planned, done }) => {
            const past = w < pw.week;
            const current = w === pw.week;
            const share = planned ? done / planned : 0;
            return (
              <View key={w} style={{ flex: 1, gap: 6 }}>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: C.fill2, overflow: 'hidden' }}>
                  {past || current ? <View style={{ width: `${Math.round((current ? Math.max(share, 0.12) : share) * 100)}%`, height: '100%', backgroundColor: current ? C.accent : C.good }} /> : null}
                </View>
                <T style={{ fontSize: 12, textAlign: 'center', color: current ? C.accentInk : C.grey, fontWeight: current ? '800' : '500' }}>{`Wk ${w + 1}`}</T>
              </View>
            );
          })}
        </View>
        <T style={{ color: C.grey, fontSize: 14, marginTop: 10 }}>{progressLine}</T>
      </Card>

      <Card style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8, borderRadius: R.cardLg }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T style={{ fontSize: 19, fontWeight: '700', letterSpacing: -0.3 }}>{`Week ${pw.week + 1} of ${pw.weeks}`}</T>
          <T style={{ color: C.grey, fontSize: 15 }}>{weekRange(weekStartKey)}</T>
        </Row>
        <View style={{ marginTop: 8 }}>
          {weekDays.map((d, i) => (
            <View key={d.date}>
              <WeekRow
                day={d.day}
                session={d.session}
                isToday={d.isToday}
                todayKey={key}
                onPress={() => d.session && sheet.open(<SessionSheet session={d.session} state={state} now={now} />)}
              />
              {i < weekDays.length - 1 && !d.isToday && !weekDays[i + 1].isToday && <Hairline />}
            </View>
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

function WeekRow({ day, session, isToday, todayKey, onPress }: { day: number; session?: Session; isToday: boolean; todayKey: string; onPress: () => void }) {
  const C = useColors();
  const status = session ? statusOf(session, todayKey) : undefined;
  const label = session ? shortSession(session) : 'Rest';
  const statusLabel = status ? copyForStatus(status, session?.changed) : '';
  const statusColor = status === 'done' ? C.goodInk : status === 'today' || statusLabel === 'Adjusted' ? C.accentInk : C.grey;
  const rowStyle = [styles.dayRow, isToday && { borderWidth: 1, borderColor: C.accent, borderRadius: R.tile, paddingHorizontal: 12, marginHorizontal: -12 }];
  const content = (
    <>
      <T style={[styles.weekday, { color: isToday ? C.accentInk : C.grey }]}>{WEEKDAY_SHORT[day]}</T>
      <T style={[styles.dayTitle, { color: status === 'skipped' ? C.grey : C.ink }]} numberOfLines={1}>
        {label}
      </T>
      <View style={styles.statusWrap}>
        {statusLabel ? (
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

  const goal = GOAL_INFO[plan.goal];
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
