import { ChildProcessWithoutNullStreams, spawn } from 'child_process';
import EventEmitter from 'events';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import { NowPlayingInfo, PixelColorSample } from '../src/types/luma';

interface PendingReq {
  resolve: (data: Record<string, unknown>) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

class NativeBridge extends EventEmitter {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private buffer = '';
  private pending = new Map<string, PendingReq>();
  private reqCounter = 0;
  private stopping = false;
  private ready = false;

  getHelperPath(): string {
    const devPath = path.join(app.getAppPath(), 'native', 'LumaRingHelper.exe');
    if (fs.existsSync(devPath)) return devPath;
    const cwdPath = path.join(process.cwd(), 'native', 'LumaRingHelper.exe');
    if (fs.existsSync(cwdPath)) return cwdPath;
    const resPath = path.join(process.resourcesPath || '', 'native', 'LumaRingHelper.exe');
    return resPath;
  }

  isRunning(): boolean {
    return Boolean(this.proc && !this.proc.killed && this.ready);
  }

  start(): void {
    if (this.proc) return;
    const exePath = this.getHelperPath();
    if (!fs.existsSync(exePath)) {
      console.warn('[NativeBridge] LumaRingHelper.exe not found at:', exePath);
      return;
    }

    this.stopping = false;
    this.proc = spawn(exePath, [], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    this.proc.stdout.setEncoding('utf-8');
    this.proc.stdout.on('data', (chunk: string) => {
      this.buffer += chunk;
      let idx: number;
      while ((idx = this.buffer.indexOf('\n')) !== -1) {
        const line = this.buffer.slice(0, idx).trim();
        this.buffer = this.buffer.slice(idx + 1);
        if (!line) continue;
        this.handleLine(line);
      }
    });

    this.proc.stderr.on('data', (d) => {
      console.error('[NativeBridge stderr]', d.toString());
    });

    this.proc.on('exit', () => {
      this.ready = false;
      this.proc = null;
      for (const [id, p] of this.pending.entries()) {
        clearTimeout(p.timer);
        p.reject(new Error('Native helper exited'));
        this.pending.delete(id);
      }
      if (!this.stopping) {
        setTimeout(() => this.start(), 1500);
      }
    });
  }

  stop(): void {
    this.stopping = true;
    if (this.proc) {
      try {
        this.proc.stdin.write(JSON.stringify({ id: 'quit', type: 'quit' }) + '\n');
      } catch { }
      setTimeout(() => {
        if (this.proc) {
          try {
            this.proc.kill();
          } catch { }
          this.proc = null;
        }
      }, 300);
    }
  }

  private handleLine(line: string) {
    try {
      const msg = JSON.parse(line) as Record<string, unknown>;
      if (msg.event) {
        if (msg.event === 'ready') {
          this.ready = true;
        }
        this.emit(String(msg.event), msg);
        return;
      }
      if (msg.id && typeof msg.id === 'string') {
        const req = this.pending.get(msg.id);
        if (req) {
          clearTimeout(req.timer);
          this.pending.delete(msg.id);
          req.resolve(msg);
        }
      }
    } catch (err) {
      console.error('[NativeBridge parse error]', err, line);
    }
  }

  sendCommand<T = Record<string, unknown>>(type: string, payload: Record<string, unknown> = {}, timeoutMs = 4000): Promise<T> {
    if (!this.proc) {
      this.start();
    }
    if (!this.proc || !this.proc.stdin.writable) {
      return Promise.reject(new Error('Native helper not running'));
    }

    const id = `req_${++this.reqCounter}`;
    const msg = JSON.stringify({ id, type, ...payload }) + '\n';

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Native command "${type}" timed out`));
      }, timeoutMs);

      this.pending.set(id, {
        resolve: (data) => resolve(data as T),
        reject,
        timer,
      });

      try {
        this.proc!.stdin.write(msg, 'utf-8');
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err as Error);
      }
    });
  }

  async setConfig(dragAltEnabled: boolean, doubleAltEnabled: boolean) {
    return this.sendCommand('set_config', { dragAltEnabled, doubleAltEnabled }).catch(() => null);
  }

  async getExplorerSelection(): Promise<{ files: string[]; cursor: { x: number; y: number }; isExplorerForeground: boolean }> {
    try {
      const res = await this.sendCommand<{
        files?: string[];
        cursor?: { x: number; y: number };
        isExplorerForeground?: boolean;
      }>('get_explorer_selection');
      return {
        files: Array.isArray(res.files) ? res.files : [],
        cursor: res.cursor || { x: 500, y: 400 },
        isExplorerForeground: Boolean(res.isExplorerForeground),
      };
    } catch {
      return { files: [], cursor: { x: 500, y: 400 }, isExplorerForeground: false };
    }
  }

  async setKeepAwake(active: boolean) {
    return this.sendCommand<{ active: boolean; batteryPercent: number; onAcPower: boolean }>('set_keep_awake', { active });
  }

  async getPowerStatus() {
    return this.sendCommand<{ active: boolean; batteryPercent: number; onAcPower: boolean }>('get_power_status').catch(() => ({
      active: false,
      batteryPercent: 100,
      onAcPower: true,
    }));
  }

  async setCleanKeyboard(active: boolean, durationSec = 60, lockMouse = false) {
    return this.sendCommand('set_clean_keyboard', { active, durationSec, lockMouse });
  }

  async getDarkMode(): Promise<boolean> {
    try {
      const res = await this.sendCommand<{ isDark: boolean }>('get_dark_mode');
      return Boolean(res.isDark);
    } catch {
      return false;
    }
  }

  async toggleDarkMode(): Promise<boolean> {
    const res = await this.sendCommand<{ isDark: boolean }>('toggle_dark_mode');
    return Boolean(res.isDark);
  }

  async mediaCommand(action: 'play_pause' | 'next' | 'prev' | 'mute') {
    return this.sendCommand('media_command', { action });
  }

  async getNowPlaying(): Promise<NowPlayingInfo> {
    try {
      const res = await this.sendCommand<NowPlayingInfo>('get_now_playing');
      return {
        title: res.title || 'No Media Playing',
        artist: res.artist || '',
        source: res.source || 'System',
        isPlaying: Boolean(res.isPlaying),
      };
    } catch {
      return { title: 'No Media Playing', artist: '', source: 'System', isPlaying: false };
    }
  }

  async systemAction(action: 'lock_screen' | 'task_view' | 'emoji_picker' | 'paste_keys') {
    return this.sendCommand('system_action', { action });
  }

  async getPixelColor(): Promise<PixelColorSample> {
    return this.sendCommand<PixelColorSample>('get_pixel_color');
  }

  async positionBehindForeground(hwndBuf: Buffer, active: boolean) {
    // Win32 HWND is little-endian pointer-sized integer (64-bit on x64)
    const hwndVal = hwndBuf.length >= 8 ? Number(hwndBuf.readBigInt64LE(0)) : hwndBuf.readInt32LE(0);
    return this.sendCommand('position_behind_foreground', { hwnd: hwndVal, active }).catch(() => null);
  }
}

export const nativeBridge = new NativeBridge();
