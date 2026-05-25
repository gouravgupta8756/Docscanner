import { useCallback, useEffect, useState } from 'react';

import {
  DEFAULT_SETTINGS,
  getAppSettings,
  saveAppSettings,
  type AppSettings,
} from '../services/settingsService';

export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    const next = await getAppSettings();
    setSettings(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const updateSettings = useCallback(async (next: Partial<AppSettings>) => {
    const merged = { ...settings, ...next };
    setSettings(merged);
    await saveAppSettings(merged);
    return merged;
  }, [settings]);

  return {
    settings,
    loading,
    refresh,
    updateSettings,
  };
}