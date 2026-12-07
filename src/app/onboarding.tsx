 import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Platform,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { OnboardingAnswers, reduce } from '@/core/coach';
import { WEEKDAY_SHORT, WEEKDAY_LONG, weekday, dayKey } from '@/core/dates';
import { demoState } from '@/core/demo';
import { buildPlan, GOAL_INFO } from '@/core/planner';
import { defaultGoal5k, fiveKFromAnswers } from '@/core/paces';
import type {
  EasyMile,
  Goal,
  NonstopMinutes,
  Profile,
  Units,
} from '@/core/types';
import { emptyState } from '@/core/types';
import { lab } from '@/state/lab';
import { useStore } from '@/state/store';
import { useColors } from '@/ui/appearance';
import { useFrame } from '@/ui/frame';
import {
  Button,
  Card,
  Chip,
  Eyebrow,
  IconName,
  Press,
  Row,
  T,
  tap,
} from '@/ui/kit';
import { DayPicker, stepsSummary } from '@/ui/sheets';

const GOAL_ICONS: Record<Goal, IconName> = {
  faster: 'flash',
  longer: 'infinite',
  consistent: 'leaf',
};

const NONSTOP: [NonstopMinutes, string][] = [
  [5, 'Under 5 min'],
  [10, 'About 10 min'],
  [20, 'About 20 min'],
  [30, '30 min'],
  [45, '45 min +'],
];

const EASY: [EasyMile, string][] = [
  ['under8', 'Under 8 min'],
  ['8to10', '8–10 min'],
  ['10to12', '10–12 min'],
  ['over12', '12 min +'],
  ['unsure', 'Not sure'],
];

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

  const fade = useRef(new Animated.Value(1)).current;

  const go = (n: number) => {
    if (n < step) lab.back();
    lab.screen(`A${n}`);
    Animated.timing(fade, {
      toValue: 0,
      duration: 120,
      useNativeDriver: Platform.OS !== 'web',
    }).start(() => {
      setStep(n);

      Animated.timing(fade, {
        toValue: 1,
        duration: 220,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    });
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

  const content = (() => {
    switch (step) {
      case 0:
        return <Welcome onStart={() => go(1)} onExplore={explore} />;

      case 1:
        return (
          <Step
            title="What should we call you?"
            sub="Just a first name. No account, no email. Everything stays on this phone."
            onNext={() => {
              if (!name.trim()) {
                Alert.alert(
                  'Missing answer',
                  'Please answer this question before continuing.'
                );
                return;
              }

              go(2);
            }}
            nextLabel="Continue"
          >
            <TextInput
              autoFocus
              value={name}
              onChangeText={setName}
              placeholder="First name"
              placeholderTextColor={C.grey}
              returnKeyType="next"
              onSubmitEditing={() => {
                if (!name.trim()) {
                  Alert.alert(
                    'Missing answer',
                    'Please answer this question before continuing.'
                  );
                  return;
                }

                go(2);
              }}
              style={{
                fontSize: 34,
                fontWeight: '700',
                color: C.ink,
                paddingVertical: 14,
                borderBottomWidth: 2,
                borderColor: C.ink,
                ...(Platform.OS === 'web'
                  ? ({ outlineStyle: 'none' } as object)
                  : {}),
              }}
            />
          </Step>
        );

      case 2:
        return (
          <Step
            title="What do you want from running?"
            sub="Pick one. You can change it any time."
            onNext={() => go(3)}
          >
            <View style={{ gap: 10 }}>
              {(Object.keys(GOAL_INFO) as Goal[]).map((g) => (
                <Option
                  key={g}
                  on={goal === g}
                  onPress={() => setGoal(g)}
                  icon={GOAL_ICONS[g]}
                  title={GOAL_INFO[g].title}
                  sub={GOAL_INFO[g].blurb}
                />
              ))}
            </View>
          </Step>
        );

      case 3:
        return (
          <Step
            title="Which days can you run?"
            sub="Pick 2 to 5. Hard days never land back to back."
            onNext={() => go(4)}
            disabled={days.length < 2}
          >
            <DayPicker days={days} onChange={setDays} dark />

            <T
              style={{
                color: C.grey,
                marginTop: 14,
                textAlign: 'center',
              }}
            >
              {days.length ? `${days.length} runs a week` : 'Tap the days'}
            </T>
          </Step>
        );

      case 4:
        return (
          <Step
            title="Where are you starting?"
            sub="Rough answers are fine. Your first runs fine-tune everything."
            onNext={() => go(5)}
          >
            <T
              style={{
                color: C.ink2,
                fontWeight: '600',
                marginBottom: 10,
              }}
            >
              How long can you run without stopping?
            </T>

            <Wrap>
              {NONSTOP.map(([v, l]) => (
                <Pill
                  key={v}
                  on={nonstop === v}
                  label={l}
                  onPress={() => setNonstop(v)}
                />
              ))}
            </Wrap>

            <T
              style={{
                color: C.ink2,
                fontWeight: '600',
                marginTop: 22,
                marginBottom: 10,
              }}
            >
              How long does an easy mile take you?
            </T>

            <Wrap>
              {EASY.map(([v, l]) => (
                <Pill
                  key={v}
                  on={easy === v}
                  label={l}
                  onPress={() => setEasy(v)}
                />
              ))}
            </Wrap>

            <T
              style={{
                color: C.ink2,
                fontWeight: '600',
                marginTop: 22,
                marginBottom: 10,
              }}
            >
              Units
            </T>

            <Wrap>
              <Pill
                on={units === 'mi'}
                label="Miles"
                onPress={() => setUnits('mi')}
              />

              <Pill
                on={units === 'km'}
                label="Kilometers"
                onPress={() => setUnits('km')}
              />
            </Wrap>
          </Step>
        );

      default:
        return <Preview answers={answers} onStart={finish} />;
    }
  })();

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {step > 0 && (
        <Row
          style={{
            paddingTop: top,
            paddingHorizontal: 20,
            gap: 12,
          }}
        >
          <Press
            onPress={() => go(step - 1)}
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: C.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
            accessibilityLabel="Back"
          >
            <Ionicons name="chevron-back" size={20} color={C.ink} />
          </Press>

          <Row style={{ flex: 1, gap: 6 }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: 5,
                  borderRadius: 3,
                  backgroundColor: i <= step ? C.ink : C.fill2,
                }}
              />
            ))}
          </Row>
        </Row>
      )}

      <Animated.View
        style={{
          flex: 1,
          opacity: fade,
          paddingTop: step === 0 ? top : 0,
        }}
      >
        {content}
      </Animated.View>
    </View>
  );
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

  const anim = useRef(
    [...Array(30)].map(() => new Animated.Value(0))
  ).current;

  const pattern = useRef(
    [...Array(30)].map((_, i) =>
      i === 29
        ? 2
        : [0, 3, 5, 8, 10, 13, 15, 16, 19, 22, 24, 26, 27].includes(i)
          ? 1
          : 0
    )
  ).current;

  useEffect(() => {
    Animated.stagger(
      28,
      anim.map((a) =>
        Animated.spring(a, {
          toValue: 1,
          useNativeDriver: Platform.OS !== 'web',
          speed: 14,
          bounciness: 10,
        })
      )
    ).start();
  }, []);

  return (
    <View
      style={{
        flex: 1,
        paddingHorizontal: 24,
        paddingBottom: frame.insets.bottom + 16,
        maxWidth: 560,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      <Row style={{ gap: 10, marginTop: 14 }}>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            backgroundColor: C.ink,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="pulse" size={19} color={C.onInk} />
        </View>

        <T
          style={{
            fontSize: 19,
            fontWeight: '800',
            letterSpacing: -0.5,
          }}
        >
          Lace
        </T>
      </Row>

      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Card style={{ padding: 18, marginBottom: 34 }}>
          <Row
            style={{
              justifyContent: 'space-between',
              marginBottom: 12,
            }}
          >
            <T style={{ color: C.grey }}>Your next 30 days</T>
            <T style={{ color: C.grey }}>goal 3/wk</T>
          </Row>

          <View style={{ gap: 7 }}>
            {[0, 1, 2].map((r) => (
              <Row key={r} style={{ gap: 6 }}>
                {anim.slice(r * 10, r * 10 + 10).map((a, i) => {
                  const k = pattern[r * 10 + i];

                  return (
                    <Animated.View
                      key={i}
                      style={{
                        flex: 1,
                        height: 21,
                        borderRadius: 11,
                        backgroundColor: k === 1 ? C.ink : C.fill,
                        borderWidth: k === 2 ? 2.5 : k === 0 ? 1 : 0,
                        borderColor: k === 2 ? C.accent : C.line,
                        opacity: a,
                        transform: [
                          {
                            scale: a.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0.4, 1],
                            }),
                          },
                        ],
                      }}
                    />
                  );
                })}
              </Row>
            ))}
          </View>
        </Card>

        <T
          style={{
            fontSize: 50,
            fontWeight: '800',
            letterSpacing: -2.2,
            lineHeight: 52,
          }}
        >
          Know what to run today.
        </T>

        <T
          style={{
            color: C.ink2,
            fontSize: 17,
            lineHeight: 24,
            marginTop: 14,
          }}
        >
          A 6-week plan built around your week. Warm-ups included. It adapts
          after every run, so you never start too hard and quit.
        </T>
      </View>

      <View style={{ gap: 10 }}>
        <Button label="Get started" onPress={onStart} />

        <Button
          kind="ghost"
          label="Explore with sample data"
          onPress={onExplore}
        />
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
  children: React.ReactNode;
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
        contentContainerStyle={{
          padding: 24,
          paddingTop: 30,
        }}
        keyboardShouldPersistTaps="handled"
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
            lineHeight: 22,
            marginTop: 8,
            marginBottom: 26,
          }}
        >
          {sub}
        </T>

        {children}
      </ScrollView>

      <View
        style={{
          paddingHorizontal: 24,
          paddingBottom: frame.insets.bottom + 16,
        }}
      >
        <Button
          label={nextLabel}
          onPress={onNext}
          disabled={disabled}
        />
      </View>
    </View>
  );
}

function Option({
  on,
  onPress,
  icon,
  title,
  sub,
}: {
  on: boolean;
  onPress: () => void;
  icon: IconName;
  title: string;
  sub: string;
}) {
  const C = useColors();
  return (
    <Press
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        padding: 16,
        borderRadius: 24,
        backgroundColor: C.card,
        borderWidth: 2.5,
        borderColor: on ? C.ink : 'transparent',
      }}
    >
      <View
        style={{
          width: 46,
          height: 46,
          borderRadius: 15,
          backgroundColor: on ? C.ink : C.fill,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons
          name={icon}
          size={22}
          color={on ? C.onInk : C.ink}
        />
      </View>

      <View style={{ flex: 1 }}>
        <T style={{ fontSize: 17, fontWeight: '700' }}>
          {title}
        </T>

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
      </View>
    </Press>
  );
}

function Wrap({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
      }}
    >
      {children}
    </View>
  );
}

function Pill({
  on,
  label,
  onPress,
}: {
  on: boolean;
  label: string;
  onPress: () => void;
}) {
  const C = useColors();
  return (
    <Press
      onPress={onPress}
      style={{
        height: 44,
        paddingHorizontal: 18,
        borderRadius: 22,
        justifyContent: 'center',
        backgroundColor: on ? C.ink : C.card,
      }}
    >
      <T
        style={{
          fontWeight: '600',
          color: on ? C.onInk : C.ink2,
        }}
      >
        {label}
      </T>
    </Press>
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

  const base = fiveKFromAnswers(
    answers.easyMile,
    answers.nonstopMin
  );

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

  const firstWeek = plan.sessions.slice(
    0,
    answers.runDays.length
  );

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
        contentContainerStyle={{
          padding: 24,
          paddingTop: 30,
        }}
      >
        <Eyebrow>{GOAL_INFO[answers.goal].block}</Eyebrow>

        <T
          style={{
            fontSize: 34,
            fontWeight: '800',
            letterSpacing: -1.3,
            lineHeight: 38,
            marginTop: 8,
          }}
        >
          {`Here's your first week, ${answers.name}.`}
        </T>

        <T
          style={{
            color: C.grey,
            fontSize: 16,
            lineHeight: 22,
            marginTop: 8,
            marginBottom: 20,
          }}
        >
          6 weeks. Week 4 is lighter so you absorb the work. The last run is a
          benchmark so you can see how far you've come.
        </T>

        <View style={{ gap: 10 }}>
          {firstWeek.map((s) => (
            <Card key={s.id} style={{ padding: 16 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T style={{ color: C.grey, fontWeight: '600' }}>
                  {WEEKDAY_SHORT[weekday(s.date)]}
                </T>

                <T style={{ color: C.grey }}>
                  {`~${s.estMinutes} min`}
                </T>
              </Row>

              <T
                style={{
                  fontSize: 20,
                  fontWeight: '800',
                  letterSpacing: -0.5,
                  marginTop: 4,
                }}
              >
                {s.title}
              </T>

              <Row style={{ gap: 8, marginTop: 10 }}>
                <Chip
                  icon="layers"
                  label={stepsSummary(s.steps, answers.units)}
                />

                <Chip
                  icon="body"
                  label="Warm-up included"
                />
              </Row>
            </Card>
          ))}
        </View>
      </ScrollView>

      <View
        style={{
          paddingHorizontal: 24,
          paddingBottom: frame.insets.bottom + 16,
        }}
      >
        <Button
          label="Start my plan"
          icon="play"
          onPress={onStart}
        />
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
  const top = frame.insets.top + (frame.mode === 'web' ? 30 : 10);
  const days = daysFromToday(Date.now());

  const pickGoal = (g: Goal) => {
    tap();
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
    router.push(todays ? { pathname: '/run/live', params: { sessionId: todays.id } } : '/run/live');
  };

  const explore = () => {
    lab.explored();
    dispatch({ type: 'demoSeeded', state: demoState(Date.now()) });
    tap('success');
    router.replace('/');
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flex: 1, paddingTop: top, paddingHorizontal: 24, paddingBottom: frame.insets.bottom + 16, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        {goal === null ? (
          <>
            <Row style={{ gap: 10, marginTop: 14 }}>
              <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="pulse" size={19} color={C.onInk} />
              </View>
              <T style={{ fontSize: 19, fontWeight: '800', letterSpacing: -0.5 }}>Lace</T>
            </Row>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 28 }} showsVerticalScrollIndicator={false}>
              <T style={{ fontSize: 40, fontWeight: '800', letterSpacing: -1.6, lineHeight: 43 }}>Know what to run today.</T>
              <T style={{ color: C.ink2, fontSize: 17, lineHeight: 24, marginTop: 10, marginBottom: 22 }}>Pick a goal. Your first run is ready in two taps. No account.</T>
              <View style={{ gap: 10 }}>
                {(Object.keys(GOAL_INFO) as Goal[]).map((g) => (
                  <Option key={g} on={false} onPress={() => pickGoal(g)} icon={GOAL_ICONS[g]} title={GOAL_INFO[g].title} sub={GOAL_INFO[g].blurb} />
                ))}
              </View>
            </ScrollView>
            <Button kind="ghost" label="Explore with sample data" onPress={explore} />
          </>
        ) : (
          <>
            <Press
              onPress={() => {
                lab.back();
                setGoal(null);
              }}
              style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}
              accessibilityLabel="Back"
            >
              <Ionicons name="chevron-back" size={20} color={C.ink} />
            </Press>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 24 }} showsVerticalScrollIndicator={false}>
              <T style={{ fontSize: 34, fontWeight: '800', letterSpacing: -1.3, lineHeight: 38 }}>How long can you run without stopping?</T>
              <T style={{ color: C.grey, fontSize: 16, lineHeight: 22, marginTop: 8, marginBottom: 22 }}>Rough is fine. Tap one and today's run opens.</T>
              <View style={{ gap: 10 }}>
                {NONSTOP.map(([v, l]) => (
                  <Press key={v} onPress={() => start(v)} style={{ height: 56, borderRadius: 18, backgroundColor: C.card, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }} accessibilityLabel={l}>
                    <T style={{ fontSize: 17, fontWeight: '700' }}>{l}</T>
                    <Ionicons name="chevron-forward" size={18} color={C.grey2} />
                  </Press>
                ))}
              </View>
              <T style={{ color: C.grey, marginTop: 18, lineHeight: 20 }}>{`3 runs a week: ${days.map((d) => WEEKDAY_LONG[d]).join(', ')}. Change days, units or your name any time.`}</T>
            </ScrollView>
          </>
        )}
      </View>
    </View>
  );
}
