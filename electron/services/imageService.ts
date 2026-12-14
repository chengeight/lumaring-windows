import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import jsQR from 'jsqr';

export function makeUniqueOutputPath(sourcePath: string, suffix: string, newExt?: string): string {
  const dir = path.dirname(sourcePath);
  const parsed = path.parse(sourcePath);
  const ext = newExt ? (newExt.startsWith('.') ? newExt : `.${newExt}`) : parsed.ext;
  const cleanSuffix = suffix ? `_${suffix}` : '';
  let candidate = path.join(dir, `${parsed.name}${cleanSuffix}${ext}`);
  let counter = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${parsed.name}${cleanSuffix}_${counter}${ext}`);
    counter++;
  }
  return candidate;
}

function normalizeSharpFormat(fmt: string): 'jpeg' | 'png' | 'webp' | 'avif' | 'tiff' {
  const lower = fmt.toLowerCase();
  if (lower === 'jpg' || lower === 'jpeg') return 'jpeg';
  if (lower === 'png') return 'png';
  if (lower === 'webp') return 'webp';
  if (lower === 'avif') return 'avif';
  if (lower === 'tif' || lower === 'tiff') return 'tiff';
  return 'png';
}

export async function getImageInfo(filePath: string) {
  const stat = fs.statSync(filePath);
  const meta = await sharp(filePath).metadata();
  return {
    width: meta.width || 0,
    height: meta.height || 0,
    format: meta.format || path.extname(filePath).replace('.', ''),
    size: stat.size,
    hasAlpha: Boolean(meta.hasAlpha),
    hasExif: Boolean(meta.exif || meta.iptc || meta.xmp),
  };
}

export async function getImagePreviewDataUrl(filePath: string, maxDim = 1200): Promise<string> {
  const buf = await sharp(filePath)
    .rotate()
    .resize(maxDim, maxDim, { fit: 'inside', withoutEnlargement: true })
    .png()
    .toBuffer();
  return `data:image/png;base64,${buf.toString('base64')}`;
}

async function encodeBuffer(
  pipeline: sharp.Sharp,
  format: string,
  quality: number
): Promise<Buffer> {
  const f = format.toLowerCase();
  if (f === 'jpg' || f === 'jpeg') {
    return pipeline.jpeg({ quality, mozjpeg: true }).toBuffer();
  }
  if (f === 'webp') {
    return pipeline.webp({ quality }).toBuffer();
  }
  if (f === 'avif') {
    return pipeline.avif({ quality }).toBuffer();
  }
  if (f === 'tiff' || f === 'tif') {
    return pipeline.tiff({ quality }).toBuffer();
  }
  // PNG uses compressionLevel & palette quantization when quality < 100
  const compressionLevel = 9;
  const palette = quality < 95;
  return pipeline
    .png({ compressionLevel, palette, quality: Math.max(10, Math.min(100, quality)) })
    .toBuffer();
}

export async function convertImages(
  paths: string[],
  format: string,
  quality = 90
): Promise<{ outputs: string[] }> {
  const outputs: string[] = [];
  const lower = format.toLowerCase();

  for (const filePath of paths) {
    if (lower === 'ico') {
      // Write 256x256 PNG wrapped inside a standard single-image ICO container
      const pngBuf = await sharp(filePath)
        .rotate()
        .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();
      const header = Buffer.alloc(22);
      header.writeUInt16LE(0, 0); // reserved
      header.writeUInt16LE(1, 2); // ICO type
      header.writeUInt16LE(1, 4); // 1 image
      header.writeUInt8(0, 6); // 256 width
      header.writeUInt8(0, 7); // 256 height
      header.writeUInt8(0, 8); // color palette
      header.writeUInt8(0, 9); // reserved
      header.writeUInt16LE(1, 10); // planes
      header.writeUInt16LE(32, 12); // bpp
      header.writeUInt32LE(pngBuf.length, 14); // bytes
      header.writeUInt32LE(22, 18); // offset
      const outPath = makeUniqueOutputPath(filePath, '', 'ico');
      fs.writeFileSync(outPath, Buffer.concat([header, pngBuf]));
      outputs.push(outPath);
      continue;
    }

    const outExt = lower === 'jpeg' ? 'jpg' : lower;
    const outPath = makeUniqueOutputPath(filePath, '', outExt);
    const buf = await encodeBuffer(sharp(filePath).rotate(), normalizeSharpFormat(lower), quality);
    fs.writeFileSync(outPath, buf);
    outputs.push(outPath);
  }

  return { outputs };
}

export async function estimateCompressImage(
  filePath: string,
  quality: number,
  format?: string
): Promise<{ originalBytes: number; estimatedBytes: number; width: number; height: number; format: string }> {
  const stat = fs.statSync(filePath);
  const meta = await sharp(filePath).metadata();
  const targetFmt = format || meta.format || 'jpeg';
  const buf = await encodeBuffer(sharp(filePath).rotate(), targetFmt, quality);
  return {
    originalBytes: stat.size,
    estimatedBytes: buf.length,
    width: meta.width || 0,
    height: meta.height || 0,
    format: targetFmt,
  };
}

export async function compressImages(
  paths: string[],
  quality: number,
  targetBytes?: number,
  format?: string
): Promise<{ outputs: string[]; savedBytes: number }> {
  const outputs: string[] = [];
  let savedBytes = 0;

  for (const filePath of paths) {
    const stat = fs.statSync(filePath);
    const meta = await sharp(filePath).metadata();
    const targetFmt = format || meta.format || 'jpeg';
    const outExt = targetFmt === 'jpeg' ? 'jpg' : targetFmt;

    let bestBuf: Buffer;
    if (targetBytes && targetBytes > 0) {
      // Binary search quality 10..95 to hit <= targetBytes
      let lo = 10;
      let hi = 95;
      bestBuf = await encodeBuffer(sharp(filePath).rotate(), targetFmt, lo);
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const candidate = await encodeBuffer(sharp(filePath).rotate(), targetFmt, mid);
        if (candidate.length <= targetBytes) {
          bestBuf = candidate;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
    } else {
      bestBuf = await encodeBuffer(sharp(filePath).rotate(), targetFmt, quality);
    }

    const outPath = makeUniqueOutputPath(filePath, 'compressed', outExt);
    fs.writeFileSync(outPath, bestBuf);
    outputs.push(outPath);
    savedBytes += Math.max(0, stat.size - bestBuf.length);
  }

  return { outputs, savedBytes };
}

export async function resizeImages(
  paths: string[],
  opts: { width?: number; height?: number; percent?: number; fit?: 'inside' | 'cover' | 'fill' }
): Promise<{ outputs: string[] }> {
  const outputs: string[] = [];
  for (const filePath of paths) {
    const meta = await sharp(filePath).metadata();
    let targetW = opts.width;
    let targetH = opts.height;
    if (opts.percent && meta.width && meta.height) {
      targetW = Math.max(1, Math.round((meta.width * opts.percent) / 100));
      targetH = Math.max(1, Math.round((meta.height * opts.percent) / 100));
    }
    const outPath = makeUniqueOutputPath(filePath, 'resized');
    await sharp(filePath)
      .rotate()
      .resize(targetW || null, targetH || null, { fit: opts.fit || 'inside', withoutEnlargement: false })
      .toFile(outPath);
    outputs.push(outPath);
  }
  return { outputs };
}

export async function cropStraightenImage(
  filePath: string,
  opts: {
    angle: number;
    crop?: { left: number; top: number; width: number; height: number };
    rotate90: number;
    flipH: boolean;
    flipV: boolean;
  }
): Promise<{ output: string }> {
  let pipeline = sharp(filePath).rotate();
  if (opts.rotate90) pipeline = pipeline.rotate(opts.rotate90);
  if (opts.flipH) pipeline = pipeline.flop();
  if (opts.flipV) pipeline = pipeline.flip();
  if (Math.abs(opts.angle) > 0.05) {
    pipeline = pipeline.rotate(opts.angle, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
  }

  const intermediate = await pipeline.png().toBuffer();
  let finalPipeline = sharp(intermediate);

  if (opts.crop && opts.crop.width > 0 && opts.crop.height > 0) {
    const meta = await sharp(intermediate).metadata();
    const maxW = meta.width || 1;
    const maxH = meta.height || 1;
    const left = Math.max(0, Math.min(maxW - 1, Math.round(opts.crop.left)));
    const top = Math.max(0, Math.min(maxH - 1, Math.round(opts.crop.top)));
    const width = Math.max(1, Math.min(maxW - left, Math.round(opts.crop.width)));
    const height = Math.max(1, Math.min(maxH - top, Math.round(opts.crop.height)));
    finalPipeline = finalPipeline.extract({ left, top, width, height });
  }

  const ext = path.extname(filePath).toLowerCase() === '.png' ? 'png' : 'png';
  const outPath = makeUniqueOutputPath(filePath, 'cropped', ext);
  await finalPipeline.toFile(outPath);
  return { output: outPath };
}

export async function saveImageDataUrl(
  filePath: string,
  dataUrl: string,
  suffix = 'edited',
  stripMeta = true
): Promise<{ output: string }> {
  const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
  const rawBuf = Buffer.from(base64, 'base64');
  const ext = path.extname(filePath).toLowerCase() === '.jpg' || path.extname(filePath).toLowerCase() === '.jpeg' ? 'jpg' : 'png';
  const outPath = makeUniqueOutputPath(filePath, suffix, ext);
  let pipeline = sharp(rawBuf);
  if (!stripMeta) {
    pipeline = pipeline.keepMetadata();
  }
  if (ext === 'jpg') {
    await pipeline.jpeg({ quality: 92 }).toFile(outPath);
  } else {
    await pipeline.png().toFile(outPath);
  }
  return { output: outPath };
}

export async function stripExifImages(paths: string[]): Promise<{ outputs: string[] }> {
  const outputs: string[] = [];
  for (const filePath of paths) {
    const outPath = makeUniqueOutputPath(filePath, 'safe');
    // Default sharp pipeline strips EXIF/IPTC/XMP/GPS metadata automatically
    await sharp(filePath).rotate().toFile(outPath);
    outputs.push(outPath);
  }
  return { outputs };
}

export async function createCollage(
  paths: string[],
  opts: { columns: number; gap: number; bgColor: string }
): Promise<{ output: string }> {
  if (paths.length === 0) throw new Error('No images provided');
  const cols = Math.max(1, Math.min(6, opts.columns || 2));
  const gap = Math.max(0, opts.gap ?? 16);
  const cellW = 640;
  const cellH = 640;
  const rows = Math.ceil(paths.length / cols);
  const canvasW = cols * cellW + (cols + 1) * gap;
  const canvasH = rows * cellH + (rows + 1) * gap;

  const composites: sharp.OverlayOptions[] = [];
  for (let i = 0; i < paths.length; i++) {
    const buf = await sharp(paths[i])
      .rotate()
      .resize(cellW, cellH, { fit: 'cover' })
      .png()
      .toBuffer();
    const col = i % cols;
    const row = Math.floor(i / cols);
    composites.push({
      input: buf,
      left: gap + col * (cellW + gap),
      top: gap + row * (cellH + gap),
    });
  }

  const outPath = makeUniqueOutputPath(paths[0], 'collage', 'png');
  await sharp({
    create: {
      width: canvasW,
      height: canvasH,
      channels: 4,
      background: opts.bgColor || '#ffffff',
    },
  })
    .composite(composites)
    .png()
    .toFile(outPath);

  return { output: outPath };
}

export async function readQrCode(filePath: string): Promise<{ text: string | null }> {
  const { data, info } = await sharp(filePath)
    .rotate()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const clamped = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);
  const decoded = jsQR(clamped, info.width, info.height);
  return { text: decoded ? decoded.data : null };
}
