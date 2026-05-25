import React, { useCallback } from 'react';
import {
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';

import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenHeader } from '../components/ScreenHeader';
import { SAMPLE_HISTORY } from '../constants/mockData';
import { useAppTheme } from '../hooks/useAppTheme';
import { useScanHistory } from '../hooks/useScanHistory';
import type { RootStackParamList, ScanItem } from '../navigation/types';
import { formatDateTime } from '../utils/date';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

function QuickActionCard({
  title,
  subtitle,
  onPress,
  style,
}: {
  title: string;
  subtitle: string;
  onPress: () => void;
  style?: object;
}) {
  const theme = useAppTheme();

  return (
    <AppCard onPress={onPress} style={style}>
      <Text style={[styles.actionTitle, { color: theme.colors.text }]}>
        {title}
      </Text>
      <Text style={[styles.actionSubtitle, { color: theme.colors.muted }]}>
        {subtitle}
      </Text>
    </AppCard>
  );
}

function HistoryRow({ item, onPress }: { item: ScanItem; onPress: () => void }) {
  const theme = useAppTheme();

  return (
    <AppCard onPress={onPress} style={styles.historyRow}>
      <View style={styles.historyTopRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.historyTitle, { color: theme.colors.text }]}>
            {item.title}
          </Text>
          <Text style={[styles.historyMeta, { color: theme.colors.muted }]}>
            {formatDateTime(item.createdAt)} • {item.source}
          </Text>
        </View>
        <View
          style={[
            styles.badge,
            { backgroundColor: theme.colors.primarySoft },
          ]}>
          <Text style={[styles.badgeText, { color: theme.colors.primary }]}>
            OCR
          </Text>
        </View>
      </View>
      <Text style={[styles.historyText, { color: theme.colors.muted }]} numberOfLines={2}>
        {item.text || 'No extracted text yet.'}
      </Text>
    </AppCard>
  );
}

export function HomeScreen({ navigation }: Props) {
  const theme = useAppTheme();
  const { history, refresh } = useScanHistory();
  const { width } = useWindowDimensions();
  const columns = width >= 700 ? 2 : 1;
  const actionCardStyle = { flexBasis: width >= 700 ? '48%' : '100%' };
  const recentItems = history.length > 0 ? history : SAMPLE_HISTORY;

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <FlatList
        data={recentItems}
        key={columns}
        ListHeaderComponent={
          <View style={styles.headerSection}>
            <ScreenHeader
              title="DocScannerApp"
              subtitle="Capture documents, extract text, and generate PDFs in a clean flow."
            />

            <View style={styles.actionsGrid}>
              <QuickActionCard
                title="Scan Document"
                subtitle="Open the camera and capture a new scan"
                onPress={() => navigation.navigate('Scanner', { mode: 'camera' })}
                style={actionCardStyle}
              />
              <QuickActionCard
                title="Import Image"
                subtitle="Pick a file from gallery and run OCR"
                onPress={() => navigation.navigate('Scanner', { mode: 'import' })}
                style={actionCardStyle}
              />
              <QuickActionCard
                title="Recent Scans"
                subtitle="Review OCR results and saved PDFs"
                onPress={() => navigation.navigate('History')}
                style={actionCardStyle}
              />
              <QuickActionCard
                title="Settings"
                subtitle="Manage storage, permissions, and theme behavior"
                onPress={() => navigation.navigate('Settings')}
                style={actionCardStyle}
              />
            </View>

            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
                Recent Scans
              </Text>
              <Text style={[styles.sectionHint, { color: theme.colors.muted }]}>
                {recentItems.length} items
              </Text>
            </View>
          </View>
        }
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.columnWrapper : undefined}
        contentContainerStyle={[
          styles.listContent,
          { paddingHorizontal: 16 },
        ]}
        renderItem={({ item }) => (
          <HistoryRow
            item={item}
            onPress={() => navigation.navigate('OCRResult', { scan: item })}
          />
        )}
        ListFooterComponent={<View style={{ height: 24 }} />}
      />

      <View style={styles.bottomActions}>
        <AppButton
          title="Open Scanner"
          onPress={() => navigation.navigate('Scanner', { mode: 'camera' })}
          style={styles.primaryButton}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 140,
  },
  headerSection: {
    gap: 18,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  
  actionTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
  },
  actionSubtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  sectionHint: {
    fontSize: 13,
  },
  columnWrapper: {
    gap: 12,
  },
  historyRow: {
    flex: 1,
    marginTop: 12,
  },
  historyTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  historyTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  historyMeta: {
    fontSize: 12,
  },
  historyText: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 19,
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  bottomActions: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
  },
  primaryButton: {
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    elevation: 10,
  },
});