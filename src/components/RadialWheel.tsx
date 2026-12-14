import React, { useMemo, useState } from 'react';
import { ACCENT_TOKENS } from '../data/rings';
import {
  AccentPreset,
  AppLanguage,
  FileContextInfo,
  RingMaterial,
  RingSatellite,
  RingSlice,
  RingStyle,
} from '../types/luma';
import { RingIcon } from './RingIcon';

interface RadialWheelProps {
  slices: RingSlice[];
  style: RingStyle;
  material: RingMaterial;
  accent: AccentPreset;
  customColor?: string;
  language?: AppLanguage;
  size?: number;
  contextFiles?: FileContextInfo[];
  contextLabel?: string;
  showExternalLabels?: boolean;
  onSelectSlice: (slice: RingSlice, satellite?: RingSatellite) => void;
  onDropFilesOnSlice?: (files: string[], slice: RingSlice, satellite?: RingSatellite) => void;
  onHoverChange?: (slice: RingSlice | null) => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function wedgePath(cx: number, cy: number, rInner: number, rOuter: number, startDeg: number, endDeg: number) {
  const p1 = polarToCartesian(cx, cy, rOuter, startDeg);
  const p2 = polarToCartesian(cx, cy, rOuter, endDeg);
  const p3 = polarToCartesian(cx, cy, rInner, endDeg);
  const p4 = polarToCartesian(cx, cy, rInner, startDeg);
  return `M ${p1.x} ${p1.y} A ${rOuter} ${rOuter} 0 0 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rInner} ${rInner} 0 0 0 ${p4.x} ${p4.y} Z`;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(255, 159, 67, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const RadialWheel: React.FC<RadialWheelProps> = ({
  slices,
  style,
  material,
  accent,
  customColor = '#b8f25c',
  language = 'zh',
  size = 264,
  contextFiles = [],
  contextLabel,
  showExternalLabels = false,
  onSelectSlice,
  onDropFilesOnSlice,
  onHoverChange,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [hoveredSatId, setHoveredSatId] = useState<string | null>(null);

  const tokens = useMemo(() => {
    if (accent === 'custom') {
      return {
        accent: customColor,
        pick: customColor,
        lqGlow: customColor,
        lqA: customColor,
        lqB: '#5cd1ff',
      };
    }
    return ACCENT_TOKENS[accent] || ACCENT_TOKENS.amber;
  }, [accent, customColor]);

  // Material surface opacity & blur matching lumaring.app CSS
  const matStyle = useMemo(() => {
    const tint = style === 'mono' ? '26, 31, 43' : '22, 23, 25';
    if (material === 'clear') {
      return {
        tint,
        alpha: 0.34,
        backdrop: 'blur(14px) saturate(1.55)',
        sheen: 'linear-gradient(135deg, rgba(255,255,255,0.22), rgba(255,255,255,0.03) 62%)',
        border: '1px solid rgba(255,255,255,0.28)',
      };
    }
    if (material === 'solid') {
      return {
        tint,
        alpha: 0.93,
        backdrop: 'blur(30px)',
        sheen: 'linear-gradient(160deg, rgba(255,255,255,0.09), transparent 45%)',
        border: '1px solid rgba(255,255,255,0.16)',
      };
    }
    // frosted
    return {
      tint,
      alpha: 0.56,
      backdrop: 'blur(18px) saturate(1.6)',
      sheen: 'linear-gradient(180deg, rgba(255,255,255,0.12), transparent 52%)',
      border: '1px solid rgba(255,255,255,0.20)',
    };
  }, [material, style]);

  const count = Math.max(1, slices.length);
  const stepDeg = 360 / count;
  const cx = 150;
  const cy = 150;
  const rOuter = 136;
  const rInner = 52;
  const rIcon = 95;
  const scaleFactor = size / 300;
  const outerPad = showExternalLabels ? 72 : 52;
  const wrapperSize = size + outerPad * 2;

  const activeSlice = hoveredIdx !== null ? slices[hoveredIdx] : null;

  const setHover = (idx: number | null) => {
    setHoveredIdx(idx);
    if (idx === null) setHoveredSatId(null);
    onHoverChange?.(idx !== null ? slices[idx] : null);
  };

  // Determine center hub text
  let centerTitle = '';
  let centerSub = '';
  if (activeSlice) {
    centerTitle = language === 'zh' ? activeSlice.labelZh : activeSlice.label;
    centerSub = style === 'mono' ? (language === 'zh' ? `${count} 项操作` : `${count} actions`) : '';
  } else if (contextFiles.length === 1) {
    const f = contextFiles[0];
    centerTitle = f.name.length > 12 ? `${f.name.slice(0, 10)}…` : f.name;
    centerSub = f.isDirectory ? (language === 'zh' ? '文件夹' : 'Folder') : formatBytes(f.size);
  } else if (contextFiles.length > 1) {
    centerTitle = language === 'zh' ? `${contextFiles.length} 个项目` : `${contextFiles.length} items`;
    const total = contextFiles.reduce((s, f) => s + f.size, 0);
    centerSub = formatBytes(total);
  } else {
    centerTitle = contextLabel || (language === 'zh' ? '快捷环' : 'Quick');
    centerSub = style === 'mono' ? `${count} actions` : 'Luma';
  }

  // Liquid organic radial bulge path toward hovered slice
  const activeMidDeg = hoveredIdx !== null ? hoveredIdx * stepDeg + stepDeg / 2 : 0;
  const liquidBulgePath = useMemo(() => {
    if (style !== 'liquid' || hoveredIdx === null) return '';
    const mid = activeMidDeg;
    const pLeft = polarToCartesian(cx, cy, rOuter - 2, mid - 24);
    const pPeak = polarToCartesian(cx, cy, rOuter + 24, mid);
    const pRight = polarToCartesian(cx, cy, rOuter - 2, mid + 24);
    const c1 = polarToCartesian(cx, cy, rOuter + 14, mid - 11);
    const c2 = polarToCartesian(cx, cy, rOuter + 14, mid + 11);
    const pInner1 = polarToCartesian(cx, cy, rInner + 6, mid + 20);
    const pInner2 = polarToCartesian(cx, cy, rInner + 6, mid - 20);
    return `M ${pLeft.x} ${pLeft.y} Q ${c1.x} ${c1.y} ${pPeak.x} ${pPeak.y} Q ${c2.x} ${c2.y} ${pRight.x} ${pRight.y} L ${pInner1.x} ${pInner1.y} A ${rInner + 6} ${rInner + 6} 0 0 0 ${pInner2.x} ${pInner2.y} Z`;
  }, [style, hoveredIdx, activeMidDeg]);

  const handleDragDrop = (e: React.DragEvent, slice: RingSlice, sat?: RingSatellite) => {
    if (!onDropFilesOnSlice) return;
    e.preventDefault();
    e.stopPropagation();
    const dropped = Array.from(e.dataTransfer.files || [])
      .map((f) => window.luma?.getPathForFile(f) || '')
      .filter(Boolean);
    if (dropped.length > 0) {
      onDropFilesOnSlice(dropped, slice, sat);
    }
  };

  return (
    <div
      style={{
        position: 'relative',
        width: wrapperSize,
        height: wrapperSize,
        display: 'grid',
        placeItems: 'center',
        flexShrink: 0,
      }}
      onMouseLeave={() => setHover(null)}
    >
      {/* Main circular wheel container */}
      <div
        style={{
          position: 'relative',
          width: size,
          height: size,
        }}
      >
        {/* Disc backdrop for Ring / Liquid / Mono / Glass */}
        {style !== 'solar' && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              background: `${matStyle.sheen}, rgba(${matStyle.tint}, ${matStyle.alpha})`,
              backdropFilter: matStyle.backdrop,
              WebkitBackdropFilter: matStyle.backdrop,
              border: matStyle.border,
              boxShadow: '0 22px 48px rgba(0, 0, 0, 0.36), inset 0 0 0 1px rgba(255,255,255,0.08)',
              pointerEvents: 'none',
              transition: 'background 0.28s var(--ease)',
            }}
          />
        )}

        {/* Solar Style: 8 orbiting satellite orbs */}
        {style === 'solar' && (
          <div style={{ position: 'absolute', inset: 0 }}>
            {slices.map((slice, idx) => {
              const angleDeg = idx * stepDeg + stepDeg / 2;
              const pos = polarToCartesian(150, 150, 102, angleDeg);
              const isHover = hoveredIdx === idx;
              const orbPx = 58 * scaleFactor;
              return (
                <button
                  key={slice.id}
                  type="button"
                  onMouseEnter={() => setHover(idx)}
                  onClick={() => onSelectSlice(slice)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setHover(idx);
                  }}
                  onDrop={(e) => handleDragDrop(e, slice)}
                  style={{
                    position: 'absolute',
                    left: pos.x * scaleFactor,
                    top: pos.y * scaleFactor,
                    width: orbPx,
                    height: orbPx,
                    transform: `translate(-50%, -50%) scale(${isHover ? 1.1 : 1})`,
                    borderRadius: '50%',
                    border: isHover
                      ? `1.5px solid ${hexToRgba(tokens.accent, 0.72)}`
                      : '1px solid rgba(255,255,255,0.2)',
                    background: isHover
                      ? `linear-gradient(135deg, ${hexToRgba(tokens.accent, 0.28)}, ${hexToRgba(tokens.accent, 0.14)}), rgba(${matStyle.tint}, ${Math.min(0.92, matStyle.alpha + 0.12)})`
                      : `rgba(${matStyle.tint}, ${Math.min(0.88, matStyle.alpha + 0.08)})`,
                    backdropFilter: matStyle.backdrop,
                    color: isHover ? tokens.accent : 'rgba(255,255,255,0.9)',
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                    boxShadow: isHover
                      ? `0 0 20px ${hexToRgba(tokens.accent, 0.36)}, 0 10px 20px rgba(0,0,0,0.3)`
                      : '0 8px 18px rgba(0,0,0,0.28)',
                    transition: 'transform 0.22s var(--ease-out), background 0.2s var(--ease), box-shadow 0.2s var(--ease)',
                  }}
                >
                  <RingIcon name={slice.icon} size={Math.round(19 * scaleFactor)} />
                </button>
              );
            })}
          </div>
        )}

        {/* SVG Wedge Layer for Ring, Glass, Liquid, Mono */}
        {style !== 'solar' && (
          <svg
            viewBox="0 0 300 300"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              overflow: 'visible',
            }}
          >
            <defs>
              <linearGradient id="lumaLiquidGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={tokens.lqGlow} stopOpacity="0.92" />
                <stop offset="50%" stopColor={tokens.lqA} stopOpacity="0.88" />
                <stop offset="100%" stopColor={tokens.lqB} stopOpacity="0.9" />
              </linearGradient>
              <filter id="lumaLiquidBlur" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Liquid glowing bulge */}
            {style === 'liquid' && hoveredIdx !== null && (
              <path
                d={liquidBulgePath}
                fill="url(#lumaLiquidGrad)"
                filter="url(#lumaLiquidBlur)"
                style={{
                  transition: 'all 0.22s var(--ease-out)',
                  pointerEvents: 'none',
                }}
              />
            )}

            {/* 8 radial slices */}
            {slices.map((slice, idx) => {
              const startDeg = idx * stepDeg;
              const endDeg = startDeg + stepDeg;
              const midDeg = startDeg + stepDeg / 2;
              const isHover = hoveredIdx === idx;
              const gap = style === 'glass' ? 2.4 : 0;
              const pathD = wedgePath(
                cx,
                cy,
                style === 'glass' ? rInner + 6 : rInner,
                style === 'glass' ? rOuter - 4 : rOuter,
                startDeg + gap,
                endDeg - gap
              );

              let fill = 'transparent';
              let stroke = 'none';
              let strokeWidth = 0;

              if (style === 'ring') {
                fill = isHover ? hexToRgba(tokens.accent, 0.24) : 'transparent';
              } else if (style === 'glass') {
                fill = isHover ? tokens.pick : 'rgba(255,255,255,0.06)';
                stroke = isHover ? tokens.pick : 'rgba(255,255,255,0.14)';
                strokeWidth = 1;
              } else if (style === 'liquid') {
                fill = isHover ? 'rgba(255,255,255,0.08)' : 'transparent';
              }

              const iconPos = polarToCartesian(cx, cy, rIcon, midDeg);
              const iconColor =
                style === 'glass' && isHover
                  ? '#131316'
                  : style === 'liquid' && isHover
                    ? '#ffffff'
                    : isHover
                      ? tokens.accent
                      : 'rgba(255,255,255,0.88)';

              return (
                <g
                  key={slice.id}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHover(idx)}
                  onClick={() => onSelectSlice(slice)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setHover(idx);
                  }}
                  onDrop={(e) => handleDragDrop(e, slice)}
                >
                  <path
                    d={pathD}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    strokeLinejoin="round"
                    style={{ transition: 'fill 0.16s var(--ease), stroke 0.16s var(--ease)' }}
                  />

                  {/* Hairline divider for Ring style */}
                  {style === 'ring' && (
                    <line
                      x1={polarToCartesian(cx, cy, rInner, startDeg).x}
                      y1={polarToCartesian(cx, cy, rInner, startDeg).y}
                      x2={polarToCartesian(cx, cy, rOuter, startDeg).x}
                      y2={polarToCartesian(cx, cy, rOuter, startDeg).y}
                      stroke="rgba(255,255,255,0.22)"
                      strokeWidth="1"
                      pointerEvents="none"
                    />
                  )}

                  {/* Mono style subtle rim ticks on hover */}
                  {style === 'mono' && isHover && (
                    <>
                      {[-8, 0, 8].map((offset) => {
                        const t1 = polarToCartesian(cx, cy, rOuter - 8, midDeg + offset);
                        const t2 = polarToCartesian(cx, cy, rOuter - 2, midDeg + offset);
                        return (
                          <line
                            key={offset}
                            x1={t1.x}
                            y1={t1.y}
                            x2={t2.x}
                            y2={t2.y}
                            stroke={tokens.accent}
                            strokeWidth={offset === 0 ? 2 : 1.3}
                            strokeLinecap="round"
                            pointerEvents="none"
                          />
                        );
                      })}
                    </>
                  )}

                  {/* Slice icon positioned inside wedge */}
                  <foreignObject
                    x={iconPos.x - 14}
                    y={iconPos.y - 14}
                    width="28"
                    height="28"
                    style={{ pointerEvents: 'none' }}
                  >
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        display: 'grid',
                        placeItems: 'center',
                        color: iconColor,
                        transform: isHover ? 'scale(1.12)' : 'scale(1)',
                        transition: 'transform 0.18s var(--ease-out), color 0.15s var(--ease)',
                      }}
                    >
                      <RingIcon name={slice.icon} size={19} strokeWidth={1.55} />
                    </div>
                  </foreignObject>
                </g>
              );
            })}

            {/* Rotating pointer tick on center hub perimeter */}
            {hoveredIdx !== null && style !== 'glass' && (
              <line
                x1={polarToCartesian(cx, cy, rInner + 2, activeMidDeg).x}
                y1={polarToCartesian(cx, cy, rInner + 2, activeMidDeg).y}
                x2={polarToCartesian(cx, cy, rInner + 10, activeMidDeg).x}
                y2={polarToCartesian(cx, cy, rInner + 10, activeMidDeg).y}
                stroke={tokens.accent}
                strokeWidth="2"
                strokeLinecap="round"
                pointerEvents="none"
                style={{ transition: 'all 0.12s var(--ease-out)' }}
              />
            )}
          </svg>
        )}

        {/* Center Hub */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            width: style === 'glass' ? 104 * scaleFactor : 98 * scaleFactor,
            height: style === 'glass' ? 104 * scaleFactor : 98 * scaleFactor,
            borderRadius: '50%',
            background:
              style === 'glass'
                ? '#161619e6'
                : style === 'mono'
                  ? 'rgba(22, 26, 36, 0.92)'
                  : `rgba(${matStyle.tint}, ${Math.min(0.95, matStyle.alpha + 0.28)})`,
            border:
              style === 'glass'
                ? '4px solid rgba(255,255,255,0.88)'
                : '1px solid rgba(255,255,255,0.16)',
            boxShadow: '0 6px 20px rgba(0,0,0,0.34)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 8,
            textAlign: 'center',
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              color: '#ffffff',
              fontSize: Math.max(11, Math.round(13.5 * scaleFactor)),
              fontWeight: 620,
              lineHeight: 1.15,
              maxWidth: '100%',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {centerTitle}
          </span>
          {centerSub && (
            <span
              style={{
                color: 'rgba(255,255,255,0.58)',
                fontSize: Math.max(9, Math.round(10.5 * scaleFactor)),
                fontWeight: 500,
                marginTop: 3,
                maxWidth: '100%',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {centerSub}
            </span>
          )}
        </div>
      </div>

      {/* Satellite Sub-Bubbles (e.g. PNG, JPG, WebP, •••) */}
      {activeSlice?.satellites && activeSlice.satellites.length > 0 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
          }}
        >
          {activeSlice.satellites.map((sat, sIdx) => {
            const totalSats = activeSlice.satellites!.length;
            const spread = 24;
            const offsetDeg = (sIdx - (totalSats - 1) / 2) * spread;
            const satAngle = activeMidDeg + offsetDeg;
            const satDist = size / 2 + 28;
            const centerPx = wrapperSize / 2;
            const pos = polarToCartesian(centerPx, centerPx, satDist, satAngle);
            const satHover = hoveredSatId === sat.id;

            return (
              <button
                key={sat.id}
                type="button"
                onMouseEnter={() => setHoveredSatId(sat.id)}
                onMouseLeave={() => setHoveredSatId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSlice(activeSlice, sat);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setHoveredSatId(sat.id);
                }}
                onDrop={(e) => handleDragDrop(e, activeSlice, sat)}
                style={{
                  position: 'absolute',
                  left: pos.x,
                  top: pos.y,
                  transform: `translate(-50%, -50%) scale(${satHover ? 1.12 : 1})`,
                  minWidth: 42,
                  height: 36,
                  padding: '0 10px',
                  borderRadius: 999,
                  border: satHover ? `1px solid ${tokens.accent}` : '1px solid rgba(255,255,255,0.22)',
                  background: satHover ? tokens.accent : 'rgba(22, 23, 27, 0.88)',
                  color: satHover ? '#131316' : '#ffffff',
                  fontSize: 11.5,
                  fontWeight: 650,
                  cursor: 'pointer',
                  pointerEvents: 'auto',
                  boxShadow: '0 8px 20px rgba(0,0,0,0.32)',
                  backdropFilter: 'blur(12px)',
                  transition: 'transform 0.16s var(--ease-out), background 0.15s var(--ease), color 0.15s var(--ease)',
                }}
              >
                {language === 'zh' && sat.labelZh ? sat.labelZh : sat.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Optional External Ring Labels (Showcase mode) */}
      {showExternalLabels && (
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          {slices.map((slice, idx) => {
            // Hide external label where satellite bubbles appear so they never overlap
            if (hoveredIdx === idx && slice.satellites && slice.satellites.length > 0) return null;
            const angle = idx * stepDeg + stepDeg / 2;
            const pos = polarToCartesian(wrapperSize / 2, wrapperSize / 2, size / 2 + 30, angle);
            const isHover = hoveredIdx === idx;
            return (
              <span
                key={slice.id}
                style={{
                  position: 'absolute',
                  left: pos.x,
                  top: pos.y,
                  transform: 'translate(-50%, -50%)',
                  fontSize: 12,
                  fontWeight: isHover ? 700 : 500,
                  color: isHover ? 'var(--ink)' : 'var(--muted)',
                  whiteSpace: 'nowrap',
                  transition: 'color 0.16s var(--ease), font-weight 0.16s var(--ease)',
                }}
              >
                {language === 'zh' ? slice.labelZh : slice.label}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};
