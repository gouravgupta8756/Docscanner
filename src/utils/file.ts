import RNFS from 'react-native-fs';

export async function ensureDirectory(path: string) {
  const exists = await RNFS.exists(path);
  if (!exists) {
    await RNFS.mkdir(path);
  }
}

export function normalizeFilePath(path: string) {
  if (path.startsWith('file://')) {
    return path.replace('file://', '');
  }
  return path;
}

export function toFileUrl(path: string) {
  if (path.startsWith('file://')) {
    return path;
  }
  return `file://${path}`;
}

export function sanitizeFileName(name: string) {
  return name
    .replace(/[^a-z0-9-_]+/gi, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}