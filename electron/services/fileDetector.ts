import fs from 'fs';
import path from 'path';
import { FileContextInfo, RingCategory } from '../../src/types/luma';

const IMAGE_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.heic', '.heif', '.avif',
  '.gif', '.bmp', '.tiff', '.tif', '.ico', '.svg',
]);

const VIDEO_EXTS = new Set([
  '.mp4', '.mov', '.mkv', '.avi', '.webm', '.m4v', '.flv', '.wmv', '.ts', '.mts',
]);

const AUDIO_EXTS = new Set([
  '.mp3', '.m4a', '.wav', '.flac', '.aac', '.ogg', '.opus', '.wma', '.aiff', '.aif',
]);

const PDF_EXTS = new Set(['.pdf']);

const APP_EXTS = new Set(['.exe', '.lnk', '.msi', '.appx', '.msix']);

export function inspectFile(filePath: string): FileContextInfo | null {
  try {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const stat = fs.statSync(filePath);
    const isDirectory = stat.isDirectory();
    const ext = isDirectory ? '' : path.extname(filePath).toLowerCase();
    return {
      path: filePath,
      name: path.basename(filePath),
      size: isDirectory ? 0 : stat.size,
      ext,
      isDirectory,
      isApp: !isDirectory && APP_EXTS.has(ext),
    };
  } catch {
    return null;
  }
}

export function detectFilesCategory(paths: string[]): { category: RingCategory; files: FileContextInfo[] } {
  const files = paths
    .map(inspectFile)
    .filter((f): f is FileContextInfo => f !== null);

  if (files.length === 0) {
    return { category: 'starter', files: [] };
  }

  if (files.some((f) => f.isDirectory)) {
    return { category: 'files', files };
  }

  const categories = files.map((f): RingCategory => {
    if (IMAGE_EXTS.has(f.ext)) return 'images';
    if (VIDEO_EXTS.has(f.ext)) return 'video';
    if (AUDIO_EXTS.has(f.ext)) return 'audio';
    if (PDF_EXTS.has(f.ext)) return 'pdf';
    return 'files';
  });

  const first = categories[0];
  if (categories.every((c) => c === first)) {
    return { category: first, files };
  }

  // Mixed media types fallback to general files ring
  return { category: 'files', files };
}
