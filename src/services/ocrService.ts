import RNFS from 'react-native-fs';
import TextRecognition from '@react-native-ml-kit/text-recognition';
import Tesseract, { PSM } from 'tesseract.js';

import { normalizeFilePath } from '../utils/file';

function inferMimeType(path: string) {
  if (path.toLowerCase().endsWith('.png')) {
    return 'image/png';
  }

  return 'image/jpeg';
}

function normalizeExtractedText(text: string) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, '    ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatMlKitResult(result: any) {
  // Prefer structured blocks/lines when available to preserve layout
  try {
    const blocks = result?.blocks || result?.textBlocks || null;
    if (!blocks || !Array.isArray(blocks) || blocks.length === 0) {
      return normalizeExtractedText(result?.text ?? '');
    }

    // Sort blocks top-to-bottom by bounding box y coordinate
    const sortedBlocks = blocks.slice().sort((a: any, b: any) => {
      const ay = a?.boundingBox?.top ?? a?.frame?.y ?? a?.y ?? 0;
      const by = b?.boundingBox?.top ?? b?.frame?.y ?? b?.y ?? 0;
      return ay - by;
    });

    const linesOut: string[] = [];

    for (const block of sortedBlocks) {
      const lines = block?.lines || block?.elements || block?.text?.split('\n') || [];
      // Sort lines top-to-bottom
      const sortedLines = Array.isArray(lines) ? lines.slice().sort((l: any, r: any) => {
        const ly = l?.boundingBox?.top ?? l?.frame?.y ?? l?.y ?? 0;
        const ry = r?.boundingBox?.top ?? r?.frame?.y ?? r?.y ?? 0;
        return ly - ry;
      }) : [];

      for (const line of sortedLines) {
        if (typeof line === 'string') {
          linesOut.push(line.trim());
          continue;
        }

        // Elements may be words with x coordinates
        const elems = line?.elements || (line?.text ? [{ text: line.text, boundingBox: line.boundingBox }] : []);
        const sortedElems = elems.slice().sort((a: any, b: any) => {
          const ax = a?.boundingBox?.left ?? a?.frame?.x ?? a?.x ?? 0;
          const bx = b?.boundingBox?.left ?? b?.frame?.x ?? b?.x ?? 0;
          return ax - bx;
        });

        const lineText = sortedElems.map((e: any) => (e?.text ?? e?.value ?? '')).join(' ').trimEnd();
        if (lineText) linesOut.push(lineText);
      }

      // blank line between blocks
      linesOut.push('');
    }

    return normalizeExtractedText(linesOut.join('\n'));
  } catch (e) {
    return normalizeExtractedText(result?.text ?? '');
  }
}

function formatTesseractResult(result: any) {
  try {
    const blocks = result?.data?.blocks;
    if (!blocks || !Array.isArray(blocks) || blocks.length === 0) {
      return normalizeExtractedText(result?.data?.text ?? '');
    }

    const sortedBlocks = blocks.slice().sort((a: any, b: any) => (a?.bbox?.y0 ?? 0) - (b?.bbox?.y0 ?? 0));
    const out: string[] = [];
    for (const block of sortedBlocks) {
      const paraLines = (block?.paragraphs || block?.lines || []).slice().sort((l: any, r: any) => (l?.bbox?.y0 ?? 0) - (r?.bbox?.y0 ?? 0));
      for (const pl of paraLines) {
        const words = (pl?.words || pl?.symbols || []).slice().sort((w: any, z: any) => (w?.bbox?.x0 ?? 0) - (z?.bbox?.x0 ?? 0));
        const textLine = words.map((w: any) => w?.text ?? w?.symbol ?? '').join(' ').trimEnd();
        if (textLine) out.push(textLine);
      }
      out.push('');
    }

    return normalizeExtractedText(out.join('\n'));
  } catch (e) {
    return normalizeExtractedText(result?.data?.text ?? '');
  }
}

async function runTesseract(imageUri: string, pageSegMode: PSM) {
  const base64 = await RNFS.readFile(normalizeFilePath(imageUri), 'base64');
  const dataUrl = `data:${inferMimeType(imageUri)};base64,${base64}`;
  const worker = await Tesseract.createWorker('eng', 1, {
    logger: () => undefined,
  });

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: pageSegMode,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    });

    const result = await worker.recognize(dataUrl, {}, { text: true, blocks: true });
    const text = formatTesseractResult(result);
    const confidence = Number(result?.data?.confidence ?? 0);

    return { text, confidence };
  } finally {
    await worker.terminate();
  }
}

export async function extractTextFromImage(imageUri: string) {
  return extractTextFromImageWithFallbacks(imageUri);
}

export async function extractTextFromImageWithFallbacks(
  imageUri: string,
  fallbackUris: string[] = [],
) {
  const path = normalizeFilePath(imageUri);
  const candidates = [path, ...fallbackUris.map(normalizeFilePath), `file://${path}`];
  const mlKitResults: string[] = [];

  for (const candidate of candidates) {
    try {
      const result = await TextRecognition.recognize(candidate);
      const mlKitText = formatMlKitResult(result);
      if (mlKitText) mlKitResults.push(mlKitText);
    } catch {
      // Try the next URI form.
    }
  }

  if (mlKitResults.length > 0) {
    return mlKitResults.sort((left, right) => right.length - left.length)[0];
  }

  const tesseractModes = [
    PSM.AUTO,
    PSM.SINGLE_BLOCK,
    PSM.SINGLE_COLUMN,
    PSM.SPARSE_TEXT,
  ];
  let bestText = '';
  let bestConfidence = -1;

  for (const candidate of candidates) {
    try {
      for (const mode of tesseractModes) {
        const result = await runTesseract(candidate, mode);
        if (result.text && (result.text.length > bestText.length || result.confidence > bestConfidence)) {
          bestText = result.text;
          bestConfidence = result.confidence;
        }
      }
    } catch {
      // Try the next URI form.
    }
  }

  return bestText;
}

export async function readImageBase64(imageUri: string) {
  return RNFS.readFile(normalizeFilePath(imageUri), 'base64');
}