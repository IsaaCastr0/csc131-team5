import { Platform } from 'react-native';

export const C = {
  bg: '#F2F2F4',
  card: '#FFFFFF',
  ink: '#0B0B0C',
  ink2: '#3A3A3C',
  grey: '#8E8E93',
  grey2: '#AEAEB2',
  line: '#E5E5EA',
  fill: '#EDEDF0',
  fill2: '#E2E2E6',
  green: '#1FA45B',
  greenBg: '#E3F6EA',
  blue: '#0A84FF',
  red: '#E5484D',
  amber: '#F5A524',
  // live run (dark)
  night: '#000000',
  night2: '#151517',
  night3: '#232326',
  nightGrey: '#8D8D93',
  lime: '#3BE07B',
};

export const R = { card: 28, tile: 24, pill: 999, sheet: 40 };

export const font = Platform.select({
  web: { fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", system-ui, sans-serif' },
  default: {},
}) as object;

export const shadow = {
  boxShadow: '0px 1px 2px rgba(0,0,0,0.03), 0px 8px 24px rgba(0,0,0,0.045)',
} as object;

export const shadowFloat = {
  boxShadow: '0px 2px 6px rgba(0,0,0,0.06), 0px 14px 40px rgba(0,0,0,0.14)',
} as object;
