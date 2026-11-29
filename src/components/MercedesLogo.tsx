import React from 'react';

interface MercedesLogoProps {
  className?: string;
  size?: number;
  glow?: boolean;
  pulse?: boolean;
  pulseKey?: number | string;
  glowColor?: 'cyan' | 'silver';
  active?: boolean;
}

export const MercedesLogo: React.FC<MercedesLogoProps> = ({
  className = '',
  size = 28,
  glow = true,
  pulse = false,
  pulseKey,
  glowColor = 'cyan',
  active = false,
}) => {
  const isCyan = glowColor === 'cyan' || active;

  return (
    <div
      key={pulseKey}
      className={`relative inline-flex items-center justify-center shrink-0 ${
        pulse ? 'animate-logo-pulse' : ''
      } ${active ? 'scale-105' : ''} ${className}`}
      style={{ width: size, height: size, minWidth: size, minHeight: size }}
    >
      {/* Dynamic Pulse Expanding Shockwave Rings */}
      {pulse && (
        <>
          <div
            className={`absolute inset-0 rounded-full border pointer-events-none animate-pulse-ring-1 ${
              isCyan ? 'border-cyan-400 bg-cyan-500/25' : 'border-white bg-white/30'
            }`}
          />
          <div
            className={`absolute inset-0 rounded-full border pointer-events-none animate-pulse-ring-2 ${
              isCyan ? 'border-cyan-300 bg-cyan-400/20' : 'border-white/80 bg-white/20'
            }`}
          />
        </>
      )}

      {/* Ambient Breathing Glow */}
      {glow && (
        <div
          className={`absolute inset-0 rounded-full blur-md pointer-events-none transition-all duration-300 ${
            pulse
              ? isCyan
                ? 'bg-cyan-400/80 scale-150'
                : 'bg-white/80 scale-150'
              : isCyan
              ? 'bg-cyan-500/25 animate-ambient-breathe scale-120'
              : 'bg-white/15 blur-xs scale-110'
          }`}
        />
      )}

      <svg
        viewBox="0 0 100 100"
        className={`w-full h-full relative z-10 transition-transform duration-300 ${
          pulse
            ? isCyan
              ? 'drop-shadow-[0_0_16px_rgba(6,182,212,0.95)] drop-shadow-[0_0_24px_rgba(255,255,255,0.7)]'
              : 'drop-shadow-[0_0_18px_rgba(255,255,255,0.9)]'
            : isCyan
            ? 'drop-shadow-[0_0_10px_rgba(6,182,212,0.7)]'
            : 'drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]'
        }`}
      >
        <defs>
          {/* Silver Chrome Outer Ring Gradient */}
          <linearGradient id="mbChromeRing" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="25%" stopColor="#E2E8F0" />
            <stop offset="55%" stopColor="#94A3B8" />
            <stop offset="80%" stopColor="#475569" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </linearGradient>

          {/* Active Cyan Glow Ring Gradient */}
          <linearGradient id="mbActiveRing" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="40%" stopColor="#38BDF8" />
            <stop offset="70%" stopColor="#06B6D4" />
            <stop offset="100%" stopColor="#0891B2" />
          </linearGradient>
        </defs>

        {/* Outer Circular Ring (Substantial and Bold - 7px stroke) */}
        <circle
          cx="50"
          cy="50"
          r="44"
          stroke={isCyan ? 'url(#mbActiveRing)' : 'url(#mbChromeRing)'}
          strokeWidth="7"
          fill="none"
        />

        {/* Inner metallic accent ring for depth */}
        <circle
          cx="50"
          cy="50"
          r="40"
          stroke={isCyan ? '#38BDF8' : '#CBD5E1'}
          strokeWidth="1"
          fill="none"
          opacity="0.8"
        />

        {/* 3D Faceted Three-Pointed Mercedes-Benz Star (Bold & Wide Geometry) */}
        {/* TOP RAY (Pointing to 50, 6) */}
        {/* Top Ray - Left Facet (Brilliant Light) */}
        <polygon
          points="50,50 50,6 42,48"
          fill={isCyan ? '#F0F9FF' : '#FFFFFF'}
        />
        {/* Top Ray - Right Facet (Metallic Shaded) */}
        <polygon
          points="50,50 50,6 58,48"
          fill={isCyan ? '#38BDF8' : '#94A3B8'}
        />

        {/* BOTTOM-RIGHT RAY (Pointing to 88, 72) */}
        {/* Bottom-Right Ray - Upper Facet (Mid/Light) */}
        <polygon
          points="50,50 88,72 58,48"
          fill={isCyan ? '#BAE6FD' : '#E2E8F0'}
        />
        {/* Bottom-Right Ray - Lower Facet (Deep Metallic Shadow) */}
        <polygon
          points="50,50 88,72 50,58"
          fill={isCyan ? '#0284C7' : '#64748B'}
        />

        {/* BOTTOM-LEFT RAY (Pointing to 12, 72) */}
        {/* Bottom-Left Ray - Upper Facet (Mid/Light) */}
        <polygon
          points="50,50 12,72 42,48"
          fill={isCyan ? '#7DD3FC' : '#CBD5E1'}
        />
        {/* Bottom-Left Ray - Lower Facet (Deep Shadow) */}
        <polygon
          points="50,50 12,72 50,58"
          fill={isCyan ? '#0369A1' : '#475569'}
        />

        {/* Center Faceted Cone Hub */}
        <circle
          cx="50"
          cy="50"
          r="4.5"
          fill={isCyan ? '#38BDF8' : '#FFFFFF'}
          stroke={isCyan ? '#06B6D4' : '#64748B'}
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
};

