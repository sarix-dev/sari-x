import React from 'react';

export type FxOverlayId =
  | 'neon_glow'
  | 'rain_filter'
  | 'thunder_flashes'
  | 'flame_trail'
  | 'speed_pulse';

export type FxBlendMode = 'screen' | 'overlay' | 'soft-light';

export interface FxOverlayState {
  activeIds: FxOverlayId[];
  intensity: number; // 20..100
  syncWithCarMotion: boolean;
  syncMultiplier: number; // 0.5..2.5
  blendMode: FxBlendMode;
  syncPlayStateWithVideo: boolean;
}

export const DEFAULT_FX_OVERLAY_STATE: FxOverlayState = {
  activeIds: [],
  intensity: 80,
  syncWithCarMotion: true,
  syncMultiplier: 1,
  blendMode: 'screen',
  syncPlayStateWithVideo: false,
};

export interface FxOverlayPreset {
  id: FxOverlayId;
  label: string;
  shortLabel: string;
  description: string;
  icon: string;
  accentHex: string;
  keyframeNames: string[];
  baseDurationSec: number;
}

export const FX_OVERLAY_PRESETS: FxOverlayPreset[] = [
  {
    id: 'neon_glow',
    label: 'توهج النيون',
    shortLabel: 'نيون',
    description: 'هالة نيون سيان وأرجواني تتنفس وتتوهج مع تسارع السيارة',
    icon: 'fa-wand-magic-sparkles',
    accentHex: '#22d3ee',
    keyframeNames: ['ambient-breathing', 'logo-glow-flash', 'text-glow-cycle'],
    baseDurationSec: 2.4,
  },
  {
    id: 'rain_filter',
    label: 'فلتر المطر',
    shortLabel: 'مطر',
    description: 'قطرات وخطوط مطر انسيابية تندفع مع زاوية وحركة المركبة',
    icon: 'fa-cloud-rain',
    accentHex: '#38bdf8',
    keyframeNames: ['studio-whip-slide', 'fx-float-loop', 'studio-blur-pulse'],
    baseDurationSec: 0.9,
  },
  {
    id: 'thunder_flashes',
    label: 'ومضات الرعد',
    shortLabel: 'رعد',
    description: 'برق ووميض عاصف متزامن مع إيقاع السرعة والنبضات',
    icon: 'fa-bolt',
    accentHex: '#a5f3fc',
    keyframeNames: ['fx-thunder-flash', 'director-handheld'],
    baseDurationSec: 2.2,
  },
  {
    id: 'flame_trail',
    label: 'لهيب العادم',
    shortLabel: 'لهيب',
    description: 'توهج حراري ولهب متصاعد من أسفل الإطار عند الانطلاق',
    icon: 'fa-fire-flame-curved',
    accentHex: '#f97316',
    keyframeNames: ['fx-flame-flicker', 'drift-shake'],
    baseDurationSec: 0.75,
  },
  {
    id: 'speed_pulse',
    label: 'نبض السرعة',
    shortLabel: 'نبض',
    description: 'موجات نبض سينمائية وضغط بصري متجاوب مع منحنى السرعة',
    icon: 'fa-gauge-high',
    accentHex: '#c084fc',
    keyframeNames: ['pulse-beat', 'cinematic-zoom'],
    baseDurationSec: 1.3,
  },
];

export interface FxMotionSyncInput {
  playheadSec: number;
  isPlaying: boolean;
  effectiveSpeedMultiplier: number;
  carRotationDeg: number;
  carScalePercent: number;
  beats: number[];
  fxState: FxOverlayState;
}

export interface FxMotionSyncResult {
  syncRate: number;
  beatBoost: number;
  effectiveOpacity: number;
  carTiltDeg: number;
  carMotionScale: number;
  buildKeyframeStyle: (
    keyframeName: string,
    baseDurationSec: number,
    timingFunction?: string
  ) => React.CSSProperties;
}

export const computeFxMotionSync = ({
  playheadSec,
  isPlaying,
  effectiveSpeedMultiplier,
  carRotationDeg,
  carScalePercent,
  beats,
  fxState,
}: FxMotionSyncInput): FxMotionSyncResult => {
  const speedRatio = fxState.syncWithCarMotion
    ? Math.max(0.45, Math.min(4.2, effectiveSpeedMultiplier * fxState.syncMultiplier))
    : Math.max(0.45, fxState.syncMultiplier);

  const nearestBeatDelta =
    fxState.syncWithCarMotion && beats.length > 0
      ? Math.min(...beats.map((b) => Math.abs(b - playheadSec)))
      : 99;
  const beatBoost = nearestBeatDelta <= 0.22 ? (1 - nearestBeatDelta / 0.22) * 0.28 : 0;

  const baseOpacity = Math.max(0.15, Math.min(1, fxState.intensity / 100));
  const effectiveOpacity = Math.min(1, baseOpacity + beatBoost);

  const carTiltDeg = fxState.syncWithCarMotion
    ? Math.max(-18, Math.min(18, carRotationDeg * 0.35 + (speedRatio - 1) * -4))
    : -8;

  const carMotionScale = fxState.syncWithCarMotion
    ? Math.max(0.95, Math.min(1.22, carScalePercent / 100))
    : 1;

  const buildKeyframeStyle = (
    keyframeName: string,
    baseDurationSec: number,
    timingFunction = 'ease-in-out'
  ): React.CSSProperties => {
    const duration = Math.max(0.22, baseDurationSec / speedRatio);
    const phaseOffset = Number((playheadSec % duration).toFixed(3));
    return {
      animationName: keyframeName,
      animationDuration: `${duration.toFixed(2)}s`,
      animationTimingFunction: timingFunction,
      animationIterationCount: 'infinite',
      animationDelay: `-${phaseOffset}s`,
      animationPlayState:
        !fxState.syncPlayStateWithVideo || isPlaying ? 'running' : 'paused',
    };
  };

  return {
    syncRate: Number(speedRatio.toFixed(2)),
    beatBoost,
    effectiveOpacity,
    carTiltDeg,
    carMotionScale,
    buildKeyframeStyle,
  };
};
