import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type TextStyle,
} from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { OnboardingAnswers, reduce } from '@/core/coach';
import {
  dayKey,
  MON_FIRST,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
  weekday,
} from '@/core/dates';
import { demoState } from '@/core/demo';
import { buildPlan, GOAL_INFO } from '@/core/planner';
import { defaultGoal5k, fiveKFromAnswers } from '@/core/paces';
import type {
  EasyMile,
  Goal,
  NonstopMinutes,
  Profile,
  SessionType,
  Units,
} from '@/core/types';
import { emptyState } from '@/core/types';
import { lab } from '@/state/lab';
import { useStore } from '@/state/store';
import { useColors } from '@/ui/appearance';
import { useFrame } from '@/ui/frame';
import { Button, Eyebrow, T, tap } from '@/ui/kit';
import { serif } from '@/ui/theme';

const QUESTION_STEPS = 6;

const GOAL_COPY: Record<Goal, string> = {
  faster: 'Shorter, quicker efforts with plenty of easy running.',
  longer: 'Build up to longer runs without pushing too hard.',
  consistent: 'Mostly easy running, with walking breaks if needed.',
};

const NONSTOP: [NonstopMinutes, string][] = [
  [5, 'Under 5 minutes'],
  [10, 'About 10 minutes'],
  [20, 'About 20 minutes'],
  [30, 'About 30 minutes'],
  [45, '45 minutes or more'],
];

const EASY: [EasyMile, string][] = [
  ['under8', 'Under 8 minutes'],
  ['8to10', '8 to 10 minutes'],
  ['10to12', '10 to 12 minutes'],
  ['over12', '12 minutes or more'],
  ['unsure', 'Not sure'],
];

const PLAIN_SESSION_TITLE: Record<SessionType, string> = {
  easy: 'Easy run',
  recovery: 'Gentle run',
  long: 'Long run',
  strides: 'Easy run + quick bursts',
  tempo: 'Steady strong run',
  intervals: 'Fast bursts with rests',
  hills: 'Hill repeats',
  runwalk: 'Run / walk',
  benchmark: 'Timed run',
};

/** Version A is the full setup. Version B (onboarding test) is the quick start. */
export default function Onboarding() {
  const [variant] = useState(() => lab.current?.variant ?? 'A');
  useEffect(() => lab.started(), []);
  return variant === 'B' ? <QuickStart /> : <FullSetup />;
}

function FullSetup() {
  const { dispatch } = useStore();
  const frame = useFrame();
  const C = useColors();

  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState<Goal>('consistent');
  const [days, setDays] = useState<number[]>([2, 4, 6]);
  const [nonstop, setNonstop] = useState<NonstopMinutes>(10);
  const [easy, setEasy] = useState<EasyMile>('unsure');
  const [units, setUnits] = useState<Units>('mi');
  const transition = useStepTransition(step);

  const go = (n: number) => {
    if (n === step) return;
    Keyboard.dismiss();
    transition.begin();
    if (n < step) lab.back();
    lab.screen(`A${n}`);
    setStep(n);
  };

  const answers: OnboardingAnswers = {
    name: name.trim() || 'Runner',
    goal,
    runDays: days,
    nonstopMin: nonstop,
    easyMile: easy,
    units,
  };

  const finish = () => {
    dispatch({
      type: 'onboarded',
      now: Date.now(),
      answers,
    });

    tap('success');
    router.replace('/');
  };

  const explore = () => {
    lab.explored();
    dispatch({
      type: 'demoSeeded',
      state: demoState(Date.now()),
    });

    tap('success');
    router.replace('/');
  };

  const top = frame.insets.top + (frame.mode === 'web' ? 30 : 10);

  const contentFor = (shown: number) => {
    switch (shown) {
      case 0:
        return <Welcome onStart={() => go(1)} onExplore={explore} />;

      case 1:
        return (
          <Step
            title="What should we call you?"
            sub="Just a first name. No account, no email. Everything stays on this phone."
            onNext={() => go(2)}
          >
            <TextInput
              autoFocus
              value={name}
              onChangeText={setName}
              placeholder="First name"
              placeholderTextColor={C.grey}
              autoCapitalize="words"
              autoCorrect={false}
              returnKeyType="next"
              onSubmitEditing={() => go(2)}
              selectionColor={C.accent}
              style={{
                fontSize: 34,
                fontWeight: '700',
                color: C.ink,
                paddingVertical: 15,
                borderBottomWidth: 1,
                borderColor: C.line2,
                ...(Platform.OS === 'web'
                  ? ({ outlineStyle: 'none' } as object)
                  : {}),
              }}
            />
            <T
              style={{
                color: C.grey,
                fontSize: 14,
                lineHeight: 20,
                marginTop: 12,
              }}
            >
              Leave it blank and we will call you Runner.
            </T>
          </Step>
        );

      case 2:
        return (
          <Step
            title="What do you want from running?"
            sub="Pick one. You can change it any time."
            onNext={() => go(3)}
          >
            <ChoiceList>
              {(Object.keys(GOAL_INFO) as Goal[]).map((g) => (
                <Choice
                  key={g}
                  on={goal === g}
                  onPress={() => setGoal(g)}
                  title={GOAL_INFO[g].title}
                  sub={GOAL_COPY[g]}
                />
              ))}
            </ChoiceList>
          </Step>
        );

      case 3:
        return (
          <Step
            title="Which days can you run?"
            sub="Choose 2 to 5 days. Harder runs are spaced out when possible."
            onNext={() => go(4)}
            disabled={days.length < 2}
          >
            <DayGrid days={days} onChange={setDays} />
            <T
              style={{
                color: C.grey,
                marginTop: 14,
                textAlign: 'center',
              }}
            >
              {days.length === 1
                ? '1 day picked'
                : `${days.length} days picked`}
            </T>
          </Step>
        );

      case 4:
        return (
          <Step
            title="How long can you run without stopping?"
            sub="A rough guess is fine. Your first runs will adjust the plan."
            onNext={() => go(5)}
          >
            <ChoiceList>
              {NONSTOP.map(([v, label]) => (
                <Choice
                  key={v}
                  on={nonstop === v}
                  label={label}
                  onPress={() => setNonstop(v)}
                />
              ))}
            </ChoiceList>
          </Step>
        );

      case 5:
        return (
          <Step
            title="How long does a relaxed mile take?"
            sub="A mile is about 1.6 kilometers. Relaxed means you could still talk. Not sure is fine."
            onNext={() => go(6)}
          >
            <ChoiceList>
              {EASY.map(([v, label]) => (
                <Choice
                  key={v}
                  on={easy === v}
                  label={label}
                  onPress={() => setEasy(v)}
                />
              ))}
            </ChoiceList>
          </Step>
        );

      case 6:
        return (
          <Step
            title="How should we show distance?"
            sub="Pick the unit you already think in. You can change it later."
            onNext={() => go(7)}
          >
            <ChoiceList>
              <Choice
                on={units === 'mi'}
                title="Miles"
                sub="Distances and minutes per mile."
                onPress={() => setUnits('mi')}
              />
              <Choice
                on={units === 'km'}
                title="Kilometers"
                sub="Distances and minutes per kilometer."
                onPress={() => setUnits('km')}
              />
            </ChoiceList>
          </Step>
        );

      default:
        return <Preview answers={answers} onStart={finish} />;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {step > 0 ? (
        <ProgressHeader
          top={top}
          step={step}
          total={QUESTION_STEPS}
          ready={step > QUESTION_STEPS}
          onBack={() => go(step - 1)}
        />
      ) : (
        <View style={{ height: top + 42 }} />
      )}

      <Animated.View
        pointerEvents={transition.transitioning ? 'none' : 'auto'}
        style={[{ flex: 1 }, transition.style]}
      >
        {contentFor(transition.shownStep)}
      </Animated.View>
    </View>
  );
}

function useStepTransition(step: number) {
  const reduceMotion = useReducedMotion();
  const [shownStep, setShownStep] = useState(step);
  const [settling, setSettling] = useState(false);
  const opacity = useSharedValue(1);
  const shift = useSharedValue(0);
  const targetRef = useRef(step);
  const shownRef = useRef(step);
  const generationRef = useRef(0);
  const settlingRef = useRef(false);

  const markSettling = useCallback((on: boolean) => {
    settlingRef.current = on;
    setSettling(on);
  }, []);
  const begin = useCallback(() => markSettling(true), [markSettling]);

  const finishReveal = useCallback(
    (generation: number) => {
      if (generation === generationRef.current) markSettling(false);
    },
    [markSettling]
  );

  const reveal = useCallback(
    (generation: number) => {
      const inMs = reduceMotion ? 110 : 220;
      opacity.set(
        withTiming(
          1,
          {
            duration: inMs,
            easing: Easing.out(Easing.cubic),
          },
          (finished) => {
            if (finished) runOnJS(finishReveal)(generation);
          }
        )
      );
      shift.set(
        withTiming(0, {
          duration: reduceMotion ? 0 : inMs,
          easing: Easing.out(Easing.cubic),
        })
      );
    },
    [reduceMotion, opacity, shift, finishReveal]
  );

  const commitTarget = useCallback(
    (generation: number) => {
      if (generation !== generationRef.current) return;

      const target = targetRef.current;
      const shown = shownRef.current;
      if (target === shown) {
        reveal(generation);
        return;
      }

      shift.set(reduceMotion ? 0 : target > shown ? 12 : -12);
      shownRef.current = target;
      markSettling(true);
      setShownStep(target);
    },
    [reduceMotion, reveal, shift, markSettling]
  );

  useEffect(() => {
    targetRef.current = step;
    shownRef.current = shownStep;
    const generation = ++generationRef.current;

    if (step === shownStep) {
      if (settlingRef.current || opacity.get() !== 1 || shift.get() !== 0) {
        reveal(generation);
      }
      return;
    }

    const outMs = reduceMotion ? 70 : 110;
    opacity.set(
      withTiming(
        0,
        {
          duration: outMs,
          easing: Easing.out(Easing.cubic),
        },
        (finished) => {
          if (finished) runOnJS(commitTarget)(generation);
        }
      )
    );
  }, [
    step,
    shownStep,
    reduceMotion,
    opacity,
    shift,
    reveal,
    commitTarget,
  ]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: shift.get() }],
  }));

  return {
    shownStep,
    style,
    transitioning: settling || step !== shownStep,
    begin,
  };
}

function Welcome({
  onStart,
  onExplore,
}: {
  onStart: () => void;
  onExplore: () => void;
}) {
  const frame = useFrame();
  const C = useColors();

  return (
    <View
      style={{
        flex: 1,
        paddingHorizontal: 28,
        paddingBottom: frame.insets.bottom + 16,
        maxWidth: 560,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      <T
        style={[
          serif as TextStyle,
          {
            fontSize: 42,
            lineHeight: 48,
            letterSpacing: -1,
            marginTop: 20,
          },
        ]}
      >
        lace
      </T>

      <View style={{ flex: 1, justifyContent: 'center', paddingBottom: 34 }}>
        <T
          style={{
            fontSize: 48,
            fontWeight: '800',
            letterSpacing: -2.1,
            lineHeight: 51,
          }}
        >
          Know what to run today.
        </T>

        <View style={{ marginTop: 30, gap: 15 }}>
          <QuietLine>A plan built around your week</QuietLine>
          <QuietLine>Adapts after every run</QuietLine>
          <QuietLine>Private, no feed</QuietLine>
        </View>
      </View>

      <Button label="Continue" onPress={onStart} />
      <Pressable
        onPress={onExplore}
        accessibilityRole="button"
        accessibilityLabel="Skip setup with sample data"
        hitSlop={10}
        style={({ pressed }) => ({
          alignSelf: 'center',
          marginTop: 13,
          paddingVertical: 6,
          paddingHorizontal: 12,
          opacity: pressed ? 0.55 : 1,
        })}
      >
        <T style={{ color: C.grey, fontSize: 14, fontWeight: '600' }}>
          Skip setup with sample data
        </T>
      </Pressable>
    </View>
  );
}

function QuietLine({ children }: { children: ReactNode }) {
  const C = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: C.accent,
        }}
      />
      <T style={{ color: C.ink2, fontSize: 16, lineHeight: 22 }}>{children}</T>
    </View>
  );
}

function ProgressHeader({
  top,
  step,
  total,
  ready,
  onBack,
}: {
  top: number;
  step: number;
  total: number;
  ready?: boolean;
  onBack: () => void;
}) {
  const C = useColors();
  const reduceMotion = useReducedMotion();
  const fill = useSharedValue((Math.min(step, total) / total) * 96);

  useEffect(() => {
    fill.set(
      withTiming((Math.min(step, total) / total) * 96, {
        duration: reduceMotion ? 0 : 160,
        easing: Easing.out(Easing.cubic),
      })
    );
  }, [step, total, reduceMotion, fill]);

  const fillStyle = useAnimatedStyle(() => ({
    width: fill.get(),
  }));

  return (
    <View style={{ paddingTop: top, paddingHorizontal: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={10}
          style={({ pressed }) => ({
            width: 72,
            height: 42,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 2,
            opacity: pressed ? 0.55 : 1,
          })}
        >
          <Ionicons name="chevron-back" size={18} color={C.ink} />
          <T style={{ fontSize: 15, fontWeight: '600' }}>Back</T>
        </Pressable>

        <View style={{ flex: 1, alignItems: 'center', gap: 5 }}>
          <View
            style={{
              width: 96,
              height: 3,
              borderRadius: 2,
              overflow: 'hidden',
              backgroundColor: C.fill2,
            }}
          >
            <Animated.View
              style={[
                {
                  height: '100%',
                  borderRadius: 2,
                  backgroundColor: C.ink,
                },
                fillStyle,
              ]}
            />
          </View>
          <T style={{ color: C.grey, fontSize: 12, lineHeight: 15 }}>
            {ready ? 'Ready' : `${step} of ${total}`}
          </T>
        </View>

        <View style={{ width: 72 }} />
      </View>
    </View>
  );
}

function Step({
  title,
  sub,
  children,
  onNext,
  nextLabel = 'Continue',
  disabled,
}: {
  title: string;
  sub: string;
  children: ReactNode;
  onNext: () => void;
  nextLabel?: string;
  disabled?: boolean;
}) {
  const frame = useFrame();
  const C = useColors();

  return (
    <View
      style={{
        flex: 1,
        maxWidth: 560,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 28,
          paddingTop: 34,
          paddingBottom: 26,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <T
          style={{
            fontSize: 34,
            fontWeight: '800',
            letterSpacing: -1.3,
            lineHeight: 38,
          }}
        >
          {title}
        </T>

        <T
          style={{
            color: C.grey,
            fontSize: 16,
            lineHeight: 23,
            marginTop: 9,
            marginBottom: 28,
          }}
        >
          {sub}
        </T>

        {children}
      </ScrollView>

      <View
        style={{
          paddingHorizontal: 28,
          paddingTop: 8,
          paddingBottom: frame.insets.bottom + 16,
        }}
      >
        <Button label={nextLabel} onPress={onNext} disabled={disabled} />
      </View>
    </View>
  );
}

function ChoiceList({ children }: { children: ReactNode }) {
  return <View style={{ gap: 10 }}>{children}</View>;
}

function Choice({
  on,
  onPress,
  title,
  label,
  sub,
  mark = true,
}: {
  on?: boolean;
  onPress: () => void;
  title?: string;
  label?: string;
  sub?: string;
  mark?: boolean;
}) {
  const C = useColors();
  const text = title ?? label ?? '';

  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      accessibilityLabel={text}
      style={({ pressed }) => [
        {
          minHeight: sub ? 76 : 61,
          borderRadius: 18,
          backgroundColor: on ? C.fill : C.card,
          borderWidth: 1,
          borderColor: on ? C.ink : C.line,
          paddingHorizontal: 16,
          paddingVertical: 13,
          flexDirection: 'row' as const,
          alignItems: 'center' as const,
          gap: 14,
        },
        pressed ? { opacity: 0.82 } : null,
      ]}
    >
      {mark && (
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: 10,
            borderWidth: 1.5,
            borderColor: on ? C.accent : C.grey,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {on && (
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: C.accent,
              }}
            />
          )}
        </View>
      )}

      <View style={{ flex: 1 }}>
        <T style={{ fontSize: 17, fontWeight: '700', lineHeight: 22 }}>
          {text}
        </T>
        {sub ? (
          <T
            style={{
              color: C.grey,
              marginTop: 2,
              fontSize: 14,
              lineHeight: 19,
            }}
          >
            {sub}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}

function DayGrid({
  days,
  onChange,
}: {
  days: number[];
  onChange: (days: number[]) => void;
}) {
  const C = useColors();

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {MON_FIRST.map((d) => {
        const on = days.includes(d);
        return (
          <Pressable
            key={d}
            onPress={() => {
              tap();
              onChange(
                on
                  ? days.filter((x) => x !== d)
                  : days.length >= 5
                    ? days
                    : [...days, d].sort((a, b) => a - b)
              );
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={WEEKDAY_LONG[d]}
            style={({ pressed }) => [
              {
                width: d === 0 ? '100%' : '48%',
                minHeight: 55,
                borderRadius: 16,
                backgroundColor: on ? C.fill : C.card,
                borderWidth: 1,
                borderColor: on ? C.ink : C.line,
                paddingHorizontal: 14,
                flexDirection: 'row' as const,
                alignItems: 'center' as const,
                justifyContent: 'space-between' as const,
              },
              pressed ? { opacity: 0.82 } : null,
            ]}
          >
            <T style={{ fontSize: 16, fontWeight: '700' }}>{WEEKDAY_LONG[d]}</T>
            {on && (
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: C.accent,
                }}
              />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

function Preview({
  answers,
  onStart,
}: {
  answers: OnboardingAnswers;
  onStart: () => void;
}) {
  const frame = useFrame();
  const C = useColors();
  const now = Date.now();

  const base = fiveKFromAnswers(answers.easyMile, answers.nonstopMin);

  const profile: Profile = {
    ...answers,
    voice: true,
    autoPause: true,
    demoGps: false,
    pro: false,
    paceScale: 1,
    base5kSec: base,
    goal5kSec: defaultGoal5k(base),
    joinedAt: now,
  };

  const plan = buildPlan(profile, dayKey(now), base);
  const firstWeek = plan.sessions.slice(0, answers.runDays.length);

  return (
    <View
      style={{
        flex: 1,
        maxWidth: 560,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 28,
          paddingTop: 34,
          paddingBottom: 26,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Eyebrow>{`${GOAL_INFO[answers.goal].title} · 6 weeks`}</Eyebrow>

        <T
          style={{
            fontSize: 34,
            fontWeight: '800',
            letterSpacing: -1.3,
            lineHeight: 38,
            marginTop: 9,
          }}
        >
          {`Your first week, ${answers.name}.`}
        </T>

        <T
          style={{
            color: C.grey,
            fontSize: 16,
            lineHeight: 23,
            marginTop: 9,
            marginBottom: 24,
          }}
        >
          Week 4 is lighter so your body can recover. Week 6 ends with a timed
          run so you can see your progress.
        </T>

        <View style={{ borderTopWidth: 1, borderColor: C.line }}>
          {firstWeek.map((s) => (
            <View
              key={s.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
                paddingVertical: 15,
                borderBottomWidth: 1,
                borderColor: C.line,
              }}
            >
              <T
                style={{
                  width: 42,
                  color: C.grey,
                  fontWeight: '600',
                }}
              >
                {WEEKDAY_SHORT[weekday(s.date)]}
              </T>

              <View style={{ flex: 1 }}>
                <T
                  style={{
                    fontSize: 18,
                    fontWeight: '700',
                    letterSpacing: -0.3,
                  }}
                >
                  {PLAIN_SESSION_TITLE[s.type]}
                </T>
              </View>

              <T
                style={{
                  color: C.grey,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {`~${s.estMinutes} min`}
              </T>
            </View>
          ))}
        </View>

        <T
          style={{
            color: C.grey,
            fontSize: 14,
            lineHeight: 20,
            marginTop: 16,
          }}
        >
          A warm-up is included in every run.
        </T>
      </ScrollView>

      <View
        style={{
          paddingHorizontal: 28,
          paddingTop: 8,
          paddingBottom: frame.insets.bottom + 16,
        }}
      >
        <Button label="Start my plan" onPress={onStart} />
      </View>
    </View>
  );
}

/** Units the phone's region uses. */
function localUnits(): Units {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale;
    return /-(US|LR|MM)\b/.test(loc) ? 'mi' : 'km';
  } catch {
    return 'mi';
  }
}

/** Three run days starting today, two days apart, so the first run is today. */
function daysFromToday(now: number): number[] {
  const d = weekday(dayKey(now));
  return [d, (d + 2) % 7, (d + 4) % 7].sort((a, b) => a - b);
}

/**
 * Version B: pick a goal, answer one question, and land on today's run.
 * Name, days and units get sensible defaults and can be changed later.
 */
function QuickStart() {
  const { dispatch } = useStore();
  const frame = useFrame();
  const C = useColors();
  const [goal, setGoal] = useState<Goal | null>(null);
  const step = goal === null ? 0 : 1;
  const transition = useStepTransition(step);
  const top = frame.insets.top + (frame.mode === 'web' ? 30 : 10);
  const days = daysFromToday(Date.now());

  const pickGoal = (g: Goal) => {
    transition.begin();
    setGoal(g);
    lab.screen('B2');
  };

  const start = (nonstop: NonstopMinutes) => {
    const now = Date.now();
    const answers: OnboardingAnswers = {
      name: 'Runner',
      goal: goal ?? 'consistent',
      runDays: days,
      nonstopMin: nonstop,
      // Beginners get run/walk; everyone else starts with a gentle benchmark that sets their paces.
      easyMile: nonstop <= 5 ? 'over12' : 'unsure',
      units: localUnits(),
    };
    const next = reduce(emptyState, { type: 'onboarded', now, answers });
    dispatch({ type: 'demoSeeded', state: next });
    const todays = next.plan?.sessions.find((s) => s.date === dayKey(now));
    tap('success');
    // Today sits underneath, so closing the run screen lands somewhere useful.
    router.replace('/');
    router.push(
      todays
        ? { pathname: '/run/live', params: { sessionId: todays.id } }
        : '/run/live'
    );
  };

  const explore = () => {
    lab.explored();
    dispatch({ type: 'demoSeeded', state: demoState(Date.now()) });
    tap('success');
    router.replace('/');
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Animated.View
        pointerEvents={transition.transitioning ? 'none' : 'auto'}
        style={[{ flex: 1 }, transition.style]}
      >
        {transition.shownStep === 0 ? (
          <View
            style={{
              flex: 1,
              paddingTop: top,
              paddingHorizontal: 28,
              paddingBottom: frame.insets.bottom + 16,
              maxWidth: 560,
              width: '100%',
              alignSelf: 'center',
            }}
          >
            <T
              style={[
                serif as TextStyle,
                {
                  fontSize: 42,
                  lineHeight: 48,
                  letterSpacing: -1,
                  marginTop: 20,
                },
              ]}
            >
              lace
            </T>

            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{
                flexGrow: 1,
                justifyContent: 'center',
                paddingVertical: 24,
              }}
              showsVerticalScrollIndicator={false}
            >
              <T
                style={{
                  fontSize: 36,
                  fontWeight: '800',
                  letterSpacing: -1.5,
                  lineHeight: 40,
                }}
              >
                What do you want from running?
              </T>
              <T
                style={{
                  color: C.grey,
                  fontSize: 16,
                  lineHeight: 23,
                  marginTop: 9,
                  marginBottom: 26,
                }}
              >
                Pick one. Your first run is ready in two taps. No account.
              </T>

              <ChoiceList>
                {(Object.keys(GOAL_INFO) as Goal[]).map((g) => (
                  <Choice
                    key={g}
                    mark={false}
                    onPress={() => pickGoal(g)}
                    title={GOAL_INFO[g].title}
                    sub={GOAL_COPY[g]}
                  />
                ))}
              </ChoiceList>
            </ScrollView>

            <Pressable
              onPress={explore}
              accessibilityRole="button"
              accessibilityLabel="Skip setup with sample data"
              hitSlop={10}
              style={({ pressed }) => ({
                alignSelf: 'center',
                paddingVertical: 6,
                paddingHorizontal: 12,
                opacity: pressed ? 0.55 : 1,
              })}
            >
              <T style={{ color: C.grey, fontSize: 14, fontWeight: '600' }}>
                Skip setup with sample data
              </T>
            </Pressable>
          </View>
        ) : (
          <View
            style={{
              flex: 1,
              paddingTop: top,
              paddingHorizontal: 28,
              paddingBottom: frame.insets.bottom + 16,
              maxWidth: 560,
              width: '100%',
              alignSelf: 'center',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Pressable
                onPress={() => {
                  transition.begin();
                  lab.back();
                  setGoal(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="Back"
                hitSlop={10}
                style={({ pressed }) => ({
                  width: 72,
                  height: 42,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 2,
                  marginLeft: -8,
                  opacity: pressed ? 0.55 : 1,
                })}
              >
                <Ionicons name="chevron-back" size={18} color={C.ink} />
                <T style={{ fontSize: 15, fontWeight: '600' }}>Back</T>
              </Pressable>
              <View style={{ flex: 1, alignItems: 'center' }}>
                <T style={{ color: C.grey, fontSize: 12, lineHeight: 15 }}>
                  2 of 2
                </T>
              </View>
              <View style={{ width: 64 }} />
            </View>

            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{
                flexGrow: 1,
                justifyContent: 'center',
                paddingVertical: 22,
              }}
              showsVerticalScrollIndicator={false}
            >
              <T
                style={{
                  fontSize: 34,
                  fontWeight: '800',
                  letterSpacing: -1.3,
                  lineHeight: 38,
                }}
              >
                How long can you run without stopping?
              </T>
              <T
                style={{
                  color: C.grey,
                  fontSize: 16,
                  lineHeight: 23,
                  marginTop: 9,
                  marginBottom: 26,
                }}
              >
                Rough is fine. Tap one and today’s run opens.
              </T>

              <ChoiceList>
                {NONSTOP.map(([v, label]) => (
                  <Choice
                    key={v}
                    mark={false}
                    label={label}
                    onPress={() => start(v)}
                  />
                ))}
              </ChoiceList>

              <T
                style={{
                  color: C.grey,
                  fontSize: 14,
                  lineHeight: 20,
                  marginTop: 18,
                }}
              >
                {`3 runs a week: ${days.map((d) => WEEKDAY_LONG[d]).join(', ')}. Change days, units or your name any time.`}
              </T>
            </ScrollView>
          </View>
        )}
      </Animated.View>
    </View>
  );
}
