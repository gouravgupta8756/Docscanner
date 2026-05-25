import React from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import RNFS from 'react-native-fs';
import FileViewer from 'react-native-file-viewer';
import ShareSheet from 'react-native-share';

import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { useAppTheme } from '../hooks/useAppTheme';
import { useScanHistory } from '../hooks/useScanHistory';
import type { RootStackParamList } from '../navigation/types';
import { createPdfFromScan } from '../services/pdfService';
import { formatDateTime } from '../utils/date';
import { normalizeFilePath, toFileUrl } from '../utils/file';

type Props = NativeStackScreenProps<RootStackParamList, 'PdfPreview'>;

export function PdfPreviewScreen({ route }: Props) {
  const theme = useAppTheme();
  const { upsertItem } = useScanHistory();
  const scan = route.params.scan;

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

  const openGeneratedPdf = async (pdfPath: string) => {
    const sourcePath = normalizeFilePath(pdfPath);

    try {
      const openPath = await prepareShareablePdf(sourcePath);
      await FileViewer.open(openPath, { showOpenWithDialog: true });
    } catch {
      try {
        await ShareSheet.open({
          url: toFileUrl(sourcePath),
          type: 'application/pdf',
          title: scan.title,
          subject: scan.title,
          filename: `${scan.title}.pdf`,
          useInternalStorage: true,
          failOnCancel: false,
        });
      } catch {
        Alert.alert('Open failed', 'Unable to open the PDF file.');
      }
    }
  };

  const openPdf = async () => {
    if (!scan.pdfPath) {
      try {
        const pdfPath = await createPdfFromScan(scan);
        const updatedScan = { ...scan, pdfPath };
        await upsertItem(updatedScan);
        await openGeneratedPdf(pdfPath);
        return;
      } catch {
        Alert.alert('PDF missing', 'Save the scan as a PDF first.');
        return;
      }
    }

    try {
      await openGeneratedPdf(scan.pdfPath);
    } catch {
      Alert.alert('Open failed', 'Unable to open the PDF file.');
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={styles.content}>
      <AppCard>
        <Text style={[styles.title, { color: theme.colors.text }]}>
          PDF Ready
        </Text>
        <Text style={[styles.meta, { color: theme.colors.muted }]}>
          {scan.title} • {formatDateTime(scan.createdAt)}
        </Text>
      </AppCard>

      <AppCard style={styles.previewCard}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Preview</Text>
        <View style={[styles.pdfPreview, { backgroundColor: theme.colors.surfaceAlt }]}>
          <Text style={[styles.pdfTitle, { color: theme.colors.text }]} numberOfLines={2}>
            {scan.title}
          </Text>
          <Text style={[styles.pdfText, { color: theme.colors.muted }]} numberOfLines={8}>
            {scan.text || 'No extracted text was available for this scan.'}
          </Text>
        </View>
      </AppCard>

      <AppCard>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Saved File</Text>
        <Text style={[styles.path, { color: theme.colors.muted }]} numberOfLines={3}>
          {scan.pdfPath ? toFileUrl(scan.pdfPath) : 'PDF has not been generated yet.'}
        </Text>
      </AppCard>

      {scan.pages?.length ? (
        <AppCard>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Pages</Text>
          <Text style={[styles.path, { color: theme.colors.muted }]}>
            This scan includes {scan.pages.length} captured page{scan.pages.length === 1 ? '' : 's'}.
          </Text>
        </AppCard>
      ) : null}

      <View style={styles.buttonRow}>
        <AppButton
          title="Open PDF"
          onPress={openPdf}
          variant="primary"
          style={styles.flexButton}
        />
        <AppButton
          title="Share PDF"
          onPress={async () => {
            try {
              const pdfPath = scan.pdfPath ?? (await createPdfFromScan(scan));
              const updatedScan = { ...scan, pdfPath };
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
          }}
          variant="secondary"
          style={styles.flexButton}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 20,
    gap: 16,
    paddingBottom: 32,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
  },
  meta: {
    marginTop: 6,
    fontSize: 13,
  },
  previewCard: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  pdfPreview: {
    minHeight: 260,
    borderRadius: 20,
    padding: 18,
    justifyContent: 'space-between',
  },
  pdfTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  pdfText: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 20,
  },
  path: {
    marginTop: 10,
    fontSize: 13,
    lineHeight: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  flexButton: {
    flex: 1,
  },
});