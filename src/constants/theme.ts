export type ThemeMode = 'light' | 'dark';

export const lightColors = {
  background: '#F4F6FA',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF2F8',
  primary: '#0F766E',
  primarySoft: '#D9F4F1',
  accent: '#D97706',
  text: '#0F172A',
  muted: '#64748B',
  border: 'rgba(15, 23, 42, 0.08)',
  success: '#059669',
  danger: '#DC2626',
  shadow: 'rgba(15, 23, 42, 0.12)',
};

export const darkColors = {
  background: '#08111F',
  surface: '#101B2E',
  surfaceAlt: '#152238',
  primary: '#2DD4BF',
  primarySoft: 'rgba(45, 212, 191, 0.16)',
  accent: '#F59E0B',
  text: '#F8FAFC',
  muted: '#94A3B8',
  border: 'rgba(148, 163, 184, 0.12)',
  success: '#34D399',
  danger: '#F87171',
  shadow: 'rgba(0, 0, 0, 0.28)',
};

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 12,
  md: 18,
  lg: 24,
  pill: 999,
} as const;

export function getThemeColors(mode: ThemeMode) {
  return mode === 'dark' ? darkColors : lightColors;
}