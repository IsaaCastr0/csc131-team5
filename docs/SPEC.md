# HealthTrack: a running coach that tells you what to run today

## Problem Statement

People who run a few times a week mostly decide what to run on the spot. They do the same loop at the same effort, can't tell whether they're improving, and drop off when a week goes badly. The popular apps record runs well but leave the deciding to you. Strava's center is a social feed: it shows what you and your friends did, not what you should do next. Coaching apps that do plan your runs tend to be expensive, rigid when you miss a day, or built around a race you haven't signed up for. Beginners have it worst: "go run 3 miles" is useless when you can't run 10 minutes without stopping.

From the runner's side: "I want to get faster (or go longer), I can run about three days a week, and I don't want to think about it. Tell me what to do today, adjust when life happens, and show me it's working."

## Solution

HealthTrack is a phone app that acts as a small, honest running coach.

- On first open you pick a goal (Get faster, Go longer, or Run consistently), the days you can run, and roughly where you're at. HealthTrack builds a 6-week block with a lighter week 4 and a benchmark run that closes week 6.
- The home screen leads with **Today**: one session, already decided, with a one-line reason and one button. Below it, a calm dashboard in the style of the reference design: three stat tiles, a 30-day pill grid, a distance trend, this week's bars, and a fitness card with your estimated 5K against your goal. Tapping any tile raises a frosted-glass sheet that explains the number in plain words.
- The run screen is black, huge, and simple. It shows time, distance, and pace, the current workout step ("Interval 3 of 6 · 120 m left · on pace"), spoken and haptic cues, auto-pause, and a pocket lock. On a route you've run before, a **ghost** of your best effort there runs with you: "6 s ahead".
- When you finish, you tap how it felt. The plan adapts with rules you can read: a run that felt too hard makes the next hard day easy; repeated easy-feeling quality runs nudge paces faster; a missed key session moves to your next run day instead of stacking up.
- Every run can start with a guided warm-up (7 dynamic drills, about 4 minutes, timed and spoken) and end with a guided cool-down, so nobody needs a second app.
- A library of preset workouts, beginner to advanced (first run/walk, mile check, tempo, hills, sprints, 6 × 800 m, progression long run), can be started any time outside the plan.
- The summary shows your route as a clean line, splits, rep-by-rep results, new bests, and the ghost result. A share card makes it look good in a story, with the route ends trimmed so it never reveals where you live.
- Everything stays on the phone. No accounts, no feed. A Pro paywall (simulated purchase) unlocks ghost runs, longer race estimates, and card styles.

## User Stories

Onboarding
1. As a new runner, I want to see what the app does in one sentence before signing anything, so that I know it's worth setting up.
2. As a new runner, I want to explore the app with realistic sample data, so that I can judge it before entering my own information.
3. As a new runner, I want to enter just a first name, so that the app feels personal without an account.
4. As a runner, I want to pick one goal (get faster, go longer, run consistently), so that my plan matches what I care about.
5. As a runner, I want to choose exactly which weekdays I can run (2 to 5), so that the plan fits my class schedule.
6. As a beginner, I want to say I can only run 5 minutes without stopping, so that I get run/walk sessions I can finish.
7. As a runner who doesn't know their pace, I want a "not sure" option, so that the plan starts with a benchmark instead of a guess.
8. As a runner, I want to choose miles or kilometers, so that every number is in the unit I think in.
9. As a runner, I want to preview my first week before committing, so that I can see the plan is realistic.

Today and home
10. As a runner, I want the home screen to show today's session first, so that I don't have to plan anything.
11. As a runner, I want a one-line reason for today's session, so that I trust the plan.
12. As a runner, I want to start today's session with one tap, so that nothing stands between me and running.
13. As a runner on a rest day, I want to see that it's a rest day and when my next run is, so that resting feels planned rather than lazy.
14. As a runner on a rest day, I want to run anyway with a free run, so that the plan never blocks me.
15. As a runner who already ran today, I want a Completed badge, so that I can see I'm done.
16. As a runner who already ran today, I want to start another run, so that extra runs are still recorded.
17. As a runner, I want tiles for runs, distance, and time over the last 30 days with change versus the previous 30, so that I can see momentum at a glance.
18. As a runner, I want to tap a tile and get a sheet explaining it in a sentence with a chart, so that numbers mean something.
19. As a runner, I want a 30-day grid that distinguishes run days, rest days, missed planned days, and today, so that I can see consistency without reading.
20. As a runner, I want the grid to show my weekly goal and how many runs I logged, so that I know if I'm on track.
21. As a runner, I want an 8-week distance trend, so that I can see whether my volume is building.
22. As a runner, I want this week's daily distance bars with the change from last week, so that I can pace my week.
23. As a runner, I want an estimated 5K time next to my goal time, so that I can see how far I have to go.
24. As a runner, I want my recent runs on the home screen, so that I can reopen one quickly.

Plan
25. As a runner, I want to see my block's name, the current week, and how many weeks remain, so that I know where I am.
26. As a runner, I want a week strip showing each day's session and its status, so that I can plan around it.
27. As a runner, I want to open any session and see its steps, distances, target paces, and purpose, so that I know what I'm in for.
28. As a runner, I want to start any upcoming session early, so that I can swap days when my schedule changes.
29. As a runner, I want to skip a session on purpose, so that the plan knows it wasn't forgotten.
30. As a runner, I want a missed key session to move to my next run day, so that I don't lose the important work.
31. As a runner, I want the plan never to schedule two hard days in a row, so that I don't get hurt.
32. As a runner, I want week 4 to be lighter, so that I recover and absorb the training.
33. As a runner, I want the block to end with a benchmark run, so that I get a clear before-and-after number.
34. As a runner, I want to change my goal or run days and have the plan rebuild, so that it follows my life.
35. As a runner, I want to see the coming weeks in outline, so that I know the plan builds.

Recording a run
36. As a runner, I want a short countdown after I tap start, so that I can put my phone away.
37. As a runner, I want to see GPS signal quality before and during the run, so that I trust the distance.
38. As a runner, I want elapsed time, distance, current pace, and average pace in very large type, so that I can read them mid-stride.
39. As a runner, I want the live screen to be dark and high-contrast, so that it reads in sun and saves battery.
40. As a runner doing intervals, I want the current step, rep count, and distance or time left, so that I know exactly when to push and when to recover.
41. As a runner doing intervals, I want to know if I'm too fast, on pace, or too slow for this rep, so that I hit the target.
42. As a runner, I want spoken cues at step changes and each mile or km, so that I don't need to look at my phone.
43. As a runner, I want a haptic tap at each step change, so that I notice cues even with music on.
44. As a runner, I want to turn voice cues off, so that I can run in silence.
45. As a runner, I want auto-pause when I stop at a crossing, so that my pace isn't ruined.
46. As a runner, I want to turn auto-pause off, so that track or treadmill-style stops still count.
47. As a runner, I want to pause and resume manually, so that I control the clock.
48. As a runner, I want finishing to need a press-and-hold, so that I can't end a run by accident.
49. As a runner, I want a pocket lock that ignores touches, so that my phone doesn't pause in my pocket.
50. As a runner, I want the screen to stay awake while recording, so that tracking keeps running.
51. As a runner, I want a run in progress to survive the app being closed or crashing, so that I never lose a run.
52. As a runner, I want very short accidental runs to ask before saving, so that my history stays clean.
53. As a runner, I want GPS glitches filtered out, so that my distance isn't inflated by a bad fix.

Ghost runs
54. As a runner, I want the app to recognise routes I repeat without my setting anything up, so that comparisons just happen.
55. As a runner on a known route, I want to see live whether I'm ahead of or behind my best there, so that I have someone to race.
56. As a runner, I want a spoken ghost update at each split, so that I can race without looking.
57. As a runner, I want a new best on a route to replace the ghost, so that I'm always chasing my best self.
58. As a runner, I want to rename routes ("Reservoir loop"), so that they're recognisable.
59. As a runner, I want to see my routes with their best times and number of runs, so that I can pick one to attack.

After the run
60. As a runner, I want to say how the run felt in one tap, so that the plan can adapt without a survey.
61. As a runner, I want to see what changed in my plan because of that rating, so that adaptation isn't a black box.
62. As a runner, I want my route drawn as a clean line with start and finish marked, so that I can see where I went.
63. As a runner, I want per-mile or per-km splits with the fastest highlighted, so that I can see how I paced it.
64. As a runner who did intervals, I want each rep's time against its target, so that I know whether I hit the workout.
65. As a runner, I want new personal bests called out (fastest mile, fastest 5K, longest run), so that progress is celebrated.
66. As a runner, I want the ghost result on the summary, so that I know if I beat my best on the route.
67. As a runner, I want a shareable image card of the run, so that I can post it.
68. As a runner, I want the shared route to hide where it starts and ends, so that I don't reveal my home.
69. As a runner, I want to delete a run, so that mistakes don't count.

You (profile and history)
70. As a runner, I want lifetime totals, so that I can see everything I've done.
71. As a runner, I want my records in one place, so that I know what to beat.
72. As a runner, I want estimated times for the mile, 5K, 10K, and half marathon from my recent runs, so that I know what I could race.
73. As a runner, I want my full run history, so that I can look back.
74. As a runner, I want to change units, run days, voice cues, auto-pause, and the demo GPS source in settings, so that the app works how I like.
75. As a runner, I want to erase all my data, so that I'm in control of it.

Pro
76. As a runner, I want to see what Pro adds and what it costs before I'm asked to pay, so that I can decide fairly.
77. As a runner, I want monthly and yearly options with the saving shown, so that I can pick.
78. As a runner, I want Restore and clear terms on the paywall, so that it feels trustworthy.
79. As a free runner, I want locked Pro features to say what they'd do, not just show a padlock, so that I understand the value.

Demo and development
80. As a presenter, I want sample data that looks like 8 weeks of real training, so that the demo looks alive.
81. As a developer, I want a demo GPS source that replays a real-looking route at chosen speed, so that I can test the run screen at a desk, in a browser, or in the Simulator.
82. As a developer, I want the training rules to be pure functions I can test with event sequences, so that I can change them safely.
83. As a teammate without a Mac, I want to run the app on my own phone or in a browser, so that I can contribute.

Accessibility and polish
84. As a runner using VoiceOver, I want every control and number labelled, so that I can use the app.
85. As a colorblind runner, I want grid and status states to differ by shape, not just color, so that I can read them.
86. As a runner, I want tactile, smooth sheets and buttons, so that the app feels premium.

## Implementation Decisions

Platform and structure
- Expo (React Native, TypeScript) with Expo Router. One codebase targets iOS (Expo Go, the Simulator, or a development build), Android, and web. No native folders are committed; native config lives in app config and plugins.
- Three tabs (Home, Plan, You) behind a custom floating pill tab bar. Full-screen routes for onboarding, the live run, and a run's summary. Sheets (stat detail, session detail, goal switcher, paywall, share card) are app-drawn overlays, not navigation routes, so they can sit over the dimmed screen as frosted glass the way the reference does.

The core: one module, one seam
- All training logic lives in a pure TypeScript core with no React or device imports. It is a reducer plus selectors: `reduce(state, event) → state`, and selectors such as `today(state, now)`, `dashboard(state, now)`, `live(state)`, `weekPlan(state, now)`, `records(state)`.
- Events: onboarded, demo seeded, run started, location sampled, clock ticked, paused, resumed, run finished, run discarded, effort rated, session skipped, profile updated, goal switched, route renamed, run deleted, Pro unlocked, reset. Every event carries its own time and any new IDs, so the reducer is deterministic.
- The app's state provider is a thin wrapper: it feeds device events (GPS, a 1-second clock, taps) into the reducer, persists the state to on-device storage, and renders selectors. The in-progress run is part of the persisted state, which is how runs survive a crash.

State shape (from the prototype, trimmed)
```ts
type State = {
  version: 1
  profile?: Profile        // name, goal, runDays (0=Sun), level, units, voice, autoPause, demoGps, pro, paceScale
  plan?: Plan              // goal, startDate, weeks: 6, sessions: Session[]
  runs: Run[]              // newest first
  routes: Route[]          // learned automatically
  active?: ActiveRun       // the run being recorded, persisted
  notes: CoachNote[]       // human-readable record of every adaptation
}
type Session = { id; date: 'YYYY-MM-DD'; type: 'easy'|'long'|'tempo'|'intervals'|'hills'|'strides'|'runwalk'|'recovery'|'benchmark';
                 title; why; steps: Step[]; estMinutes; skipped?: boolean; runId?: string }
type Step = { kind: 'warmup'|'work'|'recover'|'cooldown'; label; distanceM?; durationS?; pace?: [fastSecPerKm, slowSecPerKm] }
type Run = { id; startedAt; title; sessionId?; distanceM; movingS; elapsedS;
             track: [lat, lng][]; cum: [distanceM, movingS][]; reps?: RepResult[];
             feel?: 1|2|3|4|5; routeId?; ghostDeltaS?; bests: BestKind[] }
```

Coach rules (deterministic)
- Paces come from an estimated 5K time. Easy is about 1.30 × 5K pace, long 1.27 ×, tempo 1.08 ×, intervals 0.97 ×, strides 0.85 ×, each as a range, scaled by a personal pace factor. The estimate seeds from onboarding answers and then updates from the best Riegel-equivalent effort in the last 6 weeks.
- Weekly templates by goal and number of run days. Hard sessions (intervals, tempo, hills, benchmark, long) are never placed on consecutive calendar days when the chosen days allow it. Volume steps through 1.0, 1.1, 1.2, 0.8 (lighter week 4), 1.25, 1.3. Week 6's last session is the benchmark (1 mile for Get faster and Run consistently, 5K for Go longer). Runners who can't run 10 minutes without stopping get run/walk sessions instead of continuous easy runs.
- Adaptation on an effort rating: rating "too much" on anything, or "hard" on an easy session, turns the next hard session easy and logs a note. Two quality sessions rated easy or comfortable in a row shrink the pace factor by 2%, logged. Today's view carries a missed hard session from the previous 2 days onto today if today is easy and yesterday wasn't hard. Notes are shown on the summary and plan screens.

Recording
- Accept a fix only when its accuracy is within 30 m and its implied speed from the last accepted fix is under 9 m/s. Ignore movement under 2 m (standing jitter). Distance is the sum of haversine segments. Current pace uses the last 20 s of fixes.
- Auto-pause triggers after 8 s below 0.6 m/s and resumes above 1.0 m/s. Moving time accumulates only while running.
- Workout steps advance by distance or moving time. Each advance and each full unit emits a cue that the app speaks, with a haptic tap.
- Stored runs keep a thinned track (points at least 15 m apart) and a cumulative distance/time series. Splits, best efforts, and ghost comparisons are computed from that series, so the units can change after the fact.

Routes and ghosts
- On finish, a run of 800 m or more matches a known route when its start is within 75 m, its end within 150 m, and its distance within 10%. Otherwise it creates a new route. A faster match becomes the route's best.
- At run start, a known route whose start is within 75 m becomes the ghost candidate. The live delta is moving time now minus the best run's interpolated time at the same distance.

Privacy and data
- No accounts or servers. All state is in on-device storage. The location permission is requested only when starting a run, and only while the app is in use. Share cards trim 150 m from each end of the route.

Design system (from the reference video, extended)
- Background #F2F2F4, white cards with 28 pt radius and a soft shadow, ink #0A0A0A, secondary grey #8E8E93, fills #E9E9EC. Black pill primary buttons. Very large, tight, heavy numerals in the system font. Green only for on-target or improved. Blue only for today.
- 30-day grid of pills: filled black is a run, light grey is a rest day, a dashed outline is a missed planned day, and a blue ring is today.
- Sheets inset from the screen edges with large radii, a frosted-glass background, and a dimmed screen behind. They're dismissed by dragging down or tapping outside.
- The live run screen is the only dark screen.

Pro (simulated)
- $2.99 a month or $19.99 a year with a 7-day trial, labelled as a demo purchase. It gates ghost runs, 10K and half-marathon estimates, and share-card styles. Locked surfaces describe the feature instead of only showing a padlock.

## Testing Decisions

- A good test drives the core the way the app does, with a sequence of events, and asserts on selector output. It never reaches into internal helpers. A GPS track replayed through the reducer should produce the expected distance, splits, and reps. A history of runs plus ratings should produce the expected Today session and coach notes.
- The one seam is the core's reducer plus selectors. The UI is checked by hand in the web preview and on a phone.
- Covered first: recording (filters, auto-pause, step advance), plan generation (no back-to-back hard days, week 4 lighter, benchmark last), adaptation rules, route matching and the ghost delta, the dashboard numbers and 30-day grid states.
- Fixtures: the same demo route generator the app uses for sample data and demo GPS, with a fixed seed.
- There's no prior art in the repo. It is new, and the tests use Bun's built-in runner so no extra packages are needed.

## Out of Scope

- Accounts, cloud sync, friends, feeds, comments, kudos, leaderboards, segments.
- Real in-app purchases (the paywall is UI only).
- Map tiles and turn-by-turn routes (routes are drawn as lines).
- Background location with the screen locked (needs a development build; the first upgrade after v1).
- Apple Health, Garmin, heart rate, cadence, elevation.
- Race-date plans counted backward from an event.
- Push notifications and reminders.
- An LLM coach.

## Further Notes

- The product reasoning, written as a self-grill, is in grill.md. It ends with three cheap checks the group can run on classmates before building more.
- The iOS Simulator needs full Xcode. Without it, the same app runs on an iPhone through Expo Go, in a browser, or on Android.
- Suggested ticket order: core and tests, home dashboard, live run with demo GPS, summary and rating, plan tab, ghosts, the You tab, paywall and share card, accessibility pass.
