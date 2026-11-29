import React from 'react';

interface NavIconProps {
  active?: boolean;
  size?: number;
}

/**
 * 1. الرئيسية — قوس / بوابة هندسية حديثة ترمز لبوابة «ساري X»
 */
export const SariHomeGateIcon: React.FC<NavIconProps> = ({ active = false, size = 22 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="transition-transform duration-300"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="sariHomeGrad" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={active ? '#22d3ee' : '#94a3b8'} />
        <stop offset="55%" stopColor={active ? '#fbbf24' : '#cbd5e1'} />
        <stop offset="100%" stopColor={active ? '#06b6d4' : '#64748b'} />
      </linearGradient>
      <linearGradient id="sariHomeGlass" x1="6" y1="4" x2="26" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={active ? '#22d3ee' : '#ffffff'} stopOpacity={active ? '0.24' : '0.07'} />
        <stop offset="100%" stopColor={active ? '#f59e0b' : '#000000'} stopOpacity={active ? '0.14' : '0.2'} />
      </linearGradient>
    </defs>
    {/* Dark glass portal body */}
    <path
      d="M6.5 27V14.5C6.5 9.25 10.75 5 16 5C21.25 5 25.5 9.25 25.5 14.5V27H20.5V16C20.5 13.5 18.5 11.5 16 11.5C13.5 11.5 11.5 13.5 11.5 16V27H6.5Z"
      fill="url(#sariHomeGlass)"
      stroke="url(#sariHomeGrad)"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    {/* Architectural apex keystone */}
    <path
      d="M16 2.5L18.2 5L16 7.5L13.8 5L16 2.5Z"
      fill={active ? '#fbbf24' : '#94a3b8'}
    />
    {/* Interior geometric threshold & X accent */}
    <path
      d="M13.5 18.2L18.5 23.2M18.5 18.2L13.5 23.2"
      stroke={active ? '#22d3ee' : '#64748b'}
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path
      d="M4.5 27H27.5"
      stroke="url(#sariHomeGrad)"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * 2. السوق واكتشف — جوهرة سداسية مدمجة مع مؤشر بوصلة ضوئي
 */
export const SariMarketGemIcon: React.FC<NavIconProps> = ({ active = false, size = 22 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="transition-transform duration-300"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="sariMarketGrad" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={active ? '#22d3ee' : '#94a3b8'} />
        <stop offset="50%" stopColor={active ? '#fbbf24' : '#cbd5e1'} />
        <stop offset="100%" stopColor={active ? '#22d3ee' : '#64748b'} />
      </linearGradient>
      <linearGradient id="sariMarketFill" x1="6" y1="4" x2="26" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={active ? '#22d3ee' : '#ffffff'} stopOpacity={active ? '0.22' : '0.06'} />
        <stop offset="100%" stopColor={active ? '#f59e0b' : '#000000'} stopOpacity={active ? '0.16' : '0.2'} />
      </linearGradient>
    </defs>
    {/* Hexagonal outer gem */}
    <polygon
      points="16,3 27,9.5 27,22.5 16,29 5,22.5 5,9.5"
      fill="url(#sariMarketFill)"
      stroke="url(#sariMarketGrad)"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    {/* Inner facet ring */}
    <polygon
      points="16,6.8 23.8,11.4 23.8,20.6 16,25.2 8.2,20.6 8.2,11.4"
      stroke={active ? '#22d3ee' : '#64748b'}
      strokeOpacity={active ? '0.45' : '0.35'}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    {/* Luminous Compass Needle */}
    <path
      d="M19.8 12.2L17.4 17.4L12.2 19.8L14.6 14.6L19.8 12.2Z"
      fill={active ? '#22d3ee' : '#94a3b8'}
      fillOpacity={active ? '0.35' : '0.2'}
      stroke={active ? '#fbbf24' : '#cbd5e1'}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <circle cx="16" cy="16" r="1.6" fill={active ? '#22d3ee' : '#94a3b8'} />
  </svg>
);

/**
 * 4. الرسائل — فقاعة تواصل مستقبلية مع موجة اتصال ذكية
 */
export const SariMessagesWaveIcon: React.FC<NavIconProps> = ({ active = false, size = 22 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="transition-transform duration-300"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="sariMsgGrad" x1="3" y1="5" x2="29" y2="27" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={active ? '#22d3ee' : '#94a3b8'} />
        <stop offset="60%" stopColor={active ? '#fbbf24' : '#cbd5e1'} />
        <stop offset="100%" stopColor={active ? '#06b6d4' : '#64748b'} />
      </linearGradient>
      <linearGradient id="sariMsgFill" x1="5" y1="6" x2="27" y2="26" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={active ? '#22d3ee' : '#ffffff'} stopOpacity={active ? '0.22' : '0.06'} />
        <stop offset="100%" stopColor={active ? '#f59e0b' : '#000000'} stopOpacity={active ? '0.14' : '0.2'} />
      </linearGradient>
    </defs>
    {/* Futuristic chamfered communication bubble */}
    <path
      d="M7.5 6H24.5C26.7 6 28.5 7.8 28.5 10V19.5C28.5 21.7 26.7 23.5 24.5 23.5H13.2L7.5 27.5V23.5C5.3 23.5 3.5 21.7 3.5 19.5V10C3.5 7.8 5.3 6 7.5 6Z"
      fill="url(#sariMsgFill)"
      stroke="url(#sariMsgGrad)"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    {/* Smart Signal Waveform inside bubble */}
    <path
      d="M9.5 14.8H12L13.8 11.2L16.2 18.4L18.4 12.8L20 14.8H22.5"
      stroke={active ? '#22d3ee' : '#94a3b8'}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="23.2" cy="10.2" r="1.3" fill={active ? '#fbbf24' : '#64748b'} />
  </svg>
);

/**
 * 5. صفحتي — رمز هوية وتاج هندسي فاخر يمثل جواز المستخدم في «ساري X»
 */
export const SariProfileCrownIcon: React.FC<NavIconProps> = ({ active = false, size = 22 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="transition-transform duration-300"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="sariProfGrad" x1="5" y1="3" x2="27" y2="29" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={active ? '#fbbf24' : '#94a3b8'} />
        <stop offset="50%" stopColor={active ? '#22d3ee' : '#cbd5e1'} />
        <stop offset="100%" stopColor={active ? '#f59e0b' : '#64748b'} />
      </linearGradient>
      <linearGradient id="sariProfFill" x1="6" y1="9" x2="26" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={active ? '#fbbf24' : '#ffffff'} stopOpacity={active ? '0.18' : '0.06'} />
        <stop offset="100%" stopColor={active ? '#22d3ee' : '#000000'} stopOpacity={active ? '0.18' : '0.2'} />
      </linearGradient>
    </defs>
    {/* Geometric luxury crown */}
    <path
      d="M9.5 9.2L11 4.5L16 7.4L21 4.5L22.5 9.2H9.5Z"
      fill={active ? '#fbbf24' : '#94a3b8'}
      fillOpacity={active ? '0.3' : '0.15'}
      stroke={active ? '#fbbf24' : '#94a3b8'}
      strokeWidth="1.45"
      strokeLinejoin="round"
    />
    {/* User Passport Shield Frame */}
    <rect
      x="6"
      y="10.8"
      width="20"
      height="17.2"
      rx="5.5"
      fill="url(#sariProfFill)"
      stroke="url(#sariProfGrad)"
      strokeWidth="1.75"
    />
    {/* User identity core */}
    <circle
      cx="16"
      cy="16.8"
      r="2.8"
      stroke={active ? '#22d3ee' : '#94a3b8'}
      strokeWidth="1.6"
    />
    <path
      d="M11 24.4C11.9 22 13.8 20.8 16 20.8C18.2 20.8 20.1 22 21 24.4"
      stroke={active ? '#fbbf24' : '#94a3b8'}
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);
