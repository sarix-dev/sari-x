import React from 'react';
import { audioService } from '../../services/audioService.ts';
import {
  DEFAULT_FX_OVERLAY_STATE,
  FX_OVERLAY_PRESETS,
  FxBlendMode,
  FxMotionSyncResult,
  FxOverlayId,
  FxOverlayState,
} from './fxOverlayEngine.ts';

interface FxOverlayStageLayersProps {
  fxState: FxOverlayState;
  motionSync: FxMotionSyncResult;
}

export const FxOverlayStageLayers: React.FC<FxOverlayStageLayersProps> = ({
  fxState,
  motionSync,
}) => {
  if (fxState.activeIds.length === 0) return null;

  const hasNeon = fxState.activeIds.includes('neon_glow');
  const hasRain = fxState.activeIds.includes('rain_filter');
  const hasThunder = fxState.activeIds.includes('thunder_flashes');
  const hasFlame = fxState.activeIds.includes('flame_trail');
  const hasPulse = fxState.activeIds.includes('speed_pulse');

  return (
    <div
      style={{
        opacity: motionSync.effectiveOpacity,
        mixBlendMode: fxState.blendMode,
      }}
      className="absolute inset-0 pointer-events-none z-17 overflow-hidden"
    >
      {/* 1. Neon Glow (توهج النيون) -> ambient-breathing + logo-glow-flash + text-glow-cycle */}
      {hasNeon && (
        <>
          <div
            style={{
              ...motionSync.buildKeyframeStyle('ambient-breathing', 2.4, 'ease-in-out'),
              background:
                'radial-gradient(circle at 50% 62%, rgba(34,211,238,0.42) 0%, rgba(192,132,252,0.28) 38%, transparent 72%)',
            }}
            className="absolute inset-0 will-change-transform"
          />
          <div
            style={{
              ...motionSync.buildKeyframeStyle('logo-glow-flash', 1.8, 'cubic-bezier(0.16, 1, 0.3, 1)'),
              boxShadow:
                'inset 0 0 28px rgba(34,211,238,0.72), inset 0 0 54px rgba(217,70,239,0.45)',
            }}
            className="absolute inset-0 rounded-2xl will-change-transform"
          />
          <div
            style={{
              ...motionSync.buildKeyframeStyle('text-glow-cycle', 2.0, 'ease-in-out'),
              background:
                'linear-gradient(120deg, rgba(34,211,238,0.22) 0%, transparent 45%, rgba(236,72,153,0.22) 100%)',
            }}
            className="absolute inset-0"
          />
        </>
      )}

      {/* 2. Rain Filter (فلتر المطر) -> studio-whip-slide + fx-float-loop + studio-blur-pulse */}
      {hasRain && (
        <>
          <div
            style={{
              ...motionSync.buildKeyframeStyle('studio-blur-pulse', 1.6, 'ease-in-out'),
              background:
                'linear-gradient(180deg, rgba(14,165,233,0.24) 0%, rgba(15,23,42,0.18) 55%, rgba(56,189,248,0.28) 100%)',
            }}
            className="absolute inset-0"
          />
          <div
            style={{
              transform: `rotate(${motionSync.carTiltDeg}deg) scale(${(motionSync.carMotionScale * 1.25).toFixed(2)})`,
            }}
            className="absolute -inset-6 opacity-80 will-change-transform"
          >
            <div
              style={{
                ...motionSync.buildKeyframeStyle('studio-whip-slide', 0.48, 'linear'),
                backgroundImage:
                  'repeating-linear-gradient(96deg, transparent 0px, transparent 14px, rgba(186,230,253,0.48) 15px, transparent 16px)',
                backgroundSize: '36px 48px',
              }}
              className="w-full h-full will-change-transform"
            />
          </div>
          <div
            style={{
              transform: `rotate(${motionSync.carTiltDeg - 4}deg) scale(${(motionSync.carMotionScale * 1.3).toFixed(2)})`,
            }}
            className="absolute -inset-6 opacity-65 will-change-transform"
          >
            <div
              style={{
                ...motionSync.buildKeyframeStyle('fx-float-loop', 0.85, 'linear'),
                backgroundImage:
                  'repeating-linear-gradient(92deg, transparent 0px, transparent 22px, rgba(224,242,254,0.34) 23px, transparent 24px)',
                backgroundSize: '52px 64px',
              }}
              className="w-full h-full will-change-transform"
            />
          </div>
        </>
      )}

      {/* 3. Thunder Flashes (ومضات الرعد) -> fx-thunder-flash + director-handheld */}
      {hasThunder && (
        <>
          <div
            style={{
              ...motionSync.buildKeyframeStyle('fx-thunder-flash', 2.2, 'linear'),
              background:
                'radial-gradient(circle at 68% 18%, rgba(240,249,255,0.92) 0%, rgba(125,211,252,0.52) 32%, rgba(15,23,42,0.25) 75%)',
            }}
            className="absolute inset-0 will-change-[opacity]"
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            style={motionSync.buildKeyframeStyle('fx-thunder-flash', 2.2, 'linear')}
            className="absolute inset-0 w-full h-full opacity-85"
          >
            <polyline
              points="66,0 59,24 65,27 52,58 58,60 45,92"
              fill="none"
              stroke="rgba(224,242,254,0.95)"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div
            style={{
              ...motionSync.buildKeyframeStyle('director-handheld', 1.1, 'ease-in-out'),
              boxShadow: 'inset 0 0 42px rgba(186,230,253,0.45)',
            }}
            className="absolute inset-0"
          />
        </>
      )}

      {/* 4. Flame Trail (لهيب العادم) -> fx-flame-flicker + drift-shake */}
      {hasFlame && (
        <div
          style={{
            ...motionSync.buildKeyframeStyle('fx-flame-flicker', 0.68, 'ease-in-out'),
            background:
              'radial-gradient(ellipse at 50% 100%, rgba(249,115,22,0.68) 0%, rgba(239,68,68,0.34) 38%, transparent 72%)',
          }}
          className="absolute inset-0 will-change-transform"
        />
      )}

      {/* 5. Speed Pulse (نبض السرعة) -> pulse-beat + cinematic-zoom */}
      {hasPulse && (
        <div
          style={{
            ...motionSync.buildKeyframeStyle('pulse-beat', 1.15, 'ease-in-out'),
            background:
              'radial-gradient(circle at 50% 50%, transparent 46%, rgba(192,132,252,0.36) 76%, rgba(34,211,238,0.52) 100%)',
          }}
          className="absolute inset-0 will-change-transform"
        />
      )}
    </div>
  );
};

interface FxOverlaySideRailProps {
  fxState: FxOverlayState;
  isPanelOpen: boolean;
  onTogglePanel: () => void;
  onToggleEffect: (id: FxOverlayId) => void;
}

export const FxOverlaySideRail: React.FC<FxOverlaySideRailProps> = ({
  fxState,
  isPanelOpen,
  onTogglePanel,
  onToggleEffect,
}) => {
  return (
    <div
      className="flex flex-col items-center gap-1.5 p-1.5 rounded-2xl bg-neutral-950/95 border border-neutral-800 shrink-0"
      aria-label="لوحة التحكم الجانبية للتأثيرات البصرية"
    >
      <button
        type="button"
        onClick={() => {
          audioService.playClickSound();
          onTogglePanel();
        }}
        className={`w-11 min-h-[42px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[9px] font-black cursor-pointer transition-colors ${
          isPanelOpen || fxState.activeIds.length > 0
            ? 'bg-cyan-500 text-black'
            : 'bg-neutral-900 text-cyan-300 border border-cyan-500/40 hover:border-cyan-400'
        }`}
        title="فتح لوحة التحكم الجانبية للتأثيرات (FX Overlay)"
      >
        <i className="fa-solid fa-sliders text-xs" />
        <span className="leading-none whitespace-nowrap">FX</span>
      </button>

      {FX_OVERLAY_PRESETS.map((preset) => {
        const isActive = fxState.activeIds.includes(preset.id);
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              audioService.playClickSound();
              onToggleEffect(preset.id);
            }}
            style={
              isActive
                ? { borderColor: preset.accentHex, backgroundColor: 'rgba(15,23,42,0.95)' }
                : undefined
            }
            className={`w-11 min-h-[40px] px-1 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold cursor-pointer transition-colors ${
              isActive
                ? 'text-white shadow-md'
                : 'bg-neutral-900/90 border-neutral-800 text-neutral-300 hover:border-neutral-600 hover:text-white'
            }`}
            title={`${preset.label} — ${preset.description}`}
          >
            <i
              className={`fa-solid ${preset.icon} text-[11px]`}
              style={{ color: isActive ? preset.accentHex : undefined }}
            />
            <span className="leading-none whitespace-nowrap truncate max-w-full">
              {preset.shortLabel}
            </span>
          </button>
        );
      })}
    </div>
  );
};

interface FxOverlaySideDrawerProps {
  isOpen: boolean;
  fxState: FxOverlayState;
  motionSync: FxMotionSyncResult;
  onChangeFxState: React.Dispatch<React.SetStateAction<FxOverlayState>>;
  onToggleEffect: (id: FxOverlayId) => void;
  onClose: () => void;
}

export const FxOverlaySideDrawer: React.FC<FxOverlaySideDrawerProps> = ({
  isOpen,
  fxState,
  motionSync,
  onChangeFxState,
  onToggleEffect,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="absolute inset-y-0 right-0 z-[55] w-full max-w-[330px] bg-neutral-950/98 backdrop-blur-md border-l border-neutral-800 shadow-2xl flex flex-col text-right animate-in slide-in-from-right duration-200">
      {/* Header */}
      <div className="px-4 py-3 border-b border-neutral-800 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-sm font-black text-white truncate">لوحة التأثيرات البصرية (FX)</h3>
          <div className="text-[11px] text-neutral-400 tabular-nums truncate">
            {fxState.activeIds.length} مفعل · مزامنة {motionSync.syncRate}x
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-w-[40px] min-h-[40px] rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center text-xs cursor-pointer shrink-0"
          aria-label="إغلاق لوحة FX الجانبية"
        >
          ✕
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Preset Overlay Cards */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-white">طبقات FX Overlay</span>
            {fxState.activeIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  onChangeFxState(DEFAULT_FX_OVERLAY_STATE);
                }}
                className="text-[11px] font-bold text-rose-400 hover:text-rose-300 cursor-pointer"
              >
                مسح الكل
              </button>
            )}
          </div>

          <div className="space-y-2">
            {FX_OVERLAY_PRESETS.map((preset) => {
              const isActive = fxState.activeIds.includes(preset.id);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    onToggleEffect(preset.id);
                  }}
                  style={isActive ? { borderColor: preset.accentHex } : undefined}
                  className={`w-full p-3 rounded-2xl border text-right flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-neutral-900 text-white'
                      : 'bg-neutral-900/50 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div
                      className="w-10 h-10 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-center shrink-0"
                      style={{ color: isActive ? preset.accentHex : '#9ca3af' }}
                    >
                      <i className={`fa-solid ${preset.icon} text-sm`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-black text-white truncate">{preset.label}</div>
                      <div className="text-[10px] text-neutral-400 truncate mt-0.5">
                        {preset.description}
                      </div>
                      <div className="text-[9px] font-mono text-neutral-500 truncate mt-0.5">
                        {preset.keyframeNames.join(' · ')}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`min-h-[28px] px-2.5 rounded-lg text-[10px] font-black flex items-center shrink-0 ${
                      isActive ? 'bg-cyan-500 text-black' : 'bg-neutral-800 text-neutral-400'
                    }`}
                  >
                    {isActive ? 'مفعل' : 'تطبيق'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Car Motion Sync Controls */}
        <div className="p-3.5 rounded-2xl bg-neutral-900/75 border border-neutral-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-black text-white">مزامنة حركة السيارة</div>
              <div className="text-[10px] text-neutral-400">
                ربط سرعة وميل التأثير بالسرعة والإيقاع والإطارات
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onChangeFxState((prev) => ({
                  ...prev,
                  syncWithCarMotion: !prev.syncWithCarMotion,
                }))
              }
              className={`min-h-[36px] px-3 rounded-xl text-[11px] font-black cursor-pointer shrink-0 ${
                fxState.syncWithCarMotion
                  ? 'bg-cyan-500 text-black'
                  : 'bg-neutral-800 text-neutral-300'
              }`}
            >
              {fxState.syncWithCarMotion ? 'متزامن' : 'يدوي'}
            </button>
          </div>

          {/* Intensity Slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-neutral-300 font-bold">شدة العرض (Opacity)</span>
              <span className="font-mono text-cyan-400 tabular-nums">{fxState.intensity}%</span>
            </div>
            <input
              type="range"
              min={20}
              max={100}
              value={fxState.intensity}
              onChange={(e) =>
                onChangeFxState((prev) => ({ ...prev, intensity: Number(e.target.value) }))
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </div>

          {/* Sync Speed Multiplier */}
          <div className="space-y-1.5">
            <div className="text-[11px] text-neutral-300 font-bold">مضاعف سرعة الحركة</div>
            <div className="grid grid-cols-4 gap-1.5">
              {[0.75, 1, 1.5, 2].map((mult) => (
                <button
                  key={mult}
                  type="button"
                  onClick={() =>
                    onChangeFxState((prev) => ({ ...prev, syncMultiplier: mult }))
                  }
                  className={`min-h-[36px] rounded-xl text-[11px] font-mono font-black cursor-pointer tabular-nums ${
                    fxState.syncMultiplier === mult
                      ? 'bg-cyan-500 text-black'
                      : 'bg-neutral-950 border border-neutral-800 text-neutral-300'
                  }`}
                >
                  {mult}x
                </button>
              ))}
            </div>
          </div>

          {/* Blend Mode */}
          <div className="space-y-1.5">
            <div className="text-[11px] text-neutral-300 font-bold">نمط المزج البصري</div>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { id: 'screen', label: 'Screen' },
                { id: 'overlay', label: 'Overlay' },
                { id: 'soft-light', label: 'Soft' },
              ] as { id: FxBlendMode; label: string }[]).map((bm) => (
                <button
                  key={bm.id}
                  type="button"
                  onClick={() =>
                    onChangeFxState((prev) => ({ ...prev, blendMode: bm.id }))
                  }
                  className={`min-h-[36px] rounded-xl text-[11px] font-bold cursor-pointer ${
                    fxState.blendMode === bm.id
                      ? 'bg-cyan-500 text-black font-black'
                      : 'bg-neutral-950 border border-neutral-800 text-neutral-300'
                  }`}
                >
                  {bm.label}
                </button>
              ))}
            </div>
          </div>

          {/* Link Play/Pause */}
          <button
            type="button"
            onClick={() =>
              onChangeFxState((prev) => ({
                ...prev,
                syncPlayStateWithVideo: !prev.syncPlayStateWithVideo,
              }))
            }
            className="w-full min-h-[40px] px-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between text-[11px] font-bold text-neutral-300 cursor-pointer"
          >
            <span>توقف الحركة مع إيقاف الفيديو</span>
            <span className={fxState.syncPlayStateWithVideo ? 'text-cyan-400' : 'text-neutral-500'}>
              {fxState.syncPlayStateWithVideo ? 'مفعل' : 'مستمر'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
