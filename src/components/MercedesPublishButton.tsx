import React, { useState } from 'react';

interface MercedesPublishButtonProps {
  onClick: () => void;
  active?: boolean;
  className?: string;
}

/**
 * زر النشر المركزي في الشريط السفلي — بالشكل الدائري الصافي المعتاد
 * دون أي مربعات أو إطارات زائدة مع الحفاظ على الهوية البصرية لـ «ساري X»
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
      className={`group relative flex flex-col items-center justify-center cursor-pointer min-w-[56px] min-h-[48px] px-2 -translate-y-1.5 focus:outline-hidden select-none ${className}`}
      title="نشر محتوى جديد (استوديو ساري X)"
      aria-label="نشر محتوى جديد"
    >
      {/* Brief circular pulse ring on press */}
      {isPulsing && (
        <span className="absolute top-0 w-10 h-10 rounded-full border-2 border-cyan-400/80 animate-ping opacity-75 pointer-events-none" />
      )}

      <img
        src="/assets/aistudio/ic_launcher_43b8b8d6.png"
        alt="نشر في ساري X"
        draggable={false}
        className={`w-10 h-10 rounded-full object-cover object-center transition-transform duration-200 drop-shadow-[0_3px_10px_rgba(34,211,238,0.28)] ${
          isHighlighted ? 'scale-110' : 'group-hover:scale-105 group-active:scale-95'
        }`}
      />

      <span
        className={`text-[10px] font-black mt-0.5 leading-none transition-colors ${
          isHighlighted ? 'text-cyan-300' : 'text-amber-300 group-hover:text-cyan-300'
        }`}
      >
        نشر
      </span>
    </button>
  );
};
