import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ArrowDown, ArrowUp, RotateCw, Trash2 } from 'lucide-react';
import { ToolRequest } from '../../types/luma';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface PageThumb {
  index: number;
  dataUrl: string;
  rotation: number;
}

export const PdfTool: React.FC<{ req: ToolRequest }> = ({ req }) => {
  const initialTab = req.toolId.split('.')[1] || 'organize';
  const [tab, setTab] = useState(initialTab);
  const [files, setFiles] = useState(req.files.map((f) => f.path));
  const [thumbs, setThumbs] = useState<PageThumb[]>([]);
  const [loadingThumbs, setLoadingThumbs] = useState(false);
  const [busy, setBusy] = useState(false);

  // Split / Convert / Protect / Numbers / Text
  const [splitRanges, setSplitRanges] = useState('all');
  const [exportFmt, setExportFmt] = useState<'png' | 'jpg'>((req.preset?.format as 'png' | 'jpg') || 'png');
  const [password, setPassword] = useState('');
  const [numPos, setNumPos] = useState<'bottom-center' | 'bottom-right' | 'top-right'>('bottom-center');
  const [extractedText, setExtractedText] = useState('');

  // Sign & Fill
  const sigPadRef = useRef<HTMLCanvasElement | null>(null);
  const drawingSigRef = useRef(false);
  const [signPageIdx, setSignPageIdx] = useState(0);
  const [overlays, setOverlays] = useState<
    Array<{
      id: string;
      pageIndex: number;
      type: 'signature' | 'text' | 'check';
      xPct: number;
      yPct: number;
      widthPct: number;
      heightPct: number;
      dataUrl?: string;
      text?: string;
    }>
  >([]);
  const [fillText, setFillText] = useState(new Date().toISOString().slice(0, 10));

  const primary = files[0];

  useEffect(() => {
    if (!primary) return;
    let cancelled = false;
    setLoadingThumbs(true);
    (async () => {
      try {
        const bytes = await window.luma.pdfReadBytes(primary);
        const doc = await pdfjsLib.getDocument({ data: bytes }).promise;
        const list: PageThumb[] = [];
        const textChunks: string[] = [];
        const renderLimit = Math.min(doc.numPages, 32);
        for (let p = 1; p <= renderLimit; p++) {
          const page = await doc.getPage(p);
          const vp = page.getViewport({ scale: 0.45 });
          const canvas = document.createElement('canvas');
          canvas.width = vp.width;
          canvas.height = vp.height;
          await page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp, canvas }).promise;
          list.push({ index: p - 1, dataUrl: canvas.toDataURL('image/png'), rotation: 0 });
          const tc = await page.getTextContent();
          textChunks.push(tc.items.map((it) => ('str' in it ? it.str : '')).join(' '));
        }
        if (!cancelled) {
          setThumbs(list);
          setExtractedText(textChunks.join('\n\n'));
        }
      } catch {
        // ignore encrypted or unreadable PDF preview
      } finally {
        if (!cancelled) setLoadingThumbs(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [primary]);

  const pickFiles = async () => {
    const picked = await window.luma.selectFiles({
      multiple: true,
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (picked.length > 0) setFiles(picked);
  };

  if (!primary) {
    return (
      <div className="luma-card" style={{ textAlign: 'center', padding: 36 }}>
        <button type="button" className="luma-btn primary" onClick={pickFiles}>选择 PDF 文件…</button>
      </div>
    );
  }

  const moveThumb = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= thumbs.length) return;
    const copy = [...thumbs];
    const [item] = copy.splice(i, 1);
    copy.splice(j, 0, item);
    setThumbs(copy);
  };

  const addSignatureFromPad = () => {
    const pad = sigPadRef.current;
    if (!pad) return;
    const dataUrl = pad.toDataURL('image/png');
    setOverlays((prev) => [
      ...prev,
      {
        id: `ov_${Date.now()}`,
        pageIndex: signPageIdx,
        type: 'signature',
        xPct: 0.6,
        yPct: 0.78,
        widthPct: 0.28,
        heightPct: 0.1,
        dataUrl,
      },
    ]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div className="luma-pill-tabs" style={{ flexWrap: 'wrap' }}>
          {[
            { id: 'organize', label: '页面编排' },
            { id: 'sign', label: '签字填表' },
            { id: 'merge', label: '合并' },
            { id: 'split', label: '拆分' },
            { id: 'convert', label: '导出图片' },
            { id: 'copyText', label: '提取文本' },
            { id: 'protect', label: '加密' },
            { id: 'pageNumbers', label: '页码' },
            { id: 'compress', label: '压缩' },
          ].map((t) => (
            <button key={t.id} type="button" className={`luma-pill-tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <button type="button" className="luma-btn" onClick={pickFiles}>选择 PDF ({files.length})</button>
      </div>

      {tab === 'organize' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {loadingThumbs ? (
            <div style={{ color: 'var(--muted)' }}>正在渲染 PDF 页面缩略图…</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
              {thumbs.map((t, idx) => (
                <div key={`${t.index}_${idx}`} style={{ border: '1px solid var(--line)', borderRadius: 12, padding: 8, textAlign: 'center', background: 'var(--card)' }}>
                  <img
                    src={t.dataUrl}
                    alt={`p${t.index + 1}`}
                    style={{ width: '100%', height: 120, objectFit: 'contain', transform: `rotate(${t.rotation}deg)`, transition: 'transform 0.15s' }}
                  />
                  <div style={{ fontSize: 11, color: 'var(--muted)', margin: '4px 0' }}>第 {t.index + 1} 页</div>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 4 }}>
                    <button type="button" className="luma-btn" style={{ padding: '3px 6px' }} onClick={() => moveThumb(idx, -1)}><ArrowUp size={12} /></button>
                    <button type="button" className="luma-btn" style={{ padding: '3px 6px' }} onClick={() => moveThumb(idx, 1)}><ArrowDown size={12} /></button>
                    <button
                      type="button"
                      className="luma-btn"
                      style={{ padding: '3px 6px' }}
                      onClick={() => setThumbs((arr) => arr.map((x, k) => (k === idx ? { ...x, rotation: (x.rotation + 90) % 360 } : x)))}
                    >
                      <RotateCw size={12} />
                    </button>
                    <button
                      type="button"
                      className="luma-btn"
                      style={{ padding: '3px 6px' }}
                      onClick={() => setThumbs((arr) => arr.filter((_, k) => k !== idx))}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="luma-btn primary"
              disabled={busy || thumbs.length === 0}
              onClick={async () => {
                setBusy(true);
                try {
                  await window.luma.pdfOrganize(primary, thumbs.map((t) => ({ index: t.index, rotation: t.rotation })));
                } finally {
                  setBusy(false);
                }
              }}
            >
              保存编排后的 PDF
            </button>
          </div>
        </div>
      )}

      {tab === 'sign' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 650, marginBottom: 6 }}>1. 手写签名板</div>
              <canvas
                ref={sigPadRef}
                width={300}
                height={110}
                onMouseDown={(e) => {
                  drawingSigRef.current = true;
                  const r = e.currentTarget.getBoundingClientRect();
                  const ctx = e.currentTarget.getContext('2d')!;
                  ctx.beginPath();
                  ctx.moveTo(e.clientX - r.left, e.clientY - r.top);
                  ctx.strokeStyle = '#131316';
                  ctx.lineWidth = 2.6;
                  ctx.lineCap = 'round';
                }}
                onMouseMove={(e) => {
                  if (!drawingSigRef.current) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  const ctx = e.currentTarget.getContext('2d')!;
                  ctx.lineTo(e.clientX - r.left, e.clientY - r.top);
                  ctx.stroke();
                }}
                onMouseUp={() => (drawingSigRef.current = false)}
                style={{ width: '100%', height: 110, background: 'var(--card)', borderRadius: 12, border: '1px dashed var(--line-2)', cursor: 'crosshair' }}
              />
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <button
                  type="button"
                  className="luma-btn"
                  onClick={() => sigPadRef.current?.getContext('2d')?.clearRect(0, 0, 300, 110)}
                >
                  清空重写
                </button>
                <button type="button" className="luma-btn lime" onClick={addSignatureFromPad}>放置签名到本页</button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 12.5, fontWeight: 650 }}>2. 插入文本 / 日期 / 勾选标记</div>
              <select className="luma-input" value={signPageIdx} onChange={(e) => setSignPageIdx(Number(e.target.value))}>
                {thumbs.map((t, idx) => (
                  <option key={idx} value={t.index}>第 {t.index + 1} 页</option>
                ))}
              </select>
              <div style={{ display: 'flex', gap: 6 }}>
                <input className="luma-input" value={fillText} onChange={(e) => setFillText(e.target.value)} />
                <button
                  type="button"
                  className="luma-btn"
                  onClick={() =>
                    setOverlays((prev) => [
                      ...prev,
                      { id: `txt_${Date.now()}`, pageIndex: signPageIdx, type: 'text', xPct: 0.12, yPct: 0.8, widthPct: 0.25, heightPct: 0.05, text: fillText },
                    ])
                  }
                >
                  + 文字
                </button>
                <button
                  type="button"
                  className="luma-btn"
                  onClick={() =>
                    setOverlays((prev) => [
                      ...prev,
                      { id: `chk_${Date.now()}`, pageIndex: signPageIdx, type: 'check', xPct: 0.12, yPct: 0.72, widthPct: 0.04, heightPct: 0.03 },
                    ])
                  }
                >
                  + ✓
                </button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>已添加 {overlays.length} 项覆盖元素（可拖拽预览图中的标记调整位置）</div>
            </div>
          </div>

          {thumbs[signPageIdx] && (
            <div style={{ position: 'relative', width: 260, margin: '0 auto', border: '1px solid var(--line)', borderRadius: 8, overflow: 'hidden' }}>
              <img src={thumbs[signPageIdx].dataUrl} alt="sign page" style={{ width: '100%', display: 'block' }} />
              {overlays
                .filter((o) => o.pageIndex === signPageIdx)
                .map((ov) => (
                  <div
                    key={ov.id}
                    onClick={() => {
                      const nextX = (ov.xPct + 0.1) % 0.75;
                      setOverlays((arr) => arr.map((x) => (x.id === ov.id ? { ...x, xPct: nextX } : x)));
                    }}
                    title="点击微调水平位置"
                    style={{
                      position: 'absolute',
                      left: `${ov.xPct * 100}%`,
                      top: `${ov.yPct * 100}%`,
                      width: `${ov.widthPct * 100}%`,
                      height: `${ov.heightPct * 100}%`,
                      border: '1px dashed var(--lime-ink)',
                      background: 'rgba(184,242,92,0.2)',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 11,
                      cursor: 'pointer',
                    }}
                  >
                    {ov.type === 'signature' && ov.dataUrl ? (
                      <img src={ov.dataUrl} alt="sig" style={{ maxWidth: '100%', maxHeight: '100%' }} />
                    ) : ov.type === 'check' ? (
                      '✓'
                    ) : (
                      ov.text
                    )}
                  </div>
                ))}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="luma-btn primary"
              disabled={busy || overlays.length === 0}
              onClick={async () => {
                setBusy(true);
                try {
                  await window.luma.pdfSignAndFill(primary, overlays);
                } finally {
                  setBusy(false);
                }
              }}
            >
              固化签字并导出 PDF
            </button>
          </div>
        </div>
      )}

      {tab === 'merge' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 13 }}>当前待合并：{files.map((f) => f.split(/[\\/]/).pop()).join(' + ')}</div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="luma-btn" onClick={pickFiles}>添加更多 PDF…</button>
            <button type="button" className="luma-btn primary" disabled={files.length < 2 || busy} onClick={() => window.luma.pdfMerge(files)}>
              合并为单个 PDF
            </button>
          </div>
        </div>
      )}

      {tab === 'split' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 13 }}>输入页码范围（例如 `1-3, 5` 或 `all` 拆分为单页）</div>
          <input className="luma-input" value={splitRanges} onChange={(e) => setSplitRanges(e.target.value)} />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="luma-btn primary" onClick={() => window.luma.pdfSplit(primary, splitRanges)}>拆分 PDF</button>
          </div>
        </div>
      )}

      {tab === 'convert' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>将所有 PDF 页面高清渲染为图片</span>
            <div className="luma-pill-tabs">
              {(['png', 'jpg'] as const).map((f) => (
                <button key={f} type="button" className={`luma-pill-tab ${exportFmt === f ? 'active' : ''}`} onClick={() => setExportFmt(f)}>
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="luma-btn primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const bytes = await window.luma.pdfReadBytes(primary);
                  const doc = await pdfjsLib.getDocument({ data: bytes }).promise;
                  let lastOut = '';
                  for (let p = 1; p <= doc.numPages; p++) {
                    const page = await doc.getPage(p);
                    const vp = page.getViewport({ scale: 2.0 });
                    const canvas = document.createElement('canvas');
                    canvas.width = vp.width;
                    canvas.height = vp.height;
                    await page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp, canvas }).promise;
                    lastOut = await window.luma.pdfSaveRenderedPage(primary, p, canvas.toDataURL('image/png'), exportFmt);
                  }
                  if (lastOut) await window.luma.showInExplorer(lastOut);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? '正在导出…' : `导出全部页面为 ${exportFmt.toUpperCase()}`}
            </button>
          </div>
        </div>
      )}

      {tab === 'copyText' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <textarea className="luma-input" rows={10} readOnly value={extractedText} />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="luma-btn primary" onClick={() => window.luma.copyText(extractedText)}>复制全部文本</button>
          </div>
        </div>
      )}

      {tab === 'protect' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 13 }}>设置 PDF 打开密码（本地 AES 加密）</div>
          <input type="password" className="luma-input" placeholder="输入保护密码…" value={password} onChange={(e) => setPassword(e.target.value)} />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="luma-btn primary" disabled={!password} onClick={() => window.luma.pdfProtect(primary, password)}>
              加密并保存副本
            </button>
          </div>
        </div>
      )}

      {tab === 'pageNumbers' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="luma-pill-tabs" style={{ alignSelf: 'flex-start' }}>
            {[
              { id: 'bottom-center' as const, label: '底部居中' },
              { id: 'bottom-right' as const, label: '右下角' },
              { id: 'top-right' as const, label: '右上角' },
            ].map((p) => (
              <button key={p.id} type="button" className={`luma-pill-tab ${numPos === p.id ? 'active' : ''}`} onClick={() => setNumPos(p.id)}>
                {p.label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="luma-btn primary" onClick={() => window.luma.pdfAddPageNumbers(primary, numPos, 1)}>添加页码</button>
          </div>
        </div>
      )}

      {tab === 'compress' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 13 }}>重构对象流并清理冗余数据减小 PDF 体积</span>
          <button type="button" className="luma-btn primary" onClick={() => window.luma.pdfCompress(primary)}>立即压缩</button>
        </div>
      )}
    </div>
  );
};
