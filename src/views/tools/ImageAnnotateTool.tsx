import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Circle, EyeOff, Pen, ShieldCheck, Square, Type, Undo2 } from 'lucide-react';
import { ToolRequest } from '../../types/luma';

type DrawMode = 'arrow' | 'rect' | 'circle' | 'pen' | 'blur' | 'text';

export const ImageAnnotateTool: React.FC<{ req: ToolRequest }> = ({ req }) => {
  const isShareSafely = req.toolId === 'image.shareSafely';
  const [filePath, setFilePath] = useState(req.files[0]?.path || '');
  const [mode, setMode] = useState<DrawMode>(isShareSafely ? 'blur' : 'arrow');
  const [color, setColor] = useState('#ff4d4f');
  const [stripExif, setStripExif] = useState(true);
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseImgRef = useRef<HTMLImageElement | null>(null);
  const historyRef = useRef<ImageData[]>([]);
  const drawingRef = useRef(false);
  const startPtRef = useRef({ x: 0, y: 0 });
  const snapshotRef = useRef<ImageData | null>(null);

  useEffect(() => {
    if (!filePath) return;
    window.luma.imageGetPreviewDataUrl(filePath, 1400).then((url) => {
      const img = new Image();
      img.onload = () => {
        baseImgRef.current = img;
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        historyRef.current = [ctx.getImageData(0, 0, canvas.width, canvas.height)];
      };
      img.src = url;
    });
  }, [filePath]);

  const getCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const applyPixelateSpot = (ctx: CanvasRenderingContext2D, x: number, y: number, radius = 22) => {
    const block = 10;
    const sx = Math.max(0, Math.floor(x - radius));
    const sy = Math.max(0, Math.floor(y - radius));
    const sw = Math.min(ctx.canvas.width - sx, radius * 2);
    const sh = Math.min(ctx.canvas.height - sy, radius * 2);
    if (sw <= 0 || sh <= 0) return;

    const imgData = ctx.getImageData(sx, sy, sw, sh);
    for (let py = 0; py < sh; py += block) {
      for (let px = 0; px < sw; px += block) {
        const idx = (py * sw + px) * 4;
        ctx.fillStyle = `rgb(${imgData.data[idx]},${imgData.data[idx + 1]},${imgData.data[idx + 2]})`;
        ctx.fillRect(sx + px, sy + py, block, block);
      }
    }
  };

  const onMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const pt = getCoords(e);

    if (mode === 'text') {
      const text = window.prompt('输入标注文字：');
      if (text) {
        ctx.font = `bold ${Math.max(20, Math.round(canvas.width * 0.032))}px Segoe UI, sans-serif`;
        ctx.fillStyle = color;
        ctx.fillText(text, pt.x, pt.y);
        historyRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
      }
      return;
    }

    drawingRef.current = true;
    startPtRef.current = pt;
    snapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);

    if (mode === 'pen') {
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(4, canvas.width * 0.005);
      ctx.lineCap = 'round';
    } else if (mode === 'blur') {
      applyPixelateSpot(ctx, pt.x, pt.y);
    }
  };

  const onMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d')!;
    const pt = getCoords(e);

    if (mode === 'pen') {
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      return;
    }
    if (mode === 'blur') {
      applyPixelateSpot(ctx, pt.x, pt.y);
      return;
    }

    if (snapshotRef.current) {
      ctx.putImageData(snapshotRef.current, 0, 0);
    }
    const sx = startPtRef.current.x;
    const sy = startPtRef.current.y;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(4, canvas.width * 0.005);
    ctx.lineCap = 'round';

    if (mode === 'rect') {
      ctx.strokeRect(sx, sy, pt.x - sx, pt.y - sy);
    } else if (mode === 'circle') {
      const rx = Math.abs(pt.x - sx) / 2;
      const ry = Math.abs(pt.y - sy) / 2;
      ctx.beginPath();
      ctx.ellipse((sx + pt.x) / 2, (sy + pt.y) / 2, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (mode === 'arrow') {
      const head = Math.max(14, canvas.width * 0.022);
      const ang = Math.atan2(pt.y - sy, pt.x - sx);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(pt.x, pt.y);
      ctx.lineTo(pt.x - head * Math.cos(ang - Math.PI / 6), pt.y - head * Math.sin(ang - Math.PI / 6));
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - head * Math.cos(ang + Math.PI / 6), pt.y - head * Math.sin(ang + Math.PI / 6));
      ctx.stroke();
    }
  };

  const onMouseUp = () => {
    if (!drawingRef.current || !canvasRef.current) return;
    drawingRef.current = false;
    const ctx = canvasRef.current.getContext('2d')!;
    historyRef.current.push(ctx.getImageData(0, 0, canvasRef.current.width, canvasRef.current.height));
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || historyRef.current.length <= 1) return;
    historyRef.current.pop();
    const prev = historyRef.current[historyRef.current.length - 1];
    canvas.getContext('2d')!.putImageData(prev, 0, 0);
  };

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !filePath) return;
    setBusy(true);
    try {
      const dataUrl = canvas.toDataURL('image/png');
      await window.luma.imageSaveDataUrl(filePath, dataUrl, isShareSafely ? 'safe' : 'annotated', stripExif);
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, background: '#fff', padding: '8px 12px', borderRadius: 14, border: '1px solid var(--line)' }}>
        <div className="luma-pill-tabs">
          {[
            { id: 'arrow' as const, icon: <ArrowUpRight size={14} />, label: '箭头' },
            { id: 'rect' as const, icon: <Square size={14} />, label: '框选' },
            { id: 'circle' as const, icon: <Circle size={14} />, label: '圆圈' },
            { id: 'pen' as const, icon: <Pen size={14} />, label: '画笔' },
            { id: 'blur' as const, icon: <EyeOff size={14} />, label: '打码' },
            { id: 'text' as const, icon: <Type size={14} />, label: '文字' },
          ].map((t) => (
            <button key={t.id} type="button" className={`luma-pill-tab ${mode === t.id ? 'active' : ''}`} onClick={() => setMode(t.id)}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {['#ff4d4f', '#ff9f43', '#b8f25c', '#3b82f6', '#131316'].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              style={{
                width: 20,
                height: 20,
                borderRadius: '50%',
                border: color === c ? '2px solid var(--ink)' : '1px solid var(--line-2)',
                background: c,
                cursor: 'pointer',
              }}
            />
          ))}
          <button type="button" className="luma-btn" style={{ padding: '5px 10px' }} onClick={handleUndo}>
            <Undo2 size={14} /> 撤销
          </button>
        </div>
      </div>

      <div style={{ background: '#16171a', borderRadius: 16, padding: 12, display: 'grid', placeItems: 'center', maxHeight: 360, overflow: 'auto' }}>
        <canvas
          ref={canvasRef}
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={onMouseUp}
          onMouseLeave={onMouseUp}
          style={{ maxWidth: '100%', maxHeight: 330, cursor: 'crosshair', borderRadius: 8 }}
        />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#fff', padding: '10px 14px', borderRadius: 14, border: '1px solid var(--line)' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={stripExif} onChange={(e) => setStripExif(e.target.checked)} />
          <ShieldCheck size={15} color="var(--lime-ink)" />
          <span>保存时抹除 EXIF 相机与 GPS 定位信息</span>
        </label>
        <div style={{ display: 'flex', gap: 8 }}>
          {req.files.length > 0 && (
            <button
              type="button"
              className="luma-btn"
              onClick={() => window.luma.imageStripExif(req.files.map((f) => f.path))}
            >
              仅抹除 EXIF
            </button>
          )}
          <button type="button" className="luma-btn primary" disabled={busy} onClick={handleSave}>
            {busy ? '正在导出…' : isShareSafely ? '保存安全分享副本' : '保存标注副本'}
          </button>
        </div>
      </div>
    </div>
  );
};
