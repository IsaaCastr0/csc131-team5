import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router, useIsFocused } from 'expo-router';
import { ReactNode, useEffect, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import Reanimated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { dashboard, raceEstimates, records } from '@/core/coach';
import { fmtMonthYear, fmtShortDate } from '@/core/dates';
import { fmtDist, fmtDuration, fmtHours, fmtPace } from '@/core/format';
import { demoState } from '@/core/demo';
import { goalsInfo, goalsOf } from '@/core/planner';
import { useNow, useStore } from '@/state/store';
import { ProgressDots, RouteTrace } from '@/ui/charts';
import { useAppearance, useColors } from '@/ui/appearance';
import { Button, Card, CountUp, FadeUp, Press, Row, T, tap } from '@/ui/kit';
import { JoyIn, staggerAt } from '@/ui/joy';
import { SPRING } from '@/ui/motion';
import { PopIn, Segmented } from '@/ui/moves';
import { GoalSheet, Paywall } from '@/ui/sheets';
import { useSheet } from '@/ui/sheet';
import { TabPage } from '@/ui/screen';

export default function You() {
  const { state, dispatch } = useStore();
  const now = useNow();
  const sheet = useSheet();
  const { mode, setMode } = useAppearance();
  const C = useColors();
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [erase, setErase] = useState(false);
  const [sample, setSample] = useState(false);
  const focused = useIsFocused();
  const p = state.profile;
  if (!p) return null;
  const u = p.units;
  const rec = records(state);
  const races = raceEstimates(state, now);
  const f = dashboard(state, now).fitness;
  // A best set in the last 7 days gets a small "New" badge that bounces in.
  const isNew = (at?: number) => at !== undefined && now - at < 7 * 86_400_000;
  const initials =
    p.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'R';

  const profile = (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <View style={{ minHeight: 84, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.fill2, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ fontSize: 21, fontWeight: '800', color: C.ink2 }}>{initials}</T>
        </View>
        <View style={{ flex: 1, paddingVertical: 14 }}>
          <T style={{ fontSize: 26, fontWeight: '800', letterSpacing: -0.8 }} numberOfLines={1}>{p.name}</T>
          <T style={{ color: C.grey, fontSize: 14, marginTop: 1 }}>{`Running since ${fmtMonthYear(p.joinedAt)}`}</T>
          <T style={{ color: C.ink2, fontSize: 14, marginTop: 2 }}>{`${goalsOf(p).length > 1 ? 'Goals' : 'Goal'}: ${goalsInfo(goalsOf(p)).title.toLowerCase()}, ${p.runDays.length} ${p.runDays.length === 1 ? 'day' : 'days'} a week`}</T>
        </View>
      </View>
      <Hairline />
      <T style={{ color: C.grey, fontSize: 13, fontWeight: '700', paddingHorizontal: 18, paddingTop: 12 }}>All time</T>
      <View style={{ minHeight: 60, paddingHorizontal: 18, paddingBottom: 6, flexDirection: 'row', alignItems: 'center' }}>
        <Stat value={rec.totals.runs} format={(n) => String(Math.round(n))} label="runs" />
        <Stat value={rec.totals.distanceM} format={(m) => fmtDist(m, u, 0)} label={u === 'mi' ? 'miles' : 'km'} />
        <Stat value={rec.totals.movingS} format={fmtHours} label="hours" />
      </View>
    </Card>
  );

  const fitness = (
    <Section title="Estimated 5K">
      <View style={{ padding: 18 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <CountUp value={f.est} format={fmtDuration} duration={700} delay={120} style={{ fontSize: 34, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] }} />
          <T style={{ color: C.ink2, fontSize: 14, marginBottom: 5 }}>{`Goal ${fmtDuration(f.goal)} · ${f.est > f.goal ? `${fmtDuration(f.est - f.goal)} to go` : 'reached'}`}</T>
        </Row>
        <T style={{ color: C.grey, fontSize: 13, marginTop: 2, marginBottom: 14 }}>
          {!state.runs.some((r) => r.startedAt >= now - 42 * 86_400_000)
            ? 'From what you told us at setup. Your first runs will sharpen it.'
            : f.fourWeeksAgo > f.est
              ? `From your runs in the last 6 weeks. ${fmtDuration(f.fourWeeksAgo - f.est)} faster than 4 weeks ago.`
              : 'From your runs in the last 6 weeks. A benchmark run sharpens it.'}
        </T>
        <ProgressDots value={Math.max(f.est, f.goal)} start={f.start + 30} goal={f.goal} classic />
      </View>
    </Section>
  );

  const settings = (
    <Section title="Settings">
      <SettingRow
        label="Appearance"
        control={
          <Segmented
            value={mode}
            onChange={setMode}
            style={{ width: 204 }}
            options={[
              { key: 'system', label: 'System' },
              { key: 'light', label: 'Light' },
              { key: 'dark', label: 'Dark' },
            ]}
          />
        }
      />
      <SettingRow
        label="Units"
        control={
          <Segmented
            value={u}
            onChange={(units) => dispatch({ type: 'settingsChanged', patch: { units } })}
            style={{ width: 150 }}
            options={[
              { key: 'mi', label: 'Miles' },
              { key: 'km', label: 'Km' },
            ]}
          />
        }
      />
      <ToggleRow label="Voice coaching" sub="Spoken cues for steps and splits" on={p.voice} onChange={(v) => dispatch({ type: 'settingsChanged', patch: { voice: v } })} />
      <ToggleRow label="Auto-pause" sub="Stops the clock at crossings" on={p.autoPause} onChange={(v) => dispatch({ type: 'settingsChanged', patch: { autoPause: v } })} />
      <ToggleRow label="Demo GPS" sub="Replays a route for indoor testing" on={p.demoGps} onChange={(v) => dispatch({ type: 'settingsChanged', patch: { demoGps: v } })} />
      <SettingRow label="Goals and run days" sub={`${goalsInfo(goalsOf(p)).title} · ${p.runDays.length} days`} chevron onPress={() => sheet.open(<GoalSheet state={state} />)} />
      <SettingRow label="Lace Pro" value={p.pro ? 'Active' : 'Upgrade'} chevron={!p.pro} onPress={p.pro ? undefined : () => sheet.open(<Paywall />)} />
      <SettingRow label="Test lab" chevron onPress={() => router.push('/lab')} last />
    </Section>
  );

  const recordsCard = (
    <Section title="Records">
      <PopIn delay={staggerAt(0)} from={0.97}>
        <ValueRow label="Fastest mile" isNew={isNew(rec.mile?.run.startedAt)} badgeDelay={staggerAt(0) + 260} value={rec.mile ? fmtDuration(rec.mile.value) : '–'} sub={rec.mile && fmtShortDate(rec.mile.run.startedAt)} onPress={rec.mile && (() => router.push(`/run/${rec.mile!.run.id}`))} />
      </PopIn>
      <PopIn delay={staggerAt(1)} from={0.97}>
        <ValueRow label="Fastest 5K" isNew={isNew(rec.fiveK?.run.startedAt)} badgeDelay={staggerAt(1) + 260} value={rec.fiveK ? fmtDuration(rec.fiveK.value) : '–'} sub={rec.fiveK && fmtShortDate(rec.fiveK.run.startedAt)} onPress={rec.fiveK && (() => router.push(`/run/${rec.fiveK!.run.id}`))} />
      </PopIn>
      <PopIn delay={staggerAt(2)} from={0.97}>
        <ValueRow label="Longest run" isNew={isNew(rec.longest?.run.startedAt)} badgeDelay={staggerAt(2) + 260} value={rec.longest ? `${fmtDist(rec.longest.value, u, 1)} ${u}` : '–'} sub={rec.longest && fmtShortDate(rec.longest.run.startedAt)} onPress={rec.longest && (() => router.push(`/run/${rec.longest!.run.id}`))} />
      </PopIn>
      <PopIn delay={staggerAt(3)} from={0.97}>
        <ValueRow label="Biggest week" value={`${fmtDist(rec.bestWeekM, u, 1)} ${u}`} last />
      </PopIn>
    </Section>
  );

  const predictions = (
    <Section title="Race predictions">
      {races.map((r, i) => {
        const locked = r.pro && !p.pro;
        return (
          <RowShell key={r.label} minHeight={64} last={i === races.length - 1}>
            <T style={{ flex: 1, fontSize: 16, fontWeight: '600' }}>{r.label}</T>
            {locked ? (
              <Press onPress={() => sheet.open(<Paywall />)} style={{ height: 30, borderRadius: 15, paddingHorizontal: 12, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }}>
                <T style={{ color: C.ink2, fontSize: 13, fontWeight: '700' }}>Pro</T>
              </Press>
            ) : (
              <View style={{ alignItems: 'flex-end' }}>
                <T style={{ fontWeight: '800', fontSize: 16, fontVariant: ['tabular-nums'] }}>{fmtDuration(r.seconds)}</T>
                {Math.abs(r.distanceM - (u === 'mi' ? 1609.344 : 1000)) > 1 && (
                  <T style={{ color: C.grey, fontSize: 12, marginTop: 1 }}>{`${fmtPace(r.seconds / (r.distanceM / 1000), u)} /${u}`}</T>
                )}
              </View>
            )}
          </RowShell>
        );
      })}
    </Section>
  );

  const routes = state.routes.length ? (
    <Section title="Routes">
      {state.routes.map((r, i) => (
        <RowShell key={r.id} minHeight={70} last={i === state.routes.length - 1} separatorInset={74}>
          <View style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: C.fill, overflow: 'hidden' }}>
            <RouteTrace track={r.track} width={44} height={44} strokeWidth={1.7} dots={false} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            {editing === r.id ? (
              <TextInput
                autoFocus
                value={name}
                onChangeText={setName}
                onBlur={() => setEditing(null)}
                onSubmitEditing={() => {
                  if (name.trim()) dispatch({ type: 'routeRenamed', routeId: r.id, name: name.trim() });
                  setEditing(null);
                }}
                style={{ fontSize: 16, fontWeight: '700', color: C.ink, backgroundColor: C.fill, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) }}
              />
            ) : (
              <Press
                onPress={() => {
                  setName(r.name);
                  setEditing(r.id);
                }}
                haptic={false}>
                <T style={{ fontWeight: '700', fontSize: 16 }} numberOfLines={1}>{r.name}</T>
              </Press>
            )}
            <T style={{ color: C.grey, fontSize: 13, marginTop: 2 }} numberOfLines={1}>{`${fmtDist(r.distanceM, u, 1)} ${u} · ${r.runIds.length} ${r.runIds.length === 1 ? 'run' : 'runs'}`}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T style={{ fontWeight: '800', fontVariant: ['tabular-nums'] }}>{fmtDuration(r.bestS)}</T>
            <T style={{ color: C.grey, fontSize: 12, marginTop: 1 }}>best</T>
          </View>
        </RowShell>
      ))}
    </Section>
  ) : null;

  const data = (
    <View>
      <T style={{ color: C.grey, fontSize: 13, fontWeight: '700', paddingHorizontal: 6, marginBottom: 7 }}>Demo and data</T>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {/* Demo day: replay the first-run flow without losing runs, or fill the app with sample runs. */}
        <SettingRow label="Replay onboarding" sub="Your runs stay" chevron onPress={() => router.push('/onboarding')} />
        {sample ? (
          <View style={{ padding: 14 }}>
            <Row style={{ gap: 10 }}>
              <Button kind="secondary" label="Cancel" style={{ flex: 1 }} onPress={() => setSample(false)} />
              <Button
                label="Load sample runs"
                style={{ flex: 1 }}
                onPress={() => {
                  dispatch({ type: 'demoSeeded', state: demoState(Date.now()) });
                  tap('success');
                  setSample(false);
                }}
              />
            </Row>
          </View>
        ) : (
          <SettingRow label="Load sample runs" sub="Replaces your data with 8 weeks of runs" onPress={() => setSample(true)} />
        )}
        {erase ? (
          <View style={{ padding: 14 }}>
            <Row style={{ gap: 10 }}>
              <Button kind="secondary" label="Cancel" style={{ flex: 1 }} onPress={() => setErase(false)} />
              <Button
                label="Erase everything"
                style={{ flex: 1, backgroundColor: C.danger }}
                onPress={() => {
                  dispatch({ type: 'reset' });
                  tap('heavy');
                  router.replace('/onboarding');
                }}
              />
            </Row>
          </View>
        ) : (
          <SettingRow label="Erase all my data" danger onPress={() => setErase(true)} last />
        )}
      </Card>
      <T style={{ color: C.grey, fontSize: 12, textAlign: 'center', marginTop: 8 }}>{`Lace ${Constants.expoConfig?.version ?? ''} · Everything is stored on this device only.`}</T>
    </View>
  );

  return (
    <TabPage title="You">
      {[profile, fitness, recordsCard, predictions, routes, settings, data].filter(Boolean).map((x, i) => (
        <FadeUp key={i} delay={staggerAt(i, 55)}>
          {x}
        </FadeUp>
      ))}
    </TabPage>
  );
}

function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  const C = useColors();
  return (
    <View>
      <Row style={{ justifyContent: 'space-between', paddingHorizontal: 6, marginBottom: 7 }}>
        <T style={{ color: C.grey, fontSize: 13, fontWeight: '700' }}>{title}</T>
        {right}
      </Row>
      <Card style={{ padding: 0, overflow: 'hidden' }}>{children}</Card>
    </View>
  );
}

function Hairline({ inset = 18 }: { inset?: number }) {
  const C = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginLeft: inset }} />;
}

const APressable = Animated.createAnimatedComponent(Pressable);

function RowPress({ onPress, style, children, scale = 0.97, accessibilityLabel, accessibilityRole = 'button', accessibilityState }: { onPress: () => void; style?: StyleProp<ViewStyle>; children: ReactNode; scale?: number; accessibilityLabel?: string; accessibilityRole?: 'button' | 'switch'; accessibilityState?: { checked?: boolean } }) {
  const [s] = useState(() => new Animated.Value(1));
  const to = (v: number) => Animated.spring(s, { toValue: v, useNativeDriver: Platform.OS !== 'web', speed: 40, bounciness: 6 }).start();
  return (
    <APressable
      accessibilityRole={accessibilityRole}
      accessibilityState={accessibilityState}
      aria-checked={accessibilityState?.checked}
      accessibilityLabel={accessibilityLabel}
      onPressIn={() => to(scale)}
      onPressOut={() => to(1)}
      onPress={() => {
        tap();
        onPress();
      }}
      style={[style, { transform: [{ scale: s }] }]}>
      {children}
    </APressable>
  );
}

function RowShell({ children, onPress, last, minHeight = 60, separatorInset = 18, accessibilityLabel, accessibilityRole, accessibilityState }: { children: ReactNode; onPress?: false | (() => void); last?: boolean; minHeight?: number; separatorInset?: number; accessibilityLabel?: string; accessibilityRole?: 'button' | 'switch'; accessibilityState?: { checked?: boolean } }) {
  const style = { minHeight, paddingHorizontal: 18, paddingVertical: 9, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 };
  return (
    <View>
      {onPress ? (
        <RowPress onPress={onPress} accessibilityLabel={accessibilityLabel} accessibilityRole={accessibilityRole} accessibilityState={accessibilityState} style={style} scale={0.99}>
          {children}
        </RowPress>
      ) : (
        <View style={style}>{children}</View>
      )}
      {!last && <Hairline inset={separatorInset} />}
    </View>
  );
}

function SettingRow({ label, sub, value, control, onPress, chevron, danger, last, accessibilityRole, accessibilityState }: { label: string; sub?: string; value?: string; control?: ReactNode; onPress?: () => void; chevron?: boolean; danger?: boolean; last?: boolean; accessibilityRole?: 'button' | 'switch'; accessibilityState?: { checked?: boolean } }) {
  const C = useColors();
  return (
    <RowShell onPress={onPress} last={last} minHeight={64} accessibilityLabel={label} accessibilityRole={accessibilityRole} accessibilityState={accessibilityState}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={{ fontSize: 16, fontWeight: '600', color: danger ? C.danger : C.ink }} numberOfLines={1}>{label}</T>
        {sub ? <T style={{ color: C.grey, fontSize: 13, marginTop: 2 }} numberOfLines={1}>{sub}</T> : null}
      </View>
      {value ? (
        <T style={{ color: C.grey, fontSize: 14, flexShrink: 1 }} numberOfLines={1}>
          {value}
        </T>
      ) : null}
      {control}
      {chevron && <Ionicons name="chevron-forward" size={17} color={C.grey2} />}
    </RowShell>
  );
}

function ToggleRow({ label, sub, on, onChange, last }: { label: string; sub: string; on: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  return <SettingRow label={label} sub={sub} control={<Switch on={on} />} onPress={() => onChange(!on)} last={last} accessibilityRole="switch" accessibilityState={{ checked: on }} />;
}

function ValueRow({ label, value, sub, onPress, last, isNew, badgeDelay = 0 }: { label: string; value: string; sub?: string | false; onPress?: false | (() => void); last?: boolean; isNew?: boolean; badgeDelay?: number }) {
  const C = useColors();
  return (
    <RowShell onPress={onPress || undefined} last={last} minHeight={64}>
      <Row style={{ flex: 1, gap: 8 }}>
        <T style={{ fontSize: 16, fontWeight: '600' }}>{label}</T>
        {isNew ? (
          <JoyIn delay={badgeDelay}>
            <View style={{ backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 8, height: 22, justifyContent: 'center' }}>
              <T style={{ color: C.onInk, fontSize: 12, fontWeight: '800' }}>New</T>
            </View>
          </JoyIn>
        ) : null}
      </Row>
      <View style={{ alignItems: 'flex-end' }}>
        <T style={{ fontWeight: '800', fontSize: 16, fontVariant: ['tabular-nums'] }}>{value}</T>
        {sub ? <T style={{ color: C.grey, fontSize: 12, marginTop: 1 }}>{sub}</T> : null}
      </View>
      {onPress && <Ionicons name="chevron-forward" size={17} color={C.grey2} />}
    </RowShell>
  );
}

function Stat({ value, format, label }: { value: number; format: (n: number) => string; label: string }) {
  const C = useColors();
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <CountUp value={value} format={format} duration={800} delay={180} style={{ fontSize: 21, fontWeight: '800', letterSpacing: -0.5, fontVariant: ['tabular-nums'] }} />
      <T style={{ color: C.grey, fontSize: 12, marginTop: 2 }}>{label}</T>
    </View>
  );
}

/** The knob springs across and the track fills with ink, like iOS. */
function Switch({ on }: { on: boolean }) {
  const C = useColors();
  const reduced = useReducedMotion();
  const k = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    k.value = reduced ? (on ? 1 : 0) : withSpring(on ? 1 : 0, SPRING.slide);
  }, [on, reduced, k]);
  const off = C.fill2;
  const onC = C.good;
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(k.value, [0, 1], [off, onC]) }));
  const kOff = C.scheme === 'dark' ? C.ink : C.card;
  const kOn = C.scheme === 'dark' ? C.onInk : C.card;
  const knob = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(k.value, [0, 1], [kOff, kOn]),
    transform: [{ translateX: k.value * 20 }, { scaleX: 1 + 0.12 * Math.sin(Math.PI * Math.min(1, Math.max(0, k.value))) }],
  }));
  return (
    <Reanimated.View style={[{ width: 50, height: 30, borderRadius: 15, padding: 2, justifyContent: 'center' }, track]}>
      <Reanimated.View
        style={[
          {
            width: 26,
            height: 26,
            borderRadius: 13,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: C.line2,
          },
          knob,
        ]}
      />
    </Reanimated.View>
  );
}
