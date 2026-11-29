import React from 'react';

interface SariXBrandEmblemProps {
  size?: number;
  glow?: boolean;
  pulse?: boolean;
  pulseKey?: string | number;
  glowColor?: 'cyan' | 'amber';
  className?: string;
}

export const SariXBrandEmblem: React.FC<SariXBrandEmblemProps> = ({
  size = 28,
  glow = false,
  pulse = false,
  pulseKey,
  glowColor = 'cyan',
  className = '',
}) => {
  const gradId = `sariXGrad-${glowColor}-${size}`;
  const strokeColor = glowColor === 'amber' ? '#f59e0b' : '#22d3ee';

  return (
    <div
      key={pulseKey}
      className={`inline-flex items-center justify-center shrink-0 select-none ${
        pulse ? 'animate-pulse' : ''
      } ${className}`}
      style={{
        width: size,
        height: size,
        filter: glow
          ? `drop-shadow(0 0 8px ${
              glowColor === 'amber' ? 'rgba(245,158,11,0.55)' : 'rgba(34,211,238,0.55)'
            })`
          : undefined,
      }}
      aria-label="شعار منصة ساري X المستقلة"
    >
      <svg viewBox="0 0 64 64" width={size} height={size} fill="none">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={strokeColor} />
            <stop offset="50%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#fe2c55" />
          </linearGradient>
        </defs>
        <rect
          x="4"
          y="4"
          width="56"
          height="56"
          rx="16"
          fill="#09090b"
          stroke={`url(#${gradId})`}
          strokeWidth="3.5"
        />
        <path
          d="M21 21L43 43M43 21L21 43"
          stroke={`url(#${gradId})`}
          strokeWidth="5"
          strokeLinecap="round"
        />
        <circle cx="32" cy="32" r="5" fill="#09090b" stroke={strokeColor} strokeWidth="2.5" />
      </svg>
    </div>
  );
};

export default SariXBrandEmblem;
