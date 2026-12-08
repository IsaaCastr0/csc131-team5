import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useIsFocused, useLocalSearchParams } from 'expo-router';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { FEEL_LABELS, paceFor } from '@/core/coach';
import { fmtDate, fmtTimeOfDay } from '@/core/dates';
import { fmtDelta, fmtDist, fmtDuration, fmtPace, fmtPaceRange, unitMeters } from '@/core/format';
import { splits, trimEnds } from '@/core/geo';
import type { Feel, Run, Units } from '@/core/types';
import { useStore } from '@/state/store';
import { useColors } from '@/ui/appearance';
import { RouteTrace } from '@/ui/charts';
import { useFrame } from '@/ui/frame';
import { Button, CountUp, Eyebrow, FadeUp, Press, Row, T, tap } from '@/ui/kit';
import { GrowBar, JoyIn, staggerAt } from '@/ui/joy';
import { Bump, PopIn } from '@/ui/moves';
import { useSheet } from '@/ui/sheet';
import { Paywall } from '@/ui/sheets';

const BEST_LABEL = { mile: 'Fastest mile yet', '5k': 'Fastest 5K yet', longest: 'Longest run yet' };

export default function RunSummary() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const { state, dispatch } = useStore();
  const frame = useFrame();
  const sheet = useSheet();
  const C = useColors();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const focused = useIsFocused();
  const run = state.runs.find((r) => r.id === id);
  const isFresh = !!fresh;
  // A finished run is a moment: the check bounces once and the phone gives a success tap.
  const [hop, setHop] = useState(0);
  useEffect(() => {
    if (!isFresh || !run) return;
    const t = setTimeout(() => {
      setHop(1);
      tap('success');
    }, 380);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFresh, !!run]);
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
  const avg = run.movingS / (run.distanceM / 1000);
  // Back to where the run started (Home, Plans or the Run tab), with no tab switch mid-animation.
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const top = frame.insets.top + (frame.mode === 'web' ? 24 : 8);
  const roundBtn = { width: 38, height: 38, borderRadius: 19, backgroundColor: C.fill, alignItems: 'center' as const, justifyContent: 'center' as const };
  const paceLine = `${fmtPace(avg, u)} /${u}`;
  const bigStyle = { fontSize: 56, lineHeight: 60, fontWeight: '800' as const, letterSpacing: -2.2, fontVariant: ['tabular-nums' as const] };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* A fresh summary fades away to reveal where the run began; past runs keep the usual slide. */}
      {isFresh && <Stack.Screen options={{ animation: 'fade' }} />}
      <ScrollView contentContainerStyle={{ paddingTop: top, paddingBottom: frame.insets.bottom + 34, paddingHorizontal: frame.mode === 'web' ? 24 : 20, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
        <View style={{ width: '100%', maxWidth: 560 }}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 26 }}>
            <Press onPress={close} style={roundBtn} accessibilityLabel="Close">
              <Ionicons name={isFresh ? 'close' : 'chevron-back'} size={19} color={C.ink} />
            </Press>
            <Press onPress={() => sheet.open(<ShareCard run={run} />)} style={roundBtn} accessibilityLabel="Share run">
              <Ionicons name="share-outline" size={17} color={C.ink} />
            </Press>
          </Row>

          <Row style={{ alignItems: 'flex-end', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Eyebrow>{isFresh ? 'Run complete' : 'Run'}</Eyebrow>
              <T style={{ fontSize: 32, fontWeight: '800', letterSpacing: -1.2, marginTop: 7 }}>{isFresh ? 'Nice work.' : run.title}</T>
              <T style={{ color: C.grey, marginTop: 4 }}>
                {`${fmtDate(run.startedAt)} · ${fmtTimeOfDay(run.startedAt)}${isFresh ? ` · ${run.title}` : ''}`}
              </T>
            </View>
            {isFresh ? (
              <PopIn delay={120} from={0.4}>
                <Bump trigger={hop} amount={0.2}>
                  <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="checkmark" size={34} color={C.onInk} />
                  </View>
                </Bump>
              </PopIn>
            ) : null}
          </Row>

          <Enter on={isFresh} delay={90}>
            <View style={{ marginTop: 22, borderRadius: 22, overflow: 'hidden', backgroundColor: C.mapBg }}>
              <RouteTrace track={run.track} height={frame.mode === 'web' ? 260 : 232} surface />
            </View>
          </Enter>

          <Enter on={isFresh} delay={160}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 18 }} accessible accessibilityLabel={`${fmtDist(run.distanceM, u)} ${u === 'mi' ? 'miles' : 'kilometers'}`}>
              {isFresh ? <CountUp value={run.distanceM} format={(m) => fmtDist(m, u)} duration={900} delay={260} style={bigStyle} /> : <T style={bigStyle}>{fmtDist(run.distanceM, u)}</T>}
              <T style={{ color: C.grey, fontSize: 20, fontWeight: '700' }}>{u === 'mi' ? 'miles' : 'km'}</T>
            </View>
            <Row style={{ gap: 18, marginTop: 4 }}>
              <T style={{ fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{fmtDuration(run.movingS)}</T>
              <T style={{ fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{paceLine}</T>
            </Row>
          </Enter>

          {sp.length > 0 && (
            <Enter on={isFresh} delay={230}>
              <Section title="Splits" detail={`per ${u === 'mi' ? 'mile' : 'kilometer'}`} first>
                <SplitBars sp={sp} u={u} animate={isFresh} />
              </Section>
            </Enter>
          )}

          {!run.feel ? (
            <View style={{ marginTop: 26, paddingTop: 22, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.line }}>
              <T style={{ fontSize: 23, fontWeight: '800', letterSpacing: -0.6 }}>How did it feel?</T>
              <T style={{ color: C.grey, marginTop: 4, fontSize: 14 }}>One tap. Your plan adjusts to it.</T>
              <Row style={{ justifyContent: 'space-between', marginTop: 18 }}>
                {([1, 2, 3, 4, 5] as Feel[]).map((f) => (
                  <Press
                    key={f}
                    accessibilityLabel={`${f}: ${FEEL_LABELS[f]}`}
                    onPress={() => {
                      dispatch({ type: 'effortRated', now: Date.now(), runId: run.id, feel: f });
                      tap('success');
                    }}
                    style={{ width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' }}>
                    <T style={{ fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{f}</T>
                  </Press>
                ))}
              </Row>
              <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
                <T style={{ color: C.grey, fontSize: 12.5 }}>Easy</T>
                <T style={{ color: C.grey, fontSize: 12.5 }}>Too much</T>
              </Row>
            </View>
          ) : (
            <Enter on={isFresh} pop>
            <View style={{ marginTop: 26, paddingTop: 20, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.line }}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
                <View>
                  <Eyebrow>Effort</Eyebrow>
                  <T style={{ fontSize: 19, fontWeight: '700', letterSpacing: -0.3, marginTop: 7 }}>{`Felt ${FEEL_LABELS[run.feel].toLowerCase()}`}</T>
                </View>
                <T style={{ color: C.grey, fontSize: 13, fontVariant: ['tabular-nums'] }}>{`${run.feel} of 5`}</T>
              </Row>
              <T style={{ color: C.grey, fontSize: 14.5, lineHeight: 21, marginTop: 7 }}>{note?.text ?? 'Logged. Your plan is up to date.'}</T>
            </View>
            </Enter>
          )}

          {(route || run.distanceM < 800) && (
          <Section title="Route">
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1, paddingRight: 14 }}>
                <T style={{ fontWeight: '700' }}>{route?.name ?? 'New route'}</T>
                <T style={{ color: C.grey, fontSize: 13.5, marginTop: 3, lineHeight: 19 }}>
                  {route ? `${route.runIds.length} ${route.runIds.length === 1 ? 'run' : 'runs'} here · best ${fmtDuration(route.bestS)}` : 'Run 800 m or more to save a route'}
                </T>
              </View>
              {run.ghostDeltaS !== undefined &&
                (pro ? (
                  <View style={{ alignItems: 'flex-end' }}>
                    <T style={{ fontWeight: '700', color: run.ghostDeltaS <= 0 ? C.goodInk : C.ink2, fontVariant: ['tabular-nums'] }}>
                      {run.newRouteBest ? `New best by ${fmtDelta(run.ghostDeltaS)}` : `${fmtDelta(run.ghostDeltaS)} off your best`}
                    </T>
                    <T style={{ color: C.grey, fontSize: 13, marginTop: 2 }}>vs your ghost</T>
                  </View>
                ) : (
                  <Press onPress={() => sheet.open(<Paywall />)} style={{ flexDirection: 'row', gap: 5, alignItems: 'center', backgroundColor: C.fill, borderRadius: 999, paddingHorizontal: 11, height: 30 }}>
                    <Ionicons name="lock-closed" size={12} color={C.ink2} />
                    <T style={{ fontWeight: '700', fontSize: 13 }}>Ghost result</T>
                  </Press>
                ))}
            </Row>
          </Section>
          )}

          {run.reps.length > 1 && (
            <Section title="Reps" detail="against target">
              <View>
                {run.reps.map((r, i) => {
                  const pace = r.movingS / (r.distanceM / 1000);
                  const target = r.pace && r.pace !== 'walk' ? paceFor(state, r.pace, run.startedAt) : undefined;
                  const ok = target ? pace <= target[1] * 1.02 : true;
                  return (
                    <Enter key={i} on={isFresh} delay={staggerAt(i) + 300}>
                    <View style={{ borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: C.line }}>
                      <Row style={{ paddingVertical: 11, gap: 10 }}>
                        <T style={{ color: C.grey, width: 18, fontSize: 13, fontVariant: ['tabular-nums'] }}>{i + 1}</T>
                        <View style={{ flex: 1 }}>
                          <T style={{ fontWeight: '600' }} numberOfLines={1}>{r.label}</T>
                          <T style={{ color: C.grey, fontSize: 12.5, marginTop: 1, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                            {target ? `${fmtPaceRange(target, u)} target` : 'No pace target'}
                          </T>
                        </View>
                        <T style={{ color: C.grey, fontSize: 13, fontVariant: ['tabular-nums'] }}>{fmtDuration(r.movingS)}</T>
                        <T style={{ fontWeight: '700', fontVariant: ['tabular-nums'], width: 45, textAlign: 'right' }}>{fmtPace(pace, u)}</T>
                        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: ok ? C.good : C.grey2 }} />
                      </Row>
                    </View>
                    </Enter>
                  );
                })}
              </View>
            </Section>
          )}

          {run.bests.length > 0 && (
            <Section title="New bests">
              <View style={{ gap: 9 }}>
                {run.bests.map((b, i) =>
                  isFresh ? (
                    <JoyIn key={b} delay={700 + i * 120} style={{ alignSelf: 'flex-start' }}>
                      <Row style={{ gap: 8, backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 12, height: 32 }}>
                        <Ionicons name="star" size={13} color={C.onInk} />
                        <T style={{ color: C.onInk, fontWeight: '700' }}>{BEST_LABEL[b]}</T>
                      </Row>
                    </JoyIn>
                  ) : (
                    <Row key={b} style={{ gap: 9 }}>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.accent }} />
                      <T style={{ color: C.ink2, fontWeight: '600' }}>{BEST_LABEL[b]}</T>
                    </Row>
                  ),
                )}
              </View>
            </Section>
          )}

          <Row style={{ justifyContent: 'space-between', marginTop: 32, paddingHorizontal: 2 }}>
            <Press onPress={() => router.push({ pathname: '/warmup', params: { mode: 'cooldown' } })} style={{ paddingHorizontal: 10, paddingVertical: 10 }} accessibilityLabel="Cool down">
              <T style={{ color: C.ink2, fontWeight: '600' }}>Cool down</T>
            </Press>
            <Press onPress={close} style={{ paddingHorizontal: 10, paddingVertical: 10 }} accessibilityLabel="Done">
              <T style={{ fontWeight: '700' }}>Done</T>
            </Press>
          </Row>

          <View style={{ alignItems: 'center', marginTop: 24, paddingBottom: 8 }}>
            {confirmDelete ? (
              <>
                <T style={{ color: C.ink2, fontWeight: '600' }}>Delete this run?</T>
                <Row style={{ gap: 24, marginTop: 10 }}>
                  <Press onPress={() => setConfirmDelete(false)} style={{ paddingHorizontal: 10, paddingVertical: 8 }} accessibilityLabel="Keep run">
                    <T style={{ color: C.grey, fontWeight: '600' }}>Keep it</T>
                  </Press>
                  <Press
                    onPress={() => {
                      dispatch({ type: 'runDeleted', runId: run.id });
                      close();
                    }}
                    style={{ paddingHorizontal: 10, paddingVertical: 8 }}
                    accessibilityLabel="Delete run">
                    <T style={{ color: C.danger, fontWeight: '700' }}>Delete</T>
                  </Press>
                </Row>
              </>
            ) : (
              <Press onPress={() => setConfirmDelete(true)} style={{ paddingHorizontal: 12, paddingVertical: 8 }} accessibilityLabel="Delete this run">
                <T style={{ color: C.grey, fontSize: 14 }}>Delete this run</T>
              </Press>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

/** Fresh runs build in, piece by piece; old runs just show. */
function Enter({ on, delay = 0, pop, children }: { on: boolean; delay?: number; pop?: boolean; children: ReactNode }) {
  if (!on) return <>{children}</>;
  return pop ? <PopIn delay={delay}>{children}</PopIn> : <FadeUp delay={delay}>{children}</FadeUp>;
}

function Section({ title, detail, first, children }: { title: string; detail?: string; first?: boolean; children: ReactNode }) {
  const C = useColors();
  return (
    <View style={{ marginTop: first ? 20 : 28, paddingTop: first ? 0 : 18, borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderColor: C.line }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Eyebrow>{title}</Eyebrow>
        {detail ? <T style={{ color: C.grey, fontSize: 13 }}>{detail}</T> : null}
      </Row>
      <View style={{ marginTop: 12 }}>{children}</View>
    </View>
  );
}

function SplitBars({ sp, u, animate }: { sp: ReturnType<typeof splits>; u: Units; animate?: boolean }) {
  const C = useColors();
  const paces = sp.map((s) => s.movingS / (s.distanceM / 1000));
  const unit = unitMeters(u);
  const fullPaces = sp.filter((s) => s.distanceM >= unit * 0.99).map((s) => s.movingS / (s.distanceM / 1000));
  const ranked = fullPaces.length ? fullPaces : paces;
  const fastest = Math.min(...ranked);
  const slowest = Math.max(...ranked);

  return (
    <View style={{ gap: 7 }}>
      {sp.map((s, i) => {
        const pace = paces[i];
        const normalized = slowest === fastest ? 0.5 : Math.min(1, Math.max(0, (slowest - pace) / (slowest - fastest)));
        const ratio = 0.68 + 0.32 * normalized;
        const fullSplit = s.distanceM >= unit * 0.99;
        const showBar = fullSplit || !fullPaces.length;
        const isFastest = fullSplit && pace === fastest;
        const label = fullSplit ? String(i + 1) : fmtDist(s.distanceM, u, 2);
        return (
          <View key={i} accessibilityLabel={`Split ${label}, ${fmtPace(pace, u)} per ${u === 'mi' ? 'mile' : 'kilometer'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 18 }}>
            <T style={{ color: C.grey, width: 32, fontSize: 12.5, fontVariant: ['tabular-nums'] }}>{label}</T>
            {showBar ? (
              <GrowBar width={ratio} delay={staggerAt(i, 45, 10) + 420} color={isFastest ? C.accent : C.quiet} animate={animate} />
            ) : (
              <View style={{ flex: 1, height: 12, justifyContent: 'center' }}>
                <View style={{ width: Math.max(18, 120 * (s.distanceM / unit)), height: 3, borderRadius: 2, backgroundColor: C.quiet }} />
              </View>
            )}
            <T style={{ color: isFastest ? C.accentInk : fullSplit ? C.ink2 : C.grey, fontWeight: isFastest ? '700' : '500', width: 46, textAlign: 'right', fontSize: 13.5, fontVariant: ['tabular-nums'] }}>{fmtPace(pace, u)}</T>
          </View>
        );
      })}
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
  const shareTrack = useMemo(() => trimEnds(run.track, 150), [run.track]);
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
          <RouteTrace track={shareTrack} height={190} stroke={fg} strokeWidth={4} dots={false} />
        </View>
        <T style={{ color: fg, fontSize: 64, fontWeight: '800', letterSpacing: -3, lineHeight: 68, fontVariant: ['tabular-nums'] }}>
          {fmtDist(run.distanceM, u)}
          <T style={{ color: fg, fontSize: 20, fontWeight: '700', letterSpacing: -0.2 }}>{`  ${u}`}</T>
        </T>
        <Row style={{ gap: 18, marginTop: 6 }}>
          <T style={{ color: fg, fontWeight: '700', fontSize: 16, fontVariant: ['tabular-nums'] }}>{fmtDuration(run.movingS)}</T>
          <T style={{ color: fg, fontWeight: '700', fontSize: 16, fontVariant: ['tabular-nums'] }}>{`${fmtPace(run.movingS / (run.distanceM / 1000), u)} /${u}`}</T>
          <T style={{ color: muted, fontSize: 16, flexShrink: 1 }} numberOfLines={1}>{run.title}</T>
        </Row>
      </View>
      <Row style={{ gap: 8, marginTop: 14 }}>
        {(['light', 'dark', 'outline'] as const).map((s) => (
          <Press
            key={s}
            onPress={() => (s === 'light' || pro ? setStyle(s) : sheet.open(<Paywall />))}
            style={{ flex: 1, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5, backgroundColor: style === s ? C.ink : C.fill }}>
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
