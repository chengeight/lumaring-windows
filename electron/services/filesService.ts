import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import http from 'http';
import os from 'os';
import { execFile, spawn } from 'child_process';
import AdmZip from 'adm-zip';
import { BrowserWindow, shell } from 'electron';
import { AppLeftoverItem, InstalledAppInfo, OrganizePlanItem, OrganizePreview } from '../../src/types/luma';
import { makeUniqueOutputPath } from './imageService';

interface UndoEntry {
  id: string;
  kind: 'move' | 'copy' | 'organize';
  label: string;
  moves?: Array<{ from: string; to: string }>;
  copiedPaths?: string[];
  createdDirs?: string[];
  createdAt: number;
}

const undoStack = new Map<string, UndoEntry>();

function newUndoId(): string {
  return `undo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function uniqueDestPath(destDir: string, fileName: string): string {
  let candidate = path.join(destDir, fileName);
  if (!fs.existsSync(candidate)) return candidate;
  const parsed = path.parse(fileName);
  let i = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(destDir, `${parsed.name} (${i})${parsed.ext}`);
    i++;
  }
  return candidate;
}

function movePathSafe(src: string, dest: string) {
  try {
    fs.renameSync(src, dest);
  } catch {
    // Cross-volume fallback
    fs.cpSync(src, dest, { recursive: true });
    fs.rmSync(src, { recursive: true, force: true });
  }
}

export async function moveFiles(paths: string[], destDir: string): Promise<{ moved: number; undoId: string }> {
  fs.mkdirSync(destDir, { recursive: true });
  const moves: Array<{ from: string; to: string }> = [];
  for (const src of paths) {
    if (!fs.existsSync(src)) continue;
    const dest = uniqueDestPath(destDir, path.basename(src));
    movePathSafe(src, dest);
    moves.push({ from: src, to: dest });
  }
  const undoId = newUndoId();
  undoStack.set(undoId, {
    id: undoId,
    kind: 'move',
    label: `Moved ${moves.length} item(s)`,
    moves,
    createdAt: Date.now(),
  });
  return { moved: moves.length, undoId };
}

export async function copyFiles(paths: string[], destDir: string): Promise<{ copied: number; undoId: string }> {
  fs.mkdirSync(destDir, { recursive: true });
  const copiedPaths: string[] = [];
  for (const src of paths) {
    if (!fs.existsSync(src)) continue;
    const dest = uniqueDestPath(destDir, path.basename(src));
    fs.cpSync(src, dest, { recursive: true });
    copiedPaths.push(dest);
  }
  const undoId = newUndoId();
  undoStack.set(undoId, {
    id: undoId,
    kind: 'copy',
    label: `Copied ${copiedPaths.length} item(s)`,
    copiedPaths,
    createdAt: Date.now(),
  });
  return { copied: copiedPaths.length, undoId };
}

export async function undoAction(undoId: string): Promise<{ ok: boolean; message: string }> {
  const entry = undoStack.get(undoId);
  if (!entry) {
    return { ok: false, message: '撤销记录已过期或不存在。' };
  }
  undoStack.delete(undoId);

  if (entry.kind === 'copy' && entry.copiedPaths) {
    for (const p of entry.copiedPaths) {
      if (fs.existsSync(p)) {
        if (shell && typeof shell.trashItem === 'function') {
          await shell.trashItem(p).catch(() => fs.rmSync(p, { recursive: true, force: true }));
        } else {
          fs.rmSync(p, { recursive: true, force: true });
        }
      }
    }
    return { ok: true, message: `已撤销复制 (${entry.copiedPaths.length} 项移至回收站)` };
  }

  if ((entry.kind === 'move' || entry.kind === 'organize') && entry.moves) {
    let restored = 0;
    for (const m of [...entry.moves].reverse()) {
      if (fs.existsSync(m.to)) {
        fs.mkdirSync(path.dirname(m.from), { recursive: true });
        movePathSafe(m.to, m.from);
        restored++;
      }
    }
    if (entry.createdDirs) {
      for (const dir of entry.createdDirs) {
        try {
          if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) {
            fs.rmdirSync(dir);
          }
        } catch {
          // ignore non-empty dir
        }
      }
    }
    return { ok: true, message: `已撤销并还原 ${restored} 项到原位置` };
  }

  return { ok: false, message: '不支持的撤销操作。' };
}

export async function zipFiles(paths: string[]): Promise<{ output: string }> {
  if (paths.length === 0) throw new Error('No files selected');
  const zip = new AdmZip();
  for (const p of paths) {
    if (!fs.existsSync(p)) continue;
    const stat = fs.statSync(p);
    if (stat.isDirectory()) {
      zip.addLocalFolder(p, path.basename(p));
    } else {
      zip.addLocalFile(p);
    }
  }
  const baseName = paths.length === 1 ? path.parse(paths[0]).name : 'Archive';
  const outPath = makeUniqueOutputPath(path.join(path.dirname(paths[0]), `${baseName}.zip`), '', 'zip');
  zip.writeZip(outPath);
  return { output: outPath };
}

export async function unzipFile(zipPath: string): Promise<{ outputDir: string }> {
  const zip = new AdmZip(zipPath);
  const parsed = path.parse(zipPath);
  let outDir = path.join(parsed.dir, parsed.name);
  let idx = 1;
  while (fs.existsSync(outDir)) {
    outDir = path.join(parsed.dir, `${parsed.name}_${idx++}`);
  }
  fs.mkdirSync(outDir, { recursive: true });
  zip.extractAllTo(outDir, true);
  return { outputDir: outDir };
}

export async function renameFile(filePath: string, newName: string): Promise<{ output: string }> {
  const clean = newName.replace(/[<>:"/\\|?*]/g, '').trim();
  if (!clean) throw new Error('文件名不能为空');
  const target = path.join(path.dirname(filePath), clean);
  if (fs.existsSync(target) && target.toLowerCase() !== filePath.toLowerCase()) {
    throw new Error('目标文件名已存在');
  }
  fs.renameSync(filePath, target);
  return { output: target };
}

export async function duplicateFiles(paths: string[]): Promise<{ outputs: string[] }> {
  const outputs: string[] = [];
  for (const src of paths) {
    if (!fs.existsSync(src)) continue;
    const dest = makeUniqueOutputPath(src, 'copy');
    fs.cpSync(src, dest, { recursive: true });
    outputs.push(dest);
  }
  return { outputs };
}

export async function getFileInfo(filePath: string) {
  const stat = fs.statSync(filePath);
  const isDirectory = stat.isDirectory();
  let sha256 = '';
  if (!isDirectory && stat.size <= 512 * 1024 * 1024) {
    const hash = crypto.createHash('sha256');
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(1024 * 1024);
    try {
      let bytesRead = 0;
      while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
        hash.update(buf.subarray(0, bytesRead));
      }
      sha256 = hash.digest('hex');
    } finally {
      fs.closeSync(fd);
    }
  }
  return {
    name: path.basename(filePath),
    path: filePath,
    size: isDirectory ? 0 : stat.size,
    createdAt: stat.birthtimeMs,
    modifiedAt: stat.mtimeMs,
    ext: isDirectory ? 'Folder' : path.extname(filePath).toLowerCase() || 'File',
    sha256,
    isDirectory,
  };
}

export function openTerminalHere(targetPath: string): void {
  const dir = fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory()
    ? targetPath
    : path.dirname(targetPath);

  const child = spawn('wt.exe', ['-d', dir], { detached: true, stdio: 'ignore' });
  child.on('error', () => {
    spawn('powershell.exe', ['-NoExit', '-Command', `Set-Location -LiteralPath '${dir.replace(/'/g, "''")}'`], {
      detached: true,
      stdio: 'ignore',
    }).unref();
  });
  child.unref();
}

const ORGANIZE_CATEGORIES: Array<{ name: string; exts: Set<string> }> = [
  { name: 'Images', exts: new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.heic', '.avif', '.bmp', '.svg', '.ico', '.tiff']) },
  { name: 'Documents', exts: new Set(['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.md', '.csv', '.rtf', '.pages', '.numbers']) },
  { name: 'Videos', exts: new Set(['.mp4', '.mov', '.mkv', '.avi', '.webm', '.m4v', '.flv', '.wmv']) },
  { name: 'Audio', exts: new Set(['.mp3', '.m4a', '.wav', '.flac', '.aac', '.ogg', '.opus', '.wma']) },
  { name: 'Archives', exts: new Set(['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2', '.xz']) },
  { name: 'Installers', exts: new Set(['.exe', '.msi', '.msix', '.appx', '.dmg', '.iso']) },
  { name: 'Code', exts: new Set(['.js', '.ts', '.tsx', '.jsx', '.py', '.cs', '.cpp', '.c', '.h', '.java', '.go', '.rs', '.json', '.html', '.css', '.yml', '.yaml', '.sql', '.ps1', '.sh']) },
];

function classifyForOrganize(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  for (const cat of ORGANIZE_CATEGORIES) {
    if (cat.exts.has(ext)) return cat.name;
  }
  return 'Others';
}

export function previewOrganizeFolder(folderPath: string): OrganizePreview {
  const dir = fs.statSync(folderPath).isDirectory() ? folderPath : path.dirname(folderPath);
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const items: OrganizePlanItem[] = [];
  const catMap = new Map<string, { count: number; totalBytes: number }>();

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (entry.name.startsWith('.')) continue;
    const fullPath = path.join(dir, entry.name);
    const stat = fs.statSync(fullPath);
    const category = classifyForOrganize(entry.name);
    const targetDir = path.join(dir, category);
    const targetPath = path.join(targetDir, entry.name);
    items.push({
      sourcePath: fullPath,
      fileName: entry.name,
      category,
      targetDir,
      targetPath,
      size: stat.size,
    });
    const prev = catMap.get(category) || { count: 0, totalBytes: 0 };
    prev.count += 1;
    prev.totalBytes += stat.size;
    catMap.set(category, prev);
  }

  const categories = Array.from(catMap.entries())
    .map(([name, info]) => ({ name, ...info }))
    .sort((a, b) => b.count - a.count);

  return { folderPath: dir, categories, items };
}

export function applyOrganizeFolder(folderPath: string): { moved: number; undoId: string } {
  const preview = previewOrganizeFolder(folderPath);
  const moves: Array<{ from: string; to: string }> = [];
  const createdDirs: string[] = [];

  for (const item of preview.items) {
    if (!fs.existsSync(item.targetDir)) {
      fs.mkdirSync(item.targetDir, { recursive: true });
      createdDirs.push(item.targetDir);
    }
    const dest = uniqueDestPath(item.targetDir, item.fileName);
    movePathSafe(item.sourcePath, dest);
    moves.push({ from: item.sourcePath, to: dest });
  }

  const undoId = newUndoId();
  undoStack.set(undoId, {
    id: undoId,
    kind: 'organize',
    label: `Organized ${moves.length} files`,
    moves,
    createdDirs,
    createdAt: Date.now(),
  });
  return { moved: moves.length, undoId };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function convertDocToPdf(filePath: string): Promise<{ output: string }> {
  const ext = path.extname(filePath).toLowerCase();
  const content = fs.readFileSync(filePath, 'utf-8');
  let htmlBody = '';
  if (ext === '.html' || ext === '.htm') {
    htmlBody = content;
  } else {
    htmlBody = `<!doctype html><html><head><meta charset="utf-8"><style>
      body { font-family: "Segoe UI", "Microsoft YaHei", sans-serif; padding: 42px; color: #131316; line-height: 1.65; font-size: 14px; }
      h1 { font-size: 20px; border-bottom: 1px solid #e5e5ea; padding-bottom: 8px; }
      pre { white-space: pre-wrap; word-break: break-word; background: #f5f5f7; padding: 16px; border-radius: 10px; font-family: Consolas, monospace; font-size: 12.5px; }
    </style></head><body><h1>${escapeHtml(path.basename(filePath))}</h1><pre>${escapeHtml(content)}</pre></body></html>`;
  }

  const win = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true },
  });
  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlBody)}`);
    const pdfBuf = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 },
    });
    const outPath = makeUniqueOutputPath(filePath, '', 'pdf');
    fs.writeFileSync(outPath, pdfBuf);
    return { output: outPath };
  } finally {
    win.destroy();
  }
}

// Ephemeral LAN Quick Share HTTP Server
let activeShareServer: http.Server | null = null;

function getLocalLanIp(): string {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

export function stopLanShare(): void {
  if (activeShareServer) {
    try {
      activeShareServer.close();
    } catch { }
    activeShareServer = null;
  }
}

export async function startLanShare(filePath: string): Promise<{ url: string; qrSvg: string; fileName: string; size: number }> {
  stopLanShare();
  const stat = fs.statSync(filePath);
  const fileName = path.basename(filePath);
  const token = crypto.randomBytes(6).toString('hex');

  const server = http.createServer((req, res) => {
    if (req.url === `/${token}/download`) {
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': stat.size,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    if (req.url === `/${token}` || req.url === `/`) {
      const mb = (stat.size / (1024 * 1024)).toFixed(2);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Luma Ring Share</title>
        <style>body{font-family:system-ui,sans-serif;background:#0e0f0e;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px}
        .card{background:#1a1b1e;border:1px solid #ffffff1f;border-radius:20px;padding:28px;max-width:360px;width:100%;text-align:center}
        .btn{display:inline-block;margin-top:18px;padding:12px 24px;border-radius:999px;background:#b8f25c;color:#131316;font-weight:700;text-decoration:none}
        </style></head><body><div class="card"><h2>Luma Ring 快传</h2><p>${escapeHtml(fileName)}</p><p style="opacity:.6;font-size:13px">${mb} MB</p>
        <a class="btn" href="/${token}/download">下载文件</a></div></body></html>`);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '0.0.0.0', () => resolve());
  });
  activeShareServer = server;
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 8080;
  const ip = getLocalLanIp();
  const url = `http://${ip}:${port}/${token}`;
  // Lightweight SVG visual marker + clear URL copy
  const qrSvg = '';
  return { url, qrSvg, fileName, size: stat.size };
}

// Windows App Uninstaller (Registry Uninstall Keys + AppData/ProgramData Leftover Scanner)
export function listInstalledApps(): Promise<InstalledAppInfo[]> {
  const psScript = `
$paths = @(
  'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
)
$items = Get-ItemProperty $paths -ErrorAction SilentlyContinue |
  Where-Object { $_.DisplayName -and $_.UninstallString } |
  Select-Object -Property DisplayName, Publisher, DisplayVersion, InstallLocation, UninstallString, EstimatedSize |
  Sort-Object -Property DisplayName -Unique
$items | ConvertTo-Json -Compress
`;
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      { windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout) => {
        if (err || !stdout.trim()) return resolve([]);
        try {
          const parsed = JSON.parse(stdout);
          const arr = Array.isArray(parsed) ? parsed : [parsed];
          const list: InstalledAppInfo[] = arr
            .filter((x) => x && x.DisplayName)
            .map((x, idx) => ({
              id: `app_${idx}_${String(x.DisplayName).slice(0, 16)}`,
              name: String(x.DisplayName || ''),
              publisher: String(x.Publisher || ''),
              version: String(x.DisplayVersion || ''),
              installLocation: String(x.InstallLocation || ''),
              uninstallString: String(x.UninstallString || ''),
              estimatedSizeKB: Number(x.EstimatedSize || 0),
            }));
          resolve(list);
        } catch {
          resolve([]);
        }
      }
    );
  });
}

function getDirSizeSafe(dirPath: string, depth = 0): number {
  if (depth > 3) return 0;
  let total = 0;
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(dirPath, e.name);
      if (e.isFile()) {
        total += fs.statSync(full).size;
      } else if (e.isDirectory()) {
        total += getDirSizeSafe(full, depth + 1);
      }
    }
  } catch { }
  return total;
}

export function scanAppLeftovers(appName: string, installLocation?: string): AppLeftoverItem[] {
  const results: AppLeftoverItem[] = [];
  const cleanName = appName
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(x64|x86|64-bit|32-bit|version|v?\d+(\.\d+)+)\b/gi, '')
    .trim()
    .toLowerCase();
  const tokens = cleanName.split(/\s+/).filter((t) => t.length >= 3);
  if (tokens.length === 0 && !installLocation) return results;

  const seen = new Set<string>();
  const addItem = (p: string, kind: string) => {
    const norm = p.toLowerCase();
    if (seen.has(norm) || !fs.existsSync(p)) return;
    seen.add(norm);
    const stat = fs.statSync(p);
    results.push({
      path: p,
      kind,
      sizeBytes: stat.isDirectory() ? getDirSizeSafe(p) : stat.size,
    });
  };

  if (installLocation && fs.existsSync(installLocation)) {
    addItem(installLocation, 'Install Folder');
  }

  const roots: Array<{ dir: string; kind: string }> = [
    { dir: process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), kind: 'AppData Roaming' },
    { dir: process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), kind: 'AppData Local' },
    { dir: process.env.PROGRAMDATA || 'C:\\ProgramData', kind: 'ProgramData' },
  ];

  for (const r of roots) {
    if (!r.dir || !fs.existsSync(r.dir)) continue;
    try {
      const dirs = fs.readdirSync(r.dir, { withFileTypes: true });
      for (const d of dirs) {
        if (!d.isDirectory()) continue;
        const lower = d.name.toLowerCase();
        if (lower === 'microsoft' || lower === 'windows' || lower === 'packages' || lower === 'temp') continue;
        const matched =
          (cleanName.length >= 3 && lower.includes(cleanName)) ||
          (tokens.length > 0 && tokens.every((t) => lower.includes(t)));
        if (matched) {
          addItem(path.join(r.dir, d.name), r.kind);
        }
      }
    } catch { }
  }

  return results;
}

export async function uninstallApp(
  app: InstalledAppInfo | null,
  leftoverPaths: string[]
): Promise<{ ok: boolean; trashedCount: number }> {
  if (app && app.uninstallString) {
    // Launch the official uninstaller string non-blocking via cmd /c
    try {
      spawn('cmd.exe', ['/c', app.uninstallString], { detached: true, stdio: 'ignore' }).unref();
    } catch { }
  }

  let trashedCount = 0;
  for (const p of leftoverPaths) {
    if (fs.existsSync(p)) {
      try {
        await shell.trashItem(p);
        trashedCount++;
      } catch { }
    }
  }
  return { ok: true, trashedCount };
}
