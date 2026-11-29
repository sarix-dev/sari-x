import React from 'react';

interface FortunerLogoProps {
  size?: number;
  className?: string;
  active?: boolean;
}

export const FortunerLogo: React.FC<FortunerLogoProps> = ({
  size = 22,
  className = '',
  active = false,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`transition-all duration-300 ${active ? 'scale-105' : 'opacity-85'} ${className}`}
    >
      <defs>
        {/* Chrome Metallic Gradient */}
        <linearGradient id="fortunerChrome" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="25%" stopColor="#E2E8F0" />
          <stop offset="50%" stopColor="#94A3B8" />
          <stop offset="75%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>

        {/* Active Cyan Glow Gradient */}
        <linearGradient id="fortunerActive" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="40%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>

        {/* Badge Bevel Shadow */}
        <filter id="badgeShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1" stdDeviation="1.5" floodColor="#000000" floodOpacity="0.8" />
        </filter>
      </defs>

      {/* Outer Fortuner Shield Contour */}
      <path
        d="M16 2.5 L28 7 V17 C28 23.5 22.8 28.5 16 30 C9.2 28.5 4 23.5 4 17 V7 L16 2.5 Z"
        fill="#0F1117"
        stroke={active ? 'url(#fortunerActive)' : 'url(#fortunerChrome)'}
        strokeWidth="1.6"
        filter="url(#badgeShadow)"
      />

      {/* Inner Geometric Wings / 4WD Ridge */}
      <path
        d="M16 5.5 L25 9.2 V16.5 C25 21.5 21 25.5 16 27 C11 25.5 7 21.5 7 16.5 V9.2 L16 5.5 Z"
        fill="#181B22"
        stroke={active ? '#38BDF8' : '#475569'}
        strokeWidth="0.8"
      />

      {/* Stylized Bold 'F' Emblem (Fortuner) */}
      {/* Top Crossbar */}
      <path
        d="M11 10 H22 L20.5 13 H14 V15.5 H19.5 L18 18.2 H14 V24 H11 V10 Z"
        fill={active ? 'url(#fortunerActive)' : 'url(#fortunerChrome)'}
      />

      {/* Aerodynamic Speed Slant Notch */}
      <polygon
        points="20.5,10 22.5,10 19,14 17,14"
        fill={active ? '#06B6D4' : '#E2E8F0'}
      />
    </svg>
  );
};
