import React, { useEffect, useState } from 'react';
import { ToolRequest } from '../../types/luma';

function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

export const ImageCompressTool: React.FC<{ req: ToolRequest }> = ({ req }) => {
  const [files, setFiles] = useState(req.files.map((f) => f.path));
  const [quality, setQuality] = useState(76);
  const [format, setFormat] = useState('jpeg');
  const [targetKB, setTargetKB] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [est, setEst] = useState<{ originalBytes: number; estimatedBytes: number; width: number; height: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const primary = files[0];

  useEffect(() => {
    if (!primary) return;
    window.luma.imageGetPreviewDataUrl(primary, 600).then(setPreviewUrl).catch(() => {});
  }, [primary]);

  useEffect(() => {
    if (!primary) return;
    const t = setTimeout(() => {
      window.luma.imageEstimateCompress(primary, quality, format).then(setEst).catch(() => {});
    }, 120);
    return () => clearTimeout(t);
  }, [primary, quality, format]);

  const pickFiles = async () => {
    const picked = await window.luma.selectFiles({
      multiple: true,
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'bmp', 'tiff'] }],
    });
    if (picked.length > 0) setFiles(picked);
  };

  const runCompress = async () => {
    if (files.length === 0) return;
    setBusy(true);
    try {
      const targetBytes = targetKB ? Math.round(Number(targetKB) * 1024) : undefined;
      await window.luma.imageCompress(files, quality, targetBytes, format);
    } finally {
      setBusy(false);
    }
  };

  if (!primary) {
    return (
      <div className="luma-card" style={{ textAlign: 'center', padding: 36 }}>
        <p style={{ color: 'var(--muted)' }}>未选择图片文件</p>
        <button type="button" className="luma-btn primary" onClick={pickFiles}>选择图片…</button>
      </div>
    );
  }

  const ratio = est && est.originalBytes > 0 ? Math.round((1 - est.estimatedBytes / est.originalBytes) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <div style={{ background: '#ffffff', borderRadius: 16, padding: 12, border: '1px solid var(--line)', display: 'grid', placeItems: 'center', minHeight: 220 }}>
          {previewUrl ? (
            <img src={previewUrl} alt="preview" style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 10, objectFit: 'contain' }} />
          ) : (
            <span style={{ color: 'var(--muted)' }}>Loading…</span>
          )}
        </div>

        <div style={{ background: '#ffffff', borderRadius: 16, padding: 16, border: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>体积预估</div>
          {est ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--muted)' }}>原始大小</span>
                <strong>{fmtSize(est.originalBytes)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--muted)' }}>压缩后预估</span>
                <strong style={{ color: 'var(--lime-ink)' }}>{fmtSize(est.estimatedBytes)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--muted)' }}>预计节省</span>
                <span className="luma-btn lime" style={{ padding: '2px 8px', fontSize: 11.5 }}>{ratio >= 0 ? `-${ratio}%` : `+${Math.abs(ratio)}%`}</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--faint)', marginTop: 4 }}>{est.width} × {est.height} px</div>
            </div>
          ) : (
            <div style={{ color: 'var(--muted)', fontSize: 13 }}>正在计算…</div>
          )}

          <div style={{ marginTop: 'auto', display: 'flex', gap: 8 }}>
            <button type="button" className="luma-btn" onClick={pickFiles}>更换图片 ({files.length})</button>
          </div>
        </div>
      </div>

      <div style={{ background: '#ffffff', borderRadius: 16, padding: 16, border: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontWeight: 650, fontSize: 13.5 }}>输出格式</span>
          <div className="luma-pill-tabs">
            {['jpeg', 'webp', 'png', 'avif'].map((fmt) => (
              <button
                key={fmt}
                type="button"
                className={`luma-pill-tab ${format === fmt ? 'active' : ''}`}
                onClick={() => setFormat(fmt)}
              >
                {fmt.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
            <span style={{ fontWeight: 650 }}>压缩质量</span>
            <span>{quality}%</span>
          </div>
          <input
            type="range"
            min={10}
            max={95}
            value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
            style={{ width: '100%', accentColor: 'var(--ink)' }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span style={{ fontSize: 13, fontWeight: 650 }}>目标体积上限 (可选, KB)</span>
          <input
            type="number"
            className="luma-input"
            placeholder="例如 500"
            value={targetKB}
            onChange={(e) => setTargetKB(e.target.value)}
            style={{ width: 160 }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="luma-btn primary" disabled={busy} onClick={runCompress}>
            {busy ? '正在压缩…' : `压缩并保存副本 (${files.length} 张)`}
          </button>
        </div>
      </div>
    </div>
  );
};
