import React from 'react';

interface ToyotaLogoProps {
  size?: number;
  className?: string;
  active?: boolean;
}

export const ToyotaLogo: React.FC<ToyotaLogoProps> = ({
  size = 22,
  className = '',
  active = false,
}) => {
  return (
    <svg
      width={size}
      height={(size * 20) / 26}
      viewBox="0 0 26 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`transition-all duration-300 ${active ? 'scale-105' : 'opacity-80'} ${className}`}
    >
      <defs>
        {/* Metallic Chrome Silver Gradient */}
        <linearGradient id="toyotaChrome" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="30%" stopColor="#D8DCE3" />
          <stop offset="70%" stopColor="#8A939E" />
          <stop offset="100%" stopColor="#E2E7EE" />
        </linearGradient>
        {/* Active Glow Gradient */}
        <linearGradient id="toyotaActive" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="50%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
      </defs>

      {/* Outer Ellipse */}
      <ellipse
        cx="13"
        cy="10"
        rx="12"
        ry="8.5"
        stroke={active ? 'url(#toyotaActive)' : 'url(#toyotaChrome)'}
        strokeWidth="1.8"
        fill="none"
      />

      {/* Inner Vertical Ellipse (Head/Heart) */}
      <ellipse
        cx="13"
        cy="8.5"
        rx="3.4"
        ry="6.5"
        stroke={active ? 'url(#toyotaActive)' : 'url(#toyotaChrome)'}
        strokeWidth="1.6"
        fill="none"
      />

      {/* Inner Horizontal Ellipse (Cross bar) */}
      <ellipse
        cx="13"
        cy="7"
        rx="8.2"
        ry="3"
        stroke={active ? 'url(#toyotaActive)' : 'url(#toyotaChrome)'}
        strokeWidth="1.6"
        fill="none"
      />
    </svg>
  );
};
