# Lace

A running coach that tells you what to run today. Built as HealthTrack for CSC 131-05, Team 5 (CSUS, Fall 2026).

<a href="docs/lace-iphone.mp4"><img src="docs/lace-iphone.gif" width="300" alt="Lace on an iPhone: onboarding, then the Home, Plans, Run, Activity and You tabs"></a>

[Watch the full video](docs/lace-iphone.mp4) (82 seconds, iPhone Simulator on iOS 27): first launch, setup, then the tabs.

Lace builds a 6-week plan from your goals, picks today's run, records it with GPS, and adjusts the plan from how each run felt. All data stays on the phone. No accounts, no server.

## What it does

- **Onboarding:** Lacey, the mascot, says hi. You give your name, pick one or more goals (get faster, go longer, run consistently), your run days, your level and your mile time if you know it.
- **Home:** today's run with its target pace, this week's progress, and your latest run.
- **Plans:** the 6-week plan, week by week. Change goals or run days any time. Your runs stay.
- **Run:** today's run, a free run with a time or distance goal, or a guided run. The live screen shows the map, pace and each step, with voice cues and auto-pause.
- **Activity:** miles, runs and pace by week, month, year or all time.
- **You:** estimated 5K, records, race predictions, saved routes, and settings (light or dark, miles or km, voice, demo GPS).

The coach is plain rules, not AI. They work offline, the tests cover them, and the team can explain every decision. Lace Pro is a demo purchase: nothing is charged.

- Product spec and user stories: [docs/SPEC.md](docs/SPEC.md)
- Design decisions and open questions: [docs/grill.md](docs/grill.md)

## Run it

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/IsaaCastr0/csc131-team5.git
cd csc131-team5
npm install
npx expo start
```

Then pick one:

| Where | How |
|---|---|
| Your phone (iPhone or Android) | Install **Expo Go** from the App Store or Play Store. Scan the QR code in the terminal. Phone and computer must be on the same Wi-Fi. |
| Web browser | Press `w` in the terminal. |
| iOS Simulator (Mac with Xcode) | Press `i`. |
| Android emulator (Android Studio) | Press `a`. |

To try every screen without running outside: You > Load sample runs. It fills 8 weeks of runs and turns on Demo GPS, so a run moves indoors.

## Check your work

```bash
npx tsc --noEmit        # typecheck
npx expo-doctor         # Expo config and package versions
```

Tests use [Bun](https://bun.sh): `bun test src` runs all 126 (or `npm run check` for typecheck and tests).

Add packages with `npx expo install <package>`, not `npm install`, so the version matches Expo SDK 57.

## Project layout

```
src/
  app/          screens (Expo Router: every file is a route)
    (tabs)/     Home, Plans, Run, Activity, You
    run/        live run screen and run summary
    onboarding.tsx, warmup.tsx, lab.tsx
  onboarding/   onboarding with Lacey (lace/)
  core/         plain TypeScript logic: planner, coach, paces, GPS filters (tested)
  state/        app store, saved on the device with AsyncStorage
  ui/           shared components, charts, map, sheets, theme
assets/         app icon and splash
docs/           spec, design notes, video
scripts/        app icon generator
```

## Build an installable app

The project uses [EAS Build](https://docs.expo.dev/build/introduction/). You need a free Expo account (`npx eas-cli@latest login`).

```bash
npx eas-cli@latest build --profile preview --platform android   # .apk you can install on any Android phone
npx eas-cli@latest build --profile preview --platform ios       # needs a paid Apple Developer account
```

Or straight onto your own iPhone with a Mac and Xcode, no Expo account: run `npx expo prebuild --platform ios`, open `ios/Lace.xcworkspace`, pick your Team under Signing & Capabilities, plug in the phone and press Run.

## Deploy the web version

```bash
npx expo export --platform web   # writes dist/
```

Netlify publishes `dist/` (see `netlify.toml`).

## Known issues in v1.0

- A run reopened after the app was closed counts the closed time as moving time.
- Share sends a line of text, not the image card.
- Onboarding asks for a mile time in miles only.
- GPS with the phone locked for a whole run has not been tested on a track yet.
