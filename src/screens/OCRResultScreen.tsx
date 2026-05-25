import React, { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import ClipboardModule from '@react-native-clipboard/clipboard';
import RNFS from 'react-native-fs';
import ShareSheet from 'react-native-share';

import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { useAppTheme } from '../hooks/useAppTheme';
import { useResponsive } from '../hooks/useResponsive';
import type { RootStackParamList, ScanItem } from '../navigation/types';
import { createPdfFromScan } from '../services/pdfService';
import { useScanHistory } from '../hooks/useScanHistory';
import { formatDateTime } from '../utils/date';
import { normalizeFilePath, toFileUrl } from '../utils/file';

type Props = NativeStackScreenProps<RootStackParamList, 'OCRResult'>;

export function OCRResultScreen({ navigation, route }: Props) {
  const theme = useAppTheme();
  const responsive = useResponsive();
  const { upsertItem } = useScanHistory();
  const [savingPdf, setSavingPdf] = useState(false);
  const [copied, setCopied] = useState(false);
  const scan = route.params.scan;

  useEffect(() => {
    void upsertItem(scan);
  }, [scan, upsertItem]);

  const prepareShareablePdf = async (pdfPath: string) => {
    const sourcePath = normalizeFilePath(pdfPath);
    const cacheFolder = `${RNFS.CachesDirectoryPath}/DocScannerApp`;
    await RNFS.mkdir(cacheFolder);
    const targetPath = `${cacheFolder}/${scan.title.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() || 'scan'}.pdf`;

    if (sourcePath !== targetPath) {
      await RNFS.copyFile(sourcePath, targetPath);
    }

    return targetPath;
  };

  const sharePdf = async () => {
    try {
      const pdfPath = scan.pdfPath ?? (await createPdfFromScan(scan));
      const updatedScan: ScanItem = { ...scan, pdfPath };
      await upsertItem(updatedScan);
      const sharePath = await prepareShareablePdf(pdfPath);
      await ShareSheet.open({
        url: toFileUrl(sharePath),
        type: 'application/pdf',
        title: updatedScan.title,
        subject: updatedScan.title,
        filename: `${updatedScan.title}.pdf`,
        useInternalStorage: true,
        failOnCancel: false,
      });
    } catch {
      Alert.alert('Share failed', 'Unable to share the PDF file.');
    }
  };

  const copyText = () => {
    ClipboardModule.setString(scan.text);
    setCopied(true);
    Alert.alert('Copied', 'Extracted text copied to clipboard.');
  };

  useEffect(() => {
    if (!copied) {
      return;
    }

    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const pageItems = scan.pages?.length ? scan.pages : [];
  const monoFont = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

  const savePdf = async () => {
    try {
      setSavingPdf(true);
      const pdfPath = await createPdfFromScan(scan);
      const updatedScan: ScanItem = { ...scan, pdfPath };
      await upsertItem(updatedScan);
      Alert.alert('Saved', 'PDF was generated successfully.');
      navigation.navigate('PdfPreview', { scan: updatedScan });
    } catch {
      Alert.alert('PDF error', 'Unable to generate the PDF at the moment.');
    } finally {
      setSavingPdf(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={styles.content}>
      <AppCard style={styles.heroCard}>
        <Text style={[styles.title, { color: theme.colors.text, fontSize: Math.round(24 * responsive.scale) }]} numberOfLines={2}>
          {scan.title}
        </Text>
        <Text style={[styles.meta, { color: theme.colors.muted }]}>
          {formatDateTime(scan.createdAt)} • {scan.source}
        </Text>
        <View style={styles.statsRow}>
          <View style={[styles.statPill, { backgroundColor: theme.colors.surfaceAlt, borderRadius: 16 }]}>
            <Text style={[styles.statLabel, { color: theme.colors.muted }]}>Pages</Text>
            <Text style={[styles.statValue, { color: theme.colors.text }]}>
              {scan.pages?.length ?? 1}
            </Text>
          </View>
          <View style={[styles.statPill, { backgroundColor: theme.colors.surfaceAlt }]}>
            <Text style={[styles.statLabel, { color: theme.colors.muted }]}>Text</Text>
            <Text style={[styles.statValue, { color: theme.colors.text }]}>
              {scan.text.trim().length > 0 ? 'Ready' : 'Empty'}
            </Text>
          </View>
        </View>
      </AppCard>

      <AppCard style={styles.textCard}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Extracted Text</Text>
          <Text
            style={[styles.copyStatus, { color: copied ? theme.colors.primary : theme.colors.muted }]}
            onPress={copyText}>
            Copy All
          </Text>
        </View>
        <View style={[styles.textBox, { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border }]}>
          <Text style={[styles.extractedText, { color: theme.colors.text, fontSize: Math.round(15 * responsive.scale), lineHeight: Math.round(24 * responsive.scale), fontFamily: monoFont }]} selectable>
            {scan.text || 'No text extracted.'}
          </Text>
        </View>
      </AppCard>

      {pageItems.length > 0 ? (
        <AppCard style={styles.textCard}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Pages</Text>
          <FlatList
            data={pageItems}
            scrollEnabled={false}
            ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
            renderItem={({ item, index }) => (
              <View style={[styles.pageCard, { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border }]}>
                <View style={styles.pageHeader}>
                  <Text style={[styles.pageTitle, { color: theme.colors.text }]}>Page {index + 1}</Text>
                  <Text style={[styles.pageSource, { color: theme.colors.muted }]}>{item.source}</Text>
                </View>
                <Text style={[styles.pageText, { color: theme.colors.text, fontFamily: monoFont }]} selectable>
                  {item.text || 'No text extracted from this page.'}
                </Text>
              </View>
            )}
            keyExtractor={item => item.id}
          />
        </AppCard>
      ) : null}

      <View style={styles.buttonGrid}>
        <AppButton title="Copy Text" onPress={copyText} style={styles.gridButton} />
        <AppButton
          title="Save as PDF"
          onPress={savePdf}
          loading={savingPdf}
          style={styles.gridButton}
        />
      </View>

      <AppButton title="Share PDF" onPress={sharePdf} variant="secondary" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 28,
  },
  heroCard: {
    gap: 14,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    lineHeight: 30,
  },
  meta: {
    marginTop: 6,
    fontSize: 13,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statPill: {
    flex: 1,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 4,
  },
  statLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  statValue: {
    fontSize: 18,
    fontWeight: '900',
  },
  textCard: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  copyStatus: {
    fontSize: 13,
    fontWeight: '800',
  },
  textBox: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
  },
  extractedText: {
    fontSize: 15,
    lineHeight: 24,
    letterSpacing: 0.1,
  },
  pageCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
  pageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pageTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  pageSource: {
    fontSize: 12,
    fontWeight: '700',
  },
  pageText: {
    fontSize: 14,
    lineHeight: 22,
    letterSpacing: 0.1,
  },
  buttonGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  gridButton: {
    flex: 1,
  },
});