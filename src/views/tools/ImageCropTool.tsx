import React, { useEffect, useState } from 'react';
import { FlipHorizontal, FlipVertical, RotateCw } from 'lucide-react';
import { ToolRequest } from '../../types/luma';

export const ImageCropTool: React.FC<{ req: ToolRequest }> = ({ req }) => {
  const [filePath, setFilePath] = useState(req.files[0]?.path || '');
  const [previewUrl, setPreviewUrl] = useState('');
  const [dims, setDims] = useState({ width: 0, height: 0 });
  const [angle, setAngle] = useState(0);
  const [rotate90, setRotate90] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [aspect, setAspect] = useState<'free' | '1:1' | '4:3' | '16:9'>('free');
  const [insetPct, setInsetPct] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!filePath) return;
    window.luma.imageGetPreviewDataUrl(filePath, 900).then(setPreviewUrl).catch(() => {});
    window.luma.imageGetInfo(filePath).then((info) => setDims({ width: info.width, height: info.height })).catch(() => {});
  }, [filePath]);

  const pickFile = async () => {
    const picked = await window.luma.selectFiles({
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }],
    });
    if (picked[0]) setFilePath(picked[0]);
  };

  const applyCrop = async () => {
    if (!filePath) return;
    setBusy(true);
    try {
      let crop: { left: number; top: number; width: number; height: number } | undefined;
      if (dims.width > 0 && dims.height > 0 && (aspect !== 'free' || insetPct > 0)) {
        const w = dims.width * (1 - insetPct / 100);
        const h = dims.height * (1 - insetPct / 100);
        let cw = w;
        let ch = h;
        if (aspect === '1:1') {
          const s = Math.min(w, h);
          cw = s;
          ch = s;
        } else if (aspect === '4:3') {
          if (w / h > 4 / 3) cw = h * (4 / 3);
          else ch = w * (3 / 4);
        } else if (aspect === '16:9') {
          if (w / h > 16 / 9) cw = h * (16 / 9);
          else ch = w * (9 / 16);
        }
        crop = {
          left: (dims.width - cw) / 2,
          top: (dims.height - ch) / 2,
          width: cw,
          height: ch,
        };
      }
      await window.luma.imageCropStraighten(filePath, { angle, rotate90, flipH, flipV, crop });
    } finally {
      setBusy(false);
    }
  };

  if (!filePath) {
    return (
      <div className="luma-card" style={{ textAlign: 'center', padding: 36 }}>
        <button type="button" className="luma-btn primary" onClick={pickFile}>选择图片…</button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ background: '#16171a', borderRadius: 16, padding: 18, display: 'grid', placeItems: 'center', minHeight: 270, overflow: 'hidden' }}>
        {previewUrl && (
          <img
            src={previewUrl}
            alt="crop preview"
            style={{
              maxWidth: '100%',
              maxHeight: 250,
              transform: `rotate(${rotate90 + angle}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1}) scale(${1 - insetPct / 100})`,
              transition: 'transform 0.14s ease-out',
              borderRadius: 6,
            }}
          />
        )}
      </div>

      <div style={{ background: '#ffffff', borderRadius: 16, padding: 16, border: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div className="luma-pill-tabs">
            {(['free', '1:1', '4:3', '16:9'] as const).map((a) => (
              <button key={a} type="button" className={`luma-pill-tab ${aspect === a ? 'active' : ''}`} onClick={() => setAspect(a)}>
                {a === 'free' ? '自由' : a}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="luma-btn" onClick={() => setRotate90((r) => (r + 90) % 360)}>
              <RotateCw size={14} /> 旋转 90°
            </button>
            <button type="button" className="luma-btn" onClick={() => setFlipH((v) => !v)}>
              <FlipHorizontal size={14} /> 水平翻转
            </button>
            <button type="button" className="luma-btn" onClick={() => setFlipV((v) => !v)}>
              <FlipVertical size={14} /> 垂直翻转
            </button>
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
            <span style={{ fontWeight: 650 }}>水平校正拨盘 (Straighten)</span>
            <span style={{ fontFamily: 'var(--mono)' }}>{angle.toFixed(1)}°</span>
          </div>
          <input
            type="range"
            min={-30}
            max={30}
            step={0.5}
            value={angle}
            onChange={(e) => setAngle(Number(e.target.value))}
            style={{ width: '100%', accentColor: 'var(--ink)' }}
          />
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
            <span style={{ fontWeight: 650 }}>边缘裁切缩进</span>
            <span>{insetPct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={40}
            value={insetPct}
            onChange={(e) => setInsetPct(Number(e.target.value))}
            style={{ width: '100%', accentColor: 'var(--ink)' }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button type="button" className="luma-btn" onClick={pickFile}>更换图片</button>
          <button type="button" className="luma-btn primary" disabled={busy} onClick={applyCrop}>
            {busy ? '正在处理…' : '保存裁剪副本 (保留原图)'}
          </button>
        </div>
      </div>
    </div>
  );
};
