import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { planWeek, statusOf, type SessionStatus } from '@/core/coach';
import { addDays, dayKey, daysBetween, fmtShortDate, MON_FIRST, WEEKDAY_SHORT } from '@/core/dates';
import { WORKOUTS, type Level, type Workout } from '@/core/library';
import { GOAL_INFO } from '@/core/planner';
import type { Session, State, Step } from '@/core/types';
import { useNow, useStore } from '@/state/store';
import { useColors } from '@/ui/appearance';
import { useFrame } from '@/ui/frame';
import { Eyebrow, Press, Row, T } from '@/ui/kit';
import { useSheet } from '@/ui/sheet';
import { GoalSheet, SessionSheet, WorkoutSheet } from '@/ui/sheets';
import { R } from '@/ui/theme';

export default function Plan() {
  const { state } = useStore();
  const now = useNow();
  const frame = useFrame();
  const sheet = useSheet();
  const C = useColors();
  const plan = state.plan;
  const pw = planWeek(state, now);
  if (!plan || !pw) return null;

  const goal = GOAL_INFO[plan.goal];
  const key = dayKey(now);
  const weekStartKey = addDays(plan.startDate, pw.week * 7);
  const benchmark = [...plan.sessions].reverse().find((s) => s.type === 'benchmark');
  const daysToBenchmark = benchmark ? daysBetween(key, benchmark.date) : undefined;
  const benchmarkLine = benchmarkCopy(daysToBenchmark);
  const weekDays = MON_FIRST.map((day, i) => {
    const date = addDays(weekStartKey, i);
    return {
      day,
      date,
      isToday: date === key,
      session: plan.sessions.find((s) => s.date === date),
    };
  });

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{
        paddingTop: frame.insets.top + (frame.mode === 'web' ? 90 : 16),
        paddingBottom: frame.mode === 'web' ? 60 : 126,
        paddingHorizontal: 26,
        alignItems: 'center',
      }}
      showsVerticalScrollIndicator={false}>
      <View style={{ width: '100%', maxWidth: 560 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Eyebrow>{goal.block}</Eyebrow>
          <Press onPress={() => sheet.open(<GoalSheet state={state} />)} accessibilityLabel="Change plan" scale={0.96} style={{ paddingVertical: 8, paddingLeft: 14 }}>
            <T style={{ color: C.grey, fontSize: 13, fontWeight: '600' }}>Change</T>
          </Press>
        </Row>

        <T style={{ fontSize: 42, fontWeight: '800', letterSpacing: -1.7, marginTop: 8 }}>Your week</T>
        <T style={{ color: C.grey, fontSize: 16, marginTop: 3 }}>{`${weekRange(weekStartKey)} · Week ${pw.week + 1} of ${pw.weeks}`}</T>

        <View style={{ marginTop: 34 }}>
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

        {benchmarkLine ? <T style={{ color: C.grey, fontSize: 15, marginTop: 22 }}>{benchmarkLine}</T> : null}

        <Row style={{ gap: 26, marginTop: 34 }}>
          <FooterLink label="Plan details" onPress={() => sheet.open(<PlanDetailsSheet state={state} now={now} />)} />
          <FooterLink label="Workout library" onPress={() => sheet.open(<WorkoutLibrarySheet state={state} now={now} />)} />
        </Row>
      </View>
    </ScrollView>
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
      <T style={{ fontSize: 34, fontWeight: '800', letterSpacing: -1.2, marginTop: 10 }}>{goal.block}</T>
      <T style={{ color: C.ink2, fontSize: 15, lineHeight: 21, marginTop: 6 }}>{`${goal.title} · ${state.profile?.runDays.length ?? 0} runs a week. ${goal.blurb}`}</T>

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

function WorkoutLibrarySheet({ state, now }: { state: State; now: number }) {
  const C = useColors();
  const [selected, setSelected] = useState<Workout>();
  const levels: Level[] = ['Beginner', 'Intermediate', 'Advanced'];

  if (selected) return <LibraryWorkoutSheet w={selected} state={state} now={now} onBack={() => setSelected(undefined)} />;

  return (
    <View>
      <Eyebrow style={{ marginTop: 4 }}>Workout library</Eyebrow>
      <T style={{ fontSize: 34, fontWeight: '800', letterSpacing: -1.2, marginTop: 10 }}>Start any time.</T>
      <T style={{ color: C.ink2, fontSize: 15, lineHeight: 21, marginTop: 6 }}>Preset sessions outside your plan, beginner to advanced.</T>

      {levels.map((level) => (
        <View key={level} style={{ marginTop: 22 }}>
          <Eyebrow>{level}</Eyebrow>
          <View style={{ marginTop: 2 }}>
            {WORKOUTS.filter((w) => w.level === level).map((w, i) => (
              <View key={w.id}>
                {i > 0 && <Hairline />}
                <Press onPress={() => setSelected(w)} scale={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontWeight: '700', fontSize: 16 }}>{w.title}</T>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={C.grey2} />
                </Press>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function LibraryWorkoutSheet({ w, state, now, onBack }: { w: Workout; state: State; now: number; onBack: () => void }) {
  const C = useColors();
  return (
    <View>
      <Press onPress={onBack} accessibilityLabel="Back to workout library" scale={0.96} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, paddingVertical: 6, paddingRight: 12, marginLeft: -6 }}>
        <Ionicons name="chevron-back" size={16} color={C.grey} />
        <T style={{ color: C.grey, fontSize: 13, fontWeight: '600' }}>Workout library</T>
      </Press>
      <WorkoutSheet w={w} state={state} now={now} />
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
  return `${names[s.type]} ${s.estMinutes}`;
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
});
