import type { ScanItem } from '../navigation/types';

export const SAMPLE_HISTORY: ScanItem[] = [
  {
    id: 'sample-1',
    title: 'Invoice - Office Supplies',
    createdAt: new Date(Date.now() - 1000 * 60 * 40).toISOString(),
    imageUri: undefined,
    pdfPath: undefined,
    text: 'Invoice total: 124.50 USD\nVendor: Meridian Supplies\nDue date: 24 May 2026',
    source: 'camera',
  },
  {
    id: 'sample-2',
    title: 'Receipt - Travel Expense',
    createdAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    imageUri: undefined,
    pdfPath: undefined,
    text: 'Train ticket receipt\nAmount paid: 22.90 USD\nReference: T-843-992',
    source: 'import',
  },
];