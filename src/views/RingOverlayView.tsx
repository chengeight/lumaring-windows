import React, { useEffect, useState } from 'react';
import { RadialWheel } from '../components/RadialWheel';
import { RINGS } from '../data/rings';
import { AppSettings, RingOpenPayload, RingSatellite, RingSlice } from '../types/luma';

export const RingOverlayView: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [payload, setPayload] = useState<RingOpenPayload | null>(null);
  const [hoveredSlice, setHoveredSlice] = useState<RingSlice | null>(null);

  useEffect(() => {
    document.body.classList.add('transparent-route');
    window.luma.getSettings().then(setSettings);

    const offSettings = window.luma.onSettingsChanged(setSettings);
    const offOpen = window.luma.onRingOpen((data) => {
      setPayload(data);
      setHoveredSlice(null);
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.luma.dismissRing();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.classList.remove('transparent-route');
      offSettings();
      offOpen();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (!settings || !payload) {
    return null;
  }

  const ringDef = RINGS[payload.category] || RINGS.starter;
  const lang = settings.language;

  const handleSelect = (slice: RingSlice, sat?: RingSatellite) => {
    const actionId = sat?.actionId || slice.actionId;
    const preset = sat?.preset;
    window.luma.executeRingAction({
      actionId,
      category: payload.category,
      files: payload.files.map((f) => f.path),
      preset,
    });
  };

  const handleDropFiles = async (droppedPaths: string[], slice: RingSlice, sat?: RingSatellite) => {
    const detected = await window.luma.detectFiles(droppedPaths);
    const actionId = sat?.actionId || slice.actionId;
    const preset = sat?.preset;
    window.luma.executeRingAction({
      actionId,
      category: detected.category,
      files: detected.files.map((f) => f.path),
      preset,
    });
  };

  return (
    <div
      className="ring-pop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          window.luma.dismissRing();
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        window.luma.dismissRing();
      }}
      onDragOver={(e) => e.preventDefault()}
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'transparent',
        position: 'relative',
      }}
    >
      <RadialWheel
        slices={ringDef.slices}
        style={settings.style}
        material={settings.material}
        accent={settings.accent}
        customColor={settings.customColor}
        language={lang}
        size={settings.ringSize || 276}
        contextFiles={payload.files}
        contextLabel={lang === 'zh' ? ringDef.titleZh : ringDef.title}
        onSelectSlice={handleSelect}
        onDropFilesOnSlice={handleDropFiles}
        onHoverChange={setHoveredSlice}
      />

      {/* Subtle floating caption below wheel when hovering */}
      <div
        style={{
          position: 'absolute',
          bottom: 18,
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(18, 19, 22, 0.86)',
          backdropFilter: 'blur(12px)',
          border: '1px solid rgba(255,255,255,0.14)',
          color: '#ffffff',
          borderRadius: 999,
          padding: '5px 14px',
          fontSize: 12,
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          opacity: hoveredSlice ? 1 : 0.72,
          transition: 'opacity 0.16s ease',
        }}
      >
        {hoveredSlice ? (
          <>
            <strong>{lang === 'zh' ? hoveredSlice.labelZh : hoveredSlice.label}</strong>
            <span style={{ opacity: 0.65, marginLeft: 8 }}>
              {lang === 'zh' ? hoveredSlice.subtitleZh : hoveredSlice.subtitle}
            </span>
          </>
        ) : (
          <span style={{ opacity: 0.78 }}>
            {payload.files.length > 0
              ? payload.files.map((f) => f.name).slice(0, 2).join(', ') +
                (payload.files.length > 2 ? ` +${payload.files.length - 2}` : '')
              : lang === 'zh'
                ? ringDef.contextHintZh
                : ringDef.contextHint}
          </span>
        )}
      </div>
    </div>
  );
};
