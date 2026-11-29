import { useEffect, useState } from 'react';
import type { VideoPost } from '../types.ts';

export const BACKGROUND_PLAYBACK_STORAGE_KEY = 'sari_x_background_playback_v1';
export const PLAYBACK_PREF_UPDATED_EVENT = 'sari_x_playback_pref_updated';

export const SIGN_LANGUAGE_OVERLAY_STORAGE_KEY = 'sari_x_sign_language_overlay_v1';
export const SIGN_LANGUAGE_OVERLAY_UPDATED_EVENT = 'sari_x_sign_language_overlay_updated';

export const PERFORMANCE_HUD_STORAGE_KEY = 'sari_x_performance_hud_v1';
export const PERFORMANCE_HUD_UPDATED_EVENT = 'sari_x_performance_hud_updated';

export type VideoPlaybackQuality = 'auto' | '480p' | '720p' | '1080p';

export const VIDEO_QUALITY_STORAGE_KEY = 'sari_x_video_playback_quality_v1';
export const VIDEO_QUALITY_UPDATED_EVENT = 'sari_x_video_quality_updated';

export interface VideoQualityOptionMeta {
  value: VideoPlaybackQuality;
  label: string;
  titleAr: string;
  descriptionAr: string;
  estimatedUsageAr: string;
  badgeText: string;
}

export const VIDEO_QUALITY_OPTIONS: VideoQualityOptionMeta[] = [
  {
    value: 'auto',
    label: 'Auto',
    titleAr: 'Auto · تلقائي',
    descriptionAr: 'تتكيّف الدقة تلقائياً حسب سرعة الشبكة لتحقيق توازن بين السلاسة واستهلاك البيانات.',
    estimatedUsageAr: 'تكيّف تلقائي حسب الشبكة',
    badgeText: 'موصى به',
  },
  {
    value: '480p',
    label: '480p',
    titleAr: '480p · توفير البيانات',
    descriptionAr: 'دقة قياسية خفيفة تقلل استهلاك الإنترنت بشكل ملحوظ وتناسب الاتصال المحدود.',
    estimatedUsageAr: 'استهلاك منخفض · ~350 MB / ساعة',
    badgeText: 'أقل استهلاك',
  },
  {
    value: '720p',
    label: '720p',
    titleAr: '720p · HD متوازن',
    descriptionAr: 'جودة عالية واضحة لشاشات الهاتف مع استهلاك معتدل للباقة.',
    estimatedUsageAr: 'استهلاك متوسط · ~850 MB / ساعة',
    badgeText: 'متوازن',
  },
  {
    value: '1080p',
    label: '1080p',
    titleAr: '1080p · Full HD',
    descriptionAr: 'أعلى دقة ووضوح للتفاصيل المرئية على الشبكات السريعة أو Wi-Fi.',
    estimatedUsageAr: 'استهلاك مرتفع · ~1.8 GB / ساعة',
    badgeText: 'أعلى وضوح',
  },
];

function isValidVideoQuality(val: unknown): val is VideoPlaybackQuality {
  return val === 'auto' || val === '480p' || val === '720p' || val === '1080p';
}

export function formatVideoQualityLabel(quality: VideoPlaybackQuality): string {
  switch (quality) {
    case '480p':
      return '480p';
    case '720p':
      return '720p';
    case '1080p':
      return '1080p';
    case 'auto':
    default:
      return 'Auto';
  }
}

export function readVideoQualityPreference(): VideoPlaybackQuality {
  try {
    const raw = localStorage.getItem(VIDEO_QUALITY_STORAGE_KEY);
    return isValidVideoQuality(raw) ? raw : 'auto';
  } catch {
    return 'auto';
  }
}

export function setVideoQualityPreference(quality: VideoPlaybackQuality): void {
  const safeQuality: VideoPlaybackQuality = isValidVideoQuality(quality) ? quality : 'auto';
  try {
    localStorage.setItem(VIDEO_QUALITY_STORAGE_KEY, safeQuality);
  } catch {
    // Ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(VIDEO_QUALITY_UPDATED_EVENT, { detail: safeQuality })
    );
  }
}

export function useVideoQualityPreference(): VideoPlaybackQuality {
  const [quality, setQuality] = useState<VideoPlaybackQuality>(() =>
    readVideoQualityPreference()
  );

  useEffect(() => {
    const sync = () => {
      setQuality(readVideoQualityPreference());
    };
    window.addEventListener(VIDEO_QUALITY_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(VIDEO_QUALITY_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return quality;
}

export function readDataSaverFlagFromSettings(): boolean {
  try {
    const raw = localStorage.getItem('sari_x_settings_prefs_v1');
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed?.isDataSaverEnabled);
  } catch {
    return false;
  }
}

export function resolveEffectiveVideoQuality(
  preferred: VideoPlaybackQuality,
  dataSaverEnabled?: boolean
): '480p' | '720p' | '1080p' {
  if (preferred !== 'auto') {
    return preferred;
  }
  const isDataSaver = dataSaverEnabled ?? readDataSaverFlagFromSettings();
  if (isDataSaver) {
    return '480p';
  }
  if (typeof navigator !== 'undefined') {
    const navConn = (navigator as Navigator & {
      connection?: {
        saveData?: boolean;
        effectiveType?: string;
        downlink?: number;
      };
    }).connection;
    if (navConn?.saveData) {
      return '480p';
    }
    const effectiveType = navConn?.effectiveType;
    if (effectiveType === 'slow-2g' || effectiveType === '2g' || effectiveType === '3g') {
      return '480p';
    }
    if (typeof navConn?.downlink === 'number' && navConn.downlink >= 5) {
      return '1080p';
    }
  }
  return '720p';
}

export function getVideoPreloadStrategy(
  preferred: VideoPlaybackQuality,
  dataSaverEnabled?: boolean
): 'metadata' | 'auto' {
  const effective = resolveEffectiveVideoQuality(preferred, dataSaverEnabled);
  return effective === '480p' ? 'metadata' : 'auto';
}

/**
 * Default is strictly `false` (disabled) so audio & video stop immediately
 * upon leaving the viewing screen, switching tabs, or minimizing the app.
 */
export function readBackgroundPlaybackPreference(): boolean {
  try {
    return localStorage.getItem(BACKGROUND_PLAYBACK_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setBackgroundPlaybackPreference(enabled: boolean): void {
  try {
    localStorage.setItem(BACKGROUND_PLAYBACK_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(PLAYBACK_PREF_UPDATED_EVENT, { detail: enabled })
    );
  }
}

export function useBackgroundPlaybackPreference(): boolean {
  const [enabled, setEnabled] = useState<boolean>(() =>
    readBackgroundPlaybackPreference()
  );

  useEffect(() => {
    const sync = () => {
      setEnabled(readBackgroundPlaybackPreference());
    };
    window.addEventListener(PLAYBACK_PREF_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PLAYBACK_PREF_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return enabled;
}

/**
 * Immediately pauses every active HTML5 <video> and <audio> element in the document.
 */
export function pauseAllDomMediaElements(): void {
  if (typeof document === 'undefined') return;
  const mediaEls = document.querySelectorAll<HTMLMediaElement>('video, audio');
  mediaEls.forEach((el) => {
    try {
      if (!el.paused) {
        el.pause();
      }
    } catch {
      // Ignore media element pause error
    }
  });
}

export function readSignLanguageOverlayPreference(): boolean {
  try {
    return localStorage.getItem(SIGN_LANGUAGE_OVERLAY_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSignLanguageOverlayPreference(enabled: boolean): void {
  try {
    localStorage.setItem(SIGN_LANGUAGE_OVERLAY_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SIGN_LANGUAGE_OVERLAY_UPDATED_EVENT, { detail: enabled })
    );
  }
}

export function useSignLanguageOverlayPreference(): boolean {
  const [enabled, setEnabled] = useState<boolean>(() =>
    readSignLanguageOverlayPreference()
  );

  useEffect(() => {
    const sync = () => {
      setEnabled(readSignLanguageOverlayPreference());
    };
    window.addEventListener(SIGN_LANGUAGE_OVERLAY_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SIGN_LANGUAGE_OVERLAY_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return enabled;
}

const EDUCATIONAL_KEYWORDS = [
  'تعليم',
  'تعليمي',
  'تعليمية',
  'شرح',
  'درس',
  'دروس',
  'دورة',
  'أكاديمية',
  'معرفي',
  'العلوم_والتقنية',
  'الذكاء_الاصطناعي',
  'educational',
  'tutorial',
  'course',
  'lecture',
  'lesson',
];

export function isEducationalVideoPost(video: VideoPost): boolean {
  if (video.isEducational === false) return false;
  if (video.isEducational === true || Boolean(video.signLanguageVideoUrl)) return true;
  if (video.category === 'science_and_technology') return true;

  const searchable = [
    video.postTitle || '',
    video.caption || '',
    video.carSpecs?.topSpeed || '',
    ...(video.tags || []),
  ]
    .join(' ')
    .toLowerCase();

  return EDUCATIONAL_KEYWORDS.some((kw) => searchable.includes(kw.toLowerCase()));
}

export function readPerformanceHudPreference(): boolean {
  try {
    const raw = localStorage.getItem(PERFORMANCE_HUD_STORAGE_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function setPerformanceHudPreference(enabled: boolean): void {
  try {
    localStorage.setItem(PERFORMANCE_HUD_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(PERFORMANCE_HUD_UPDATED_EVENT, { detail: enabled })
    );
  }
}

export function usePerformanceHudPreference(): boolean {
  const [enabled, setEnabled] = useState<boolean>(() =>
    readPerformanceHudPreference()
  );

  useEffect(() => {
    const sync = () => {
      setEnabled(readPerformanceHudPreference());
    };
    window.addEventListener(PERFORMANCE_HUD_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PERFORMANCE_HUD_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return enabled;
}

