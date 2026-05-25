import { Buffer } from 'buffer';
import RNFS from 'react-native-fs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

import type { ScanItem, ScanPage } from '../navigation/types';
import { ensureDirectory, normalizeFilePath, sanitizeFileName } from '../utils/file';

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 24;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const CONTENT_HEIGHT = PAGE_HEIGHT - MARGIN * 2;

function inferImageType(path: string) {
  const lowerPath = path.toLowerCase();

  if (lowerPath.endsWith('.png')) {
    return 'png';
  }

  return 'jpg';
}

function wrapParagraph(text: string, maxCharacters = 110) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  words.forEach(word => {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxCharacters && current) {
      lines.push(current);
      current = word;
      return;
    }

    current = next;
  });

  if (current) {
    lines.push(current);
  }

  return lines.length > 0 ? lines : [''];
}

function buildHiddenTextLines(text: string) {
  const normalized = (text || '').replace(/\r\n/g, '\n').replace(/\t/g, '    ').trim();
  if (!normalized) {
    return [''];
  }

  const lines: string[] = [];
  normalized.split('\n').forEach(paragraph => {
    if (!paragraph.trim()) {
      lines.push('');
      return;
    }

    lines.push(...wrapParagraph(paragraph, 115));
  });

  return lines;
}

async function loadEmbeddedImage(pdfDoc: PDFDocument, imagePath: string) {
  const normalizedPath = normalizeFilePath(imagePath);
  const imageBytes = Buffer.from(await RNFS.readFile(normalizedPath, 'base64'), 'base64');
  const imageType = inferImageType(normalizedPath);

  return imageType === 'png'
    ? pdfDoc.embedPng(imageBytes)
    : pdfDoc.embedJpg(imageBytes);
}

function drawInvisibleText(page: any, font: any, text: string, x: number, y: number, width: number, height: number) {
  const fontSize = 5.75;
  const lineHeight = 7.25;
  const lines = buildHiddenTextLines(text);
  let cursorY = y + height - fontSize;

  for (const line of lines) {
    if (cursorY < y) {
      break;
    }

    page.drawText(line, {
      x,
      y: cursorY,
      size: fontSize,
      font,
      color: rgb(0, 0, 0),
      opacity: 0,
      maxWidth: width,
      lineHeight,
    });

    cursorY -= lineHeight;
  }
}

function buildFallbackPages(scan: ScanItem): ScanPage[] {
  return [{
    id: scan.id,
    imageUri: scan.imageUri || '',
    processedUri: scan.imageUri || '',
    text: scan.text || 'No text extracted.',
    source: scan.source,
  }];
}

export async function createPdfFromScan(scan: ScanItem) {
  const folder = `${RNFS.DocumentDirectoryPath}/DocScannerApp`;
  await ensureDirectory(folder);

  const pdfPath = `${folder}/${sanitizeFileName(scan.title || `scan-${scan.id}`)}.pdf`;
  const pages = scan.pages?.length ? scan.pages : buildFallbackPages(scan);

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(scan.title || 'DocScannerApp');
  pdfDoc.setAuthor('DocScannerApp');
  pdfDoc.setCreator('DocScannerApp');
  pdfDoc.setSubject('Searchable document scan');
  pdfDoc.setKeywords(['scan', 'ocr', 'document', 'searchable']);

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  for (let index = 0; index < pages.length; index += 1) {
    const pageData = pages[index];
    const page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

    const imagePath = pageData.processedUri || pageData.imageUri;
    try {
      const image = await loadEmbeddedImage(pdfDoc, imagePath);
      const scale = Math.min(CONTENT_WIDTH / image.width, CONTENT_HEIGHT / image.height);
      const imageWidth = image.width * scale;
      const imageHeight = image.height * scale;
      const imageX = (PAGE_WIDTH - imageWidth) / 2;
      const imageY = (PAGE_HEIGHT - imageHeight) / 2;

      page.drawImage(image, {
        x: imageX,
        y: imageY,
        width: imageWidth,
        height: imageHeight,
      });

      drawInvisibleText(page, font, pageData.text || scan.text || 'No text extracted.', imageX, imageY, imageWidth, imageHeight);
    } catch {
      page.drawText(pageData.text || scan.text || 'No text extracted.', {
        x: MARGIN,
        y: PAGE_HEIGHT - MARGIN - 18,
        size: 11,
        font,
        color: rgb(0, 0, 0),
      });
    }

    page.drawText(scan.title || 'DocScannerApp', {
      x: MARGIN,
      y: PAGE_HEIGHT - MARGIN - 16,
      size: 10,
      font,
      color: rgb(0.15, 0.15, 0.15),
    });

    page.drawText(`Page ${index + 1} of ${pages.length}`, {
      x: PAGE_WIDTH - MARGIN - 96,
      y: MARGIN / 2,
      size: 9,
      font,
      color: rgb(0.35, 0.35, 0.35),
    });
  }

  const pdfBytes = await pdfDoc.save();
  await RNFS.writeFile(pdfPath, Buffer.from(pdfBytes).toString('base64'), 'base64');
  return pdfPath;
}