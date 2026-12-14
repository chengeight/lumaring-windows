import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import os from 'os';
import { AppSettings } from '../src/types/luma';

const defaultFavoriteFolders = () => {
  const candidates = [
    path.join(os.homedir(), 'Desktop'),
    path.join(os.homedir(), 'Downloads'),
    path.join(os.homedir(), 'Documents'),
    path.join(os.homedir(), 'Pictures'),
  ];
  return candidates.filter((p) => fs.existsSync(p));
};

export const DEFAULT_SETTINGS: AppSettings = {
  style: 'ring',
  material: 'frosted',
  accent: 'amber',
  customColor: '#b8f25c',
  language: 'zh',
  dragAltEnabled: true,
  doubleAltEnabled: false,
  globalShortcut: 'Alt+Space',
  launchAtLogin: false,
  favoriteFolders: defaultFavoriteFolders(),
  ffmpegPath: '',
  ringSize: 280,
  savedSignatureDataUrl: '',
  musicPillSide: 'right',
};

let cachedSettings: AppSettings | null = null;

function getSettingsPath(): string {
  if (process.env.LUMA_USER_DATA) {
    return path.join(process.env.LUMA_USER_DATA, 'luma-settings.json');
  }
  if (app && typeof app.getPath === 'function') {
    return path.join(app.getPath('userData'), 'luma-settings.json');
  }
  return path.join(os.homedir(), '.lumaring', 'luma-settings.json');
}

export function loadSettings(): AppSettings {
  if (cachedSettings) return cachedSettings;
  const filePath = getSettingsPath();
  try {
    if (fs.existsSync(filePath)) {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      cachedSettings = { ...DEFAULT_SETTINGS, ...raw };
      return cachedSettings!;
    }
  } catch {
    // ignore corrupt settings and recreate
  }
  cachedSettings = { ...DEFAULT_SETTINGS };
  saveSettings(cachedSettings);
  return cachedSettings;
}

export function saveSettings(patch: Partial<AppSettings>): AppSettings {
  const current = loadSettings();
  const next: AppSettings = { ...current, ...patch };
  cachedSettings = next;
  const filePath = getSettingsPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(next, null, 2), 'utf-8');
  return next;
}
