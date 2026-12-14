import React, { useEffect, useState } from 'react';
import { FolderOpen, Sparkles, Trash2, X } from 'lucide-react';
import { FileContextInfo } from '../types/luma';

export const FileShelfView: React.FC = () => {
  const [files, setFiles] = useState<FileContextInfo[]>([]);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    document.body.classList.add('transparent-route');
    window.luma.shelfGetFiles().then(setFiles);
    return () => document.body.classList.remove('transparent-route');
  }, []);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const paths = Array.from(e.dataTransfer.files || [])
      .map((f) => window.luma.getPathForFile(f))
      .filter(Boolean);
    if (paths.length > 0) {
      setFiles(await window.luma.shelfAddFiles(paths));
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      style={{
        width: '100vw',
        height: '100vh',
        padding: 10,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          flex: 1,
          background: dragOver ? 'rgba(28, 32, 24, 0.94)' : 'rgba(20, 21, 25, 0.9)',
          backdropFilter: 'blur(20px)',
          border: dragOver ? '1.5px solid #b8f25c' : '1px solid rgba(255,255,255,0.16)',
          borderRadius: 20,
          color: '#ffffff',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 18px 40px rgba(0,0,0,0.36)',
        }}
      >
        <div
          className="drag-region"
          style={{
            padding: '10px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          <span style={{ fontSize: 12.5, fontWeight: 700 }}>文件中转暂存架 ({files.length})</span>
          <div className="no-drag" style={{ display: 'flex', gap: 4 }}>
            {files.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await window.luma.shelfClear();
                  setFiles([]);
                }}
                style={{ border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', borderRadius: 8, padding: '3px 7px', fontSize: 11, cursor: 'pointer' }}
              >
                清空
              </button>
            )}
            <button
              type="button"
              onClick={() => window.luma.closeCurrentWindow()}
              style={{ border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', borderRadius: '50%', width: 22, height: 22, display: 'grid', placeItems: 'center', cursor: 'pointer' }}
            >
              <X size={12} />
            </button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {files.length === 0 ? (
            <div style={{ flex: 1, display: 'grid', placeItems: 'center', textAlign: 'center', color: 'rgba(255,255,255,0.55)', fontSize: 12, padding: 16 }}>
              将任意文件拖入此处暂存，随时一键呼出圆环批量处理
            </div>
          ) : (
            files.map((f) => (
              <div
                key={f.path}
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  borderRadius: 10,
                  padding: '7px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  fontSize: 12,
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    onClick={() => window.luma.showInExplorer(f.path)}
                    style={{ border: 'none', background: 'transparent', color: '#fff', cursor: 'pointer' }}
                  >
                    <FolderOpen size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={async () => setFiles(await window.luma.shelfRemoveFile(f.path))}
                    style={{ border: 'none', background: 'transparent', color: 'rgba(255,255,255,0.65)', cursor: 'pointer' }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {files.length > 0 && (
          <div style={{ padding: 10, borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="luma-btn lime"
              style={{ flex: 1, padding: '6px 10px', fontSize: 12 }}
              onClick={() => window.luma.openRingPreview(undefined, files.map((f) => f.path))}
            >
              <Sparkles size={13} /> 呼出圆环处理全部
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
