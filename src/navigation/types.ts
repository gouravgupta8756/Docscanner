export type ScanSource = 'camera' | 'import';

export interface ScanPage {
  id: string;
  imageUri: string;
  processedUri: string;
  text: string;
  source: ScanSource;
}

export interface ScanItem {
  id: string;
  title: string;
  createdAt: string;
  imageUri?: string;
  pdfPath?: string;
  text: string;
  source: ScanSource;
  pages?: ScanPage[];
}

export type RootStackParamList = {
  Splash: undefined;
  Home: undefined;
  Scanner: { mode?: ScanSource } | undefined;
  OCRResult: { scan: ScanItem };
  PdfPreview: { scan: ScanItem };
  History: undefined;
  Settings: undefined;
};