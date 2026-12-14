import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  FolderPlus,
  Layers,
  Palette,
  Play,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { LumaLogo } from '../components/LumaLogo';
import { RadialWheel } from '../components/RadialWheel';
import { ACCENT_TOKENS, RING_CATEGORY_ORDER, RINGS } from '../data/rings';
import {
  AccentPreset,
  AppSettings,
  FileContextInfo,
  RingCategory,
  RingMaterial,
  RingSatellite,
  RingSlice,
  RingStyle,
} from '../types/luma';

const STYLES: Array<{ id: RingStyle; name: string; nameZh: string }> = [
  { id: 'ring', name: 'Ring', nameZh: '经典圆环' },
  { id: 'solar', name: 'Solar', nameZh: '星环轨道' },
  { id: 'glass', name: 'Glass', nameZh: '分片琉璃' },
  { id: 'liquid', name: 'Liquid', nameZh: '流光液态' },
  { id: 'mono', name: 'Mono', nameZh: '极简暗夜' },
];

const MATERIALS: Array<{ id: RingMaterial; name: string; nameZh: string }> = [
  { id: 'clear', name: 'Clear', nameZh: '清透' },
  { id: 'frosted', name: 'Frosted', nameZh: '磨砂' },
  { id: 'solid', name: 'Solid', nameZh: '实色' },
];

const ACCENTS: AccentPreset[] = ['white', 'champagne', 'amber', 'ice'];

export const DashboardView: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [tab, setTab] = useState<'rings' | 'looks' | 'settings'>('rings');
  const [activeCategory, setActiveCategory] = useState<RingCategory>('images');
  const [loadedFiles, setLoadedFiles] = useState<FileContextInfo[]>([]);
  const [hoveredSlice, setHoveredSlice] = useState<RingSlice | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [sysStatus, setSysStatus] = useState<{
    ffmpegFound: boolean;
    ffmpegPath: string;
    ffprobeFound: boolean;
    helperRunning: boolean;
    isDarkMode: boolean;
    keepAwakeActive: boolean;
    clipboardPaused: boolean;
    batteryPercent: number;
    onAcPower: boolean;
  } | null>(null);

  const refreshStatus = () => {
    window.luma.getSystemStatus().then(setSysStatus);
  };

  useEffect(() => {
    window.luma.getSettings().then(setSettings);
    refreshStatus();
    const off = window.luma.onSettingsChanged(setSettings);
    return () => off();
  }, []);

  if (!settings) return null;
  const zh = settings.language === 'zh';

  const patchSettings = async (patch: Partial<AppSettings>) => {
    const next = await window.luma.updateSettings(patch);
    setSettings(next);
  };

  const handleFilesLoaded = async (paths: string[]) => {
    if (paths.length === 0) return;
    const detected = await window.luma.detectFiles(paths);
    setLoadedFiles(detected.files);
    setActiveCategory(detected.category);
  };

  const handleSelectFiles = async () => {
    const paths = await window.luma.selectFiles({ multiple: true });
    await handleFilesLoaded(paths);
  };

  const handleSelectFolder = async () => {
    const paths = await window.luma.selectFiles({ directory: true });
    await handleFilesLoaded(paths);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const paths = Array.from(e.dataTransfer.files || [])
      .map((f) => window.luma.getPathForFile(f))
      .filter(Boolean);
    await handleFilesLoaded(paths);
  };

  const handleWheelSelect = (slice: RingSlice, sat?: RingSatellite) => {
    window.luma.executeRingAction({
      actionId: sat?.actionId || slice.actionId,
      category: activeCategory,
      files: loadedFiles.map((f) => f.path),
      preset: sat?.preset,
    });
  };

  const handleDropOnWheelSlice = async (droppedPaths: string[], slice: RingSlice, sat?: RingSatellite) => {
    const detected = await window.luma.detectFiles(droppedPaths);
    setLoadedFiles(detected.files);
    setActiveCategory(detected.category);
    window.luma.executeRingAction({
      actionId: sat?.actionId || slice.actionId,
      category: detected.category,
      files: detected.files.map((f) => f.path),
      preset: sat?.preset,
    });
  };

  const currentRing = RINGS[activeCategory];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--paper)', color: 'var(--ink)', display: 'flex', flexDirection: 'column' }}>
      {/* Mac-Notch-Inspired Floating Top Nav */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 28px',
          background: 'rgba(255,255,255,0.88)',
          backdropFilter: 'blur(16px)',
          borderBottom: '1px solid var(--line)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <LumaLogo size={34} />
          <div>
            <div style={{ fontWeight: 750, fontSize: 16, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
              Luma Ring <span style={{ color: 'var(--faint)', fontWeight: 500 }}>Windows</span>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              {zh ? '拖拽文件 + Alt，或按 Alt + Space 随时呼出' : 'Drag file + Alt, or press Alt + Space anywhere'}
            </div>
          </div>
        </div>

        {/* Night Pill Nav */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            background: 'var(--night)',
            padding: '5px 6px',
            borderRadius: 999,
            boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
          }}
        >
          {[
            { id: 'rings' as const, label: zh ? '六大圆环' : 'Rings', icon: <Layers size={14} /> },
            { id: 'looks' as const, label: zh ? '外观定制' : 'Looks', icon: <Palette size={14} /> },
            { id: 'settings' as const, label: zh ? '快捷键与系统' : 'Settings', icon: <Settings size={14} /> },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  border: 'none',
                  borderRadius: 999,
                  padding: '6px 14px',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: active ? 'var(--lime)' : 'transparent',
                  color: active ? 'var(--ink)' : 'rgba(255,255,255,0.78)',
                  transition: 'all 0.2s var(--ease-out)',
                }}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="luma-btn"
            onClick={() => patchSettings({ language: zh ? 'en' : 'zh' })}
          >
            {zh ? 'EN' : '中文'}
          </button>
          <button
            type="button"
            className="luma-btn lime"
            onClick={() =>
              window.luma.openRingPreview(
                activeCategory,
                loadedFiles.map((f) => f.path)
              )
            }
          >
            <Play size={13} />
            {zh ? '浮现圆环' : 'Pop Ring'}
          </button>
        </div>
      </header>

      <main style={{ maxWidth: 1060, width: '100%', margin: '0 auto', padding: '26px 28px 44px', flex: 1 }}>
        {/* TAB 1: RINGS PLAYGROUND */}
        {tab === 'rings' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            {/* Split-tone Headline */}
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--lime-ink)', marginBottom: 4 }}>
                  100% LOCAL · ZERO UPLOADS
                </div>
                <h1 style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em' }}>
                  Luma Ring <span style={{ color: 'var(--faint)', fontWeight: 600 }}>{zh ? '一环掌控全部。' : 'for everything.'}</span>
                </h1>
              </div>

              {/* 6 Ring Category Tabs */}
              <div className="luma-pill-tabs">
                {RING_CATEGORY_ORDER.map((cat) => {
                  const def = RINGS[cat];
                  return (
                    <button
                      key={cat}
                      type="button"
                      className={`luma-pill-tab ${activeCategory === cat ? 'active' : ''}`}
                      onClick={() => setActiveCategory(cat)}
                    >
                      {zh ? def.titleZh : def.title}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bento Main Area */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: 18 }}>
              {/* Interactive Wheel Showcase Card */}
              <div
                className="luma-card"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  position: 'relative',
                  minHeight: 440,
                  background: isDragOver
                    ? 'radial-gradient(circle at 50% 45%, rgba(184,242,92,0.28), #f5f5f7 70%)'
                    : 'radial-gradient(circle at 32% 38%, rgba(184,242,92,0.18), transparent 55%), radial-gradient(circle at 68% 60%, rgba(155,183,255,0.22), transparent 55%), var(--card)',
                  borderColor: isDragOver ? 'var(--lime-ink)' : 'var(--line)',
                  transition: 'all 0.22s var(--ease)',
                }}
              >
                <div style={{ position: 'absolute', top: 16, left: 18, right: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>
                    {zh ? currentRing.contextHintZh : currentRing.contextHint}
                  </span>
                  {loadedFiles.length > 0 && (
                    <button
                      type="button"
                      className="luma-btn"
                      style={{ padding: '4px 10px', fontSize: 11.5 }}
                      onClick={() => setLoadedFiles([])}
                    >
                      {zh ? `已载入 ${loadedFiles.length} 项 · 清除` : `${loadedFiles.length} loaded · Clear`}
                    </button>
                  )}
                </div>

                <RadialWheel
                  slices={currentRing.slices}
                  style={settings.style}
                  material={settings.material}
                  accent={settings.accent}
                  customColor={settings.customColor}
                  language={settings.language}
                  size={256}
                  contextFiles={loadedFiles}
                  contextLabel={zh ? currentRing.titleZh : currentRing.title}
                  showExternalLabels
                  onSelectSlice={handleWheelSelect}
                  onDropFilesOnSlice={handleDropOnWheelSlice}
                  onHoverChange={setHoveredSlice}
                />

                <div style={{ marginTop: 6, textAlign: 'center', minHeight: 24 }}>
                  {hoveredSlice ? (
                    <span style={{ fontSize: 13.5, color: 'var(--ink)' }}>
                      <strong>{zh ? hoveredSlice.labelZh : hoveredSlice.label}</strong>
                      <span style={{ color: 'var(--muted)', marginLeft: 8 }}>
                        {zh ? hoveredSlice.subtitleZh : hoveredSlice.subtitle}
                      </span>
                    </span>
                  ) : (
                    <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                      {zh ? '悬停扇区查看子工具 · 直接拖入文件或点击任意工具体验' : 'Hover slices for presets · Drop files here or click any tool'}
                    </span>
                  )}
                </div>
              </div>

              {/* Right Column: Drop Zone + Active Ring Tool List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* File Drop / Pick Card */}
                <div
                  className="luma-card"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={handleDrop}
                  style={{
                    background: '#ffffff',
                    borderStyle: 'dashed',
                    borderColor: isDragOver ? 'var(--ink)' : 'var(--line-2)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ fontWeight: 700, fontSize: 14.5 }}>
                      {zh ? '拖入文件或文件夹自动识别' : 'Drop files or folder to detect'}
                    </div>
                    <Upload size={16} color="var(--muted)" />
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.5 }}>
                    {loadedFiles.length > 0
                      ? loadedFiles.map((f) => f.name).join('、')
                      : zh
                        ? '支持图片、视频、音频、PDF、文档、文件夹或快捷方式。也可直接在资源管理器按住左键拖拽并按下 Alt 键！'
                        : 'Supports images, videos, audio, PDFs, folders or shortcuts. Or hold left-click dragging in Explorer and tap Alt!'}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
                    <button type="button" className="luma-btn primary" onClick={handleSelectFiles}>
                      {zh ? '选择文件…' : 'Select Files…'}
                    </button>
                    <button type="button" className="luma-btn" onClick={handleSelectFolder}>
                      {zh ? '选择文件夹…' : 'Select Folder…'}
                    </button>
                  </div>
                </div>

                {/* Quick Action List for Current Ring */}
                <div className="luma-card" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, padding: 16 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 4, display: 'flex', justifyContent: 'space-between' }}>
                    <span>{zh ? `${currentRing.titleZh} · 全部扇区` : `${currentRing.title} · Actions`}</span>
                    <span style={{ color: 'var(--faint)', fontSize: 12 }}>{currentRing.slices.length}</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {currentRing.slices.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleWheelSelect(s)}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: 14,
                          border: '1px solid var(--line)',
                          background: '#ffffff',
                          cursor: 'pointer',
                          transition: 'transform 0.15s var(--ease-out), border-color 0.15s',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--ink)')}
                        onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--line)')}
                      >
                        <div style={{ fontSize: 13, fontWeight: 650, color: 'var(--ink)' }}>
                          {zh ? s.labelZh : s.label}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {zh ? s.subtitleZh : s.subtitle}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Launch Strip for Windows Desktop Widgets */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
              {[
                {
                  title: zh ? '剪贴板队列' : 'Clipboard & Queue',
                  sub: zh ? '历史搜索与顺序连贴' : 'History & paste queue',
                  icon: <ClipboardList size={17} />,
                  action: () => window.luma.openToolWindow({ toolId: 'starter.clipboard', category: 'starter', files: [] }),
                },
                {
                  title: zh ? '区域截图' : 'Screenshot',
                  sub: zh ? '实时像素尺寸标注' : 'Live W×H area capture',
                  icon: <Sparkles size={17} />,
                  action: () => window.luma.openScreenshot(),
                },
                {
                  title: zh ? '文件中转暂存架' : 'File Shelf',
                  sub: zh ? '桌面边缘临时收纳' : 'Edge drag/drop shelf',
                  icon: <Layers size={17} />,
                  action: () => window.luma.openFileShelf(),
                },
                {
                  title: zh ? '音乐灵动胶囊' : 'Music Pill',
                  sub: zh ? '边缘吸附或拖拽悬浮球' : 'Edge bar & floating orb',
                  icon: <Zap size={17} />,
                  action: () => window.luma.openMusicPill(),
                },
              ].map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={card.action}
                  className="luma-card"
                  style={{
                    padding: '14px 16px',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 12,
                      background: '#ffffff',
                      border: '1px solid var(--line)',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    {card.icon}
                  </div>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 650 }}>{card.title}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{card.sub}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: LOOKS ("Make it yours") */}
        {tab === 'looks' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--faint)' }}>
                LOOKS
              </div>
              <h1 style={{ margin: '4px 0 6px', fontSize: 34, fontWeight: 800, letterSpacing: '-0.03em' }}>
                {zh ? '随心定制 ' : 'Make it '}
                <span style={{ color: 'var(--faint)', fontWeight: 600 }}>{zh ? '你的专属圆环。' : 'yours.'}</span>
              </h1>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>
                {zh ? '选择样式、材质与强调色，所有改动实时同步到桌面悬浮环。' : 'Pick a style, a material and an accent. The ring changes the moment you do.'}
              </p>
            </div>

            {/* Five Styles Gallery Card */}
            <div className="luma-card" style={{ padding: '28px 20px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(5, 1fr)',
                  gap: 12,
                  justifyItems: 'center',
                }}
              >
                {STYLES.map((st) => {
                  const selected = settings.style === st.id;
                  return (
                    <div
                      key={st.id}
                      onClick={() => patchSettings({ style: st.id })}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        cursor: 'pointer',
                        padding: '10px 6px',
                        borderRadius: 20,
                        background: selected ? '#ffffff' : 'transparent',
                        boxShadow: selected ? '0 8px 24px rgba(0,0,0,0.06), 0 0 0 2px var(--ink)' : 'none',
                        transition: 'all 0.2s var(--ease-out)',
                      }}
                    >
                      <RadialWheel
                        slices={RINGS.images.slices}
                        style={st.id}
                        material={settings.material}
                        accent={settings.accent}
                        customColor={settings.customColor}
                        language={settings.language}
                        size={148}
                        contextLabel="Compress"
                        onSelectSlice={() => patchSettings({ style: st.id })}
                      />
                      <span style={{ marginTop: -8, fontSize: 13, fontWeight: selected ? 700 : 550, color: selected ? 'var(--ink)' : 'var(--muted)' }}>
                        {zh ? st.nameZh : st.name}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div style={{ textAlign: 'center', marginTop: 18 }}>
                <div style={{ fontWeight: 700, fontSize: 15.5 }}>{zh ? '五种圆环形态' : 'Five styles'}</div>
                <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 3 }}>
                  {zh ? '经典滚轮、星环轨道、分片琉璃、流光液态与极简暗夜' : 'A classic wheel, orbiting balls, rounded tiles, a liquid rim or bare icons.'}
                </div>
              </div>
            </div>

            {/* Materials & Accents Bento Row */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
              {/* Three Materials */}
              <div
                className="luma-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  background:
                    'radial-gradient(circle at 38% 40%, rgba(184,242,92,0.34), transparent 58%), radial-gradient(circle at 64% 58%, rgba(120,196,255,0.32), transparent 58%), var(--card)',
                }}
              >
                <RadialWheel
                  slices={RINGS.images.slices}
                  style={settings.style}
                  material={settings.material}
                  accent={settings.accent}
                  customColor={settings.customColor}
                  language={settings.language}
                  size={186}
                  contextLabel={zh ? '材质预览' : 'Material'}
                  onSelectSlice={() => {}}
                />
                <div className="luma-pill-tabs" style={{ marginTop: -8 }}>
                  {MATERIALS.map((mat) => (
                    <button
                      key={mat.id}
                      type="button"
                      className={`luma-pill-tab ${settings.material === mat.id ? 'active' : ''}`}
                      onClick={() => patchSettings({ material: mat.id })}
                    >
                      {zh ? mat.nameZh : mat.name}
                    </button>
                  ))}
                </div>
                <div style={{ fontWeight: 700, fontSize: 15, marginTop: 14 }}>{zh ? '三种质感材质' : 'Three materials'}</div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2 }}>
                  {zh ? '清透、磨砂模糊与实色高对比' : 'Clear, frosted blur or solid opaque'}
                </div>
              </div>

              {/* Four Accents + Custom Colour */}
              <div
                className="luma-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  background:
                    'radial-gradient(circle at 36% 42%, rgba(255,159,67,0.28), transparent 58%), radial-gradient(circle at 66% 58%, rgba(184,242,92,0.28), transparent 58%), var(--card)',
                }}
              >
                <RadialWheel
                  slices={RINGS.images.slices}
                  style={settings.style}
                  material={settings.material}
                  accent={settings.accent}
                  customColor={settings.customColor}
                  language={settings.language}
                  size={186}
                  contextLabel={zh ? '主题色' : 'Accent'}
                  onSelectSlice={() => {}}
                />
                <div className="luma-pill-tabs" style={{ marginTop: -8, flexWrap: 'wrap', justifyContent: 'center' }}>
                  {ACCENTS.map((ac) => {
                    const tok = ACCENT_TOKENS[ac];
                    return (
                      <button
                        key={ac}
                        type="button"
                        className={`luma-pill-tab ${settings.accent === ac ? 'active' : ''}`}
                        onClick={() => patchSettings({ accent: ac })}
                      >
                        <span
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            background: tok.accent,
                            boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.2)',
                          }}
                        />
                        {zh ? tok.labelZh : tok.label}
                      </button>
                    );
                  })}
                  <label
                    className={`luma-pill-tab ${settings.accent === 'custom' ? 'active' : ''}`}
                    style={{ cursor: 'pointer' }}
                  >
                    <input
                      type="color"
                      value={settings.customColor}
                      onChange={(e) => patchSettings({ accent: 'custom', customColor: e.target.value })}
                      style={{ width: 14, height: 14, border: 'none', padding: 0, background: 'none', cursor: 'pointer' }}
                    />
                    {zh ? '自选' : 'Custom'}
                  </label>
                </div>
                <div style={{ fontWeight: 700, fontSize: 15, marginTop: 14 }}>{zh ? '四款预设与任意自定义色' : 'Four accents, or any colour'}</div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2 }}>
                  {zh ? '纯白、香槟金、琥珀橙、冰蓝或拾取任意色彩' : 'White, Champagne, Amber, Ice or custom hex'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SETTINGS & SHORTCUTS */}
        {tab === 'settings' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
            {/* Triggers & Shortcuts */}
            <div className="luma-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ fontWeight: 750, fontSize: 16 }}>{zh ? '呼出方式与快捷键' : 'Triggers & Shortcuts'}</div>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', background: '#fff', borderRadius: 14, border: '1px solid var(--line)' }}>
                <div>
                  <div style={{ fontWeight: 650, fontSize: 13.5 }}>{zh ? '拖拽文件 + Alt 键触发' : 'Drag file + Alt key'}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {zh ? '在资源管理器按住左键拖拽文件时按下 Alt 呼出上下文圆环' : 'Hold drag on Explorer/Desktop files and press Alt'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.dragAltEnabled}
                  onChange={(e) => patchSettings({ dragAltEnabled: e.target.checked })}
                  style={{ width: 18, height: 18, accentColor: 'var(--ink)' }}
                />
              </label>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', background: '#fff', borderRadius: 14, border: '1px solid var(--line)' }}>
                <div>
                  <div style={{ fontWeight: 650, fontSize: 13.5 }}>{zh ? '双击 Alt 键快速呼出' : 'Double-Tap Alt key'}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {zh ? '连按两次 Alt 键立即打开对应圆环' : 'Tap Alt twice quickly anywhere'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.doubleAltEnabled}
                  onChange={(e) => patchSettings({ doubleAltEnabled: e.target.checked })}
                  style={{ width: 18, height: 18, accentColor: 'var(--ink)' }}
                />
              </label>

              <div style={{ padding: '12px 14px', background: '#fff', borderRadius: 14, border: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontWeight: 650, fontSize: 13.5 }}>{zh ? '全局呼出快捷键' : 'Global Shortcut'}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>{zh ? '任意界面呼出快捷环或识别选中文件' : 'Open ring anywhere'}</div>
                </div>
                <select
                  className="luma-input"
                  style={{ width: 170 }}
                  value={settings.globalShortcut}
                  onChange={(e) => patchSettings({ globalShortcut: e.target.value })}
                >
                  <option value="Alt+Space">Alt + Space</option>
                  <option value="Ctrl+Alt+Space">Ctrl + Alt + Space</option>
                  <option value="Ctrl+Shift+Space">Ctrl + Shift + Space</option>
                  <option value="Alt+R">Alt + R</option>
                </select>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', background: '#fff', borderRadius: 14, border: '1px solid var(--line)' }}>
                <div>
                  <div style={{ fontWeight: 650, fontSize: 13.5 }}>{zh ? '开机自启动' : 'Launch at Windows Startup'}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>{zh ? '登录后静默驻留系统托盘' : 'Start silently in system tray'}</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.launchAtLogin}
                  onChange={(e) => patchSettings({ launchAtLogin: e.target.checked })}
                  style={{ width: 18, height: 18, accentColor: 'var(--ink)' }}
                />
              </label>
            </div>

            {/* Right: Favorite Folders & Engine Diagnostics */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="luma-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ fontWeight: 750, fontSize: 16 }}>{zh ? '常用目标文件夹' : 'Favorite Folders'}</div>
                  <button
                    type="button"
                    className="luma-btn"
                    onClick={async () => {
                      const dirs = await window.luma.selectFiles({ directory: true });
                      if (dirs[0] && !settings.favoriteFolders.includes(dirs[0])) {
                        patchSettings({ favoriteFolders: [...settings.favoriteFolders, dirs[0]] });
                      }
                    }}
                  >
                    <FolderPlus size={14} />
                    {zh ? '添加' : 'Add'}
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 150, overflowY: 'auto' }}>
                  {settings.favoriteFolders.map((dir) => (
                    <div
                      key={dir}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        borderRadius: 10,
                        background: '#fff',
                        border: '1px solid var(--line)',
                        fontSize: 12.5,
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{dir}</span>
                      <button
                        type="button"
                        onClick={() => patchSettings({ favoriteFolders: settings.favoriteFolders.filter((d) => d !== dir) })}
                        style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--muted)' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Engine Status */}
              <div className="luma-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ fontWeight: 750, fontSize: 16 }}>{zh ? '本地引擎状态' : 'Local Engines'}</div>
                  <button type="button" className="luma-btn" onClick={refreshStatus}>
                    {zh ? '刷新检测' : 'Refresh'}
                  </button>
                </div>
                {sysStatus && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: '#fff', borderRadius: 10 }}>
                      <span>Win32 Native Helper (LumaRingHelper.exe)</span>
                      <span style={{ color: sysStatus.helperRunning ? 'var(--lime-ink)' : '#c0392b', fontWeight: 650, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <CheckCircle2 size={14} />
                        {sysStatus.helperRunning ? (zh ? '运行中' : 'Active') : (zh ? '未连接' : 'Stopped')}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: '#fff', borderRadius: 10 }}>
                      <span>FFmpeg / FFprobe (音视频处理)</span>
                      <span style={{ color: sysStatus.ffmpegFound ? 'var(--lime-ink)' : '#c0392b', fontWeight: 650 }}>
                        {sysStatus.ffmpegFound ? (zh ? '已就绪' : 'Ready') : (zh ? '未检测到' : 'Missing')}
                      </span>
                    </div>
                    {sysStatus.ffmpegPath && (
                      <div style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--mono)', wordBreak: 'break-all' }}>
                        {sysStatus.ffmpegPath}
                      </div>
                    )}
                    <button
                      type="button"
                      className="luma-btn"
                      onClick={async () => {
                        const res = await window.luma.selectFiles({ filters: [{ name: 'ffmpeg.exe', extensions: ['exe'] }] });
                        if (res[0]) {
                          await patchSettings({ ffmpegPath: res[0] });
                          refreshStatus();
                        }
                      }}
                    >
                      <Plus size={14} />
                      {zh ? '手动指定 ffmpeg.exe 路径' : 'Locate ffmpeg.exe manually'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
