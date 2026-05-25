import { useWindowDimensions } from 'react-native';

export function useResponsive() {
  const { width } = useWindowDimensions();
  // Base design width is 375. Clamp scale to keep UI reasonable on very small/large screens.
  const scale = Math.min(1.4, Math.max(0.85, width / 375));

  return {
    width,
    scale,
    isLarge: width >= 700,
  } as const;
}
