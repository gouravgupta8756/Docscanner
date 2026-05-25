import React, { useState } from 'react';
import {
  Alert,
  SafeAreaView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenHeader } from '../components/ScreenHeader';
import { useAppTheme } from '../hooks/useAppTheme';
import { useAppSettings } from '../hooks/useAppSettings';
import { useScanHistory } from '../hooks/useScanHistory';
import type { EnhancementMode } from '../services/documentScannerService';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

export function SettingsScreen({ navigation }: Props) {
  const theme = useAppTheme();
  const { clearHistory, refresh } = useScanHistory();
  const { settings, loading, updateSettings } = useAppSettings();
  const enhancementModes: EnhancementMode[] = ['original', 'grayscale', 'bw', 'magic-color', 'high-contrast'];

  const cycleEnhancementMode = async () => {
    const currentIndex = enhancementModes.indexOf(settings.enhancementMode);
    const nextIndex = (currentIndex + 1) % enhancementModes.length;
    await updateSettings({ enhancementMode: enhancementModes[nextIndex] });
  };

  const clearAll = async () => {
    Alert.alert('Clear history?', 'This removes all saved scans from this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: async () => {
          await clearHistory();
          await refresh();
          Alert.alert('Cleared', 'Scan history has been removed.');
        },
      },
    ]);
  };

  if (loading) {
    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
        <View style={styles.content}>
          <ScreenHeader
            title="Settings"
            subtitle="Loading your saved preferences..."
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <View style={styles.content}>
        <ScreenHeader
          title="Settings"
          subtitle="Tune the scanning workflow and manage local data."
        />

        <AppCard style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Scanner behavior</Text>

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={[styles.settingTitle, { color: theme.colors.text }]}>Auto crop</Text>
              <Text style={[styles.settingText, { color: theme.colors.muted }]}>
                Prompt crop adjustment after capture or import.
              </Text>
            </View>
            <Switch
              value={settings.autoCrop}
              onValueChange={value => void updateSettings({ autoCrop: value })}
            />
          </View>

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={[styles.settingTitle, { color: theme.colors.text }]}>Auto save PDF</Text>
              <Text style={[styles.settingText, { color: theme.colors.muted }]}>
                Keep generated PDFs on the device automatically.
              </Text>
            </View>
            <Switch
              value={settings.autoSavePdf}
              onValueChange={value => void updateSettings({ autoSavePdf: value })}
            />
          </View>

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={[styles.settingTitle, { color: theme.colors.text }]}>Auto capture</Text>
              <Text style={[styles.settingText, { color: theme.colors.muted }]}>
                Capture automatically when the document is stable.
              </Text>
            </View>
            <Switch
              value={settings.autoCapture}
              onValueChange={value => void updateSettings({ autoCapture: value })}
            />
          </View>

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={[styles.settingTitle, { color: theme.colors.text }]}>Enhancement mode</Text>
              <Text style={[styles.settingText, { color: theme.colors.muted }]}>
                Current mode: {settings.enhancementMode}
              </Text>
            </View>
            <AppButton title="Change" onPress={() => void cycleEnhancementMode()} variant="secondary" />
          </View>

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={[styles.settingTitle, { color: theme.colors.text }]}>Detection threshold</Text>
              <Text style={[styles.settingText, { color: theme.colors.muted }]}>
                Current threshold: {Math.round(settings.detectionConfidence * 100)}%
              </Text>
            </View>
            <View style={styles.inlineActions}>
              <AppButton title="-" onPress={() => void updateSettings({ detectionConfidence: Math.max(0.3, settings.detectionConfidence - 0.05) })} variant="secondary" style={styles.inlineButton} />
              <AppButton title="+" onPress={() => void updateSettings({ detectionConfidence: Math.min(0.9, settings.detectionConfidence + 0.05) })} variant="secondary" style={styles.inlineButton} />
            </View>
          </View>
        </AppCard>

        <AppCard style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Data</Text>
          <Text style={[styles.settingText, { color: theme.colors.muted }]}>
            History and generated files are stored locally on the device.
          </Text>
          <AppButton
            title="Open History"
            onPress={() => navigation.navigate('History')}
            variant="secondary"
            style={{ marginTop: 12 }}
          />
          <AppButton
            title="Clear History"
            onPress={clearAll}
            variant="danger"
            style={{ marginTop: 12 }}
          />
        </AppCard>

        <AppCard style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Theme</Text>
          <Text style={[styles.settingText, { color: theme.colors.muted }]}>
            The app follows the system color scheme to provide native dark mode
            support.
          </Text>
        </AppCard>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: 16,
    gap: 16,
  },
  section: {
    gap: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  settingCopy: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  settingText: {
    fontSize: 13,
    lineHeight: 19,
  },
  inlineActions: {
    flexDirection: 'row',
    gap: 8,
  },
  inlineButton: {
    minWidth: 48,
    paddingHorizontal: 12,
  },
});