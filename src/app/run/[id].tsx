import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { FEEL_LABELS, paceFor } from '@/core/coach';
import { fmtDate, fmtTimeOfDay } from '@/core/dates';
import { fmtDelta, fmtDist, fmtDuration, fmtPace, fmtPaceRange, unitMeters } from '@/core/format';
import { splits, trimEnds } from '@/core/geo';
import type { Feel, Run } from '@/core/types';
import { useStore } from '@/state/store';
import { useColors } from '@/ui/appearance';
import { RouteTrace } from '@/ui/charts';
import { useFrame } from '@/ui/frame';
import { Button, Card, CardHeader, Dashed, Eyebrow, IconName, Press, Row, T, tap } from '@/ui/kit';
import { Paywall } from '@/ui/sheets';
import { useSheet } from '@/ui/sheet';

const FEEL_ICONS: Record<Feel, IconName> = { 1: 'leaf-outline', 2: 'happy-outline', 3: 'flash-outline', 4: 'flame-outline', 5: 'warning-outline' };
const BEST_LABEL = { mile: 'Fastest mile yet', '5k': 'Fastest 5K yet', longest: 'Longest run yet' };

export default function RunSummary() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const { state, dispatch } = useStore();
  const frame = useFrame();
  const sheet = useSheet();
  const C = useColors();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const run = state.runs.find((r) => r.id === id);
  const u = state.profile?.units ?? 'mi';
  const pro = state.profile?.pro ?? false;
  if (!run) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}>
        <T style={{ color: C.grey }}>Run not found.</T>
        <Button kind="secondary" label="Back home" onPress={() => router.replace('/')} style={{ marginTop: 14 }} />
      </View>
    );
  }
  const note = state.notes.find((n) => n.runId === run.id);
  const route = state.routes.find((r) => r.id === run.routeId);
  const sp = splits(run.cum, unitMeters(u));
  const paces = sp.map((s) => s.movingS / (s.distanceM / 1000));
  const fastest = Math.min(...paces);
  const slowest = Math.max(...paces);
  const avg = run.movingS / (run.distanceM / 1000);
  const close = () => (fresh ? router.replace('/') : router.canGoBack() ? router.back() : router.replace('/'));
  const top = frame.insets.top + (frame.mode === 'web' ? 24 : 6);
  const roundBtn = { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center' as const, justifyContent: 'center' as const };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: top, paddingBottom: frame.insets.bottom + 40, paddingHorizontal: 16, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
        <View style={{ width: '100%', maxWidth: 560, gap: 12 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Press onPress={close} style={roundBtn} accessibilityLabel="Close">
              <Ionicons name={fresh ? 'close' : 'chevron-back'} size={20} color={C.ink} />
            </Press>
            <Press onPress={() => sheet.open(<ShareCard run={run} />)} style={[roundBtn, { width: 'auto', paddingHorizontal: 16, flexDirection: 'row', gap: 6 }]}>
              <Ionicons name="share-outline" size={17} color={C.ink} />
              <T style={{ fontWeight: '700', fontSize: 14 }}>Share</T>
            </Press>
          </Row>

          <View style={{ paddingHorizontal: 6, marginTop: 6 }}>
            <T style={{ color: C.grey }}>{`${fmtDate(run.startedAt)} · ${fmtTimeOfDay(run.startedAt)}`}</T>
            <T style={{ fontSize: 34, fontWeight: '800', letterSpacing: -1.2, marginTop: 2 }}>{run.title}</T>
            <Row style={{ alignItems: 'baseline', gap: 8, marginTop: 4 }}>
              <T style={{ fontSize: 84, fontWeight: '800', letterSpacing: -4, lineHeight: 90 }}>{fmtDist(run.distanceM, u)}</T>
              <T style={{ fontSize: 22, fontWeight: '700', color: C.ink2 }}>{u === 'mi' ? 'miles' : 'km'}</T>
            </Row>
          </View>

          <Row style={{ gap: 10 }}>
            <Mini label="Time" value={fmtDuration(run.movingS)} />
            <Mini label={`Pace /${u}`} value={fmtPace(avg, u)} />
            <Mini label="Best split" value={isFinite(fastest) ? fmtPace(fastest, u) : '–'} />
          </Row>

          {run.bests.length > 0 && (
            <Row style={{ gap: 8, flexWrap: 'wrap' }}>
              {run.bests.map((b) => (
                <Row key={b} style={{ gap: 6, backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 14, height: 34 }}>
                  <Ionicons name="trophy" size={14} color={C.onInk} />
                  <T style={{ color: C.onInk, fontWeight: '700', fontSize: 14 }}>{BEST_LABEL[b]}</T>
                </Row>
              ))}
            </Row>
          )}

          {!run.feel ? (
            <Card style={{ padding: 18 }}>
              <T style={{ fontSize: 20, fontWeight: '800', letterSpacing: -0.5 }}>How did that feel?</T>
              <T style={{ color: C.grey, marginTop: 2, marginBottom: 14 }}>One tap. Your plan adjusts to it.</T>
              <Row style={{ gap: 6 }}>
                {([1, 2, 3, 4, 5] as Feel[]).map((f) => (
                  <Press
                    key={f}
                    onPress={() => {
                      dispatch({ type: 'effortRated', now: Date.now(), runId: run.id, feel: f });
                      tap('success');
                    }}
                    style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 18, backgroundColor: C.fill, gap: 6 }}>
                    <Ionicons name={FEEL_ICONS[f]} size={22} color={C.ink} />
                    <T style={{ fontSize: 11.5, fontWeight: '700', color: C.ink2 }} numberOfLines={1}>
                      {FEEL_LABELS[f]}
                    </T>
                  </Press>
                ))}
              </Row>
            </Card>
          ) : (
            <Card style={{ padding: 18, backgroundColor: C.ink }}>
              <Row style={{ gap: 8 }}>
                <Ionicons name="sparkles" size={15} color={C.onInk} />
                <T style={{ color: C.onInk2, fontWeight: '600' }}>{`Felt ${FEEL_LABELS[run.feel].toLowerCase()} · Coach`}</T>
              </Row>
              <T style={{ color: C.onInk, fontSize: 17, lineHeight: 24, marginTop: 8, fontWeight: '600' }}>{note?.text ?? 'Logged. Your plan is up to date.'}</T>
            </Card>
          )}

          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <View style={{ backgroundColor: C.mapBg }}>
              <RouteTrace track={run.track} height={230} />
            </View>
            <Row style={{ padding: 16, justifyContent: 'space-between' }}>
              <View>
                <T style={{ fontWeight: '700' }}>{route?.name ?? 'New route'}</T>
                <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }}>{route ? `${route.runIds.length} ${route.runIds.length === 1 ? 'run' : 'runs'} here · best ${fmtDuration(route.bestS)}` : 'Run 800 m or more to save a route'}</T>
              </View>
              {run.ghostDeltaS !== undefined &&
                (pro ? (
                  <View style={{ alignItems: 'flex-end' }}>
                    <T style={{ fontWeight: '800', color: run.ghostDeltaS <= 0 ? C.goodInk : C.ink2 }}>{run.newRouteBest ? `New best by ${fmtDelta(run.ghostDeltaS)}` : `${fmtDelta(run.ghostDeltaS)} off your best`}</T>
                    <T style={{ color: C.grey, fontSize: 13, marginTop: 1 }}>vs your ghost</T>
                  </View>
                ) : (
                  <Press onPress={() => sheet.open(<Paywall />)} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: C.fill, borderRadius: 999, paddingHorizontal: 12, height: 32 }}>
                    <Ionicons name="lock-closed" size={13} color={C.ink2} />
                    <T style={{ fontWeight: '700', fontSize: 13 }}>Ghost result</T>
                  </Press>
                ))}
            </Row>
          </Card>

          {run.reps.length > 1 && (
            <Card style={{ padding: 18 }}>
              <CardHeader icon="layers" title="Reps" sub="Each one against its target" />
              <View style={{ marginTop: 8 }}>
                {run.reps.map((r, i) => {
                  const pace = r.movingS / (r.distanceM / 1000);
                  const target = r.pace && r.pace !== 'walk' ? paceFor(state, r.pace, run.startedAt) : undefined;
                  const ok = target ? pace <= target[1] * 1.02 : true;
                  return (
                    <View key={i}>
                      {i > 0 && <Dashed />}
                      <Row style={{ paddingVertical: 10, gap: 12 }}>
                        <T style={{ color: C.grey, width: 22, fontWeight: '700' }}>{i + 1}</T>
                        <T style={{ flex: 1, fontWeight: '600' }}>{`${r.label} · ${fmtDuration(r.movingS)}`}</T>
                        <T style={{ color: C.grey, fontSize: 13, fontVariant: ['tabular-nums'] }}>{target ? `${fmtPaceRange(target, u)}` : ''}</T>
                        <T style={{ fontWeight: '800', fontVariant: ['tabular-nums'], width: 46, textAlign: 'right' }}>{fmtPace(pace, u)}</T>
                        <Ionicons name={ok ? 'checkmark-circle' : 'remove-circle-outline'} size={18} color={ok ? C.good : C.grey2} />
                      </Row>
                    </View>
                  );
                })}
              </View>
            </Card>
          )}

          {sp.length > 0 && (
            <Card style={{ padding: 18 }}>
              <CardHeader icon="stopwatch-outline" title="Splits" sub={`Per ${u === 'mi' ? 'mile' : 'kilometer'}`} />
              <View style={{ marginTop: 10, gap: 8 }}>
                {sp.map((s, i) => {
                  const pace = paces[i];
                  const w = slowest === fastest ? 1 : 0.45 + 0.55 * ((slowest - pace) / (slowest - fastest));
                  return (
                    <Row key={i} style={{ gap: 12 }}>
                      <T style={{ color: C.grey, width: 30, fontWeight: '600' }}>{s.distanceM < unitMeters(u) * 0.99 ? fmtDist(s.distanceM, u, 1) : i + 1}</T>
                      <View style={{ flex: 1, height: 26, justifyContent: 'center' }}>
                        <View style={{ width: `${w * 100}%`, height: 26, borderRadius: 9, backgroundColor: pace === fastest ? C.ink : C.grey2 }} />
                      </View>
                      <T style={{ fontWeight: '700', width: 48, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{fmtPace(pace, u)}</T>
                    </Row>
                  );
                })}
              </View>
            </Card>
          )}

          <Row style={{ gap: 10 }}>
            <Button kind="light" icon="body-outline" label="Cool down" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/warmup', params: { mode: 'cooldown' } })} />
            <Button label="Done" style={{ flex: 1 }} onPress={close} />
          </Row>
          {confirmDelete ? (
            <Row style={{ gap: 10 }}>
              <Button kind="ghost" label="Keep it" style={{ flex: 1 }} onPress={() => setConfirmDelete(false)} />
              <Button
                label="Delete run"
                style={{ flex: 1, backgroundColor: C.danger }}
                onPress={() => {
                  dispatch({ type: 'runDeleted', runId: run.id });
                  router.replace('/');
                }}
              />
            </Row>
          ) : (
            <Button kind="ghost" label="Delete this run" onPress={() => setConfirmDelete(true)} />
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  const C = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: C.card, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 14, ...(C.shadow as object) } as object}>
      <T style={{ color: C.grey, fontSize: 13 }}>{label}</T>
      <T style={{ fontSize: 22, fontWeight: '800', letterSpacing: -0.6, marginTop: 4, fontVariant: ['tabular-nums'] }}>{value}</T>
    </View>
  );
}

/** A story-ready card. The route ends are trimmed so it never shows where you live. */
function ShareCard({ run }: { run: Run }) {
  const C = useColors();
  const { state } = useStore();
  const sheet = useSheet();
  const u = state.profile?.units ?? 'mi';
  const pro = state.profile?.pro ?? false;
  const [style, setStyle] = useState<'light' | 'dark' | 'outline'>('light');
  const dark = style === 'dark';
  const bg = dark ? C.shareDarkBg : style === 'light' ? C.shareLightBg : C.card;
  const fg = dark ? C.shareDarkInk : style === 'light' ? C.shareLightInk : C.ink;
  const muted = dark ? C.shareDarkGrey : style === 'light' ? C.shareLightGrey : C.grey;
  const [shared, setShared] = useState(false);
  return (
    <View>
      <Eyebrow style={{ marginTop: 4 }}>Share</Eyebrow>
      <View style={{ marginTop: 14, borderRadius: 30, backgroundColor: bg, padding: 22, aspectRatio: 4 / 5, borderWidth: style === 'outline' ? 2 : 0, borderColor: C.ink, ...(C.shadowFloat as object) } as object}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row style={{ gap: 7 }}>
            <View style={{ width: 22, height: 22, borderRadius: 7, backgroundColor: fg, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="pulse" size={13} color={bg} />
            </View>
            <T style={{ color: fg, fontWeight: '800' }}>Lace</T>
          </Row>
          <T style={{ color: muted, fontSize: 13 }}>{fmtDate(run.startedAt)}</T>
        </Row>
        <View style={{ flex: 1, marginVertical: 8 }}>
          <RouteTrace track={trimEnds(run.track, 150)} height={190} stroke={fg} strokeWidth={4} dots={false} />
        </View>
        <T style={{ color: fg, fontSize: 64, fontWeight: '800', letterSpacing: -3, lineHeight: 68 }}>
          {fmtDist(run.distanceM, u)}
          <T style={{ color: fg, fontSize: 22, fontWeight: '700' }}>{` ${u}`}</T>
        </T>
        <Row style={{ gap: 18, marginTop: 6 }}>
          <T style={{ color: fg, fontWeight: '700', fontSize: 16 }}>{fmtDuration(run.movingS)}</T>
          <T style={{ color: fg, fontWeight: '700', fontSize: 16 }}>{`${fmtPace(run.movingS / (run.distanceM / 1000), u)} /${u}`}</T>
          <T style={{ color: muted, fontSize: 16 }}>{run.title}</T>
        </Row>
      </View>
      <Row style={{ gap: 8, marginTop: 14 }}>
        {(['light', 'dark', 'outline'] as const).map((s) => (
          <Press
            key={s}
            onPress={() => (s === 'light' || pro ? setStyle(s) : sheet.open(<Paywall />))}
            style={{ flex: 1, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5, backgroundColor: style === s ? C.ink : C.card }}>
            {s !== 'light' && !pro && <Ionicons name="lock-closed" size={12} color={C.grey} />}
            <T style={{ fontWeight: '700', fontSize: 14, color: style === s ? C.onInk : C.ink2, textTransform: 'capitalize' }}>{s}</T>
          </Press>
        ))}
      </Row>
      <T style={{ color: C.grey, fontSize: 13, marginTop: 10, textAlign: 'center' }}>The first and last 150 m are hidden so your start never shows.</T>
      <Button style={{ marginTop: 14 }} icon="share-outline" label={shared ? 'Copied' : 'Share'} onPress={async () => {
        const text = `${fmtDist(run.distanceM, u)} ${u} in ${fmtDuration(run.movingS)} with Lace`;
        try {
          const { Share } = await import('react-native');
          await Share.share({ message: text });
        } catch {}
        setShared(true);
        tap('success');
      }} />
    </View>
  );
}
