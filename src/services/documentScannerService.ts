import { NativeModules } from 'react-native';

import { normalizeFilePath, toFileUrl } from '../utils/file';

export type EnhancementMode = 'original' | 'grayscale' | 'bw' | 'magic-color' | 'high-contrast';

export interface DocumentBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface DocumentPoint {
  x: number;
  y: number;
}

export interface DocumentAnalysis {
  detected: boolean;
  confidence: number;
  blurScore: number;
  brightness: number;
  stability: number;
  locked: boolean;
  autoCaptureReady: boolean;
  frameWidth: number;
  frameHeight: number;
  bounds?: DocumentBounds;
  points?: DocumentPoint[];
}

export interface ProcessScannedImageOptions {
  enhancementMode?: EnhancementMode;
  maxFrameDimension?: number;
  minConfidence?: number;
}

export interface ProcessScannedImageResult extends DocumentAnalysis {
  processedPath: string;
  width: number;
  height: number;
}

type DocumentScannerNativeModule = {
  processDocumentImage(
    imagePath: string,
    options?: {
      enhancementMode?: EnhancementMode;
      maxFrameDimension?: number;
      minConfidence?: number;
    },
  ): Promise<ProcessScannedImageResult>;
};

const nativeModule = NativeModules.DocumentScannerModule as DocumentScannerNativeModule | undefined;

export function isDocumentScannerNativeAvailable() {
  return nativeModule != null;
}

export async function processScannedImage(
  imageUri: string,
  options: ProcessScannedImageOptions = {},
) {
  const normalizedPath = normalizeFilePath(imageUri);
  const moduleOptions = {
    enhancementMode: options.enhancementMode ?? 'high-contrast',
    maxFrameDimension: options.maxFrameDimension ?? 1600,
    minConfidence: options.minConfidence ?? 0.54,
  };

  if (!nativeModule) {
    return {
      processedPath: toFileUrl(normalizedPath),
      detected: false,
      confidence: 0,
      blurScore: 0,
      brightness: 0,
      stability: 0,
      locked: false,
      autoCaptureReady: false,
      frameWidth: 0,
      frameHeight: 0,
      width: 0,
      height: 0,
    } satisfies ProcessScannedImageResult;
  }

  return nativeModule.processDocumentImage(normalizedPath, moduleOptions);
}
