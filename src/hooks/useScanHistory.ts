import { useCallback, useEffect, useState } from 'react';

import type { ScanItem } from '../navigation/types';
import {
  addScanToHistory,
  clearScanHistory,
  getScanHistory,
  upsertScanInHistory,
} from '../services/historyService';

export function useScanHistory() {
  const [history, setHistory] = useState<ScanItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    const items = await getScanHistory();
    setHistory(items);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addItem = useCallback(async (scan: ScanItem) => {
    const items = await addScanToHistory(scan);
    setHistory(items);
    return items;
  }, []);

  const upsertItem = useCallback(async (scan: ScanItem) => {
    const items = await upsertScanInHistory(scan);
    setHistory(items);
    return items;
  }, []);

  const clearHistory = useCallback(async () => {
    await clearScanHistory();
    setHistory([]);
  }, []);

  return {
    history,
    loading,
    refresh,
    addItem,
    upsertItem,
    clearHistory,
  };
}