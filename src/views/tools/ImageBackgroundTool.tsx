import React, { useEffect, useRef, useState } from 'react';
import { ToolRequest } from '../../types/luma';

export const ImageBackgroundTool: React.FC<{ req: ToolRequest }> = ({ req }) => {
  const [filePath, setFilePath] = useState(req.files[0]?.path || '');
  const [tolerance, setTolerance] = useState(34);
  const [bgType, setBgType] = useState<'transparent' | 'white' | 'dark' | 'lime' | 'custom'>('transparent');
  const [customBg, setCustomBg] = useState('#f5f5f7');
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!filePath) return;
    window.luma.imageGetPreviewDataUrl(filePath, 960).then((url) => {
      const img = new Image();
      img.onload = () => {
        sourceImgRef.current = img;
        renderCutout();
      };
      img.src = url;
    });
  }, [filePath]);

  const renderCutout = () => {
    const img = sourceImgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;

    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    // Sample 4 corners to estimate background color
    const corners = [
      0,
      (canvas.width - 1) * 4,
      (canvas.height - 1) * canvas.width * 4,
      (canvas.height * canvas.width - 1) * 4,
    ];
    let bgR = 0, bgG = 0, bgB = 0;
    for (const c of corners) {
      bgR += data[c];
      bgG += data[c + 1];
      bgB += data[c + 2];
    }
    bgR /= 4;
    bgG /= 4;
    bgB /= 4;

    const tolSq = tolerance * tolerance * 3;
    const softSq = (tolerance + 18) * (tolerance + 18) * 3;

    for (let i = 0; i < data.length; i += 4) {
      const dr = data[i] - bgR;
      const dg = data[i + 1] - bgG;
      const db = data[i + 2] - bgB;
      const distSq = dr * dr + dg * dg + db * db;
      if (distSq < tolSq) {
        data[i + 3] = 0;
      } else if (distSq < softSq) {
        const factor = (distSq - tolSq) / (softSq - tolSq);
        data[i + 3] = Math.round(data[i + 3] * factor);
      }
    }

    ctx.putImageData(imgData, 0, 0);

    if (bgType !== 'transparent') {
      const outCanvas = document.createElement('canvas');
      outCanvas.width = canvas.width;
      outCanvas.height = canvas.height;
      const octx = outCanvas.getContext('2d')!;
      octx.fillStyle =
        bgType === 'white'
          ? '#ffffff'
          : bgType === 'dark'
            ? '#131316'
            : bgType === 'lime'
              ? '#b8f25c'
              : customBg;
      octx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      octx.drawImage(canvas, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(outCanvas, 0, 0);
    }
  };

  useEffect(() => {
    renderCutout();
  }, [tolerance, bgType, customBg]);

  const handleSave = async () => {
    if (!canvasRef.current || !filePath) return;
    setBusy(true);
    try {
      await window.luma.imageSaveDataUrl(filePath, canvasRef.current.toDataURL('image/png'), 'cutout', true);
    } finally {
      setBusy(false);
    }
  };

  if (!filePath) {
    return (
      <div className="luma-card" style={{ textAlign: 'center', padding: 36 }}>
        <button
          type="button"
          className="luma-btn primary"
          onClick={async () => {
            const p = await window.luma.selectFiles({ filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
            if (p[0]) setFilePath(p[0]);
          }}
        >
          选择图片…
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          borderRadius: 16,
          padding: 16,
          display: 'grid',
          placeItems: 'center',
          minHeight: 270,
          backgroundImage:
            'linear-gradient(45deg, #e5e5ea 25%, transparent 25%), linear-gradient(-45deg, #e5e5ea 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e5ea 75%), linear-gradient(-45deg, transparent 75%, #e5e5ea 75%)',
          backgroundSize: '20px 20px',
          backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
          backgroundColor: '#ffffff',
        }}
      >
        <canvas ref={canvasRef} style={{ maxWidth: '100%', maxHeight: 250, objectFit: 'contain' }} />
      </div>

      <div style={{ background: '#fff', borderRadius: 16, padding: 16, border: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
            <span style={{ fontWeight: 650 }}>背景色容差 (边缘自动采样与羽化)</span>
            <span>{tolerance}</span>
          </div>
          <input type="range" min={5} max={90} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--ink)' }} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 650 }}>替换背景</span>
          <div className="luma-pill-tabs">
            {[
              { id: 'transparent' as const, label: '透明 PNG' },
              { id: 'white' as const, label: '纯白' },
              { id: 'dark' as const, label: '暗夜黑' },
              { id: 'lime' as const, label: 'Luma 绿' },
              { id: 'custom' as const, label: '自选色' },
            ].map((b) => (
              <button key={b.id} type="button" className={`luma-pill-tab ${bgType === b.id ? 'active' : ''}`} onClick={() => setBgType(b.id)}>
                {b.label}
              </button>
            ))}
          </div>
          {bgType === 'custom' && (
            <input type="color" value={customBg} onChange={(e) => setCustomBg(e.target.value)} />
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="luma-btn primary" disabled={busy} onClick={handleSave}>
            {busy ? '正在保存…' : '导出抠图结果 (PNG)'}
          </button>
        </div>
      </div>
    </div>
  );
};
