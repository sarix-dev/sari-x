import { AutoCaptionItem, CanvasElementItem, PipOverlayConfig, StudioAudioEngineering, StudioClip, TextOverlayItem, VisualEffectLayer } from '../../types.ts';
import { FxOverlayState } from './fxOverlayEngine.ts';

export const createDefaultPipConfig = (url: string, mediaType: 'image' | 'video' = 'image'): PipOverlayConfig => ({
  url,
  mediaType,
  xPercent: 22,
  yPercent: 25,
  scale: 1,
  rotation: 0,
  borderRadius: 14,
  borderWidth: 2,
  borderColor: '#22d3ee',
  opacity: 100,
  blur: 0,
  brightness: 100,
  contrast: 100,
  shadow: true,
  blendMode: 'normal',
  startSec: 0,
});

export interface GalleryMediaItem {
  id: string;
  title: string;
  url: string;
  posterUrl?: string;
  mediaType: 'image' | 'video';
  durationSec: number;
  category: string;
  carModelHint?: string;
  fileSizeBytes?: number;
  fileFormat?: string;
  codecFallbackMode?: 'native' | 'transcoded' | 'smart_cover';
}

export interface FilterPresetItem {
  id: string;
  name: string;
  desc: string;
  baseFilter: string;
  badge?: string;
  isPack?: boolean;
  packCategory?: string;
  sizeLabel?: string;
}

export interface AspectRatioOption {
  id: '9:16' | '16:9' | '1:1' | '4:3' | '2:1' | '4:5' | 'custom';
  label: string;
  platformHint: string;
}

export interface TransitionPreset {
  id: 'cut' | 'fade' | 'zoom' | 'whip' | 'glitch';
  label: string;
  icon: string;
}

export interface LibraryTrack {
  id: string;
  title: string;
  artist: string;
  duration: string;
  category: string;
  engineKey?: 'mercedes' | 'bmw' | 'toyota' | 'volkswagen';
}

export interface AutoTextTemplate {
  id: string;
  title: string;
  previewText: string;
  fontFamily: string;
  color: string;
  bgStyle: TextOverlayItem['bgStyle'];
  animation: TextOverlayItem['animation'];
  fontSize: number;
  yPercent: number;
}

export interface StudioDraft {
  id: string;
  title: string;
  savedAt: string;
  clips: StudioClip[];
  aspectRatio: AspectRatioOption['id'];
  activeFilterId: string;
  filterIntensity?: number;
  saturation: number;
  brightness: number;
  contrast: number;
  shadows: number;
  warmth: number;
  scale: number;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  motionBlur: number;
  entryAnimation: string;
  videoSpeed: string;
  musicTitle: string;
  audioEngineering: StudioAudioEngineering;
  textOverlays: TextOverlayItem[];
  canvasElements?: CanvasElementItem[];
  visualEffectLayers?: VisualEffectLayer[];
  autoCaptions: AutoCaptionItem[];
  overlayPipUrl: string | null;
  pipOverlay?: PipOverlayConfig | null;
  model: string;
  horsepower: string;
  acceleration: string;
  caption: string;
  isAutoSaved?: boolean;
  updatedAtTs?: number;
  totalDurationSec?: number;
  exportQuality?: '720P' | '1080P' | '4K';
  fxOverlay?: FxOverlayState;
}

export const scaleCssFilterIntensity = (baseFilter: string, intensityPct: number): string => {
  if (!baseFilter || baseFilter === 'none') return 'none';
  const clamped = Math.max(0, Math.min(100, intensityPct));
  if (clamped <= 0) return 'none';
  if (clamped >= 100) return baseFilter;
  const factor = clamped / 100;

  return baseFilter
    .replace(/(saturate|contrast|brightness)\(([-+]?\d*\.?\d+)(%?)\)/gi, (_m, fn, numStr, pct) => {
      const raw = parseFloat(numStr);
      if (!Number.isFinite(raw)) return _m;
      const baseNeutral = pct ? 100 : 1;
      const scaled = baseNeutral + (raw - baseNeutral) * factor;
      return `${fn}(${pct ? Math.round(scaled) : Number(scaled.toFixed(3))}${pct})`;
    })
    .replace(/(sepia|grayscale)\(([-+]?\d*\.?\d+)(%?)\)/gi, (_m, fn, numStr, pct) => {
      const raw = parseFloat(numStr);
      if (!Number.isFinite(raw)) return _m;
      const scaled = raw * factor;
      return `${fn}(${pct ? Math.round(scaled) : Number(scaled.toFixed(3))}${pct})`;
    })
    .replace(/hue-rotate\(([-+]?\d*\.?\d+)deg\)/gi, (_m, numStr) => {
      const raw = parseFloat(numStr);
      if (!Number.isFinite(raw)) return _m;
      return `hue-rotate(${Math.round(raw * factor)}deg)`;
    });
};

export const CURATED_GALLERY_MEDIA: GalleryMediaItem[] = [
  {
    id: 'gal-media-studio',
    title: 'استوديو تصوير وصناعة ريلز',
    url: '/src/assets/images/clean_media_studio_1795292281651.jpg',
    mediaType: 'image',
    durationSec: 6.0,
    category: 'صناعة المحتوى',
  },
  {
    id: 'gal-tech-phone',
    title: 'مراجعة هاتف ذكي رائد',
    url: '/src/assets/images/clean_tech_smartphone_1795292280893.jpg',
    mediaType: 'image',
    durationSec: 8.5,
    category: 'تقنية وإلكترونيات',
  },
  {
    id: 'gal-tech-cam',
    title: 'عدسات وشاشات إنتاج 4K',
    url: '/src/assets/images/clean_tech_display_cam_1795292280885.jpg',
    mediaType: 'image',
    durationSec: 7.2,
    category: 'كاميرات وشاشات',
  },
  {
    id: 'gal-luxury-watch',
    title: 'ساعة كلاسيكية فاخرة',
    url: '/src/assets/images/clean_luxury_watch_1795292281139.jpg',
    mediaType: 'image',
    durationSec: 5.5,
    category: 'متاجر وساعات',
  },
  {
    id: 'gal-oud-perfume',
    title: 'تشكيلة عود وعطور ملكية',
    url: '/src/assets/images/clean_oud_perfume_1795292281468.jpg',
    mediaType: 'image',
    durationSec: 6.4,
    category: 'عطور وهدايا',
  },
  {
    id: 'gal-fashion-jacket',
    title: 'أزياء عصرية وإطلالات',
    url: '/src/assets/images/clean_leather_jacket_1795292281398.jpg',
    mediaType: 'image',
    durationSec: 5.0,
    category: 'أزياء وموضة',
  },
  {
    id: 'gal-solar-home',
    title: 'حلول المنزل والطاقة الذكية',
    url: '/src/assets/images/clean_solar_appliance_1795292280820.jpg',
    mediaType: 'image',
    durationSec: 7.8,
    category: 'منازل وطاقة',
  },
  {
    id: 'gal-vehicles-parts',
    title: 'إكسسوارات وقطع المركبات',
    url: '/src/assets/images/clean_forged_wheel_exhaust_1795292280600.jpg',
    mediaType: 'image',
    durationSec: 6.2,
    category: 'مركبات وقطع',
  },
];

export const CINEMATIC_PUBLISH_FILTERS: FilterPresetItem[] = [
  {
    id: 'original',
    name: 'الأصلي',
    desc: 'بدون فلتر لوني (عرض طبيعي)',
    baseFilter: 'none',
    badge: 'Original',
  },
  {
    id: 'vibrant',
    name: 'Vibrant',
    desc: 'ألوان غنية وحيوية عالية التباين',
    baseFilter: 'saturate(1.45) contrast(1.12) brightness(1.04)',
    badge: 'حيوي',
  },
  {
    id: 'vintage',
    name: 'Vintage',
    desc: 'طابع سينمائي دافئ كلاسيكي',
    baseFilter: 'sepia(0.42) contrast(1.08) brightness(0.98) saturate(0.88)',
    badge: 'كلاسيك',
  },
  {
    id: 'noir',
    name: 'Noir',
    desc: 'أبيض وأسود سينمائي عميق',
    baseFilter: 'grayscale(1) contrast(1.32) brightness(0.95)',
    badge: 'أحادي',
  },
  {
    id: 'cinema_warm',
    name: 'Golden',
    desc: 'إضاءة ذهبية دافئة وعصرية',
    baseFilter: 'sepia(0.22) saturate(1.24) contrast(1.1) brightness(1.02)',
    badge: 'ذهبي',
  },
  {
    id: 'cyber_cool',
    name: 'Cool',
    desc: 'نغمة ليلية باردة بتباين حاد',
    baseFilter: 'contrast(1.16) saturate(1.18) hue-rotate(-10deg) brightness(0.98)',
    badge: 'بارد',
  },
];

export const BUILTIN_FILTERS: FilterPresetItem[] = [
  ...CINEMATIC_PUBLISH_FILTERS,
  {
    id: 'colorful_vibes',
    name: 'أجواء ملونة',
    desc: 'ألوان غنية ومبهجة عالية التشبع والحيوية',
    baseFilter: 'saturate(1.48) contrast(1.12) brightness(1.04)',
    badge: 'مميز',
  },
  {
    id: 'neon_blush',
    name: 'تورّد نيون',
    desc: 'لمسة وردية متوهجة مع إضاءة نيون عصرية',
    baseFilter: 'contrast(1.18) saturate(1.38) hue-rotate(-14deg) brightness(1.03)',
    badge: 'جديد',
  },
  {
    id: 'lime_tint',
    name: 'مسحة بلون ليموني',
    desc: 'تدرج ليموني منعش وإبراز التفاصيل الحادة',
    baseFilter: 'contrast(1.14) saturate(1.25) hue-rotate(36deg) brightness(1.05)',
    badge: 'حياة',
  },
  {
    id: 'motion_blur',
    name: 'حركة السرعة',
    desc: 'انسيابية ديناميكية للتسارع',
    baseFilter: 'contrast(1.15) saturate(1.15)',
    badge: 'ذكي',
  },
  {
    id: 'ai_track',
    name: 'تتبع AI Track',
    desc: 'تباين حلبات السباق والخطوط',
    baseFilter: 'contrast(1.12) hue-rotate(-8deg)',
    badge: 'AI',
  },
  {
    id: 'night_drift',
    name: 'دريفت ليلي نيون',
    desc: 'أجواء حلبة الدريفت الليلي',
    baseFilter: 'contrast(1.25) saturate(1.3) hue-rotate(185deg)',
    badge: 'VIP',
  },
  {
    id: 'vhs_retro',
    name: 'VHS ريترو',
    desc: 'طابع كاميرا التسعينات',
    baseFilter: 'sepia(0.35) contrast(1.2) saturate(0.9)',
    badge: 'ترند',
  },
  {
    id: 'neon_glow',
    name: 'توهج نيون فاخر',
    desc: 'إبراز الكروم والإضاءة',
    baseFilter: 'contrast(1.28) saturate(1.45)',
    badge: 'جديد',
  },
  {
    id: 'obsidian_stealth',
    name: 'أحادي شبحي',
    desc: 'فخامة الكروم والأسود',
    baseFilter: 'grayscale(1) contrast(1.25)',
  },
];

export const DOWNLOADABLE_FILTER_PACKS: FilterPresetItem[] = [
  {
    id: 'pack_lusail_hdr',
    name: 'حزمة حلبة لوسيل HDR',
    desc: 'ألوان سباق عالية التباين لإبراز ألياف الكربون والإسفلت الليلي',
    baseFilter: 'contrast(1.32) saturate(1.38) brightness(1.04)',
    badge: 'HDR Pro',
    isPack: true,
    packCategory: 'أداء رياضي عالٍ',
    sizeLabel: '4.2 MB',
  },
  {
    id: 'pack_najd_cinema',
    name: 'سينما صحراء نجد الذهبية',
    desc: 'درجات كهرمانية دافئة مثالية للغروب وتحديات التطعيس',
    baseFilter: 'sepia(0.24) saturate(1.35) contrast(1.18)',
    badge: 'سينمائي',
    isPack: true,
    packCategory: 'تطعيس ومغامرة',
    sizeLabel: '3.6 MB',
  },
  {
    id: 'pack_boulevard_cyber',
    name: 'أضواء البوليفارد سايبر',
    desc: 'تدرجات سيان وبنفسجي تعكس أضواء المدينة على هيكل السيارة',
    baseFilter: 'contrast(1.24) saturate(1.45) hue-rotate(-18deg)',
    badge: 'نيون 4K',
    isPack: true,
    packCategory: 'مدن ليلية',
    sizeLabel: '5.1 MB',
  },
  {
    id: 'pack_kodak_35mm',
    name: 'فيلم كلاسيك 35mm الفاخر',
    desc: 'توازن ألوان تناظري دافئ للسيارات الكلاسيكية ومايباخ',
    baseFilter: 'sepia(0.16) contrast(1.14) saturate(1.08)',
    badge: 'كلاسيك',
    isPack: true,
    packCategory: 'تراث وفخامة',
    sizeLabel: '2.9 MB',
  },
];

export const ASPECT_RATIO_OPTIONS: AspectRatioOption[] = [
  { id: 'custom', label: 'مخصص', platformHint: 'إطار حر' },
  { id: '9:16', label: '9:16', platformHint: 'ريلز وساري X' },
  { id: '16:9', label: '16:9', platformHint: 'سينمائي أفقي' },
  { id: '1:1', label: '1:1', platformHint: 'مربع متناسق' },
  { id: '4:3', label: '4:3', platformHint: 'شاشة كلاسيك' },
  { id: '2:1', label: '2:1', platformHint: 'سينما عريض' },
  { id: '4:5', label: '4:5', platformHint: 'بورتريه عريض' },
];

export const TRANSITION_PRESETS: TransitionPreset[] = [
  { id: 'cut', label: 'قطع مباشر', icon: 'fa-scissors' },
  { id: 'fade', label: 'تلاشي ناعم', icon: 'fa-sun' },
  { id: 'zoom', label: 'زووم خاطف', icon: 'fa-magnifying-glass-plus' },
  { id: 'whip', label: 'انزلاق سريع', icon: 'fa-wind' },
  { id: 'glitch', label: 'ومضة تيربو', icon: 'fa-bolt' },
];

export const AUDIO_LIBRARY_TRACKS: LibraryTrack[] = [
  {
    id: 'tr-amg',
    title: 'Sari X VIP - High Performance Turbo',
    artist: 'V8 Acoustic Studio',
    duration: '0:25',
    category: 'محركات فائقة',
    engineKey: 'mercedes',
  },
  {
    id: 'tr-bmw',
    title: 'M4 Competition Straight-Six Scream',
    artist: 'BMW M Motorsport Audio',
    duration: '0:22',
    category: 'حلبات ودريفت',
    engineKey: 'bmw',
  },
  {
    id: 'tr-shas',
    title: 'شاص النفود 2026 - هدير الصحراء',
    artist: 'ساري X التراثية',
    duration: '0:28',
    category: 'تطعيس وبر',
    engineKey: 'toyota',
  },
  {
    id: 'tr-golf',
    title: 'Golf R Akrapovic & DSG Pops',
    artist: 'VW R Performance',
    duration: '0:20',
    category: 'هاتشباك وتيربو',
    engineKey: 'volkswagen',
  },
  {
    id: 'tr-phonk',
    title: 'Riyadh Midnight Drift Phonk',
    artist: 'DJ Sari Beats',
    duration: '0:35',
    category: 'موسيقى حماسية',
    engineKey: 'mercedes',
  },
  {
    id: 'tr-maybach',
    title: 'Maybach S680 Luxury Lounge Mix',
    artist: 'Executive VIP Studio',
    duration: '0:40',
    category: 'فخامة وهدوء',
  },
];

export const AUTO_TEXT_TEMPLATES: AutoTextTemplate[] = [
  {
    id: 'tpl-speed-intro',
    title: 'عنوان تسارع سينمائي',
    previewText: '0 - 100 كم/س · أدرينالين خالص ⚡',
    fontFamily: 'Cairo',
    color: '#22d3ee',
    bgStyle: 'pill_dark',
    animation: 'slide',
    fontSize: 19,
    yPercent: 24,
  },
  {
    id: 'tpl-royal-title',
    title: 'شعار الفخامة الملكية',
    previewText: '꧁ فخامة الألماني في قلب الرياض ꧂',
    fontFamily: 'Amiri',
    color: '#facc15',
    bgStyle: 'pill_dark',
    animation: 'glow',
    fontSize: 21,
    yPercent: 70,
  },
  {
    id: 'tpl-track-badge',
    title: 'ختم الحلبة والأداء',
    previewText: 'TRACK EDITION · V8 BITURBO',
    fontFamily: 'Orbitron',
    color: '#000000',
    bgStyle: 'pill_cyan',
    animation: 'bounce',
    fontSize: 16,
    yPercent: 78,
  },
  {
    id: 'tpl-drift-shake',
    title: 'عنوان دريفت متفاعل',
    previewText: 'استعد لانفجار صوت العادم 🔥',
    fontFamily: 'Reem Kufi',
    color: '#fb7185',
    bgStyle: 'outline',
    animation: 'shake',
    fontSize: 20,
    yPercent: 48,
  },
];

export const ENTRY_ANIMATIONS: { id: string; label: string; cssClass: string }[] = [
  { id: 'none', label: 'ثابت', cssClass: '' },
  { id: 'fade_in', label: 'تلاشي دخول', cssClass: 'animate-studio-fade' },
  { id: 'zoom_punch', label: 'زووم ديناميكي', cssClass: 'animate-studio-zoom' },
  { id: 'whip_enter', label: 'انزلاق خاطف', cssClass: 'animate-studio-whip' },
  { id: 'drift_chase', label: 'اهتزاز الدريفت', cssClass: 'animate-drift-shake' },
  { id: 'cinematic_orbit', label: 'نبض سينمائي', cssClass: 'animate-cinematic-zoom' },
];

const DRAFTS_STORAGE_KEY = 'sari_x_studio_drafts_v1';
const ACTIVE_PROJECT_DRAFT_KEY = 'sari_x_active_project_draft_v1';
const INSTALLED_FILTERS_KEY = 'sari_x_installed_filters_v1';

export const loadActiveProjectDraft = (): StudioDraft | null => {
  try {
    const raw = localStorage.getItem(ACTIVE_PROJECT_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudioDraft;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
};

export const saveActiveProjectDraft = (draft: StudioDraft): void => {
  try {
    localStorage.setItem(ACTIVE_PROJECT_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // ignore storage quota errors
  }
};

export const clearActiveProjectDraft = (): void => {
  try {
    localStorage.removeItem(ACTIVE_PROJECT_DRAFT_KEY);
  } catch {
    // ignore
  }
};

export const AUTO_EXIT_DRAFT_ID = 'auto-exit-draft';

export const loadStudioDrafts = (): StudioDraft[] => {
  try {
    const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StudioDraft[]) : [];
  } catch {
    return [];
  }
};

const persistStudioDrafts = (drafts: StudioDraft[]): StudioDraft[] => {
  try {
    localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    // ignore storage quota
  }
  return drafts;
};

export const saveStudioDraft = (draft: StudioDraft): StudioDraft[] => {
  const normalized: StudioDraft = {
    ...draft,
    updatedAtTs: draft.updatedAtTs ?? Date.now(),
  };
  const existing = loadStudioDrafts().filter((d) => d.id !== normalized.id);
  return persistStudioDrafts([normalized, ...existing].slice(0, 20));
};

export const upsertAutoExitDraft = (draft: StudioDraft): StudioDraft[] => {
  const autoDraft: StudioDraft = {
    ...draft,
    id: AUTO_EXIT_DRAFT_ID,
    isAutoSaved: true,
    updatedAtTs: Date.now(),
  };
  const existing = loadStudioDrafts().filter((d) => d.id !== AUTO_EXIT_DRAFT_ID);
  return persistStudioDrafts([autoDraft, ...existing].slice(0, 20));
};

export const renameStudioDraft = (draftId: string, newTitle: string): StudioDraft[] => {
  const trimmed = newTitle.trim();
  if (!trimmed) return loadStudioDrafts();
  const updated = loadStudioDrafts().map((d) =>
    d.id === draftId ? { ...d, title: trimmed, isAutoSaved: false, updatedAtTs: Date.now() } : d
  );
  return persistStudioDrafts(updated);
};

export const duplicateStudioDraft = (draftId: string): StudioDraft[] => {
  const all = loadStudioDrafts();
  const target = all.find((d) => d.id === draftId);
  if (!target) return all;
  const copy: StudioDraft = {
    ...target,
    id: `draft-${Date.now()}`,
    title: `${target.title} (نسخة)`,
    isAutoSaved: false,
    savedAt: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
    updatedAtTs: Date.now(),
  };
  return persistStudioDrafts([copy, ...all].slice(0, 20));
};

export const deleteStudioDraft = (draftId: string): StudioDraft[] => {
  const updated = loadStudioDrafts().filter((d) => d.id !== draftId);
  return persistStudioDrafts(updated);
};

export const clearAllStudioDrafts = (): StudioDraft[] => {
  return persistStudioDrafts([]);
};

export const loadInstalledFilterIds = (): string[] => {
  try {
    const raw = localStorage.getItem(INSTALLED_FILTERS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
};

export const saveInstalledFilterId = (id: string): string[] => {
  const current = loadInstalledFilterIds();
  if (current.includes(id)) return current;
  const next = [...current, id];
  try {
    localStorage.setItem(INSTALLED_FILTERS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
};

export const formatStudioTime = (sec: number): string => {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
};

export interface MaskPreset {
  id: 'none' | 'circle' | 'cinema' | 'split' | 'diamond';
  label: string;
  clipPath: string;
}

export const MASK_PRESETS: MaskPreset[] = [
  { id: 'none', label: 'بدون قناع', clipPath: 'none' },
  { id: 'circle', label: 'دائري', clipPath: 'circle(42% at 50% 50%)' },
  { id: 'cinema', label: 'سينما 21:9', clipPath: 'inset(14% 0% 14% 0% round 8px)' },
  { id: 'split', label: 'شطر أفقي', clipPath: 'inset(0% 0% 35% 0%)' },
  { id: 'diamond', label: 'معيّن فني', clipPath: 'polygon(50% 4%, 96% 50%, 50% 96%, 4% 50%)' },
];

export const VOICE_EFFECT_PRESETS: { id: 'normal' | 'deep' | 'robot' | 'echo' | 'radio'; label: string; icon: string }[] = [
  { id: 'normal', label: 'طبيعي', icon: 'fa-microphone' },
  { id: 'deep', label: 'عميق فخم', icon: 'fa-wave-square' },
  { id: 'robot', label: 'روبوت رقمي', icon: 'fa-robot' },
  { id: 'echo', label: 'صدى حلبة', icon: 'fa-bullhorn' },
  { id: 'radio', label: 'إذاعي كلاسيك', icon: 'fa-radio' },
];

export const BODY_EFFECT_PRESETS: { id: 'none' | 'aura_cyan' | 'ai_skeleton' | 'speed_sparks' | 'gold_halo'; label: string; badge: string }[] = [
  { id: 'none', label: 'بدون', badge: 'عادي' },
  { id: 'aura_cyan', label: 'هالة طاقة سيان', badge: 'تفاعلي' },
  { id: 'ai_skeleton', label: 'تتبع الحركة AI', badge: 'ذكي' },
  { id: 'speed_sparks', label: 'شرار السرعة', badge: 'حركي' },
  { id: 'gold_halo', label: 'توهج ذهبي VIP', badge: 'فاخر' },
];

export const FILTER_CATEGORY_TABS: { id: string; label: string; filterIds: string[] }[] = [
  { id: 'all', label: 'الكل', filterIds: [] },
  { id: 'featured', label: 'مميز', filterIds: ['colorful_vibes', 'neon_blush', 'lime_tint', 'motion_blur', 'pack_lusail_hdr'] },
  { id: 'new', label: 'جديد', filterIds: ['neon_blush', 'lime_tint', 'ai_track', 'pack_boulevard_cyber'] },
  { id: 'top_tracks', label: 'أفضل الأغاني', filterIds: ['colorful_vibes', 'night_drift', 'neon_glow'] },
  { id: 'landscape', label: 'أفقي', filterIds: ['pack_najd_cinema', 'original', 'motion_blur'] },
  { id: 'life', label: 'حياة', filterIds: ['lime_tint', 'vhs_retro', 'pack_kodak_35mm'] },
  { id: 'portrait', label: 'صورة شخصية', filterIds: ['neon_blush', 'obsidian_stealth', 'colorful_vibes'] },
];

export const NAMED_VISUAL_EFFECTS: {
  id: string;
  label: string;
  category: 'in' | 'out' | 'loop';
  icon: string;
  badge: string;
  accentColor: string;
}[] = [
  { id: 'red_neon_pointer', label: 'مؤشر نيون أحمر', category: 'loop', icon: '🔴', badge: 'نيون', accentColor: '#ef4444' },
  { id: 'butterfly_2x', label: 'فراشة 2x', category: 'loop', icon: '🦋', badge: '2x', accentColor: '#c084fc' },
  { id: 'thunder_smoke', label: 'دخان الرعد', category: 'in', icon: '⛈️', badge: 'درامي', accentColor: '#38bdf8' },
  { id: 'dark_pink_smoke', label: 'دخان وردي داكن', category: 'loop', icon: '🌸', badge: 'ضبابي', accentColor: '#ec4899' },
  { id: 'silky_glitter', label: 'بريق حريري', category: 'loop', icon: '✨', badge: 'لامع', accentColor: '#fde047' },
  { id: 'red_flame', label: 'لهيب أحمر', category: 'loop', icon: '🔥', badge: 'حماسي', accentColor: '#f97316' },
  { id: 'blue_neon_writing', label: 'كتابة نيون زرقاء', category: 'in', icon: '💙', badge: 'نيون', accentColor: '#22d3ee' },
  { id: 'jumping_cat', label: 'قطة قافزة', category: 'loop', icon: '🐱', badge: 'مرح', accentColor: '#fbbf24' },
  { id: 'bouncing_star', label: 'نجم واثب', category: 'loop', icon: '⭐', badge: 'حركة', accentColor: '#facc15' },
  { id: 'visual_explosion', label: 'انفجار بصري', category: 'out', icon: '💥', badge: 'انتقال', accentColor: '#fb7185' },
  { id: 'glowing_love', label: 'حب متألق', category: 'loop', icon: '💖', badge: 'توهج', accentColor: '#f43f5e' },
];

export const ANIMATION_PRESETS_BY_PHASE: Record<
  'in' | 'out' | 'loop',
  { id: string; label: string; cssClass: string }[]
> = {
  in: [
    { id: 'none', label: 'بدون', cssClass: '' },
    { id: 'fade_in', label: 'تلاشي للداخل', cssClass: 'animate-studio-fade' },
    { id: 'zoom_punch', label: 'تكبير سريع', cssClass: 'animate-studio-zoom' },
    { id: 'whip_enter', label: 'انزلاق خاطف', cssClass: 'animate-studio-whip' },
  ],
  out: [
    { id: 'none', label: 'بدون', cssClass: '' },
    { id: 'out_fade', label: 'تلاشي للخارج', cssClass: 'animate-out-fade' },
    { id: 'out_shrink', label: 'انكماش للخارج', cssClass: 'animate-out-shrink' },
  ],
  loop: [
    { id: 'none', label: 'بدون', cssClass: '' },
    { id: 'cinematic_orbit', label: 'نبض سينمائي', cssClass: 'animate-cinematic-zoom' },
    { id: 'drift_chase', label: 'اهتزاز الدريفت', cssClass: 'animate-drift-shake' },
    { id: 'fx_float', label: 'طفو مستمر', cssClass: 'animate-fx-float' },
  ],
};

export interface AdjustSettings {
  brightness: number;   // 60..160 (default 100)
  contrast: number;     // 60..170 (default 105)
  saturation: number;   // 0..200 (default 110)
  sharpness: number;    // 0..80 (default 10)
  clarity: number;      // 0..60 (default 0)
  shadows: number;      // 0..100 (default 20)
  temperature: number;  // -50..50 (default 0)
  hue: number;          // -180..180 (default 0)
  fade: number;         // 0..60 (default 0)
  vignette: number;     // 0..100 (default 0)
  grain: number;        // 0..100 (default 0)
}

export const DEFAULT_ADJUST_SETTINGS: AdjustSettings = {
  brightness: 100,
  contrast: 105,
  saturation: 110,
  sharpness: 10,
  clarity: 0,
  shadows: 20,
  temperature: 0,
  hue: 0,
  fade: 0,
  vignette: 0,
  grain: 0,
};

export const TEXT_BUBBLE_PRESETS: { id: 'none' | 'speech' | 'neon_box' | 'badge_vip' | 'racing'; label: string; preview: string }[] = [
  { id: 'none', label: 'بدون فقاعة', preview: 'عادي' },
  { id: 'speech', label: 'فقاعة حوار 💭', preview: 'حوار' },
  { id: 'neon_box', label: 'إطار نيون ⚡', preview: 'نيون' },
  { id: 'badge_vip', label: 'تاج VIP 👑', preview: 'ملكي' },
  { id: 'racing', label: 'علم سباق 🏁', preview: 'حلبة' },
];

export const SMART_ADJUST_PRESETS: {
  id: string;
  label: string;
  desc: string;
  settings: Partial<AdjustSettings>;
}[] = [
  {
    id: 'smart_vivid',
    label: 'تحسين تلقائي حيوي',
    desc: 'توازن مثالي للألوان والوضوح',
    settings: { brightness: 105, contrast: 114, saturation: 128, sharpness: 28, clarity: 24, shadows: 32 },
  },
  {
    id: 'smart_cinema',
    label: 'تباين سينمائي فخم',
    desc: 'ظلال عميقة مع إضاءة درامية',
    settings: { brightness: 98, contrast: 124, saturation: 108, sharpness: 22, clarity: 30, vignette: 35, fade: 8 },
  },
  {
    id: 'smart_night',
    label: 'إضاءة ليلية نقية',
    desc: 'رفع السطوع وتقليل حدة الظلام',
    settings: { brightness: 118, contrast: 112, saturation: 120, shadows: 58, temperature: -10, grain: 8 },
  },
  {
    id: 'smart_sunset',
    label: 'دفء الغروب الذهبي',
    desc: 'درجة حرارة دافئة وتوهج ذهبي',
    settings: { brightness: 104, contrast: 110, saturation: 132, temperature: 28, vignette: 18 },
  },
];
