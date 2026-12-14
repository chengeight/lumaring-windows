import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { AppSettings, LumaApi, RingCategory, ToolRequest } from '../src/types/luma';

function onEvent<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_evt: Electron.IpcRendererEvent, data: T) => cb(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const api: LumaApi = {
  getPlatform: () => process.platform,
  getPathForFile: (file: File) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch: Partial<AppSettings>) => ipcRenderer.invoke('settings:update', patch),
  detectFiles: (paths: string[]) => ipcRenderer.invoke('files:detect', paths),
  openRingPreview: (category?: RingCategory, files?: string[]) =>
    ipcRenderer.invoke('ring:open-preview', category, files),
  dismissRing: () => ipcRenderer.invoke('ring:dismiss'),
  executeRingAction: (payload) => ipcRenderer.invoke('ring:execute', payload),
  openToolWindow: (req) => ipcRenderer.invoke('tool:open', req),
  closeCurrentWindow: () => ipcRenderer.invoke('window:close-current'),
  getToolRequest: () => ipcRenderer.invoke('tool:get-pending'),
  selectFiles: (opts) => ipcRenderer.invoke('dialog:select-files', opts),
  saveFileDialog: (opts) => ipcRenderer.invoke('dialog:save-file', opts),
  showInExplorer: (filePath: string) => ipcRenderer.invoke('shell:show-in-explorer', filePath),
  openPath: (targetPath: string) => ipcRenderer.invoke('shell:open-path', targetPath),
  copyText: (text: string) => ipcRenderer.invoke('clipboard:copy-text', text),
  getSystemStatus: () => ipcRenderer.invoke('system:status'),

  // Images
  imageGetInfo: (filePath: string) => ipcRenderer.invoke('image:info', filePath),
  imageGetPreviewDataUrl: (filePath: string, maxDim?: number) =>
    ipcRenderer.invoke('image:preview', filePath, maxDim),
  imageConvert: (paths: string[], format: string, quality?: number) =>
    ipcRenderer.invoke('image:convert', paths, format, quality),
  imageEstimateCompress: (filePath: string, quality: number, format?: string) =>
    ipcRenderer.invoke('image:estimate-compress', filePath, quality, format),
  imageCompress: (paths: string[], quality: number, targetBytes?: number, format?: string) =>
    ipcRenderer.invoke('image:compress', paths, quality, targetBytes, format),
  imageResize: (paths: string[], opts) => ipcRenderer.invoke('image:resize', paths, opts),
  imageCropStraighten: (filePath: string, opts) =>
    ipcRenderer.invoke('image:crop-straighten', filePath, opts),
  imageSaveDataUrl: (filePath: string, dataUrl: string, suffix?: string, stripMeta?: boolean) =>
    ipcRenderer.invoke('image:save-data-url', filePath, dataUrl, suffix, stripMeta),
  imageStripExif: (paths: string[]) => ipcRenderer.invoke('image:strip-exif', paths),
  imageCreateCollage: (paths: string[], opts) => ipcRenderer.invoke('image:collage', paths, opts),
  imageReadQr: (filePath: string) => ipcRenderer.invoke('image:read-qr', filePath),

  // Media
  mediaProbe: (filePath: string) => ipcRenderer.invoke('media:probe', filePath),
  mediaConvert: (paths: string[], format: string) => ipcRenderer.invoke('media:convert', paths, format),
  mediaCompressVideo: (filePath: string, opts) => ipcRenderer.invoke('media:compress-video', filePath, opts),
  mediaTrim: (filePath: string, opts) => ipcRenderer.invoke('media:trim', filePath, opts),
  mediaSpeed: (filePath: string, opts) => ipcRenderer.invoke('media:speed', filePath, opts),
  mediaCropVideo: (filePath: string, opts) => ipcRenderer.invoke('media:crop-video', filePath, opts),
  mediaSplit: (filePath: string, opts) => ipcRenderer.invoke('media:split', filePath, opts),
  mediaJoin: (paths: string[]) => ipcRenderer.invoke('media:join', paths),
  mediaToGif: (filePath: string, opts) => ipcRenderer.invoke('media:to-gif', filePath, opts),
  mediaExtractAudio: (filePath: string, format: string) =>
    ipcRenderer.invoke('media:extract-audio', filePath, format),
  mediaRemoveAudio: (filePath: string) => ipcRenderer.invoke('media:remove-audio', filePath),
  mediaSaveFrame: (filePath: string, timestampSec: number) =>
    ipcRenderer.invoke('media:save-frame', filePath, timestampSec),
  mediaNormalizeAudio: (filePath: string) => ipcRenderer.invoke('media:normalize-audio', filePath),
  onMediaProgress: (cb) => onEvent('media:progress', cb),

  // PDF
  pdfGetInfo: (filePath: string) => ipcRenderer.invoke('pdf:info', filePath),
  pdfReadBytes: (filePath: string) => ipcRenderer.invoke('pdf:read-bytes', filePath),
  pdfMerge: (paths: string[]) => ipcRenderer.invoke('pdf:merge', paths),
  pdfSplit: (filePath: string, ranges: string) => ipcRenderer.invoke('pdf:split', filePath, ranges),
  pdfOrganize: (filePath: string, pages) => ipcRenderer.invoke('pdf:organize', filePath, pages),
  pdfSignAndFill: (filePath: string, overlays) => ipcRenderer.invoke('pdf:sign-fill', filePath, overlays),
  pdfProtect: (filePath: string, userPassword: string, ownerPassword?: string) =>
    ipcRenderer.invoke('pdf:protect', filePath, userPassword, ownerPassword),
  pdfAddPageNumbers: (filePath: string, position, startAt?: number) =>
    ipcRenderer.invoke('pdf:page-numbers', filePath, position, startAt),
  pdfCompress: (filePath: string) => ipcRenderer.invoke('pdf:compress', filePath),
  pdfFromImages: (paths: string[]) => ipcRenderer.invoke('pdf:from-images', paths),
  pdfSaveRenderedPage: (pdfPath: string, pageNum: number, dataUrl: string, format: 'png' | 'jpg') =>
    ipcRenderer.invoke('pdf:save-rendered-page', pdfPath, pageNum, dataUrl, format),

  // Files & Apps
  filesMove: (paths: string[], destDir: string) => ipcRenderer.invoke('files:move', paths, destDir),
  filesCopy: (paths: string[], destDir: string) => ipcRenderer.invoke('files:copy', paths, destDir),
  filesZip: (paths: string[]) => ipcRenderer.invoke('files:zip', paths),
  filesUnzip: (zipPath: string) => ipcRenderer.invoke('files:unzip', zipPath),
  filesRename: (filePath: string, newName: string) => ipcRenderer.invoke('files:rename', filePath, newName),
  filesDuplicate: (paths: string[]) => ipcRenderer.invoke('files:duplicate', paths),
  filesInfo: (filePath: string) => ipcRenderer.invoke('files:info', filePath),
  filesOpenTerminal: (targetPath: string) => ipcRenderer.invoke('files:terminal', targetPath),
  filesOrganizePreview: (folderPath: string) => ipcRenderer.invoke('files:organize-preview', folderPath),
  filesOrganizeApply: (folderPath: string) => ipcRenderer.invoke('files:organize-apply', folderPath),
  filesConvertDocToPdf: (filePath: string) => ipcRenderer.invoke('files:doc-to-pdf', filePath),
  filesStartLanShare: (filePath: string) => ipcRenderer.invoke('files:lan-share-start', filePath),
  filesStopLanShare: () => ipcRenderer.invoke('files:lan-share-stop'),
  filesUndo: (undoId: string) => ipcRenderer.invoke('files:undo', undoId),
  appsListInstalled: () => ipcRenderer.invoke('apps:list'),
  appsScanLeftovers: (appName: string, installLocation?: string) =>
    ipcRenderer.invoke('apps:scan-leftovers', appName, installLocation),
  appsUninstall: (app, leftoverPaths) => ipcRenderer.invoke('apps:uninstall', app, leftoverPaths),

  // Clipboard
  clipboardGetHistory: () => ipcRenderer.invoke('clipboard:history'),
  clipboardToggleStar: (id: string) => ipcRenderer.invoke('clipboard:star', id),
  clipboardDelete: (id: string) => ipcRenderer.invoke('clipboard:delete', id),
  clipboardClearUnstarred: () => ipcRenderer.invoke('clipboard:clear-unstarred'),
  clipboardSetPaused: (paused: boolean) => ipcRenderer.invoke('clipboard:set-paused', paused),
  clipboardCopyItem: (id: string) => ipcRenderer.invoke('clipboard:copy-item', id),
  clipboardEnqueue: (id: string) => ipcRenderer.invoke('clipboard:enqueue', id),
  clipboardPasteNextFromQueue: () => ipcRenderer.invoke('clipboard:paste-next'),
  clipboardClearQueue: () => ipcRenderer.invoke('clipboard:clear-queue'),

  // System / Quick tools
  setKeepAwake: (active: boolean, durationMinutes?: number) =>
    ipcRenderer.invoke('system:keep-awake', active, durationMinutes),
  setCleanKeyboard: (active: boolean, durationSec?: number, lockMouse?: boolean) =>
    ipcRenderer.invoke('system:clean-keyboard', active, durationSec, lockMouse),
  toggleDarkMode: () => ipcRenderer.invoke('system:toggle-dark-mode'),
  toggleFocusMode: (active?: boolean) => ipcRenderer.invoke('system:toggle-focus', active),
  mediaControl: (action) => ipcRenderer.invoke('system:media-control', action),
  getNowPlaying: () => ipcRenderer.invoke('system:now-playing'),
  systemAction: (action) => ipcRenderer.invoke('system:action', action),
  openScreenshot: () => ipcRenderer.invoke('screenshot:open'),
  captureDesktopForScreenshot: () => ipcRenderer.invoke('screenshot:capture-desktop'),
  finishScreenshot: (opts) => ipcRenderer.invoke('screenshot:finish', opts),
  openFloatPreview: (filePath?: string, dataUrl?: string) => ipcRenderer.invoke('float:open', filePath, dataUrl),
  getFloatPayload: () => ipcRenderer.invoke('float:get-payload'),
  openFileShelf: () => ipcRenderer.invoke('shelf:open'),
  shelfGetFiles: () => ipcRenderer.invoke('shelf:get'),
  shelfAddFiles: (paths: string[]) => ipcRenderer.invoke('shelf:add', paths),
  shelfRemoveFile: (filePath: string) => ipcRenderer.invoke('shelf:remove', filePath),
  shelfClear: () => ipcRenderer.invoke('shelf:clear'),
  openMusicPill: () => ipcRenderer.invoke('music:open'),
  moveMusicPill: (x: number, y: number, dockSide?: 'left' | 'right' | 'float') =>
    ipcRenderer.invoke('music:move', x, y, dockSide),
  openColorPicker: () => ipcRenderer.invoke('colorpicker:open'),
  sampleCursorColor: () => ipcRenderer.invoke('colorpicker:sample'),
  pickColorDone: (hex: string) => ipcRenderer.invoke('colorpicker:done', hex),

  // Events
  onRingOpen: (cb) => onEvent('ring:open', cb),
  onSettingsChanged: (cb) => onEvent('settings:changed', cb),
  onToolRequest: (cb: (req: ToolRequest) => void) => onEvent('tool:request', cb),
  onToast: (cb) => onEvent('toast:show', cb),
  onClipboardUpdated: (cb) => onEvent('clipboard:updated', cb),
  onCleanKeyboardState: (cb) => onEvent('clean-keyboard:state', cb),
};

contextBridge.exposeInMainWorld('luma', api);
