import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { RootStackParamList } from '../navigation/types';
import { useAppTheme } from '../hooks/useAppTheme';

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

export function SplashScreen({ navigation }: Props) {
  const theme = useAppTheme();
  const pulse = useRef(new Animated.Value(0.65)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.65,
          duration: 900,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();

    const timer = setTimeout(() => {
      navigation.replace('Home');
    }, 1600);

    return () => {
      clearTimeout(timer);
      animation.stop();
    };
  }, [navigation, pulse]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Animated.View
        style={[
          styles.logo,
          {
            backgroundColor: theme.colors.primarySoft,
            transform: [{ scale: pulse }],
          },
        ]}>
        <Text style={[styles.logoText, { color: theme.colors.primary }]}>DS</Text>
      </Animated.View>
      <Text style={[styles.title, { color: theme.colors.text }]}>DocScannerApp</Text>
      <Text style={[styles.subtitle, { color: theme.colors.muted }]}>Real-time scanning, OCR, and PDF export</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  logo: {
    width: 124,
    height: 124,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  logoText: {
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: -1,
  },
  title: {
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -0.8,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 10,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
});