import React, { useEffect, useState } from 'react';
import { ToolRequest } from '../../types/luma';

export const ImageResizeTool: React.FC<{ req: ToolRequest }> = ({ req }) => {
  const initialTab =
    req.toolId === 'image.convert'
      ? 'convert'
      : req.toolId === 'image.collage'
        ? 'collage'
        : 'resize';

  const [tab, setTab] = useState<'resize' | 'convert' | 'collage' | 'qr'>(initialTab);
  const [files, setFiles] = useState(req.files.map((f) => f.path));
  const [width, setWidth] = useState('1200');
  const [height, setHeight] = useState('');
  const [percent, setPercent] = useState('100');
  const [resizeMode, setResizeMode] = useState<'dimensions' | 'percent'>('dimensions');
  const [convertFmt, setConvertFmt] = useState('png');
  const [collageCols, setCollageCols] = useState(2);
  const [qrResult, setQrResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (tab === 'qr' && files[0]) {
      window.luma.imageReadQr(files[0]).then((r) => setQrResult(r.text || '未检测到二维码'));
    }
  }, [tab, files]);

  const pickFiles = async () => {
    const picked = await window.luma.selectFiles({
      multiple: true,
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'bmp', 'tiff'] }],
    });
    if (picked.length > 0) setFiles(picked);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="luma-pill-tabs">
          <button type="button" className={`luma-pill-tab ${tab === 'resize' ? 'active' : ''}`} onClick={() => setTab('resize')}>调整尺寸</button>
          <button type="button" className={`luma-pill-tab ${tab === 'convert' ? 'active' : ''}`} onClick={() => setTab('convert')}>格式转换</button>
          <button type="button" className={`luma-pill-tab ${tab === 'collage' ? 'active' : ''}`} onClick={() => setTab('collage')}>多图拼图</button>
          <button type="button" className={`luma-pill-tab ${tab === 'qr' ? 'active' : ''}`} onClick={() => setTab('qr')}>二维码识别</button>
        </div>
        <button type="button" className="luma-btn" onClick={pickFiles}>选择图片 ({files.length})</button>
      </div>

      {tab === 'resize' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="luma-pill-tabs" style={{ alignSelf: 'flex-start' }}>
            <button type="button" className={`luma-pill-tab ${resizeMode === 'dimensions' ? 'active' : ''}`} onClick={() => setResizeMode('dimensions')}>按像素宽高</button>
            <button type="button" className={`luma-pill-tab ${resizeMode === 'percent' ? 'active' : ''}`} onClick={() => setResizeMode('percent')}>按百分比缩放</button>
          </div>
          {resizeMode === 'dimensions' ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>宽度 (px，留空自动按比例)</div>
                <input className="luma-input" type="number" value={width} onChange={(e) => setWidth(e.target.value)} />
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>高度 (px，留空自动按比例)</div>
                <input className="luma-input" type="number" value={height} onChange={(e) => setHeight(e.target.value)} />
              </div>
            </div>
          ) : (
            <div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>缩放比例 ({percent}%)</div>
              <input type="range" min={10} max={200} value={percent} onChange={(e) => setPercent(e.target.value)} style={{ width: '100%', accentColor: 'var(--ink)' }} />
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="luma-btn primary"
              disabled={busy || files.length === 0}
              onClick={async () => {
                setBusy(true);
                try {
                  await window.luma.imageResize(
                    files,
                    resizeMode === 'percent'
                      ? { percent: Number(percent) }
                      : { width: width ? Number(width) : undefined, height: height ? Number(height) : undefined }
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? '正在调整…' : `批量调整尺寸 (${files.length} 张)`}
            </button>
          </div>
        </div>
      )}

      {tab === 'convert' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontWeight: 650, fontSize: 13.5 }}>目标图片格式</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {['png', 'jpg', 'webp', 'avif', 'tiff', 'ico'].map((fmt) => (
              <button key={fmt} type="button" className={`luma-btn ${convertFmt === fmt ? 'primary' : ''}`} onClick={() => setConvertFmt(fmt)}>
                {fmt.toUpperCase()}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="luma-btn primary"
              disabled={busy || files.length === 0}
              onClick={async () => {
                setBusy(true);
                try {
                  await window.luma.imageConvert(files, convertFmt, 92);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? '正在转换…' : `转换 ${files.length} 张图片为 ${convertFmt.toUpperCase()}`}
            </button>
          </div>
        </div>
      )}

      {tab === 'collage' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>已选择 {files.length} 张图片用于拼图</div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>每行列数</span>
            <div className="luma-pill-tabs">
              {[1, 2, 3, 4].map((c) => (
                <button key={c} type="button" className={`luma-pill-tab ${collageCols === c ? 'active' : ''}`} onClick={() => setCollageCols(c)}>
                  {c} 列
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="luma-btn primary"
              disabled={busy || files.length < 2}
              onClick={async () => {
                setBusy(true);
                try {
                  await window.luma.imageCreateCollage(files, { columns: collageCols, gap: 16, bgColor: '#ffffff' });
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? '正在拼接…' : '生成拼图 PNG'}
            </button>
          </div>
        </div>
      )}

      {tab === 'qr' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontWeight: 650, fontSize: 13.5 }}>二维码识别结果</div>
          <textarea className="luma-input" rows={4} readOnly value={qrResult || ''} />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="luma-btn primary" onClick={() => qrResult && window.luma.copyText(qrResult)}>
              复制识别内容
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
