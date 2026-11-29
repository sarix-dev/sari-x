import React, { useState } from 'react';

interface MercedesPublishButtonProps {
  onClick: () => void;
  active?: boolean;
  className?: string;
}

/**
 * زر النشر المركزي في الشريط السفلي — موحّد بالأيقونة الفخمة المعتمدة لهوية «ساري X»
 * مع إطار داكن فخم غير مقصوص وتأثير بصري أنيق عند الضغط أو التفعيل
 */
export const MercedesPublishButton: React.FC<MercedesPublishButtonProps> = ({
  onClick,
  active = false,
  className = '',
}) => {
  const [isPulsing, setIsPulsing] = useState(false);

  const handlePress = () => {
    setIsPulsing(true);
    window.setTimeout(() => setIsPulsing(false), 450);
    onClick();
  };

  const isHighlighted = active || isPulsing;

  return (
    <button
      type="button"
      onClick={handlePress}
      aria-pressed={active}
      className={`group relative flex flex-col items-center justify-center cursor-pointer min-w-[56px] min-h-[48px] px-1.5 -translate-y-2 focus:outline-hidden select-none ${className}`}
      title="نشر محتوى جديد (استوديو ساري X)"
      aria-label="نشر محتوى جديد"
    >
      {/* Subtle Luxury Gold + Cyan Ambient Glow */}
      <div
        className={`absolute -inset-0.5 rounded-2xl bg-linear-to-tr from-amber-400/30 via-cyan-400/25 to-amber-300/35 blur-md transition-all duration-300 pointer-events-none ${
          isHighlighted
            ? 'scale-125 opacity-100'
            : 'opacity-55 group-hover:scale-110 group-hover:opacity-85'
        }`}
      />

      {/* Brief light pulse ring on press */}
      {isPulsing && (
        <span className="absolute top-0 w-12 h-12 rounded-2xl border-2 border-amber-300/90 animate-ping opacity-75 pointer-events-none" />
      )}

      {/* Official Framed Sari X Luxury Icon */}
      <div
        className={`relative w-12 h-12 rounded-2xl p-[2px] transition-all duration-200 shadow-[0_6px_18px_rgba(0,0,0,0.75)] ${
          isHighlighted
            ? 'bg-linear-to-tr from-amber-300 via-cyan-300 to-amber-400 scale-105 shadow-[0_0_20px_rgba(251,191,36,0.38)]'
            : 'bg-linear-to-tr from-amber-400/75 via-cyan-400/65 to-amber-300/75 group-hover:scale-105 group-active:scale-94'
        }`}
      >
        <div className="w-full h-full rounded-[14px] overflow-hidden bg-[#09090b] ring-1 ring-black/40">
          <img
            src="/icon-512x512.png"
            alt="نشر في ساري X"
            draggable={false}
            className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
          />
        </div>
      </div>

      <span
        className={`text-[9px] font-black mt-0.5 leading-none transition-colors tracking-wide ${
          isHighlighted ? 'text-cyan-300' : 'text-amber-300 group-hover:text-cyan-300'
        }`}
      >
        نشر
      </span>
    </button>
  );
};

