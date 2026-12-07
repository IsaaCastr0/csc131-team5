import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ReactNode, useState } from 'react';
import { ScrollView, TextInput, View, Platform } from 'react-native';
import { raceEstimates, records } from '@/core/coach';
import { fmtMonthYear, fmtShortDate } from '@/core/dates';
import { fmtDist, fmtDuration, fmtHours, fmtPace } from '@/core/format';
import { useNow, useStore } from '@/state/store';
import { RouteTrace } from '@/ui/charts';
import { useAppearance, useColors } from '@/ui/appearance';
import { useFrame } from '@/ui/frame';
import { Button, Card, CardHeader, Dashed, IconName, Press, Row, T, tap } from '@/ui/kit';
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
  const [showAll, setShowAll] = useState(false);
  const p = state.profile;
  if (!p) return null;
  const u = p.units;
  const rec = records(state);
  const races = raceEstimates(state, now);
  const wide = frame.mode === 'web' && frame.width >= 980;
  const runs = showAll ? state.runs : state.runs.slice(0, 6);

  const header = (
    <Row style={{ gap: 14, paddingHorizontal: 4 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
        <T style={{ color: C.onInk, fontSize: 28, fontWeight: '800' }}>{p.name.slice(0, 1).toUpperCase()}</T>
      </View>
      <View style={{ flex: 1 }}>
        <Row style={{ gap: 8 }}>
          <T style={{ fontSize: 30, fontWeight: '800', letterSpacing: -1 }}>{p.name}</T>
          {p.pro && (
            <Row style={{ gap: 4, backgroundColor: C.ink, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3 }}>
              <MaterialCommunityIcons name="crown" size={12} color={C.onInk} />
              <T style={{ color: C.onInk, fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>PRO</T>
            </Row>
          )}
        </Row>
        <T style={{ color: C.grey, marginTop: 2 }}>{`Running since ${fmtMonthYear(p.joinedAt)}`}</T>
      </View>
    </Row>
  );

  const totals = (
    <Row style={{ gap: 10 }}>
      <Total value={String(rec.totals.runs)} label="runs" />
      <Total value={fmtDist(rec.totals.distanceM, u, 0)} label={u === 'mi' ? 'miles' : 'km'} />
      <Total value={fmtHours(rec.totals.movingS)} label="hours" />
    </Row>
  );

  const records_ = (
    <Card style={{ padding: 18 }}>
      <CardHeader icon="trophy" title="Records" />
      <View style={{ marginTop: 6 }}>
        <Line icon="flash" label="Fastest mile" value={rec.mile ? fmtDuration(rec.mile.value) : '–'} sub={rec.mile && fmtShortDate(rec.mile.run.startedAt)} onPress={rec.mile && (() => router.push(`/run/${rec.mile!.run.id}`))} />
        <Dashed />
        <Line icon="ribbon" label="Fastest 5K" value={rec.fiveK ? fmtDuration(rec.fiveK.value) : '–'} sub={rec.fiveK && fmtShortDate(rec.fiveK.run.startedAt)} onPress={rec.fiveK && (() => router.push(`/run/${rec.fiveK!.run.id}`))} />
        <Dashed />
        <Line icon="infinite" label="Longest run" value={rec.longest ? `${fmtDist(rec.longest.value, u, 1)} ${u}` : '–'} sub={rec.longest && fmtShortDate(rec.longest.run.startedAt)} onPress={rec.longest && (() => router.push(`/run/${rec.longest!.run.id}`))} />
        <Dashed />
        <Line icon="calendar" label="Biggest week" value={`${fmtDist(rec.bestWeekM, u, 1)} ${u}`} />
      </View>
    </Card>
  );

  const predictions = (
    <Card style={{ padding: 18 }}>
      <CardHeader icon="speedometer" title="Race predictions" sub="From your best recent efforts" />
      <View style={{ marginTop: 6 }}>
        {races.map((r, i) => (
          <View key={r.label}>
            {i > 0 && <Dashed />}
            <Row style={{ paddingVertical: 11, justifyContent: 'space-between' }}>
              <T style={{ fontWeight: '600' }}>{r.label}</T>
              {r.pro && !p.pro ? (
                <Press onPress={() => sheet.open(<Paywall />)} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: C.fill, borderRadius: 999, paddingHorizontal: 11, height: 28 }}>
                  <Ionicons name="lock-closed" size={12} color={C.ink2} />
                  <T style={{ fontWeight: '700', fontSize: 13 }}>Pro</T>
                </Press>
              ) : (
                <Row style={{ gap: 10 }}>
                  <T style={{ color: C.grey, fontSize: 13 }}>{`${fmtPace(r.seconds / (r.distanceM / 1000), u)} /${u}`}</T>
                  <T style={{ fontWeight: '800', fontSize: 16, fontVariant: ['tabular-nums'] }}>{fmtDuration(r.seconds)}</T>
                </Row>
              )}
            </Row>
          </View>
        ))}
      </View>
    </Card>
  );

  const routes = state.routes.length ? (
    <Card style={{ padding: 18 }}>
      <CardHeader icon="git-branch" title="Your routes" sub="Learned automatically. Tap a name to rename it." />
      <View style={{ marginTop: 8 }}>
        {state.routes.map((r, i) => (
          <View key={r.id}>
            {i > 0 && <Dashed />}
            <Row style={{ paddingVertical: 10, gap: 12 }}>
              <View style={{ width: 52, height: 52, borderRadius: 15, backgroundColor: C.fill, overflow: 'hidden' }}>
                <RouteTrace track={r.track} width={52} height={52} strokeWidth={2} dots={false} />
              </View>
              <View style={{ flex: 1 }}>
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
                    style={{ fontSize: 16, fontWeight: '700', color: C.ink, borderBottomWidth: 1.5, borderColor: C.ink, paddingVertical: 2, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) }}
                  />
                ) : (
                  <Press
                    onPress={() => {
                      setName(r.name);
                      setEditing(r.id);
                    }}
                    haptic={false}>
                    <T style={{ fontWeight: '700', fontSize: 16 }}>{r.name}</T>
                  </Press>
                )}
                <T style={{ color: C.grey, fontSize: 13, marginTop: 2 }}>{`${fmtDist(r.distanceM, u, 1)} ${u} · ${r.runIds.length} ${r.runIds.length === 1 ? 'run' : 'runs'}`}</T>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <T style={{ fontWeight: '800', fontVariant: ['tabular-nums'] }}>{fmtDuration(r.bestS)}</T>
                <Row style={{ gap: 4, marginTop: 2 }}>
                  <Ionicons name="footsteps" size={11} color={C.grey} />
                  <T style={{ color: C.grey, fontSize: 12 }}>ghost</T>
                </Row>
              </View>
            </Row>
          </View>
        ))}
      </View>
    </Card>
  ) : null;

  const history = (
    <Card style={{ padding: 8 }}>
      <View style={{ paddingHorizontal: 10, paddingTop: 10, paddingBottom: 4 }}>
        <CardHeader icon="list" title="All runs" right={<T style={{ color: C.grey }}>{state.runs.length}</T>} />
      </View>
      {runs.map((r) => (
        <Press key={r.id} onPress={() => router.push(`/run/${r.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 18 }} scale={0.98}>
          <View style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: C.fill, overflow: 'hidden' }}>
            <RouteTrace track={r.track} width={44} height={44} strokeWidth={1.6} dots={false} />
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '700' }}>{r.title}</T>
            <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }}>{fmtShortDate(r.startedAt)}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T style={{ fontWeight: '700' }}>{`${fmtDist(r.distanceM, u)} ${u}`}</T>
            <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }}>{fmtDuration(r.movingS)}</T>
          </View>
        </Press>
      ))}
      {state.runs.length > 6 && <Button kind="ghost" label={showAll ? 'Show less' : `Show all ${state.runs.length}`} onPress={() => setShowAll(!showAll)} />}
      {!state.runs.length && <T style={{ color: C.grey, padding: 12 }}>No runs yet. Your first one shows up here.</T>}
    </Card>
  );

  const settings = (
    <Card style={{ padding: 18 }}>
      <CardHeader icon="settings" title="Settings" />
      <View style={{ marginTop: 6 }}>
        <Row style={{ paddingVertical: 10, justifyContent: 'space-between' }}>
          <T style={{ fontWeight: '600' }}>Appearance</T>
          <Row style={{ backgroundColor: C.fill, borderRadius: 999, padding: 3 }}>
            {(['system', 'light', 'dark'] as const).map((x) => (
              <Press key={x} onPress={() => setMode(x)} style={{ paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: mode === x ? (C.scheme === 'dark' ? C.line2 : C.card) : 'transparent' }}>
                <T style={{ fontWeight: '700', fontSize: 14, color: mode === x ? C.ink : C.grey }}>{x === 'system' ? 'System' : x === 'light' ? 'Light' : 'Dark'}</T>
              </Press>
            ))}
          </Row>
        </Row>
        <Dashed />
        <Row style={{ paddingVertical: 10, justifyContent: 'space-between' }}>
          <T style={{ fontWeight: '600' }}>Units</T>
          <Row style={{ backgroundColor: C.fill, borderRadius: 999, padding: 3 }}>
            {(['mi', 'km'] as const).map((x) => (
              <Press key={x} onPress={() => dispatch({ type: 'settingsChanged', patch: { units: x } })} style={{ paddingHorizontal: 16, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: u === x ? (C.scheme === 'dark' ? C.line2 : C.card) : 'transparent' }}>
                <T style={{ fontWeight: '700', fontSize: 14, color: u === x ? C.ink : C.grey }}>{x === 'mi' ? 'Miles' : 'Km'}</T>
              </Press>
            ))}
          </Row>
        </Row>
        <Dashed />
        <Toggle label="Voice coaching" sub="Spoken cues for every step and split" on={p.voice} onChange={(v) => dispatch({ type: 'settingsChanged', patch: { voice: v } })} />
        <Dashed />
        <Toggle label="Auto-pause" sub="Stops the clock at crossings" on={p.autoPause} onChange={(v) => dispatch({ type: 'settingsChanged', patch: { autoPause: v } })} />
        <Dashed />
        <Toggle label="Demo GPS" sub="Replays a route so you can test indoors" on={p.demoGps} onChange={(v) => dispatch({ type: 'settingsChanged', patch: { demoGps: v } })} />
        <Dashed />
        <Press onPress={() => sheet.open(<GoalSheet state={state} />)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }} haptic>
          <T style={{ fontWeight: '600', flex: 1 }}>Goal and run days</T>
          <Ionicons name="chevron-forward" size={17} color={C.grey2} />
        </Press>
        <Dashed />
        <Press onPress={() => !p.pro && sheet.open(<Paywall />)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }}>
          <T style={{ fontWeight: '600', flex: 1 }}>Lace Pro</T>
          <T style={{ color: p.pro ? C.goodInk : C.grey, fontWeight: '600' }}>{p.pro ? 'Active' : 'Upgrade'}</T>
        </Press>
        <Dashed />
        <Press onPress={() => router.push('/lab')} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }} haptic>
          <T style={{ fontWeight: '600', flex: 1 }}>Test lab</T>
          <T style={{ color: C.grey, fontWeight: '600', marginRight: 4 }}>Onboarding and track tests</T>
          <Ionicons name="chevron-forward" size={17} color={C.grey2} />
        </Press>
      </View>
      {erase ? (
        <Row style={{ gap: 10, marginTop: 10 }}>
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
      ) : (
        <Button kind="ghost" label="Erase all my data" style={{ marginTop: 6 }} onPress={() => setErase(true)} />
      )}
      <T style={{ color: C.grey, fontSize: 12, textAlign: 'center', marginTop: 4 }}>Everything is stored on this device only.</T>
    </Card>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: frame.insets.top + (frame.mode === 'web' ? 90 : 14), paddingBottom: frame.mode === 'web' ? 60 : 130, paddingHorizontal: 16, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
      {wide ? (
        <View style={{ width: '100%', maxWidth: 1120, flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
          <Col>
            {header}
            {totals}
            {records_}
            {predictions}
            {routes}
          </Col>
          <Col>
            {history}
            {settings}
          </Col>
        </View>
      ) : (
        <Col style={{ width: '100%', maxWidth: 560 }}>
          {header}
          {totals}
          {records_}
          {predictions}
          {routes}
          {history}
          {settings}
        </Col>
      )}
    </ScrollView>
  );
}

function Col({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[{ flex: 1, gap: 12 }, style]}>{children}</View>;
}

function Total({ value, label }: { value: string; label: string }) {
  const C = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: C.card, borderRadius: 24, paddingVertical: 16, alignItems: 'center', ...(C.shadow as object) } as object}>
      <T style={{ fontSize: 28, fontWeight: '800', letterSpacing: -1 }}>{value}</T>
      <T style={{ color: C.ink2, marginTop: 2 }}>{label}</T>
    </View>
  );
}

function Line({ icon, label, value, sub, onPress }: { icon: IconName; label: string; value: string; sub?: string | false; onPress?: false | (() => void) }) {
  const C = useColors();
  const body = (
    <Row style={{ paddingVertical: 11, gap: 12 }}>
      <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={16} color={C.ink} />
      </View>
      <T style={{ fontWeight: '600', flex: 1 }}>{label}</T>
      <View style={{ alignItems: 'flex-end' }}>
        <T style={{ fontWeight: '800', fontSize: 16, fontVariant: ['tabular-nums'] }}>{value}</T>
        {sub ? <T style={{ color: C.grey, fontSize: 12, marginTop: 1 }}>{sub}</T> : null}
      </View>
    </Row>
  );
  return onPress ? (
    <Press onPress={onPress} scale={0.98}>
      {body}
    </Press>
  ) : (
    body
  );
}

function Toggle({ label, sub, on, onChange }: { label: string; sub: string; on: boolean; onChange: (v: boolean) => void }) {
  const C = useColors();
  return (
    <Press onPress={() => onChange(!on)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 12 }} scale={0.99}>
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: '600' }}>{label}</T>
        <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }}>{sub}</T>
      </View>
      <View style={{ width: 51, height: 31, borderRadius: 16, backgroundColor: on ? C.good : C.fill2, padding: 2, alignItems: on ? 'flex-end' : 'flex-start' }}>
        <View style={{ width: 27, height: 27, borderRadius: 14, backgroundColor: C.scheme === 'dark' ? C.ink : C.card, ...(C.shadow as object) } as object} />
      </View>
    </Press>
  );
}
