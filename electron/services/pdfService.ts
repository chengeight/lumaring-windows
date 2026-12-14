import fs from 'fs';
import { PDFDocument, StandardFonts, degrees, rgb } from '@cantoo/pdf-lib';
import { makeUniqueOutputPath } from './imageService';

export async function getPdfInfo(filePath: string) {
  const bytes = fs.readFileSync(filePath);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return {
    pageCount: doc.getPageCount(),
    size: bytes.length,
    title: doc.getTitle() || '',
  };
}

export async function mergePdfs(paths: string[]): Promise<{ output: string }> {
  if (paths.length === 0) throw new Error('No PDFs provided');
  const merged = await PDFDocument.create();
  for (const p of paths) {
    const bytes = fs.readFileSync(p);
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const page of copied) merged.addPage(page);
  }
  const outPath = makeUniqueOutputPath(paths[0], 'merged', 'pdf');
  const outBytes = await merged.save({ useObjectStreams: true });
  fs.writeFileSync(outPath, outBytes);
  return { output: outPath };
}

function parsePageRanges(ranges: string, pageCount: number): number[][] {
  const trimmed = ranges.trim().toLowerCase();
  if (!trimmed || trimmed === 'all') {
    return Array.from({ length: pageCount }, (_, i) => [i]);
  }
  const groups: number[][] = [];
  for (const chunk of trimmed.split(',')) {
    const part = chunk.trim();
    if (!part) continue;
    if (part.includes('-')) {
      const [aStr, bStr] = part.split('-');
      const a = Math.max(1, Math.min(pageCount, parseInt(aStr, 10) || 1));
      const b = Math.max(1, Math.min(pageCount, parseInt(bStr, 10) || pageCount));
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const arr: number[] = [];
      for (let i = lo; i <= hi; i++) arr.push(i - 1);
      groups.push(arr);
    } else {
      const n = parseInt(part, 10);
      if (n >= 1 && n <= pageCount) groups.push([n - 1]);
    }
  }
  return groups;
}

export async function splitPdf(filePath: string, ranges: string): Promise<{ outputs: string[] }> {
  const bytes = fs.readFileSync(filePath);
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const groups = parsePageRanges(ranges, src.getPageCount());
  if (groups.length === 0) throw new Error('页码范围无效。');

  const outputs: string[] = [];
  for (let i = 0; i < groups.length; i++) {
    const outDoc = await PDFDocument.create();
    const copied = await outDoc.copyPages(src, groups[i]);
    for (const p of copied) outDoc.addPage(p);
    const outPath = makeUniqueOutputPath(filePath, `part${i + 1}`, 'pdf');
    fs.writeFileSync(outPath, await outDoc.save({ useObjectStreams: true }));
    outputs.push(outPath);
  }
  return { outputs };
}

export async function organizePdf(
  filePath: string,
  pages: Array<{ index: number; rotation: number }>
): Promise<{ output: string }> {
  if (pages.length === 0) throw new Error('至少需要保留一页。');
  const bytes = fs.readFileSync(filePath);
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();

  for (const item of pages) {
    const [copied] = await outDoc.copyPages(src, [item.index]);
    const currentRot = copied.getRotation().angle;
    copied.setRotation(degrees((currentRot + item.rotation) % 360));
    outDoc.addPage(copied);
  }

  const outPath = makeUniqueOutputPath(filePath, 'organized', 'pdf');
  fs.writeFileSync(outPath, await outDoc.save({ useObjectStreams: true }));
  return { output: outPath };
}

function hexToRgb(hex?: string) {
  const clean = (hex || '#131316').replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255 || 0;
  const g = parseInt(clean.slice(2, 4), 16) / 255 || 0;
  const b = parseInt(clean.slice(4, 6), 16) / 255 || 0;
  return rgb(r, g, b);
}

export async function signAndFillPdf(
  filePath: string,
  overlays: Array<{
    pageIndex: number;
    type: 'signature' | 'text' | 'check';
    xPct: number;
    yPct: number;
    widthPct: number;
    heightPct: number;
    dataUrl?: string;
    text?: string;
    fontSize?: number;
    color?: string;
  }>
): Promise<{ output: string }> {
  const bytes = fs.readFileSync(filePath);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pdfPages = doc.getPages();

  for (const ov of overlays) {
    const page = pdfPages[ov.pageIndex];
    if (!page) continue;
    const { width: pageW, height: pageH } = page.getSize();
    const x = ov.xPct * pageW;
    const w = ov.widthPct * pageW;
    const h = ov.heightPct * pageH;
    // PDF y=0 is bottom-left
    const y = pageH - ov.yPct * pageH - h;

    if (ov.type === 'signature' && ov.dataUrl) {
      const base64 = ov.dataUrl.replace(/^data:image\/\w+;base64,/, '');
      const img = await doc.embedPng(Buffer.from(base64, 'base64'));
      page.drawImage(img, { x, y, width: w, height: h });
    } else if (ov.type === 'check') {
      const color = hexToRgb(ov.color || '#131316');
      page.drawLine({
        start: { x: x + w * 0.15, y: y + h * 0.45 },
        end: { x: x + w * 0.42, y: y + h * 0.18 },
        thickness: 2.4,
        color,
      });
      page.drawLine({
        start: { x: x + w * 0.42, y: y + h * 0.18 },
        end: { x: x + w * 0.88, y: y + h * 0.82 },
        thickness: 2.4,
        color,
      });
    } else if (ov.type === 'text' && ov.text) {
      const size = ov.fontSize || 14;
      page.drawText(ov.text, {
        x,
        y: y + h * 0.25,
        size,
        font,
        color: hexToRgb(ov.color),
      });
    }
  }

  const outPath = makeUniqueOutputPath(filePath, 'signed', 'pdf');
  fs.writeFileSync(outPath, await doc.save({ useObjectStreams: true }));
  return { output: outPath };
}

export async function protectPdf(
  filePath: string,
  userPassword: string,
  ownerPassword?: string
): Promise<{ output: string }> {
  const bytes = fs.readFileSync(filePath);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  await doc.encrypt({
    userPassword,
    ownerPassword: ownerPassword || userPassword,
    permissions: {
      printing: 'highResolution',
      modifying: false,
      copying: false,
      annotating: true,
      fillingForms: true,
      contentAccessibility: true,
      documentAssembly: false,
    },
  });
  const outPath = makeUniqueOutputPath(filePath, 'protected', 'pdf');
  fs.writeFileSync(outPath, await doc.save({ useObjectStreams: false }));
  return { output: outPath };
}

export async function addPageNumbers(
  filePath: string,
  position: 'bottom-center' | 'bottom-right' | 'top-right' = 'bottom-center',
  startAt = 1
): Promise<{ output: string }> {
  const bytes = fs.readFileSync(filePath);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;

  pages.forEach((page, i) => {
    const { width, height } = page.getSize();
    const label = `${i + startAt} / ${total + startAt - 1}`;
    const size = 10;
    const textW = font.widthOfTextAtSize(label, size);
    let x = (width - textW) / 2;
    let y = 22;
    if (position === 'bottom-right') {
      x = width - textW - 28;
      y = 22;
    } else if (position === 'top-right') {
      x = width - textW - 28;
      y = height - 28;
    }
    page.drawText(label, { x, y, size, font, color: rgb(0.35, 0.35, 0.4) });
  });

  const outPath = makeUniqueOutputPath(filePath, 'numbered', 'pdf');
  fs.writeFileSync(outPath, await doc.save({ useObjectStreams: true }));
  return { output: outPath };
}

export async function compressPdf(filePath: string): Promise<{ output: string; originalBytes: number; newBytes: number }> {
  const bytes = fs.readFileSync(filePath);
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const clean = await PDFDocument.create();
  const copied = await clean.copyPages(src, src.getPageIndices());
  for (const p of copied) clean.addPage(p);
  const outBytes = await clean.save({ useObjectStreams: true, addDefaultPage: false });
  const outPath = makeUniqueOutputPath(filePath, 'compressed', 'pdf');
  fs.writeFileSync(outPath, outBytes);
  return { output: outPath, originalBytes: bytes.length, newBytes: outBytes.length };
}

export async function imagesToPdf(imagePaths: string[]): Promise<{ output: string }> {
  if (imagePaths.length === 0) throw new Error('No images provided');
  const sharp = (await import('sharp')).default;
  const doc = await PDFDocument.create();

  for (const imgPath of imagePaths) {
    const pngBuf = await sharp(imgPath).rotate().png().toBuffer();
    const embedded = await doc.embedPng(pngBuf);
    const page = doc.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
  }

  const outPath = makeUniqueOutputPath(imagePaths[0], 'combined', 'pdf');
  fs.writeFileSync(outPath, await doc.save({ useObjectStreams: true }));
  return { output: outPath };
}
