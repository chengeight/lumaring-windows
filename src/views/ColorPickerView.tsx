import React, { useEffect, useState } from 'react';
import { PixelColorSample } from '../types/luma';

export const ColorPickerView: React.FC = () => {
  const [sample, setSample] = useState<PixelColorSample | null>(null);

  useEffect(() => {
    document.body.classList.add('transparent-route');
    const tick = setInterval(() => {
      window.luma.sampleCursorColor().then(setSample).catch(() => {});
    }, 60);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') window.luma.closeCurrentWindow();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('transparent-route');
      clearInterval(tick);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div
      onClick={() => {
        if (sample) window.luma.pickColorDone(sample.hex);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        window.luma.closeCurrentWindow();
      }}
      style={{
        width: '100vw',
        height: '100vh',
        cursor: 'crosshair',
        background: 'rgba(0,0,0,0.02)',
        position: 'relative',
      }}
    >
      {sample && (
        <div
          style={{
            position: 'fixed',
            left: Math.min(window.innerWidth - 180, sample.x + 22),
            top: Math.min(window.innerHeight - 130, sample.y + 22),
            background: 'rgba(18, 19, 22, 0.94)',
            border: '1px solid rgba(255,255,255,0.22)',
            borderRadius: 16,
            padding: 10,
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            pointerEvents: 'none',
            boxShadow: '0 14px 32px rgba(0,0,0,0.4)',
          }}
        >
          <img
            src={`data:image/png;base64,${sample.patchBase64}`}
            alt="loupe"
            style={{
              width: 56,
              height: 56,
              imageRendering: 'pixelated',
              borderRadius: 10,
              border: '2px solid rgba(255,255,255,0.5)',
            }}
          />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 14, height: 14, borderRadius: 4, background: sample.hex, border: '1px solid rgba(255,255,255,0.4)' }} />
              <strong style={{ fontFamily: 'var(--mono)', fontSize: 13 }}>{sample.hex}</strong>
            </div>
            <div style={{ fontSize: 11, opacity: 0.68, marginTop: 3 }}>
              rgb({sample.r}, {sample.g}, {sample.b})
            </div>
            <div style={{ fontSize: 10.5, color: '#b8f25c', marginTop: 2 }}>点击复制色值 · Esc 退出</div>
          </div>
        </div>
      )}
    </div>
  );
};
