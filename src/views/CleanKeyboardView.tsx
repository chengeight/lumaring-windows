import React, { useEffect, useState } from 'react';
import { Keyboard } from 'lucide-react';

export const CleanKeyboardView: React.FC = () => {
  const [expiresAt, setExpiresAt] = useState(Date.now() + 60000);
  const [remainingSec, setRemainingSec] = useState(60);
  const [lockMouse, setLockMouse] = useState(false);

  useEffect(() => {
    document.body.classList.add('transparent-route');
    const off = window.luma.onCleanKeyboardState((s) => {
      setExpiresAt(s.expiresAt);
      setLockMouse(s.lockMouse);
    });
    const timer = setInterval(() => {
      setRemainingSec(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    }, 250);
    return () => {
      document.body.classList.remove('transparent-route');
      off();
      clearInterval(timer);
    };
  }, [expiresAt]);

  return (
    <div style={{ width: '100vw', height: '100vh', display: 'grid', placeItems: 'center', padding: 12 }}>
      <div
        style={{
          width: '100%',
          background: 'rgba(18, 19, 22, 0.94)',
          backdropFilter: 'blur(20px)',
          border: '1px solid rgba(184,242,92,0.5)',
          borderRadius: 24,
          padding: '18px 22px',
          color: '#ffffff',
          textAlign: 'center',
          boxShadow: '0 20px 44px rgba(0,0,0,0.45)',
        }}
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#b8f25c', fontWeight: 750, fontSize: 15 }}>
          <Keyboard size={20} />
          清洁锁键盘模式已开启 {lockMouse ? '(含鼠标)' : ''}
        </div>
        <div style={{ fontSize: 32, fontWeight: 800, fontFamily: 'var(--mono)', margin: '8px 0' }}>
          {remainingSec}s
        </div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', lineHeight: 1.5 }}>
          安全解锁方式：<strong>长按 Ctrl + Alt 1.5 秒</strong> 或 <strong>连按 5 次 Esc</strong>
        </div>
      </div>
    </div>
  );
};
