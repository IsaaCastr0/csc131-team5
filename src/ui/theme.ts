// The one place colors live. Every other file reads them through useColors()
// or makeStyles() from ./appearance. Paper and ink, like the onboarding (owner's call, 2026-12-07):
// white, black and greys in light mode; warm charcoal in dark. No orange, blue, amber or green:
// accent, today, good and warn are ink so older screens stay on palette. Red is only for destroy.

export type Scheme = 'light' | 'dark';

const light = {
  scheme: 'light' as Scheme,
  // surfaces
  bg: '#F2F2F4', // cool light grey; cards are white
  card: '#FFFFFF',
  fill: '#EDEDF0', // chips, tracks, quiet buttons
  fill2: '#E2E2E6', // pressed / selected quiet fill
  line: '#E5E5EA', // hairlines
  line2: '#D1D1D6', // outlines that must be seen (rating circles, inputs)
  // text
  ink: '#0B0B0C',
  ink2: '#3A3A3C',
  grey: '#636366', // muted text: passes 4.5:1 on bg, card and fill
  grey2: '#AEAEB2', // never for text: disabled marks, dashes
  quiet: '#86868B', // solid quiet UI marks: inactive bars and rest outlines; 3:1 on bg, card and fill
  onInk: '#FFFFFF', // text and icons on an ink-filled button
  onInk2: '#AEAEB2', // secondary text and hairlines on ink-filled surfaces
  // the one accent (today, progress, the start dot). Small text uses accentInk.
  accent: '#0B0B0C',
  accentInk: '#0B0B0C',
  accentBg: '#EDEDF0',
  onAccent: '#FFFFFF', // icons only on accent; no body text on accent fills
  // the full-page running screen: paper and ink, like the onboarding
  runBg: '#FFFFFF',
  runInk: '#0B0B0C',
  runInk2: '#636366',
  runTrack: '#EDEDF0', // progress track, quiet dots and round buttons on the run page
  // state
  good: '#0B0B0C', // done, on target: ink, like the onboarding
  goodInk: '#0B0B0C',
  goodBg: '#EDEDF0',
  warn: '#3A3A3C', // off pace, paused
  danger: '#B4433A', // stop, discard
  // classic Today screen: the blue ring on today's pill and the "Moved here" pill
  today: '#0B0B0C',
  todayInk: '#0B0B0C',
  todayBg: '#EDEDF0',
  barIdle: '#D1D1D6', // classic bar chart: days that are not today
  // map
  mapBg: '#ECECEF',
  mapStreet: '#FFFFFF',
  mapRoute: '#0B0B0C',
  mapPlanned: '#AEAEB2',
  mapPark: '#DDE5DA', // quiet green space on the drawn map
  mapWater: '#DDE4E4', // desaturated water on the drawn map
  // overlays and chrome
  scrim: 'rgba(11,11,12,0.32)',
  scrimStrong: 'rgba(242,242,244,0.94)', // full-screen countdown / lock
  bar: 'rgba(255,255,255,0.86)', // floating tab bar and sheet glass
  handle: 'rgba(11,11,12,0.18)',
  blur: 'light' as Scheme, // expo-blur tint
  statusBar: 'dark' as 'dark' | 'light', // expo-status-bar style
  shadow: { boxShadow: '0px 1px 2px rgba(0,0,0,0.04), 0px 8px 24px rgba(0,0,0,0.05)' } as object,
  shadowFloat: { boxShadow: '0px 2px 6px rgba(0,0,0,0.06), 0px 14px 40px rgba(0,0,0,0.12)' } as object,
  // web desktop frame only (src/ui/frame.tsx)
  page: '#E5E5EA',
  device: '#0B0B0C',
  deviceEdge: '#3A3A3C',
  // Share-card art is a chosen export style, so its dark variant stays dark in either app scheme.
  shareDarkBg: '#161513',
  shareDarkInk: '#F2EFEA',
  shareDarkGrey: '#A19B92',
  // ...and the light share art stays light.
  shareLightBg: '#FFFFFF',
  shareLightInk: '#0B0B0C',
  shareLightGrey: '#636366',
};

export type Palette = typeof light;

const dark: Palette = {
  scheme: 'dark',
  bg: '#161513', // deep charcoal, not pure black
  card: '#211F1C',
  fill: '#2A2824',
  fill2: '#34312C',
  line: '#2E2B27',
  line2: '#45413B',
  ink: '#F2EFEA',
  ink2: '#CDC8BF',
  grey: '#A19B92',
  grey2: '#6B665E',
  quiet: '#7A756D', // solid quiet UI marks: inactive bars and rest outlines; 3:1 on bg, card and fill
  onInk: '#161513',
  onInk2: '#6E6961', // secondary text and hairlines on ink-filled surfaces
  accent: '#F2EFEA',
  accentInk: '#F2EFEA',
  accentBg: '#2A2824',
  onAccent: '#161513',
  runBg: '#161513',
  runInk: '#F2EFEA',
  runInk2: '#A19B92',
  runTrack: '#2A2824',
  good: '#F2EFEA',
  goodInk: '#F2EFEA',
  goodBg: '#2A2824',
  warn: '#CDC8BF',
  danger: '#E5837A',
  today: '#F2EFEA',
  todayInk: '#F2EFEA',
  todayBg: '#2A2824',
  barIdle: '#5A554E',
  mapBg: '#1E1D1A',
  mapStreet: '#2B2926',
  mapRoute: '#F2EFEA',
  mapPlanned: '#6B665E',
  mapPark: '#242E25', // quiet green space on the drawn map
  mapWater: '#202B2E', // desaturated water on the drawn map
  scrim: 'rgba(0,0,0,0.55)',
  scrimStrong: 'rgba(22,21,19,0.94)',
  bar: 'rgba(33,31,28,0.86)',
  handle: 'rgba(242,239,234,0.22)',
  blur: 'dark',
  statusBar: 'light',
  shadow: { boxShadow: '0px 0px 0px rgba(0,0,0,0)' } as object, // dark cards use a hairline, not a shadow
  shadowFloat: { boxShadow: '0px 14px 40px rgba(0,0,0,0.5)' } as object,
  page: '#0F0E0D',
  device: '#000000',
  deviceEdge: '#2E2B27',
  // Share-card art is a chosen export style, so its dark variant stays dark in either app scheme.
  shareDarkBg: '#161513',
  shareDarkInk: '#F2EFEA',
  shareDarkGrey: '#A19B92',
  // ...and the light share art stays light.
  shareLightBg: '#FFFFFF',
  shareLightInk: '#1B1A17',
  shareLightGrey: '#6E6961',
};

export const palettes: Record<Scheme, Palette> = { light, dark };

// cardLg / tileLg are the classic Today screen's rounder cards; other screens use card / tile.
export const R = { card: 20, tile: 16, pill: 999, sheet: 28, cardLg: 28, tileLg: 24 };

// Text pairs that must pass WCAG AA. Checked by src/ui/theme.test.ts.
// [foreground, background, minimum ratio]. 4.5 = body text, 3 = large text and UI marks.
export const contrastPairs: [keyof Palette, keyof Palette, number][] = [
  ['ink', 'bg', 4.5], ['ink', 'card', 4.5], ['ink', 'fill', 4.5],
  ['ink2', 'bg', 4.5], ['ink2', 'card', 4.5], ['ink2', 'fill', 4.5],
  ['grey', 'bg', 4.5], ['grey', 'card', 4.5], ['grey', 'fill', 4.5],
  ['onInk', 'ink', 4.5], ['onInk2', 'ink', 4.5],
  ['accentInk', 'bg', 4.5], ['accentInk', 'card', 4.5], ['accentInk', 'accentBg', 4.5],
  ['quiet', 'bg', 3], ['quiet', 'card', 3], ['quiet', 'fill', 3],
  ['accent', 'bg', 3], ['accent', 'card', 3], ['onAccent', 'accent', 3],
  ['runInk', 'runBg', 4.5], ['runInk2', 'runBg', 4.5], ['runInk2', 'runTrack', 4.5],
  ['goodInk', 'bg', 4.5], ['goodInk', 'card', 4.5], ['goodInk', 'goodBg', 4.5],
  ['good', 'bg', 3], ['good', 'card', 3],
  ['warn', 'bg', 4.5], ['warn', 'card', 4.5],
  ['todayInk', 'todayBg', 4.5], ['today', 'card', 3], ['today', 'fill', 3],
  ['danger', 'bg', 4.5], ['danger', 'card', 4.5], ['onInk', 'danger', 4.5],
  ['mapRoute', 'mapBg', 4.5], ['mapRoute', 'mapStreet', 3],
  ['shareDarkInk', 'shareDarkBg', 4.5], ['shareDarkGrey', 'shareDarkBg', 4.5],
  ['shareLightInk', 'shareLightBg', 4.5], ['shareLightGrey', 'shareLightBg', 4.5],
];

// Web needs an explicit font stack; native uses the system font.
export const font = (process.env.EXPO_OS === 'web'
  ? { fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", system-ui, sans-serif' }
  : {}) as object;

// The "lace" wordmark: system serif (New York on iOS).
export const serif = (process.env.EXPO_OS === 'web'
  ? { fontFamily: '"New York", ui-serif, Georgia, serif' }
  : process.env.EXPO_OS === 'ios' ? { fontFamily: 'ui-serif' } : { fontFamily: 'serif' }) as object;

// Large numbers: tabular so digits do not jump while they change.
export const num = { fontVariant: ['tabular-nums'] } as object;
