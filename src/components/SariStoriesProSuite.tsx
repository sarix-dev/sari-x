import React, { useEffect, useMemo, useRef, useState } from 'react';
import { VideoPost } from '../types.ts';
import { isVideoMediaUrl } from '../services/waveformService.ts';
import {
  pauseAllDomMediaElements,
  readBackgroundPlaybackPreference,
} from '../utils/playbackPreferences.ts';

export type StoryMediaKind = 'image' | 'video' | 'text' | 'post';
export type ImageCropPreset = 'full' | 'square' | 'cinema';
export type StoryColorFilter =
  | 'none'
  | 'vivid'
  | 'noir'
  | 'warm_gold'
  | 'cyber_cool'
  | 'vintage';
export type AudioEffectPreset =
  | 'none'
  | 'deep_bass'
  | 'high_clear'
  | 'echo_studio'
  | 'fast_vibe';

export interface StoryReplyItem {
  id: string;
  sender: string;
  text: string;
  time: string;
}

export interface SariStoryRecord {
  id: string;
  author: string;
  badge: string;
  timeLabel: string;
  kind: StoryMediaKind;
  mediaUrl?: string;
  caption: string;
  postTitle?: string;
  // خصائص التعديل البصري والفلترة
  cropPreset: ImageCropPreset;
  zoomScale: number;
  brightness: number;
  contrast: number;
  saturation: number;
  colorFilter: StoryColorFilter;
  // خصائص الصوت والدمج وكتم الصوت الأصلي
  muteOriginalAudio: boolean;
  originalAudioVolume: number;
  mixAudioEnabled: boolean;
  audioName?: string;
  audioUrl?: string;
  audioEffect: AudioEffectPreset;
  audioVolume: number;
  durationSec: number;
  // الحفظ والتفاعل والردود والمدة والتثبيت والمشاهدات
  savedToDevice: boolean;
  likes: number;
  isLiked: boolean;
  replies: StoryReplyItem[];
  createdAt: number;
  isPinned?: boolean;
  isArchived?: boolean;
  viewsCount: number;
  linkedOfferTag?: string;
  linkedOfferTitle?: string;
  linkedOfferPrice?: string;
}

export const STORIES_VAULT_KEY = 'sari_x_stories_pro_vault_v2';
export const STORIES_PRO_UPDATED_EVENT = 'sari_x_stories_pro_updated';
export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

const INITIAL_NOW = Date.now();

const INITIAL_STORIES: SariStoryRecord[] = [
  {
    id: 'STY-CAR-01',
    author: 'ساري العتيبي',
    badge: 'استوديو ساري X',
    timeLabel: 'منذ ساعتين',
    kind: 'image',
    mediaUrl: '/src/assets/images/clean_media_studio_1795292281651.jpg',
    caption: 'تجهيز استوديو التصوير والمونتاج لإنتاج محتوى بدقة 4K على ساري X ✨',
    cropPreset: 'full',
    zoomScale: 1,
    brightness: 105,
    contrast: 110,
    saturation: 110,
    colorFilter: 'vivid',
    muteOriginalAudio: false,
    originalAudioVolume: 100,
    mixAudioEnabled: true,
    audioEffect: 'deep_bass',
    audioVolume: 85,
    durationSec: 8,
    savedToDevice: false,
    likes: 24,
    isLiked: false,
    createdAt: INITIAL_NOW - 2 * 60 * 60 * 1000,
    isPinned: false,
    isArchived: false,
    viewsCount: 148,
    replies: [
      {
        id: 'REP-1',
        sender: 'أبو ليث',
        text: 'أداء جبار وثبات واضح على المسار!',
        time: 'الآن',
      },
    ],
  },
];

const OFFER_TAG_PRESETS = [
  'بدون ربط',
  'عرض حصري',
  'خصم متجر',
  'منتج مميز',
  'خدمة سريعة',
];

const FALLBACK_POSTS = [
  {
    id: 'POST-DXB-1',
    title: 'تغطية خاصة: أحدث عروض الأداء والتقنية الحديثة',
    caption: 'لقطات مختارة من أحدث التجارب على منصة ساري X ⚡',
  },
  {
    id: 'POST-TECH-2',
    title: 'دوائر الطاقة والاختبارات الميدانية',
    caption: 'مشاركة سريعة من قسم العلوم والتقنية على ساري X 🔧',
  },
  {
    id: 'POST-GEN-3',
    title: 'عروض المتاجر والشركاء المفتوحة',
    caption: 'أحدث العروض الحصرية داخل منظومة ساري X ✨',
  },
];

const COLOR_FILTERS: Array<{ id: StoryColorFilter; label: string; extraCss: string }> = [
  { id: 'none', label: 'أصلي', extraCss: '' },
  { id: 'vivid', label: 'حيوي', extraCss: 'saturate(1.25) contrast(1.06)' },
  { id: 'noir', label: 'أبيض وأسود', extraCss: 'grayscale(1) contrast(1.15)' },
  { id: 'warm_gold', label: 'ذهبي دافئ', extraCss: 'sepia(0.32) saturate(1.2)' },
  { id: 'cyber_cool', label: 'تبريد تقني', extraCss: 'hue-rotate(175deg) saturate(1.1)' },
  { id: 'vintage', label: 'سينمائي', extraCss: 'sepia(0.22) contrast(0.95) brightness(0.96)' },
];

function buildStoryCssFilter(
  brightness: number,
  contrast: number,
  saturation: number,
  colorFilter: StoryColorFilter
): string {
  const preset = COLOR_FILTERS.find((f) => f.id === colorFilter)?.extraCss || '';
  return `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) ${preset}`.trim();
}

export function isStoryExpired(story: SariStoryRecord, now = Date.now()): boolean {
  return !story.isPinned && now - story.createdAt >= STORY_TTL_MS;
}

export function isStoryActive(story: SariStoryRecord, now = Date.now()): boolean {
  if (story.isPinned) return true;
  if (story.isArchived) return false;
  return now - story.createdAt < STORY_TTL_MS;
}

export function formatStoryTimeIndicator(story: SariStoryRecord, now = Date.now()): string {
  if (story.isPinned) {
    return 'مثبّتة • تبقى ظاهرة دائماً';
  }
  if (story.isArchived || isStoryExpired(story, now)) {
    return 'مؤرشفة • انتهت مدة الـ 24 ساعة';
  }
  const elapsedMs = Math.max(0, now - story.createdAt);
  const remMs = Math.max(0, STORY_TTL_MS - elapsedMs);
  const elapsedHours = Math.floor(elapsedMs / (60 * 60 * 1000));
  const elapsedMins = Math.floor(elapsedMs / (60 * 1000));
  const remHours = Math.floor(remMs / (60 * 60 * 1000));
  const remMins = Math.max(1, Math.floor((remMs % (60 * 60 * 1000)) / (60 * 1000)));

  const elapsedPart =
    elapsedHours >= 1
      ? `منذ ${elapsedHours} س`
      : elapsedMins >= 1
      ? `منذ ${elapsedMins} د`
      : 'الآن';
  const remPart = remHours >= 1 ? `متبقي ${remHours} س` : `متبقي ${remMins} د`;
  return `${elapsedPart} · ${remPart}`;
}

function normalizeStoryRecord(raw: Partial<SariStoryRecord>): SariStoryRecord {
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
      ? raw.createdAt
      : raw.id === 'STY-CAR-01'
      ? Date.now() - 2 * 60 * 60 * 1000
      : Date.now();
  return {
    id: raw.id || `STY-${Date.now().toString().slice(-6)}`,
    author: raw.author || 'ساري العتيبي',
    badge: raw.badge || 'ساري X',
    timeLabel: raw.timeLabel || 'الآن',
    kind: raw.kind || 'image',
    mediaUrl: raw.mediaUrl,
    caption: raw.caption || '',
    postTitle: raw.postTitle,
    cropPreset: raw.cropPreset || 'full',
    zoomScale: typeof raw.zoomScale === 'number' ? raw.zoomScale : 1,
    brightness: typeof raw.brightness === 'number' ? raw.brightness : 100,
    contrast: typeof raw.contrast === 'number' ? raw.contrast : 100,
    saturation: typeof raw.saturation === 'number' ? raw.saturation : 100,
    colorFilter: raw.colorFilter || 'none',
    muteOriginalAudio: Boolean(raw.muteOriginalAudio),
    originalAudioVolume:
      typeof raw.originalAudioVolume === 'number' ? raw.originalAudioVolume : 100,
    mixAudioEnabled: raw.mixAudioEnabled !== undefined ? raw.mixAudioEnabled : true,
    audioName: raw.audioName,
    audioUrl: raw.audioUrl,
    audioEffect: raw.audioEffect || 'none',
    audioVolume: typeof raw.audioVolume === 'number' ? raw.audioVolume : 80,
    durationSec: typeof raw.durationSec === 'number' ? raw.durationSec : 8,
    savedToDevice: Boolean(raw.savedToDevice),
    likes: typeof raw.likes === 'number' ? raw.likes : 0,
    isLiked: Boolean(raw.isLiked),
    replies: Array.isArray(raw.replies) ? raw.replies : [],
    createdAt,
    isPinned: Boolean(raw.isPinned),
    isArchived: Boolean(raw.isArchived),
    viewsCount: typeof raw.viewsCount === 'number' ? raw.viewsCount : 1,
    linkedOfferTag: raw.linkedOfferTag,
    linkedOfferTitle: raw.linkedOfferTitle,
    linkedOfferPrice: raw.linkedOfferPrice,
  };
}

function readAllStoredProStories(): SariStoryRecord[] {
  try {
    const raw =
      localStorage.getItem(STORIES_VAULT_KEY) ||
      localStorage.getItem('sari_x_stories_pro_vault_v1');
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => normalizeStoryRecord(item));
      }
    }
  } catch {
    // Ignore storage read error
  }
  return INITIAL_STORIES;
}

export function readStoredProStories(): SariStoryRecord[] {
  const now = Date.now();
  const all = readAllStoredProStories();
  return all
    .filter((st) => isStoryActive(st, now))
    .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)));
}

function getAudioEffectLabel(effect: AudioEffectPreset): string {
  switch (effect) {
    case 'deep_bass':
      return 'تضخيم عميق (Deep Bass)';
    case 'high_clear':
      return 'نقاء صوتي عالٍ (Vocal Boost)';
    case 'echo_studio':
      return 'صدى استوديو (Studio Echo)';
    case 'fast_vibe':
      return 'إيقاع سريع (Fast Vibe)';
    default:
      return 'الصوت الأصلي';
  }
}

function compressImageFileToDataUrl(file: File, maxDim = 1080): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        resolve(URL.createObjectURL(file));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(result);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch {
          resolve(result);
        }
      };
      img.onerror = () => resolve(result);
      img.src = result;
    };
    reader.onerror = () => resolve(URL.createObjectURL(file));
    reader.readAsDataURL(file);
  });
}

interface SariStoriesProSuiteProps {
  availablePosts?: VideoPost[];
  authorName?: string;
  initialEditorMode?: 'closed' | 'create' | 'edit';
  initialStoryId?: string | null;
  onNotify?: (msg: string) => void;
}

export const SariStoriesProSuite: React.FC<SariStoriesProSuiteProps> = ({
  availablePosts,
  authorName = 'ساري العتيبي',
  initialEditorMode = 'closed',
  initialStoryId = null,
  onNotify,
}) => {
  const [stories, setStories] = useState<SariStoryRecord[]>(() => readAllStoredProStories());
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const [storyFilter, setStoryFilter] = useState<'all' | 'pinned' | 'archive'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const viewedStoryIdsRef = useRef<Set<string>>(new Set());

  const postOptions = useMemo(() => {
    if (availablePosts && availablePosts.length > 0) {
      return availablePosts.slice(0, 12).map((p) => ({
        id: p.id,
        title: p.postTitle || p.carSpecs?.model || p.caption.slice(0, 44) || 'منشور ساري X',
        caption: p.caption,
        mediaUrl: p.mediaUrl,
        mediaType: p.mediaType,
      }));
    }
    return FALLBACK_POSTS.map((p) => ({
      ...p,
      mediaUrl: undefined as string | undefined,
      mediaType: undefined as 'image' | 'video' | undefined,
    }));
  }, [availablePosts]);

  const [activeIndex, setActiveIndex] = useState<number>(() => {
    if (initialStoryId) {
      const activeList = readAllStoredProStories()
        .filter((s) => isStoryActive(s, Date.now()))
        .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)));
      const idx = activeList.findIndex((s) => s.id === initialStoryId);
      if (idx >= 0) return idx;
    }
    return 0;
  });
  const [progress, setProgress] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(initialEditorMode !== 'closed');
  const [manualPauseNotice, setManualPauseNotice] = useState<boolean>(false);

  // نافذة الإنشاء والتعديل وتبويب الأدوات
  const [editorMode, setEditorMode] = useState<'closed' | 'create' | 'edit'>(initialEditorMode);
  const [editingStoryId, setEditingStoryId] = useState<string | null>(null);
  const [editorToolTab, setEditorToolTab] = useState<'adjust' | 'filters' | 'audio'>('adjust');

  // مراجع مباشرة لأزرار اختيار الملفات من المعرض والصوت ومشغلات المعاينة/العرض
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const viewerVideoRef = useRef<HTMLVideoElement | null>(null);
  const viewerAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // حقول القصة
  const [kind, setKind] = useState<StoryMediaKind>('image');
  const [mediaUrl, setMediaUrl] = useState<string>('');
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [caption, setCaption] = useState<string>('');
  const [postTitle, setPostTitle] = useState<string>(
    () => postOptions[0]?.title || FALLBACK_POSTS[0].title
  );
  const [cropPreset, setCropPreset] = useState<ImageCropPreset>('full');
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(100);
  const [saturation, setSaturation] = useState<number>(100);
  const [colorFilter, setColorFilter] = useState<StoryColorFilter>('none');

  // حقول الصوت والدمج وكتم الصوت الأصلي
  const [muteOriginalAudio, setMuteOriginalAudio] = useState<boolean>(false);
  const [originalAudioVolume, setOriginalAudioVolume] = useState<number>(100);
  const [mixAudioEnabled, setMixAudioEnabled] = useState<boolean>(true);
  const [audioName, setAudioName] = useState<string>('');
  const [audioUrl, setAudioUrl] = useState<string>('');
  const [audioEffect, setAudioEffect] = useState<AudioEffectPreset>('none');
  const [audioVolume, setAudioVolume] = useState<number>(80);
  const [durationSec, setDurationSec] = useState<number>(8);
  const [previewAudioPlaying, setPreviewAudioPlaying] = useState<boolean>(false);
  const [linkedOfferTag, setLinkedOfferTag] = useState<string>('بدون ربط');
  const [linkedOfferTitle, setLinkedOfferTitle] = useState<string>('');
  const [linkedOfferPrice, setLinkedOfferPrice] = useState<string>('');
  const [pinOnPublish, setPinOnPublish] = useState<boolean>(false);

  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [showSavedOnly, setShowSavedOnly] = useState<boolean>(false);
  const [previewProgress, setPreviewProgress] = useState<number>(0);
  const [justSavedMap, setJustSavedMap] = useState<Record<string, boolean>>({});
  const [savedSuccessPulseId, setSavedSuccessPulseId] = useState<string | null>(null);

  // صندوق الرد السريع على القصة
  const [replyBoxOpen, setReplyBoxOpen] = useState<boolean>(false);
  const [replyText, setReplyText] = useState<string>('');

  // حفظ آمن في التخزين المحلي دون انهيار إذا كان الفيديو كبيراً
  useEffect(() => {
    try {
      const serializable = stories.map((s) => ({
        ...s,
        // روابط blob مؤقتة للجلسة فقط لكن نبقي القصة في الذاكرة
        mediaUrl: s.mediaUrl,
        audioUrl: s.audioUrl,
      }));
      localStorage.setItem(STORIES_VAULT_KEY, JSON.stringify(serializable));
      const savedList = serializable.filter((s) => s.savedToDevice);
      localStorage.setItem('sari_x_saved_stories_local_v1', JSON.stringify(savedList));
      window.dispatchEvent(new Event(STORIES_PRO_UPDATED_EVENT));
    } catch {
      // في حال امتلاء المساحة بسبب ملفات كبيرة، نحفظ بدون الوسائط الكبيرة لعدم فقدان السجل
      try {
        const compact = stories.map((s) => ({
          ...s,
          mediaUrl: s.mediaUrl && s.mediaUrl.length < 300000 ? s.mediaUrl : undefined,
          audioUrl: s.audioUrl && s.audioUrl.length < 200000 ? s.audioUrl : undefined,
        }));
        localStorage.setItem(STORIES_VAULT_KEY, JSON.stringify(compact));
        const savedList = compact.filter((s) => s.savedToDevice);
        localStorage.setItem('sari_x_saved_stories_local_v1', JSON.stringify(savedList));
        window.dispatchEvent(new Event(STORIES_PRO_UPDATED_EVENT));
      } catch {
        // Ignore storage overflow
      }
    }
  }, [stories]);

  // تحديث الساعة الحية كل 30 ثانية ونقل القصص المنتهية بعد 24 ساعة للأرشيف تلقائياً
  useEffect(() => {
    const ticker = window.setInterval(() => {
      setNowTs(Date.now());
    }, 30000);
    return () => window.clearInterval(ticker);
  }, []);

  useEffect(() => {
    const hasNewlyExpired = stories.some(
      (s) => !s.isPinned && !s.isArchived && nowTs - s.createdAt >= STORY_TTL_MS
    );
    if (hasNewlyExpired) {
      setStories((prev) =>
        prev.map((s) =>
          !s.isPinned && !s.isArchived && nowTs - s.createdAt >= STORY_TTL_MS
            ? { ...s, isArchived: true }
            : s
        )
      );
    }
  }, [stories, nowTs]);

  const activeStories = useMemo(() => {
    return stories
      .filter((s) => isStoryActive(s, nowTs))
      .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)));
  }, [stories, nowTs]);

  const pinnedStories = useMemo(
    () => activeStories.filter((s) => Boolean(s.isPinned)),
    [activeStories]
  );

  const archivedStories = useMemo(
    () => stories.filter((s) => !isStoryActive(s, nowTs)),
    [stories, nowTs]
  );

  const visibleStories = useMemo(() => {
    let base = activeStories;
    if (storyFilter === 'pinned') {
      base = pinnedStories;
    }
    if (showSavedOnly) {
      const saved = base.filter((s) => s.savedToDevice);
      return saved;
    }
    return base;
  }, [activeStories, pinnedStories, storyFilter, showSavedOnly]);

  const currentStory = useMemo(() => {
    if (storyFilter === 'archive') return null;
    if (visibleStories.length === 0) return null;
    const safeIdx = Math.min(Math.max(activeIndex, 0), visibleStories.length - 1);
    return visibleStories[safeIdx];
  }, [visibleStories, activeIndex, storyFilter]);

  // احتساب المشاهدة تلقائياً مرة واحدة لكل قصة عند عرضها
  useEffect(() => {
    if (editorMode !== 'closed' || storyFilter === 'archive' || !currentStory) return;
    if (viewedStoryIdsRef.current.has(currentStory.id)) return;
    viewedStoryIdsRef.current.add(currentStory.id);
    const targetId = currentStory.id;
    setStories((prev) =>
      prev.map((s) =>
        s.id === targetId ? { ...s, viewsCount: (s.viewsCount || 0) + 1 } : s
      )
    );
  }, [currentStory?.id, editorMode, storyFilter]);

  // مؤقت تقدم القصة مع دعم الإيقاف المؤقت واليدوي والتأكيد
  useEffect(() => {
    if (!currentStory || editorMode !== 'closed' || replyBoxOpen || isPaused || Boolean(confirmDeleteId)) {
      return;
    }

    const totalMs = Math.max(4, currentStory.durationSec) * 1000;
    const tickMs = 100;
    const step = (tickMs / totalMs) * 100;

    const timer = window.setInterval(() => {
      setProgress((prev) => Math.min(100, prev + step));
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [currentStory, editorMode, replyBoxOpen, isPaused, confirmDeleteId]);

  useEffect(() => {
    if (progress >= 100 && visibleStories.length > 0) {
      setProgress(0);
      setActiveIndex((idx) => (idx + 1) % visibleStories.length);
    }
  }, [progress, visibleStories.length]);

  // مؤقت معاينة القصة في المحرر لإظهار نبض زر "نشر وحفظ القصة" عند اقتراب القصة من الانتهاء
  useEffect(() => {
    const hasPreviewContent =
      editorMode !== 'closed' &&
      (kind === 'post' ||
        (kind === 'text' && caption.trim().length > 0) ||
        ((kind === 'image' || kind === 'video') && Boolean(mediaUrl)));

    if (!hasPreviewContent) {
      setPreviewProgress(0);
      return;
    }

    const totalMs = Math.max(4, durationSec) * 1000;
    const tickMs = 100;
    const step = (tickMs / totalMs) * 100;

    const timer = window.setInterval(() => {
      setPreviewProgress((prev) => (prev + step >= 100 ? 0 : prev + step));
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [editorMode, kind, mediaUrl, caption, durationSec]);

  // مزامنة تشغيل وإيقاف ومستوى صوت الفيديو والصوت المدمج في العارض
  useEffect(() => {
    if (editorMode !== 'closed' || !currentStory) return;

    const vEl = viewerVideoRef.current;
    if (vEl) {
      vEl.muted = currentStory.muteOriginalAudio;
      vEl.volume = currentStory.muteOriginalAudio
        ? 0
        : Math.min(1, Math.max(0, currentStory.originalAudioVolume / 100));
      if (isPaused) {
        vEl.pause();
      } else {
        vEl.play().catch(() => {});
      }
    }

    const aEl = viewerAudioRef.current;
    if (aEl) {
      aEl.volume = Math.min(1, Math.max(0, currentStory.audioVolume / 100));
      aEl.playbackRate = currentStory.audioEffect === 'fast_vibe' ? 1.2 : 1.0;
      if (isPaused || !currentStory.mixAudioEnabled) {
        aEl.pause();
      } else {
        aEl.play().catch(() => {});
      }
    }
  }, [currentStory, editorMode, isPaused]);

  // إيقاف فيديو وصوت القصص فوراً عند تصغير التطبيق أو إخفاء التبويب (ما لم يُفعّل التشغيل في الخلفية)
  useEffect(() => {
    const handleVisibilityOrExit = () => {
      if (readBackgroundPlaybackPreference()) return;
      if (document.visibilityState !== 'visible') {
        setIsPaused(true);
        setPreviewAudioPlaying(false);
        viewerVideoRef.current?.pause();
        viewerAudioRef.current?.pause();
        previewVideoRef.current?.pause();
        previewAudioRef.current?.pause();
        pauseAllDomMediaElements();
      }
    };
    const handlePageHide = () => {
      if (readBackgroundPlaybackPreference()) return;
      setIsPaused(true);
      setPreviewAudioPlaying(false);
      viewerVideoRef.current?.pause();
      viewerAudioRef.current?.pause();
      previewVideoRef.current?.pause();
      previewAudioRef.current?.pause();
      pauseAllDomMediaElements();
    };
    document.addEventListener('visibilitychange', handleVisibilityOrExit);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('blur', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrExit);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('blur', handlePageHide);
    };
  }, []);

  // مزامنة الصوت المدمج والفيديو في المعاينة الفورية قبل النشر
  useEffect(() => {
    if (editorMode === 'closed') return;
    const pv = previewVideoRef.current;
    if (pv) {
      pv.muted = muteOriginalAudio;
      pv.volume = muteOriginalAudio
        ? 0
        : Math.min(1, Math.max(0, originalAudioVolume / 100));
    }
    const pa = previewAudioRef.current;
    if (pa) {
      pa.volume = Math.min(1, Math.max(0, audioVolume / 100));
      pa.playbackRate = audioEffect === 'fast_vibe' ? 1.2 : 1.0;
    }
  }, [
    editorMode,
    muteOriginalAudio,
    originalAudioVolume,
    audioVolume,
    audioEffect,
  ]);

  const notifyUser = (msg: string) => {
    setErrorBanner(null);
    setStatusBanner(msg);
    onNotify?.(msg);
  };

  const resetFormFields = () => {
    setKind('image');
    setMediaUrl('');
    setSelectedFileName('');
    setCaption('');
    setPostTitle(postOptions[0]?.title || FALLBACK_POSTS[0].title);
    setCropPreset('full');
    setZoomScale(1);
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setColorFilter('none');
    setMuteOriginalAudio(false);
    setOriginalAudioVolume(100);
    setMixAudioEnabled(true);
    setAudioName('');
    setAudioUrl('');
    setAudioEffect('none');
    setAudioVolume(80);
    setDurationSec(8);
    setLinkedOfferTag('بدون ربط');
    setLinkedOfferTitle('');
    setLinkedOfferPrice('');
    setPinOnPublish(false);
    setEditingStoryId(null);
    setConfirmDeleteId(null);
    setEditorToolTab('adjust');
    setPreviewAudioPlaying(false);
    setErrorBanner(null);
  };

  const openCreateModal = () => {
    resetFormFields();
    setStatusBanner(null);
    setIsPaused(true);
    setEditorMode('create');
  };

  const openEditCurrentStory = () => {
    if (!currentStory) return;
    setEditingStoryId(currentStory.id);
    setKind(currentStory.kind);
    setMediaUrl(currentStory.mediaUrl || '');
    setSelectedFileName(currentStory.mediaUrl ? 'ملف حالي محفوظ' : '');
    setCaption(currentStory.caption);
    setPostTitle(currentStory.postTitle || postOptions[0]?.title || FALLBACK_POSTS[0].title);
    setCropPreset(currentStory.cropPreset);
    setZoomScale(currentStory.zoomScale);
    setBrightness(currentStory.brightness);
    setContrast(currentStory.contrast);
    setSaturation(currentStory.saturation);
    setColorFilter(currentStory.colorFilter);
    setMuteOriginalAudio(currentStory.muteOriginalAudio);
    setOriginalAudioVolume(currentStory.originalAudioVolume);
    setMixAudioEnabled(currentStory.mixAudioEnabled);
    setAudioName(currentStory.audioName || '');
    setAudioUrl(currentStory.audioUrl || '');
    setAudioEffect(currentStory.audioEffect);
    setAudioVolume(currentStory.audioVolume);
    setDurationSec(currentStory.durationSec);
    setLinkedOfferTag(currentStory.linkedOfferTag || 'بدون ربط');
    setLinkedOfferTitle(currentStory.linkedOfferTitle || '');
    setLinkedOfferPrice(currentStory.linkedOfferPrice || '');
    setPinOnPublish(Boolean(currentStory.isPinned));
    setConfirmDeleteId(null);
    setEditorToolTab('adjust');
    setStatusBanner(null);
    setErrorBanner(null);
    setIsPaused(true);
    setEditorMode('edit');
  };

  const handleMediaFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    targetKind: 'image' | 'video'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorBanner(null);
    setKind(targetKind);
    setSelectedFileName(file.name);

    if (targetKind === 'image') {
      const compressedDataUrl = await compressImageFileToDataUrl(file);
      setMediaUrl(compressedDataUrl);
    } else {
      const videoBlobUrl = URL.createObjectURL(file);
      setMediaUrl(videoBlobUrl);
    }

    e.target.value = '';
    notifyUser(
      `تم عرض ${targetKind === 'image' ? 'الصورة' : 'الفيديو'} في الواجهة — عدّل ثم اضغط نشر ✓`
    );
  };

  const handleAudioFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioName(file.name);
    setMixAudioEnabled(true);

    if (file.size <= 1.2 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setAudioUrl(reader.result);
        } else {
          setAudioUrl(URL.createObjectURL(file));
        }
      };
      reader.readAsDataURL(file);
    } else {
      setAudioUrl(URL.createObjectURL(file));
    }
    e.target.value = '';
    notifyUser(`تم إرفاق صوت من الجهاز ودمجه مع القصة: ${file.name}`);
  };

  const togglePreviewAudioMix = () => {
    const pa = previewAudioRef.current;
    const pv = previewVideoRef.current;
    if (previewAudioPlaying) {
      pa?.pause();
      pv?.pause();
      setPreviewAudioPlaying(false);
    } else {
      if (pv) {
        pv.muted = muteOriginalAudio;
        pv.volume = muteOriginalAudio ? 0 : originalAudioVolume / 100;
        pv.play().catch(() => {});
      }
      if (pa && mixAudioEnabled && audioUrl) {
        pa.volume = audioVolume / 100;
        pa.playbackRate = audioEffect === 'fast_vibe' ? 1.2 : 1.0;
        pa.play().catch(() => {});
      }
      setPreviewAudioPlaying(true);
    }
  };

  // إصلاح زر النشر بحيث يتحقق بوضوح وينشر فوراً للواجهة والشريط
  const handleSaveStory = (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorBanner(null);

    const matchedPost = postOptions.find((p) => p.title === postTitle);

    if ((kind === 'image' || kind === 'video') && !mediaUrl) {
      setErrorBanner(
        kind === 'image'
          ? 'اختر صورة من المعرض أولاً لتظهر في الواجهة قبل النشر.'
          : 'اختر فيديو من المعرض أولاً ليظهر في الواجهة قبل النشر.'
      );
      return;
    }

    if (kind === 'text' && !caption.trim()) {
      setErrorBanner('اكتب نص القصة أولاً قبل النشر.');
      return;
    }

    const finalCaption =
      caption.trim() ||
      (kind === 'post'
        ? matchedPost?.caption || `مشاركة منشور: ${postTitle}`
        : 'لحظة جديدة على منصة ساري X');

    const resolvedMediaUrl =
      kind === 'image' || kind === 'video'
        ? mediaUrl
        : kind === 'post'
        ? matchedPost?.mediaUrl
        : undefined;

    const cleanOfferTag =
      linkedOfferTag && linkedOfferTag !== 'بدون ربط' ? linkedOfferTag : undefined;
    const cleanOfferTitle = linkedOfferTitle.trim() || undefined;
    const cleanOfferPrice = linkedOfferPrice.trim() || undefined;

    if (editorMode === 'edit' && editingStoryId) {
      setStories((prev) =>
        prev.map((item) =>
          item.id === editingStoryId
            ? {
                ...item,
                kind,
                mediaUrl:
                  kind === 'image' || kind === 'video'
                    ? mediaUrl || item.mediaUrl
                    : kind === 'post'
                    ? matchedPost?.mediaUrl || item.mediaUrl
                    : undefined,
                caption: finalCaption,
                postTitle: kind === 'post' ? postTitle : undefined,
                cropPreset,
                zoomScale,
                brightness,
                contrast,
                saturation,
                colorFilter,
                muteOriginalAudio,
                originalAudioVolume,
                mixAudioEnabled,
                audioName: audioName || undefined,
                audioUrl: audioUrl || undefined,
                audioEffect,
                audioVolume,
                durationSec,
                timeLabel: 'معدّلة الآن',
                isPinned: pinOnPublish,
                linkedOfferTag: cleanOfferTag,
                linkedOfferTitle: cleanOfferTitle,
                linkedOfferPrice: cleanOfferPrice,
              }
            : item
        )
      );
      setPreviewAudioPlaying(false);
      setEditorMode('closed');
      setIsPaused(false);
      setManualPauseNotice(false);
      notifyUser('تم حفظ تعديلات القصة ونشرها بنجاح ✓');
      return;
    }

    const nowCreated = Date.now();
    const created: SariStoryRecord = {
      id: `STY-${nowCreated.toString().slice(-6)}`,
      author: authorName || 'ساري العتيبي',
      badge: kind === 'post' ? 'مشاركة منشور' : kind === 'video' ? 'فيديو ساري X' : 'ساري X',
      timeLabel: 'الآن',
      kind,
      mediaUrl: resolvedMediaUrl,
      caption: finalCaption,
      postTitle: kind === 'post' ? postTitle : undefined,
      cropPreset,
      zoomScale,
      brightness,
      contrast,
      saturation,
      colorFilter,
      muteOriginalAudio,
      originalAudioVolume,
      mixAudioEnabled,
      audioName: audioName || undefined,
      audioUrl: audioUrl || undefined,
      audioEffect,
      audioVolume,
      durationSec,
      savedToDevice: false,
      likes: 0,
      isLiked: false,
      replies: [],
      createdAt: nowCreated,
      isPinned: pinOnPublish,
      isArchived: false,
      viewsCount: 1,
      linkedOfferTag: cleanOfferTag,
      linkedOfferTitle: cleanOfferTitle,
      linkedOfferPrice: cleanOfferPrice,
    };

    setShowSavedOnly(false);
    setStoryFilter('all');
    setStories((prev) => [created, ...prev]);
    setActiveIndex(0);
    setProgress(0);
    setPreviewAudioPlaying(false);
    setEditorMode('closed');
    setIsPaused(false);
    setManualPauseNotice(false);
    notifyUser(
      pinOnPublish
        ? 'تم نشر القصة وتثبيتها في لحظاتك المميزة ✨'
        : 'تم نشر القصة لمدة 24 ساعة في لحظاتك المميزة ✨'
    );
  };

  // الضغط وسط القصة لإيقاف القصة مؤقتاً أو استئنافها
  const handleCenterTapTogglePause = () => {
    setIsPaused((prev) => {
      const next = !prev;
      setManualPauseNotice(next);
      return next;
    });
  };

  // إصلاح زر حفظ القصة: تغيير الحالة بصرياً وفورياً للحفظ المحلي + تنزيل الملف إن وجد
  const handleSaveCurrentStory = async () => {
    if (!currentStory) return;

    const targetId = currentStory.id;

    // 1) تحديث الحالة البصرية والتخزين المحلي فوراً قبل أي معالجة غير متزامنة
    setJustSavedMap((prev) => ({ ...prev, [targetId]: true }));
    setSavedSuccessPulseId(targetId);
    window.setTimeout(() => {
      setSavedSuccessPulseId((curr) => (curr === targetId ? null : curr));
    }, 900);

    setStories((prev) =>
      prev.map((s) =>
        s.id === targetId ? { ...s, savedToDevice: true } : s
      )
    );

    notifyUser('تم حفظ القصة محلياً بنجاح ✓');

    const storyIsVideo =
      Boolean(currentStory.mediaUrl) &&
      (currentStory.kind === 'video' || isVideoMediaUrl(currentStory.mediaUrl));

    if (currentStory.mediaUrl && !storyIsVideo) {
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        const dataUrl: string = await new Promise((resolve) => {
          img.onload = () => {
            try {
              const canvas = document.createElement('canvas');
              canvas.width = img.naturalWidth || 720;
              canvas.height = img.naturalHeight || 960;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.filter = buildStoryCssFilter(
                  currentStory.brightness,
                  currentStory.contrast,
                  currentStory.saturation,
                  currentStory.colorFilter
                );
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', 0.9));
                return;
              }
            } catch {
              // fallback below
            }
            resolve(currentStory.mediaUrl || '');
          };
          img.onerror = () => resolve(currentStory.mediaUrl || '');
          img.src = currentStory.mediaUrl || '';
        });

        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = `${currentStory.id}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } catch {
        // Already marked savedToDevice: true
      }
    } else if (currentStory.mediaUrl && storyIsVideo) {
      try {
        const link = document.createElement('a');
        link.href = currentStory.mediaUrl;
        link.download = `${currentStory.id}.mp4`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } catch {
        // Already marked savedToDevice: true
      }
    } else {
      // تصدير بطاقة نصية/منشور كصورة PNG عند الحفظ
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 720;
        canvas.height = 960;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#09090b';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = '#f59e0b';
          ctx.font = 'bold 34px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(currentStory.badge || 'ساري X', 360, 140);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 30px sans-serif';
          ctx.fillText(currentStory.caption.slice(0, 60), 360, 480);
          const link = document.createElement('a');
          link.href = canvas.toDataURL('image/png');
          link.download = `${currentStory.id}.png`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }
      } catch {
        // Already marked savedToDevice: true
      }
    }
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStory || !replyText.trim()) return;

    const entry: StoryReplyItem = {
      id: `RPL-${Date.now().toString().slice(-5)}`,
      sender: 'أنت',
      text: replyText.trim(),
      time: new Date().toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }),
    };

    setStories((prev) =>
      prev.map((s) =>
        s.id === currentStory.id ? { ...s, replies: [...s.replies, entry] } : s
      )
    );
    setReplyText('');
    setReplyBoxOpen(false);
    setIsPaused(false);
    setManualPauseNotice(false);
    notifyUser('تم إرسال ردك على القصة ↩');
  };

  const toggleLikeCurrent = () => {
    if (!currentStory) return;
    setStories((prev) =>
      prev.map((s) => {
        if (s.id !== currentStory.id) return s;
        const nextLiked = !s.isLiked;
        return {
          ...s,
          isLiked: nextLiked,
          likes: nextLiked ? s.likes + 1 : Math.max(0, s.likes - 1),
        };
      })
    );
  };

  const togglePinStory = (storyId: string) => {
    const target = stories.find((s) => s.id === storyId);
    if (!target) return;
    const nextPinned = !target.isPinned;
    setStories((prev) =>
      prev.map((s) =>
        s.id === storyId
          ? {
              ...s,
              isPinned: nextPinned,
              isArchived: nextPinned ? false : s.isArchived,
              createdAt: !nextPinned && nowTs - s.createdAt >= STORY_TTL_MS ? Date.now() : s.createdAt,
            }
          : s
      )
    );
    notifyUser(
      nextPinned
        ? 'تم تثبيت القصة — ستبقى ظاهرة ولن تختفي بعد 24 ساعة 📌'
        : 'تم إلغاء تثبيت القصة — ستخضع لمدة 24 ساعة'
    );
  };

  const archiveStory = (storyId: string) => {
    setStories((prev) =>
      prev.map((s) =>
        s.id === storyId ? { ...s, isArchived: true, isPinned: false } : s
      )
    );
    setConfirmDeleteId(null);
    setActiveIndex(0);
    setProgress(0);
    notifyUser('تم حفظ القصة في الأرشيف بنجاح');
  };

  const republishStoryForNewDay = (storyId: string, pinToo = false) => {
    const freshTs = Date.now();
    setStories((prev) =>
      prev.map((s) =>
        s.id === storyId
          ? {
              ...s,
              isArchived: false,
              isPinned: pinToo ? true : s.isPinned,
              createdAt: freshTs,
              timeLabel: 'أُعيد نشرها ليوم جديد',
            }
          : s
      )
    );
    setStoryFilter(pinToo ? 'pinned' : 'all');
    setShowSavedOnly(false);
    setActiveIndex(0);
    setProgress(0);
    setIsPaused(false);
    notifyUser(
      pinToo
        ? 'تمت إعادة نشر القصة وتثبيتها في لحظاتك ✨'
        : 'تمت إعادة نشر القصة ليوم جديد (24 ساعة) ✨'
    );
  };

  const deleteStoryConfirmed = (storyId: string) => {
    setStories((prev) => prev.filter((s) => s.id !== storyId));
    setConfirmDeleteId(null);
    setActiveIndex(0);
    setProgress(0);
    setIsPaused(false);
    notifyUser('تم حذف القصة نهائياً');
  };

  const editorCropClass =
    cropPreset === 'square'
      ? 'aspect-square object-cover'
      : cropPreset === 'cinema'
      ? 'aspect-video object-cover'
      : 'aspect-[4/5] object-cover';

  const editorFilterCss = buildStoryCssFilter(brightness, contrast, saturation, colorFilter);

  const currentStoryCropClass = currentStory
    ? currentStory.cropPreset === 'square'
      ? 'aspect-square object-cover'
      : currentStory.cropPreset === 'cinema'
      ? 'aspect-video object-cover'
      : 'aspect-[4/5] object-cover'
    : editorCropClass;

  const currentStoryFilterCss = currentStory
    ? buildStoryCssFilter(
        currentStory.brightness,
        currentStory.contrast,
        currentStory.saturation,
        currentStory.colorFilter
      )
    : 'none';

  const currentStoryIsVideo = currentStory?.mediaUrl
    ? currentStory.kind === 'video' || isVideoMediaUrl(currentStory.mediaUrl)
    : false;

  const matchedPreviewPost = postOptions.find((p) => p.title === postTitle);
  const savedCount = activeStories.filter((s) => s.savedToDevice).length;

  return (
    <div
      dir="rtl"
      className="bg-zinc-950 text-white p-3.5 rounded-2xl border border-zinc-800 max-w-md mx-auto space-y-3 text-xs"
    >
      {/* شريط التحكم العلوي */}
      <div className="flex items-center justify-between gap-2 bg-zinc-900 border border-amber-500/40 p-3 rounded-xl">
        <div>
          <p className="font-bold text-amber-300">قصص ولحظات ساري X</p>
          <p className="text-[11px] text-zinc-400">
            تعديل حي، فلترة، دمج صوت، كتم الأصلي، حفظ ورد
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {savedCount > 0 && editorMode === 'closed' && (
            <button
              type="button"
              onClick={() => {
                setStoryFilter('all');
                setShowSavedOnly((prev) => !prev);
                setActiveIndex(0);
                setProgress(0);
              }}
              className={`px-2.5 py-2 rounded-xl font-bold border text-[11px] cursor-pointer ${
                showSavedOnly
                  ? 'bg-emerald-500 text-black border-emerald-500'
                  : 'bg-zinc-950 text-emerald-300 border-emerald-500/40'
              }`}
            >
              المحفوظة ({savedCount})
            </button>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="bg-amber-500 hover:bg-amber-400 text-black font-bold px-3 py-2 rounded-xl cursor-pointer"
          >
            + إضافة قصة
          </button>
        </div>
      </div>

      {/* شريط التصنيف السريع: النشطة (24 ساعة) / المثبّتة / الأرشيف */}
      {editorMode === 'closed' && (
        <div className="grid grid-cols-3 gap-1.5 bg-zinc-900/90 p-1 rounded-xl border border-zinc-800 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => {
              setStoryFilter('all');
              setShowSavedOnly(false);
              setActiveIndex(0);
              setProgress(0);
              setConfirmDeleteId(null);
            }}
            className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
              storyFilter === 'all'
                ? 'bg-amber-500 text-black'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            النشطة ({activeStories.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setStoryFilter('pinned');
              setShowSavedOnly(false);
              setActiveIndex(0);
              setProgress(0);
              setConfirmDeleteId(null);
            }}
            className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
              storyFilter === 'pinned'
                ? 'bg-cyan-500 text-black'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            مثبّتة ({pinnedStories.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setStoryFilter('archive');
              setShowSavedOnly(false);
              setIsPaused(true);
              setConfirmDeleteId(null);
            }}
            className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
              storyFilter === 'archive'
                ? 'bg-zinc-700 text-amber-300'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            الأرشيف ({archivedStories.length})
          </button>
        </div>
      )}

      {/* شريط التنبيهات والأخطاء */}
      {errorBanner && (
        <div className="bg-rose-950/70 border border-rose-500/50 text-rose-200 px-3 py-2 rounded-xl flex items-center justify-between">
          <span className="font-semibold">{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-[11px] underline cursor-pointer shrink-0 mr-2"
          >
            إغلاق
          </button>
        </div>
      )}

      {statusBanner && (
        <div className="bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 px-3 py-2 rounded-xl flex items-center justify-between">
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-[11px] underline cursor-pointer shrink-0 mr-2"
          >
            إخفاء
          </button>
        </div>
      )}

      {/* محرر إنشاء أو تعديل القصة: تظهر الصورة/الفيديو في الواجهة الأمامية مباشرة قبل النشر */}
      {editorMode !== 'closed' && (
        <form
          onSubmit={handleSaveStory}
          className="bg-zinc-900 border border-zinc-700 p-3.5 rounded-2xl space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm text-amber-400">
              {editorMode === 'edit' ? 'تعديل القصة الحالية' : 'أستوديو القصة — معاينة وتعديل قبل النشر'}
            </h4>
            <button
              type="button"
              onClick={() => {
                setPreviewAudioPlaying(false);
                setEditorMode('closed');
                setIsPaused(false);
              }}
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              إغلاق ✕
            </button>
          </div>

          {/* اختيار نوع القصة */}
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                ['image', 'صورة'],
                ['video', 'فيديو'],
                ['text', 'نص'],
                ['post', 'منشور'],
              ] as Array<[StoryMediaKind, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setKind(k);
                  setErrorBanner(null);
                  setSelectedFileName('');
                }}
                className={`py-2 rounded-lg font-bold border cursor-pointer ${
                  kind === k
                    ? 'bg-amber-500 text-black border-amber-500'
                    : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* مدخلات الملفات المخفية */}
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => handleMediaFileChange(e, 'image')}
            className="hidden"
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            onChange={(e) => handleMediaFileChange(e, 'video')}
            className="hidden"
          />
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*"
            onChange={handleAudioFileChange}
            className="hidden"
          />

          {/* أزرار الاختيار السريع من المعرض */}
          {(kind === 'image' || kind === 'video') && (
            <div className="flex items-center justify-between gap-2 bg-zinc-950 border border-zinc-800 p-2.5 rounded-xl">
              <button
                type="button"
                onClick={() =>
                  kind === 'image'
                    ? imageInputRef.current?.click()
                    : videoInputRef.current?.click()
                }
                className="bg-amber-500 hover:bg-amber-400 text-black font-bold px-3.5 py-2 rounded-xl text-xs cursor-pointer shrink-0"
              >
                {kind === 'image'
                  ? mediaUrl
                    ? 'تغيير الصورة'
                    : 'اختيار صورة من المعرض'
                  : mediaUrl
                  ? 'تغيير الفيديو'
                  : 'اختيار فيديو من المعرض'}
              </button>
              <span className="text-[11px] text-zinc-400 truncate">
                {selectedFileName || (mediaUrl ? 'جاهز في الواجهة' : 'اختر ملفاً لعرضه في الواجهة')}
              </span>
            </div>
          )}

          {kind === 'post' && (
            <div>
              <label className="block text-zinc-300 mb-1">اختر منشوراً لمشاركته كقصة:</label>
              <select
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-white"
              >
                {postOptions.map((p) => (
                  <option key={p.id} value={p.title}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* واجهة العرض والتعديل المباشر ("في الوجه") قبل النشر */}
          <div className="relative rounded-2xl overflow-hidden border border-amber-500/40 bg-black min-h-[240px] flex items-center justify-center">
            {previewProgress > 0 && (
              <div className="absolute top-0 left-0 right-0 h-1 bg-zinc-800/80 z-20">
                <div
                  className={`h-full transition-all duration-100 ${
                    previewProgress >= 75 ? 'bg-amber-400 animate-pulse' : 'bg-amber-500'
                  }`}
                  style={{ width: `${previewProgress}%` }}
                />
              </div>
            )}
            {kind === 'image' && mediaUrl ? (
              <img
                src={mediaUrl}
                alt="معاينة التعديل في الواجهة"
                className={`w-full max-h-72 ${editorCropClass} transition-all`}
                style={{
                  transform: `scale(${zoomScale})`,
                  filter: editorFilterCss,
                }}
              />
            ) : kind === 'video' && mediaUrl ? (
              <video
                ref={previewVideoRef}
                src={mediaUrl}
                controls
                playsInline
                muted={muteOriginalAudio}
                className={`w-full max-h-72 ${editorCropClass}`}
                style={{
                  transform: `scale(${zoomScale})`,
                  filter: editorFilterCss,
                }}
              />
            ) : kind === 'post' ? (
              <div className="w-full text-center space-y-2 p-4">
                {matchedPreviewPost?.mediaUrl &&
                  !isVideoMediaUrl(matchedPreviewPost.mediaUrl, matchedPreviewPost.mediaType) && (
                    <img
                      src={matchedPreviewPost.mediaUrl}
                      alt={postTitle}
                      className={`w-full max-h-52 rounded-xl ${editorCropClass}`}
                      style={{
                        transform: `scale(${zoomScale})`,
                        filter: editorFilterCss,
                      }}
                    />
                  )}
                <span className="inline-block bg-amber-500/20 text-amber-300 px-2.5 py-1 rounded-full text-[11px] font-bold">
                  {postTitle}
                </span>
                <p className="text-sm font-bold text-white">
                  {caption.trim() || matchedPreviewPost?.caption}
                </p>
              </div>
            ) : kind === 'text' ? (
              <div
                className="w-full min-h-[220px] flex items-center justify-center p-6 text-center bg-gradient-to-br from-amber-500/20 via-zinc-900 to-cyan-500/20"
                style={{ filter: editorFilterCss }}
              >
                <p className="text-base font-black text-white leading-relaxed">
                  {caption.trim() || 'اكتب نص قصتك ليظهر هنا مباشرة...'}
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() =>
                  kind === 'image'
                    ? imageInputRef.current?.click()
                    : videoInputRef.current?.click()
                }
                className="p-8 text-center space-y-2 text-zinc-400 hover:text-amber-300 cursor-pointer"
              >
                <div className="text-2xl">{kind === 'image' ? '🖼️' : '🎬'}</div>
                <p className="font-bold text-zinc-200">
                  {kind === 'image'
                    ? 'اضغط هنا لاختيار صورة وستظهر في الواجهة فوراً للتعديل'
                    : 'اضغط هنا لاختيار فيديو وسيظهر في الواجهة فوراً للتعديل'}
                </p>
              </button>
            )}

            {/* شارات الحالة الحية على الواجهة */}
            <div className="absolute top-2 right-2 flex flex-wrap gap-1 pointer-events-none">
              {colorFilter !== 'none' && (
                <span className="bg-black/75 border border-amber-500/40 text-amber-300 px-2 py-0.5 rounded-full text-[10px] font-bold">
                  فلتر: {COLOR_FILTERS.find((f) => f.id === colorFilter)?.label}
                </span>
              )}
              {muteOriginalAudio && (
                <span className="bg-rose-950/90 border border-rose-500/50 text-rose-200 px-2 py-0.5 rounded-full text-[10px] font-bold">
                  🔇 الصوت الأصلي مكتوم
                </span>
              )}
              {audioUrl && mixAudioEnabled && (
                <span className="bg-cyan-950/90 border border-cyan-500/50 text-cyan-200 px-2 py-0.5 rounded-full text-[10px] font-bold">
                  🎵 صوت مدمج: {audioName || 'مقطع من الجهاز'}
                </span>
              )}
            </div>

            {/* معاينة النص أسفل الصورة/الفيديو في الواجهة */}
            {caption.trim() && kind !== 'text' && (
              <div className="absolute bottom-2 right-2 left-2 bg-black/70 backdrop-blur-xs rounded-xl px-3 py-1.5 text-center pointer-events-none">
                <p className="text-xs font-bold text-white truncate">{caption}</p>
              </div>
            )}
          </div>

          {/* تبويبات أدوات التعديل / الفلترة / دمج الصوت */}
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['adjust', 'قص وإضاءة'],
                ['filters', 'فلاتر الألوان'],
                ['audio', 'الصوت والدمج'],
              ] as Array<['adjust' | 'filters' | 'audio', string]>
            ).map(([tabKey, tabLabel]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setEditorToolTab(tabKey)}
                className={`py-2 rounded-xl font-bold border text-[11px] cursor-pointer ${
                  editorToolTab === tabKey
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500'
                    : 'bg-zinc-950 text-zinc-400 border-zinc-800'
                }`}
              >
                {tabLabel}
              </button>
            ))}
          </div>

          {/* تبويب القص والإضاءة */}
          {editorToolTab === 'adjust' && (
            <div className="bg-zinc-950/90 border border-zinc-800 rounded-xl p-2.5 space-y-2.5">
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['full', 'قص كامل'],
                    ['square', 'مربع 1:1'],
                    ['cinema', 'سينمائي 16:9'],
                  ] as Array<[ImageCropPreset, string]>
                ).map(([preset, textLabel]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCropPreset(preset)}
                    className={`py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      cropPreset === preset
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500'
                        : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                    }`}
                  >
                    {textLabel}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                <div>
                  <span className="text-zinc-400">تكبير: {zoomScale.toFixed(1)}x</span>
                  <input
                    type="range"
                    min="1"
                    max="2"
                    step="0.1"
                    value={zoomScale}
                    onChange={(e) => setZoomScale(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
                <div>
                  <span className="text-zinc-400">إضاءة: {brightness}%</span>
                  <input
                    type="range"
                    min="60"
                    max="150"
                    step="5"
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
                <div>
                  <span className="text-zinc-400">تباين: {contrast}%</span>
                  <input
                    type="range"
                    min="60"
                    max="150"
                    step="5"
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
                <div>
                  <span className="text-zinc-400">تشبع الألوان: {saturation}%</span>
                  <input
                    type="range"
                    min="0"
                    max="180"
                    step="5"
                    value={saturation}
                    onChange={(e) => setSaturation(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* تبويب فلاتر الألوان */}
          {editorToolTab === 'filters' && (
            <div className="bg-zinc-950/90 border border-zinc-800 rounded-xl p-2.5 space-y-2">
              <p className="font-bold text-amber-300">اختر الفلتر اللوني:</p>
              <div className="grid grid-cols-3 gap-1.5">
                {COLOR_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setColorFilter(f.id)}
                    className={`py-2 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      colorFilter === f.id
                        ? 'bg-amber-500 text-black border-amber-500'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* تبويب الصوت: كتم الأصلي + إضافة صوت من الجهاز + دمج الصوت */}
          {editorToolTab === 'audio' && (
            <div className="bg-zinc-950/90 border border-zinc-800 rounded-xl p-2.5 space-y-2.5">
              {/* كتم الصوت الأصلي */}
              <div className="flex items-center justify-between bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2">
                <div>
                  <p className="font-bold text-white">كتم الصوت الأصلي (للفيديو)</p>
                  <p className="text-[10px] text-zinc-400">
                    إسكات صوت الفيديو الأصلي والاستبدال أو الدمج بالصوت المضاف
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMuteOriginalAudio((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-lg font-bold text-[11px] border cursor-pointer shrink-0 ${
                    muteOriginalAudio
                      ? 'bg-rose-500 text-white border-rose-400'
                      : 'bg-zinc-800 text-zinc-200 border-zinc-700'
                  }`}
                >
                  {muteOriginalAudio ? 'مكتوم 🔇' : 'نشط 🔊'}
                </button>
              </div>

              {!muteOriginalAudio && (
                <div>
                  <span className="text-[11px] text-zinc-400">
                    مستوى الصوت الأصلي: {originalAudioVolume}%
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={originalAudioVolume}
                    onChange={(e) => setOriginalAudioVolume(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
              )}

              {/* إضافة صوت من الجهاز */}
              <div className="flex items-center gap-2 pt-1 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  className="bg-cyan-500 hover:bg-cyan-400 text-black font-bold px-3 py-2 rounded-xl text-[11px] cursor-pointer shrink-0"
                >
                  + إضافة صوت من الجهاز
                </button>
                <span className="text-[11px] text-zinc-300 truncate flex-1">
                  {audioName || 'لم يتم اختيار ملف صوتي'}
                </span>
                {audioUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setAudioUrl('');
                      setAudioName('');
                      setPreviewAudioPlaying(false);
                    }}
                    className="text-rose-400 hover:text-rose-300 text-[11px] font-bold cursor-pointer"
                  >
                    حذف
                  </button>
                )}
              </div>

              {/* دمج الصوت وتغيير نمطه */}
              {audioUrl && (
                <div className="space-y-2 bg-zinc-900/80 border border-cyan-500/30 rounded-xl p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-cyan-300">
                      دمج الصوت مع القصة
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMixAudioEnabled((v) => !v)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                          mixAudioEnabled
                            ? 'bg-emerald-500 text-black border-emerald-400'
                            : 'bg-zinc-800 text-zinc-300 border-zinc-700'
                        }`}
                      >
                        {mixAudioEnabled ? 'الدمج مفعّل ✓' : 'الدمج متوقف'}
                      </button>
                      <button
                        type="button"
                        onClick={togglePreviewAudioMix}
                        className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-amber-500 text-black cursor-pointer"
                      >
                        {previewAudioPlaying ? 'إيقاف التجربة ⏸' : 'تجربة الدمج ▶'}
                      </button>
                    </div>
                  </div>
                  <audio
                    ref={previewAudioRef}
                    src={audioUrl}
                    loop
                    onEnded={() => setPreviewAudioPlaying(false)}
                    className="w-full h-8"
                    controls
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">
                    تغيير نبرة/سرعة الصوت:
                  </label>
                  <select
                    value={audioEffect}
                    onChange={(e) => setAudioEffect(e.target.value as AudioEffectPreset)}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-[11px] text-white"
                  >
                    <option value="none">الصوت الأصلي</option>
                    <option value="deep_bass">تضخيم عميق (Deep Bass)</option>
                    <option value="high_clear">نقاء صوتي عالٍ</option>
                    <option value="echo_studio">صدى استوديو</option>
                    <option value="fast_vibe">إيقاع سريع</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">
                    مستوى الصوت المضاف: {audioVolume}%
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={audioVolume}
                    onChange={(e) => setAudioVolume(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>
            </div>
          )}

          {/* النص والمدة */}
          <div>
            <label className="block text-zinc-300 mb-1">نص أو تعليق على القصة:</label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="اكتب نصاً يظهر على القصة..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-white focus:border-amber-400 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-zinc-300 mb-1">
              مدة عرض القصة ({durationSec} ثوانٍ):
            </label>
            <input
              type="range"
              min="5"
              max="20"
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="w-full accent-amber-500"
            />
          </div>

          {/* خيار التثبيت الدائم وربط القصة ببطاقة/وسم عرض أو منتج */}
          <div className="bg-zinc-950/90 border border-zinc-800 rounded-xl p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-cyan-300 text-[11px]">
                  تثبيت القصة (عدم الاختفاء بعد 24 ساعة)
                </p>
                <p className="text-[10px] text-zinc-400">
                  القصة العادية تختفي تلقائياً بعد 24 ساعة وتُحفظ في الأرشيف
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPinOnPublish((prev) => !prev)}
                className={`px-3 py-1.5 rounded-lg font-bold text-[11px] border cursor-pointer shrink-0 ${
                  pinOnPublish
                    ? 'bg-cyan-500 text-black border-cyan-400'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                }`}
              >
                {pinOnPublish ? 'مثبّتة ✓' : 'تثبيت'}
              </button>
            </div>

            <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
              <p className="text-[11px] font-bold text-amber-300">
                ربط القصة ببطاقة أو وسم عرض / منتج (اختياري):
              </p>
              <div className="flex flex-wrap gap-1">
                {OFFER_TAG_PRESETS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setLinkedOfferTag(tag)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                      linkedOfferTag === tag
                        ? 'bg-amber-500 text-black border-amber-500'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-800'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
              {linkedOfferTag !== 'بدون ربط' && (
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  <input
                    type="text"
                    value={linkedOfferTitle}
                    onChange={(e) => setLinkedOfferTitle(e.target.value)}
                    placeholder="عنوان العرض أو المنتج"
                    className="col-span-2 bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-[11px] text-white focus:border-amber-400 focus:outline-hidden"
                  />
                  <input
                    type="text"
                    value={linkedOfferPrice}
                    onChange={(e) => setLinkedOfferPrice(e.target.value)}
                    placeholder="السعر / الخصم"
                    className="bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-[11px] text-white focus:border-amber-400 focus:outline-hidden"
                  />
                </div>
              )}
            </div>
          </div>

          {/* زر النشر وحفظ القصة مع تأثير نبضي عند اقتراب القصة من الانتهاء */}
          {(() => {
            const isNearingEnd = previewProgress >= 75 || progress >= 75;
            return (
              <button
                type="submit"
                onClick={(e) => {
                  // ضمان استجابة النشر مباشرة حتى لو كان التركيز داخل حقل آخر
                  e.preventDefault();
                  handleSaveStory();
                }}
                className={`w-full bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-black font-black py-3 rounded-xl transition-all cursor-pointer text-sm shadow-lg ${
                  isNearingEnd
                    ? 'animate-pulse ring-2 ring-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.75)]'
                    : ''
                }`}
              >
                {editorMode === 'edit' ? 'حفظ تعديلات القصة ✓' : 'نشر وحفظ القصة'}
              </button>
            );
          })()}
        </form>
      )}

      {/* عارض القصة التفاعلي */}
      {currentStory && editorMode === 'closed' && (
        <div className="bg-black border border-zinc-800 rounded-2xl overflow-hidden space-y-2.5 pb-3">
          {/* أشرطة التقدم العلوية مع إمكانية التنقل بالضغط */}
          <div className="flex gap-1 px-2 pt-2">
            {visibleStories.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setProgress(0);
                  setIsPaused(false);
                  setManualPauseNotice(false);
                }}
                aria-label={`قصة ${idx + 1}`}
                className="h-1.5 flex-1 bg-zinc-800 rounded-full overflow-hidden cursor-pointer"
              >
                <div
                  className="h-full bg-amber-400 transition-all duration-100"
                  style={{
                    width:
                      idx < activeIndex ? '100%' : idx === activeIndex ? `${progress}%` : '0%',
                  }}
                />
              </button>
            ))}
          </div>

          {/* شريط الرأس وأزرار التثبيت والتعديل والحفظ والحذف */}
          <div className="flex items-start justify-between gap-2 px-3 pt-1">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="font-bold text-white truncate">{currentStory.badge}</p>
                {currentStory.isPinned && (
                  <span className="text-[10px] bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 px-1.5 py-0.5 rounded-md font-bold">
                    مثبّتة 📌
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-400">
                {currentStory.author} • {formatStoryTimeIndicator(currentStory, nowTs)}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
              <button
                type="button"
                onClick={() => togglePinStory(currentStory.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                  currentStory.isPinned
                    ? 'bg-cyan-500 text-black border-cyan-400'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-cyan-300 border-zinc-700'
                }`}
                title={currentStory.isPinned ? 'إلغاء التثبيت' : 'تثبيت القصة وعدم اختفائها بعد 24 ساعة'}
              >
                {currentStory.isPinned ? 'مثبّتة ✓' : 'تثبيت'}
              </button>

              <button
                type="button"
                onClick={openEditCurrentStory}
                className="bg-zinc-800 hover:bg-zinc-700 text-amber-300 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
              >
                تعديل
              </button>

              {(() => {
                const isLocallySaved =
                  currentStory.savedToDevice || Boolean(justSavedMap[currentStory.id]);
                const isJustPulsing = savedSuccessPulseId === currentStory.id;
                const isViewerNearingEnd = progress >= 75 && !isPaused;
                return (
                  <button
                    type="button"
                    onClick={handleSaveCurrentStory}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-all duration-200 cursor-pointer ${
                      isLocallySaved
                        ? `bg-emerald-500 text-black border-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.5)] ${
                            isJustPulsing ? 'scale-105' : ''
                          }`
                        : `bg-zinc-800 hover:bg-zinc-700 text-emerald-300 border-zinc-700 ${
                            isViewerNearingEnd ? 'animate-pulse ring-2 ring-amber-400/80' : ''
                          }`
                    }`}
                  >
                    {isLocallySaved ? 'تم الحفظ ✓' : 'حفظ'}
                  </button>
                );
              })()}

              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteId(currentStory.id);
                  setIsPaused(true);
                }}
                className="bg-zinc-800 hover:bg-rose-950/70 text-rose-300 border border-zinc-700 hover:border-rose-500/50 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                title="حذف القصة"
              >
                حذف
              </button>
            </div>
          </div>

          {/* تأكيد الحذف السريع أو الأرشفة */}
          {confirmDeleteId === currentStory.id && (
            <div className="mx-3 p-2.5 rounded-xl bg-rose-950/70 border border-rose-500/50 flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-rose-100">هل تريد حذف هذه القصة نهائياً؟</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => archiveStory(currentStory.id)}
                  className="px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-amber-300 border border-amber-500/40 font-bold cursor-pointer"
                >
                  أرشفة
                </button>
                <button
                  type="button"
                  onClick={() => deleteStoryConfirmed(currentStory.id)}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black cursor-pointer"
                >
                  نعم، احذف
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteId(null);
                    setIsPaused(false);
                  }}
                  className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-200 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          )}

          {/* منطقة القصة: الضغط في أي مكان على القصة يوقفها مؤقتاً أو يشغلها */}
          <div
            onClick={handleCenterTapTogglePause}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                handleCenterTapTogglePause();
              }
            }}
            className="relative bg-zinc-950 flex items-center justify-center min-h-[260px] cursor-pointer select-none overflow-hidden"
          >
            {currentStory.mediaUrl && currentStoryIsVideo ? (
              <video
                ref={viewerVideoRef}
                src={currentStory.mediaUrl}
                autoPlay
                loop
                playsInline
                muted={currentStory.muteOriginalAudio}
                className={`w-full max-h-80 ${currentStoryCropClass}`}
                style={{
                  transform: `scale(${currentStory.zoomScale})`,
                  filter: currentStoryFilterCss,
                }}
              />
            ) : currentStory.mediaUrl &&
              (currentStory.kind === 'image' || currentStory.kind === 'post') ? (
              <img
                src={currentStory.mediaUrl}
                alt="قصة"
                className={`w-full max-h-80 ${currentStoryCropClass}`}
                style={{
                  transform: `scale(${currentStory.zoomScale})`,
                  filter: currentStoryFilterCss,
                }}
              />
            ) : (
              <div
                className="p-6 text-center space-y-2 w-full min-h-[260px] flex flex-col items-center justify-center bg-gradient-to-br from-amber-500/15 via-zinc-950 to-cyan-500/15"
                style={{ filter: currentStoryFilterCss }}
              >
                {currentStory.postTitle && (
                  <span className="inline-block bg-amber-500/20 text-amber-300 px-2.5 py-1 rounded-full text-[11px]">
                    {currentStory.postTitle}
                  </span>
                )}
                <p className="text-base font-bold text-white leading-relaxed">
                  {currentStory.caption}
                </p>
              </div>
            )}

            {/* شارات الصوت المكتوم والفلتر */}
            <div className="absolute top-2 right-2 flex flex-wrap gap-1 pointer-events-none">
              {currentStory.muteOriginalAudio && (
                <span className="bg-black/75 border border-rose-500/40 text-rose-200 px-2 py-0.5 rounded-full text-[10px] font-bold">
                  🔇 الصوت الأصلي مكتوم
                </span>
              )}
              {currentStory.audioUrl && currentStory.mixAudioEnabled && (
                <span className="bg-black/75 border border-cyan-500/40 text-cyan-200 px-2 py-0.5 rounded-full text-[10px] font-bold">
                  🎵 {currentStory.audioName || 'صوت مدمج'}
                </span>
              )}
            </div>

            {/* مؤشر الإيقاف المؤقت عند الضغط على القصة */}
            {isPaused && (
              <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center gap-1 pointer-events-none">
                <span className="bg-amber-500 text-black font-extrabold px-4 py-1.5 rounded-full text-xs shadow-lg">
                  متوقف مؤقتاً ⏸ — اضغط للمتابعة
                </span>
                {manualPauseNotice && (
                  <span className="text-[11px] text-zinc-200">تم الإيقاف بالضغط على القصة</span>
                )}
              </div>
            )}
          </div>

          {/* مشغل الصوت المدمج إن وجد */}
          {currentStory.audioUrl && currentStory.mixAudioEnabled && (
            <div className="px-3">
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2 space-y-1">
                <p className="text-[11px] text-cyan-300">
                  🔊 {currentStory.audioName || 'صوت مضاف من الجهاز'} —{' '}
                  {getAudioEffectLabel(currentStory.audioEffect)}
                </p>
                <audio
                  ref={viewerAudioRef}
                  src={currentStory.audioUrl}
                  autoPlay={!isPaused}
                  loop
                  controls
                  className="w-full h-8"
                />
              </div>
            </div>
          )}

          {/* بطاقة/وسم العرض أو المنتج المرتبط بالقصة إن وجد */}
          {(currentStory.linkedOfferTag || currentStory.linkedOfferTitle) && (
            <div className="px-3">
              <button
                type="button"
                onClick={() =>
                  notifyUser(
                    `تفاصيل العرض: ${currentStory.linkedOfferTitle || currentStory.linkedOfferTag}${
                      currentStory.linkedOfferPrice ? ` (${currentStory.linkedOfferPrice})` : ''
                    }`
                  )
                }
                className="w-full p-2.5 rounded-xl bg-zinc-900/95 hover:bg-zinc-800/90 border border-amber-500/40 flex items-center justify-between gap-2 text-right cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {currentStory.linkedOfferTag && (
                      <span className="text-[10px] font-black bg-amber-500 text-black px-1.5 py-0.5 rounded-md">
                        {currentStory.linkedOfferTag}
                      </span>
                    )}
                    <span className="text-xs font-bold text-white truncate">
                      {currentStory.linkedOfferTitle || 'عرض متاح في ساري X'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {currentStory.linkedOfferPrice && (
                    <span className="text-[11px] font-black font-mono text-emerald-400">
                      {currentStory.linkedOfferPrice}
                    </span>
                  )}
                  <i className="fa-solid fa-arrow-up-left text-[10px] text-amber-300" />
                </div>
              </button>
            </div>
          )}

          {/* نص القصة السفلي */}
          <p className="px-3 text-sm font-semibold text-white">{currentStory.caption}</p>

          {/* شريط التفاعل: المشاهدات، إعجاب، حفظ القصة، والرد على القصة */}
          <div className="flex items-center justify-between gap-1.5 px-3 pt-1.5 border-t border-zinc-800 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-cyan-300 font-bold flex items-center gap-1 font-mono tabular-nums"
                title="عدد المشاهدات"
              >
                <i className="fa-solid fa-eye text-[10px]" />
                <span>{currentStory.viewsCount}</span>
              </span>

              <button
                type="button"
                onClick={toggleLikeCurrent}
                className={`px-2.5 py-1.5 rounded-xl font-bold border cursor-pointer flex items-center gap-1 ${
                  currentStory.isLiked
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                    : 'bg-zinc-900 text-zinc-200 border-zinc-700'
                }`}
              >
                <span>{currentStory.isLiked ? '♥' : '♡'}</span>
                <span>إعجاب ({currentStory.likes})</span>
              </button>

              {(() => {
                const isLocallySaved =
                  currentStory.savedToDevice || Boolean(justSavedMap[currentStory.id]);
                const isJustPulsing = savedSuccessPulseId === currentStory.id;
                const isViewerNearingEnd = progress >= 75 && !isPaused;
                return (
                  <button
                    type="button"
                    onClick={handleSaveCurrentStory}
                    className={`px-2.5 py-1.5 rounded-xl font-bold border transition-all duration-200 cursor-pointer ${
                      isLocallySaved
                        ? `bg-emerald-500 text-black border-emerald-400 shadow-[0_0_14px_rgba(16,185,129,0.55)] ${
                            isJustPulsing ? 'scale-105' : ''
                          }`
                        : `bg-zinc-900 hover:bg-zinc-800 text-emerald-300 border-zinc-700 ${
                            isViewerNearingEnd ? 'animate-pulse ring-2 ring-amber-400' : ''
                          }`
                    }`}
                  >
                    {isLocallySaved ? 'تم الحفظ محلياً ✓' : 'حفظ'}
                  </button>
                );
              })()}
            </div>

            {/* زر الرد على القصة */}
            <button
              type="button"
              onClick={() => {
                setReplyBoxOpen((o) => !o);
                setIsPaused(true);
              }}
              className={`flex items-center gap-1.5 bg-amber-500 hover:bg-amber-400 text-black font-bold px-3 py-1.5 rounded-xl cursor-pointer ${
                progress >= 75 && !isPaused ? 'animate-pulse ring-2 ring-amber-300' : ''
              }`}
            >
              <span>رد على القصة</span>
              <span>↩</span>
            </button>
          </div>

          {/* شريط خيارات الأرشفة وإعادة النشر السريع أسفل القصة */}
          <div className="px-3 flex items-center justify-between text-[10px] text-zinc-400 pt-0.5">
            <button
              type="button"
              onClick={() => republishStoryForNewDay(currentStory.id)}
              className="hover:text-amber-300 font-bold cursor-pointer flex items-center gap-1"
            >
              <i className="fa-solid fa-rotate-right text-[9px]" />
              <span>تجديد لـ 24 ساعة</span>
            </button>
            <button
              type="button"
              onClick={() => archiveStory(currentStory.id)}
              className="hover:text-cyan-300 font-bold cursor-pointer flex items-center gap-1"
            >
              <i className="fa-solid fa-box-archive text-[9px]" />
              <span>حفظ في الأرشيف</span>
            </button>
          </div>

          {/* نافذة كتابة الرد وعرض الردود */}
          {replyBoxOpen && (
            <form onSubmit={handleSendReply} className="px-3 pt-1 flex gap-1.5">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="اكتب ردك على القصة..."
                className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-1.5 text-white focus:border-amber-400 focus:outline-hidden"
              />
              <button
                type="submit"
                className="bg-amber-500 text-black font-bold px-3 rounded-xl cursor-pointer"
              >
                إرسال
              </button>
            </form>
          )}

          {currentStory.replies.length > 0 && (
            <div className="px-3 space-y-1 max-h-24 overflow-y-auto no-scrollbar">
              {currentStory.replies.map((rep) => (
                <div
                  key={rep.id}
                  className="bg-zinc-900/90 border border-zinc-800 rounded-lg px-2.5 py-1 flex justify-between gap-2 text-[11px]"
                >
                  <span className="min-w-0 break-words">
                    <strong className="text-amber-300">{rep.sender}:</strong> {rep.text}
                  </span>
                  <span className="text-zinc-500 shrink-0">{rep.time}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* حالة خلو القسم النشط أو المثبّت */}
      {editorMode === 'closed' && storyFilter !== 'archive' && !currentStory && (
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-6 text-center space-y-2.5">
          <p className="font-bold text-white">
            {storyFilter === 'pinned'
              ? 'لا توجد قصص مثبّتة حالياً'
              : 'لا توجد قصص نشطة خلال الـ 24 ساعة الأخيرة'}
          </p>
          <p className="text-[11px] text-zinc-400">
            يمكنك إضافة قصة جديدة الآن أو استعراض الأرشيف لإعادة نشر قصة سابقة ليوم جديد.
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={openCreateModal}
              className="bg-amber-500 hover:bg-amber-400 text-black font-bold px-3 py-2 rounded-xl cursor-pointer"
            >
              + إضافة قصة
            </button>
            {archivedStories.length > 0 && (
              <button
                type="button"
                onClick={() => setStoryFilter('archive')}
                className="bg-zinc-800 hover:bg-zinc-700 text-cyan-300 font-bold px-3 py-2 rounded-xl cursor-pointer"
              >
                فتح الأرشيف ({archivedStories.length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* عرض الأرشيف: القصص المنتهية بعد 24 ساعة أو المؤرشفة يدوياً */}
      {editorMode === 'closed' && storyFilter === 'archive' && (
        <div className="space-y-2.5">
          {archivedStories.length === 0 ? (
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-6 text-center space-y-2">
              <p className="font-bold text-zinc-200">الأرشيف فارغ حالياً</p>
              <p className="text-[11px] text-zinc-400">
                القصص التي تنتهي مدتها بعد 24 ساعة أو التي تحفظها في الأرشيف ستظهر هنا لإعادة نشرها وقتما تشاء.
              </p>
            </div>
          ) : (
            archivedStories.map((st) => (
              <div
                key={st.id}
                className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3 space-y-2.5"
              >
                <div className="flex items-center gap-2.5">
                  {st.mediaUrl && !isVideoMediaUrl(st.mediaUrl) ? (
                    <img
                      src={st.mediaUrl}
                      alt={st.badge}
                      className="w-12 h-14 rounded-xl object-cover border border-zinc-800 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-14 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center text-amber-300 shrink-0">
                      <i className={`fa-solid ${st.kind === 'video' ? 'fa-film' : 'fa-feather-pointed'}`} />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-white truncate">{st.badge}</p>
                      <span className="text-[10px] font-mono text-cyan-300 shrink-0">
                        <i className="fa-solid fa-eye text-[9px] ml-1" />
                        {st.viewsCount}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-300 truncate">{st.caption}</p>
                    <p className="text-[10px] text-zinc-500 mt-0.5">
                      انتهت صلاحيتها / محفوظة في الأرشيف · ♥ {st.likes}
                    </p>
                  </div>
                </div>

                {confirmDeleteId === st.id ? (
                  <div className="p-2 rounded-xl bg-rose-950/70 border border-rose-500/50 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-rose-100">تأكيد الحذف النهائي؟</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => deleteStoryConfirmed(st.id)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-black cursor-pointer"
                      >
                        حذف
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-200 font-bold cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => republishStoryForNewDay(st.id, false)}
                      className="py-1.5 px-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black cursor-pointer"
                    >
                      إعادة نشر ليوم جديد
                    </button>
                    <button
                      type="button"
                      onClick={() => republishStoryForNewDay(st.id, true)}
                      className="py-1.5 px-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-cyan-300 border border-cyan-500/40 cursor-pointer"
                    >
                      تثبيت الآن
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(st.id)}
                      className="py-1.5 px-2 rounded-xl bg-zinc-800 hover:bg-rose-950/70 text-rose-300 border border-zinc-700 cursor-pointer"
                    >
                      حذف
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default SariStoriesProSuite;
