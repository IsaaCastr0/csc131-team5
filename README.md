# HealthTrack

A running coach that tells you what to run today. CSC 131-05, Team 5 (CSUS, Fall 2026).

Live web demo: https://healthtrack-team5.netlify.app

HealthTrack builds a 6-week plan from your goal (get faster, go longer, or run consistently), picks today's run, records it with GPS, and adapts the plan from how each run felt. All data stays on the phone. No accounts, no server.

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

The onboarding screen has a sample-data option, so you can try every screen without running outside.

## Check your work

```bash
npx tsc --noEmit        # typecheck
npx expo-doctor         # Expo config and package versions
```

Unit tests for the plan and pace logic use [Bun](https://bun.sh): `bun test src/core` (or `npm run check` for typecheck and tests).

Add packages with `npx expo install <package>`, not `npm install`, so the version matches Expo SDK 57.

## Project layout

```
src/
  app/        screens (Expo Router: every file is a route)
    (tabs)/   Today, Plan, You tabs
    run/      live run screen and run summary
    onboarding.tsx, warmup.tsx
  core/       plain TypeScript logic: planner, coach, paces, GPS filters (tested)
  state/      app store, saved on the device with AsyncStorage
  ui/         shared components, charts, sheets, theme
assets/       app icon and splash
docs/         spec and design notes
```

## Build an installable app

The project uses [EAS Build](https://docs.expo.dev/build/introduction/). You need a free Expo account (`npx eas-cli@latest login`).

```bash
npx eas-cli@latest build --profile preview --platform android   # .apk you can install on any Android phone
npx eas-cli@latest build --profile preview --platform ios       # needs a paid Apple Developer account
```

## Deploy the web version

```bash
npx expo export --platform web   # writes dist/
```

Netlify publishes `dist/` (see `netlify.toml`).
