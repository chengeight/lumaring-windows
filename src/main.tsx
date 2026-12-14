import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { RingOverlayView } from './views/RingOverlayView';
import { DashboardView } from './views/DashboardView';
import { ToastView } from './views/ToastView';
import { ToolWorkspaceView } from './views/ToolWorkspaceView';
import { ScreenshotView } from './views/ScreenshotView';
import { FloatPreviewView } from './views/FloatPreviewView';
import { FileShelfView } from './views/FileShelfView';
import { MusicPillView } from './views/MusicPillView';
import { FocusBackdropView } from './views/FocusBackdropView';
import { ColorPickerView } from './views/ColorPickerView';
import { CleanKeyboardView } from './views/CleanKeyboardView';

const AppRouter: React.FC = () => {
  const [hash, setHash] = useState(window.location.hash || '#/dashboard');

  useEffect(() => {
    const onHash = () => setHash(window.location.hash || '#/dashboard');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (hash.startsWith('#/ring')) return <RingOverlayView />;
  if (hash.startsWith('#/tool')) return <ToolWorkspaceView />;
  if (hash.startsWith('#/toast')) return <ToastView />;
  if (hash.startsWith('#/screenshot')) return <ScreenshotView />;
  if (hash.startsWith('#/float')) return <FloatPreviewView />;
  if (hash.startsWith('#/shelf')) return <FileShelfView />;
  if (hash.startsWith('#/music')) return <MusicPillView />;
  if (hash.startsWith('#/focus')) return <FocusBackdropView />;
  if (hash.startsWith('#/colorpicker')) return <ColorPickerView />;
  if (hash.startsWith('#/clean-keyboard')) return <CleanKeyboardView />;
  return <DashboardView />;
};

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppRouter />
  </React.StrictMode>
);
