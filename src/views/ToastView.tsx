import React, { useEffect, useState } from 'react';
import { Check, FolderOpen, Info, RotateCcw, AlertTriangle } from 'lucide-react';
import { ToastPayload } from '../types/luma';

export const ToastView: React.FC = () => {
  const [toast, setToast] = useState<ToastPayload | null>(null);

  useEffect(() => {
    document.body.classList.add('transparent-route');
    const off = window.luma.onToast((t) => setToast(t));
    return () => {
      document.body.classList.remove('transparent-route');
      off();
    };
  }, []);

  if (!toast) return null;

  const badgeBg =
    toast.kind === 'error'
      ? '#ff5f57'
      : toast.kind === 'warning'
        ? '#ffbd2e'
        : toast.kind === 'info'
          ? '#9bb7ff'
          : '#b8f25c';

  return (
    <div style={{ width: '100vw', height: '100vh', display: 'grid', placeItems: 'center', padding: 8 }}>
      <div
        className="toast-enter"
        style={{
          width: '100%',
          maxWidth: 440,
          background: 'rgba(18, 19, 22, 0.92)',
          backdropFilter: 'blur(20px)',
          border: '1px solid rgba(255,255,255,0.16)',
          borderRadius: 999,
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          color: '#ffffff',
          boxShadow: '0 14px 36px rgba(0,0,0,0.34)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: '50%',
              background: badgeBg,
              color: '#131316',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
            }}
          >
            {toast.kind === 'warning' || toast.kind === 'error' ? (
              <AlertTriangle size={15} />
            ) : toast.kind === 'info' ? (
              <Info size={15} />
            ) : (
              <Check size={15} strokeWidth={2.5} />
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {toast.title}
            </div>
            {toast.subtitle && (
              <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.65)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {toast.subtitle}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {toast.undoId && (
            <button
              type="button"
              onClick={() => window.luma.filesUndo(toast.undoId!)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                border: 'none',
                background: '#b8f25c',
                color: '#131316',
                borderRadius: 999,
                padding: '5px 11px',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <RotateCcw size={12} />
              Undo
            </button>
          )}
          {toast.openPath && (
            <button
              type="button"
              onClick={() => window.luma.showInExplorer(toast.openPath!)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(255,255,255,0.1)',
                color: '#ffffff',
                borderRadius: 999,
                padding: '5px 11px',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <FolderOpen size={12} />
              定位
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
