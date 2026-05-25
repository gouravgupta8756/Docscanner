import React, { useCallback } from 'react';
import { Alert, FlatList, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';

import { AppCard } from '../components/AppCard';
import { ScreenHeader } from '../components/ScreenHeader';
import { useAppTheme } from '../hooks/useAppTheme';
import { useScanHistory } from '../hooks/useScanHistory';
import type { RootStackParamList, ScanItem } from '../navigation/types';
import { formatDateTime } from '../utils/date';

type Props = NativeStackScreenProps<RootStackParamList, 'History'>;

function HistoryCard({
  item,
  onPress,
}: {
  item: ScanItem;
  onPress: () => void;
}) {
  const theme = useAppTheme();

  return (
    <AppCard onPress={onPress} style={styles.card}>
      <Text style={[styles.title, { color: theme.colors.text }]}>{item.title}</Text>
      <Text style={[styles.meta, { color: theme.colors.muted }]}>
        {formatDateTime(item.createdAt)} • {item.source}
      </Text>
      <Text style={[styles.body, { color: theme.colors.muted }]} numberOfLines={3}>
        {item.text}
      </Text>
      <View style={styles.footerRow}>
        <Text style={[styles.footerText, { color: theme.colors.primary }]}>
          {item.pdfPath ? 'Saved PDF available' : 'OCR result only'}
        </Text>
      </View>
    </AppCard>
  );
}

export function HistoryScreen({ navigation }: Props) {
  const theme = useAppTheme();
  const { history, refresh, clearHistory } = useScanHistory();

  const handleClearHistory = useCallback(() => {
    Alert.alert('Clear history?', 'This removes all saved scans from this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: async () => {
          await clearHistory();
          await refresh();
        },
      },
    ]);
  }, [clearHistory, refresh]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <FlatList
        data={history}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <ScreenHeader
              title="Scan History"
              subtitle="Browse previous OCR results, PDFs, and imported documents."
              rightElement={history.length > 0 ? (
                <Text style={[styles.clearAction, { color: theme.colors.danger }]} onPress={handleClearHistory}>
                  Clear
                </Text>
              ) : null}
            />
          </View>
        }
        renderItem={({ item }) => (
          <HistoryCard
            item={item}
            onPress={() =>
              item.pdfPath
                ? navigation.navigate('PdfPreview', { scan: item })
                : navigation.navigate('OCRResult', { scan: item })
            }
          />
        )}
        ListEmptyComponent={
          <AppCard>
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
              No history yet
            </Text>
            <Text style={[styles.emptyText, { color: theme.colors.muted }]}>
              Scanned documents will appear here after OCR processing.
            </Text>
          </AppCard>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 12,
    paddingBottom: 28,
  },
  header: {
    marginBottom: 8,
  },
  clearAction: {
    paddingTop: 8,
    fontSize: 13,
    fontWeight: '800',
  },
  card: {
    gap: 6,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  meta: {
    fontSize: 12,
  },
  body: {
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
  },
  footerRow: {
    marginTop: 8,
  },
  footerText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  emptyText: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
  },
});