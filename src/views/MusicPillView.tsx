import React, { useEffect, useState } from 'react';
import { Disc3, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { NowPlayingInfo } from '../types/luma';

export const MusicPillView: React.FC = () => {
  const [info, setInfo] = useState<NowPlayingInfo>({
    title: 'Luma Music Pill',
    artist: 'Spotify / Windows Media',
    source: 'System',
    isPlaying: false,
  });
  const [orbMode, setOrbMode] = useState(false);

  const poll = () => {
    window.luma.getNowPlaying().then(setInfo).catch(() => {});
  };

  useEffect(() => {
    document.body.classList.add('transparent-route');
    poll();
    const timer = setInterval(poll, 2500);
    return () => {
      document.body.classList.remove('transparent-route');
      clearInterval(timer);
    };
  }, []);

  if (orbMode) {
    return (
      <div style={{ width: '100vw', height: '100vh', display: 'grid', placeItems: 'center' }}>
        <div
          className="drag-region"
          style={{
            width: 58,
            height: 58,
            borderRadius: '50%',
            background: 'rgba(18, 19, 22, 0.92)',
            border: '1.5px solid rgba(184,242,92,0.7)',
            display: 'grid',
            placeItems: 'center',
            color: '#b8f25c',
            boxShadow: '0 10px 26px rgba(0,0,0,0.36)',
            cursor: 'pointer',
          }}
        >
          <button
            type="button"
            className="no-drag"
            onClick={() => setOrbMode(false)}
            style={{ border: 'none', background: 'transparent', color: '#b8f25c', cursor: 'pointer', display: 'grid', placeItems: 'center' }}
          >
            <Disc3 size={26} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: '100vw', height: '100vh', display: 'grid', placeItems: 'center', padding: 8 }}>
      <div
        className="drag-region"
        style={{
          width: '100%',
          background: 'rgba(18, 19, 22, 0.92)',
          backdropFilter: 'blur(20px)',
          border: '1px solid rgba(255,255,255,0.16)',
          borderRadius: 999,
          padding: '10px 14px',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          boxShadow: '0 14px 32px rgba(0,0,0,0.35)',
        }}
      >
        <button
          type="button"
          className="no-drag"
          onClick={() => setOrbMode(true)}
          title="折叠为悬浮球"
          style={{
            width: 38,
            height: 38,
            borderRadius: '50%',
            border: 'none',
            background: '#b8f25c',
            color: '#131316',
            display: 'grid',
            placeItems: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <Disc3 size={19} />
        </button>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {info.title}
          </div>
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.62)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {info.artist || info.source}
          </div>
        </div>

        <div className="no-drag" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            onClick={() => window.luma.mediaControl('prev')}
            style={{ border: 'none', background: 'transparent', color: '#fff', cursor: 'pointer', padding: 4 }}
          >
            <SkipBack size={15} />
          </button>
          <button
            type="button"
            onClick={() => {
              window.luma.mediaControl('play_pause');
              setTimeout(poll, 350);
            }}
            style={{
              width: 30,
              height: 30,
              borderRadius: '50%',
              border: 'none',
              background: 'rgba(255,255,255,0.16)',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            {info.isPlaying ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button
            type="button"
            onClick={() => window.luma.mediaControl('next')}
            style={{ border: 'none', background: 'transparent', color: '#fff', cursor: 'pointer', padding: 4 }}
          >
            <SkipForward size={15} />
          </button>
          <button
            type="button"
            onClick={() => window.luma.closeCurrentWindow()}
            style={{ border: 'none', background: 'transparent', color: 'rgba(255,255,255,0.55)', cursor: 'pointer', padding: 4 }}
          >
            <X size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
