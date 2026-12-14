import React, { useEffect } from 'react';

export const FocusBackdropView: React.FC = () => {
  useEffect(() => {
    document.body.classList.add('transparent-route');
    return () => document.body.classList.remove('transparent-route');
  }, []);

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        background: 'rgba(10, 11, 14, 0.56)',
        backdropFilter: 'blur(8px)',
        pointerEvents: 'none',
      }}
    />
  );
};
