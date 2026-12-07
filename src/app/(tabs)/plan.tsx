import { Ionicons } from '@expo/vector-icons';
import { ScrollView, View } from 'react-native';
import { planWeek, statusOf, SessionStatus } from '@/core/coach';
import { addDays, dayKey, fmtShortDate, MON_FIRST, WEEKDAY_LETTER, WEEKDAY_SHORT, weekday } from '@/core/dates';
import { Level, WORKOUTS } from '@/core/library';
import { GOAL_INFO, isHard } from '@/core/planner';
import { useNow, useStore } from '@/state/store';
import { useColors } from '@/ui/appearance';
import { useFrame } from '@/ui/frame';
import { Card, CardHeader, Chip, Dashed, Eyebrow, Press, Row, StatusPill, T } from '@/ui/kit';
import { GoalSheet, SessionSheet, stepsSummary, WorkoutSheet } from '@/ui/sheets';
import { useSheet } from '@/ui/sheet';

const STATUS: Record<SessionStatus, { label: string; tone: 'green' | 'grey' | 'blue' | 'dark'; icon: 'checkmark-circle' | 'ellipse-outline' | 'radio-button-on' | 'close-circle-outline' | 'remove-circle-outline' }> = {
  done: { label: 'Done', tone: 'green', icon: 'checkmark-circle' },
  today: { label: 'Today', tone: 'blue', icon: 'radio-button-on' },
  upcoming: { label: 'Planned', tone: 'grey', icon: 'ellipse-outline' },
  missed: { label: 'Missed', tone: 'grey', icon: 'close-circle-outline' },
  skipped: { label: 'Skipped', tone: 'grey', icon: 'remove-circle-outline' },
};

export default function Plan() {
  const { state } = useStore();
  const now = useNow();
  const frame = useFrame();
  const sheet = useSheet();
  const C = useColors();
  const plan = state.plan;
  const pw = planWeek(state, now);
  const key = dayKey(now);
  const u = state.profile?.units ?? 'mi';
  if (!plan || !pw) return null;
  const goal = GOAL_INFO[plan.goal];
  const weekStartKey = addDays(plan.startDate, pw.week * 7);
  const thisWeek = plan.sessions.filter((s) => s.week === pw.week);
  const notes = state.notes.slice(0, 3);
  const wide = frame.mode === 'web' && frame.width >= 980;
  const levels: Level[] = ['Beginner', 'Intermediate', 'Advanced'];

  const header = (
    <View style={{ paddingHorizontal: 4 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Eyebrow>{goal.block}</Eyebrow>
        <Press onPress={() => sheet.open(<GoalSheet state={state} />)} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.card, paddingHorizontal: 12, height: 32, borderRadius: 16 }}>
          <Ionicons name="options-outline" size={15} color={C.ink} />
          <T style={{ fontWeight: '700', fontSize: 13 }}>Change</T>
        </Press>
      </Row>
      <T style={{ fontSize: 42, fontWeight: '800', letterSpacing: -1.6, marginTop: 6 }}>{`Week ${pw.week + 1} of ${pw.weeks}`}</T>
      <T style={{ color: C.grey, fontSize: 15, marginTop: 2 }}>{`${goal.title} · ${state.profile?.runDays.length} runs a week`}</T>
      <Row style={{ gap: 5, marginTop: 16 }}>
        {Array.from({ length: pw.weeks }, (_, w) => (
          <View key={w} style={{ flex: 1 }}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: w < pw.week ? C.ink : w === pw.week ? C.accent : C.fill2 }} />
            <T style={{ fontSize: 11, color: w === pw.week ? C.ink : C.grey, fontWeight: '600', marginTop: 5 }}>{w === 3 ? 'Lighter' : w === 5 ? 'Test' : `W${w + 1}`}</T>
          </View>
        ))}
      </Row>
    </View>
  );

  const strip = (
    <Card style={{ padding: 14 }}>
      <Row style={{ gap: 4 }}>
        {MON_FIRST.map((_, i) => {
          const k = addDays(weekStartKey, i);
          const s = plan.sessions.find((x) => x.date === k);
          const st = s ? statusOf(s, key) : undefined;
          const isToday = k === key;
          return (
            <Press key={k} onPress={() => s && sheet.open(<SessionSheet session={s} state={state} now={now} />)} disabled={!s} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 16, backgroundColor: isToday ? C.fill : 'transparent' }}>
              <T style={{ color: C.grey, fontSize: 12, fontWeight: '600' }}>{WEEKDAY_LETTER[weekday(k)]}</T>
              <T style={{ fontSize: 17, fontWeight: '700', marginTop: 2, color: isToday ? C.accentInk : C.ink }}>{Number(k.slice(8))}</T>
              <View
                style={{
                  width: 26,
                  height: 12,
                  borderRadius: 6,
                  marginTop: 6,
                  backgroundColor: !s ? 'transparent' : st === 'done' ? C.ink : st === 'missed' || st === 'skipped' ? 'transparent' : C.fill,
                  borderWidth: !s ? 0 : st === 'done' ? 0 : 1.3,
                  borderStyle: st === 'missed' ? 'dashed' : 'solid',
                  borderColor: st === 'today' ? C.accent : C.grey2,
                }}
              />
              {s && isHard(s.type) && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: C.ink, marginTop: 4 }} />}
            </Press>
          );
        })}
      </Row>
    </Card>
  );

  const sessions = (
    <View style={{ gap: 10 }}>
      {thisWeek.map((s) => {
        const st = statusOf(s, key);
        const meta = STATUS[st];
        return (
          <Card key={s.id} onPress={() => sheet.open(<SessionSheet session={s} state={state} now={now} />)} style={{ padding: 18, opacity: st === 'skipped' ? 0.55 : 1 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={{ color: C.grey }}>{`${WEEKDAY_SHORT[weekday(s.date)]}, ${fmtShortDate(new Date(s.date + 'T12:00').getTime())}`}</T>
              <StatusPill label={meta.label} tone={meta.tone} icon={meta.icon} />
            </Row>
            <T style={{ fontSize: 24, fontWeight: '800', letterSpacing: -0.7, marginTop: 4 }}>{s.title}</T>
            {s.changed && <T style={{ color: C.accentInk, fontSize: 13, marginTop: 2 }}>{s.changed}</T>}
            <Row style={{ gap: 8, marginTop: 12 }}>
              <Chip icon="layers" label={stepsSummary(s.steps, u)} />
              <Chip icon="time" label={`${s.estMinutes} min`} />
              {isHard(s.type) && <Chip icon="flash" label="Key" />}
            </Row>
          </Card>
        );
      })}
    </View>
  );

  const coach = notes.length ? (
    <Card style={{ padding: 18, backgroundColor: C.ink }}>
      <Row style={{ gap: 8 }}>
        <Ionicons name="sparkles" size={15} color={C.onInk} />
        <T style={{ color: C.onInk2, fontWeight: '600' }}>What your coach changed</T>
      </Row>
      {notes.map((n, i) => (
        <View key={n.id}>
          {i > 0 && <Dashed color={C.onInk2} />}
          <T style={{ color: C.onInk, fontSize: 15, lineHeight: 21, paddingVertical: 10 }}>{n.text}</T>
        </View>
      ))}
    </Card>
  ) : null;

  const library = (
    <Card style={{ padding: 18 }}>
      <CardHeader icon="barbell" title="Workouts" sub="Beginner to advanced. Start any time." />
      {levels.map((lv) => (
        <View key={lv} style={{ marginTop: 14 }}>
          <T style={{ fontSize: 13, fontWeight: '700', color: C.grey, letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 4 }}>{lv}</T>
          {WORKOUTS.filter((w) => w.level === lv).map((w, i) => (
            <View key={w.id}>
              {i > 0 && <Dashed />}
              <Press onPress={() => sheet.open(<WorkoutSheet w={w} state={state} now={now} />)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, gap: 12 }} scale={0.98}>
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '700', fontSize: 16 }}>{w.title}</T>
                  <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }} numberOfLines={1}>
                    {w.blurb}
                  </T>
                </View>
                <Ionicons name="chevron-forward" size={17} color={C.grey2} />
              </Press>
            </View>
          ))}
        </View>
      ))}
    </Card>
  );

  const ahead = (
    <Card style={{ padding: 18 }}>
      <CardHeader icon="calendar" title="Coming up" />
      {Array.from({ length: pw.weeks - pw.week - 1 }, (_, i) => pw.week + 1 + i).map((w, i) => {
        const ss = plan.sessions.filter((s) => s.week === w);
        const mins = ss.reduce((a, s) => a + s.estMinutes, 0);
        return (
          <View key={w}>
            {i > 0 && <Dashed />}
            <Row style={{ paddingVertical: 11, justifyContent: 'space-between' }}>
              <View>
                <T style={{ fontWeight: '700' }}>{`Week ${w + 1}${w === 3 ? ' · lighter' : w === 5 ? ' · benchmark' : ''}`}</T>
                <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }}>{ss.map((s) => s.title).join(' · ')}</T>
              </View>
              <T style={{ color: C.ink2, fontWeight: '600' }}>{`${mins} min`}</T>
            </Row>
          </View>
        );
      })}
      {pw.week === pw.weeks - 1 && <T style={{ color: C.grey, marginTop: 8 }}>Final week. Finish with the benchmark.</T>}
    </Card>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: frame.insets.top + (frame.mode === 'web' ? 90 : 14), paddingBottom: frame.mode === 'web' ? 60 : 130, paddingHorizontal: 16, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
      {wide ? (
        <View style={{ width: '100%', maxWidth: 1120, flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: 12 }}>
            {header}
            {strip}
            {sessions}
          </View>
          <View style={{ flex: 1, gap: 12 }}>
            {coach}
            {library}
            {ahead}
          </View>
        </View>
      ) : (
        <View style={{ width: '100%', maxWidth: 560, gap: 12 }}>
          {header}
          {strip}
          {sessions}
          {coach}
          {library}
          {ahead}
        </View>
      )}
    </ScrollView>
  );
}
