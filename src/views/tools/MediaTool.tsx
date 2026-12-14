import React, { useEffect, useState } from 'react';
import { MediaProbeResult, ToolRequest } from '../../types/luma';

function fmtDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1);
  return `${m}:${Number(s) < 10 ? '0' : ''}${s}`;
}

export const MediaTool: React.FC<{ req: ToolRequest }> = ({ req }) => {
  const isAudio = req.category === 'audio' || req.toolId.startsWith('audio.');
  const initialAction = req.toolId.split('.')[1] || 'convert';

  const [tab, setTab] = useState(initialAction);
  const [files, setFiles] = useState(req.files.map((f) => f.path));
  const [probe, setProbe] = useState<MediaProbeResult | null>(null);
  const [progress, setProgress] = useState<{ percent: number; label: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Convert
  const [format, setFormat] = useState(isAudio ? 'mp3' : 'mp4');
  // Compress
  const [targetMB, setTargetMB] = useState('10');
  const [resolution, setResolution] = useState('1080');
  const [useHevc, setUseHevc] = useState(false);
  // Trim & Split
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(10);
  const [splitAtSec, setSplitAtSec] = useState(5);
  // Speed
  const [speed, setSpeed] = useState(1.5);
  // GIF
  const [gifFps, setGifFps] = useState(12);
  const [gifWidth, setGifWidth] = useState(480);
  // Video Crop
  const [cropBox, setCropBox] = useState({ x: 0, y: 0, width: 640, height: 360 });

  const primary = files[0];

  useEffect(() => {
    if (!primary) return;
    window.luma.mediaProbe(primary).then((p) => {
      setProbe(p);
      setStartSec(0);
      setEndSec(Math.max(1, Number(p.duration.toFixed(1))));
      setSplitAtSec(Number((p.duration / 2).toFixed(1)));
      if (p.width && p.height) {
        setCropBox({ x: 0, y: 0, width: p.width, height: p.height });
      }
    }).catch(() => {});
  }, [primary]);

  useEffect(() => {
    const off = window.luma.onMediaProgress((d) => setProgress({ percent: d.percent, label: d.label }));
    return () => off();
  }, []);

  const pickFiles = async () => {
    const picked = await window.luma.selectFiles({
      multiple: true,
      filters: isAudio
        ? [{ name: 'Audio', extensions: ['mp3', 'm4a', 'wav', 'flac', 'aac', 'ogg'] }]
        : [{ name: 'Video', extensions: ['mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v'] }],
    });
    if (picked.length > 0) setFiles(picked);
  };

  const runAction = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setProgress({ percent: 5, label: '正在处理…' });
    try {
      await fn();
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  if (!primary) {
    return (
      <div className="luma-card" style={{ textAlign: 'center', padding: 36 }}>
        <button type="button" className="luma-btn primary" onClick={pickFiles}>选择媒体文件…</button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div className="luma-pill-tabs">
          {[
            { id: 'convert', label: '格式转换' },
            { id: 'compress', label: '压缩体积' },
            { id: 'trim', label: '剪辑区间' },
            { id: 'speed', label: '倍速' },
            { id: 'split', label: '分割' },
            { id: 'join', label: '合并' },
            ...(!isAudio ? [{ id: 'toGif', label: '转 GIF' }, { id: 'crop', label: '裁切画面' }] : []),
          ].map((t) => (
            <button key={t.id} type="button" className={`luma-pill-tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <button type="button" className="luma-btn" onClick={pickFiles}>选择文件 ({files.length})</button>
      </div>

      {/* Probe summary */}
      {probe && (
        <div style={{ display: 'flex', gap: 16, fontSize: 12.5, color: 'var(--muted)', background: '#fff', padding: '10px 14px', borderRadius: 14, border: '1px solid var(--line)' }}>
          <span>时长: <strong>{fmtDuration(probe.duration)}</strong></span>
          {probe.width > 0 && <span>分辨率: <strong>{probe.width} × {probe.height}</strong></span>}
          <span>体积: <strong>{(probe.fileSize / 1048576).toFixed(2)} MB</strong></span>
          <span>编码: <strong>{[probe.videoCodec, probe.audioCodec].filter(Boolean).join(' / ')}</strong></span>
        </div>
      )}

      {progress && (
        <div style={{ background: '#fff', padding: '10px 14px', borderRadius: 14, border: '1px solid var(--line)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
            <span>{progress.label}</span>
            <span>{progress.percent}%</span>
          </div>
          <div style={{ height: 6, background: 'var(--card)', borderRadius: 999, overflow: 'hidden' }}>
            <div style={{ width: `${progress.percent}%`, height: '100%', background: 'var(--lime)', transition: 'width 0.2s' }} />
          </div>
        </div>
      )}

      <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {tab === 'convert' && (
          <>
            <div style={{ fontWeight: 650, fontSize: 13.5 }}>选择输出格式</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {(isAudio ? ['mp3', 'm4a', 'wav', 'flac', 'ogg'] : ['mp4', 'mov', 'webm', 'gif', 'mp3', 'wav']).map((f) => (
                <button key={f} type="button" className={`luma-btn ${format === f ? 'primary' : ''}`} onClick={() => setFormat(f)}>
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="luma-btn primary" disabled={busy} onClick={() => runAction(() => window.luma.mediaConvert(files, format))}>
                {busy ? '转换中…' : `开始转换 (${files.length} 项)`}
              </button>
            </div>
          </>
        )}

        {tab === 'compress' && (
          <>
            {isAudio ? (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13 }}>压缩为高效率 MP3 (128kbps) 或 M4A</span>
                <button type="button" className="luma-btn primary" disabled={busy} onClick={() => runAction(() => window.luma.mediaConvert(files, 'm4a'))}>
                  压缩为 M4A
                </button>
              </div>
            ) : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>目标文件体积 (MB)</div>
                    <input type="number" className="luma-input" value={targetMB} onChange={(e) => setTargetMB(e.target.value)} />
                  </div>
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>最大分辨率</div>
                    <select className="luma-input" value={resolution} onChange={(e) => setResolution(e.target.value)}>
                      <option value="original">保持原始</option>
                      <option value="1080">1080p</option>
                      <option value="720">720p</option>
                      <option value="480">480p</option>
                    </select>
                  </div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <input type="checkbox" checked={useHevc} onChange={(e) => setUseHevc(e.target.checked)} />
                  使用 HEVC (H.265) 更高压缩比
                </label>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="luma-btn primary"
                    disabled={busy}
                    onClick={() =>
                      runAction(() =>
                        window.luma.mediaCompressVideo(primary, {
                          targetSizeMB: Math.max(1, Number(targetMB) || 10),
                          resolution,
                          useHevc,
                        })
                      )
                    }
                  >
                    {busy ? '压缩中…' : `压缩至约 ${targetMB} MB`}
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {tab === 'trim' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>开始时间 (秒): {startSec}s</div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, (probe?.duration || 10) - 0.5)}
                  step={0.1}
                  value={startSec}
                  onChange={(e) => setStartSec(Math.min(Number(e.target.value), endSec - 0.3))}
                  style={{ width: '100%', accentColor: 'var(--ink)' }}
                />
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>结束时间 (秒): {endSec}s</div>
                <input
                  type="range"
                  min={0.5}
                  max={probe?.duration || 10}
                  step={0.1}
                  value={endSec}
                  onChange={(e) => setEndSec(Math.max(Number(e.target.value), startSec + 0.3))}
                  style={{ width: '100%', accentColor: 'var(--ink)' }}
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="luma-btn primary"
                disabled={busy}
                onClick={() => runAction(() => window.luma.mediaTrim(primary, { startSec, endSec }))}
              >
                {busy ? '剪辑中…' : `导出区间 (${(endSec - startSec).toFixed(1)}s)`}
              </button>
            </div>
          </>
        )}

        {tab === 'speed' && (
          <>
            <div style={{ fontWeight: 650, fontSize: 13.5 }}>选择倍速</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[0.5, 0.75, 1.25, 1.5, 2.0].map((s) => (
                <button key={s} type="button" className={`luma-btn ${speed === s ? 'primary' : ''}`} onClick={() => setSpeed(s)}>
                  {s}×
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="luma-btn primary"
                disabled={busy}
                onClick={() => runAction(() => window.luma.mediaSpeed(primary, { speed, isAudioOnly: isAudio }))}
              >
                {busy ? '处理中…' : `应用 ${speed}× 变速`}
              </button>
            </div>
          </>
        )}

        {tab === 'split' && (
          <>
            <div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>分割时间点 (秒): {splitAtSec}s</div>
              <input
                type="range"
                min={0.5}
                max={Math.max(1, (probe?.duration || 10) - 0.5)}
                step={0.5}
                value={splitAtSec}
                onChange={(e) => setSplitAtSec(Number(e.target.value))}
                style={{ width: '100%', accentColor: 'var(--ink)' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="luma-btn primary"
                disabled={busy}
                onClick={() => runAction(() => window.luma.mediaSplit(primary, { splitAtSec }))}
              >
                {busy ? '分割中…' : '分割为两段'}
              </button>
            </div>
          </>
        )}

        {tab === 'join' && (
          <>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>
              已选择 {files.length} 个文件进行首尾拼接：{files.map((f) => f.split(/[\\/]/).pop()).join(' → ')}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="luma-btn" onClick={pickFiles}>添加更多片段…</button>
              <button
                type="button"
                className="luma-btn primary"
                disabled={busy || files.length < 2}
                onClick={() => runAction(() => window.luma.mediaJoin(files))}
              >
                {busy ? '合并中…' : '立即合并'}
              </button>
            </div>
          </>
        )}

        {tab === 'toGif' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>起止时间 (秒)</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input type="number" className="luma-input" value={startSec} onChange={(e) => setStartSec(Number(e.target.value))} />
                  <input type="number" className="luma-input" value={endSec} onChange={(e) => setEndSec(Number(e.target.value))} />
                </div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>帧率 / 宽度</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input type="number" className="luma-input" value={gifFps} onChange={(e) => setGifFps(Number(e.target.value))} />
                  <input type="number" className="luma-input" value={gifWidth} onChange={(e) => setGifWidth(Number(e.target.value))} />
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="luma-btn primary"
                disabled={busy}
                onClick={() => runAction(() => window.luma.mediaToGif(primary, { startSec, endSec, fps: gifFps, width: gifWidth }))}
              >
                {busy ? '生成 GIF 中…' : '导出高清调色板 GIF'}
              </button>
            </div>
          </>
        )}

        {tab === 'crop' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>X</div>
                <input type="number" className="luma-input" value={cropBox.x} onChange={(e) => setCropBox({ ...cropBox, x: Number(e.target.value) })} />
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Y</div>
                <input type="number" className="luma-input" value={cropBox.y} onChange={(e) => setCropBox({ ...cropBox, y: Number(e.target.value) })} />
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Width</div>
                <input type="number" className="luma-input" value={cropBox.width} onChange={(e) => setCropBox({ ...cropBox, width: Number(e.target.value) })} />
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Height</div>
                <input type="number" className="luma-input" value={cropBox.height} onChange={(e) => setCropBox({ ...cropBox, height: Number(e.target.value) })} />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="luma-btn primary" disabled={busy} onClick={() => runAction(() => window.luma.mediaCropVideo(primary, cropBox))}>
                {busy ? '裁剪中…' : '裁切视频画面'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
