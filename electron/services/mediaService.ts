import { execFile, spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { loadSettings } from '../store';
import { MediaProbeResult } from '../../src/types/luma';
import { makeUniqueOutputPath } from './imageService';

let cachedFfmpeg: string | null = null;
let cachedFfprobe: string | null = null;

function findBinaryInPath(binName: string): string | null {
  const envPath = process.env.PATH || '';
  for (const dir of envPath.split(path.delimiter)) {
    if (!dir) continue;
    const full = path.join(dir, binName);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

function searchWinGetFfmpeg(binName: string): string | null {
  const wingetRoot = path.join(os.homedir(), 'AppData', 'Local', 'Microsoft', 'WinGet', 'Packages');
  if (!fs.existsSync(wingetRoot)) return null;
  try {
    const pkgDirs = fs.readdirSync(wingetRoot).filter((d) => d.toLowerCase().includes('ffmpeg'));
    for (const pkg of pkgDirs) {
      const base = path.join(wingetRoot, pkg);
      const stack = [base];
      while (stack.length > 0) {
        const cur = stack.pop()!;
        const entries = fs.readdirSync(cur, { withFileTypes: true });
        for (const e of entries) {
          const full = path.join(cur, e.name);
          if (e.isFile() && e.name.toLowerCase() === binName.toLowerCase()) {
            return full;
          }
          if (e.isDirectory()) stack.push(full);
        }
      }
    }
  } catch {
    // ignore permission errors
  }
  return null;
}

export function resolveFfmpegPaths(): { ffmpegPath: string | null; ffprobePath: string | null } {
  const settings = loadSettings();
  if (settings.ffmpegPath && fs.existsSync(settings.ffmpegPath)) {
    cachedFfmpeg = settings.ffmpegPath;
    const probeCandidate = path.join(path.dirname(settings.ffmpegPath), 'ffprobe.exe');
    if (fs.existsSync(probeCandidate)) cachedFfprobe = probeCandidate;
  }

  if (!cachedFfmpeg || !fs.existsSync(cachedFfmpeg)) {
    cachedFfmpeg = findBinaryInPath('ffmpeg.exe') || searchWinGetFfmpeg('ffmpeg.exe');
  }
  if (!cachedFfprobe || !fs.existsSync(cachedFfprobe)) {
    if (cachedFfmpeg) {
      const sibling = path.join(path.dirname(cachedFfmpeg), 'ffprobe.exe');
      if (fs.existsSync(sibling)) cachedFfprobe = sibling;
    }
    if (!cachedFfprobe) {
      cachedFfprobe = findBinaryInPath('ffprobe.exe') || searchWinGetFfmpeg('ffprobe.exe');
    }
  }

  return { ffmpegPath: cachedFfmpeg, ffprobePath: cachedFfprobe };
}

function requireFfmpeg(): string {
  const { ffmpegPath } = resolveFfmpegPaths();
  if (!ffmpegPath) throw new Error('未找到 ffmpeg.exe，请先安装 FFmpeg 或在设置中指定路径。');
  return ffmpegPath;
}

function requireFfprobe(): string {
  const { ffprobePath } = resolveFfmpegPaths();
  if (!ffprobePath) throw new Error('未找到 ffprobe.exe，请先安装 FFmpeg。');
  return ffprobePath;
}

export function probeMedia(filePath: string): Promise<MediaProbeResult> {
  const ffprobe = requireFfprobe();
  return new Promise((resolve, reject) => {
    execFile(
      ffprobe,
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
      { windowsHide: true },
      (err, stdout) => {
        if (err) return reject(err);
        try {
          const data = JSON.parse(stdout);
          const streams: Array<Record<string, unknown>> = data.streams || [];
          const fmt: Record<string, unknown> = data.format || {};
          const vStream = streams.find((s) => s.codec_type === 'video');
          const aStream = streams.find((s) => s.codec_type === 'audio');
          const stat = fs.statSync(filePath);
          resolve({
            duration: Number(fmt.duration || 0),
            width: Number(vStream?.width || 0),
            height: Number(vStream?.height || 0),
            videoCodec: String(vStream?.codec_name || ''),
            audioCodec: String(aStream?.codec_name || ''),
            bitrate: Number(fmt.bit_rate || 0),
            fileSize: stat.size,
            hasAudio: Boolean(aStream),
            hasVideo: Boolean(vStream),
          });
        } catch (parseErr) {
          reject(parseErr);
        }
      }
    );
  });
}

function parseTimeToSec(str: string): number {
  const m = str.match(/(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

export function runFfmpeg(
  args: string[],
  durationSec?: number,
  onProgress?: (percent: number) => void
): Promise<void> {
  const ffmpeg = requireFfmpeg();
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, ['-y', ...args], { windowsHide: true });
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      const txt = chunk.toString('utf-8');
      stderr += txt;
      if (onProgress && durationSec && durationSec > 0) {
        const match = txt.match(/time=(\d+:\d+:\d+(?:\.\d+)?)/);
        if (match) {
          const cur = parseTimeToSec(match[1]);
          const pct = Math.max(0, Math.min(99, Math.round((cur / durationSec) * 100)));
          onProgress(pct);
        }
      }
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new Error(`ffmpeg exited with code ${code}: ${stderr.slice(-400)}`));
      }
    });
  });
}

export async function convertMedia(
  paths: string[],
  format: string,
  onProgress?: (file: string, percent: number) => void
): Promise<{ outputs: string[] }> {
  const outputs: string[] = [];
  const lower = format.toLowerCase();

  for (const filePath of paths) {
    const probe = await probeMedia(filePath).catch(() => ({ duration: 0 } as MediaProbeResult));
    if (lower === 'gif') {
      const res = await videoToGif(
        filePath,
        { startSec: 0, endSec: Math.min(probe.duration || 8, 12), fps: 12, width: 480 },
        (pct) => onProgress?.(filePath, pct)
      );
      outputs.push(res.output);
      continue;
    }

    const outPath = makeUniqueOutputPath(filePath, '', lower);
    const args = ['-i', filePath];

    if (['mp3', 'm4a', 'wav', 'flac', 'ogg', 'aac'].includes(lower)) {
      args.push('-vn');
      if (lower === 'mp3') args.push('-c:a', 'libmp3lame', '-b:a', '192k');
      else if (lower === 'm4a' || lower === 'aac') args.push('-c:a', 'aac', '-b:a', '192k');
      else if (lower === 'flac') args.push('-c:a', 'flac');
      else if (lower === 'ogg') args.push('-c:a', 'libvorbis', '-q:a', '5');
      else if (lower === 'wav') args.push('-c:a', 'pcm_s16le');
    } else if (lower === 'webm') {
      args.push('-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-c:a', 'libopus');
    } else {
      args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k');
    }
    args.push(outPath);

    await runFfmpeg(args, probe.duration, (pct) => onProgress?.(filePath, pct));
    outputs.push(outPath);
  }

  return { outputs };
}

export async function compressVideo(
  filePath: string,
  opts: { targetSizeMB: number; resolution: string; useHevc: boolean },
  onProgress?: (pct: number) => void
): Promise<{ output: string; sizeBytes: number }> {
  const probe = await probeMedia(filePath);
  const dur = Math.max(1, probe.duration || 10);
  const audioKbps = probe.hasAudio ? 96 : 0;
  const totalKbps = (opts.targetSizeMB * 8192) / dur;
  const videoKbps = Math.max(120, Math.round(totalKbps - audioKbps));
  const outPath = makeUniqueOutputPath(filePath, 'compressed', 'mp4');

  const args = ['-i', filePath];
  if (opts.resolution && opts.resolution !== 'original') {
    const h = Number(opts.resolution);
    if (h > 0) {
      args.push('-vf', `scale=-2:'min(ih,${h})'`);
    }
  }
  args.push(
    '-c:v',
    opts.useHevc ? 'libx265' : 'libx264',
    '-b:v',
    `${videoKbps}k`,
    '-maxrate',
    `${Math.round(videoKbps * 1.4)}k`,
    '-bufsize',
    `${Math.round(videoKbps * 2)}k`,
    '-preset',
    'medium',
    '-pix_fmt',
    'yuv420p'
  );
  if (probe.hasAudio) {
    args.push('-c:a', 'aac', '-b:a', `${audioKbps}k`);
  }
  args.push(outPath);

  await runFfmpeg(args, dur, onProgress);
  const stat = fs.statSync(outPath);
  return { output: outPath, sizeBytes: stat.size };
}

export async function trimMedia(
  filePath: string,
  opts: { startSec: number; endSec: number },
  onProgress?: (pct: number) => void
): Promise<{ output: string }> {
  const probe = await probeMedia(filePath);
  const start = Math.max(0, opts.startSec);
  const duration = Math.max(0.2, opts.endSec - start);
  const outPath = makeUniqueOutputPath(filePath, 'trimmed');

  const args = ['-ss', start.toFixed(3), '-i', filePath, '-t', duration.toFixed(3)];
  if (probe.hasVideo) {
    args.push('-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-pix_fmt', 'yuv420p');
  }
  if (probe.hasAudio) {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.mp3') args.push('-c:a', 'libmp3lame', '-b:a', '192k');
    else if (ext === '.wav') args.push('-c:a', 'pcm_s16le');
    else if (ext === '.flac') args.push('-c:a', 'flac');
    else args.push('-c:a', 'aac', '-b:a', '192k');
  }
  args.push(outPath);

  await runFfmpeg(args, duration, onProgress);
  return { output: outPath };
}

function buildAtempoFilter(speed: number): string {
  // ffmpeg atempo accepts [0.5, 2.0] per stage
  const filters: string[] = [];
  let rem = speed;
  while (rem > 2.0) {
    filters.push('atempo=2.0');
    rem /= 2.0;
  }
  while (rem < 0.5) {
    filters.push('atempo=0.5');
    rem /= 0.5;
  }
  filters.push(`atempo=${rem.toFixed(3)}`);
  return filters.join(',');
}

export async function changeSpeed(
  filePath: string,
  opts: { speed: number; isAudioOnly: boolean },
  onProgress?: (pct: number) => void
): Promise<{ output: string }> {
  const probe = await probeMedia(filePath);
  const speed = Math.max(0.25, Math.min(4.0, opts.speed));
  const tag = `${speed}x`.replace('.', '_');
  const outPath = makeUniqueOutputPath(filePath, tag);
  const args = ['-i', filePath];

  if (opts.isAudioOnly || !probe.hasVideo) {
    args.push('-filter:a', buildAtempoFilter(speed));
  } else {
    const pts = (1 / speed).toFixed(4);
    args.push('-filter:v', `setpts=${pts}*PTS`);
    if (probe.hasAudio) {
      args.push('-filter:a', buildAtempoFilter(speed));
    }
  }
  args.push(outPath);

  await runFfmpeg(args, probe.duration / speed, onProgress);
  return { output: outPath };
}

export async function cropVideo(
  filePath: string,
  opts: { x: number; y: number; width: number; height: number },
  onProgress?: (pct: number) => void
): Promise<{ output: string }> {
  const probe = await probeMedia(filePath);
  // Ensure even dimensions for yuv420p
  const w = Math.max(2, Math.floor(opts.width / 2) * 2);
  const h = Math.max(2, Math.floor(opts.height / 2) * 2);
  const x = Math.max(0, Math.floor(opts.x));
  const y = Math.max(0, Math.floor(opts.y));
  const outPath = makeUniqueOutputPath(filePath, 'cropped');
  await runFfmpeg(
    ['-i', filePath, '-vf', `crop=${w}:${h}:${x}:${y}`, '-c:a', 'copy', outPath],
    probe.duration,
    onProgress
  );
  return { output: outPath };
}

export async function splitMedia(
  filePath: string,
  splitAtSec: number,
  onProgress?: (pct: number) => void
): Promise<{ outputs: string[] }> {
  const probe = await probeMedia(filePath);
  const split = Math.max(0.2, Math.min((probe.duration || 10) - 0.2, splitAtSec));
  const p1 = makeUniqueOutputPath(filePath, 'part1');
  const p2 = makeUniqueOutputPath(filePath, 'part2');

  await runFfmpeg(['-i', filePath, '-t', split.toFixed(3), '-c', 'copy', p1], split, (pct) =>
    onProgress?.(Math.round(pct * 0.5))
  );
  await runFfmpeg(['-ss', split.toFixed(3), '-i', filePath, '-c', 'copy', p2], probe.duration - split, (pct) =>
    onProgress?.(50 + Math.round(pct * 0.5))
  );

  return { outputs: [p1, p2] };
}

export async function joinMedia(
  paths: string[],
  onProgress?: (pct: number) => void
): Promise<{ output: string }> {
  if (paths.length < 2) throw new Error('需要至少 2 个媒体文件才能合并。');
  const listFile = path.join(os.tmpdir(), `luma_concat_${Date.now()}.txt`);
  const listContent = paths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n');
  fs.writeFileSync(listFile, listContent, 'utf-8');
  const outPath = makeUniqueOutputPath(paths[0], 'joined');

  try {
    await runFfmpeg(['-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', outPath], undefined, onProgress);
  } catch {
    // Fallback re-encode when codecs/resolutions differ
    const firstProbe = await probeMedia(paths[0]).catch(() => ({ hasVideo: true } as MediaProbeResult));
    if (firstProbe.hasVideo) {
      await runFfmpeg(
        ['-f', 'concat', '-safe', '0', '-i', listFile, '-c:v', 'libx264', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', outPath],
        undefined,
        onProgress
      );
    } else {
      await runFfmpeg(['-f', 'concat', '-safe', '0', '-i', listFile, outPath], undefined, onProgress);
    }
  } finally {
    if (fs.existsSync(listFile)) fs.unlinkSync(listFile);
  }
  return { output: outPath };
}

export async function videoToGif(
  filePath: string,
  opts: { startSec: number; endSec: number; fps: number; width: number },
  onProgress?: (pct: number) => void
): Promise<{ output: string; sizeBytes: number }> {
  const start = Math.max(0, opts.startSec || 0);
  const duration = Math.max(0.3, (opts.endSec || 5) - start);
  const fps = Math.max(5, Math.min(30, opts.fps || 12));
  const width = Math.max(160, Math.min(1080, opts.width || 480));
  const outPath = makeUniqueOutputPath(filePath, 'clip', 'gif');
  const palettePath = path.join(os.tmpdir(), `luma_palette_${Date.now()}.png`);

  try {
    await runFfmpeg(
      ['-ss', start.toFixed(2), '-t', duration.toFixed(2), '-i', filePath, '-vf', `fps=${fps},scale=${width}:-1:flags=lanczos,palettegen`, palettePath],
      duration,
      (p) => onProgress?.(Math.round(p * 0.4))
    );
    await runFfmpeg(
      [
        '-ss',
        start.toFixed(2),
        '-t',
        duration.toFixed(2),
        '-i',
        filePath,
        '-i',
        palettePath,
        '-lavfi',
        `fps=${fps},scale=${width}:-1:flags=lanczos [x]; [x][1:v] paletteuse`,
        outPath,
      ],
      duration,
      (p) => onProgress?.(40 + Math.round(p * 0.6))
    );
  } finally {
    if (fs.existsSync(palettePath)) fs.unlinkSync(palettePath);
  }

  return { output: outPath, sizeBytes: fs.statSync(outPath).size };
}

export async function extractAudio(filePath: string, format = 'mp3'): Promise<{ output: string }> {
  const outPath = makeUniqueOutputPath(filePath, 'audio', format.toLowerCase());
  const args = ['-i', filePath, '-vn'];
  if (format.toLowerCase() === 'mp3') args.push('-c:a', 'libmp3lame', '-b:a', '192k');
  else if (format.toLowerCase() === 'm4a') args.push('-c:a', 'aac', '-b:a', '192k');
  else args.push('-c:a', 'pcm_s16le');
  args.push(outPath);
  await runFfmpeg(args);
  return { output: outPath };
}

export async function removeAudio(filePath: string): Promise<{ output: string }> {
  const outPath = makeUniqueOutputPath(filePath, 'muted');
  await runFfmpeg(['-i', filePath, '-c:v', 'copy', '-an', outPath]);
  return { output: outPath };
}

export async function saveVideoFrame(filePath: string, timestampSec = 0): Promise<{ output: string }> {
  const outPath = makeUniqueOutputPath(filePath, 'frame', 'png');
  await runFfmpeg(['-ss', Math.max(0, timestampSec).toFixed(2), '-i', filePath, '-frames:v', '1', outPath]);
  return { output: outPath };
}

export async function normalizeAudio(filePath: string): Promise<{ output: string }> {
  const probe = await probeMedia(filePath);
  const outPath = makeUniqueOutputPath(filePath, 'normalized');
  await runFfmpeg(['-i', filePath, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', outPath], probe.duration);
  return { output: outPath };
}
