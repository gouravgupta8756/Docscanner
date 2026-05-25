import AsyncStorage from '@react-native-async-storage/async-storage';

import { STORAGE_KEYS } from '../constants/storageKeys';
import type { ScanItem } from '../navigation/types';

async function readHistory(): Promise<ScanItem[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.scanHistory);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw) as ScanItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeHistory(items: ScanItem[]) {
  await AsyncStorage.setItem(STORAGE_KEYS.scanHistory, JSON.stringify(items));
}

export async function getScanHistory() {
  return readHistory();
}

export async function addScanToHistory(scan: ScanItem) {
  const current = await readHistory();
  const next = [scan, ...current.filter(item => item.id !== scan.id)].slice(
    0,
    100,
  );
  await writeHistory(next);
  return next;
}

export async function upsertScanInHistory(scan: ScanItem) {
  return addScanToHistory(scan);
}

export async function updateScanPdfPath(scanId: string, pdfPath: string) {
  const current = await readHistory();
  const next = current.map(item =>
    item.id === scanId ? { ...item, pdfPath } : item,
  );
  await writeHistory(next);
  return next;
}

export async function clearScanHistory() {
  await AsyncStorage.removeItem(STORAGE_KEYS.scanHistory);
}