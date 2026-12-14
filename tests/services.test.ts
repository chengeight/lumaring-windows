import assert from 'assert';
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import { PDFDocument } from '@cantoo/pdf-lib';

import { detectFilesCategory } from '../electron/services/fileDetector';
import * as imageService from '../electron/services/imageService';
import * as mediaService from '../electron/services/mediaService';
import * as pdfService from '../electron/services/pdfService';
import * as filesService from '../electron/services/filesService';

const tmpDir = fs.mkdtempSync(path.join(process.cwd(), '.tmp-test-'));
process.env.LUMA_USER_DATA = tmpDir;

async function testFileDetector() {
  const img = path.join(tmpDir, 'photo.png');
  const vid = path.join(tmpDir, 'clip.mp4');
  const aud = path.join(tmpDir, 'song.mp3');
  const pdf = path.join(tmpDir, 'doc.pdf');
  const txt = path.join(tmpDir, 'notes.txt');
  const exe = path.join(tmpDir, 'setup.exe');
  const subDir = path.join(tmpDir, 'folder');
  fs.mkdirSync(subDir);
  for (const p of [img, vid, aud, pdf, txt, exe]) fs.writeFileSync(p, 'test');

  assert.strictEqual(detectFilesCategory([img]).category, 'images');
  assert.strictEqual(detectFilesCategory([vid]).category, 'video');
  assert.strictEqual(detectFilesCategory([aud]).category, 'audio');
  assert.strictEqual(detectFilesCategory([pdf]).category, 'pdf');
  assert.strictEqual(detectFilesCategory([txt]).category, 'files');
  assert.strictEqual(detectFilesCategory([exe]).category, 'files');
  assert.strictEqual(detectFilesCategory([exe]).files[0].isApp, true);
  assert.strictEqual(detectFilesCategory([subDir]).files[0].isDirectory, true);
  assert.strictEqual(detectFilesCategory([]).category, 'starter');
  console.log('✓ fileDetector passed');
}

async function testImageService() {
  const pngPath = path.join(tmpDir, 'sample.png');
  await sharp({
    create: { width: 200, height: 150, channels: 4, background: { r: 184, g: 242, b: 92, alpha: 1 } },
  })
    .png()
    .toFile(pngPath);

  const info = await imageService.getImageInfo(pngPath);
  assert.strictEqual(info.width, 200);
  assert.strictEqual(info.height, 150);

  const conv = await imageService.convertImages([pngPath], 'webp', 85);
  assert.strictEqual(conv.outputs.length, 1);
  assert.ok(fs.existsSync(conv.outputs[0]));

  const est = await imageService.estimateCompressImage(pngPath, 60, 'jpeg');
  assert.ok(est.estimatedBytes > 0);

  const comp = await imageService.compressImages([pngPath], 70, undefined, 'jpeg');
  assert.ok(fs.existsSync(comp.outputs[0]));

  const resz = await imageService.resizeImages([pngPath], { width: 100 });
  const rInfo = await imageService.getImageInfo(resz.outputs[0]);
  assert.strictEqual(rInfo.width, 100);

  const cropped = await imageService.cropStraightenImage(pngPath, {
    angle: 5,
    rotate90: 90,
    flipH: false,
    flipV: false,
    crop: { left: 10, top: 10, width: 80, height: 80 },
  });
  assert.ok(fs.existsSync(cropped.output));

  const collage = await imageService.createCollage([pngPath, conv.outputs[0]], {
    columns: 2,
    gap: 10,
    bgColor: '#ffffff',
  });
  assert.ok(fs.existsSync(collage.output));

  const safe = await imageService.stripExifImages([pngPath]);
  assert.ok(fs.existsSync(safe.outputs[0]));
  console.log('✓ imageService passed');
}

async function testMediaService() {
  const { ffmpegPath, ffprobePath } = mediaService.resolveFfmpegPaths();
  assert.ok(ffmpegPath && fs.existsSync(ffmpegPath), 'ffmpeg.exe must be found');
  assert.ok(ffprobePath && fs.existsSync(ffprobePath), 'ffprobe.exe must be found');

  const vidPath = path.join(tmpDir, 'test_video.mp4');
  // Generate 2-second 320x240 video + sine audio using ffmpeg
  await mediaService.runFfmpeg([
    '-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', vidPath,
  ]);

  const probe = await mediaService.probeMedia(vidPath);
  assert.strictEqual(probe.width, 320);
  assert.strictEqual(probe.height, 240);
  assert.ok(probe.duration >= 1.8 && probe.duration <= 2.3);
  assert.strictEqual(probe.hasAudio, true);

  const gif = await mediaService.videoToGif(vidPath, { startSec: 0, endSec: 1.5, fps: 10, width: 240 });
  assert.ok(fs.existsSync(gif.output) && gif.sizeBytes > 100);

  const mp3 = await mediaService.extractAudio(vidPath, 'mp3');
  assert.ok(fs.existsSync(mp3.output));

  const trimmed = await mediaService.trimMedia(vidPath, { startSec: 0.2, endSec: 1.2 });
  assert.ok(fs.existsSync(trimmed.output));

  const sped = await mediaService.changeSpeed(mp3.output, { speed: 1.5, isAudioOnly: true });
  assert.ok(fs.existsSync(sped.output));

  const compVid = await mediaService.compressVideo(vidPath, { targetSizeMB: 1, resolution: 'original', useHevc: false });
  assert.ok(fs.existsSync(compVid.output));

  console.log('✓ mediaService passed');
}

async function testPdfService() {
  const pdf1 = path.join(tmpDir, 'a.pdf');
  const pdf2 = path.join(tmpDir, 'b.pdf');
  for (const [idx, out] of [[1, pdf1], [2, pdf2]] as const) {
    const doc = await PDFDocument.create();
    const p1 = doc.addPage([400, 500]);
    p1.drawText(`Page A-${idx}`);
    const p2 = doc.addPage([400, 500]);
    p2.drawText(`Page B-${idx}`);
    fs.writeFileSync(out, await doc.save());
  }

  const info = await pdfService.getPdfInfo(pdf1);
  assert.strictEqual(info.pageCount, 2);

  const merged = await pdfService.mergePdfs([pdf1, pdf2]);
  const mergedInfo = await pdfService.getPdfInfo(merged.output);
  assert.strictEqual(mergedInfo.pageCount, 4);

  const split = await pdfService.splitPdf(merged.output, '1-2, 3');
  assert.strictEqual(split.outputs.length, 2);

  const org = await pdfService.organizePdf(merged.output, [
    { index: 3, rotation: 90 },
    { index: 0, rotation: 0 },
  ]);
  assert.strictEqual((await pdfService.getPdfInfo(org.output)).pageCount, 2);

  const numbered = await pdfService.addPageNumbers(org.output, 'bottom-center', 1);
  assert.ok(fs.existsSync(numbered.output));

  const protectedPdf = await pdfService.protectPdf(org.output, 'secret123');
  assert.ok(fs.existsSync(protectedPdf.output));

  const pngPath = path.join(tmpDir, 'sample.png');
  const fromImg = await pdfService.imagesToPdf([pngPath]);
  assert.strictEqual((await pdfService.getPdfInfo(fromImg.output)).pageCount, 1);

  console.log('✓ pdfService passed');
}

async function testFilesService() {
  const f1 = path.join(tmpDir, 'hello.txt');
  fs.writeFileSync(f1, 'hello lumaring');

  // getFileInfo + SHA-256
  const info = await filesService.getFileInfo(f1);
  assert.strictEqual(info.name, 'hello.txt');
  assert.strictEqual(info.sha256.length, 64);

  // zipFiles + unzipFile
  const zipped = await filesService.zipFiles([f1]);
  assert.ok(fs.existsSync(zipped.output));
  const unzipped = await filesService.unzipFile(zipped.output);
  assert.strictEqual(fs.readFileSync(path.join(unzipped.outputDir, 'hello.txt'), 'utf-8'), 'hello lumaring');

  // moveFiles + undoAction
  const moveDest = path.join(tmpDir, 'move_target');
  const moved = await filesService.moveFiles([f1], moveDest);
  assert.strictEqual(moved.moved, 1);
  assert.ok(!fs.existsSync(f1));
  assert.ok(fs.existsSync(path.join(moveDest, 'hello.txt')));
  const undoneMove = await filesService.undoAction(moved.undoId);
  assert.strictEqual(undoneMove.ok, true);
  assert.ok(fs.existsSync(f1));

  // previewOrganizeFolder + applyOrganizeFolder + undoAction
  const orgDir = path.join(tmpDir, 'messy_downloads');
  fs.mkdirSync(orgDir);
  const orgImg = path.join(orgDir, 'pic.png');
  const orgDoc = path.join(orgDir, 'spec.md');
  fs.writeFileSync(orgImg, 'img');
  fs.writeFileSync(orgDoc, '# doc');

  const preview = filesService.previewOrganizeFolder(orgDir);
  assert.strictEqual(preview.items.length, 2);
  const applied = filesService.applyOrganizeFolder(orgDir);
  assert.strictEqual(applied.moved, 2);
  assert.ok(fs.existsSync(path.join(orgDir, 'Images', 'pic.png')));
  assert.ok(fs.existsSync(path.join(orgDir, 'Documents', 'spec.md')));
  const undoneOrg = await filesService.undoAction(applied.undoId);
  assert.strictEqual(undoneOrg.ok, true);
  assert.ok(fs.existsSync(orgImg));
  assert.ok(fs.existsSync(orgDoc));

  console.log('✓ filesService (zip/unzip, move+undo, organize+undo, sha256) passed');
}

async function testNativeHelperSmoke() {
  const exe = path.resolve('native/LumaRingHelper.exe');
  assert.ok(fs.existsSync(exe), 'LumaRingHelper.exe must exist');

  await new Promise<void>((resolve, reject) => {
    const child = spawn(exe, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    let buf = '';
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('LumaRingHelper.exe smoke test timed out'));
    }, 5000);

    child.stdout.setEncoding('utf-8');
    child.stdout.on('data', (chunk: string) => {
      buf += chunk;
      for (const line of buf.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const msg = JSON.parse(trimmed);
          if (msg.event === 'ready') {
            child.stdin.write(JSON.stringify({ id: 't1', type: 'get_dark_mode' }) + '\n');
          } else if (msg.id === 't1') {
            assert.strictEqual(typeof msg.isDark, 'boolean');
            clearTimeout(timeout);
            child.stdin.write(JSON.stringify({ id: 'q1', type: 'quit' }) + '\n');
            resolve();
          }
        } catch { }
      }
    });
    child.on('error', reject);
  });

  console.log('✓ LumaRingHelper.exe smoke test passed');
}

async function main() {
  try {
    await testFileDetector();
    await testImageService();
    await testMediaService();
    await testPdfService();
    await testFilesService();
    await testNativeHelperSmoke();
    console.log('\nALL TESTS PASSED');
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch { }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
