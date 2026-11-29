import React from 'react';

interface PorscheLogoProps {
  size?: number;
  className?: string;
  active?: boolean;
}

export const PorscheLogo: React.FC<PorscheLogoProps> = ({
  size = 22,
  className = '',
  active = false,
}) => {
  return (
    <svg
      width={size}
      height={(size * 26) / 22}
      viewBox="0 0 24 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`transition-all duration-300 ${active ? 'scale-105' : 'opacity-85'} ${className}`}
    >
      <defs>
        {/* Porsche Gold Crest Gradient */}
        <linearGradient id="porscheGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF2B2" />
          <stop offset="30%" stopColor="#E5B942" />
          <stop offset="70%" stopColor="#C99420" />
          <stop offset="100%" stopColor="#875E06" />
        </linearGradient>

        {/* Active Cyan-Gold Glow */}
        <linearGradient id="porscheActive" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="50%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#E5B942" />
        </linearGradient>

        {/* Crimson Red for Wurttemberg Stripes */}
        <linearGradient id="porscheRed" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#9F1239" />
        </linearGradient>
      </defs>

      {/* Outer Shield Outline */}
      <path
        d="M12 1.5 L21.5 4.5 V15.5 C21.5 21 17 25 12 26.5 C7 25 2.5 21 2.5 15.5 V4.5 L12 1.5 Z"
        fill="#0D0E12"
        stroke={active ? 'url(#porscheActive)' : 'url(#porscheGold)'}
        strokeWidth="1.5"
      />

      {/* Gold Rim Inner Border */}
      <path
        d="M12 3 L19.8 5.6 V15 C19.8 19.8 15.8 23.4 12 24.8 C8.2 23.4 4.2 19.8 4.2 15 V5.6 L12 3 Z"
        fill="#14171E"
        stroke={active ? '#22D3EE' : '#E5B942'}
        strokeWidth="0.8"
      />

      {/* Top Banner (PORSCHE text bar) */}
      <path d="M5.5 5.8 H18.5 V8.5 H5.5 Z" fill="url(#porscheGold)" />
      {/* Mini PORSCHE letter representations */}
      <line x1="7" y1="7.2" x2="17" y2="7.2" stroke="#121316" strokeWidth="0.8" strokeDasharray="1.2 0.8" />

      {/* Top-Right & Bottom-Left: Wurttemberg Red and Black stripes */}
      {/* Top-Right Red stripe */}
      <path d="M12.5 9.5 H18 V12 H12.5 Z" fill="url(#porscheRed)" />
      <path d="M12.5 12.5 H18 V14.5 H12.5 Z" fill="#18181B" />

      {/* Bottom-Left Red stripe */}
      <path d="M6 17 H11.5 V19.5 H6 Z" fill="url(#porscheRed)" />
      <path d="M6 20 H11.5 V22 H6 Z" fill="#18181B" />

      {/* Top-Left: Antlers on Gold ground */}
      <path d="M6 9.5 H11.5 V14.5 H6 Z" fill="url(#porscheGold)" opacity="0.9" />
      <path d="M7 11 H10.5 M8 13 H10" stroke="#121316" strokeWidth="0.6" strokeLinecap="round" />

      {/* Bottom-Right: Antlers on Gold ground */}
      <path d="M12.5 17 H18 V22 H12.5 Z" fill="url(#porscheGold)" opacity="0.9" />
      <path d="M13.5 18.5 H17 M14 20.5 H16.5" stroke="#121316" strokeWidth="0.6" strokeLinecap="round" />

      {/* Center Yellow Shield (Stuttgart inescutcheon) */}
      <path
        d="M9.2 12.2 H14.8 V18.2 C14.8 20 12 21 12 21 C12 21 9.2 20 9.2 18.2 V12.2 Z"
        fill="#FACC15"
        stroke="#121316"
        strokeWidth="0.6"
      />

      {/* Stuttgart Prancing Horse Silhouette */}
      <path
        d="M12.2 13.8 C12.2 13.5 12 13.2 11.5 13.3 C11.3 13.6 11 14.1 11.2 14.7 C10.8 14.8 10.3 15.2 10.5 15.8 C10.6 16.3 11 16.6 11.2 17.2 C11.3 17.7 11 18.8 11.2 19 C11.5 18.6 11.7 18.2 11.8 17.5 C12.2 17.6 12.6 18.4 12.8 18.8 C13.1 18.2 12.9 17.2 12.6 16.5 C13 16.1 13.3 15.3 12.8 14.7 C12.7 14.3 12.5 14 12.2 13.8 Z"
        fill="#0A0B0E"
      />
    </svg>
  );
};
