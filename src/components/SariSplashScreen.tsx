import React, { useEffect, useRef, useState } from 'react';

interface SariSplashScreenProps {
  isVisible: boolean;
  onFinish: () => void;
}

export const SariSplashScreen: React.FC<SariSplashScreenProps> = ({ isVisible, onFinish }) => {
  const [isFadingOut, setIsFadingOut] = useState(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    if (!isVisible) return;

    const fadeTimer = window.setTimeout(() => {
      setIsFadingOut(true);
    }, 950);

    const finishTimer = window.setTimeout(() => {
      onFinishRef.current();
    }, 1350);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(finishTimer);
    };
  }, [isVisible]);

  if (!isVisible) {
    return null;
  }

  const handleDismissEarly = () => {
    setIsFadingOut(true);
    window.setTimeout(() => {
      onFinish();
    }, 200);
  };

  return (
    <div
      onClick={handleDismissEarly}
      role="status"
      aria-label="شاشة بداية تطبيق ساري X"
      dir="rtl"
      className={`fixed inset-0 z-50 bg-[#09090b] flex flex-col items-center justify-center px-6 select-none transition-opacity duration-400 ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle dark ambient glow */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_center,rgba(34,211,238,0.12)_0%,rgba(9,9,11,0)_62%)]" />

      <div className="relative z-10 flex flex-col items-center text-center">
        {/* Official App Icon cleanly framed without edge clipping */}
        <div className="relative p-1.5 rounded-[30px] bg-linear-to-b from-cyan-400/35 via-neutral-800 to-amber-400/25 shadow-[0_0_50px_rgba(34,211,238,0.18)]">
          <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-[26px] overflow-hidden bg-[#09090b] border border-neutral-800">
            <img
              src="/icon-512x512.png"
              alt="أيقونة تطبيق ساري X الرسمية"
              className="w-full h-full object-cover object-center"
            />
          </div>
        </div>

        <h1 className="mt-6 text-2xl sm:text-3xl font-black tracking-tight text-white">
          ساري X <span className="text-cyan-400 font-mono text-xl sm:text-2xl">| SARI X</span>
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm font-medium text-neutral-400">
          منصة الفيديوهات القصيرة والسوق المفتوح
        </p>

        {/* Minimal dark-mode progress bar */}
        <div className="mt-7 w-28 h-1 rounded-full bg-neutral-900 overflow-hidden border border-neutral-800/80">
          <div className="h-full w-2/3 rounded-full bg-linear-to-r from-cyan-400 via-amber-400 to-cyan-400 animate-pulse" />
        </div>
      </div>

      <span className="absolute bottom-7 text-[10px] font-mono tracking-widest text-neutral-600 uppercase">
        Sari X Global Edition
      </span>
    </div>
  );
};
