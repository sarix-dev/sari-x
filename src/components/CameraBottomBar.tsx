import React from 'react';

export type StudioMainMode = 'live' | 'camera' | 'creative_space' | 'creative';
export type CaptureDurationMode = 'video' | 'photo' | 'text';

interface CameraBottomBarProps {
  // Main Studio mode (LIVE - الكاميرا - مساحة الإبداع - الاستوديو)
  mainMode: StudioMainMode;
  onSelectMainMode: (mode: StudioMainMode) => void;

  // Capture Mode (فيديو مفتوح - صورة - نص)
  durationMode: CaptureDurationMode;
  onSelectDurationMode: (mode: CaptureDurationMode) => void;

  // Recording State & Central Shutter
  isRecording: boolean;
  isPaused?: boolean;
  isCountdownActive?: boolean;
  recordingProgress: number; // 0 to 100 (relative to 600s safe cap)
  elapsedSeconds: number;
  maxSeconds: number; // Safe technical cap (600s = 10 min)
  onShutterClick: () => void;
  onTogglePause?: () => void;
  onStopRecording?: () => void;

  // Side Actions (Effects & Gallery)
  onOpenEffects: () => void;
  onOpenGallery: () => void;
  activeFilterName?: string;
  recentThumbnail?: string;
}

export const CameraBottomBar: React.FC<CameraBottomBarProps> = ({
  mainMode,
  onSelectMainMode,
  durationMode,
  onSelectDurationMode,
  isRecording,
  isPaused = false,
  isCountdownActive = false,
  recordingProgress,
  elapsedSeconds,
  maxSeconds,
  onShutterClick,
  onTogglePause,
  onStopRecording,
  onOpenEffects,
  onOpenGallery,
  activeFilterName,
  recentThumbnail,
}) => {
  // Flexible open recording modes (no rigid 15s/60s caps)
  const durationOptions: { id: CaptureDurationMode; label: string }[] = [
    { id: 'video', label: 'فيديو (تسجيل حر)' },
    { id: 'photo', label: 'صورة' },
    { id: 'text', label: 'نص' },
  ];

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div
      aria-label="شريط استوديو كاميرا ساري X"
      className="w-full bg-linear-to-t from-black/85 via-black/45 to-transparent pt-5 pb-3 px-3 text-white select-none flex flex-col items-center gap-2.5 z-30"
    >
      {/* 1. أوضاع التقاط المحتوى المرنة (بدون أوقات ثابتة مقيدة) */}
      <div className="w-full max-w-sm flex items-center justify-center overflow-x-auto no-scrollbar py-1">
        <div className="flex items-center gap-5 px-2">
          {durationOptions.map((opt) => {
            const isActive = durationMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  if (!isRecording) {
                    onSelectDurationMode(opt.id);
                  }
                }}
                disabled={isRecording}
                className={`relative px-3 py-1 text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'text-white scale-110 drop-shadow-[0_0_8px_rgba(34,211,238,0.7)]'
                    : 'text-neutral-400 hover:text-neutral-200'
                } ${isRecording ? 'opacity-40 cursor-not-allowed' : ''}`}
              >
                <span>{opt.label}</span>
                {isActive && (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. شريط الأزرار المركزي مع التحكم بالإيقاف المؤقت والاستئناف والإنهاء */}
      <div className="w-full max-w-md flex items-center justify-between px-6">
        {/* أثناء التسجيل: زر الإيقاف المؤقت / الاستئناف بدل التأثيرات */}
        {isRecording && onTogglePause ? (
          <button
            type="button"
            onClick={onTogglePause}
            className="flex flex-col items-center gap-1 group transition-transform active:scale-95 cursor-pointer"
            title={isPaused ? 'استئناف التسجيل في نفس الملف' : 'إيقاف مؤقت للتسجيل دون فقدان الفيديو'}
          >
            <div
              className={`w-12 h-12 rounded-2xl border-2 flex items-center justify-center shadow-lg transition-all ${
                isPaused
                  ? 'bg-emerald-500 border-emerald-300 text-black shadow-[0_0_16px_rgba(16,185,129,0.55)] animate-pulse'
                  : 'bg-amber-500/20 border-amber-400 text-amber-300 hover:bg-amber-500/30'
              }`}
            >
              <i className={`fa-solid ${isPaused ? 'fa-play' : 'fa-pause'} text-base`} />
            </div>
            <span
              className={`text-[10px] font-black ${
                isPaused ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {isPaused ? 'استئناف ▶' : 'إيقاف مؤقت ⏸'}
            </span>
          </button>
        ) : (
          /* أيقونة التأثيرات والفلاتر المخصصة (Effects & Filters) */
          <button
            type="button"
            onClick={onOpenEffects}
            disabled={isRecording}
            className={`flex flex-col items-center gap-1 group transition-transform active:scale-95 cursor-pointer ${
              isRecording ? 'opacity-30 cursor-not-allowed' : ''
            }`}
            title="فلاتر السيارات وتأثيرات مرسيدس"
          >
            <div className="relative w-11 h-11 rounded-2xl bg-gradient-to-br from-neutral-800 to-neutral-900 border border-neutral-700/80 group-hover:border-cyan-400 flex items-center justify-center shadow-lg transition-colors overflow-hidden">
              <div className="absolute inset-0 bg-radial from-cyan-500/20 to-transparent pointer-events-none" />
              <i className="fa-solid fa-wand-magic-sparkles text-cyan-400 text-sm group-hover:scale-110 transition-transform" />
              {activeFilterName && activeFilterName !== 'طبيعي' && (
                <span className="absolute top-1 left-1 w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
              )}
            </div>
            <span className="text-[10px] font-bold text-neutral-300 group-hover:text-cyan-300">
              التأثيرات
            </span>
          </button>
        )}

        {/* زر التقاط الشتر / إنهاء التسجيل المركزي (Big Central Shutter Button) */}
        <div className="relative flex flex-col items-center justify-center">
          {/* Open Recording Live / Paused Elapsed Pill (Safe Max 10:00) */}
          {isRecording && (
            <div
              className={`absolute -top-8 px-3 py-0.5 rounded-full font-mono text-[10px] font-black tracking-wider flex items-center gap-1.5 shadow-lg border whitespace-nowrap ${
                isPaused
                  ? 'bg-amber-500 text-black border-amber-300'
                  : 'bg-red-600/95 text-white border-red-400'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isPaused ? 'bg-black' : 'bg-white animate-ping'
                }`}
              />
              <span className="tabular-nums">{formatTimer(elapsedSeconds)}</span>
              <span
                className={`text-[9px] font-sans ${
                  isPaused ? 'text-black font-black' : 'text-red-100'
                }`}
              >
                {isPaused ? '· متوقف مؤقتاً ⏸' : `· حد أقصى ${formatTimer(maxSeconds)}`}
              </span>
            </div>
          )}

          {/* SVG Circular Progress Ring when recording video */}
          <div className="relative w-20 h-20 flex items-center justify-center">
            {isRecording && (
              <svg className="absolute inset-0 w-20 h-20 -rotate-90 pointer-events-none">
                <circle
                  cx="40"
                  cy="40"
                  r="37"
                  className="stroke-neutral-800"
                  strokeWidth="4"
                  fill="transparent"
                />
                <circle
                  cx="40"
                  cy="40"
                  r="37"
                  className={`${isPaused ? 'stroke-amber-400' : 'stroke-red-500'} transition-all duration-300 ease-linear`}
                  strokeWidth="4"
                  fill="transparent"
                  strokeDasharray={2 * Math.PI * 37}
                  strokeDashoffset={2 * Math.PI * 37 * (1 - recordingProgress / 100)}
                  strokeLinecap="round"
                />
              </svg>
            )}

            {/* Main Interactive Shutter Clicker */}
            <button
              type="button"
              onClick={onShutterClick}
              className={`group relative rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer ${
                durationMode === 'photo'
                  ? 'w-18 h-18 bg-white/20 border-4 border-white hover:scale-105 active:scale-90 shadow-2xl'
                  : durationMode === 'text'
                  ? 'w-18 h-18 bg-gradient-to-tr from-cyan-500 to-purple-600 border-4 border-white/60 hover:scale-105 active:scale-90 shadow-2xl'
                  : isRecording
                  ? 'w-18 h-18 bg-neutral-900 border-4 border-red-500 shadow-[0_0_20px_rgba(239,68,68,0.6)]'
                  : 'w-18 h-18 bg-white/20 border-4 border-white hover:border-red-400 hover:scale-105 active:scale-95 shadow-2xl'
              }`}
              title={
                durationMode === 'photo'
                  ? 'التقاط صورة'
                  : durationMode === 'text'
                  ? 'كتابة منشور نصي'
                  : isRecording
                  ? 'إنهاء التسجيل وعرض خيارات النشر والتعديل'
                  : 'بدء التسجيل المفتوح (حتى 10 دقائق)'
              }
            >
              {/* Inner button shape */}
              {durationMode === 'photo' ? (
                <div className="w-14 h-14 rounded-full bg-white group-hover:bg-cyan-200 shadow-md transition-colors flex items-center justify-center">
                  <i className="fa-solid fa-camera text-neutral-900 text-sm opacity-80" />
                </div>
              ) : durationMode === 'text' ? (
                <div className="w-14 h-14 rounded-full bg-neutral-950/80 shadow-md flex items-center justify-center text-cyan-300 text-base font-black">
                  <i className="fa-solid fa-pen-nib" />
                </div>
              ) : isRecording ? (
                <div
                  className={`w-7 h-7 rounded-md bg-red-500 shadow-lg ${
                    isPaused ? '' : 'animate-pulse'
                  }`}
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-red-600 group-hover:bg-red-500 shadow-[0_0_15px_rgba(239,68,68,0.7)] transition-colors flex items-center justify-center">
                  <div className="w-4 h-4 rounded-full bg-white/30" />
                </div>
              )}
            </button>
          </div>

          {isRecording && (
            <span className="text-[10px] font-black text-red-400 mt-0.5">
              {isPaused ? 'إيقاف وحفظ ⏹' : 'إنهاء ⏹'}
            </span>
          )}
          {!isRecording && isCountdownActive && (
            <span className="text-[10px] font-black text-amber-300 mt-0.5">إلغاء المؤقت ✕</span>
          )}
        </div>

        {/* أثناء التسجيل: زر إنهاء وحفظ سريع بدل المعرض */}
        {isRecording ? (
          <button
            type="button"
            onClick={onStopRecording || onShutterClick}
            className="flex flex-col items-center gap-1 group transition-transform active:scale-95 cursor-pointer"
            title="إنهاء وحفظ التسجيل"
          >
            <div className="w-12 h-12 rounded-2xl bg-red-600/25 hover:bg-red-600/40 border-2 border-red-500 text-red-300 flex items-center justify-center shadow-lg transition-all">
              <i className="fa-solid fa-stop text-base" />
            </div>
            <span className="text-[10px] font-black text-red-300">إنهاء ⏹</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenGallery}
            disabled={isCountdownActive}
            className={`flex flex-col items-center gap-1 group transition-transform active:scale-95 cursor-pointer ${
              isCountdownActive ? 'opacity-30 cursor-not-allowed' : ''
            }`}
            title="معرض الصور والوسائط الخاصة بك"
          >
            <div className="relative w-11 h-11 rounded-2xl bg-neutral-900 border border-neutral-700/80 group-hover:border-cyan-400 overflow-hidden shadow-lg transition-colors flex items-center justify-center">
              {recentThumbnail ? (
                <img
                  src={recentThumbnail}
                  alt="Recent Media"
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                />
              ) : (
                <i className="fa-solid fa-images text-neutral-300 text-sm" />
              )}
              <div className="absolute inset-0 bg-black/25 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <i className="fa-solid fa-arrow-up-from-bracket text-[10px] text-white" />
              </div>
              <div className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-cyan-500 text-black rounded-tl-md flex items-center justify-center text-[8px] font-black">
                +
              </div>
            </div>
            <span className="text-[10px] font-bold text-neutral-300 group-hover:text-cyan-300">
              المعرض
            </span>
          </button>
        )}
      </div>

      {/* 3. شريط التبديل الرئيسي السفلي: (LIVE - الكاميرا - مساحة الإبداع - الاستوديو) */}
      <div className="w-full max-w-sm flex items-center justify-around border-t border-neutral-800/80 pt-2 pb-0.5 gap-1">
        {/* LIVE (البث المباشر) */}
        <button
          type="button"
          onClick={() => {
            if (!isRecording) onSelectMainMode('live');
          }}
          disabled={isRecording}
          className={`flex flex-col items-center gap-0.5 py-1 px-2 text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            mainMode === 'live'
              ? 'text-rose-400 scale-105 drop-shadow-[0_0_8px_rgba(244,63,94,0.6)]'
              : 'text-neutral-400 hover:text-white'
          } ${isRecording ? 'opacity-30 cursor-not-allowed' : ''}`}
        >
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
            <span>LIVE</span>
          </div>
          {mainMode === 'live' && (
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shadow-[0_0_6px_#f43f5e]" />
          )}
        </button>

        {/* الكاميرا (Camera Mode) */}
        <button
          type="button"
          onClick={() => {
            if (!isRecording) onSelectMainMode('camera');
          }}
          disabled={isRecording}
          className={`flex flex-col items-center gap-0.5 py-1 px-2 text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            mainMode === 'camera'
              ? 'text-white scale-105 drop-shadow-[0_0_8px_rgba(255,255,255,0.7)]'
              : 'text-neutral-400 hover:text-white'
          } ${isRecording ? 'opacity-30 cursor-not-allowed' : ''}`}
        >
          <span>الكاميرا</span>
          {mainMode === 'camera' && (
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
          )}
        </button>

        {/* مساحة الإبداع (Unified Creative Space) */}
        <button
          type="button"
          onClick={() => {
            if (!isRecording) onSelectMainMode('creative_space');
          }}
          disabled={isRecording}
          className={`flex flex-col items-center gap-0.5 py-1 px-2 text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            mainMode === 'creative_space'
              ? 'text-amber-300 scale-105 drop-shadow-[0_0_8px_rgba(251,191,36,0.65)]'
              : 'text-neutral-300 hover:text-amber-200'
          } ${isRecording ? 'opacity-30 cursor-not-allowed' : ''}`}
        >
          <div className="flex items-center gap-1">
            <i className="fa-solid fa-wand-magic-sparkles text-[10px] text-amber-400" />
            <span>مساحة الإبداع</span>
          </div>
          {mainMode === 'creative_space' && (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shadow-[0_0_6px_#fbbf24]" />
          )}
        </button>

        {/* الاستوديو (Timeline Studio) */}
        <button
          type="button"
          onClick={() => {
            if (!isRecording) onSelectMainMode('creative');
          }}
          disabled={isRecording}
          className={`flex flex-col items-center gap-0.5 py-1 px-2 text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            mainMode === 'creative'
              ? 'text-cyan-400 scale-105 drop-shadow-[0_0_8px_rgba(34,211,238,0.7)]'
              : 'text-neutral-400 hover:text-white'
          } ${isRecording ? 'opacity-30 cursor-not-allowed' : ''}`}
        >
          <div className="flex items-center gap-1">
            <i className="fa-solid fa-sparkles text-[10px]" />
            <span>الاستوديو</span>
          </div>
          {mainMode === 'creative' && (
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
          )}
        </button>
      </div>
    </div>
  );
};
