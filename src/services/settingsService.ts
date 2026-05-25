import AsyncStorage from '@react-native-async-storage/async-storage';

import { STORAGE_KEYS } from '../constants/storageKeys';
import type { EnhancementMode } from './documentScannerService';

export interface AppSettings {
  autoCrop: boolean;
  autoSavePdf: boolean;
  autoCapture: boolean;
  enhancementMode: EnhancementMode;
  detectionConfidence: number;
  frameProcessorFps: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  autoCrop: true,
  autoSavePdf: true,
  autoCapture: true,
  enhancementMode: 'high-contrast',
  detectionConfidence: 0.56,
  frameProcessorFps: 8,
};

export async function getAppSettings(): Promise<AppSettings> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.settings);
  if (!raw) {
    return DEFAULT_SETTINGS;
  }

  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveAppSettings(settings: AppSettings) {
  await AsyncStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  return settings;
}