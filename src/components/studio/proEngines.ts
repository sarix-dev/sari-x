import {
  ChromaKeyConfig,
  ColorGradingConfig,
  KeyframeNode,
  SpeedCurveConfig,
  SpeedCurvePoint,
} from '../../types.ts';

export interface SpeedCurvePreset {
  id: SpeedCurveConfig['presetId'];
  label: string;
  desc: string;
  points: SpeedCurvePoint[];
}

export const SPEED_CURVE_PRESETS: SpeedCurvePreset[] = [
  {
    id: 'normal',
    label: 'عادي (1x)',
    desc: 'سرعة متوازنة بدون تقلبات',
    points: [
      { t: 0, speed: 1.0 },
      { t: 0.25, speed: 1.0 },
      { t: 0.5, speed: 1.0 },
      { t: 0.75, speed: 1.0 },
      { t: 1, speed: 1.0 },
    ],
  },
  {
    id: 'bullet',
    label: 'Bullet',
    desc: 'انطلاق صاروخي ثم تجميد بطيء للقطة',
    points: [
      { t: 0, speed: 3.4 },
      { t: 0.25, speed: 1.2 },
      { t: 0.5, speed: 0.35 },
      { t: 0.75, speed: 1.1 },
      { t: 1, speed: 3.2 },
    ],
  },
  {
    id: 'montage',
    label: 'Montage',
    desc: 'نبضات تسارع وتباطؤ متكررة للمونتاج',
    points: [
      { t: 0, speed: 2.8 },
      { t: 0.25, speed: 0.6 },
      { t: 0.5, speed: 2.6 },
      { t: 0.75, speed: 0.55 },
      { t: 1, speed: 2.9 },
    ],
  },
  {
    id: 'jump_cut',
    label: 'Jump Cut',
    desc: 'قفزات سريعة مثالية لاستعراض السيارات',
    points: [
      { t: 0, speed: 1.0 },
      { t: 0.25, speed: 4.2 },
      { t: 0.5, speed: 0.7 },
      { t: 0.75, speed: 4.0 },
      { t: 1, speed: 1.0 },
    ],
  },
  {
    id: 'hero',
    label: 'Hero',
    desc: 'بداية سريعة وتركيز بطيء في المنتصف',
    points: [
      { t: 0, speed: 2.5 },
      { t: 0.25, speed: 2.2 },
      { t: 0.5, speed: 0.4 },
      { t: 0.75, speed: 2.2 },
      { t: 1, speed: 2.6 },
    ],
  },
  {
    id: 'flash_in',
    label: 'Flash In',
    desc: 'دخول خاطف يتباطأ تدريجياً',
    points: [
      { t: 0, speed: 4.5 },
      { t: 0.25, speed: 2.5 },
      { t: 0.5, speed: 1.1 },
      { t: 0.75, speed: 0.8 },
      { t: 1, speed: 1.0 },
    ],
  },
];

export function interpolateSpeedAt(curve: SpeedCurveConfig | undefined, normalizedT: number): number {
  if (!curve || !curve.points || curve.points.length === 0) return 1.0;
  const pts = [...curve.points].sort((a, b) => a.t - b.t);
  const t = Math.max(0, Math.min(1, normalizedT));
  if (t <= pts[0].t) return pts[0].speed;
  if (t >= pts[pts.length - 1].t) return pts[pts.length - 1].speed;

  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    if (t >= p1.t && t <= p2.t) {
      const span = p2.t - p1.t || 0.001;
      const frac = (t - p1.t) / span;
      // Smoothstep easing
      const eased = frac * frac * (3 - 2 * frac);
      return Number((p1.speed + (p2.speed - p1.speed) * eased).toFixed(2));
    }
  }
  return 1.0;
}

export interface InterpolatedKeyframeState {
  hasKeyframes: boolean;
  xPercent: number;
  yPercent: number;
  scale: number;
  rotation: number;
  opacity: number;
}

export function interpolateKeyframesAt(
  keyframes: KeyframeNode[] | undefined,
  localTimeSec: number
): InterpolatedKeyframeState {
  if (!keyframes || keyframes.length === 0) {
    return {
      hasKeyframes: false,
      xPercent: 0,
      yPercent: 0,
      scale: 100,
      rotation: 0,
      opacity: 100,
    };
  }
  const sorted = [...keyframes].sort((a, b) => a.timeSec - b.timeSec);
  if (localTimeSec <= sorted[0].timeSec) {
    const k = sorted[0];
    return { hasKeyframes: true, xPercent: k.xPercent, yPercent: k.yPercent, scale: k.scale, rotation: k.rotation, opacity: k.opacity };
  }
  const last = sorted[sorted.length - 1];
  if (localTimeSec >= last.timeSec) {
    return { hasKeyframes: true, xPercent: last.xPercent, yPercent: last.yPercent, scale: last.scale, rotation: last.rotation, opacity: last.opacity };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k1 = sorted[i];
    const k2 = sorted[i + 1];
    if (localTimeSec >= k1.timeSec && localTimeSec <= k2.timeSec) {
      const span = k2.timeSec - k1.timeSec || 0.001;
      const frac = (localTimeSec - k1.timeSec) / span;
      const eased = frac * frac * (3 - 2 * frac);
      const lerp = (a: number, b: number) => Number((a + (b - a) * eased).toFixed(2));
      return {
        hasKeyframes: true,
        xPercent: lerp(k1.xPercent, k2.xPercent),
        yPercent: lerp(k1.yPercent, k2.yPercent),
        scale: lerp(k1.scale, k2.scale),
        rotation: lerp(k1.rotation, k2.rotation),
        opacity: lerp(k1.opacity, k2.opacity),
      };
    }
  }

  return {
    hasKeyframes: true,
    xPercent: 0,
    yPercent: 0,
    scale: 100,
    rotation: 0,
    opacity: 100,
  };
}

export interface HollywoodLutPreset {
  id: string;
  name: string;
  desc: string;
  filterCss: string;
  overlayGradient: string;
  badge: string;
}

export const HOLLYWOOD_LUTS: HollywoodLutPreset[] = [
  {
    id: 'none',
    name: 'الأصلي (بدون LUT)',
    desc: 'أوفست ألوان محايد من الكاميرا',
    filterCss: '',
    overlayGradient: '',
    badge: 'قياسي',
  },
  {
    id: 'teal_orange',
    name: 'هوليوود Teal & Orange',
    desc: 'ظلال زرقاء عميقة مع إضاءات دافئة سينمائية',
    filterCss: 'contrast(1.18) saturate(1.26)',
    overlayGradient: 'linear-gradient(135deg, rgba(14,116,144,0.28), rgba(234,88,12,0.24))',
    badge: 'هوليوود',
  },
  {
    id: 'blade_neon',
    name: 'سايبر ليلي 2049',
    desc: 'درجات سيان وماجنتا مخصصة لتصوير الشوارع الليلية',
    filterCss: 'contrast(1.28) saturate(1.42) brightness(0.96)',
    overlayGradient: 'linear-gradient(160deg, rgba(34,211,238,0.24), rgba(192,38,211,0.24))',
    badge: 'نيون',
  },
  {
    id: 'kodak_gold',
    name: 'فيلم Kodak 2383',
    desc: 'طابع الفيلم التناظري الفاخر والغروب الذهبي',
    filterCss: 'contrast(1.14) saturate(1.18) sepia(0.18)',
    overlayGradient: 'linear-gradient(180deg, rgba(251,191,36,0.18), rgba(120,53,15,0.22))',
    badge: 'سينما',
  },
  {
    id: 'imax_race',
    name: 'حلبة IMAX Pro',
    desc: 'تباين حاد لإبراز الكربون والإسفلت',
    filterCss: 'contrast(1.32) saturate(1.16) brightness(1.02)',
    overlayGradient: 'radial-gradient(circle, transparent 45%, rgba(15,23,42,0.38) 100%)',
    badge: 'IMAX',
  },
  {
    id: 'noir_silver',
    name: 'نوار بلاتيني',
    desc: 'أبيض وأسود درامي عالي التباين للسيارات الكلاسيكية',
    filterCss: 'grayscale(0.92) contrast(1.36) brightness(0.98)',
    overlayGradient: 'radial-gradient(circle, transparent 40%, rgba(0,0,0,0.45) 100%)',
    badge: 'كلاسيك',
  },
];

export const DEFAULT_COLOR_GRADING: ColorGradingConfig = {
  shadows: { hue: 200, intensity: 0, level: 0 },
  midtones: { hue: 35, intensity: 0, level: 0 },
  highlights: { hue: 48, intensity: 0, level: 0 },
  lutId: 'none',
};

export const DEFAULT_CHROMA_KEY: ChromaKeyConfig = {
  enabled: false,
  keyColor: 'green',
  customHex: '#00b140',
  similarity: 45,
  smoothness: 25,
  spillSuppression: 30,
  opacity: 100,
};

export function buildColorGradingEffects(grading: ColorGradingConfig): {
  filterParts: string[];
  overlayStyle: string | null;
  lutGradient: string | null;
} {
  const avgLevel =
    (grading.shadows.level * 0.35 + grading.midtones.level * 0.45 + grading.highlights.level * 0.35);
  const brightnessDelta = Math.round(100 + avgLevel * 0.7);
  const contrastDelta = Math.round(
    100 + (grading.highlights.level - grading.shadows.level) * 0.45
  );

  const filterParts: string[] = [];
  if (brightnessDelta !== 100) filterParts.push(`brightness(${Math.max(55, Math.min(165, brightnessDelta))}%)`);
  if (contrastDelta !== 100) filterParts.push(`contrast(${Math.max(60, Math.min(175, contrastDelta))}%)`);

  const lut = HOLLYWOOD_LUTS.find((l) => l.id === grading.lutId);
  if (lut?.filterCss) filterParts.push(lut.filterCss);

  const hasWheelTint =
    grading.shadows.intensity > 0 ||
    grading.midtones.intensity > 0 ||
    grading.highlights.intensity > 0;

  let overlayStyle: string | null = null;
  if (hasWheelTint) {
    const shAlpha = (grading.shadows.intensity / 100) * 0.42;
    const midAlpha = (grading.midtones.intensity / 100) * 0.34;
    const hiAlpha = (grading.highlights.intensity / 100) * 0.38;
    overlayStyle = `linear-gradient(135deg, hsla(${grading.highlights.hue}, 85%, 56%, ${hiAlpha.toFixed(2)}) 0%, hsla(${grading.midtones.hue}, 80%, 50%, ${midAlpha.toFixed(2)}) 50%, hsla(${grading.shadows.hue}, 85%, 42%, ${shAlpha.toFixed(2)}) 100%)`;
  }

  return {
    filterParts,
    overlayStyle,
    lutGradient: lut?.overlayGradient || null,
  };
}
