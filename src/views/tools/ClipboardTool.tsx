import React, { useEffect, useState } from 'react';
import { ListPlus, Pause, Play, Star, Trash2 } from 'lucide-react';
import { ClipboardItem } from '../../types/luma';

export const ClipboardTool: React.FC = () => {
  const [items, setItems] = useState<ClipboardItem[]>([]);
  const [queue, setQueue] = useState<ClipboardItem[]>([]);
  const [paused, setPaused] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    window.luma.clipboardGetHistory().then((s) => {
      setItems(s.items);
      setPaused(s.paused);
      setQueue(s.queue);
    });
    const off = window.luma.onClipboardUpdated((s) => {
      setItems(s.items);
      setPaused(s.paused);
      setQueue(s.queue);
    });
    return () => off();
  }, []);

  const filtered = items.filter((it) => !query || it.preview.toLowerCase().includes(query.toLowerCase()));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input className="luma-input" placeholder="搜索剪贴板历史 (文本、链接、图片、文件)…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className="luma-btn" onClick={() => window.luma.clipboardSetPaused(!paused)}>
          {paused ? <Play size={14} /> : <Pause size={14} />}
          {paused ? '继续记录' : '暂停'}
        </button>
        <button type="button" className="luma-btn" onClick={() => window.luma.clipboardClearUnstarred()}>
          清空未收藏
        </button>
      </div>

      {/* Paste Queue */}
      {queue.length > 0 && (
        <div style={{ background: '#16171a', color: '#fff', borderRadius: 14, padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 12.5 }}>
            <strong>顺序粘贴队列 ({queue.length} 项):</strong>{' '}
            <span style={{ opacity: 0.72 }}>下一项: {queue[0].preview.slice(0, 40)}</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="luma-btn lime" onClick={() => window.luma.clipboardPasteNextFromQueue()}>
              粘贴下一项
            </button>
            <button type="button" className="luma-btn" onClick={() => window.luma.clipboardClearQueue()}>清空队列</button>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filtered.length === 0 ? (
          <div className="luma-card" style={{ background: '#fff', textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
            暂无匹配的剪贴板记录
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              style={{
                background: '#fff',
                border: '1px solid var(--line)',
                borderRadius: 14,
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div
                onClick={() => window.luma.clipboardCopyItem(item.id)}
                style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, background: 'var(--card)', padding: '2px 7px', borderRadius: 999, textTransform: 'uppercase' }}>
                    {item.type}
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--faint)' }}>
                    {new Date(item.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                {item.type === 'image' && item.imageDataUrl ? (
                  <img src={item.imageDataUrl} alt="clip" style={{ maxHeight: 68, borderRadius: 8 }} />
                ) : (
                  <div style={{ fontSize: 13, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.preview}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="luma-btn"
                  style={{ padding: '5px 8px' }}
                  title="加入粘贴队列"
                  onClick={() => window.luma.clipboardEnqueue(item.id)}
                >
                  <ListPlus size={14} />
                </button>
                <button
                  type="button"
                  className="luma-btn"
                  style={{ padding: '5px 8px', color: item.starred ? '#e67e22' : undefined }}
                  title="收藏"
                  onClick={() => window.luma.clipboardToggleStar(item.id)}
                >
                  <Star size={14} fill={item.starred ? '#f39c12' : 'none'} />
                </button>
                <button
                  type="button"
                  className="luma-btn"
                  style={{ padding: '5px 8px' }}
                  title="删除"
                  onClick={() => window.luma.clipboardDelete(item.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
