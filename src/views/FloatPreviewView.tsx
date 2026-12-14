import React, { useEffect, useState } from 'react';
import { FolderOpen, X } from 'lucide-react';

export const FloatPreviewView: React.FC = () => {
  const [payload, setPayload] = useState<{
    filePath?: string;
    dataUrl?: string;
    textPreview?: string;
    kind: 'image' | 'pdf' | 'text' | 'file';
    name: string;
  } | null>(null);
  const [opacity, setOpacity] = useState(1);

  useEffect(() => {
    window.luma.getFloatPayload().then((p) => p && setPayload(p));
  }, []);

  return (
    <div style={{ height: '100vh', background: '#16171a', color: '#fff', display: 'flex', flexDirection: 'column', opacity }}>
      <div
        className="drag-region"
        style={{
          height: 38,
          padding: '0 10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          flexShrink: 0,
        }}
      >
        <span style={{ fontSize: 12, fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 210 }}>
          📌 {payload?.name || 'Pinned'}
        </span>
        <div className="no-drag" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="range"
            min={0.35}
            max={1}
            step={0.05}
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
            title="透明度"
            style={{ width: 58, accentColor: '#b8f25c' }}
          />
          {payload?.filePath && (
            <button
              type="button"
              onClick={() => window.luma.showInExplorer(payload.filePath!)}
              style={{ border: 'none', background: 'rgba(255,255,255,0.12)', color: '#fff', borderRadius: 999, width: 24, height: 24, display: 'grid', placeItems: 'center', cursor: 'pointer' }}
            >
              <FolderOpen size={12} />
            </button>
          )}
          <button
            type="button"
            onClick={() => window.luma.closeCurrentWindow()}
            style={{ border: 'none', background: 'rgba(255,255,255,0.12)', color: '#fff', borderRadius: 999, width: 24, height: 24, display: 'grid', placeItems: 'center', cursor: 'pointer' }}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: 12, display: 'grid', placeItems: 'center' }}>
        {payload?.kind === 'image' && payload.dataUrl && (
          <img src={payload.dataUrl} alt={payload.name} style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 8, objectFit: 'contain' }} />
        )}
        {payload?.kind === 'text' && (
          <pre style={{ width: '100%', height: '100%', margin: 0, fontSize: 12, fontFamily: 'var(--mono)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: '#e5e5ea' }}>
            {payload.textPreview}
          </pre>
        )}
        {payload && payload.kind !== 'image' && payload.kind !== 'text' && (
          <div style={{ textAlign: 'center', opacity: 0.8, fontSize: 13 }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>{payload.name}</div>
            {payload.filePath && (
              <button type="button" className="luma-btn lime" onClick={() => window.luma.openPath(payload.filePath!)}>
                使用默认应用打开
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
