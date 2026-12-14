import { clipboard, nativeImage } from 'electron';
import { ClipboardItem } from '../../src/types/luma';
import { nativeBridge } from '../nativeBridge';

const MAX_ITEMS = 80;
let history: ClipboardItem[] = [];
let pasteQueue: ClipboardItem[] = [];
let paused = false;
let lastSignature = '';
let pollTimer: NodeJS.Timeout | null = null;
let onChangeCallback: ((data: { items: ClipboardItem[]; paused: boolean; queue: ClipboardItem[] }) => void) | null = null;

function notifyChange() {
  onChangeCallback?.({ items: history, paused, queue: pasteQueue });
}

function readClipboardFiles(): string[] {
  try {
    if (clipboard.has('FileNameW')) {
      const buf = clipboard.readBuffer('FileNameW');
      const str = buf.toString('utf16le').replace(/\0+$/, '');
      if (str && !str.includes('\0')) return [str];
    }
  } catch { }
  return [];
}

function pollClipboard() {
  if (paused) return;
  try {
    const files = readClipboardFiles();
    if (files.length > 0) {
      const sig = `files:${files.join('|')}`;
      if (sig !== lastSignature) {
        lastSignature = sig;
        pushItem({
          id: `cb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'files',
          files,
          preview: files.map((f) => f.split(/[\\/]/).pop()).join(', '),
          createdAt: Date.now(),
          starred: false,
        });
      }
      return;
    }

    const text = clipboard.readText();
    if (text && text.trim().length > 0) {
      const sig = `text:${text.slice(0, 500)}:${text.length}`;
      if (sig !== lastSignature) {
        lastSignature = sig;
        const isUrl = /^https?:\/\/\S+$/i.test(text.trim());
        pushItem({
          id: `cb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: isUrl ? 'link' : 'text',
          text,
          preview: text.trim().slice(0, 240),
          createdAt: Date.now(),
          starred: false,
        });
      }
      return;
    }

    const img = clipboard.readImage();
    if (!img.isEmpty()) {
      const size = img.getSize();
      const dataUrl = img.resize({ width: Math.min(size.width, 480) }).toDataURL();
      const sig = `img:${size.width}x${size.height}:${dataUrl.slice(-64)}`;
      if (sig !== lastSignature) {
        lastSignature = sig;
        pushItem({
          id: `cb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'image',
          imageDataUrl: img.toDataURL(),
          preview: `Image ${size.width} × ${size.height}`,
          createdAt: Date.now(),
          starred: false,
        });
      }
    }
  } catch {
    // ignore transient clipboard lock by another app
  }
}

function pushItem(item: ClipboardItem) {
  // Deduplicate identical recent unstarred text
  history = history.filter((h) => {
    if (h.starred) return true;
    if (item.type === 'text' || item.type === 'link') return h.text !== item.text;
    return true;
  });
  history.unshift(item);

  // Keep starred items + most recent items up to MAX_ITEMS
  const starred = history.filter((i) => i.starred);
  const unstarred = history.filter((i) => !i.starred).slice(0, Math.max(10, MAX_ITEMS - starred.length));
  history = [...starred, ...unstarred].sort((a, b) => b.createdAt - a.createdAt);
  notifyChange();
}

export function startClipboardWatcher(cb: (data: { items: ClipboardItem[]; paused: boolean; queue: ClipboardItem[] }) => void) {
  onChangeCallback = cb;
  if (!pollTimer) {
    pollTimer = setInterval(pollClipboard, 600);
  }
}

export function stopClipboardWatcher() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

export function getClipboardState() {
  return { items: history, paused, queue: pasteQueue };
}

export function toggleStarClipboard(id: string) {
  history = history.map((item) => (item.id === id ? { ...item, starred: !item.starred } : item));
  notifyChange();
}

export function deleteClipboardItem(id: string) {
  history = history.filter((item) => item.id !== id);
  pasteQueue = pasteQueue.filter((item) => item.id !== id);
  notifyChange();
}

export function clearUnstarredClipboard() {
  history = history.filter((item) => item.starred);
  notifyChange();
}

export function setClipboardPaused(next: boolean): boolean {
  paused = next;
  notifyChange();
  return paused;
}

export function copyClipboardItemToSystem(id: string) {
  const item = history.find((i) => i.id === id) || pasteQueue.find((i) => i.id === id);
  if (!item) return;
  if ((item.type === 'text' || item.type === 'link') && item.text !== undefined) {
    lastSignature = `text:${item.text.slice(0, 500)}:${item.text.length}`;
    clipboard.writeText(item.text);
  } else if (item.type === 'image' && item.imageDataUrl) {
    const img = nativeImage.createFromDataURL(item.imageDataUrl);
    clipboard.writeImage(img);
  }
}

export function enqueueClipboardItem(id: string): ClipboardItem[] {
  const item = history.find((i) => i.id === id);
  if (item && !pasteQueue.some((q) => q.id === id)) {
    pasteQueue.push(item);
    notifyChange();
  }
  return pasteQueue;
}

export async function pasteNextFromQueue(): Promise<{ remaining: number; pasted?: string }> {
  const next = pasteQueue.shift();
  if (!next) {
    notifyChange();
    return { remaining: 0 };
  }
  if ((next.type === 'text' || next.type === 'link') && next.text !== undefined) {
    lastSignature = `text:${next.text.slice(0, 500)}:${next.text.length}`;
    clipboard.writeText(next.text);
  } else if (next.type === 'image' && next.imageDataUrl) {
    clipboard.writeImage(nativeImage.createFromDataURL(next.imageDataUrl));
  }
  notifyChange();
  await nativeBridge.systemAction('paste_keys');
  return { remaining: pasteQueue.length, pasted: next.preview };
}

export function clearPasteQueue() {
  pasteQueue = [];
  notifyChange();
}
