import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { dashboard, paceFor, records, statusOf } from '@/core/coach';
import { addDays, dayKey, fmtDate, MON_FIRST, WEEKDAY_LETTER, WEEKDAY_LONG, weekday } from '@/core/dates';
import { fmtDist, fmtDuration, fmtHours, fmtPace, fmtPaceRange, fmtStepAmount, unitMeters } from '@/core/format';
import { GOAL_INFO, GOAL_ORDER, goalsOf } from '@/core/planner';
import { Workout } from '@/core/library';
import type { Goal, Session, State, Step } from '@/core/types';
import { uid, useStore } from '@/state/store';
import { AreaChart, Bars } from './charts';
import { Button, Card, Chip, CountUp, Eyebrow, IconName, Press, Row, T, tap } from './kit';
import { useColors } from './appearance';
import { useSheet } from './sheet';

export function SheetTitle({ eyebrow, icon, big, caption, sentence }: { eyebrow: string; icon?: IconName; big: string; caption: string; sentence?: string }) {
  const C = useColors();
  return (
    <View>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
        <Eyebrow style={{ fontSize: 12, letterSpacing: 1.3 }}>{eyebrow}</Eyebrow>
        {icon && <Ionicons name={icon} size={19} color={C.grey} />}
      </Row>
      <BigNumber text={big} />
      <T style={{ fontSize: 19, fontWeight: '700', letterSpacing: -0.3, marginTop: 1 }}>{caption}</T>
      {sentence ? <T style={{ color: C.ink2, fontSize: 15, lineHeight: 22, marginTop: 10 }}>{sentence}</T> : null}
    </View>
  );
}

/** Counts up numeric headlines like "46.9" or "12"; anything else renders as is. */
function BigNumber({ text }: { text: string }) {
  const style = { fontSize: 60, fontWeight: '800' as const, letterSpacing: -2.5, marginTop: 10, lineHeight: 66, fontVariant: ['tabular-nums' as const] };
  const n = Number(text);
  if (!isFinite(n)) return <T style={style}>{text}</T>;
  const digits = text.includes('.') ? text.split('.')[1].length : 0;
  return <CountUp value={n} format={(v) => v.toFixed(digits)} style={style} duration={800} delay={120} />;
}

function Glance({ rows }: { rows: [string, string][] }) {
  const C = useColors();
  return (
    <View style={{ marginTop: 20 }}>
      <T style={{ color: C.grey, fontSize: 13, fontWeight: '600', marginBottom: 3 }}>At a glance</T>
      {rows.map(([k, v], i) => (
        <View key={k}>
          {i > 0 && <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.line }} />}
          <Row style={{ justifyContent: 'space-between', paddingVertical: 10 }}>
            <T style={{ color: C.grey }}>{k}</T>
            <T style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{v}</T>
          </Row>
        </View>
      ))}
    </View>
  );
}

const weekLabels = (n: number) => Array.from({ length: n }, (_, i) => (i === n - 1 ? 'Now' : `${n - 1 - i}w`));

export function StatSheet({ kind, state, now }: { kind: 'runs' | 'distance' | 'time' | 'week' | 'grid'; state: State; now: number }) {
  const C = useColors();
  const d = dashboard(state, now);
  const u = d.units;
  const unitName = u === 'mi' ? 'miles' : 'kilometers';
  const dayLabels = MON_FIRST.map((x) => WEEKDAY_LETTER[x]);
  const runsWeekly = (() => {
    const out: number[] = [];
    for (let w = 7; w >= 0; w--) {
      const from = now - (w + 1) * 7 * 864e5;
      const to = now - w * 7 * 864e5;
      out.push(state.runs.filter((r) => r.startedAt > from && r.startedAt <= to).length);
    }
    return out;
  })();
  const rec = records(state);

  if (kind === 'runs' || kind === 'grid') {
    const t = d.tiles.runs;
    const ran = d.grid.filter((c) => c.state === 'run').length;
    const missed = d.grid.filter((c) => c.state === 'missed').length;
    return (
      <View>
        <SheetTitle
          eyebrow="Last 30 days"
          icon="footsteps-outline"
          big={String(t.value)}
          caption={t.value === 1 ? 'run logged' : 'runs logged'}
          sentence={`You ran on ${t.days} of the last 30 days${t.prev ? `, ${t.value >= t.prev ? `${t.value - t.prev} more` : `${t.prev - t.value} fewer`} runs than the 30 before` : ''}. Your goal is ${d.goalPerWeek} a week.`}
        />
        <Card style={{ marginTop: 20, padding: 18 }}>
          <T style={{ color: C.ink2, fontWeight: '600' }}>Runs per week</T>
          <T style={{ color: C.grey, fontSize: 13, marginTop: 2, marginBottom: 10 }}>Last 8 weeks</T>
          <Bars values={runsWeekly} labels={weekLabels(8)} highlight={7} height={150} />
        </Card>
        <Glance rows={[['Days with a run', String(ran)], ['Planned days missed', String(missed)], ['Best week', `${fmtDist(rec.bestWeekM, u, 1)} ${u}`]]} />
      </View>
    );
  }
  if (kind === 'distance') {
    const t = d.tiles.distance;
    const runs = d.tiles.runs.value || 1;
    return (
      <View>
        <SheetTitle
          eyebrow="Last 30 days"
          icon="map-outline"
          big={fmtDist(t.value, u, 1)}
          caption={`${unitName} run`}
          sentence={`About ${fmtDist(t.value / runs, u, 1)} ${u} per run. Longest: ${fmtDist(t.longest, u, 1)} ${u}.${t.delta !== undefined ? ` ${t.delta >= 0 ? 'Up' : 'Down'} ${Math.abs(t.delta)}% on the 30 days before.` : ''}`}
        />
        <Card style={{ marginTop: 20, padding: 0, overflow: 'hidden' }}>
          <View style={{ padding: 18, paddingBottom: 0 }}>
            <T style={{ color: C.ink2, fontWeight: '600' }}>Weekly distance</T>
            <T style={{ color: C.grey, fontSize: 13, marginTop: 2 }}>8-week trend</T>
          </View>
          <AreaChart values={d.weekly.map((m) => m / unitMeters(u))} dots height={160} labels={weekLabels(8)} style={{ marginTop: 8 }} />
        </Card>
        <Glance rows={[['This week', `${fmtDist(d.weekTotal, u, 1)} ${u}`], ['Lifetime', `${fmtDist(rec.totals.distanceM, u, 0)} ${u}`], ['Longest run ever', rec.longest ? `${fmtDist(rec.longest.value, u, 1)} ${u}` : '–']]} />
      </View>
    );
  }
  if (kind === 'time') {
    const t = d.tiles.time;
    return (
      <View>
        <SheetTitle
          eyebrow="Last 30 days"
          icon="time-outline"
          big={fmtHours(t.value)}
          caption="hours moving"
          sentence={`Your average run lasts ${Math.round(t.value / 60 / Math.max(1, d.tiles.runs.value))} minutes. Time on your feet builds endurance faster than anything else.`}
        />
        <Card style={{ marginTop: 20, padding: 18 }}>
          <T style={{ color: C.ink2, fontWeight: '600' }}>This week</T>
          <T style={{ color: C.grey, fontSize: 13, marginTop: 2, marginBottom: 10 }}>Minutes per day</T>
          <Bars values={d.days.map((x) => Math.round(x.movingS / 60))} labels={dayLabels} highlight={d.todayIndex} height={170} />
        </Card>
        <Glance rows={[['Lifetime', `${fmtHours(rec.totals.movingS)} h`], ['Runs', String(rec.totals.runs)], ['Change vs prior 30 days', t.delta !== undefined ? `${t.delta >= 0 ? '+' : ''}${t.delta}%` : '–']]} />
      </View>
    );
  }
  // week summary
  const runsThisWeek = state.runs.filter((r) => dayKey(r.startedAt) >= addDays(dayKey(now), -d.todayIndex));
  const avg = runsThisWeek.length ? runsThisWeek.reduce((a, r) => a + r.movingS, 0) / (runsThisWeek.reduce((a, r) => a + r.distanceM, 0) / 1000) : undefined;
  return (
    <View>
      <SheetTitle
        eyebrow="Week summary"
        icon="calendar-outline"
        big={fmtDist(d.weekTotal, u, 1)}
        caption={`${unitName} this week`}
        sentence={`${runsThisWeek.length} ${runsThisWeek.length === 1 ? 'run' : 'runs'} so far${d.weekDelta !== undefined ? `, ${d.weekDelta >= 0 ? `${d.weekDelta}% more` : `${Math.abs(d.weekDelta)}% less`} than this point last week` : ''}.`}
      />
      <Card style={{ marginTop: 20, padding: 18 }}>
        <T style={{ color: C.ink2, fontWeight: '600' }}>This week</T>
        <T style={{ color: C.grey, fontSize: 13, marginTop: 2, marginBottom: 10 }}>Daily {unitName}</T>
        <Bars values={d.days.map((x) => +(x.distanceM / unitMeters(u)).toFixed(1))} labels={dayLabels} highlight={d.todayIndex} height={170} fmt={(v) => v.toFixed(1)} />
      </Card>
      <Glance rows={[['Runs', String(runsThisWeek.length)], ['Time', fmtDuration(runsThisWeek.reduce((a, r) => a + r.movingS, 0))], ['Average pace', `${fmtPace(avg, u)} /${u}`]]} />
    </View>
  );
}

// ───────────────────────── session

export function stepsSummary(steps: Step[], u: 'mi' | 'km'): string {
  const work = steps.filter((s) => s.kind === 'work');
  if (work.length > 1) {
    const w = work[0];
    return `${work.length} × ${fmtStepAmount(w, u)}`;
  }
  if (work.length === 1) return fmtStepAmount(work[0], u);
  return `${steps.length} steps`;
}

export function StepList({ steps, state, now }: { steps: Step[]; state: State; now: number }) {
  const C = useColors();
  const u = state.profile?.units ?? 'mi';
  // Collapse repeats: "6 × Interval 400 m / Jog 90 s"
  const groups: { steps: Step[]; times: number }[] = [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.kind === 'work' && steps[i + 1]?.kind === 'recover') {
      let n = 0;
      const work = s;
      const rec = steps[i + 1];
      while (steps[i]?.kind === 'work' && steps[i].label === work.label) {
        n++;
        i += steps[i + 1]?.kind === 'recover' ? 2 : 1;
      }
      i--;
      groups.push({ steps: [work, rec], times: n });
    } else groups.push({ steps: [s], times: 1 });
  }
  return (
    <View style={{ marginTop: 6 }}>
      {groups.map((g, gi) => (
        <View key={gi} style={{ flexDirection: 'row', gap: 13 }}>
          <View style={{ alignItems: 'center', width: 12 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 17, backgroundColor: g.steps[0].kind === 'work' ? C.ink : C.card, borderWidth: 1.5, borderColor: g.steps[0].kind === 'work' ? C.ink : C.line2 }} />
            {gi < groups.length - 1 && <View style={{ flex: 1, width: 1, backgroundColor: C.line, marginTop: 5 }} />}
          </View>
          <View style={{ flex: 1, paddingVertical: 11 }}>
            <Row style={{ justifyContent: 'space-between', gap: 12 }}>
              <T style={{ fontSize: 15, fontWeight: '700', flexShrink: 1 }}>
                {g.times > 1 ? `${g.times} × ` : ''}
                {g.steps[0].label} {fmtStepAmount(g.steps[0], u)}
              </T>
              {g.steps[0].pace && g.steps[0].pace !== 'walk' ? <T style={{ color: C.grey, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{fmtPaceRange(paceFor(state, g.steps[0].pace, now), u)}</T> : null}
            </Row>
            {g.steps[1] && (
              <T style={{ color: C.grey, fontSize: 14, marginTop: 2 }}>
                {g.steps[1].label} {fmtStepAmount(g.steps[1], u)} between
              </T>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

export function SessionSheet({ session, state, now }: { session: Session; state: State; now: number }) {
  const C = useColors();
  const { dispatch } = useStore();
  const sheet = useSheet();
  const u = state.profile?.units ?? 'mi';
  const st = statusOf(session, dayKey(now));
  return (
    <View>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
        <Eyebrow style={{ fontSize: 12, letterSpacing: 1.3 }}>{`${WEEKDAY_LONG[weekday(session.date)]} · Week ${session.week + 1}`}</Eyebrow>
        <Ionicons name="flash-outline" size={18} color={C.grey} />
      </Row>
      <T style={{ fontSize: 34, fontWeight: '800', letterSpacing: -1.2, lineHeight: 39, marginTop: 10 }}>{session.title}</T>
      <T style={{ color: C.ink2, fontSize: 15, lineHeight: 22, marginTop: 7 }}>{session.changed ?? session.why}</T>
      <Row style={{ gap: 8, marginTop: 16 }}>
        <Chip icon="layers" label={stepsSummary(session.steps, u)} />
        <Chip icon="time" label={`~${session.estMinutes} min`} />
      </Row>
      <Card style={{ marginTop: 18, paddingVertical: 6 }}>
        <StepList steps={session.steps} state={state} now={now} />
      </Card>
      {st !== 'done' && (
        <View style={{ gap: 10, marginTop: 20 }}>
          <Button
            label={st === 'today' || st === 'missed' ? 'Start this run' : 'Do it today instead'}
            icon="play"
            onPress={() => {
              sheet.close();
              router.push({ pathname: '/run/live', params: { sessionId: session.id } });
            }}
          />
          {st !== 'skipped' && (
            <Button
              kind="ghost"
              label="Skip this one"
              onPress={() => {
                dispatch({ type: 'sessionSkipped', sessionId: session.id });
                sheet.close();
              }}
            />
          )}
        </View>
      )}
      {st === 'done' && session.runId && (
        <Button
          style={{ marginTop: 18 }}
          kind="secondary"
          label="See the run"
          onPress={() => {
            sheet.close();
            router.push(`/run/${session.runId}`);
          }}
        />
      )}
    </View>
  );
}

export function WorkoutSheet({ w, state, now }: { w: Workout; state: State; now: number }) {
  const C = useColors();
  const sheet = useSheet();
  const u = state.profile?.units ?? 'mi';
  return (
    <View>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
        <Eyebrow style={{ fontSize: 12, letterSpacing: 1.3 }}>{`${w.level} workout`}</Eyebrow>
        <Ionicons name="barbell-outline" size={18} color={C.grey} />
      </Row>
      <T style={{ fontSize: 33, fontWeight: '800', letterSpacing: -1.15, lineHeight: 38, marginTop: 10 }}>{w.title}</T>
      <T style={{ color: C.ink2, fontSize: 15, lineHeight: 22, marginTop: 7 }}>{w.blurb}</T>
      <Row style={{ gap: 8, marginTop: 16 }}>
        <Chip icon="layers" label={stepsSummary(w.steps, u)} />
      </Row>
      <Card style={{ marginTop: 18, paddingVertical: 6 }}>
        <StepList steps={w.steps} state={state} now={now} />
      </Card>
      <Button
        style={{ marginTop: 20 }}
        label="Start workout"
        icon="play"
        onPress={() => {
          sheet.close();
          router.push({ pathname: '/run/live', params: { workoutId: w.id } });
        }}
      />
    </View>
  );
}

// ───────────────────────── goal switcher

export function GoalSheet({ state }: { state: State }) {
  const C = useColors();
  const { dispatch } = useStore();
  const sheet = useSheet();
  const [goals, setGoals] = useState<Goal[]>(state.profile ? goalsOf(state.profile) : ['faster']);
  const toggle = (g: Goal) => setGoals((cur) => (cur.includes(g) ? (cur.length > 1 ? cur.filter((x) => x !== g) : cur) : GOAL_ORDER.filter((x) => x === g || cur.includes(x))));
  const [days, setDays] = useState<number[]>(state.profile?.runDays ?? [2, 4, 6]);
  return (
    <View>
      <Eyebrow style={{ marginTop: 2, fontSize: 12, letterSpacing: 1.3 }}>New block</Eyebrow>
      <T style={{ fontSize: 30, fontWeight: '800', letterSpacing: -1.05, lineHeight: 35, marginTop: 10 }}>Change your plan</T>
      <T style={{ color: C.ink2, marginTop: 7, lineHeight: 22 }}>Pick one or more goals. Your runs and records stay. The next 6 weeks are rebuilt from today.</T>
      <View style={{ gap: 9, marginTop: 18 }}>
        {GOAL_ORDER.map((g) => (
          <Press key={g} onPress={() => toggle(g)} accessibilityLabel={`${GOAL_INFO[g].title}${goals.includes(g) ? ", picked" : ""}`} style={[optStyle, { backgroundColor: C.card, borderColor: goals.includes(g) ? C.ink : C.line }]}>
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 16, fontWeight: '700' }}>{GOAL_INFO[g].title}</T>
              <T style={{ color: C.grey, marginTop: 2, fontSize: 14, lineHeight: 19 }}>{GOAL_INFO[g].blurb}</T>
            </View>
            <Ionicons name={goals.includes(g) ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={goals.includes(g) ? C.ink : C.grey2} />
          </Press>
        ))}
      </View>
      <T style={{ color: C.grey, fontSize: 13, fontWeight: '600', marginTop: 20, marginBottom: 8 }}>Run days</T>
      <DayPicker days={days} onChange={setDays} />
      <Button
        style={{ marginTop: 20 }}
        label="Rebuild my plan"
        disabled={days.length < 2}
        onPress={() => {
          dispatch({ type: 'planRebuilt', now: Date.now(), goal: goals[0], goals, runDays: days });
          tap('success');
          sheet.close();
        }}
      />
    </View>
  );
}

const optStyle = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, padding: 15, borderRadius: 20, borderWidth: 1 };

export function DayPicker({ days, onChange, dark }: { days: number[]; onChange: (d: number[]) => void; dark?: boolean }) {
  const C = useColors();
  return (
    <Row style={{ gap: 5 }}>
      {MON_FIRST.map((d) => {
        const on = days.includes(d);
        return (
          <Press
            key={d}
            onPress={() => onChange(on ? days.filter((x) => x !== d) : days.length >= 5 ? days : [...days, d].sort())}
            style={{ flex: 1, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.ink : dark ? C.fill : C.card, borderWidth: 1, borderColor: on ? C.ink : C.line }}>
            <T style={{ fontWeight: '700', color: on ? C.onInk : C.ink2 }}>{WEEKDAY_LETTER[d]}</T>
          </Press>
        );
      })}
    </Row>
  );
}

// ───────────────────────── paywall

export function Paywall() {
  const C = useColors();
  const { dispatch } = useStore();
  const sheet = useSheet();
  const [plan, setPlan] = useState<'year' | 'month'>('year');
  const [done, setDone] = useState(false);
  const features: [IconName, string, string][] = [
    ['footsteps', 'Ghost runs', 'Race your best time on every route you repeat'],
    ['trophy', 'Race predictions', '10K and half marathon times from your training'],
    ['color-palette', 'Share card styles', 'Dark and outline cards for your stories'],
  ];
  if (done)
    return (
      <View style={{ alignItems: 'center', paddingVertical: 28 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="checkmark" size={34} color={C.onInk} />
        </View>
        <T style={{ fontSize: 28, fontWeight: '800', letterSpacing: -0.9, marginTop: 18 }}>You're Pro.</T>
        <T style={{ color: C.grey, marginTop: 6 }}>Everything is unlocked. Enjoy the ghost.</T>
        <Button style={{ marginTop: 22, alignSelf: 'stretch' }} label="Done" onPress={sheet.close} />
      </View>
    );
  return (
    <View>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
        <Eyebrow style={{ fontSize: 12, letterSpacing: 1.3 }}>Lace Pro</Eyebrow>
        <MaterialCommunityIcons name="crown" size={21} color={C.grey} />
      </Row>
      <T style={{ fontSize: 31, fontWeight: '800', letterSpacing: -1.1, lineHeight: 36, marginTop: 10 }}>Everything, unlocked.</T>
      <View style={{ marginTop: 10 }}>
        {features.map(([icon, title, sub]) => (
          <Row key={title} style={{ gap: 13, paddingVertical: 9, alignItems: 'flex-start' }}>
            <Ionicons name={icon} size={20} color={C.ink2} style={{ marginTop: 2, width: 24 }} />
            <View style={{ flex: 1 }}>
              <T style={{ fontWeight: '700', fontSize: 15 }}>{title}</T>
              <T style={{ color: C.grey, fontSize: 14, lineHeight: 19, marginTop: 1 }}>{sub}</T>
            </View>
          </Row>
        ))}
      </View>
      <Row style={{ alignItems: 'flex-end', gap: 7, marginTop: 14 }}>
        <T style={{ fontSize: 42, fontWeight: '800', letterSpacing: -1.8, fontVariant: ['tabular-nums'] }}>{plan === 'year' ? '$19.99' : '$2.99'}</T>
        <T style={{ color: C.grey, fontSize: 17, fontWeight: '700', marginBottom: 8 }}>{plan === 'year' ? '/yr' : '/mo'}</T>
      </Row>
      <T style={{ color: C.ink2, marginTop: 2 }}>{plan === 'year' ? 'Works out to $1.67 a month · cancel anytime' : 'Billed monthly · cancel anytime'}</T>
      <Row style={{ gap: 10, marginTop: 16 }}>
        {(
          [
            ['year', 'Yearly', '$19.99 a year', 'SAVE 44%'],
            ['month', 'Monthly', '$2.99 a month', ''],
          ] as const
        ).map(([k, title, sub, badge]) => (
          <Press key={k} onPress={() => setPlan(k)} style={{ flex: 1, padding: 13, borderRadius: 18, minHeight: 90, backgroundColor: plan === k ? C.card : C.fill, borderWidth: 1, borderColor: plan === k ? C.ink : C.line }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={{ fontWeight: '700', fontSize: 16 }}>{title}</T>
              <Ionicons name={plan === k ? 'checkmark-circle' : 'ellipse-outline'} size={21} color={plan === k ? C.ink : C.grey2} />
            </Row>
            <T style={{ color: C.grey, marginTop: 2, fontSize: 14 }}>{sub}</T>
            {badge ? (
              <View style={{ alignSelf: 'flex-start', backgroundColor: C.goodBg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginTop: 7 }}>
                <T style={{ color: C.goodInk, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 }}>{badge}</T>
              </View>
            ) : null}
          </Press>
        ))}
      </Row>
      <Button
        style={{ marginTop: 20 }}
        label={plan === 'year' ? 'Start 7-day free trial' : 'Continue · $2.99/mo'}
        onPress={() => {
          dispatch({ type: 'proUnlocked' });
          tap('success');
          setDone(true);
        }}
      />
      <T style={{ color: C.grey, fontSize: 12, lineHeight: 16, marginTop: 10 }}>
        Class demo: purchases are simulated and nothing is charged. A real release would bill through your Apple ID and could be cancelled in Settings.
      </T>
      <Row style={{ justifyContent: 'space-between', marginTop: 10 }}>
        <Row style={{ gap: 16 }}>
          <T style={{ fontSize: 13, fontWeight: '600', color: C.ink2 }}>Terms</T>
          <T style={{ fontSize: 13, fontWeight: '600', color: C.ink2 }}>Privacy</T>
        </Row>
        <T style={{ fontSize: 13, fontWeight: '600', color: C.ink2 }}>Restore</T>
      </Row>
    </View>
  );
}

export function startFreeRun() {
  router.push('/run/live');
}

export { fmtDate, uid };
