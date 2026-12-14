# Luma Ring for Windows

> Open-source Windows 10/11 productivity radial menu & local utility suite inspired by [Luma Ring](https://lumaring.app/).  
> 100% local offline processing — **zero cloud uploads**.

---

## ✨ Features | 核心特性

- **Context-Aware Activation | 双模式极速呼出**
  - **Drag + `Alt`**: Drag any file or folder in Windows Explorer / Desktop and press `Alt` to open the matching radial menu right under your cursor (powered by a lightweight Win32 LL-hook & Shell COM helper).
  - **Global Shortcut (`Alt + Space`)**: Open **Quick Tools** anywhere with no selection, or auto-detect selected Explorer files.
  - **Double-Tap `Alt`** (optional): Tap `Alt` twice quickly to pop the ring.
- **5 Ring Styles × 3 Materials × Custom Accents | 高自由度外观定制**
  - **Styles**: `Ring`, `Solar`, `Glass`, `Liquid`, `Mono`
  - **Materials**: `Clear`, `Frosted`, `Solid`
  - **Accents**: `White`, `Champagne`, `Amber`, `Ice`, plus custom colour picker & orbiting satellite preset bubbles.
- **6 Specialized Rings | 六大工具环**
  - **Images (`sharp` + `jsqr`)**: Convert (PNG/JPG/WebP/AVIF/TIFF/ICO), Compress with live estimated output size, Background cutout/replace, Crop & Straighten dial, Annotate & Share Safely (EXIF/GPS strip + mosaic/blur), Resize, Collage, QR Reader.
  - **Video & Audio (`ffmpeg` / `ffprobe`)**: Convert, Compress to target MB (+ resolution / HEVC), Trim, Speed (`0.5×`–`2×`), Crop, Split, Join, Video-to-GIF (2-pass palette), Extract/Remove Audio, Save Frame, Normalize Audio.
  - **PDF (`@cantoo/pdf-lib` + offline `pdfjs-dist`)**: Merge, Split, Visual Page Organizer (reorder/rotate/delete), Sign & Fill (signature pad + text/date/check), Password Protect, Page Numbers, Compress, Export Pages to PNG/JPG, Copy All Text.
  - **Files & App Uninstaller**: Move/Copy with **1-click Undo Toast**, Folder Auto-Organize (preview + apply + Undo), Zip/Unzip, Docs/Images to PDF, Float Preview, LAN Quick Share, Windows Terminal, SHA-256 Info, and Registry + AppData Leftover Uninstaller (safe Recycle Bin cleanup).
  - **Quick Tools**: Searchable Clipboard History & Sequential Paste Queue, Area Screenshot (`W × H` live pixel badge), Focus Mode backdrop, Keep Awake (with low-battery guard), Clean Keyboard Lock (`Ctrl+Alt` 1.5s / `Esc × 5` safety unlock), Edge-Docked Music Pill, Magnified Color Picker, File Shelf, Windows Dark Mode toggle, Task View, Emoji Picker, Lock Screen.

---

## 🛠 Requirements | 环境要求

- **Windows 10 / 11 (x64)**
- **Node.js 20+**
- **Built-in .NET Framework 4.x (`csc.exe`)** at `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe` (included with Windows)
- **FFmpeg & FFprobe** installed on `PATH` or via WinGet (`winget install Gyan.FFmpeg`) — optional manual path setting in Dashboard

---

## 🚀 Quick Start | 快速开始

```bash
# 1. Install dependencies
npm install

# 2. Build native Win32 helper, Electron main/preload, and Vite renderer
npm run build

# 3. Launch app (or double-click Start-LumaRing.bat)
npm start

# 4. Run automated backend & helper smoke tests
npm test
```

---

## 📁 Project Structure | 目录结构

- `native/LumaRingHelper.cs` — C# Win32 low-level hook, Shell COM selection, Keep Awake, Clean Keyboard, Dark Mode, Eyedropper & Media helper
- `electron/` — Electron main process, window manager, persistent settings store, and local processing services (`imageService`, `mediaService`, `pdfService`, `filesService`, `clipboardService`)
- `src/` — React + TypeScript + Vite UI (`RadialWheel`, `DashboardView`, `RingOverlayView`, interactive tools & desktop overlays)
- `tests/services.test.ts` — Automated integration & smoke tests

---

## 📄 License

Licensed under the [MIT License](./LICENSE).
