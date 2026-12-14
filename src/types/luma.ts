export type RingStyle = 'ring' | 'solar' | 'glass' | 'liquid' | 'mono';
export type RingMaterial = 'clear' | 'frosted' | 'solid';
export type AccentPreset = 'white' | 'champagne' | 'amber' | 'ice' | 'custom';
export type RingCategory = 'images' | 'video' | 'audio' | 'pdf' | 'files' | 'starter';
export type AppLanguage = 'zh' | 'en';

export interface RingSatellite {
  id: string;
  label: string;
  labelZh?: string;
  actionId: string;
  preset?: Record<string, unknown>;
}

export interface RingSlice {
  id: string;
  actionId: string;
  label: string;
  labelZh: string;
  subtitle: string;
  subtitleZh: string;
  icon: string;
  satellites?: RingSatellite[];
}

export interface RingDefinition {
  category: RingCategory;
  title: string;
  titleZh: string;
  contextHint: string;
  contextHintZh: string;
  slices: RingSlice[];
}

export interface AppSettings {
  style: RingStyle;
  material: RingMaterial;
  accent: AccentPreset;
  customColor: string;
  language: AppLanguage;
  dragAltEnabled: boolean;
  doubleAltEnabled: boolean;
  globalShortcut: string;
  launchAtLogin: boolean;
  favoriteFolders: string[];
  ffmpegPath: string;
  ringSize: number;
  savedSignatureDataUrl: string;
  musicPillSide: 'left' | 'right';
}

export interface FileContextInfo {
  path: string;
  name: string;
  size: number;
  ext: string;
  isDirectory: boolean;
  isApp: boolean;
}

export interface RingOpenPayload {
  category: RingCategory;
  files: FileContextInfo[];
  cursor: { x: number; y: number };
  mode: 'context' | 'starter' | 'preview';
}

export interface ToolRequest {
  toolId: string;
  category: RingCategory;
  files: FileContextInfo[];
  preset?: Record<string, unknown>;
}

export interface ClipboardItem {
  id: string;
  type: 'text' | 'link' | 'image' | 'files';
  text?: string;
  imageDataUrl?: string;
  files?: string[];
  preview: string;
  createdAt: number;
  starred: boolean;
}

export interface ToastPayload {
  id: string;
  title: string;
  subtitle?: string;
  undoId?: string;
  openPath?: string;
  kind?: 'success' | 'info' | 'warning' | 'error';
}

export interface MediaProbeResult {
  duration: number;
  width: number;
  height: number;
  videoCodec: string;
  audioCodec: string;
  bitrate: number;
  fileSize: number;
  hasAudio: boolean;
  hasVideo: boolean;
}

export interface OrganizePlanItem {
  sourcePath: string;
  fileName: string;
  category: string;
  targetDir: string;
  targetPath: string;
  size: number;
}

export interface OrganizePreview {
  folderPath: string;
  categories: Array<{ name: string; count: number; totalBytes: number }>;
  items: OrganizePlanItem[];
}

export interface InstalledAppInfo {
  id: string;
  name: string;
  publisher: string;
  version: string;
  installLocation: string;
  uninstallString: string;
  estimatedSizeKB: number;
}

export interface AppLeftoverItem {
  path: string;
  kind: string;
  sizeBytes: number;
}

export interface NowPlayingInfo {
  title: string;
  artist: string;
  source: string;
  isPlaying: boolean;
}

export interface PixelColorSample {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
  hex: string;
  patchBase64: string;
}

export interface LumaApi {
  getPlatform(): string;
  getPathForFile(file: File): string;
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
  detectFiles(paths: string[]): Promise<{ category: RingCategory; files: FileContextInfo[] }>;
  openRingPreview(category?: RingCategory, files?: string[]): Promise<void>;
  dismissRing(): Promise<void>;
  executeRingAction(payload: {
    actionId: string;
    category: RingCategory;
    files: string[];
    preset?: Record<string, unknown>;
  }): Promise<void>;
  openToolWindow(req: { toolId: string; category: RingCategory; files: string[]; preset?: Record<string, unknown> }): Promise<void>;
  closeCurrentWindow(): Promise<void>;
  getToolRequest(): Promise<ToolRequest | null>;
  selectFiles(opts?: { multiple?: boolean; directory?: boolean; filters?: { name: string; extensions: string[] }[] }): Promise<string[]>;
  saveFileDialog(opts?: { defaultPath?: string; filters?: { name: string; extensions: string[] }[] }): Promise<string | null>;
  showInExplorer(filePath: string): Promise<void>;
  openPath(targetPath: string): Promise<void>;
  copyText(text: string): Promise<void>;
  getSystemStatus(): Promise<{
    ffmpegFound: boolean;
    ffmpegPath: string;
    ffprobeFound: boolean;
    helperRunning: boolean;
    isDarkMode: boolean;
    keepAwakeActive: boolean;
    clipboardPaused: boolean;
    batteryPercent: number;
    onAcPower: boolean;
  }>;

  // Image APIs
  imageGetInfo(filePath: string): Promise<{ width: number; height: number; format: string; size: number; hasAlpha: boolean; hasExif: boolean }>;
  imageGetPreviewDataUrl(filePath: string, maxDim?: number): Promise<string>;
  imageConvert(paths: string[], format: string, quality?: number): Promise<{ outputs: string[]; undoId?: string }>;
  imageEstimateCompress(filePath: string, quality: number, format?: string): Promise<{ originalBytes: number; estimatedBytes: number; width: number; height: number; format: string }>;
  imageCompress(paths: string[], quality: number, targetBytes?: number, format?: string): Promise<{ outputs: string[]; savedBytes: number }>;
  imageResize(paths: string[], opts: { width?: number; height?: number; percent?: number; fit?: 'inside' | 'cover' | 'fill' }): Promise<{ outputs: string[] }>;
  imageCropStraighten(filePath: string, opts: { angle: number; crop?: { left: number; top: number; width: number; height: number }; rotate90: number; flipH: boolean; flipV: boolean }): Promise<{ output: string }>;
  imageSaveDataUrl(filePath: string, dataUrl: string, suffix?: string, stripMeta?: boolean): Promise<{ output: string }>;
  imageStripExif(paths: string[]): Promise<{ outputs: string[] }>;
  imageCreateCollage(paths: string[], opts: { columns: number; gap: number; bgColor: string }): Promise<{ output: string }>;
  imageReadQr(filePath: string): Promise<{ text: string | null }>;

  // Media (Video & Audio) APIs
  mediaProbe(filePath: string): Promise<MediaProbeResult>;
  mediaConvert(paths: string[], format: string): Promise<{ outputs: string[] }>;
  mediaCompressVideo(filePath: string, opts: { targetSizeMB: number; resolution: string; useHevc: boolean }): Promise<{ output: string; sizeBytes: number }>;
  mediaTrim(filePath: string, opts: { startSec: number; endSec: number }): Promise<{ output: string }>;
  mediaSpeed(filePath: string, opts: { speed: number; isAudioOnly: boolean }): Promise<{ output: string }>;
  mediaCropVideo(filePath: string, opts: { x: number; y: number; width: number; height: number }): Promise<{ output: string }>;
  mediaSplit(filePath: string, opts: { splitAtSec: number }): Promise<{ outputs: string[] }>;
  mediaJoin(paths: string[]): Promise<{ output: string }>;
  mediaToGif(filePath: string, opts: { startSec: number; endSec: number; fps: number; width: number }): Promise<{ output: string; sizeBytes: number }>;
  mediaExtractAudio(filePath: string, format: string): Promise<{ output: string }>;
  mediaRemoveAudio(filePath: string): Promise<{ output: string }>;
  mediaSaveFrame(filePath: string, timestampSec: number): Promise<{ output: string }>;
  mediaNormalizeAudio(filePath: string): Promise<{ output: string }>;
  onMediaProgress(cb: (data: { file: string; percent: number; label: string }) => void): () => void;

  // PDF APIs
  pdfGetInfo(filePath: string): Promise<{ pageCount: number; size: number; title: string }>;
  pdfReadBytes(filePath: string): Promise<Uint8Array>;
  pdfMerge(paths: string[]): Promise<{ output: string }>;
  pdfSplit(filePath: string, ranges: string): Promise<{ outputs: string[] }>;
  pdfOrganize(filePath: string, pages: Array<{ index: number; rotation: number }>): Promise<{ output: string }>;
  pdfSignAndFill(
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
  ): Promise<{ output: string }>;
  pdfProtect(filePath: string, userPassword: string, ownerPassword?: string): Promise<{ output: string }>;
  pdfAddPageNumbers(filePath: string, position: 'bottom-center' | 'bottom-right' | 'top-right', startAt?: number): Promise<{ output: string }>;
  pdfCompress(filePath: string): Promise<{ output: string; originalBytes: number; newBytes: number }>;
  pdfFromImages(paths: string[]): Promise<{ output: string }>;
  pdfSaveRenderedPage(pdfPath: string, pageNum: number, dataUrl: string, format: 'png' | 'jpg'): Promise<string>;

  // Files & Uninstaller APIs
  filesMove(paths: string[], destDir: string): Promise<{ moved: number; undoId: string }>;
  filesCopy(paths: string[], destDir: string): Promise<{ copied: number; undoId: string }>;
  filesZip(paths: string[]): Promise<{ output: string }>;
  filesUnzip(zipPath: string): Promise<{ outputDir: string }>;
  filesRename(filePath: string, newName: string): Promise<{ output: string }>;
  filesDuplicate(paths: string[]): Promise<{ outputs: string[] }>;
  filesInfo(filePath: string): Promise<{ name: string; path: string; size: number; createdAt: number; modifiedAt: number; ext: string; sha256: string; isDirectory: boolean }>;
  filesOpenTerminal(targetPath: string): Promise<void>;
  filesOrganizePreview(folderPath: string): Promise<OrganizePreview>;
  filesOrganizeApply(folderPath: string): Promise<{ moved: number; undoId: string }>;
  filesConvertDocToPdf(filePath: string): Promise<{ output: string }>;
  filesStartLanShare(filePath: string): Promise<{ url: string; qrSvg: string; fileName: string; size: number }>;
  filesStopLanShare(): Promise<void>;
  filesUndo(undoId: string): Promise<{ ok: boolean; message: string }>;
  appsListInstalled(): Promise<InstalledAppInfo[]>;
  appsScanLeftovers(appName: string, installLocation?: string): Promise<AppLeftoverItem[]>;
  appsUninstall(app: InstalledAppInfo | null, leftoverPaths: string[]): Promise<{ ok: boolean; trashedCount: number }>;

  // Clipboard & Paste Queue
  clipboardGetHistory(): Promise<{ items: ClipboardItem[]; paused: boolean; queue: ClipboardItem[] }>;
  clipboardToggleStar(id: string): Promise<void>;
  clipboardDelete(id: string): Promise<void>;
  clipboardClearUnstarred(): Promise<void>;
  clipboardSetPaused(paused: boolean): Promise<boolean>;
  clipboardCopyItem(id: string): Promise<void>;
  clipboardEnqueue(id: string): Promise<ClipboardItem[]>;
  clipboardPasteNextFromQueue(): Promise<{ remaining: number; pasted?: string }>;
  clipboardClearQueue(): Promise<void>;

  // System / Quick Tools
  setKeepAwake(active: boolean, durationMinutes?: number): Promise<{ active: boolean; expiresAt: number | null; batteryPercent: number; onAcPower: boolean }>;
  setCleanKeyboard(active: boolean, durationSec?: number, lockMouse?: boolean): Promise<void>;
  toggleDarkMode(): Promise<boolean>;
  toggleFocusMode(active?: boolean): Promise<boolean>;
  mediaControl(action: 'play_pause' | 'next' | 'prev' | 'mute'): Promise<void>;
  getNowPlaying(): Promise<NowPlayingInfo>;
  systemAction(action: 'lock_screen' | 'task_view' | 'emoji_picker'): Promise<void>;
  openScreenshot(): Promise<void>;
  captureDesktopForScreenshot(): Promise<{ dataUrl: string; width: number; height: number; scaleFactor: number }>;
  finishScreenshot(opts: { mode: 'copy' | 'save' | 'annotate' | 'float'; dataUrl: string }): Promise<void>;
  openFloatPreview(filePath?: string, dataUrl?: string): Promise<void>;
  getFloatPayload(): Promise<{ filePath?: string; dataUrl?: string; textPreview?: string; kind: 'image' | 'pdf' | 'text' | 'file'; name: string } | null>;
  openFileShelf(): Promise<void>;
  shelfGetFiles(): Promise<FileContextInfo[]>;
  shelfAddFiles(paths: string[]): Promise<FileContextInfo[]>;
  shelfRemoveFile(filePath: string): Promise<FileContextInfo[]>;
  shelfClear(): Promise<void>;
  openMusicPill(): Promise<void>;
  moveMusicPill(x: number, y: number, dockSide?: 'left' | 'right' | 'float'): Promise<void>;
  openColorPicker(): Promise<void>;
  sampleCursorColor(): Promise<PixelColorSample>;
  pickColorDone(hex: string): Promise<void>;

  // Event listeners
  onRingOpen(cb: (payload: RingOpenPayload) => void): () => void;
  onSettingsChanged(cb: (settings: AppSettings) => void): () => void;
  onToolRequest(cb: (req: ToolRequest) => void): () => void;
  onToast(cb: (toast: ToastPayload) => void): () => void;
  onClipboardUpdated(cb: (data: { items: ClipboardItem[]; paused: boolean; queue: ClipboardItem[] }) => void): () => void;
  onCleanKeyboardState(cb: (state: { active: boolean; expiresAt: number; lockMouse: boolean }) => void): () => void;
}

declare global {
  interface Window {
    luma: LumaApi;
  }
}
