import React from 'react';

interface VolkswagenLogoProps {
  size?: number;
  className?: string;
  active?: boolean;
}

export const VolkswagenLogo: React.FC<VolkswagenLogoProps> = ({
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
        {/* Chrome Metallic Silver Gradient */}
        <linearGradient id="vwChrome" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="35%" stopColor="#CBD5E1" />
          <stop offset="70%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>

        {/* Active Cyan Glow Gradient */}
        <linearGradient id="vwActive" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="50%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>

        {/* Deep Blue VW Background */}
        <radialGradient id="vwBlueBg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0B132B" />
          <stop offset="100%" stopColor="#050814" />
        </radialGradient>
      </defs>

      {/* Outer Circle Container */}
      <circle
        cx="16"
        cy="16"
        r="14.5"
        fill="url(#vwBlueBg)"
        stroke={active ? 'url(#vwActive)' : 'url(#vwChrome)'}
        strokeWidth="1.8"
      />

      {/* Inner Thin Border */}
      <circle
        cx="16"
        cy="16"
        r="13.2"
        stroke={active ? '#06B6D4' : '#64748B'}
        strokeWidth="0.5"
        fill="none"
      />

      {/* Stylized 'V' letter (Top) */}
      <path
        d="M9.5 6.5 L12.8 14.8 H14.3 L16 10.5 L17.7 14.8 H19.2 L22.5 6.5 H20.5 L18.3 12.5 L16.8 8.5 H15.2 L13.7 12.5 L11.5 6.5 Z"
        fill={active ? 'url(#vwActive)' : 'url(#vwChrome)'}
      />

      {/* Horizontal Gap Line between V and W */}
      <line x1="12" y1="16" x2="20" y2="16" stroke="#050814" strokeWidth="1" />

      {/* Stylized 'W' letter (Bottom) */}
      <path
        d="M7.8 12.8 L12.5 24.5 H14.2 L16 19.8 L17.8 24.5 H19.5 L24.2 12.8 H22.2 L18.5 22.2 L16.8 17.2 H15.2 L13.5 22.2 L9.8 12.8 Z"
        fill={active ? 'url(#vwActive)' : 'url(#vwChrome)'}
      />
    </svg>
  );
};
