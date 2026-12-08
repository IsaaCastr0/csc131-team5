import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ReactNode, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { raceEstimates, records } from '@/core/coach';
import { fmtMonthYear, fmtShortDate } from '@/core/dates';
import { fmtDist, fmtDuration, fmtHours, fmtPace } from '@/core/format';
import { demoState } from '@/core/demo';
import { GOAL_INFO } from '@/core/planner';
import { useNow, useStore } from '@/state/store';
import { RouteTrace } from '@/ui/charts';
import { useAppearance, useColors } from '@/ui/appearance';
import { useFrame } from '@/ui/frame';
import { Button, Card, Press, Row, T, tap } from '@/ui/kit';
import { GoalSheet, Paywall } from '@/ui/sheets';
import { useSheet } from '@/ui/sheet';

export default function You() {
  const { state, dispatch } = useStore();
  const now = useNow();
  const frame = useFrame();
  const sheet = useSheet();
  const { mode, setMode } = useAppearance();
  const C = useColors();
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [erase, setErase] = useState(false);
  const [sample, setSample] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const p = state.profile;
  if (!p) return null;
  const u = p.units;
  const rec = records(state);
  const races = raceEstimates(state, now);
  const wide = frame.mode === 'web' && frame.width >= 980;
  const runs = showAll ? state.runs : state.runs.slice(0, 6);

  const profile = (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <View style={{ minHeight: 84, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ fontSize: 22, fontWeight: '800' }}>{p.name.slice(0, 1).toUpperCase()}</T>
        </View>
        <View style={{ flex: 1 }}>
          <T style={{ fontSize: 26, fontWeight: '800', letterSpacing: -0.8 }}>{p.name}</T>
          <T style={{ color: C.grey, fontSize: 14, marginTop: 1 }}>{`Running since ${fmtMonthYear(p.joinedAt)}`}</T>
        </View>
      </View>
      <Hairline />
      <View style={{ minHeight: 68, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center' }}>
        <Stat value={String(rec.totals.runs)} label="runs" />
        <Stat value={fmtDist(rec.totals.distanceM, u, 0)} label={u === 'mi' ? 'miles' : 'km'} />
        <Stat value={fmtHours(rec.totals.movingS)} label="hours" />
      </View>
    </Card>
  );

  const settings = (
    <Section title="Settings">
      <SettingRow
        label="Appearance"
        control={
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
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
            options={[
              { value: 'mi', label: 'Miles' },
              { value: 'km', label: 'Km' },
            ]}
          />
        }
      />
      <ToggleRow label="Voice coaching" sub="Spoken cues for steps and splits" on={p.voice} onChange={(v) => dispatch({ type: 'settingsChanged', patch: { voice: v } })} />
      <ToggleRow label="Auto-pause" sub="Stops the clock at crossings" on={p.autoPause} onChange={(v) => dispatch({ type: 'settingsChanged', patch: { autoPause: v } })} />
      <ToggleRow label="Demo GPS" sub="Replays a route for indoor testing" on={p.demoGps} onChange={(v) => dispatch({ type: 'settingsChanged', patch: { demoGps: v } })} />
      <SettingRow label="Goal and run days" sub={`${GOAL_INFO[p.goal].title} · ${p.runDays.length} days`} chevron onPress={() => sheet.open(<GoalSheet state={state} />)} />
      <SettingRow label="Lace Pro" value={p.pro ? 'Active' : 'Upgrade'} chevron={!p.pro} onPress={p.pro ? undefined : () => sheet.open(<Paywall />)} />
      <SettingRow label="Test lab" chevron onPress={() => router.push('/lab')} last />
    </Section>
  );

  const recordsCard = (
    <Section title="Records">
      <ValueRow label="Fastest mile" value={rec.mile ? fmtDuration(rec.mile.value) : '–'} sub={rec.mile && fmtShortDate(rec.mile.run.startedAt)} onPress={rec.mile && (() => router.push(`/run/${rec.mile!.run.id}`))} />
      <ValueRow label="Fastest 5K" value={rec.fiveK ? fmtDuration(rec.fiveK.value) : '–'} sub={rec.fiveK && fmtShortDate(rec.fiveK.run.startedAt)} onPress={rec.fiveK && (() => router.push(`/run/${rec.fiveK!.run.id}`))} />
      <ValueRow label="Longest run" value={rec.longest ? `${fmtDist(rec.longest.value, u, 1)} ${u}` : '–'} sub={rec.longest && fmtShortDate(rec.longest.run.startedAt)} onPress={rec.longest && (() => router.push(`/run/${rec.longest!.run.id}`))} />
      <ValueRow label="Biggest week" value={`${fmtDist(rec.bestWeekM, u, 1)} ${u}`} last />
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
                <T style={{ color: C.grey, fontSize: 12, marginTop: 1 }}>{`${fmtPace(r.seconds / (r.distanceM / 1000), u)} /${u}`}</T>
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

  const history = (
    <Section title="Run history" right={<T style={{ color: C.grey, fontSize: 13 }}>{state.runs.length}</T>}>
      {runs.map((r, i) => {
        const showAllRow = state.runs.length > 6;
        return (
          <RowShell key={r.id} minHeight={68} last={i === runs.length - 1 && !showAllRow} separatorInset={72} onPress={() => router.push(`/run/${r.id}`)}>
            <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: C.fill, overflow: 'hidden' }}>
              <RouteTrace track={r.track} width={42} height={42} strokeWidth={1.5} dots={false} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T style={{ fontWeight: '700', fontSize: 16 }} numberOfLines={1}>{r.title}</T>
              <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }}>{fmtShortDate(r.startedAt)}</T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{`${fmtDist(r.distanceM, u)} ${u}`}</T>
              <T style={{ color: C.grey, fontSize: 13, marginTop: 1, fontVariant: ['tabular-nums'] }}>{fmtDuration(r.movingS)}</T>
            </View>
          </RowShell>
        );
      })}
      {state.runs.length > 6 && (
        <RowShell minHeight={52} last onPress={() => setShowAll(!showAll)}>
          <T style={{ flex: 1, textAlign: 'center', fontWeight: '700' }}>{showAll ? 'Show less' : `Show all ${state.runs.length}`}</T>
        </RowShell>
      )}
      {!state.runs.length && (
        <View style={{ minHeight: 76, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 }}>
          <T style={{ color: C.grey, textAlign: 'center' }}>No runs yet. Your first one shows up here.</T>
        </View>
      )}
    </Section>
  );

  const data = (
    <View>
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
      <T style={{ color: C.grey, fontSize: 12, textAlign: 'center', marginTop: 8 }}>Everything is stored on this device only.</T>
    </View>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: frame.insets.top + (frame.mode === 'web' ? 90 : 14), paddingBottom: frame.mode === 'web' ? 60 : 130, paddingHorizontal: 16, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
      {wide ? (
        <View style={{ width: '100%', maxWidth: 1120, flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
          <Col>
            {profile}
            {settings}
            {data}
          </Col>
          <Col>
            {recordsCard}
            {predictions}
            {routes}
            {history}
          </Col>
        </View>
      ) : (
        <Col style={{ width: '100%', maxWidth: 560 }}>
          {profile}
          {settings}
          {recordsCard}
          {predictions}
          {routes}
          {history}
          {data}
        </Col>
      )}
    </ScrollView>
  );
}

function Col({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[{ flex: 1, gap: 12 }, style]}>{children}</View>;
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

function ValueRow({ label, value, sub, onPress, last }: { label: string; value: string; sub?: string | false; onPress?: false | (() => void); last?: boolean }) {
  const C = useColors();
  return (
    <RowShell onPress={onPress || undefined} last={last} minHeight={64}>
      <T style={{ flex: 1, fontSize: 16, fontWeight: '600' }}>{label}</T>
      <View style={{ alignItems: 'flex-end' }}>
        <T style={{ fontWeight: '800', fontSize: 16, fontVariant: ['tabular-nums'] }}>{value}</T>
        {sub ? <T style={{ color: C.grey, fontSize: 12, marginTop: 1 }}>{sub}</T> : null}
      </View>
      {onPress && <Ionicons name="chevron-forward" size={17} color={C.grey2} />}
    </RowShell>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const C = useColors();
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <T style={{ fontSize: 21, fontWeight: '800', letterSpacing: -0.5, fontVariant: ['tabular-nums'] }}>{value}</T>
      <T style={{ color: C.grey, fontSize: 12, marginTop: 2 }}>{label}</T>
    </View>
  );
}

function Segmented<V extends string>({ value, options, onChange }: { value: V; options: readonly { value: V; label: string }[]; onChange: (v: V) => void }) {
  const C = useColors();
  return (
    <View style={{ flexDirection: 'row', flexShrink: 0, backgroundColor: C.fill, borderRadius: 999, padding: 3 }}>
      {options.map((o) => {
        const selected = value === o.value;
        return (
          <Press
            key={o.value}
            onPress={() => onChange(o.value)}
            haptic={false}
            style={{
              flexShrink: 0,
              height: 32,
              paddingHorizontal: 10,
              borderRadius: 999,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? (C.scheme === 'dark' ? C.line2 : C.card) : 'transparent',
              borderWidth: selected ? StyleSheet.hairlineWidth : 0,
              borderColor: C.line2,
            }}>
            <T style={{ fontWeight: selected ? '700' : '600', fontSize: 13, color: selected ? C.ink : C.grey }} numberOfLines={1}>
              {o.label}
            </T>
          </Press>
        );
      })}
    </View>
  );
}

function Switch({ on }: { on: boolean }) {
  const C = useColors();
  return (
    <View style={{ width: 50, height: 30, borderRadius: 15, backgroundColor: on ? C.good : C.fill2, padding: 2, justifyContent: 'center', alignItems: on ? 'flex-end' : 'flex-start' }}>
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: 13,
          backgroundColor: on ? C.onInk : C.scheme === 'dark' ? C.ink : C.card,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: C.line2,
        }}
      />
    </View>
  );
}
