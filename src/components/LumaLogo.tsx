import React from 'react';

export const LumaLogo: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 256 256" fill="none" style={{ flexShrink: 0 }}>
    <defs>
      <linearGradient id="lumaLimeGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#ccfa6e" />
        <stop offset="100%" stopColor="#a8e846" />
      </linearGradient>
    </defs>
    <rect x="12" y="12" width="232" height="232" rx="58" fill="url(#lumaLimeGrad)" />
    <rect x="12" y="12" width="232" height="232" rx="58" stroke="#131316" strokeOpacity="0.1" strokeWidth="4" />
    <path d="M74 202 C74 148 90 112 128 112 C166 112 182 148 182 202 Z" fill="#131316" />
    <circle cx="128" cy="118" r="46" fill="#131316" />
    <ellipse cx="111" cy="116" rx="8" ry="12" fill="#ffffff" />
    <ellipse cx="145" cy="116" rx="8" ry="12" fill="#ffffff" />
    <circle cx="113" cy="116" r="4" fill="#131316" />
    <circle cx="147" cy="116" r="4" fill="#131316" />
  </svg>
);
