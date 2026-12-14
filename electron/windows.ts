import fs from 'fs';
import path from 'path';
import { BrowserWindow, app, screen } from 'electron';
import {
  FileContextInfo,
  RingOpenPayload,
  ToastPayload,
  ToolRequest,
} from '../src/types/luma';

const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;

function getPreloadPath(): string {
  return path.join(__dirname, 'preload.js');
}

function getIconPath(): string | undefined {
  const candidates = [
    path.join(app.getAppPath(), 'assets', 'icon.png'),
    path.join(process.cwd(), 'assets', 'icon.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function loadRoute(win: BrowserWindow, hashRoute: string) {
  const cleanHash = hashRoute.startsWith('#') ? hashRoute : `#${hashRoute}`;
  if (DEV_SERVER_URL) {
    win.loadURL(`${DEV_SERVER_URL}${cleanHash}`);
  } else {
    const indexPath = path.join(app.getAppPath(), 'dist', 'index.html');
    win.loadFile(indexPath, { hash: cleanHash.replace(/^#/, '') });
  }
}

function makeBaseWebPrefs() {
  return {
    preload: getPreloadPath(),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: false,
  };
}

class WindowManager {
  ringWindow: BrowserWindow | null = null;
  dashboardWindow: BrowserWindow | null = null;
  toolWindow: BrowserWindow | null = null;
  toastWindow: BrowserWindow | null = null;
  screenshotWindow: BrowserWindow | null = null;
  floatWindow: BrowserWindow | null = null;
  shelfWindow: BrowserWindow | null = null;
  musicPillWindow: BrowserWindow | null = null;
  focusWindow: BrowserWindow | null = null;
  colorPickerWindow: BrowserWindow | null = null;
  cleanKeyboardWindow: BrowserWindow | null = null;

  private ringOpenedAt = 0;
  private toastTimer: NodeJS.Timeout | null = null;
  private pendingToolRequest: ToolRequest | null = null;
  private pendingFloatPayload: {
    filePath?: string;
    dataUrl?: string;
    textPreview?: string;
    kind: 'image' | 'pdf' | 'text' | 'file';
    name: string;
  } | null = null;

  initRingWindow() {
    if (this.ringWindow && !this.ringWindow.isDestroyed()) return;
    this.ringWindow = new BrowserWindow({
      width: 480,
      height: 480,
      show: false,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      hasShadow: false,
      thickFrame: false,
      backgroundColor: '#00000000',
      webPreferences: makeBaseWebPrefs(),
    });
    this.ringWindow.setAlwaysOnTop(true, 'screen-saver');
    loadRoute(this.ringWindow, '/ring');

    this.ringWindow.on('blur', () => {
      if (Date.now() - this.ringOpenedAt > 250) {
        this.hideRing();
      }
    });
  }

  showRing(payload: RingOpenPayload) {
    this.initRingWindow();
    if (!this.ringWindow) return;

    const winSize = 480;
    const half = winSize / 2;
    const display = screen.getDisplayNearestPoint(payload.cursor);
    const b = display.workArea;
    const x = Math.max(b.x, Math.min(b.x + b.width - winSize, Math.round(payload.cursor.x - half)));
    const y = Math.max(b.y, Math.min(b.y + b.height - winSize, Math.round(payload.cursor.y - half)));

    this.ringWindow.setBounds({ x, y, width: winSize, height: winSize });
    this.ringOpenedAt = Date.now();

    const sendPayload = () => {
      if (!this.ringWindow || this.ringWindow.isDestroyed()) return;
      this.ringWindow.webContents.send('ring:open', payload);
      this.ringWindow.show();
      this.ringWindow.focus();
    };

    if (this.ringWindow.webContents.isLoading()) {
      this.ringWindow.webContents.once('did-finish-load', sendPayload);
    } else {
      sendPayload();
    }
  }

  hideRing() {
    if (this.ringWindow && !this.ringWindow.isDestroyed() && this.ringWindow.isVisible()) {
      this.ringWindow.hide();
    }
  }

  openDashboard(tab?: string) {
    if (this.dashboardWindow && !this.dashboardWindow.isDestroyed()) {
      if (this.dashboardWindow.isMinimized()) this.dashboardWindow.restore();
      this.dashboardWindow.show();
      this.dashboardWindow.focus();
      if (tab) {
        this.dashboardWindow.webContents.send('dashboard:tab', tab);
      }
      return;
    }

    this.dashboardWindow = new BrowserWindow({
      width: 1120,
      height: 780,
      minWidth: 880,
      minHeight: 620,
      title: 'Luma Ring',
      icon: getIconPath(),
      backgroundColor: '#ffffff',
      autoHideMenuBar: true,
      webPreferences: makeBaseWebPrefs(),
    });
    loadRoute(this.dashboardWindow, '/dashboard');
  }

  openToolWindow(req: ToolRequest) {
    this.pendingToolRequest = req;
    this.hideRing();

    if (this.toolWindow && !this.toolWindow.isDestroyed()) {
      this.toolWindow.show();
      this.toolWindow.focus();
      this.toolWindow.webContents.send('tool:request', req);
      return;
    }

    this.toolWindow = new BrowserWindow({
      width: 720,
      height: 620,
      minWidth: 500,
      minHeight: 420,
      title: 'Luma Ring Tool',
      icon: getIconPath(),
      frame: false,
      transparent: false,
      backgroundColor: '#f5f5f7',
      roundedCorners: true,
      alwaysOnTop: false,
      webPreferences: makeBaseWebPrefs(),
    });

    loadRoute(this.toolWindow, '/tool');
    this.toolWindow.webContents.once('did-finish-load', () => {
      if (this.toolWindow && !this.toolWindow.isDestroyed() && this.pendingToolRequest) {
        this.toolWindow.webContents.send('tool:request', this.pendingToolRequest);
      }
    });
  }

  getPendingToolRequest(): ToolRequest | null {
    return this.pendingToolRequest;
  }

  showToast(toast: ToastPayload) {
    const primary = screen.getPrimaryDisplay().workArea;
    const width = 460;
    const height = 88;
    const x = Math.round(primary.x + (primary.width - width) / 2);
    const y = Math.round(primary.y + primary.height - height - 18);

    if (!this.toastWindow || this.toastWindow.isDestroyed()) {
      this.toastWindow = new BrowserWindow({
        width,
        height,
        x,
        y,
        show: false,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        focusable: false,
        hasShadow: false,
        backgroundColor: '#00000000',
        webPreferences: makeBaseWebPrefs(),
      });
      this.toastWindow.setAlwaysOnTop(true, 'screen-saver');
      loadRoute(this.toastWindow, '/toast');
      this.toastWindow.webContents.once('did-finish-load', () => {
        if (this.toastWindow && !this.toastWindow.isDestroyed()) {
          this.toastWindow.webContents.send('toast:show', toast);
          this.toastWindow.showInactive();
        }
      });
    } else {
      this.toastWindow.setBounds({ x, y, width, height });
      this.toastWindow.webContents.send('toast:show', toast);
      this.toastWindow.showInactive();
    }

    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      if (this.toastWindow && !this.toastWindow.isDestroyed()) {
        this.toastWindow.hide();
      }
    }, toast.undoId ? 8500 : 4800);
  }

  openScreenshot() {
    this.hideRing();
    if (this.screenshotWindow && !this.screenshotWindow.isDestroyed()) {
      this.screenshotWindow.focus();
      return;
    }
    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const { x, y, width, height } = display.bounds;

    this.screenshotWindow = new BrowserWindow({
      x,
      y,
      width,
      height,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      fullscreenable: false,
      backgroundColor: '#00000000',
      webPreferences: makeBaseWebPrefs(),
    });
    this.screenshotWindow.setAlwaysOnTop(true, 'screen-saver');
    loadRoute(this.screenshotWindow, '/screenshot');
  }

  openFloatPreview(payload: {
    filePath?: string;
    dataUrl?: string;
    textPreview?: string;
    kind: 'image' | 'pdf' | 'text' | 'file';
    name: string;
  }) {
    this.pendingFloatPayload = payload;
    this.hideRing();

    if (this.floatWindow && !this.floatWindow.isDestroyed()) {
      this.floatWindow.show();
      this.floatWindow.focus();
      this.floatWindow.webContents.send('float:payload', payload);
      return;
    }

    const primary = screen.getPrimaryDisplay().workArea;
    this.floatWindow = new BrowserWindow({
      width: 380,
      height: 440,
      x: primary.x + primary.width - 410,
      y: primary.y + 80,
      frame: false,
      alwaysOnTop: true,
      roundedCorners: true,
      backgroundColor: '#16171a',
      icon: getIconPath(),
      webPreferences: makeBaseWebPrefs(),
    });
    this.floatWindow.setAlwaysOnTop(true, 'floating');
    loadRoute(this.floatWindow, '/float');
    this.floatWindow.webContents.once('did-finish-load', () => {
      if (this.floatWindow && !this.floatWindow.isDestroyed() && this.pendingFloatPayload) {
        this.floatWindow.webContents.send('float:payload', this.pendingFloatPayload);
      }
    });
  }

  getPendingFloatPayload() {
    return this.pendingFloatPayload;
  }

  openFileShelf() {
    this.hideRing();
    if (this.shelfWindow && !this.shelfWindow.isDestroyed()) {
      this.shelfWindow.show();
      this.shelfWindow.focus();
      return;
    }
    const primary = screen.getPrimaryDisplay().workArea;
    this.shelfWindow = new BrowserWindow({
      width: 280,
      height: 360,
      x: primary.x + primary.width - 296,
      y: primary.y + Math.round((primary.height - 360) / 2),
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: false,
      resizable: true,
      backgroundColor: '#00000000',
      icon: getIconPath(),
      webPreferences: makeBaseWebPrefs(),
    });
    this.shelfWindow.setAlwaysOnTop(true, 'floating');
    loadRoute(this.shelfWindow, '/shelf');
  }

  openMusicPill(side: 'left' | 'right' = 'right') {
    this.hideRing();
    if (this.musicPillWindow && !this.musicPillWindow.isDestroyed()) {
      this.musicPillWindow.show();
      this.musicPillWindow.focus();
      return;
    }
    const primary = screen.getPrimaryDisplay().workArea;
    const width = 310;
    const height = 116;
    const x = side === 'left' ? primary.x + 12 : primary.x + primary.width - width - 12;
    const y = primary.y + 110;

    this.musicPillWindow = new BrowserWindow({
      width,
      height,
      x,
      y,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      hasShadow: false,
      backgroundColor: '#00000000',
      webPreferences: makeBaseWebPrefs(),
    });
    this.musicPillWindow.setAlwaysOnTop(true, 'floating');
    loadRoute(this.musicPillWindow, '/music');
  }

  openFocusBackdrop(): BrowserWindow {
    this.hideRing();
    if (this.focusWindow && !this.focusWindow.isDestroyed()) {
      this.focusWindow.showInactive();
      return this.focusWindow;
    }
    const primary = screen.getPrimaryDisplay().bounds;
    this.focusWindow = new BrowserWindow({
      x: primary.x,
      y: primary.y,
      width: primary.width,
      height: primary.height,
      frame: false,
      transparent: true,
      focusable: false,
      skipTaskbar: true,
      resizable: false,
      hasShadow: false,
      backgroundColor: '#00000000',
      webPreferences: makeBaseWebPrefs(),
    });
    this.focusWindow.setIgnoreMouseEvents(true);
    loadRoute(this.focusWindow, '/focus');
    return this.focusWindow;
  }

  closeFocusBackdrop() {
    if (this.focusWindow && !this.focusWindow.isDestroyed()) {
      this.focusWindow.close();
      this.focusWindow = null;
    }
  }

  openColorPicker() {
    this.hideRing();
    if (this.colorPickerWindow && !this.colorPickerWindow.isDestroyed()) {
      this.colorPickerWindow.focus();
      return;
    }
    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const { x, y, width, height } = display.bounds;

    this.colorPickerWindow = new BrowserWindow({
      x,
      y,
      width,
      height,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      backgroundColor: '#00000000',
      webPreferences: makeBaseWebPrefs(),
    });
    this.colorPickerWindow.setAlwaysOnTop(true, 'screen-saver');
    loadRoute(this.colorPickerWindow, '/colorpicker');
  }

  openCleanKeyboardOverlay(state: { active: boolean; expiresAt: number; lockMouse: boolean }) {
    this.hideRing();
    if (this.cleanKeyboardWindow && !this.cleanKeyboardWindow.isDestroyed()) {
      this.cleanKeyboardWindow.webContents.send('clean-keyboard:state', state);
      this.cleanKeyboardWindow.show();
      return;
    }
    const primary = screen.getPrimaryDisplay().workArea;
    const width = 420;
    const height = 190;
    this.cleanKeyboardWindow = new BrowserWindow({
      width,
      height,
      x: Math.round(primary.x + (primary.width - width) / 2),
      y: Math.round(primary.y + 44),
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      hasShadow: false,
      backgroundColor: '#00000000',
      webPreferences: makeBaseWebPrefs(),
    });
    this.cleanKeyboardWindow.setAlwaysOnTop(true, 'screen-saver');
    loadRoute(this.cleanKeyboardWindow, '/clean-keyboard');
    this.cleanKeyboardWindow.webContents.once('did-finish-load', () => {
      this.cleanKeyboardWindow?.webContents.send('clean-keyboard:state', state);
    });
  }

  closeCleanKeyboardOverlay() {
    if (this.cleanKeyboardWindow && !this.cleanKeyboardWindow.isDestroyed()) {
      this.cleanKeyboardWindow.close();
      this.cleanKeyboardWindow = null;
    }
  }

  broadcast(channel: string, payload: unknown) {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send(channel, payload);
      }
    }
  }
}

export const windowManager = new WindowManager();
export type { FileContextInfo };
