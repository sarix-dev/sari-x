import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ className = '' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`w-full py-2.5 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-lg shadow-cyan-950/40 ${className}`}
      >
        <i className="fa-solid fa-download text-xs" />
        <span>تثبيت تطبيق ساري X على الجهاز</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`w-full py-2.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-cyan-500/40 text-cyan-300 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer ${className}`}
        >
          <i className="fa-solid fa-mobile-screen-button text-xs" />
          <span>تثبيت على الشاشة الرئيسية (iOS)</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4" dir="rtl">
            <div className="w-full max-w-xs rounded-2xl bg-neutral-900 border border-neutral-800 p-5 shadow-2xl text-right space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src="/icon-512x512.png"
                  alt="ساري X"
                  className="w-11 h-11 rounded-2xl object-cover border border-cyan-500/40 shrink-0"
                />
                <div>
                  <h3 className="text-sm font-black text-white">تثبيت تطبيق ساري X</h3>
                  <p className="text-[11px] text-cyan-400">لأجهزة آيفون وآيباد (Safari)</p>
                </div>
              </div>
              <p className="text-xs text-neutral-300 leading-relaxed">
                1. اضغط على زر <strong className="text-white">المشاركة (Share)</strong> في شريط المتصفح بالأسفل.
                <br />
                2. مرّر للأسفل واختر <strong className="text-white">إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer transition-colors"
              >
                حسناً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
