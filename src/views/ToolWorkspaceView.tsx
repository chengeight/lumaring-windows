import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { LumaLogo } from '../components/LumaLogo';
import { ToolRequest } from '../types/luma';
import { ImageCompressTool } from './tools/ImageCompressTool';
import { ImageCropTool } from './tools/ImageCropTool';
import { ImageAnnotateTool } from './tools/ImageAnnotateTool';
import { ImageBackgroundTool } from './tools/ImageBackgroundTool';
import { ImageResizeTool } from './tools/ImageResizeTool';
import { MediaTool } from './tools/MediaTool';
import { PdfTool } from './tools/PdfTool';
import { FilesTool } from './tools/FilesTool';
import { ClipboardTool } from './tools/ClipboardTool';
import { QuickToolsPanel } from './tools/QuickToolsPanel';

export const ToolWorkspaceView: React.FC = () => {
  const [req, setReq] = useState<ToolRequest | null>(null);

  useEffect(() => {
    window.luma.getToolRequest().then((r) => {
      if (r) setReq(r);
    });
    const off = window.luma.onToolRequest(setReq);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') window.luma.closeCurrentWindow();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      off();
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  if (!req) {
    return (
      <div style={{ height: '100vh', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
        Loading Luma Ring Tool…
      </div>
    );
  }

  const renderTool = () => {
    const id = req.toolId;
    if (id === 'image.compress') return <ImageCompressTool req={req} />;
    if (id === 'image.crop') return <ImageCropTool req={req} />;
    if (id === 'image.annotate' || id === 'image.shareSafely') return <ImageAnnotateTool req={req} />;
    if (id === 'image.background') return <ImageBackgroundTool req={req} />;
    if (id === 'image.resize' || id === 'image.convert' || id === 'image.collage' || id === 'image.more') {
      return <ImageResizeTool req={req} />;
    }

    if (id.startsWith('video.') || id.startsWith('audio.')) {
      return <MediaTool req={req} />;
    }

    if (id.startsWith('pdf.')) {
      return <PdfTool req={req} />;
    }

    if (id.startsWith('files.')) {
      return <FilesTool req={req} />;
    }

    if (id === 'starter.clipboard') {
      return <ClipboardTool />;
    }

    return <QuickToolsPanel req={req} />;
  };

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--card)', color: 'var(--ink)' }}>
      {/* Frameless Top Bar */}
      <div
        className="drag-region"
        style={{
          height: 46,
          padding: '0 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#ffffff',
          borderBottom: '1px solid var(--line)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <LumaLogo size={22} />
          <span style={{ fontWeight: 700, fontSize: 13.5 }}>{req.toolId}</span>
          {req.files.length > 0 && (
            <span style={{ fontSize: 12, color: 'var(--muted)', background: 'var(--card)', padding: '2px 8px', borderRadius: 999 }}>
              {req.files.length === 1 ? req.files[0].name : `${req.files.length} 个文件`}
            </span>
          )}
        </div>
        <button
          type="button"
          className="no-drag"
          onClick={() => window.luma.closeCurrentWindow()}
          style={{
            width: 28,
            height: 28,
            borderRadius: '50%',
            border: 'none',
            background: 'var(--card)',
            color: 'var(--ink)',
            display: 'grid',
            placeItems: 'center',
            cursor: 'pointer',
          }}
        >
          <X size={15} />
        </button>
      </div>

      {/* Tool Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 18 }}>
        {renderTool()}
      </div>
    </div>
  );
};
