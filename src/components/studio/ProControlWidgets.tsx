import React, { useRef, useState } from 'react';
import {
  ChromaKeyConfig,
  ColorGradingConfig,
  ColorWheelTone,
  KeyframeNode,
  SpeedCurveConfig,
  StudioClip,
} from '../../types.ts';
import { audioService } from '../../services/audioService.ts';
import {
  DEFAULT_CHROMA_KEY,
  DEFAULT_COLOR_GRADING,
  HOLLYWOOD_LUTS,
  SPEED_CURVE_PRESETS,
  interpolateKeyframesAt,
  interpolateSpeedAt,
} from './proEngines.ts';
import {
  AUDIO_LIBRARY_TRACKS,
  AutoTextTemplate,
  FilterPresetItem,
  LibraryTrack,
} from './studioData.ts';
import {
  CloudEffectItem,
  CloudStickerResult,
  GlobalCloudSearchBundle,
  searchGlobalCloudCatalog,
} from '../../services/cloudCatalogService.ts';

/* -------------------------------------------------------------------------- */
/* 1. KEYFRAME ANIMATION ENGINE PANEL                                         */
/* -------------------------------------------------------------------------- */
interface KeyframeEditorPanelProps {
  clip: StudioClip;
  localTimeSec: number;
  clipLengthSec: number;
  onSeekLocalTime: (localSec: number) => void;
  onUpdateKeyframes: (next: KeyframeNode[]) => void;
  onNotify: (msg: string) => void;
}

export const KeyframeEditorPanel: React.FC<KeyframeEditorPanelProps> = ({
  clip,
  localTimeSec,
  clipLengthSec,
  onSeekLocalTime,
  onUpdateKeyframes,
  onNotify,
}) => {
  const keyframes = [...(clip.keyframes || [])].sort((a, b) => a.timeSec - b.timeSec);
  const clampedLocal = Number(Math.max(0, Math.min(clipLengthSec, localTimeSec)).toFixed(1));
  const activeKf = keyframes.find((k) => Math.abs(k.timeSec - clampedLocal) <= 0.25) || null;
  const liveValues = interpolateKeyframesAt(keyframes, clampedLocal);

  const prevKf = [...keyframes].reverse().find((k) => k.timeSec < clampedLocal - 0.25) || null;
  const nextKf = keyframes.find((k) => k.timeSec > clampedLocal + 0.25) || null;

  const upsertKeyframeAtPlayhead = (patch?: Partial<KeyframeNode>) => {
    audioService.playClickSound();
    if (activeKf) {
      const next = keyframes.map((k) => (k.id === activeKf.id ? { ...k, ...patch } : k));
      onUpdateKeyframes(next);
    } else {
      const newKf: KeyframeNode = {
        id: `kf-${Date.now()}`,
        timeSec: clampedLocal,
        xPercent: patch?.xPercent ?? Math.round(liveValues.xPercent),
        yPercent: patch?.yPercent ?? Math.round(liveValues.yPercent),
        scale: patch?.scale ?? Math.round(liveValues.scale),
        rotation: patch?.rotation ?? Math.round(liveValues.rotation),
        opacity: patch?.opacity ?? Math.round(liveValues.opacity),
      };
      onUpdateKeyframes([...keyframes, newKf].sort((a, b) => a.timeSec - b.timeSec));
      onNotify(`تمت إضافة نقطة تحريك ◆ عند ${clampedLocal}ث`);
    }
  };

  const removeActiveKeyframe = () => {
    if (!activeKf) return;
    audioService.playClickSound();
    onUpdateKeyframes(keyframes.filter((k) => k.id !== activeKf.id));
    onNotify('تمت إزالة نقطة التحريك');
  };

  const applyMotionPreset = (presetType: 'zoom_in' | 'pan_slide' | 'tilt_spin' | 'fade_pop') => {
    audioService.playClickSound();
    const endT = Number(clipLengthSec.toFixed(1));
    const midT = Number((clipLengthSec * 0.5).toFixed(1));
    const now = Date.now();

    if (presetType === 'zoom_in') {
      onUpdateKeyframes([
        { id: `kf-${now}-1`, timeSec: 0, xPercent: 0, yPercent: 0, scale: 100, rotation: 0, opacity: 100 },
        { id: `kf-${now}-2`, timeSec: midT, xPercent: 0, yPercent: -5, scale: 132, rotation: -2, opacity: 100 },
        { id: `kf-${now}-3`, timeSec: endT, xPercent: 0, yPercent: 0, scale: 108, rotation: 0, opacity: 100 },
      ]);
      onNotify('تم تطبيق حركة زووم سينمائية ◆');
    } else if (presetType === 'pan_slide') {
      onUpdateKeyframes([
        { id: `kf-${now}-1`, timeSec: 0, xPercent: -16, yPercent: 0, scale: 118, rotation: 0, opacity: 100 },
        { id: `kf-${now}-2`, timeSec: endT, xPercent: 16, yPercent: 0, scale: 118, rotation: 0, opacity: 100 },
      ]);
      onNotify('تم تطبيق حركة مسح أفقي (Pan) ◆');
    } else if (presetType === 'tilt_spin') {
      onUpdateKeyframes([
        { id: `kf-${now}-1`, timeSec: 0, xPercent: 0, yPercent: 0, scale: 105, rotation: -8, opacity: 100 },
        { id: `kf-${now}-2`, timeSec: midT, xPercent: 0, yPercent: -4, scale: 125, rotation: 8, opacity: 100 },
        { id: `kf-${now}-3`, timeSec: endT, xPercent: 0, yPercent: 0, scale: 105, rotation: 0, opacity: 100 },
      ]);
      onNotify('تم تطبيق إمالة ودوران احترافي ◆');
    } else {
      onUpdateKeyframes([
        { id: `kf-${now}-1`, timeSec: 0, xPercent: 0, yPercent: 12, scale: 86, rotation: 0, opacity: 35 },
        { id: `kf-${now}-2`, timeSec: Math.min(endT, 0.8), xPercent: 0, yPercent: 0, scale: 104, rotation: 0, opacity: 100 },
        { id: `kf-${now}-3`, timeSec: endT, xPercent: 0, yPercent: 0, scale: 100, rotation: 0, opacity: 100 },
      ]);
      onNotify('تم تطبيق دخول وتلاشي مرن ◆');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-black text-white">محرك الحركيات الإطارية (Keyframes)</h4>
          <p className="text-xs text-neutral-400">
            أضف نقاط تحريك عبر الزمن لتغيير الحجم والموقع والدوران والشفافية بسلاسة
          </p>
        </div>
        {keyframes.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onUpdateKeyframes([]);
              onNotify('تم مسح جميع نقاط التحريك');
            }}
            className="min-h-[40px] px-3 rounded-xl bg-neutral-900 border border-rose-500/40 text-rose-300 text-xs font-bold cursor-pointer shrink-0"
          >
            مسح الكل
          </button>
        )}
      </div>

      {/* Live Interpolated Transform Strip */}
      <div className="grid grid-cols-5 gap-1.5 text-center text-[10px] font-mono tabular-nums">
        {[
          { label: 'الحجم', val: `${Math.round(liveValues.scale)}%` },
          { label: 'أفقي X', val: `${Math.round(liveValues.xPercent)}%` },
          { label: 'عمودي Y', val: `${Math.round(liveValues.yPercent)}%` },
          { label: 'الدوران', val: `${Math.round(liveValues.rotation)}°` },
          { label: 'الشفافية', val: `${Math.round(liveValues.opacity)}%` },
        ].map((chip) => (
          <div key={chip.label} className="py-1.5 px-1 rounded-xl bg-neutral-900 border border-neutral-800">
            <div className="text-[9px] text-neutral-400">{chip.label}</div>
            <div className="text-amber-300 font-bold">{chip.val}</div>
          </div>
        ))}
      </div>

      {/* Keyframe Timeline Scrubber */}
      <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
          <span className="text-amber-400 font-bold">
            موضع الإطار: {clampedLocal.toFixed(1)}ث / {clipLengthSec.toFixed(1)}ث
          </span>
          <span className="text-neutral-400">{keyframes.length} نقاط تحريك</span>
        </div>

        <div className="relative h-9 bg-neutral-950 rounded-xl border border-neutral-800 px-2 flex items-center">
          <input
            type="range"
            min={0}
            max={Math.max(0.5, clipLengthSec)}
            step={0.1}
            value={clampedLocal}
            onChange={(e) => onSeekLocalTime(Number(e.target.value))}
            className="w-full accent-amber-400 cursor-pointer relative z-10"
          />
          {keyframes.map((kf) => {
            const pct = Math.max(2, Math.min(98, (kf.timeSec / Math.max(0.5, clipLengthSec)) * 100));
            return (
              <button
                key={kf.id}
                type="button"
                onClick={() => onSeekLocalTime(kf.timeSec)}
                style={{ left: `${pct}%` }}
                className={`absolute -top-1.5 -translate-x-1/2 w-3.5 h-3.5 rotate-45 border cursor-pointer z-20 ${
                  activeKf?.id === kf.id
                    ? 'bg-amber-400 border-white scale-125'
                    : 'bg-cyan-400 border-neutral-950'
                }`}
                title={`${kf.timeSec.toFixed(1)}ث`}
              />
            );
          })}
        </div>

        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            disabled={!prevKf}
            onClick={() => prevKf && onSeekLocalTime(prevKf.timeSec)}
            className="min-h-[44px] px-2 rounded-xl bg-neutral-950 border border-neutral-800 disabled:opacity-35 text-neutral-200 text-xs font-bold cursor-pointer"
            title="الانتقال إلى النقطة السابقة"
          >
            ⏮ السابق
          </button>

          <button
            type="button"
            onClick={() => upsertKeyframeAtPlayhead()}
            className="col-span-2 min-h-[44px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>◆</span>
            <span>{activeKf ? 'تحديث النقطة' : '+ إضافة Keyframe'}</span>
          </button>

          <button
            type="button"
            disabled={!nextKf}
            onClick={() => nextKf && onSeekLocalTime(nextKf.timeSec)}
            className="min-h-[44px] px-2 rounded-xl bg-neutral-950 border border-neutral-800 disabled:opacity-35 text-neutral-200 text-xs font-bold cursor-pointer"
            title="الانتقال إلى النقطة التالية"
          >
            التالي ⏭
          </button>
        </div>

        {activeKf && (
          <button
            type="button"
            onClick={removeActiveKeyframe}
            className="w-full min-h-[38px] px-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs font-bold cursor-pointer"
          >
            حذف نقطة التحريك المحددة عند {activeKf.timeSec.toFixed(1)}ث ✕
          </button>
        )}
      </div>

      {/* Keyframe Value Controls & Quick Presets */}
      <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
        <div className="space-y-2">
          <span className="text-xs font-black text-white block">
            قوالب تحريك جاهزة بضغطة واحدة:
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {[
              { id: 'zoom_in' as const, label: '🔍 زووم سينمائي' },
              { id: 'pan_slide' as const, label: '↔️ مسح أفقي' },
              { id: 'tilt_spin' as const, label: '🌀 دوران وإمالة' },
              { id: 'fade_pop' as const, label: '✨ دخول مرن' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyMotionPreset(p.id)}
                className="min-h-[40px] px-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 text-[11px] font-black cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-1 border-t border-neutral-800/80">
          <span className="text-xs font-black text-white block mb-2.5">
            {activeKf
              ? `خصائص النقطة عند ${activeKf.timeSec.toFixed(1)}ث`
              : 'اسحب أي مؤشر لإضافة نقطة تحريك عند الموضع الحالي تلقائياً'}
          </span>

          <div className="grid grid-cols-2 gap-3 text-xs">
            {[
              { label: 'الحجم (Scale)', key: 'scale' as const, min: 50, max: 200, unit: '%', def: Math.round(liveValues.scale) },
              { label: 'الشفافية (Opacity)', key: 'opacity' as const, min: 10, max: 100, unit: '%', def: Math.round(liveValues.opacity) },
              { label: 'الموضع الأفقي (X)', key: 'xPercent' as const, min: -35, max: 35, unit: '%', def: Math.round(liveValues.xPercent) },
              { label: 'الموضع العمودي (Y)', key: 'yPercent' as const, min: -35, max: 35, unit: '%', def: Math.round(liveValues.yPercent) },
              { label: 'الدوران (Rotation)', key: 'rotation' as const, min: -180, max: 180, unit: '°', def: Math.round(liveValues.rotation) },
            ].map((ctrl) => {
              const val = activeKf ? activeKf[ctrl.key] : ctrl.def;
              return (
                <div key={ctrl.key} className={ctrl.key === 'rotation' ? 'col-span-2' : ''}>
                  <div className="flex justify-between text-neutral-300 mb-1">
                    <span>{ctrl.label}</span>
                    <span className="font-mono text-amber-400 tabular-nums">
                      {val}
                      {ctrl.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    value={val}
                    onChange={(e) => upsertKeyframeAtPlayhead({ [ctrl.key]: Number(e.target.value) })}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. SPEED RAMPS & CURVES EDITOR                                             */
/* -------------------------------------------------------------------------- */
interface SpeedCurveEditorProps {
  clip: StudioClip;
  normalizedProgress: number;
  onChangeCurve: (curve: SpeedCurveConfig) => void;
  onNotify: (msg: string) => void;
}

export const SpeedCurveEditor: React.FC<SpeedCurveEditorProps> = ({
  clip,
  normalizedProgress,
  onChangeCurve,
  onNotify,
}) => {
  const activeCurve: SpeedCurveConfig = clip.speedCurve || {
    presetId: SPEED_CURVE_PRESETS[0].id,
    points: SPEED_CURVE_PRESETS[0].points,
  };
  const liveSpeed = interpolateSpeedAt(activeCurve, normalizedProgress);

  const svgPoints = activeCurve.points
    .map((p) => {
      const x = 10 + p.t * 280;
      // Map speed 0.2..5.0 into y 88..10
      const normY = (Math.min(5, Math.max(0.2, p.speed)) - 0.2) / 4.8;
      const y = 88 - normY * 76;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const pointLabels = ['البداية', '25%', 'المنتصف', '75%', 'النهاية'];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-black text-white">منحنيات السرعة السينمائية (Speed Curves)</h4>
          <p className="text-xs text-neutral-400">
            قوالب سرعة احترافية أو تخصيص دقيق لكل جزء من المقطع
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-xl bg-cyan-500/20 border border-cyan-400 text-cyan-300 font-mono text-xs font-black tabular-nums">
          {liveSpeed.toFixed(2)}x ⚡
        </span>
      </div>

      {/* Presets Row */}
      <div className="grid grid-cols-3 gap-2">
        {SPEED_CURVE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              audioService.playClickSound();
              onChangeCurve({ presetId: preset.id, points: preset.points.map((p) => ({ ...p })) });
              onNotify(`تم تطبيق منحنى السرعة: ${preset.label} ⚡`);
            }}
            className={`min-h-[48px] p-2.5 rounded-xl border text-right cursor-pointer ${
              activeCurve.presetId === preset.id
                ? 'bg-cyan-500 text-black border-cyan-400 font-black'
                : 'bg-neutral-900 text-neutral-200 border-neutral-800'
            }`}
          >
            <div className="text-xs font-black">{preset.label}</div>
            <div className="text-[10px] opacity-80 truncate">{preset.desc}</div>
          </button>
        ))}
      </div>

      {/* Live SVG Curve Visualization */}
      <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
        <div className="relative h-28 bg-neutral-950 rounded-xl border border-neutral-800 overflow-hidden">
          <svg viewBox="0 0 300 100" preserveAspectRatio="none" className="w-full h-full">
            <line x1="0" y1="50" x2="300" y2="50" stroke="#262626" strokeDasharray="4 4" />
            <line x1="0" y1="75" x2="300" y2="75" stroke="#1f2937" strokeDasharray="2 4" />
            <line x1="0" y1="25" x2="300" y2="25" stroke="#1f2937" strokeDasharray="2 4" />
            <polyline
              fill="none"
              stroke="#22d3ee"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={svgPoints}
            />
            {activeCurve.points.map((p, idx) => {
              const x = 10 + p.t * 280;
              const normY = (Math.min(5, Math.max(0.2, p.speed)) - 0.2) / 4.8;
              const y = 88 - normY * 76;
              return <circle key={idx} cx={x} cy={y} r="4.5" fill="#facc15" stroke="#09090b" strokeWidth="1.5" />;
            })}
            <line
              x1={10 + Math.max(0, Math.min(1, normalizedProgress)) * 280}
              y1="0"
              x2={10 + Math.max(0, Math.min(1, normalizedProgress)) * 280}
              y2="100"
              stroke="#ffffff"
              strokeWidth="1.5"
              opacity="0.7"
            />
          </svg>
        </div>

        {/* 5 Point Fine Speed Sliders */}
        <div className="grid grid-cols-5 gap-2 text-center">
          {activeCurve.points.map((pt, idx) => (
            <div key={idx} className="space-y-1">
              <div className="text-[10px] font-bold text-neutral-400">{pointLabels[idx] || `${idx + 1}`}</div>
              <input
                type="range"
                min={0.2}
                max={5.0}
                step={0.1}
                value={pt.speed}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  const nextPts = activeCurve.points.map((item, i) =>
                    i === idx ? { ...item, speed: val } : item
                  );
                  onChangeCurve({ presetId: 'custom', points: nextPts });
                }}
                className="w-full accent-cyan-400 cursor-pointer"
              />
              <div className="text-[10px] font-mono text-cyan-300 font-bold tabular-nums">
                {pt.speed.toFixed(1)}x
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. CHROMA KEY & AI BACKGROUND REMOVAL PANEL                                */
/* -------------------------------------------------------------------------- */
interface ChromaKeyPanelProps {
  chromaKey: ChromaKeyConfig;
  removeBgActive: boolean;
  onChangeChromaKey: (next: ChromaKeyConfig) => void;
  onToggleRemoveBg: () => void;
  onNotify: (msg: string) => void;
}

export const ChromaKeyPanel: React.FC<ChromaKeyPanelProps> = ({
  chromaKey,
  removeBgActive,
  onChangeChromaKey,
  onToggleRemoveBg,
  onNotify,
}) => {
  const colorChoices: { id: ChromaKeyConfig['keyColor']; label: string; hex: string }[] = [
    { id: 'green', label: 'أخضر كروما', hex: '#00b140' },
    { id: 'blue', label: 'أزرق استوديو', hex: '#0047bb' },
    { id: 'white', label: 'خلفية بيضاء', hex: '#f8fafc' },
    { id: 'custom', label: 'لون مخصص', hex: chromaKey.customHex },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-black text-white">مفتاح الكروما وإزالة الخلفية الذكية</h4>
          <p className="text-xs text-neutral-400">
            عزل الخلفية الخضراء أو البيضاء بنقرة واحدة مع ضبط الحواف والشفافية
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            onChangeChromaKey(DEFAULT_CHROMA_KEY);
            onNotify('تمت إعادة ضبط الكروما ↺');
          }}
          className="min-h-[40px] px-3 rounded-xl bg-neutral-900 border border-rose-500/40 text-rose-300 text-xs font-bold cursor-pointer shrink-0"
        >
          تصفير
        </button>
      </div>

      {/* 1-Tap AI Background Removal + Chroma Enable */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onToggleRemoveBg}
          className={`min-h-[52px] px-3 rounded-2xl border text-xs font-black flex items-center justify-center gap-2 cursor-pointer ${
            removeBgActive
              ? 'bg-emerald-500 text-black border-emerald-300'
              : 'bg-neutral-900 text-white border-neutral-800'
          }`}
        >
          <i className="fa-solid fa-wand-magic-sparkles" />
          <span>إزالة الخلفية AI {removeBgActive ? '✓' : ''}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const next = !chromaKey.enabled;
            onChangeChromaKey({ ...chromaKey, enabled: next });
            onNotify(next ? 'تم تفعيل مفتاح الكروما (Chroma Key) ✓' : 'تم إيقاف مفتاح الكروما');
          }}
          className={`min-h-[52px] px-3 rounded-2xl border text-xs font-black flex items-center justify-center gap-2 cursor-pointer ${
            chromaKey.enabled
              ? 'bg-cyan-500 text-black border-cyan-300'
              : 'bg-neutral-900 text-white border-neutral-800'
          }`}
        >
          <i className="fa-solid fa-eye-dropper" />
          <span>مفتاح الكروما {chromaKey.enabled ? '✓' : ''}</span>
        </button>
      </div>

      {/* Key Color Picker */}
      <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
        <span className="text-xs font-bold text-neutral-300 block">لون الخلفية المراد عزله:</span>
        <div className="grid grid-cols-4 gap-2">
          {colorChoices.map((col) => (
            <button
              key={col.id}
              type="button"
              onClick={() => {
                audioService.playClickSound();
                onChangeChromaKey({ ...chromaKey, enabled: true, keyColor: col.id });
              }}
              className={`min-h-[48px] p-2 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer ${
                chromaKey.keyColor === col.id && chromaKey.enabled
                  ? 'border-cyan-400 bg-cyan-950/60 text-white font-black'
                  : 'border-neutral-800 bg-neutral-950 text-neutral-300'
              }`}
            >
              <span
                style={{ backgroundColor: col.hex }}
                className="w-5 h-5 rounded-full border border-white/30"
              />
              <span className="text-[10px] truncate w-full text-center">{col.label}</span>
            </button>
          ))}
        </div>

        {/* Fine Edge & Spill Sliders */}
        <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
          {[
            { label: 'حساسية العزل (Similarity)', key: 'similarity' as const, min: 10, max: 100 },
            { label: 'نعومة الحواف (Edge Feather)', key: 'smoothness' as const, min: 0, max: 100 },
            { label: 'إزالة انعكاس اللون (Spill)', key: 'spillSuppression' as const, min: 0, max: 100 },
            { label: 'شفافية العنصر (Opacity)', key: 'opacity' as const, min: 10, max: 100 },
          ].map((sl) => (
            <div key={sl.key}>
              <div className="flex justify-between text-neutral-300 mb-1">
                <span className="truncate">{sl.label}</span>
                <span className="font-mono text-cyan-400 tabular-nums">{chromaKey[sl.key]}%</span>
              </div>
              <input
                type="range"
                min={sl.min}
                max={sl.max}
                value={chromaKey[sl.key]}
                onChange={(e) =>
                  onChangeChromaKey({ ...chromaKey, enabled: true, [sl.key]: Number(e.target.value) })
                }
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. COLOR GRADING WHEELS & HOLLYWOOD LUTS PANEL                             */
/* -------------------------------------------------------------------------- */
interface ColorWheelDialProps {
  title: string;
  tone: ColorWheelTone;
  defaultTone: ColorWheelTone;
  onChange: (next: ColorWheelTone) => void;
}

const ColorWheelDial: React.FC<ColorWheelDialProps> = ({
  title,
  tone,
  defaultTone,
  onChange,
}) => {
  const wheelRef = useRef<HTMLDivElement>(null);

  const handlePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!wheelRef.current) return;
    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const radius = rect.width / 2;
    const dist = Math.min(radius, Math.hypot(dx, dy));
    const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    const intensity = Math.round((dist / radius) * 100);
    onChange({ ...tone, hue: Math.round(angle), intensity });
  };

  const rad = (tone.hue * Math.PI) / 180;
  const knobR = (tone.intensity / 100) * 34;
  const knobX = Math.cos(rad) * knobR;
  const knobY = Math.sin(rad) * knobR;
  const isModified =
    tone.hue !== defaultTone.hue ||
    tone.intensity !== defaultTone.intensity ||
    tone.level !== defaultTone.level;

  return (
    <div className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 flex flex-col items-center gap-2">
      <div className="w-full flex items-center justify-between gap-1">
        <span className="text-[11px] font-black text-white truncate">{title}</span>
        {isModified && (
          <button
            type="button"
            onClick={() => onChange({ ...defaultTone })}
            className="w-6 h-6 rounded-lg bg-neutral-950 border border-neutral-700 hover:border-cyan-400 text-[10px] text-neutral-300 flex items-center justify-center cursor-pointer shrink-0"
            title="إعادة ضبط هذه العجلة"
          >
            ↺
          </button>
        )}
      </div>

      <div
        ref={wheelRef}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          handlePointer(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) handlePointer(e);
        }}
        style={{
          background:
            'conic-gradient(from 90deg, #ff3b30, #ffcc00, #34c759, #00c7be, #007aff, #af52de, #ff3b30)',
        }}
        className="relative w-20 h-20 rounded-full border-2 border-neutral-700 cursor-crosshair touch-none shadow-inner flex items-center justify-center"
      >
        <div className="w-12 h-12 rounded-full bg-neutral-950/65 pointer-events-none" />
        <div
          style={{
            transform: `translate(${knobX}px, ${knobY}px)`,
            backgroundColor: `hsl(${tone.hue}, 90%, 58%)`,
          }}
          className="absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow-md pointer-events-none"
        />
      </div>

      {/* Numeric Angle Readout */}
      <div className="w-full flex items-center justify-between text-[10px] font-mono tabular-nums px-0.5 text-neutral-400">
        <span>الزاوية</span>
        <span className="text-amber-300 font-bold">{tone.hue}°</span>
      </div>

      {/* Intensity Slider + Numeric Value */}
      <div className="w-full space-y-0.5">
        <div className="flex justify-between text-[10px] font-mono text-neutral-400 tabular-nums">
          <span>شدة اللون</span>
          <span className="text-cyan-400 font-bold">{tone.intensity}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={tone.intensity}
          onChange={(e) => onChange({ ...tone, intensity: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
          title="شدة التأثير اللوني"
        />
      </div>

      {/* Exposure Level Slider + Numeric Value */}
      <div className="w-full space-y-0.5">
        <div className="flex justify-between text-[10px] font-mono text-neutral-400 tabular-nums">
          <span>التعرض</span>
          <span className="text-white font-bold">
            {tone.level > 0 ? `+${tone.level}` : tone.level}
          </span>
        </div>
        <input
          type="range"
          min={-50}
          max={50}
          value={tone.level}
          onChange={(e) => onChange({ ...tone, level: Number(e.target.value) })}
          className="w-full accent-amber-400 cursor-pointer"
          title="الإضاءة والتعرض"
        />
      </div>
    </div>
  );
};

interface ColorGradingPanelProps {
  grading: ColorGradingConfig;
  onChangeGrading: (next: ColorGradingConfig) => void;
  onNotify: (msg: string) => void;
  embedded?: boolean;
}

export const ColorGradingPanel: React.FC<ColorGradingPanelProps> = ({
  grading,
  onChangeGrading,
  onNotify,
  embedded = false,
}) => {
  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className={`${embedded ? 'text-xs' : 'text-sm'} font-black text-white`}>
            عجلات الألوان الثلاثية و LUTs
          </h4>
          {!embedded && (
            <p className="text-xs text-neutral-400">
              تحكم سينمائي في الظلال والألوان المتوسطة والإضاءات الساطعة
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            onChangeGrading(DEFAULT_COLOR_GRADING);
            onNotify('تمت إعادة تعيين التصحيح اللوني ↺');
          }}
          className="min-h-[36px] px-2.5 rounded-xl bg-neutral-900 border border-rose-500/40 text-rose-300 text-[11px] font-bold cursor-pointer shrink-0 whitespace-nowrap"
        >
          تصفير الألوان ↺
        </button>
      </div>

      {/* 3-Way Color Wheels */}
      <div className="grid grid-cols-3 gap-2">
        <ColorWheelDial
          title="الظلال"
          tone={grading.shadows}
          defaultTone={DEFAULT_COLOR_GRADING.shadows}
          onChange={(shadows) => onChangeGrading({ ...grading, shadows })}
        />
        <ColorWheelDial
          title="المتوسطة"
          tone={grading.midtones}
          defaultTone={DEFAULT_COLOR_GRADING.midtones}
          onChange={(midtones) => onChangeGrading({ ...grading, midtones })}
        />
        <ColorWheelDial
          title="الإضاءات"
          tone={grading.highlights}
          defaultTone={DEFAULT_COLOR_GRADING.highlights}
          onChange={(highlights) => onChangeGrading({ ...grading, highlights })}
        />
      </div>

      {/* Hollywood Cinematic LUTs */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black text-white">فلاتر LUTs السينمائية</span>
          <span className="text-[11px] font-mono text-cyan-300 font-bold">
            {HOLLYWOOD_LUTS.find((l) => l.id === grading.lutId)?.name || 'بدون'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {HOLLYWOOD_LUTS.map((lut) => (
            <button
              key={lut.id}
              type="button"
              onClick={() => {
                audioService.playClickSound();
                onChangeGrading({ ...grading, lutId: lut.id });
                onNotify(`تم تطبيق LUT: ${lut.name} 🎬`);
              }}
              className={`min-h-[50px] p-2.5 rounded-xl border text-right cursor-pointer ${
                grading.lutId === lut.id
                  ? 'bg-cyan-500 text-black border-cyan-300 font-black'
                  : 'bg-neutral-900 text-neutral-200 border-neutral-800'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-black truncate">{lut.name}</span>
                <span className="text-[10px] font-mono opacity-80">{lut.badge}</span>
              </div>
              <div className="text-[10px] opacity-80 truncate mt-0.5">{lut.desc}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. GLOBAL CLOUD SEARCH & SMART CACHE MODAL                                 */
/* -------------------------------------------------------------------------- */
interface GlobalCloudSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPickSticker: (sticker: CloudStickerResult) => void;
  onPickFilter: (filter: FilterPresetItem) => void;
  onPickEffect: (effect: CloudEffectItem) => void;
  onPickTemplate: (tpl: AutoTextTemplate) => void;
  onPickAudioTrack: (track: LibraryTrack) => void;
}

export const GlobalCloudSearchModal: React.FC<GlobalCloudSearchModalProps> = ({
  isOpen,
  onClose,
  onPickSticker,
  onPickFilter,
  onPickEffect,
  onPickTemplate,
  onPickAudioTrack,
}) => {
  const [query, setQuery] = useState('');
  const [bundle, setBundle] = useState<GlobalCloudSearchBundle | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const runSearch = async (overrideQ?: string) => {
    const term = (overrideQ ?? query).trim() || 'تيربو';
    setLoading(true);
    try {
      const res = await searchGlobalCloudCatalog(term);
      setBundle(res);
    } finally {
      setLoading(false);
    }
  };

  const audioMatches = AUDIO_LIBRARY_TRACKS.filter(
    (t) =>
      !query.trim() ||
      t.title.toLowerCase().includes(query.trim().toLowerCase()) ||
      t.category.includes(query.trim())
  );

  return (
    <div className="absolute inset-0 z-[70] bg-black/85 backdrop-blur-sm flex flex-col justify-end">
      <div className="bg-neutral-950 border-t border-neutral-800 rounded-t-3xl h-[78vh] flex flex-col p-4 space-y-3 text-right">
        <div className="w-12 h-1.5 bg-neutral-700 rounded-full mx-auto shrink-0" />
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div>
            <h3 className="text-sm font-black text-white">البحث السحابي الشامل + GIPHY ☁️</h3>
            <p className="text-[11px] text-neutral-400">
              ابحث في الملصقات، الفلاتر، التأثيرات، القوالب، والصوتيات مع الكاش الذكي
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-300 text-sm cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Search Input */}
        <div className="flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') runSearch();
            }}
            placeholder="اكتب كلمة بحث (مثلاً: تيربو، نيون، فراشة، دريفت، تاج)..."
            className="flex-1 min-h-[44px] bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 text-xs text-white focus:border-cyan-400 focus:outline-hidden"
          />
          <button
            type="button"
            onClick={() => runSearch()}
            className="min-h-[44px] px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black cursor-pointer shrink-0"
          >
            {loading ? 'جاري الجلب...' : 'بحث ☁️'}
          </button>
        </div>

        {/* Quick Search Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {['تيربو', 'نيون', 'فراشة', 'لهيب', 'سباق', 'VIP'].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                setQuery(chip);
                runSearch(chip);
              }}
              className="min-h-[34px] px-3 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-cyan-400 text-xs font-bold text-neutral-200 cursor-pointer shrink-0"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto no-scrollbar space-y-4 pb-4">
          {bundle ? (
            <>
              <div className="text-[11px] font-bold text-cyan-400">{bundle.sourceLabel}</div>

              {/* Stickers */}
              <div className="space-y-2">
                <div className="text-xs font-black text-white">الملصقات (GIPHY & السحابة)</div>
                <div className="grid grid-cols-4 gap-2">
                  {bundle.stickers.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        onPickSticker(st);
                        onClose();
                      }}
                      className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <img src={st.imageUrl} alt={st.label} className="w-11 h-11 object-contain" />
                      <span className="text-[10px] text-neutral-300 truncate w-full text-center">
                        {st.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Filters */}
              <div className="space-y-2">
                <div className="text-xs font-black text-white">الفلاتر السحابية</div>
                <div className="grid grid-cols-3 gap-2">
                  {bundle.filters.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        onPickFilter(f);
                        onClose();
                      }}
                      className="min-h-[48px] p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-cyan-400 text-right cursor-pointer"
                    >
                      <div className="text-xs font-black text-white truncate">{f.name}</div>
                      <div className="text-[10px] text-cyan-400">{f.badge}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Effects & Templates */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <div className="text-xs font-black text-white">المؤثرات</div>
                  {bundle.effects.map((fx) => (
                    <button
                      key={fx.id}
                      type="button"
                      onClick={() => {
                        onPickEffect(fx);
                        onClose();
                      }}
                      className="w-full min-h-[44px] p-2 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-cyan-400 flex items-center justify-between text-xs font-bold text-white cursor-pointer"
                    >
                      <span className="truncate">{fx.label}</span>
                      <span>{fx.icon}</span>
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-black text-white">قوالب النصوص</div>
                  {bundle.templates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        onPickTemplate(tpl);
                        onClose();
                      }}
                      className="w-full min-h-[44px] p-2 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-cyan-400 text-right cursor-pointer"
                    >
                      <div className="text-xs font-black text-white truncate">{tpl.title}</div>
                      <div className="text-[10px] text-cyan-300 truncate">{tpl.previewText}</div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="py-8 text-center space-y-2">
              <p className="text-xs text-neutral-400">
                اكتب أي كلمة بحث أو اختر من الاقتراحات أعلاه للبحث الفوري عبر السحابة و GIPHY
              </p>
            </div>
          )}

          {/* Audio Library Instant Matches */}
          <div className="space-y-2">
            <div className="text-xs font-black text-white">المقاطع الصوتية الجاهزة للدمج</div>
            <div className="grid grid-cols-2 gap-2">
              {audioMatches.slice(0, 4).map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => {
                    onPickAudioTrack(tr);
                    onClose();
                  }}
                  className="min-h-[48px] p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-emerald-400 text-right cursor-pointer"
                >
                  <div className="text-xs font-black text-white truncate">{tr.title}</div>
                  <div className="text-[10px] text-emerald-400">{tr.category} · {tr.duration}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
