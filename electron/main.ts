import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  BrowserWindow,
  Menu,
  Tray,
  app,
  clipboard,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  nativeImage,
  screen,
  shell,
} from 'electron';
import { FileContextInfo, RingCategory, ToolRequest } from '../src/types/luma';
import { nativeBridge } from './nativeBridge';
import { loadSettings, saveSettings } from './store';
import { windowManager } from './windows';
import { detectFilesCategory, inspectFile } from './services/fileDetector';
import * as imageService from './services/imageService';
import * as mediaService from './services/mediaService';
import * as pdfService from './services/pdfService';
import * as filesService from './services/filesService';
import * as clipboardService from './services/clipboardService';

let tray: Tray | null = null;
let keepAwakeActive = false;
let keepAwakeTimer: NodeJS.Timeout | null = null;
let keepAwakeBatteryGuard: NodeJS.Timeout | null = null;
let focusModeActive = false;
let shelfFiles: FileContextInfo[] = [];

function getTrayIconPath(): string {
  const candidates = [
    path.join(app.getAppPath(), 'assets', 'tray-icon.png'),
    path.join(process.cwd(), 'assets', 'tray-icon.png'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

function showToast(title: string, subtitle?: string, undoId?: string, openPath?: string, kind: 'success' | 'info' | 'warning' | 'error' = 'success') {
  windowManager.showToast({
    id: `toast_${Date.now()}`,
    title,
    subtitle,
    undoId,
    openPath,
    kind,
  });
}

async function openRingAtCursor(mode: 'context' | 'starter' | 'preview', forcedCategory?: RingCategory, forcedFiles?: string[]) {
  if (forcedFiles && forcedFiles.length > 0) {
    const detected = detectFilesCategory(forcedFiles);
    const cursor = screen.getCursorScreenPoint();
    windowManager.showRing({
      category: forcedCategory || detected.category,
      files: detected.files,
      cursor,
      mode,
    });
    return;
  }

  if (forcedCategory) {
    const cursor = screen.getCursorScreenPoint();
    windowManager.showRing({
      category: forcedCategory,
      files: [],
      cursor,
      mode: 'preview',
    });
    return;
  }

  const sel = await nativeBridge.getExplorerSelection();
  const detected = detectFilesCategory(sel.files);
  windowManager.showRing({
    category: detected.category,
    files: detected.files,
    cursor: sel.cursor,
    mode: detected.files.length > 0 ? 'context' : 'starter',
  });
}

function registerShortcuts() {
  globalShortcut.unregisterAll();
  const settings = loadSettings();
  const shortcut = settings.globalShortcut || 'Alt+Space';
  let ok = false;
  try {
    ok = globalShortcut.register(shortcut, () => {
      if (windowManager.ringWindow?.isVisible()) {
        windowManager.hideRing();
      } else {
        void openRingAtCursor('context');
      }
    });
  } catch {
    ok = false;
  }
  if (!ok && shortcut !== 'Ctrl+Alt+Space') {
    try {
      globalShortcut.register('Ctrl+Alt+Space', () => {
        if (windowManager.ringWindow?.isVisible()) {
          windowManager.hideRing();
        } else {
          void openRingAtCursor('context');
        }
      });
    } catch { }
  }
}

function buildTrayMenu() {
  if (!tray) return;
  const clipState = clipboardService.getClipboardState();
  const menu = Menu.buildFromTemplate([
    { label: '打开 Luma Ring 主面板', click: () => windowManager.openDashboard() },
    { label: '呼出快捷圆环 (Alt+Space)', click: () => void openRingAtCursor('starter') },
    { type: 'separator' },
    { label: '文件中转暂存架 (File Shelf)', click: () => windowManager.openFileShelf() },
    { label: '音乐灵动胶囊 (Music Pill)', click: () => windowManager.openMusicPill(loadSettings().musicPillSide) },
    { label: '剪贴板历史', click: () => openTool('starter.clipboard', 'starter', []) },
    { type: 'separator' },
    {
      label: keepAwakeActive ? '✓ 保持唤醒已开启 (点击关闭)' : '开启保持唤醒 (Keep Awake)',
      click: () => void handleKeepAwake(!keepAwakeActive, 180),
    },
    {
      label: clipState.paused ? '▶ 恢复剪贴板记录' : '⏸ 暂停剪贴板记录',
      click: () => clipboardService.setClipboardPaused(!clipState.paused),
    },
    { type: 'separator' },
    { label: '退出 Luma Ring', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}

async function handleKeepAwake(active: boolean, durationMinutes?: number) {
  if (keepAwakeTimer) {
    clearTimeout(keepAwakeTimer);
    keepAwakeTimer = null;
  }
  if (keepAwakeBatteryGuard) {
    clearInterval(keepAwakeBatteryGuard);
    keepAwakeBatteryGuard = null;
  }

  keepAwakeActive = active;
  const res = await nativeBridge.setKeepAwake(active).catch(() => ({
    active,
    batteryPercent: 100,
    onAcPower: true,
  }));

  let expiresAt: number | null = null;
  if (active && durationMinutes && durationMinutes > 0) {
    expiresAt = Date.now() + durationMinutes * 60 * 1000;
    keepAwakeTimer = setTimeout(() => {
      void handleKeepAwake(false);
      showToast('保持唤醒已定时结束', '系统已恢复正常休眠策略', undefined, undefined, 'info');
    }, durationMinutes * 60 * 1000);
  }

  if (active) {
    keepAwakeBatteryGuard = setInterval(async () => {
      const pwr = await nativeBridge.getPowerStatus();
      if (!pwr.onAcPower && pwr.batteryPercent <= 15) {
        void handleKeepAwake(false);
        showToast('低电量自动关闭保持唤醒', `当前电量 ${pwr.batteryPercent}%，已保护电池`, undefined, undefined, 'warning');
      }
    }, 30000);
  }

  buildTrayMenu();
  return { active: res.active, expiresAt, batteryPercent: res.batteryPercent, onAcPower: res.onAcPower };
}

async function toggleFocus(forced?: boolean): Promise<boolean> {
  focusModeActive = forced !== undefined ? forced : !focusModeActive;
  if (focusModeActive) {
    const win = windowManager.openFocusBackdrop();
    await nativeBridge.positionBehindForeground(win.getNativeWindowHandle(), true);
    showToast('专注模式已开启', '其他窗口已柔化压暗，再次点击可恢复', undefined, undefined, 'info');
  } else {
    if (windowManager.focusWindow && !windowManager.focusWindow.isDestroyed()) {
      await nativeBridge.positionBehindForeground(windowManager.focusWindow.getNativeWindowHandle(), false);
    }
    windowManager.closeFocusBackdrop();
    showToast('专注模式已关闭', undefined, undefined, undefined, 'info');
  }
  return focusModeActive;
}

function openTool(toolId: string, category: RingCategory, files: string[], preset?: Record<string, unknown>) {
  const inspected = files.map(inspectFile).filter((f): f is FileContextInfo => f !== null);
  const req: ToolRequest = { toolId, category, files: inspected, preset };
  windowManager.openToolWindow(req);
}

async function executeRingAction(payload: {
  actionId: string;
  category: RingCategory;
  files: string[];
  preset?: Record<string, unknown>;
}) {
  const { actionId, category, files, preset } = payload;
  windowManager.hideRing();

  try {
    // Quick direct actions without opening a popover
    if (actionId === 'image.convert.quick' && files.length > 0 && preset?.format) {
      const fmt = String(preset.format);
      const res = await imageService.convertImages(files, fmt);
      showToast(`已转换为 ${fmt.toUpperCase()}`, path.basename(res.outputs[0]), undefined, res.outputs[0]);
      return;
    }

    if (actionId === 'image.readQr' && files[0]) {
      const res = await imageService.readQrCode(files[0]);
      if (res.text) {
        clipboard.writeText(res.text);
        showToast('已识别二维码并复制', res.text.slice(0, 60));
      } else {
        showToast('未检测到二维码', '请确认图片包含清晰的二维码', undefined, undefined, 'warning');
      }
      return;
    }

    if (actionId === 'video.convert.quick' && files.length > 0 && preset?.format) {
      const fmt = String(preset.format);
      showToast('正在转换视频…', `${path.basename(files[0])} → ${fmt.toUpperCase()}`, undefined, undefined, 'info');
      const res = await mediaService.convertMedia(files, fmt, (file, pct) => {
        windowManager.broadcast('media:progress', { file, percent: pct, label: `Converting ${fmt.toUpperCase()}` });
      });
      showToast(`已转换为 ${fmt.toUpperCase()}`, path.basename(res.outputs[0]), undefined, res.outputs[0]);
      return;
    }

    if (actionId === 'video.speed.quick' && files[0] && preset?.speed) {
      const spd = Number(preset.speed);
      showToast('正在调整视频倍速…', `${spd}×`, undefined, undefined, 'info');
      const res = await mediaService.changeSpeed(files[0], { speed: spd, isAudioOnly: false });
      showToast(`已生成 ${spd}× 视频`, path.basename(res.output), undefined, res.output);
      return;
    }

    if (actionId === 'video.extractAudio' && files[0]) {
      const fmt = String(preset?.format || 'mp3');
      showToast('正在提取音频…', path.basename(files[0]), undefined, undefined, 'info');
      const res = await mediaService.extractAudio(files[0], fmt);
      showToast('音频提取完成', path.basename(res.output), undefined, res.output);
      return;
    }

    if (actionId === 'video.removeAudio' && files[0]) {
      const res = await mediaService.removeAudio(files[0]);
      showToast('已生成静音视频', path.basename(res.output), undefined, res.output);
      return;
    }

    if (actionId === 'video.saveFrame' && files[0]) {
      const res = await mediaService.saveVideoFrame(files[0], 0);
      showToast('已保存视频首帧', path.basename(res.output), undefined, res.output);
      return;
    }

    if (actionId === 'audio.convert.quick' && files.length > 0 && preset?.format) {
      const fmt = String(preset.format);
      const res = await mediaService.convertMedia(files, fmt);
      showToast(`已转换为 ${fmt.toUpperCase()}`, path.basename(res.outputs[0]), undefined, res.outputs[0]);
      return;
    }

    if (actionId === 'audio.speed.quick' && files[0] && preset?.speed) {
      const spd = Number(preset.speed);
      const res = await mediaService.changeSpeed(files[0], { speed: spd, isAudioOnly: true });
      showToast(`已生成 ${spd}× 音频`, path.basename(res.output), undefined, res.output);
      return;
    }

    if (actionId === 'audio.normalize' && files[0]) {
      showToast('正在均衡音频响度…', path.basename(files[0]), undefined, undefined, 'info');
      const res = await mediaService.normalizeAudio(files[0]);
      showToast('响度均衡完成', path.basename(res.output), undefined, res.output);
      return;
    }

    if (actionId === 'files.copyPath' && files.length > 0) {
      clipboard.writeText(files.join('\n'));
      showToast('已复制文件路径', files.length > 1 ? `共 ${files.length} 个路径` : files[0]);
      return;
    }

    if (actionId === 'files.terminal' && files[0]) {
      filesService.openTerminalHere(files[0]);
      return;
    }

    if (actionId === 'files.zip' && files.length > 0) {
      const target = files[0];
      if (files.length === 1 && target.toLowerCase().endsWith('.zip')) {
        const res = await filesService.unzipFile(target);
        showToast('解压完成', path.basename(res.outputDir), undefined, res.outputDir);
      } else {
        const res = await filesService.zipFiles(files);
        showToast('已打包为 ZIP', path.basename(res.output), undefined, res.output);
      }
      return;
    }

    if (actionId === 'files.toPdf' && files.length > 0) {
      const first = inspectFile(files[0]);
      if (first && ['.png', '.jpg', '.jpeg', '.webp'].includes(first.ext)) {
        const res = await pdfService.imagesToPdf(files);
        showToast('已合并图片为 PDF', path.basename(res.output), undefined, res.output);
      } else {
        const res = await filesService.convertDocToPdf(files[0]);
        showToast('已转换为 PDF', path.basename(res.output), undefined, res.output);
      }
      return;
    }

    if (actionId === 'files.float' && files[0]) {
      const f = inspectFile(files[0]);
      if (f) {
        const ext = f.ext;
        const kind = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'].includes(ext)
          ? 'image'
          : ext === '.pdf'
            ? 'pdf'
            : ['.txt', '.md', '.json', '.csv', '.log', '.ts', '.js', '.py'].includes(ext)
              ? 'text'
              : 'file';
        let textPreview: string | undefined;
        let dataUrl: string | undefined;
        if (kind === 'image') {
          dataUrl = await imageService.getImagePreviewDataUrl(f.path, 1000);
        } else if (kind === 'text') {
          textPreview = fs.readFileSync(f.path, 'utf-8').slice(0, 12000);
        }
        windowManager.openFloatPreview({ filePath: f.path, dataUrl, textPreview, kind, name: f.name });
      }
      return;
    }

    // Starter Quick Tools direct triggers
    if (actionId === 'starter.screenshot') {
      windowManager.openScreenshot();
      return;
    }
    if (actionId === 'starter.focus') {
      await toggleFocus();
      return;
    }
    if (actionId === 'starter.taskView') {
      await nativeBridge.systemAction('task_view');
      return;
    }
    if (actionId === 'starter.darkMode') {
      const isDark = await nativeBridge.toggleDarkMode();
      showToast(isDark ? '已切换为系统深色模式' : '已切换为系统浅色模式');
      return;
    }
    if (actionId === 'starter.music') {
      windowManager.openMusicPill(loadSettings().musicPillSide);
      return;
    }
    if (actionId === 'starter.colorPicker') {
      windowManager.openColorPicker();
      return;
    }
    if (actionId === 'starter.fileShelf') {
      windowManager.openFileShelf();
      return;
    }
    if (actionId === 'starter.lockScreen') {
      await nativeBridge.systemAction('lock_screen');
      return;
    }

    // All interactive workspaces route to ToolWindow
    openTool(actionId, category, files, preset);
  } catch (err) {
    showToast('操作失败', (err as Error).message, undefined, undefined, 'error');
  }
}

function registerIpc() {
  ipcMain.handle('settings:get', () => loadSettings());
  ipcMain.handle('settings:update', (_e, patch) => {
    const next = saveSettings(patch);
    nativeBridge.setConfig(next.dragAltEnabled, next.doubleAltEnabled);
    if (patch.globalShortcut !== undefined) registerShortcuts();
    if (patch.launchAtLogin !== undefined) {
      app.setLoginItemSettings({ openAtLogin: next.launchAtLogin });
    }
    windowManager.broadcast('settings:changed', next);
    return next;
  });

  ipcMain.handle('files:detect', (_e, paths: string[]) => detectFilesCategory(paths));
  ipcMain.handle('ring:open-preview', (_e, cat?: RingCategory, files?: string[]) =>
    openRingAtCursor('preview', cat, files)
  );
  ipcMain.handle('ring:dismiss', () => windowManager.hideRing());
  ipcMain.handle('ring:execute', (_e, payload) => executeRingAction(payload));
  ipcMain.handle('tool:open', (_e, req) => openTool(req.toolId, req.category, req.files, req.preset));
  ipcMain.handle('tool:get-pending', () => windowManager.getPendingToolRequest());
  ipcMain.handle('window:close-current', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (win && !win.isDestroyed()) {
      if (win === windowManager.focusWindow) {
        void toggleFocus(false);
      } else {
        win.close();
      }
    }
  });

  ipcMain.handle('dialog:select-files', async (_e, opts) => {
    const props: Array<'openFile' | 'openDirectory' | 'multiSelections'> = [];
    if (opts?.directory) props.push('openDirectory');
    else props.push('openFile');
    if (opts?.multiple) props.push('multiSelections');
    const res = await dialog.showOpenDialog({
      properties: props,
      filters: opts?.filters,
    });
    return res.canceled ? [] : res.filePaths;
  });

  ipcMain.handle('dialog:save-file', async (_e, opts) => {
    const res = await dialog.showSaveDialog({
      defaultPath: opts?.defaultPath,
      filters: opts?.filters,
    });
    return res.canceled ? null : res.filePath || null;
  });

  ipcMain.handle('shell:show-in-explorer', (_e, filePath: string) => {
    if (fs.existsSync(filePath)) shell.showItemInFolder(filePath);
  });
  ipcMain.handle('shell:open-path', (_e, targetPath: string) => shell.openPath(targetPath));
  ipcMain.handle('clipboard:copy-text', (_e, text: string) => {
    clipboard.writeText(text);
    showToast('已复制到剪贴板', text.slice(0, 60));
  });

  ipcMain.handle('system:status', async () => {
    const { ffmpegPath, ffprobePath } = mediaService.resolveFfmpegPaths();
    const isDarkMode = await nativeBridge.getDarkMode();
    const pwr = await nativeBridge.getPowerStatus();
    return {
      ffmpegFound: Boolean(ffmpegPath),
      ffmpegPath: ffmpegPath || '',
      ffprobeFound: Boolean(ffprobePath),
      helperRunning: nativeBridge.isRunning(),
      isDarkMode,
      keepAwakeActive,
      clipboardPaused: clipboardService.getClipboardState().paused,
      batteryPercent: pwr.batteryPercent,
      onAcPower: pwr.onAcPower,
    };
  });

  // Image IPC
  ipcMain.handle('image:info', (_e, p: string) => imageService.getImageInfo(p));
  ipcMain.handle('image:preview', (_e, p: string, maxDim?: number) => imageService.getImagePreviewDataUrl(p, maxDim));
  ipcMain.handle('image:convert', async (_e, paths: string[], format: string, quality?: number) => {
    const res = await imageService.convertImages(paths, format, quality);
    showToast(`已转换 ${res.outputs.length} 张图片`, path.basename(res.outputs[0]), undefined, res.outputs[0]);
    return res;
  });
  ipcMain.handle('image:estimate-compress', (_e, p: string, q: number, fmt?: string) =>
    imageService.estimateCompressImage(p, q, fmt)
  );
  ipcMain.handle('image:compress', async (_e, paths: string[], q: number, targetBytes?: number, fmt?: string) => {
    const res = await imageService.compressImages(paths, q, targetBytes, fmt);
    const savedKB = Math.round(res.savedBytes / 1024);
    showToast('图片压缩完成', `体积减少 ${savedKB} KB`, undefined, res.outputs[0]);
    return res;
  });
  ipcMain.handle('image:resize', async (_e, paths: string[], opts) => {
    const res = await imageService.resizeImages(paths, opts);
    showToast('图片尺寸已调整', path.basename(res.outputs[0]), undefined, res.outputs[0]);
    return res;
  });
  ipcMain.handle('image:crop-straighten', async (_e, p: string, opts) => {
    const res = await imageService.cropStraightenImage(p, opts);
    showToast('已保存裁剪副本', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('image:save-data-url', async (_e, p: string, dataUrl: string, suffix?: string, stripMeta?: boolean) => {
    const res = await imageService.saveImageDataUrl(p, dataUrl, suffix, stripMeta);
    showToast('已保存处理后的图片', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('image:strip-exif', async (_e, paths: string[]) => {
    const res = await imageService.stripExifImages(paths);
    showToast('已清除隐私元数据 (EXIF)', path.basename(res.outputs[0]), undefined, res.outputs[0]);
    return res;
  });
  ipcMain.handle('image:collage', async (_e, paths: string[], opts) => {
    const res = await imageService.createCollage(paths, opts);
    showToast('拼图已生成', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('image:read-qr', (_e, p: string) => imageService.readQrCode(p));

  // Media IPC
  ipcMain.handle('media:probe', (_e, p: string) => mediaService.probeMedia(p));
  ipcMain.handle('media:convert', async (_e, paths: string[], fmt: string) => {
    const res = await mediaService.convertMedia(paths, fmt, (file, percent) => {
      windowManager.broadcast('media:progress', { file, percent, label: `Converting to ${fmt}` });
    });
    showToast('媒体转换完成', path.basename(res.outputs[0]), undefined, res.outputs[0]);
    return res;
  });
  ipcMain.handle('media:compress-video', async (_e, p: string, opts) => {
    const res = await mediaService.compressVideo(p, opts, (percent) => {
      windowManager.broadcast('media:progress', { file: p, percent, label: 'Compressing video' });
    });
    showToast('视频压缩完成', `${(res.sizeBytes / 1048576).toFixed(1)} MB`, undefined, res.output);
    return res;
  });
  ipcMain.handle('media:trim', async (_e, p: string, opts) => {
    const res = await mediaService.trimMedia(p, opts, (percent) => {
      windowManager.broadcast('media:progress', { file: p, percent, label: 'Trimming' });
    });
    showToast('剪辑完成', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('media:speed', async (_e, p: string, opts) => {
    const res = await mediaService.changeSpeed(p, opts, (percent) => {
      windowManager.broadcast('media:progress', { file: p, percent, label: `Speed ${opts.speed}×` });
    });
    showToast('倍速调整完成', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('media:crop-video', async (_e, p: string, opts) => {
    const res = await mediaService.cropVideo(p, opts, (percent) => {
      windowManager.broadcast('media:progress', { file: p, percent, label: 'Cropping video' });
    });
    showToast('视频画面裁剪完成', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('media:split', async (_e, p: string, opts) => {
    const res = await mediaService.splitMedia(p, opts.splitAtSec, (percent) => {
      windowManager.broadcast('media:progress', { file: p, percent, label: 'Splitting' });
    });
    showToast('分段分割完成', `生成 ${res.outputs.length} 个文件`, undefined, res.outputs[0]);
    return res;
  });
  ipcMain.handle('media:join', async (_e, paths: string[]) => {
    const res = await mediaService.joinMedia(paths, (percent) => {
      windowManager.broadcast('media:progress', { file: paths[0], percent, label: 'Joining' });
    });
    showToast('合并完成', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('media:to-gif', async (_e, p: string, opts) => {
    const res = await mediaService.videoToGif(p, opts, (percent) => {
      windowManager.broadcast('media:progress', { file: p, percent, label: 'Generating GIF' });
    });
    showToast('GIF 生成完成', `${Math.round(res.sizeBytes / 1024)} KB`, undefined, res.output);
    return res;
  });
  ipcMain.handle('media:extract-audio', async (_e, p: string, fmt: string) => {
    const res = await mediaService.extractAudio(p, fmt);
    showToast('音轨提取完成', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('media:remove-audio', async (_e, p: string) => {
    const res = await mediaService.removeAudio(p);
    showToast('已移除音频', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('media:save-frame', async (_e, p: string, ts: number) => {
    const res = await mediaService.saveVideoFrame(p, ts);
    showToast('已保存视频帧', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('media:normalize-audio', async (_e, p: string) => {
    const res = await mediaService.normalizeAudio(p);
    showToast('音频响度均衡完成', path.basename(res.output), undefined, res.output);
    return res;
  });

  // PDF IPC
  ipcMain.handle('pdf:info', (_e, p: string) => pdfService.getPdfInfo(p));
  ipcMain.handle('pdf:read-bytes', (_e, p: string) => new Uint8Array(fs.readFileSync(p)));
  ipcMain.handle('pdf:merge', async (_e, paths: string[]) => {
    const res = await pdfService.mergePdfs(paths);
    showToast('PDF 合并完成', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('pdf:split', async (_e, p: string, ranges: string) => {
    const res = await pdfService.splitPdf(p, ranges);
    showToast('PDF 拆分完成', `共 ${res.outputs.length} 份`, undefined, res.outputs[0]);
    return res;
  });
  ipcMain.handle('pdf:organize', async (_e, p: string, pages) => {
    const res = await pdfService.organizePdf(p, pages);
    showToast('PDF 页面编排已保存', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('pdf:sign-fill', async (_e, p: string, overlays) => {
    const res = await pdfService.signAndFillPdf(p, overlays);
    showToast('已签字并保存 PDF', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('pdf:protect', async (_e, p: string, userPwd: string, ownerPwd?: string) => {
    const res = await pdfService.protectPdf(p, userPwd, ownerPwd);
    showToast('PDF 加密完成', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('pdf:page-numbers', async (_e, p: string, pos, startAt?: number) => {
    const res = await pdfService.addPageNumbers(p, pos, startAt);
    showToast('已添加页码', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('pdf:compress', async (_e, p: string) => {
    const res = await pdfService.compressPdf(p);
    showToast('PDF 优化完成', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('pdf:from-images', async (_e, paths: string[]) => {
    const res = await pdfService.imagesToPdf(paths);
    showToast('已合并图片为 PDF', path.basename(res.output), undefined, res.output);
    return res;
  });
  ipcMain.handle('pdf:save-rendered-page', async (_e, pdfPath: string, pageNum: number, dataUrl: string, fmt: 'png' | 'jpg') => {
    const res = await imageService.saveImageDataUrl(pdfPath, dataUrl, `p${pageNum}`, false);
    if (fmt === 'jpg') {
      const conv = await imageService.convertImages([res.output], 'jpg', 92);
      fs.unlinkSync(res.output);
      return conv.outputs[0];
    }
    return res.output;
  });

  // Files & Uninstaller IPC
  ipcMain.handle('files:move', async (_e, paths: string[], destDir: string) => {
    const res = await filesService.moveFiles(paths, destDir);
    showToast(`已移动 ${res.moved} 个项目`, `目标：${path.basename(destDir)}`, res.undoId, destDir);
    return res;
  });
  ipcMain.handle('files:copy', async (_e, paths: string[], destDir: string) => {
    const res = await filesService.copyFiles(paths, destDir);
    showToast(`已复制 ${res.copied} 个项目`, `目标：${path.basename(destDir)}`, res.undoId, destDir);
    return res;
  });
  ipcMain.handle('files:zip', (_e, paths: string[]) => filesService.zipFiles(paths));
  ipcMain.handle('files:unzip', (_e, zipPath: string) => filesService.unzipFile(zipPath));
  ipcMain.handle('files:rename', (_e, p: string, newName: string) => filesService.renameFile(p, newName));
  ipcMain.handle('files:duplicate', (_e, paths: string[]) => filesService.duplicateFiles(paths));
  ipcMain.handle('files:info', (_e, p: string) => filesService.getFileInfo(p));
  ipcMain.handle('files:terminal', (_e, p: string) => filesService.openTerminalHere(p));
  ipcMain.handle('files:organize-preview', (_e, folder: string) => filesService.previewOrganizeFolder(folder));
  ipcMain.handle('files:organize-apply', (_e, folder: string) => {
    const res = filesService.applyOrganizeFolder(folder);
    showToast(`已整理 ${res.moved} 个文件`, path.basename(folder), res.undoId, folder);
    return res;
  });
  ipcMain.handle('files:doc-to-pdf', (_e, p: string) => filesService.convertDocToPdf(p));
  ipcMain.handle('files:lan-share-start', (_e, p: string) => filesService.startLanShare(p));
  ipcMain.handle('files:lan-share-stop', () => filesService.stopLanShare());
  ipcMain.handle('files:undo', async (_e, undoId: string) => {
    const res = await filesService.undoAction(undoId);
    showToast(res.ok ? '已撤销操作' : '无法撤销', res.message, undefined, undefined, res.ok ? 'info' : 'warning');
    return res;
  });
  ipcMain.handle('apps:list', () => filesService.listInstalledApps());
  ipcMain.handle('apps:scan-leftovers', (_e, name: string, loc?: string) =>
    filesService.scanAppLeftovers(name, loc)
  );
  ipcMain.handle('apps:uninstall', async (_e, appInfo, leftovers) => {
    const res = await filesService.uninstallApp(appInfo, leftovers);
    showToast('卸载清理完成', `已将 ${res.trashedCount} 个残留目录移入回收站`);
    return res;
  });

  // Clipboard IPC
  ipcMain.handle('clipboard:history', () => clipboardService.getClipboardState());
  ipcMain.handle('clipboard:star', (_e, id: string) => clipboardService.toggleStarClipboard(id));
  ipcMain.handle('clipboard:delete', (_e, id: string) => clipboardService.deleteClipboardItem(id));
  ipcMain.handle('clipboard:clear-unstarred', () => clipboardService.clearUnstarredClipboard());
  ipcMain.handle('clipboard:set-paused', (_e, paused: boolean) => {
    const next = clipboardService.setClipboardPaused(paused);
    buildTrayMenu();
    return next;
  });
  ipcMain.handle('clipboard:copy-item', (_e, id: string) => clipboardService.copyClipboardItemToSystem(id));
  ipcMain.handle('clipboard:enqueue', (_e, id: string) => clipboardService.enqueueClipboardItem(id));
  ipcMain.handle('clipboard:paste-next', () => clipboardService.pasteNextFromQueue());
  ipcMain.handle('clipboard:clear-queue', () => clipboardService.clearPasteQueue());

  // System / Quick Tools IPC
  ipcMain.handle('system:keep-awake', (_e, active: boolean, mins?: number) => handleKeepAwake(active, mins));
  ipcMain.handle('system:clean-keyboard', async (_e, active: boolean, durationSec = 60, lockMouse = false) => {
    await nativeBridge.setCleanKeyboard(active, durationSec, lockMouse);
    if (active) {
      windowManager.openCleanKeyboardOverlay({
        active: true,
        expiresAt: Date.now() + durationSec * 1000,
        lockMouse,
      });
    } else {
      windowManager.closeCleanKeyboardOverlay();
    }
  });
  ipcMain.handle('system:toggle-dark-mode', () => nativeBridge.toggleDarkMode());
  ipcMain.handle('system:toggle-focus', (_e, active?: boolean) => toggleFocus(active));
  ipcMain.handle('system:media-control', (_e, action) => nativeBridge.mediaCommand(action));
  ipcMain.handle('system:now-playing', () => nativeBridge.getNowPlaying());
  ipcMain.handle('system:action', (_e, action) => nativeBridge.systemAction(action));

  // Screenshot IPC
  ipcMain.handle('screenshot:open', () => windowManager.openScreenshot());
  ipcMain.handle('screenshot:capture-desktop', async () => {
    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const { width, height } = display.size;
    const scaleFactor = display.scaleFactor || 1;
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: Math.round(width * scaleFactor), height: Math.round(height * scaleFactor) },
    });
    const src = sources.find((s) => s.display_id === String(display.id)) || sources[0];
    return {
      dataUrl: src ? src.thumbnail.toDataURL() : '',
      width,
      height,
      scaleFactor,
    };
  });
  ipcMain.handle('screenshot:finish', async (_e, opts: { mode: 'copy' | 'save' | 'annotate' | 'float'; dataUrl: string }) => {
    if (windowManager.screenshotWindow && !windowManager.screenshotWindow.isDestroyed()) {
      windowManager.screenshotWindow.close();
      windowManager.screenshotWindow = null;
    }
    const base64 = opts.dataUrl.replace(/^data:image\/\w+;base64,/, '');
    const buf = Buffer.from(base64, 'base64');

    if (opts.mode === 'copy') {
      clipboard.writeImage(nativeImage.createFromBuffer(buf));
      showToast('截图已复制到剪贴板');
      return;
    }

    const shotsDir = path.join(os.homedir(), 'Pictures', 'LumaRing Screenshots');
    fs.mkdirSync(shotsDir, { recursive: true });
    const filePath = path.join(shotsDir, `Screenshot_${Date.now()}.png`);
    fs.writeFileSync(filePath, buf);

    if (opts.mode === 'save') {
      showToast('截图已保存', path.basename(filePath), undefined, filePath);
    } else if (opts.mode === 'annotate') {
      openTool('image.annotate', 'images', [filePath]);
    } else if (opts.mode === 'float') {
      windowManager.openFloatPreview({ filePath, dataUrl: opts.dataUrl, kind: 'image', name: path.basename(filePath) });
    }
  });

  // Float, Shelf, Music Pill, Color Picker
  ipcMain.handle('float:open', async (_e, filePath?: string, dataUrl?: string) => {
    if (filePath) {
      await executeRingAction({ actionId: 'files.float', category: 'files', files: [filePath] });
    } else if (dataUrl) {
      windowManager.openFloatPreview({ dataUrl, kind: 'image', name: 'Pinned Snapshot' });
    }
  });
  ipcMain.handle('float:get-payload', () => windowManager.getPendingFloatPayload());

  ipcMain.handle('shelf:open', () => windowManager.openFileShelf());
  ipcMain.handle('shelf:get', () => shelfFiles);
  ipcMain.handle('shelf:add', (_e, paths: string[]) => {
    for (const p of paths) {
      const info = inspectFile(p);
      if (info && !shelfFiles.some((x) => x.path === info.path)) {
        shelfFiles.push(info);
      }
    }
    return shelfFiles;
  });
  ipcMain.handle('shelf:remove', (_e, p: string) => {
    shelfFiles = shelfFiles.filter((x) => x.path !== p);
    return shelfFiles;
  });
  ipcMain.handle('shelf:clear', () => {
    shelfFiles = [];
  });

  ipcMain.handle('music:open', () => windowManager.openMusicPill(loadSettings().musicPillSide));
  ipcMain.handle('music:move', (_e, x: number, y: number, dockSide?: 'left' | 'right' | 'float') => {
    const win = windowManager.musicPillWindow;
    if (!win || win.isDestroyed()) return;
    if (dockSide === 'left' || dockSide === 'right') {
      saveSettings({ musicPillSide: dockSide });
    }
    win.setPosition(Math.round(x), Math.round(y));
  });

  ipcMain.handle('colorpicker:open', () => windowManager.openColorPicker());
  ipcMain.handle('colorpicker:sample', () => nativeBridge.getPixelColor());
  ipcMain.handle('colorpicker:done', (_e, hex: string) => {
    if (windowManager.colorPickerWindow && !windowManager.colorPickerWindow.isDestroyed()) {
      windowManager.colorPickerWindow.close();
      windowManager.colorPickerWindow = null;
    }
    clipboard.writeText(hex);
    showToast(`已取色并复制 ${hex}`, '色值已写入剪贴板');
  });
}

app.whenReady().then(() => {
  const settings = loadSettings();

  // Start Native Win32 Helper
  nativeBridge.start();
  nativeBridge.on('ready', () => {
    nativeBridge.setConfig(settings.dragAltEnabled, settings.doubleAltEnabled);
  });

  nativeBridge.on('drag_alt', (evt: { x: number; y: number; files?: string[] }) => {
    const detected = detectFilesCategory(Array.isArray(evt.files) ? evt.files : []);
    windowManager.showRing({
      category: detected.category,
      files: detected.files,
      cursor: { x: evt.x, y: evt.y },
      mode: detected.files.length > 0 ? 'context' : 'starter',
    });
  });

  nativeBridge.on('double_alt', (evt: { x: number; y: number; files?: string[] }) => {
    const detected = detectFilesCategory(Array.isArray(evt.files) ? evt.files : []);
    windowManager.showRing({
      category: detected.category,
      files: detected.files,
      cursor: { x: evt.x, y: evt.y },
      mode: detected.files.length > 0 ? 'context' : 'starter',
    });
  });

  nativeBridge.on('clean_keyboard_unlocked', (evt: { reason?: string }) => {
    windowManager.closeCleanKeyboardOverlay();
    showToast('键盘已解锁', evt.reason === 'timeout' ? '定时清洁模式已结束' : '已通过安全组合键解锁');
  });

  // Start Clipboard Watcher
  clipboardService.startClipboardWatcher((data) => {
    windowManager.broadcast('clipboard:updated', data);
  });

  registerIpc();
  registerShortcuts();
  windowManager.initRingWindow();

  // Setup System Tray
  const icon = nativeImage.createFromPath(getTrayIconPath());
  tray = new Tray(icon);
  tray.setToolTip('Luma Ring for Windows');
  tray.on('click', () => windowManager.openDashboard());
  buildTrayMenu();

  // Open Dashboard unless launched silently or smoke-testing
  if (process.env.LUMA_SMOKE_EXIT === '1') {
    setTimeout(() => app.quit(), 1200);
  } else if (!process.argv.includes('--hidden')) {
    windowManager.openDashboard();
  }
});

app.on('window-all-closed', () => {
  // Stay resident in Windows System Tray
});

app.on('before-quit', () => {
  globalShortcut.unregisterAll();
  clipboardService.stopClipboardWatcher();
  filesService.stopLanShare();
  nativeBridge.stop();
});
