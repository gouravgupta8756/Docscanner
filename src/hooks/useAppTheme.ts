import { useColorScheme } from 'react-native';
import { getThemeColors, type ThemeMode } from '../constants/theme';

export function useAppTheme() {
  const scheme = (useColorScheme() ?? 'light') as ThemeMode;
  const colors = getThemeColors(scheme);

  return {
    mode: scheme,
    colors,
  };
}