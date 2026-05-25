import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';

import { useAppTheme } from '../hooks/useAppTheme';
import { useResponsive } from '../hooks/useResponsive';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface AppButtonProps {
  title: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}

export function AppButton({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  style,
}: AppButtonProps) {
  const theme = useAppTheme();
  const responsive = useResponsive();
  const isDisabled = disabled || loading;

  const backgroundColors = {
    primary: theme.colors.primary,
    secondary: theme.colors.surfaceAlt,
    ghost: 'transparent',
    danger: theme.colors.danger,
  } as const;

  const textColors = {
    primary: '#FFFFFF',
    secondary: theme.colors.text,
    ghost: theme.colors.primary,
    danger: '#FFFFFF',
  } as const;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: backgroundColors[variant],
          borderColor:
            variant === 'secondary' || variant === 'ghost'
              ? theme.colors.border
              : 'transparent',
          opacity: isDisabled ? 0.55 : pressed ? 0.88 : 1,
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator
          color={variant === 'secondary' ? theme.colors.primary : '#FFFFFF'}
        />
      ) : (
        <Text style={[styles.title, { color: textColors[variant], fontSize: Math.round(15 * responsive.scale) }]}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
});