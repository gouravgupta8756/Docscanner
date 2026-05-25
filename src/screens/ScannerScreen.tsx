import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useIsFocused } from '@react-navigation/native';
import ImagePicker from 'react-native-image-crop-picker';
import {
  Camera,
  VisionCameraProxy,
  runAtTargetFps,
  useFrameProcessor,
  useCameraDevice,
  useCameraPermission,
} from 'react-native-vision-camera';
import { useRunOnJS } from 'react-native-worklets-core';

import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { useAppSettings } from '../hooks/useAppSettings';
import { useAppTheme } from '../hooks/useAppTheme';
import type { RootStackParamList, ScanItem, ScanPage } from '../navigation/types';
import { processScannedImage, type DocumentAnalysis } from '../services/documentScannerService';
import { extractTextFromImageWithFallbacks } from '../services/ocrService';
import { requestScannerPermissions } from '../utils/permissions';
import { normalizeFilePath, toFileUrl } from '../utils/file';

type Props = NativeStackScreenProps<RootStackParamList, 'Scanner'>;

function buildScanTitle(createdAt: string) {
  return `Scan ${new Date(createdAt).toLocaleDateString()}`;
}

export function ScannerScreen({ navigation, route }: Props) {
  const theme = useAppTheme();
  const { settings, updateSettings } = useAppSettings();
  const { width, height } = useWindowDimensions();
  const cameraRef = useRef<any>(null);
  const autoCaptureLockRef = useRef(false);
  const lastAutoCaptureAtRef = useRef(0);
  const processingRef = useRef(false);
  const device = useCameraDevice('back');
  const isFocused = useIsFocused();
  const { hasPermission, requestPermission } = useCameraPermission();
  const liveDetectionEnabled = false;
  const [documentScannerPlugin, setDocumentScannerPlugin] = useState<any>(null);

  const [cameraPermissionGranted, setCameraPermissionGranted] = useState(
    hasPermission,
  );
  const [processing, setProcessing] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [statusText, setStatusText] = useState('Ready to capture');
  const [pages, setPages] = useState<ScanPage[]>([]);
  const [analysis, setAnalysis] = useState<DocumentAnalysis | null>(null);
  const [torchOn, setTorchOn] = useState(false);

  const isImportMode = route.params?.mode === 'import';

  useEffect(() => {
    processingRef.current = processing;
  }, [processing]);

  useEffect(() => {
    const initPermissions = async () => {
      const granted = await requestScannerPermissions();
      setCameraPermissionGranted(granted || hasPermission);
      if (!hasPermission) {
        await requestPermission();
      }
    };

    void initPermissions();
  }, [hasPermission, requestPermission]);

  useEffect(() => {
    let isCancelled = false;

    const initializePlugin = async () => {
      if (!liveDetectionEnabled) {
        setDocumentScannerPlugin(null);
        return;
      }

      try {
        const plugin = VisionCameraProxy.initFrameProcessorPlugin('documentScanner', {
          enhancementMode: settings.enhancementMode,
          maxFrameDimension: 480,
          minConfidence: settings.detectionConfidence,
        });

        if (!isCancelled) {
          setDocumentScannerPlugin(plugin ?? null);
        }
      } catch {
        if (!isCancelled) {
          setDocumentScannerPlugin(null);
        }
      }
    };

    void initializePlugin();

    return () => {
      isCancelled = true;
    };
  }, [liveDetectionEnabled, settings.detectionConfidence, settings.enhancementMode]);

  const cameraActive = isFocused && cameraPermissionGranted && !isImportMode;
  const previewHeight = Math.max(320, Math.min(560, Math.round(height * 0.48)));
  const actionDirection = width >= 420 ? 'row' : 'column';

  const pushAnalysis = useRunOnJS((next: DocumentAnalysis) => {
    setAnalysis(next);

    if (!next.detected) {
      setStatusText('Find a document inside the guide box');
      return;
    }

    if (next.autoCaptureReady) {
      setStatusText('Document stable. Auto capture ready');
      if (
        settings.autoCapture &&
        cameraActive &&
        !processingRef.current &&
        !autoCaptureLockRef.current &&
        Date.now() - lastAutoCaptureAtRef.current > 1400
      ) {
        autoCaptureLockRef.current = true;
        lastAutoCaptureAtRef.current = Date.now();
        void captureCurrentPage('camera');
      }
      return;
    }

    if (next.brightness < 55) {
      setStatusText('Low light detected, brighten the document');
      return;
    }

    if (next.blurScore < 18) {
      setStatusText('Hold steady, image is still blurry');
      return;
    }

    setStatusText(`Document detected: ${(next.confidence * 100).toFixed(0)}%`);
  }, [cameraActive, settings.autoCapture]);

  const frameProcessor = useFrameProcessor(
    frame => {
      'worklet';

      if (!liveDetectionEnabled || !documentScannerPlugin) {
        return;
      }

      runAtTargetFps(settings.frameProcessorFps, () => {
        const result = documentScannerPlugin.call(frame, {
          enhancementMode: settings.enhancementMode,
          maxFrameDimension: 480,
          minConfidence: settings.detectionConfidence,
        }) as DocumentAnalysis | undefined;

        if (result != null) {
          pushAnalysis(result);
        }
      });
    },
    [documentScannerPlugin, liveDetectionEnabled, pushAnalysis, settings.detectionConfidence, settings.enhancementMode, settings.frameProcessorFps],
  );

  const processSinglePage = useCallback(
    async (imageUri: string, source: ScanPage['source']) => {
      setStatusText('Correcting perspective...');
      const processed = await processScannedImage(imageUri, {
        enhancementMode: settings.enhancementMode,
        maxFrameDimension: 1600,
        minConfidence: settings.detectionConfidence,
      });
      setAnalysis(processed);
      const enhancedUri = processed.processedPath;
      setPreviewUri(enhancedUri);

      if (!processed.detected) {
        setStatusText('Document edges not fully detected, using best available crop');
      } else {
        setStatusText(processed.autoCaptureReady ? 'Captured and stabilized' : 'Document corrected');
      }

      setStatusText('Optimizing OCR...');
      const extractedText = await extractTextFromImageWithFallbacks(enhancedUri, [imageUri]);

      const page: ScanPage = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        imageUri,
        processedUri: enhancedUri,
        text: extractedText || 'No text extracted from this page.',
        source,
      };

      setPages(current => {
        const next = [...current, page];
        setStatusText(`Page ${next.length} ready`);
        return next;
      });

      return page;
    },
    [settings.detectionConfidence, settings.enhancementMode],
  );

  const captureCurrentPage = useCallback(async (source: ScanPage['source']) => {
    if (!cameraRef.current) {
      Alert.alert('Camera unavailable', 'Please wait for the camera to load.');
      autoCaptureLockRef.current = false;
      return;
    }

    try {
      setProcessing(true);
      setStatusText(source === 'camera' ? 'Capturing page...' : 'Auto capturing page...');
      const photo = await cameraRef.current.takePhoto({ flash: torchOn ? 'on' : 'off' });
      const imageUri = toFileUrl(photo.path);
      await processSinglePage(imageUri, source);
    } catch {
      Alert.alert('Capture failed', 'Unable to capture the document.');
    } finally {
      setProcessing(false);
      autoCaptureLockRef.current = false;
    }
  }, [processSinglePage, torchOn]);

  const openImagePicker = useCallback(async () => {
    try {
      setProcessing(true);
      setStatusText('Opening gallery...');
      const image = await ImagePicker.openPicker({
        mediaType: 'photo',
        multiple: true,
        cropping: true,
        freeStyleCropEnabled: true,
        includeBase64: false,
        compressImageQuality: 0.92,
      });

      const selectedImages = Array.isArray(image) ? image : [image];
      for (const item of selectedImages) {
        const nextUri = item.path.startsWith('file://')
          ? item.path
          : toFileUrl(item.path);
        await processSinglePage(nextUri, 'import');
      }

      setStatusText('Import complete');
    } catch (error) {
      if (String(error).toLowerCase().includes('cancel')) {
        return;
      }

      Alert.alert('Import failed', 'Unable to select an image right now.');
    } finally {
      setProcessing(false);
    }
  }, [processSinglePage]);

  useEffect(() => {
    if (isImportMode) {
      void openImagePicker();
    }
  }, [isImportMode, openImagePicker]);

  const handleCapture = useCallback(async () => {
    await captureCurrentPage('camera');
  }, [captureCurrentPage]);

  const finishScan = useCallback(() => {
    if (pages.length === 0) {
      Alert.alert('No pages added', 'Capture or import at least one page first.');
      return;
    }

    const createdAt = new Date().toISOString();
    const title = buildScanTitle(createdAt);
    const combinedText = pages
      .map(page => page.text.trimEnd())
      .filter(Boolean)
      .join('\n\n');

    const scan: ScanItem = {
      id: `${Date.now()}`,
      title,
      createdAt,
      imageUri: pages[0]?.processedUri,
      text: combinedText,
      source: isImportMode ? 'import' : 'camera',
      pages,
    };

    navigation.navigate('OCRResult', { scan });
  }, [isImportMode, navigation, pages]);

  const clearPages = useCallback(() => {
    setPages([]);
    setPreviewUri(null);
    setAnalysis(null);
    setStatusText('Ready to capture');
  }, []);

  const overlayStyle = useMemo(() => {
    if (!analysis?.bounds || analysis.frameWidth <= 0 || analysis.frameHeight <= 0) {
      return null;
    }

    const left = `${(analysis.bounds.left / analysis.frameWidth) * 100}%`;
    const top = `${(analysis.bounds.top / analysis.frameHeight) * 100}%`;
    const widthPercent = `${(analysis.bounds.width / analysis.frameWidth) * 100}%`;
    const heightPercent = `${(analysis.bounds.height / analysis.frameHeight) * 100}%`;

    return {
      left,
      top,
      width: widthPercent,
      height: heightPercent,
      borderColor: analysis.autoCaptureReady ? theme.colors.success : theme.colors.primary,
    } as const;
  }, [analysis, theme.colors.primary, theme.colors.success]);

  const permissionView = useMemo(() => {
    if (cameraPermissionGranted) {
      return null;
    }

    return (
      <AppCard style={styles.permissionCard}>
        <Text style={[styles.permissionTitle, { color: theme.colors.text }]}>
          Camera permission required
        </Text>
        <Text style={[styles.permissionBody, { color: theme.colors.muted }]}>
          Allow camera and media access to scan documents or import images from
          your device.
        </Text>
        <AppButton
          title="Grant Permission"
          onPress={async () => {
            const granted = await requestScannerPermissions();
            setCameraPermissionGranted(granted);
            await requestPermission();
          }}
          style={{ marginTop: 12 }}
        />
      </AppCard>
    );
  }, [cameraPermissionGranted, requestPermission, theme.colors.muted, theme.colors.text]);

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={[styles.container, { padding: 16 }]}>
          <AppCard style={styles.topCard}>
            <Text style={[styles.topTitle, { color: theme.colors.text }]}>
              Real-time Multi-page Scanner
            </Text>
            <Text style={[styles.topSubtitle, { color: theme.colors.muted }]}>
              {statusText}
            </Text>
            <Text style={[styles.pageCount, { color: theme.colors.primary }]}>
              {pages.length} page{pages.length === 1 ? '' : 's'} added
            </Text>
          </AppCard>

          {permissionView}

          {cameraPermissionGranted ? (
            <View style={styles.cameraPanel}>
              <AppCard style={[styles.previewCard, { height: previewHeight, borderRadius: 24 }]}>
                {device ? (
                  <Camera
                    ref={cameraRef}
                    style={styles.camera}
                    device={device}
                    isActive={cameraActive}
                    photo={true}
                    torch={torchOn ? 'on' : 'off'}
                    frameProcessor={cameraActive && liveDetectionEnabled ? frameProcessor : undefined}
                  />
                ) : (
                  <View style={styles.loadingCamera}>
                    <ActivityIndicator color={theme.colors.primary} />
                    <Text style={[styles.loadingText, { color: theme.colors.muted }]}>Loading camera...</Text>
                  </View>
                )}

                {previewUri ? (
                  <Image source={{ uri: previewUri }} style={styles.previewOverlay} />
                ) : null}

                <View style={styles.overlayFrame} />
                {overlayStyle ? <View style={[styles.documentOverlay, overlayStyle]} /> : null}
              </AppCard>

              <AppCard style={styles.analysisCard}>
                <View style={styles.analysisRow}>
                  <Text style={[styles.analysisLabel, { color: theme.colors.muted }]}>Confidence</Text>
                  <Text style={[styles.analysisValue, { color: theme.colors.text }]}>{analysis ? `${Math.round(analysis.confidence * 100)}%` : '--'}</Text>
                </View>
                <View style={styles.analysisRow}>
                  <Text style={[styles.analysisLabel, { color: theme.colors.muted }]}>Blur</Text>
                  <Text style={[styles.analysisValue, { color: theme.colors.text }]}>{analysis ? Math.round(analysis.blurScore) : '--'}</Text>
                </View>
                <View style={styles.analysisRow}>
                  <Text style={[styles.analysisLabel, { color: theme.colors.muted }]}>Light</Text>
                  <Text style={[styles.analysisValue, { color: theme.colors.text }]}>{analysis ? Math.round(analysis.brightness) : '--'}</Text>
                </View>
              </AppCard>

              <View style={[styles.actionRow, { flexDirection: actionDirection }]}>
                <AppButton
                  title={isImportMode ? 'Import Pages' : 'Add Page'}
                  onPress={openImagePicker}
                  variant="secondary"
                  loading={processing && isImportMode}
                  style={actionDirection === 'row' ? styles.flexButton : styles.fullButton}
                />
                <AppButton
                  title={settings.autoCapture ? 'Auto Capture' : 'Capture Page'}
                  onPress={handleCapture}
                  loading={processing && !isImportMode}
                  style={actionDirection === 'row' ? styles.flexButton : styles.fullButton}
                />
              </View>

              <View style={[styles.actionRow, { flexDirection: actionDirection }]}>
                <AppButton
                  title="Finish Scan"
                  onPress={finishScan}
                  disabled={pages.length === 0}
                  style={actionDirection === 'row' ? styles.flexButton : styles.fullButton}
                />
                <AppButton
                  title="Clear Pages"
                  onPress={clearPages}
                  variant="secondary"
                  style={actionDirection === 'row' ? styles.flexButton : styles.fullButton}
                />
              </View>

              <View style={[styles.actionRow, { flexDirection: actionDirection }]}>
                <AppButton
                  title={settings.autoCapture ? 'Auto Mode' : 'Manual Mode'}
                  onPress={() => void updateSettings({ autoCapture: !settings.autoCapture })}
                  variant="secondary"
                  style={actionDirection === 'row' ? styles.flexButton : styles.fullButton}
                />
                <AppButton
                  title={torchOn ? 'Flash Off' : 'Flash On'}
                  onPress={() => setTorchOn(current => !current)}
                  variant="secondary"
                  style={actionDirection === 'row' ? styles.flexButton : styles.fullButton}
                />
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  container: {
    flexGrow: 1,
    padding: 20,
    gap: 16,
  },
  topCard: {
    gap: 8,
  },
  topTitle: {
    fontSize: 22,
    fontWeight: '900',
  },
  topSubtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  pageCount: {
    fontSize: 12,
    fontWeight: '700',
  },
  permissionCard: {
    gap: 8,
  },
  permissionTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  permissionBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  cameraPanel: {
    flex: 1,
    gap: 16,
  },
  analysisCard: {
    gap: 10,
  },
  analysisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  analysisLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  analysisValue: {
    fontSize: 13,
    fontWeight: '900',
  },
  previewCard: {
    padding: 0,
    overflow: 'hidden',
    borderRadius: 28,
  },
  camera: {
    flex: 1,
    minHeight: 320,
  },
  previewOverlay: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.92,
  },
  loadingCamera: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
  },
  overlayFrame: {
    position: 'absolute',
    left: 18,
    right: 18,
    top: 18,
    bottom: 18,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.72)',
    borderStyle: 'dashed',
  },
  documentOverlay: {
    position: 'absolute',
    borderWidth: 3,
    borderRadius: 20,
    backgroundColor: 'rgba(45, 212, 191, 0.05)',
  },
  actionRow: {
    gap: 12,
  },
  flexButton: {
    flex: 1,
  },
  fullButton: {
    width: '100%',
  },
});