import React, { useId } from 'react';

interface BmwLogoProps {
  size?: number;
  className?: string;
  active?: boolean;
}

export const BmwLogo: React.FC<BmwLogoProps> = ({
  size = 24,
  className = '',
  active = false,
}) => {
  const uid = useId().replace(/:/g, '');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`transition-all duration-300 ${active ? 'scale-105' : 'opacity-95'} ${className}`}
    >
      <defs>
        {/* Outer Chrome Bezel Gradient */}
        <linearGradient id={`bmwOuter_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="25%" stopColor="#CBD5E1" />
          <stop offset="50%" stopColor="#64748B" />
          <stop offset="75%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#F1F5F9" />
        </linearGradient>

        {/* Active M-Power Cyan / Blue Glow Ring */}
        <linearGradient id={`bmwActiveRing_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#0066B1" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>

        {/* Bavarian Blue Gradient */}
        <linearGradient id={`bmwBlue_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0083D6" />
          <stop offset="100%" stopColor="#005A9C" />
        </linearGradient>

        {/* Pure White Quadrant Gradient */}
        <linearGradient id={`bmwWhite_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>

        {/* Inner quadrants clip path */}
        <clipPath id={`bmwClip_${uid}`}>
          <circle cx="50" cy="50" r="30" />
        </clipPath>
      </defs>

      {/* Drop Shadow Ring */}
      <circle cx="50" cy="50" r="48" fill="#050608" />

      {/* 1. Outer Chrome Rim */}
      <circle
        cx="50"
        cy="50"
        r="47"
        stroke={active ? `url(#bmwActiveRing_${uid})` : `url(#bmwOuter_${uid})`}
        strokeWidth="3.5"
        fill="#090A0E"
      />

      {/* 2. Black Ring for Letters */}
      <circle cx="50" cy="50" r="44" fill="#0C0E12" />

      {/* 3. BMW Silver Letters (B, M, W) */}
      <g fill="#F8FAFC" fontFamily="sans-serif" fontWeight="900" fontSize="11" letterSpacing="0.5">
        {/* Letter B */}
        <text
          x="30"
          y="24"
          textAnchor="middle"
          transform="rotate(-40 30 24)"
          fill="#FFFFFF"
          filter="drop-shadow(0 1px 1px rgba(0,0,0,0.8))"
        >
          B
        </text>

        {/* Letter M */}
        <text
          x="50"
          y="18"
          textAnchor="middle"
          fill="#FFFFFF"
          filter="drop-shadow(0 1px 1px rgba(0,0,0,0.8))"
        >
          M
        </text>

        {/* Letter W */}
        <text
          x="70"
          y="24"
          textAnchor="middle"
          transform="rotate(40 70 24)"
          fill="#FFFFFF"
          filter="drop-shadow(0 1px 1px rgba(0,0,0,0.8))"
        >
          W
        </text>
      </g>

      {/* 4. Inner Chrome Separator Ring */}
      <circle
        cx="50"
        cy="50"
        r="31"
        stroke="#E2E8F0"
        strokeWidth="1.8"
        fill="none"
      />

      {/* 5. The 4 Quadrants (Bavarian Propeller Pattern) */}
      <g clipPath={`url(#bmwClip_${uid})`}>
        {/* Top-Right Quadrant: Blue */}
        <path d="M50 50 L50 20 A30 30 0 0 1 80 50 Z" fill={`url(#bmwBlue_${uid})`} />

        {/* Top-Left Quadrant: White */}
        <path d="M50 50 L20 50 A30 30 0 0 1 50 20 Z" fill={`url(#bmwWhite_${uid})`} />

        {/* Bottom-Left Quadrant: Blue */}
        <path d="M50 50 L50 80 A30 30 0 0 1 20 50 Z" fill={`url(#bmwBlue_${uid})`} />

        {/* Bottom-Right Quadrant: White */}
        <path d="M50 50 L80 50 A30 30 0 0 1 50 80 Z" fill={`url(#bmwWhite_${uid})`} />
      </g>

      {/* 6. Precision Hairline Silver Cross Separator */}
      <line x1="50" y1="20" x2="50" y2="80" stroke="#CBD5E1" strokeWidth="1.2" />
      <line x1="20" y1="50" x2="80" y2="50" stroke="#CBD5E1" strokeWidth="1.2" />

      {/* 7. Center Specular Highlight Reflection */}
      <ellipse
        cx="44"
        cy="36"
        rx="16"
        ry="8"
        transform="rotate(-25 44 36)"
        fill="#FFFFFF"
        opacity={active ? '0.25' : '0.15'}
        className="pointer-events-none"
      />
    </svg>
  );
};
