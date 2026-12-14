import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, PenTool, Pin, X } from 'lucide-react';

export const ScreenshotView: React.FC = () => {
  const [desktopUrl, setDesktopUrl] = useState('');
  const [scaleFactor, setScaleFactor] = useState(1);
  const [selecting, setSelecting] = useState(false);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const startRef = useRef({ x: 0, y: 0 });
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    document.body.classList.add('transparent-route');
    window.luma.captureDesktopForScreenshot().then((res) => {
      setDesktopUrl(res.dataUrl);
      setScaleFactor(res.scaleFactor || 1);
      const im = new Image();
      im.src = res.dataUrl;
      imgRef.current = im;
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') window.luma.closeCurrentWindow();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('transparent-route');
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const cropSelectionDataUrl = (): string | null => {
    if (!box || !imgRef.current || box.w < 4 || box.h < 4) return null;
    const img = imgRef.current;
    const canvas = document.createElement('canvas');
    const sx = Math.round(box.x * scaleFactor);
    const sy = Math.round(box.y * scaleFactor);
    const sw = Math.round(box.w * scaleFactor);
    const sh = Math.round(box.h * scaleFactor);
    canvas.width = sw;
    canvas.height = sh;
    canvas.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    return canvas.toDataURL('image/png');
  };

  const finish = async (mode: 'copy' | 'save' | 'annotate' | 'float') => {
    const dataUrl = cropSelectionDataUrl();
    if (!dataUrl) return;
    await window.luma.finishScreenshot({ mode, dataUrl });
  };

  return (
    <div
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        setSelecting(true);
        startRef.current = { x: e.clientX, y: e.clientY };
        setBox({ x: e.clientX, y: e.clientY, w: 0, h: 0 });
      }}
      onMouseMove={(e) => {
        if (!selecting) return;
        const x = Math.min(startRef.current.x, e.clientX);
        const y = Math.min(startRef.current.y, e.clientY);
        const w = Math.abs(e.clientX - startRef.current.x);
        const h = Math.abs(e.clientY - startRef.current.y);
        setBox({ x, y, w, h });
      }}
      onMouseUp={() => setSelecting(false)}
      style={{
        width: '100vw',
        height: '100vh',
        position: 'relative',
        cursor: 'crosshair',
        backgroundImage: desktopUrl ? `url(${desktopUrl})` : undefined,
        backgroundSize: '100% 100%',
        overflow: 'hidden',
      }}
    >
      {/* Dimmed overlay */}
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.38)', pointerEvents: 'none' }} />

      {/* Clear cutout selection */}
      {box && box.w > 2 && box.h > 2 && (
        <>
          <div
            style={{
              position: 'absolute',
              left: box.x,
              top: box.y,
              width: box.w,
              height: box.h,
              border: '2px solid #b8f25c',
              boxShadow: '0 0 0 9999px rgba(0,0,0,0.42)',
              backgroundImage: desktopUrl ? `url(${desktopUrl})` : undefined,
              backgroundPosition: `-${box.x}px -${box.y}px`,
              backgroundSize: '100vw 100vh',
              pointerEvents: 'none',
            }}
          />

          {/* Live W x H Pixel Badge */}
          <div
            style={{
              position: 'absolute',
              left: box.x,
              top: Math.max(8, box.y - 30),
              background: '#131316',
              color: '#b8f25c',
              padding: '3px 10px',
              borderRadius: 999,
              fontSize: 12,
              fontFamily: 'var(--mono)',
              fontWeight: 700,
              pointerEvents: 'none',
            }}
          >
            {Math.round(box.w * scaleFactor)} × {Math.round(box.h * scaleFactor)} px
          </div>

          {/* Action toolbar */}
          {!selecting && (
            <div
              style={{
                position: 'absolute',
                left: Math.min(window.innerWidth - 360, box.x),
                top: Math.min(window.innerHeight - 54, box.y + box.h + 10),
                background: 'rgba(18, 19, 22, 0.92)',
                backdropFilter: 'blur(14px)',
                border: '1px solid rgba(255,255,255,0.16)',
                borderRadius: 999,
                padding: '6px 10px',
                display: 'flex',
                gap: 6,
                zIndex: 10,
              }}
            >
              <button type="button" className="luma-btn lime" style={{ padding: '5px 11px', fontSize: 12 }} onClick={() => finish('copy')}>
                <Copy size={13} /> 复制
              </button>
              <button type="button" className="luma-btn" style={{ padding: '5px 11px', fontSize: 12 }} onClick={() => finish('save')}>
                <Download size={13} /> 保存
              </button>
              <button type="button" className="luma-btn" style={{ padding: '5px 11px', fontSize: 12 }} onClick={() => finish('annotate')}>
                <PenTool size={13} /> 标注
              </button>
              <button type="button" className="luma-btn" style={{ padding: '5px 11px', fontSize: 12 }} onClick={() => finish('float')}>
                <Pin size={13} /> 悬浮
              </button>
              <button type="button" className="luma-btn" style={{ padding: '5px 9px' }} onClick={() => window.luma.closeCurrentWindow()}>
                <X size={13} />
              </button>
            </div>
          )}
        </>
      )}

      {!box && (
        <div
          style={{
            position: 'absolute',
            top: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(18, 19, 22, 0.88)',
            color: '#fff',
            padding: '7px 16px',
            borderRadius: 999,
            fontSize: 13,
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Check size={14} color="#b8f25c" />
          拖动鼠标框选截图区域 · 按 Esc 退出
        </div>
      )}
    </div>
  );
};
