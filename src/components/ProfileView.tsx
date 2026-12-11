import React, { useState, useRef, useEffect, useMemo } from 'react';
import { VideoPost, UserProfile } from '../types.ts';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import { EditProfileModal } from './EditProfileModal.tsx';
import { formatCompactNumber } from '../data/initialVideos.ts';
import { InAppBrowserModal, ReferenceSectorId } from './InAppBrowserModal.tsx';
import { audioService } from '../services/audioService.ts';
import { isVideoMediaUrl } from '../services/waveformService.ts';
import {
  SariStoriesProSuite,
  SariStoryRecord,
  STORIES_PRO_UPDATED_EVENT,
  readStoredProStories,
} from './SariStoriesProSuite.tsx';
import { SARI_NEUTRAL_AVATAR, resolveUserAvatar } from '../utils/avatarUtils.ts';
import { ActivityHistoryView } from './ActivityHistoryView.tsx';
import { recordVideoWatch } from '../utils/activityHistory.ts';
import {
  getVideoPreloadStrategy,
  pauseAllDomMediaElements,
  readBackgroundPlaybackPreference,
  resolveEffectiveVideoQuality,
  useVideoQualityPreference,
} from '../utils/playbackPreferences.ts';
import { computeVideoAudioMix } from '../utils/videoAudioEngine.ts';
import { resolvePublicAppUrl, resolveSafeProfileWebsiteUrl } from '../config/apiConfig.ts';
import {
  readSessionTimeSnapshot,
  resetSessionTimeSnapshot,
  SariSessionTimeSnapshot,
  subscribeSessionTimeUpdates,
} from '../utils/sessionTimeTracker.ts';

interface ProfileViewProps {
  videos: VideoPost[];
  onSelectVideo: (id: string) => void;
  onOpenSettings?: () => void;
  onOpenMonetization?: () => void;
  onOpenLiveStream?: () => void;
  onOpenSponsorsPortal?: (tab?: 'onboarding' | 'showcase' | 'contact') => void;
  onOpenAdvertiseMerchant?: (tab?: 'order' | 'orders_admin') => void;
  userProfile?: UserProfile;
  onUpdateProfile?: (updated: UserProfile) => void;
  onBack?: () => void;
  isReadOnlyProfile?: boolean;
  onResetToMyProfile?: () => void;
  superReadingMode?: boolean;
  onToggleSuperReadingMode?: () => void;
  sessionTime?: {
    appSeconds: number;
    watchSeconds: number;
    startedAt: number;
  };
  onResetSessionTime?: () => void;
  onProfileReelWatchingChange?: (watching: boolean) => void;
}

const formatSessionDuration = (sec: number) => {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

const SessionTimeCornerWidget: React.FC<{
  fallbackSessionTime?: { appSeconds: number; watchSeconds: number; startedAt: number };
  onResetSessionTime?: () => void;
  onToast: (msg: string) => void;
}> = React.memo(({ fallbackSessionTime, onResetSessionTime, onToast }) => {
  const [displayMode, setDisplayMode] = useState<'app' | 'watch'>('app');
  const [isOpen, setIsOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<SariSessionTimeSnapshot>(() =>
    fallbackSessionTime || readSessionTimeSnapshot()
  );

  useEffect(() => {
    setSnapshot(readSessionTimeSnapshot());
    return subscribeSessionTimeUpdates(() => {
      setSnapshot(readSessionTimeSnapshot());
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onHardwareBack = (e: Event) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      setIsOpen(false);
    };
    window.addEventListener('sari:hardware-back', onHardwareBack);
    return () => window.removeEventListener('sari:hardware-back', onHardwareBack);
  }, [isOpen]);

  const appSeconds = snapshot.appSeconds ?? 0;
  const watchSeconds = snapshot.watchSeconds ?? 0;
  const activeSeconds = displayMode === 'watch' ? watchSeconds : appSeconds;
  const watchRatio =
    appSeconds > 0 ? Math.min(100, Math.round((watchSeconds / appSeconds) * 100)) : 0;
  const smartInsight =
    appSeconds < 10
      ? 'بداية جلسة جديدة'
      : watchRatio >= 65
      ? 'تركيز عالٍ على مشاهدة الفيديو'
      : watchRatio >= 30
      ? 'توازن بين المشاهدة والتصفح'
      : 'تصفح نشط داخل السوق والملف';

  const handleReset = () => {
    audioService.playClickSound();
    const fresh = resetSessionTimeSnapshot();
    setSnapshot(fresh);
    onResetSessionTime?.();
    setIsOpen(false);
    onToast('تمت إعادة تعيين عداد وقت الجلسة إلى 00:00');
  };

  return (
    <div className="absolute top-3 left-3 z-20 text-right">
      <div className="flex items-center rounded-xl bg-neutral-900/90 border border-neutral-800 hover:border-cyan-500/40 backdrop-blur-md shadow-lg overflow-hidden">
        <button
          type="button"
          onClick={() => {
            audioService.playClickSound();
            setIsOpen((prev) => !prev);
          }}
          aria-expanded={isOpen}
          aria-label="تفاصيل وقت الجلسة"
          className="px-2.5 py-1.5 min-h-[40px] flex items-center gap-1.5 cursor-pointer hover:bg-neutral-800/60 transition-colors"
        >
          <i
            className={`fa-regular fa-clock text-[11px] ${
              displayMode === 'watch' ? 'text-cyan-400' : 'text-amber-400'
            }`}
          />
          <div className="flex flex-col items-start leading-none">
            <span className="text-[9px] text-neutral-400 font-bold whitespace-nowrap">
              {displayMode === 'watch' ? 'المشاهدة' : 'وقت الجلسة'}
            </span>
            <span
              dir="ltr"
              className="text-[11px] font-black font-mono tabular-nums text-white mt-0.5"
            >
              {formatSessionDuration(activeSeconds)}
            </span>
          </div>
        </button>

        <div className="w-px h-5 bg-neutral-800 shrink-0" />

        <button
          type="button"
          onClick={handleReset}
          title="إعادة تعيين عداد الجلسة"
          aria-label="إعادة تعيين عداد الجلسة"
          className="min-w-[34px] min-h-[40px] px-1.5 flex items-center justify-center text-neutral-400 hover:text-amber-300 hover:bg-neutral-800/70 transition-colors cursor-pointer"
        >
          <i className="fa-solid fa-rotate-left text-[10px]" />
        </button>
      </div>

      {isOpen && (
        <div className="absolute top-full left-0 mt-1.5 w-60 p-3 rounded-2xl bg-neutral-950/95 border border-neutral-800 backdrop-blur-xl shadow-2xl space-y-2.5 animate-in fade-in">
          <div className="flex items-center justify-between border-b border-neutral-800/80 pb-2">
            <div className="flex items-center gap-1.5">
              <i className="fa-solid fa-stopwatch text-cyan-400 text-xs" />
              <span className="text-xs font-black text-white">عداد الجلسة الذكي</span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="إغلاق تفاصيل الوقت"
              className="w-6 h-6 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center text-[10px] cursor-pointer"
            >
              <i className="fa-solid fa-xmark" />
            </button>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-neutral-400">مشاهدة الفيديوهات</span>
              <span dir="ltr" className="font-mono tabular-nums font-black text-cyan-300">
                {formatSessionDuration(watchSeconds)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-neutral-400">إجمالي الوقت في التطبيق</span>
              <span dir="ltr" className="font-mono tabular-nums font-black text-amber-300">
                {formatSessionDuration(appSeconds)}
              </span>
            </div>
          </div>

          <div className="space-y-1 pt-1">
            <div className="flex items-center justify-between text-[10px] text-neutral-400">
              <span>{smartInsight}</span>
              <span dir="ltr" className="font-mono tabular-nums text-neutral-300">
                {watchRatio}%
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-neutral-800 overflow-hidden">
              <div
                className="h-full bg-linear-to-r from-cyan-400 to-amber-400 transition-all duration-300"
                style={{ width: `${watchRatio}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-900 border border-neutral-800 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setDisplayMode('app');
              }}
              className={`py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                displayMode === 'app'
                  ? 'bg-neutral-800 text-amber-300'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              في التطبيق
            </button>
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setDisplayMode('watch');
              }}
              className={`py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                displayMode === 'watch'
                  ? 'bg-neutral-800 text-cyan-300'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              المشاهدة فقط
            </button>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="w-full min-h-[38px] py-1.5 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-amber-500/50 text-amber-300 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <i className="fa-solid fa-rotate-left text-[10px]" />
            <span>إعادة تعيين العداد</span>
          </button>
        </div>
      )}
    </div>
  );
});

interface HighlightStory {
  id: string;
  title: string;
  emoji: string;
  coverImage: string;
  stories: {
    image: string;
    caption: string;
    car: string;
    speed: string;
  }[];
}

interface FollowUser {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  isFollowing: boolean;
  car: string;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  videos,
  onSelectVideo,
  onOpenSettings,
  onOpenMonetization,
  onOpenLiveStream,
  onOpenSponsorsPortal,
  onOpenAdvertiseMerchant,
  userProfile: initialProfile,
  onUpdateProfile,
  onBack,
  isReadOnlyProfile = false,
  onResetToMyProfile,
  superReadingMode,
  onToggleSuperReadingMode,
  sessionTime,
  onResetSessionTime,
  onProfileReelWatchingChange,
}) => {
  const [localSuperReading, setLocalSuperReading] = useState(false);
  const isSuperReading = superReadingMode ?? localSuperReading;
  const preferredVideoQuality = useVideoQualityPreference();
  const effectiveVideoQuality = resolveEffectiveVideoQuality(preferredVideoQuality);
  const reelPreloadStrategy = getVideoPreloadStrategy(preferredVideoQuality);
  // 6 Profile Tabs: 'videos' | 'likes' | 'favorites' | 'saved' | 'garage' | 'activity'
  const PROFILE_TAB_ORDER: ('videos' | 'likes' | 'favorites' | 'saved' | 'garage' | 'activity')[] = [
    'videos',
    'likes',
    'favorites',
    'saved',
    'garage',
    'activity',
  ];
  const [activeSubTab, setActiveSubTab] = useState<'videos' | 'likes' | 'favorites' | 'saved' | 'garage' | 'activity'>('videos');
  const tabsBarRef = useRef<HTMLDivElement>(null);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [editModalInitialTab, setEditModalInitialTab] = useState<'info' | 'avatar' | 'links'>('info');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [referenceSectorId, setReferenceSectorId] = useState<ReferenceSectorId | null>(null);

  // Horizontal Swipe State for Profile Tabs
  const tabTouchStartXRef = useRef<number>(0);
  const tabTouchStartYRef = useRef<number>(0);

  // Vertical-Swipe Profile Video Reel Modal State
  const [profileReelList, setProfileReelList] = useState<VideoPost[] | null>(null);
  const [profileReelIndex, setProfileReelIndex] = useState<number>(0);
  const [profileReelPaused, setProfileReelPaused] = useState<boolean>(false);
  const [profileReelCaptionOpen, setProfileReelCaptionOpen] = useState<boolean>(false);
  const reelTouchStartYRef = useRef<number>(0);
  const reelTouchStartXRef = useRef<number>(0);
  const reelWheelLockRef = useRef<number>(0);
  const reelCaptionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profileReelVideoRef = useRef<HTMLVideoElement | null>(null);
  const profileReelLayerRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const profileReelVoiceRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const profileReelFallbackClockRef = useRef<number>(0);

  const activeProfileReelVid =
    profileReelList && profileReelList[profileReelIndex] ? profileReelList[profileReelIndex] : null;
  const activeProfileReelMix = useMemo(
    () => (activeProfileReelVid ? computeVideoAudioMix(activeProfileReelVid) : null),
    [activeProfileReelVid]
  );

  const stopProfileReelAudio = (resetTime = false) => {
    Object.values(profileReelLayerRefs.current).forEach((el) => {
      if (!el) return;
      try {
        el.pause();
        if (resetTime) el.currentTime = 0;
      } catch {}
    });
    Object.values(profileReelVoiceRefs.current).forEach((el) => {
      if (!el) return;
      try {
        el.pause();
        if (resetTime) el.currentTime = 0;
      } catch {}
    });
  };

  useEffect(() => {
    setProfileReelPaused(false);
    setProfileReelCaptionOpen(false);
    profileReelFallbackClockRef.current = 0;
    audioService.stopAllAudioImmediate();
    if (reelCaptionTimerRef.current) {
      clearTimeout(reelCaptionTimerRef.current);
      reelCaptionTimerRef.current = null;
    }
    return () => {
      stopProfileReelAudio(true);
      if (profileReelVideoRef.current) {
        try {
          profileReelVideoRef.current.pause();
          profileReelVideoRef.current.muted = true;
        } catch {}
      }
    };
  }, [profileReelIndex, profileReelList, activeProfileReelVid?.id]);

  useEffect(() => {
    const vidEl = profileReelVideoRef.current;
    if (!activeProfileReelVid || !activeProfileReelMix) {
      stopProfileReelAudio(true);
      return;
    }
    if (vidEl) {
      vidEl.playbackRate = activeProfileReelVid.playbackRate || 1;
      vidEl.muted = profileReelPaused || activeProfileReelMix.isOriginalMuted;
      vidEl.volume = activeProfileReelMix.originalVolume;
      if (profileReelPaused) {
        vidEl.pause();
      } else {
        vidEl.play().catch(() => {
          if (!vidEl.muted) {
            vidEl.muted = true;
            vidEl.play().catch(() => {});
          }
        });
      }
    }

    const hasAdded =
      activeProfileReelMix.resolvedLayers.length > 0 ||
      activeProfileReelMix.resolvedVoiceovers.length > 0;
    if (!hasAdded) return;
    if (profileReelPaused) {
      stopProfileReelAudio(false);
      return;
    }

    const maxLayerEnd = activeProfileReelMix.resolvedLayers.reduce(
      (m, l) => Math.max(m, l.startSec + Math.max(0.5, l.trimEndSec - l.trimStartSec)),
      0
    );
    const loopCap = Math.max(activeProfileReelVid.totalDurationSec || 0, maxLayerEnd, 4);

    const tick = () => {
      let clockSec = profileReelFallbackClockRef.current;
      const v = profileReelVideoRef.current;
      if (activeProfileReelMix.isVideoMedia && v && Number.isFinite(v.currentTime)) {
        clockSec = v.currentTime;
        profileReelFallbackClockRef.current = clockSec;
      } else {
        profileReelFallbackClockRef.current = (profileReelFallbackClockRef.current + 0.1) % loopCap;
        clockSec = profileReelFallbackClockRef.current;
      }

      activeProfileReelMix.resolvedLayers.forEach((layer) => {
        const el = profileReelLayerRefs.current[layer.id];
        if (!el) return;
        const activeLen = Math.max(0.5, layer.trimEndSec - layer.trimStartSec);
        const layerEnd = layer.startSec + activeLen;
        if (clockSec < layer.startSec || clockSec > layerEnd) {
          if (!el.paused) el.pause();
          return;
        }
        const localElapsed = Math.max(0, clockSec - layer.startSec);
        el.volume = Math.min(
          1,
          Math.max(0, (layer.volume / 100) * activeProfileReelMix.addedMasterVolume)
        );
        el.playbackRate = activeProfileReelVid.playbackRate || 1;
        const rawTarget = layer.trimStartSec + localElapsed;
        const safeTarget =
          Number.isFinite(el.duration) && el.duration > 0.2 ? rawTarget % el.duration : rawTarget;
        if (Math.abs(el.currentTime - safeTarget) > 0.45) {
          try {
            el.currentTime = safeTarget;
          } catch {}
        }
        if (el.paused) el.play().catch(() => {});
      });

      activeProfileReelMix.resolvedVoiceovers.forEach((vo) => {
        const el = profileReelVoiceRefs.current[vo.id];
        if (!el) return;
        if (clockSec < vo.startSec || clockSec > vo.startSec + vo.durationSec) {
          if (!el.paused) el.pause();
          return;
        }
        el.volume = 0.95;
        el.playbackRate = activeProfileReelVid.playbackRate || 1;
        const targetTime = Math.max(0, clockSec - vo.startSec);
        if (Math.abs(el.currentTime - targetTime) > 0.45) {
          try {
            el.currentTime = targetTime;
          } catch {}
        }
        if (el.paused) el.play().catch(() => {});
      });
    };

    tick();
    const tid = window.setInterval(tick, 100);
    return () => {
      window.clearInterval(tid);
      stopProfileReelAudio(false);
    };
  }, [activeProfileReelVid, activeProfileReelMix, profileReelPaused]);

  useEffect(() => {
    const handleVisibilityOrExit = () => {
      if (readBackgroundPlaybackPreference()) return;
      if (document.visibilityState !== 'visible') {
        setProfileReelPaused(true);
        setHighlightPaused(true);
        audioService.stopAllAudioImmediate();
        pauseAllDomMediaElements();
      }
    };
    const handlePageHide = () => {
      if (readBackgroundPlaybackPreference()) return;
      setProfileReelPaused(true);
      setHighlightPaused(true);
      audioService.stopAllAudioImmediate();
      pauseAllDomMediaElements();
    };
    document.addEventListener('visibilitychange', handleVisibilityOrExit);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrExit);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  useEffect(() => {
    onProfileReelWatchingChange?.(Boolean(profileReelList) && !profileReelPaused);
  }, [profileReelList, profileReelPaused, onProfileReelWatchingChange]);

  useEffect(() => {
    return () => {
      onProfileReelWatchingChange?.(false);
      if (reelCaptionTimerRef.current) clearTimeout(reelCaptionTimerRef.current);
    };
  }, [onProfileReelWatchingChange]);

  // Stats Modal (Followers / Following / Likes)
  const [statsModalType, setStatsModalType] = useState<'following' | 'followers' | 'likes' | null>(null);
  const [statsSearch, setStatsSearch] = useState('');

  // Story Viewer Modal (Highlights) & User Stories Pro Studio Modal
  const [activeStoryGroup, setActiveStoryGroup] = useState<HighlightStory | null>(null);
  const [storyIndex, setStoryIndex] = useState(0);
  const [storyProgress, setStoryProgress] = useState(0);
  const [highlightPaused, setHighlightPaused] = useState(false);
  const [highlightLikedMap, setHighlightLikedMap] = useState<Record<string, boolean>>({});
  const [highlightSavedMap, setHighlightSavedMap] = useState<Record<string, boolean>>({});
  const [highlightRepliesMap, setHighlightRepliesMap] = useState<Record<string, { sender: string; text: string; time: string }[]>>({});
  const [highlightReplyOpen, setHighlightReplyOpen] = useState(false);
  const [highlightReplyText, setHighlightReplyText] = useState('');
  const [userStories, setUserStories] = useState<SariStoryRecord[]>(() => readStoredProStories());
  const [isStoryModalOpen, setIsStoryModalOpen] = useState(false);
  const [storyModalMode, setStoryModalMode] = useState<'create' | 'view'>('create');
  const [selectedUserStoryId, setSelectedUserStoryId] = useState<string | null>(null);

  useEffect(() => {
    const syncStories = () => {
      queueMicrotask(() => {
        setUserStories(readStoredProStories());
      });
    };
    window.addEventListener(STORIES_PRO_UPDATED_EVENT, syncStories);
    window.addEventListener('storage', syncStories);
    return () => {
      window.removeEventListener(STORIES_PRO_UPDATED_EVENT, syncStories);
      window.removeEventListener('storage', syncStories);
    };
  }, []);

  // Follow lists
  const [followingList, setFollowingList] = useState<FollowUser[]>([
    { id: '1', name: 'استوديو الإبداع الرقمي', handle: 'Studio_Creative_X', avatar: '/src/assets/images/clean_media_studio_1795292281651.jpg', isFollowing: true, car: 'إنتاج مرئي ومونتاج' },
    { id: '2', name: 'د. نواف التقني', handle: 'Dr_Nawaf_Tech', avatar: SARI_NEUTRAL_AVATAR, isFollowing: true, car: 'العلوم والذكاء الاصطناعي' },
    { id: '3', name: 'متجر أناقة النخبة', handle: 'Elite_Accessories', avatar: '/src/assets/images/clean_luxury_watch_1795292281139.jpg', isFollowing: true, car: 'ساعات وإكسسوارات' },
    { id: '4', name: 'دار العود والعطور', handle: 'Oud_Gallery_X', avatar: '/src/assets/images/clean_oud_perfume_1795292281468.jpg', isFollowing: true, car: 'عطور وهدايا فاخرة' },
    { id: '5', name: 'مختبر الطاقة الحديثة', handle: 'Clean_Energy_X', avatar: '/src/assets/images/clean_solar_appliance_1795292280820.jpg', isFollowing: true, car: 'طاقة شمسية وتقنية' },
  ]);

  const [followersList, setFollowersList] = useState<FollowUser[]>([
    { id: 'f1', name: 'عبدالله السبيعي', handle: 'Abdullah_Media', avatar: SARI_NEUTRAL_AVATAR, isFollowing: true, car: 'صانع محتوى تقني' },
    { id: 'f2', name: 'نواف الدوسري', handle: 'Nawaf_Store', avatar: '/src/assets/images/clean_tech_smartphone_1795292280893.jpg', isFollowing: false, car: 'متجر إلكترونيات ذكية' },
    { id: 'f3', name: 'عمر التميمي', handle: 'Omar_Lens', avatar: '/src/assets/images/clean_tech_display_cam_1795292280885.jpg', isFollowing: true, car: 'تصوير ومونتاج احترافي' },
    { id: 'f4', name: 'رائد الهذلي', handle: 'Raed_Stories', avatar: '/src/assets/images/clean_leather_jacket_1795292281398.jpg', isFollowing: false, car: 'قصص وروايات صوتية' },
    { id: 'f5', name: 'سارة القحطاني', handle: 'Sara_Design_X', avatar: SARI_NEUTRAL_AVATAR, isFollowing: true, car: 'تصميم وأزياء معاصرة' },
  ]);

  // Highlights Data
  const highlights: HighlightStory[] = [
    {
      id: 'hl-1',
      title: 'استوديو الإبداع',
      emoji: '🎬',
      coverImage: '/src/assets/images/clean_media_studio_1795292281651.jpg',
      stories: [
        { image: '/src/assets/images/clean_media_studio_1795292281651.jpg', caption: 'كواليس تجهيز الإضاءة والتصوير السينمائي داخل استوديو ساري X ✨', car: 'استوديو التصوير 4K', speed: '60 FPS' },
        { image: '/src/assets/images/clean_tech_display_cam_1795292280885.jpg', caption: 'تجربة العدسات الواسعة ومعدات التسجيل الاحترافية 🎥', car: 'عدسة احترافية', speed: 'RAW Studio' },
      ],
    },
    {
      id: 'hl-2',
      title: 'مختبر التقنية',
      emoji: '📱',
      coverImage: '/src/assets/images/clean_tech_smartphone_1795292280893.jpg',
      stories: [
        { image: '/src/assets/images/clean_tech_smartphone_1795292280893.jpg', caption: 'مراجعة أحدث المعالجات الذكية ومقارنة سرعة الاستجابة ⚡', car: 'تقنية وذكاء اصطناعي', speed: '5G Pro' },
      ],
    },
    {
      id: 'hl-3',
      title: 'عالم الساعات',
      emoji: '⌚',
      coverImage: '/src/assets/images/clean_luxury_watch_1795292281139.jpg',
      stories: [
        { image: '/src/assets/images/clean_luxury_watch_1795292281139.jpg', caption: 'إصدارات مختارة من الساعات الميكانيكية في السوق المفتوح 💎', car: 'ساعات وإكسسوارات', speed: 'ضمان معتمد' },
      ],
    },
    {
      id: 'hl-4',
      title: 'ركن العطور',
      emoji: '🌿',
      coverImage: '/src/assets/images/clean_oud_perfume_1795292281468.jpg',
      stories: [
        { image: '/src/assets/images/clean_oud_perfume_1795292281468.jpg', caption: 'نفحات العود والعنبر الأصيل لعشاق الفخامة والهدايا الراقية ✨', car: 'عطور شرقية', speed: 'إصدار خاص' },
      ],
    },
    {
      id: 'hl-5',
      title: 'طاقة ذكية',
      emoji: '☀️',
      coverImage: '/src/assets/images/clean_solar_appliance_1795292280820.jpg',
      stories: [
        { image: '/src/assets/images/clean_solar_appliance_1795292280820.jpg', caption: 'حلول الطاقة النظيفة والأجهزة الموفّرة للمنازل والرحلات ⚡', car: 'أنظمة طاقة حديثة', speed: 'كفاءة عالية' },
      ],
    },
  ];

  // Local fallback profile state
  const [currentProfile, setCurrentProfile] = useState<UserProfile>(
    initialProfile || {
      name: 'مستخدم ساري X',
      handle: 'SariX_Member',
      avatar: SARI_NEUTRAL_AVATAR,
      bio: 'عضو في منصة ساري X | السوق المفتوح للمحتوى، المتاجر المستقلة، والخدمات الإبداعية.',
      phone: '',
      email: '',
      website: resolvePublicAppUrl(),
      instagram: 'sarix_market',
      youtube: 'SariX_Channel',
      twitter: 'SariX_User',
      tiktok: 'sari_x_reels',
      verified: true,
      badgeText: 'عضو ساري X',
      location: 'اليمن (Yemen)',
    }
  );

  React.useEffect(() => {
    if (initialProfile) {
      setCurrentProfile(initialProfile);
    }
  }, [initialProfile]);

  // Story Auto-progress
  React.useEffect(() => {
    if (!activeStoryGroup || highlightPaused || highlightReplyOpen) return;
    const interval = setInterval(() => {
      setStoryProgress((prev) => Math.min(100, prev + 2.5));
    }, 100);
    return () => clearInterval(interval);
  }, [activeStoryGroup, highlightPaused, highlightReplyOpen]);

  React.useEffect(() => {
    if (!activeStoryGroup || storyProgress < 100) return;
    if (storyIndex < activeStoryGroup.stories.length - 1) {
      setStoryIndex((idx) => idx + 1);
      setStoryProgress(0);
    } else {
      setActiveStoryGroup(null);
      setStoryIndex(0);
      setHighlightPaused(false);
      setStoryProgress(0);
    }
  }, [storyProgress, activeStoryGroup, storyIndex]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleSaveProfile = (updated: UserProfile) => {
    setCurrentProfile(updated);
    if (onUpdateProfile) {
      onUpdateProfile(updated);
    }
    showToast('تم تحديث الملف الشخصي والصورة بنجاح!');
  };

  const toggleFollowUser = (userId: string, isFromFollowing: boolean) => {
    if (isFromFollowing) {
      setFollowingList((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, isFollowing: !u.isFollowing } : u))
      );
    } else {
      setFollowersList((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, isFollowing: !u.isFollowing } : u))
      );
    }
    showToast('تم تحديث حالة المتابعة');
  };

  const garageCars: {
    sectorId: ReferenceSectorId;
    name: string;
    year: string;
    hp: string;
    acceleration: string;
    topSpeed: string;
    status: string;
    color: string;
    image: string;
  }[] = [
    {
      sectorId: 'sport_coupe',
      name: 'كوبيه رياضية أداء عالٍ',
      year: '2024',
      hp: '720 HP',
      acceleration: '3.1s',
      topSpeed: '325 km/h',
      status: 'السيارة الأساسية',
      color: 'Matte Obsidian Black',
      image: '/src/assets/images/modern_neutral_coupe_1797015457954.jpg',
    },
    {
      sectorId: 'luxury_suv',
      name: 'مركبة دفع رباعي فاخرة',
      year: '2025',
      hp: '800 HP',
      acceleration: '4.1s',
      topSpeed: '240 km/h',
      status: 'سيارة الرحلات والمغامرات',
      color: 'Emerald Desert Green',
      image: '/src/assets/images/modern_neutral_suv_1797015458219.jpg',
    },
    {
      sectorId: 'executive_sedan',
      name: 'سيدان تنفيذية فاخرة',
      year: '2025',
      hp: '621 HP',
      acceleration: '4.4s',
      topSpeed: '250 km/h',
      status: 'المقصورة الرئاسية',
      color: 'Two-Tone Obsidian / Diamond White',
      image: '/src/assets/images/modern_neutral_sedan_1797015458445.jpg',
    },
  ];

  const savedVideos = videos.filter((v) => v.isSaved);
  const likedVideos = videos.filter((v) => v.isLiked);
  const favoriteVideos = videos.slice(0, 3); // top curated favorites

  const openProfileVideoFeed = (list: VideoPost[], index: number) => {
    audioService.playClickSound();
    if (list.length === 0) return;
    if (list[index]) {
      recordVideoWatch(list[index]);
    }
    setProfileReelList(list);
    setProfileReelIndex(index);
  };

  const handleTabsTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 1) {
      tabTouchStartXRef.current = e.touches[0].clientX;
      tabTouchStartYRef.current = e.touches[0].clientY;
    }
  };

  const handleTabsTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - tabTouchStartXRef.current;
    const dy = e.changedTouches[0].clientY - tabTouchStartYRef.current;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 45) {
      const idx = PROFILE_TAB_ORDER.indexOf(activeSubTab);
      if (dx < -45 && idx < PROFILE_TAB_ORDER.length - 1) {
        audioService.playClickSound();
        setActiveSubTab(PROFILE_TAB_ORDER[idx + 1]);
      } else if (dx > 45 && idx > 0) {
        audioService.playClickSound();
        setActiveSubTab(PROFILE_TAB_ORDER[idx - 1]);
      }
    }
  };

  useEffect(() => {
    const onHardwareBack = (e: Event) => {
      if (e.defaultPrevented) return;
      if (isEditProfileOpen) {
        e.preventDefault();
        setIsEditProfileOpen(false);
        return;
      }
      if (referenceSectorId) {
        e.preventDefault();
        setReferenceSectorId(null);
        return;
      }
      if (profileReelList) {
        e.preventDefault();
        stopProfileReelAudio(true);
        setProfileReelList(null);
        onProfileReelWatchingChange?.(false);
        return;
      }
      if (activeSubTab !== 'videos') {
        e.preventDefault();
        setActiveSubTab('videos');
      }
    };
    window.addEventListener('sari:hardware-back', onHardwareBack);
    return () => window.removeEventListener('sari:hardware-back', onHardwareBack);
  }, [
    isEditProfileOpen,
    referenceSectorId,
    profileReelList,
    activeSubTab,
    onProfileReelWatchingChange,
  ]);

  return (
    <div className="w-full h-full bg-neutral-950 text-white overflow-y-auto no-scrollbar pb-24 relative">
      {/* Toast */}
      {toastMessage && (
        <div className="sticky top-14 left-4 right-4 z-40 mx-4 p-2.5 bg-neutral-900/95 border border-cyan-500 rounded-xl text-center text-xs font-bold text-cyan-300 shadow-xl animate-in fade-in">
          {toastMessage}
        </div>
      )}

      {/* Top Bar with Prominent Back Button */}
      <div className="sticky top-0 z-20 bg-neutral-950/90 backdrop-blur-md px-4 py-3 border-b border-neutral-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              onClick={onBack}
              className="py-1 px-2.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs text-white flex items-center gap-1 font-bold cursor-pointer transition-colors active:scale-95 mr-1"
              title="العودة للخلف"
            >
              <i className="fa-solid fa-arrow-right text-[11px] text-cyan-400" />
              <span>رجوع</span>
            </button>
          )}
          <SariXBrandEmblem size={22} />
          <span className="text-sm font-bold text-white truncate max-w-[140px]">{currentProfile.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold text-cyan-400 bg-cyan-950/80 border border-cyan-800 px-2 py-0.5 rounded-full">
            {currentProfile.badgeText}
          </span>
          <button
            onClick={onOpenSettings}
            className="w-8 h-8 rounded-full bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex items-center justify-center text-xs text-neutral-400 hover:text-white transition-colors cursor-pointer"
            title="الإعدادات والخصوصية"
          >
            <i className="fa-solid fa-gear" />
          </button>
        </div>
      </div>

      {/* Profile Cover Banner + Avatar Header */}
      <div className="relative border-b border-neutral-800/80 bg-neutral-950">
        {/* Prominent Full-Width Cover Banner */}
        <div
          className={`relative w-full overflow-hidden bg-neutral-950 transition-all duration-300 ${
            currentProfile.coverImage ? 'h-48 sm:h-52' : 'h-28 sm:h-32'
          }`}
        >
          {currentProfile.coverImage ? (
            <img
              src={currentProfile.coverImage}
              alt="غلاف الملف الشخصي"
              className="w-full h-full block object-cover object-center opacity-100"
            />
          ) : (
            <div
              aria-hidden="true"
              className="w-full h-full bg-linear-to-br from-[#0e1b30] via-[#131d2d] to-[#09090b]"
            />
          )}

          {!isReadOnlyProfile && (
            <button
              type="button"
              onClick={() => {
                setEditModalInitialTab('avatar');
                setIsEditProfileOpen(true);
              }}
              className="absolute top-3 right-3 z-20 px-2.5 py-1.5 rounded-xl bg-black/70 hover:bg-neutral-900 border border-white/15 hover:border-cyan-400/50 text-[11px] font-bold text-white flex items-center gap-1.5 cursor-pointer backdrop-blur-md shadow-lg transition-colors"
              title="تغيير صورة الغلاف أو الصورة الشخصية"
            >
              <i className="fa-solid fa-panorama text-cyan-400 text-[11px]" />
              <span>{currentProfile.coverImage ? 'تعديل الغلاف' : 'إضافة غلاف'}</span>
            </button>
          )}

          {/* Smart Session Time Corner Widget (Top Left, Isolated 1s tick) */}
          <SessionTimeCornerWidget
            fallbackSessionTime={sessionTime}
            onResetSessionTime={onResetSessionTime}
            onToast={showToast}
          />
        </div>

        {/* Overlapping Circular Avatar + Profile Identity Body */}
        <div className="px-5 pb-5 flex flex-col items-center text-center relative z-10 -mt-12">
          <div className="relative mb-3">
            <img
              src={resolveUserAvatar(currentProfile)}
              alt={currentProfile.name}
              className="w-24 h-24 rounded-full object-cover object-center bg-neutral-950 ring-4 ring-neutral-950 border-3 border-cyan-400 shadow-[0_8px_28px_rgba(0,0,0,0.85)] transition-all"
            />
            {!isReadOnlyProfile && (
              <button
                type="button"
                onClick={() => {
                  setEditModalInitialTab('avatar');
                  setIsEditProfileOpen(true);
                }}
                className="absolute -bottom-0.5 -right-0.5 w-8 h-8 bg-neutral-950 hover:bg-neutral-800 rounded-full flex items-center justify-center border-2 border-cyan-400 shadow-lg text-cyan-300 cursor-pointer"
                title="تغيير الصورة الشخصية والغلاف"
              >
                <i className="fa-solid fa-camera text-xs" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 mb-1">
            <h2 className="text-base font-black text-white">{currentProfile.name}</h2>
            {currentProfile.verified && (
              <i className="fa-solid fa-circle-check text-cyan-400 text-sm" />
            )}
          </div>
          <div className="text-xs font-mono text-neutral-400 mb-2">@{currentProfile.handle}</div>

          <p className="text-xs text-neutral-300 max-w-xs leading-relaxed mb-3">
            {currentProfile.bio}
          </p>

        {!isReadOnlyProfile && (!currentProfile.phone?.trim() || !currentProfile.email?.trim()) && (
          <button
            type="button"
            onClick={() => {
              setEditModalInitialTab('links');
              setIsEditProfileOpen(true);
            }}
            className="mb-3 px-3 py-1.5 rounded-xl bg-cyan-950/50 hover:bg-cyan-900/60 border border-cyan-500/40 text-[11px] font-bold text-cyan-200 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <i className="fa-solid fa-circle-plus text-cyan-400 text-[10px]" />
            <span>
              {!currentProfile.phone?.trim() && !currentProfile.email?.trim()
                ? 'أضف رقم الجوال أو البريد الإلكتروني لحسابك'
                : !currentProfile.phone?.trim()
                ? 'إضافة رقم الجوال (تم تخطيه مؤقتاً)'
                : 'إضافة البريد الإلكتروني (تم تخطيه مؤقتاً)'}
            </span>
          </button>
        )}

        {/* Linked Pages & Social Media Links */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 mb-4 max-w-xs">
          {currentProfile.website && (() => {
            const safeWebsiteUrl = resolveSafeProfileWebsiteUrl(currentProfile.website);
            if (!safeWebsiteUrl) return null;
            return (
              <a
                href={safeWebsiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-full bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/50 text-[11px] text-cyan-300 flex items-center gap-1 transition-colors"
              >
                <i className="fa-solid fa-link text-[10px]" />
                <span className="truncate max-w-[140px]">
                  {safeWebsiteUrl.replace(/^https?:\/\//, '')}
                </span>
              </a>
            );
          })()}

          {currentProfile.instagram && (
            <a
              href={`https://instagram.com/${currentProfile.instagram}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-7 h-7 rounded-full bg-neutral-900 hover:bg-pink-950/60 border border-neutral-800 hover:border-pink-500 text-pink-400 flex items-center justify-center text-xs transition-colors"
              title={`Instagram: @${currentProfile.instagram}`}
            >
              <i className="fa-brands fa-instagram" />
            </a>
          )}

          {currentProfile.youtube && (
            <a
              href={`https://youtube.com/@${currentProfile.youtube}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-7 h-7 rounded-full bg-neutral-900 hover:bg-red-950/60 border border-neutral-800 hover:border-red-500 text-red-400 flex items-center justify-center text-xs transition-colors"
              title={`YouTube: ${currentProfile.youtube}`}
            >
              <i className="fa-brands fa-youtube" />
            </a>
          )}

          {currentProfile.twitter && (
            <a
              href={`https://x.com/${currentProfile.twitter}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-7 h-7 rounded-full bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-white text-white flex items-center justify-center text-xs transition-colors"
              title={`X: @${currentProfile.twitter}`}
            >
              <i className="fa-brands fa-x-twitter" />
            </a>
          )}

          {currentProfile.tiktok && (
            <a
              href={`https://tiktok.com/@${currentProfile.tiktok}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-7 h-7 rounded-full bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-cyan-400 text-cyan-400 flex items-center justify-center text-xs transition-colors"
              title={`TikTok: @${currentProfile.tiktok}`}
            >
              <i className="fa-brands fa-tiktok" />
            </a>
          )}
        </div>

        {/* Interactive TikTok-style Counters Strip (Clickable to open Stats Modals) */}
        <div className="grid grid-cols-3 gap-6 py-2.5 px-4 rounded-2xl bg-neutral-900/80 border border-neutral-800 mb-4 w-full max-w-xs shadow-lg">
          <button
            onClick={() => setStatsModalType('following')}
            className="flex flex-col items-center group cursor-pointer hover:scale-105 transition-transform"
          >
            <div className="text-sm font-black text-white font-mono group-hover:text-cyan-400">142</div>
            <div className="text-[10px] text-neutral-400 group-hover:text-neutral-200">أتابِع</div>
          </button>

          <button
            onClick={() => setStatsModalType('followers')}
            className="flex flex-col items-center group cursor-pointer hover:scale-105 transition-transform border-x border-neutral-800 px-2"
          >
            <div className="text-sm font-black text-white font-mono group-hover:text-cyan-400">428.5K</div>
            <div className="text-[10px] text-neutral-400 group-hover:text-neutral-200">متابِعون</div>
          </button>

          <button
            onClick={() => setStatsModalType('likes')}
            className="flex flex-col items-center group cursor-pointer hover:scale-105 transition-transform"
          >
            <div className="text-sm font-black text-white font-mono group-hover:text-rose-400">3.2M</div>
            <div className="text-[10px] text-neutral-400 group-hover:text-neutral-200">الإعجابات</div>
          </button>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 w-full max-w-xs mb-3">
          {isReadOnlyProfile ? (
            <button
              type="button"
              onClick={onResetToMyProfile || onBack}
              className="flex-1 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black transition-transform active:scale-95 cursor-pointer shadow-md flex items-center justify-center gap-1.5"
            >
              <i className="fa-solid fa-user-check" />
              <span>العودة إلى ملفي الشخصي</span>
            </button>
          ) : (
            <button
              onClick={() => setIsEditProfileOpen(true)}
              className="flex-1 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black transition-transform active:scale-95 cursor-pointer shadow-md flex items-center justify-center gap-1.5"
            >
              <i className="fa-solid fa-user-pen" />
              <span>تعديل الملف الشخصي</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setActiveSubTab('activity');
              window.setTimeout(() => {
                tabsBarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 60);
            }}
            className="py-2 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-cyan-500/50 text-xs text-cyan-300 transition-colors cursor-pointer"
            title="سجل النشاط التاريخي"
          >
            <i className="fa-solid fa-clock-rotate-left" />
          </button>

          <button
            onClick={() => {
              navigator.clipboard?.writeText?.(window.location.href);
              showToast('تم نسخ رابط صفحة ساري X بنجاح!');
            }}
            className="py-2 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs text-neutral-300 transition-colors cursor-pointer"
            title="مشاركة الصفحة"
          >
            <i className="fa-solid fa-share-nodes" />
          </button>
        </div>

        {/* Circular Story Highlights Bar (شريط اللحظات والقصص البارزة) */}
        <div className="w-full max-w-xs mb-3 text-right">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-[11px] font-bold text-neutral-300">اللحظات البارزة والقصص</span>
            <span className="text-[9px] text-cyan-400 font-bold">
              {highlights.length + userStories.length} مجموعات
            </span>
          </div>
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-1 px-1">
            {/* Add Story Button */}
            {!isReadOnlyProfile && (
              <button
                type="button"
                onClick={() => {
                  setStoryModalMode('create');
                  setSelectedUserStoryId(null);
                  setIsStoryModalOpen(true);
                }}
                className="flex flex-col items-center gap-1 shrink-0 group cursor-pointer"
              >
                <div className="w-14 h-14 rounded-full border-2 border-dashed border-amber-500/80 bg-neutral-900 flex items-center justify-center text-amber-400 group-hover:bg-neutral-800 transition-colors">
                  <i className="fa-solid fa-plus text-sm" />
                </div>
                <span className="text-[10px] text-amber-300 font-bold">إضافة</span>
              </button>
            )}

            {/* Published Pro Stories */}
            {userStories.map((st) => {
              const stIsVideo =
                Boolean(st.mediaUrl) &&
                (st.kind === 'video' || isVideoMediaUrl(st.mediaUrl));
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setStoryModalMode('view');
                    setSelectedUserStoryId(st.id);
                    setIsStoryModalOpen(true);
                  }}
                  className="flex flex-col items-center gap-1 shrink-0 group cursor-pointer"
                >
                  <div className="relative w-14 h-14 rounded-full p-0.5 bg-gradient-to-tr from-amber-400 via-yellow-500 to-cyan-400 group-hover:scale-105 transition-transform shadow-md">
                    <div className="w-full h-full rounded-full overflow-hidden bg-zinc-950 p-0.5 flex items-center justify-center">
                      {st.mediaUrl && !stIsVideo ? (
                        <img
                          src={st.mediaUrl}
                          alt={st.caption}
                          className="w-full h-full object-cover rounded-full"
                          style={{
                            filter: `brightness(${st.brightness}%) contrast(${st.contrast}%)`,
                          }}
                        />
                      ) : st.mediaUrl && stIsVideo ? (
                        <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center text-amber-300">
                          <i className="fa-solid fa-film text-base" />
                        </div>
                      ) : (
                        <div className="w-full h-full rounded-full bg-gradient-to-br from-amber-500/30 to-zinc-900 flex items-center justify-center text-amber-300">
                          <i className="fa-solid fa-feather-pointed text-sm" />
                        </div>
                      )}
                    </div>
                    {st.isPinned && (
                      <span className="absolute -top-1 -left-1 text-[9px] bg-cyan-500 text-black font-black rounded-full px-1 shadow-md">
                        📌
                      </span>
                    )}
                    <span className="absolute -bottom-1 -right-1 text-[10px] bg-black/80 rounded-full px-1 border border-amber-500/40 text-amber-300">
                      {st.likes > 0 ? `♥${st.likes}` : st.savedToDevice ? '✓' : '✨'}
                    </span>
                  </div>
                  <span className="text-[10px] text-amber-200 font-bold truncate max-w-[64px]">
                    {st.isPinned ? `مثبّتة · ${st.postTitle || st.badge || st.caption}` : st.postTitle || st.badge || st.caption}
                  </span>
                </button>
              );
            })}

            {/* Highlights List */}
            {highlights.map((hl) => (
              <button
                key={hl.id}
                onClick={() => {
                  setActiveStoryGroup(hl);
                  setStoryIndex(0);
                  setStoryProgress(0);
                  setHighlightPaused(false);
                  setHighlightReplyOpen(false);
                }}
                className="flex flex-col items-center gap-1 shrink-0 group cursor-pointer"
              >
                <div className="relative w-14 h-14 rounded-full p-0.5 bg-gradient-to-tr from-amber-500 via-rose-500 to-cyan-400 group-hover:scale-105 transition-transform shadow-md">
                  <div className="w-full h-full rounded-full overflow-hidden bg-black p-0.5">
                    <img src={hl.coverImage} alt={hl.title} className="w-full h-full object-cover rounded-full" />
                  </div>
                  <span className="absolute -bottom-1 -right-1 text-xs">{hl.emoji}</span>
                </div>
                <span className="text-[10px] text-neutral-300 font-bold truncate max-w-[64px]">
                  {hl.title}
                </span>
              </button>
            ))}
          </div>

          {!isReadOnlyProfile && (
            <button
              type="button"
              onClick={() => {
                setStoryModalMode(userStories.length > 0 ? 'view' : 'create');
                setSelectedUserStoryId(userStories[0]?.id ?? null);
                setIsStoryModalOpen(true);
              }}
              className="mt-2 w-full flex items-center justify-between bg-zinc-900/90 hover:bg-zinc-800 border border-amber-500/40 px-3 py-2 rounded-xl transition cursor-pointer text-[11px]"
            >
              <span className="font-bold text-amber-300">
                {userStories.length > 0
                  ? `استعراض قصصك (${userStories.length}) أو إضافة قصة جديدة`
                  : 'افتح لإضافة قصة جديدة إلى لحظاتك المميزة'}
              </span>
              <span className="bg-amber-500 text-black font-bold px-2 py-0.5 rounded-lg text-[10px] shrink-0">
                + قصة
              </span>
            </button>
          )}
        </div>

        {/* Creator Monetization & LIVE Launch Strip */}
        <div className="grid grid-cols-2 gap-2 w-full max-w-xs">
          <button
            onClick={onOpenMonetization}
            className="p-2.5 rounded-xl bg-neutral-900/90 hover:bg-neutral-800 border border-amber-500/50 flex items-center justify-between text-right transition-colors cursor-pointer"
          >
            <div>
              <span className="text-[10px] text-amber-400 font-bold block">تحقيق الأرباح</span>
              <span className="text-xs font-mono font-black text-white">84,650 ر.س</span>
            </div>
            <div className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center text-xs">
              <i className="fa-solid fa-coins" />
            </div>
          </button>

          <button
            onClick={onOpenLiveStream}
            className="p-2.5 rounded-xl bg-red-950/40 hover:bg-red-950/70 border border-red-600/60 flex items-center justify-between text-right transition-colors cursor-pointer"
          >
            <div>
              <span className="text-[10px] text-red-400 font-bold block">بدء البث المباشر</span>
              <span className="text-xs font-bold text-white">Go LIVE 🔴</span>
            </div>
            <div className="w-6 h-6 rounded-lg bg-red-600 text-white flex items-center justify-center text-xs">
              <i className="fa-solid fa-tower-broadcast" />
            </div>
          </button>
        </div>

        {/* Super Reading Mode Toggle Card (وضع القراءة الفائق للتصفح الليلي) */}
        <div
          className={`w-full max-w-xs mt-2.5 p-3 rounded-2xl border transition-all duration-300 text-right ${
            isSuperReading
              ? 'bg-linear-to-l from-amber-950/35 via-neutral-950 to-cyan-950/30 border-amber-400/60 shadow-[0_0_24px_rgba(251,191,36,0.16)]'
              : 'bg-neutral-900/90 border-neutral-800 hover:border-neutral-700 shadow-lg'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-all duration-300 ${
                  isSuperReading
                    ? 'bg-amber-500/20 border-amber-400/70 text-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.3)]'
                    : 'bg-neutral-950 border-neutral-800 text-cyan-400'
                }`}
              >
                <i className={`fa-solid ${isSuperReading ? 'fa-moon' : 'fa-eye'} text-sm`} />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-black text-white">وضع القراءة الفائق</span>
                  <span
                    className={`text-[9px] font-black px-1.5 py-0.5 rounded-full border ${
                      isSuperReading
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                        : 'bg-neutral-950 border-neutral-700 text-neutral-400'
                    }`}
                  >
                    {isSuperReading ? 'مفعّل ليلاً' : 'قياسي'}
                  </span>
                </div>
                <p
                  className={`text-[10px] leading-snug mt-0.5 ${
                    isSuperReading ? 'text-neutral-100 font-medium' : 'text-neutral-400'
                  }`}
                >
                  يخفف سطوع الفيديو ويرفع تباين النصوص لراحة العين ليلاً
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isSuperReading}
              aria-label="تفعيل وضع القراءة الفائق"
              onClick={() => {
                audioService.playClickSound();
                const nextState = !isSuperReading;
                if (onToggleSuperReadingMode) {
                  onToggleSuperReadingMode();
                } else {
                  setLocalSuperReading(nextState);
                }
                showToast(
                  nextState
                    ? 'تم تفعيل وضع القراءة الفائق — إضاءة ليلية هادئة وتباين أعلى ✨'
                    : 'تم إيقاف وضع القراءة الفائق والعودة للسطوع القياسي'
                );
              }}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-all duration-300 cursor-pointer focus:outline-hidden ${
                isSuperReading
                  ? 'bg-linear-to-r from-amber-500 to-cyan-400 border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                  : 'bg-neutral-800 border-neutral-700 hover:border-neutral-600'
              }`}
            >
              <span
                className={`inline-flex h-5 w-5 items-center justify-center rounded-full bg-neutral-950 shadow-md transition-transform duration-300 ${
                  isSuperReading ? '-translate-x-6 text-amber-300' : '-translate-x-1 text-neutral-400'
                }`}
              >
                <i className={`fa-solid ${isSuperReading ? 'fa-star' : 'fa-circle'} text-[9px]`} />
              </span>
            </button>
          </div>
        </div>

        {/* Independent Partners & Audio Portal Card */}
        <div className="w-full max-w-xs mt-2.5 p-3 rounded-2xl bg-linear-to-l from-amber-950/40 via-neutral-900 to-neutral-950 border border-amber-500/40 shadow-xl text-right">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-black bg-amber-500 text-black px-1.5 py-0.2 rounded-xs">
                ساري X
              </span>
              <span className="text-[11px] font-black text-amber-300">
                بوابة اشتراكات السوق المفتوحة
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <SariXBrandEmblem size={18} glow={true} glowColor="amber" />
              <span className="w-5 h-5 rounded-md bg-neutral-900 border border-amber-500/40 text-amber-300 flex items-center justify-center text-[10px]">
                <i className="fa-solid fa-store" />
              </span>
              <span className="w-5 h-5 rounded-md bg-neutral-900 border border-emerald-500/40 text-emerald-300 flex items-center justify-center text-[10px]">
                <i className="fa-solid fa-shield-halved" />
              </span>
            </div>
          </div>

          <p className="text-[10px] text-neutral-300 leading-snug mb-2.5">
            منصة مفتوحة للاشتراك والترويج لجميع المجالات والأنشطة التجارية والمتاجر والخدمات في ساري X، مع صفحات عرض مستقلة.
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenSponsorsPortal?.('onboarding')}
              className="flex-1 py-1.5 px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-[11px] transition-transform active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
            >
              <span>دخول بوابة الاشتراكات</span>
              <i className="fa-solid fa-arrow-left text-[9px]" />
            </button>

            {onOpenAdvertiseMerchant && (
              <button
                type="button"
                onClick={() => onOpenAdvertiseMerchant('order')}
                className="py-1.5 px-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-[10px] transition-colors flex items-center justify-center gap-1 cursor-pointer"
                title="أعلن معنا / اشترك كتاجر"
              >
                <i className="fa-solid fa-bullhorn text-[10px]" />
                <span>أعلن معنا</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenSponsorsPortal?.('showcase')}
              className="py-1.5 px-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/40 text-cyan-300 font-bold text-[10px] transition-colors flex items-center justify-center gap-1 cursor-pointer"
              title="نافذة العروض والأنشطة"
            >
              <i className="fa-solid fa-store text-[10px]" />
              <span>العروض</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenSponsorsPortal?.('contact')}
              className="py-1.5 px-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-emerald-500/40 text-emerald-300 font-bold text-[10px] transition-colors flex items-center justify-center gap-1 cursor-pointer"
              title="تواصل الإدارة المباشر"
            >
              <i className="fa-solid fa-phone text-[10px]" />
              <span>تواصل</span>
            </button>
          </div>
        </div>

        <a
          href="https://sarix-dev.github.io/sari-x/privacy.html"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full max-w-xs mt-2 py-2 px-3 rounded-xl bg-neutral-900/70 hover:bg-neutral-900 border border-neutral-800 text-[11px] font-bold text-neutral-300 hover:text-cyan-300 flex items-center justify-between transition-colors"
        >
          <span>سياسة الخصوصية وإخلاء المسؤولية</span>
          <i className="fa-solid fa-arrow-up-right-from-square text-[10px] text-cyan-400" />
        </a>
        </div>
      </div>

      {/* Profile Tabs: مقاطعي, الإعجابات, المفضلة, المحفوظات, المرآب, سجل النشاط */}
      <div
        ref={tabsBarRef}
        className="flex items-center justify-around border-b border-neutral-800 bg-neutral-950 text-[11px] font-bold px-1 overflow-x-auto no-scrollbar"
      >
        <button
          onClick={() => setActiveSubTab('videos')}
          className={`flex items-center gap-1 py-3 px-2 border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeSubTab === 'videos'
              ? 'border-cyan-400 text-cyan-400'
              : 'border-transparent text-neutral-400 hover:text-white'
          }`}
          title="مقاطعي"
        >
          <i className="fa-solid fa-table-cells" />
          <span>مقاطعي ({videos.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('likes')}
          className={`flex items-center gap-1 py-3 px-2 border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeSubTab === 'likes'
              ? 'border-rose-400 text-rose-400'
              : 'border-transparent text-neutral-400 hover:text-white'
          }`}
          title="تسجيلات الإعجاب"
        >
          <i className="fa-solid fa-heart" />
          <span>الإعجابات ({likedVideos.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('favorites')}
          className={`flex items-center gap-1 py-3 px-2 border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeSubTab === 'favorites'
              ? 'border-amber-400 text-amber-400'
              : 'border-transparent text-neutral-400 hover:text-white'
          }`}
          title="المفضلة"
        >
          <i className="fa-solid fa-star" />
          <span>المفضلة ({favoriteVideos.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('saved')}
          className={`flex items-center gap-1 py-3 px-2 border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeSubTab === 'saved'
              ? 'border-cyan-400 text-cyan-400'
              : 'border-transparent text-neutral-400 hover:text-white'
          }`}
          title="المحفوظات"
        >
          <i className="fa-solid fa-bookmark" />
          <span>المحفوظات ({savedVideos.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('garage')}
          className={`flex items-center gap-1 py-3 px-2 border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeSubTab === 'garage'
              ? 'border-cyan-400 text-cyan-400'
              : 'border-transparent text-neutral-400 hover:text-white'
          }`}
          title="مرآب السيارات"
        >
          <i className="fa-solid fa-warehouse" />
          <span>المرآب ({garageCars.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('activity')}
          className={`flex items-center gap-1 py-3 px-2 border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeSubTab === 'activity'
              ? 'border-cyan-400 text-cyan-400'
              : 'border-transparent text-neutral-400 hover:text-white'
          }`}
          title="سجل النشاط التاريخي"
        >
          <i className="fa-solid fa-clock-rotate-left" />
          <span>سجل النشاط</span>
        </button>
      </div>

      {/* Swipeable Profile Tabs Container (Horizontal Swipe Right/Left) */}
      <div
        onTouchStart={handleTabsTouchStart}
        onTouchEnd={handleTabsTouchEnd}
        className="min-h-[340px]"
      >
        {/* Tab 1: Videos Grid */}
        {activeSubTab === 'videos' && (
          <div className="grid grid-cols-3 gap-1 p-1">
            {[...videos]
              .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)))
              .map((vid, idx, sortedArr) => (
                <div
                  key={vid.id}
                  onClick={() => openProfileVideoFeed(sortedArr, idx)}
                  className="relative aspect-9/16 bg-neutral-900 rounded-sm overflow-hidden cursor-pointer group"
                >
                  {isVideoMediaUrl(vid.mediaUrl, vid.mediaType) ? (
                    <video
                      src={vid.mediaUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <img
                      src={vid.mediaUrl}
                      alt={vid.carSpecs.model}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )}
                  {vid.isPinned && (
                    <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-amber-500 text-black text-[9px] font-black flex items-center gap-1 shadow-md pointer-events-none">
                      <i className="fa-solid fa-thumbtack text-[8px]" />
                      <span>مثبّت</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-1 right-1 left-1 flex items-center justify-between text-[10px] text-white font-mono pointer-events-none">
                    <span className="flex items-center gap-1">
                      <i className="fa-solid fa-heart text-red-500 text-[9px]" />
                      {formatCompactNumber(vid.likes)}
                    </span>
                    <span className="truncate max-w-[60px] text-[9px] text-neutral-400">
                      {vid.carSpecs.horsepower}
                    </span>
                  </div>
                </div>
              ))}
          </div>
        )}

        {/* Tab 2: Liked Videos */}
        {activeSubTab === 'likes' && (
          <div>
            {likedVideos.length === 0 ? (
              <div className="p-12 text-center text-xs text-neutral-500 space-y-2">
                <i className="fa-regular fa-heart text-2xl text-rose-500/60 block" />
                <span>لا توجد فيديوهات أعجبتك بعد. اضغط على أيقونة القلب على الفيديوهات!</span>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1 p-1">
                {likedVideos.map((vid, idx) => (
                  <div
                    key={vid.id}
                    onClick={() => openProfileVideoFeed(likedVideos, idx)}
                    className="relative aspect-9/16 bg-neutral-900 rounded-sm overflow-hidden cursor-pointer group"
                  >
                    {isVideoMediaUrl(vid.mediaUrl, vid.mediaType) ? (
                      <video
                        src={vid.mediaUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <img
                        src={vid.mediaUrl}
                        alt={vid.carSpecs.model}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none" />
                    <div className="absolute bottom-1 right-1 left-1 text-[10px] text-rose-400 font-mono flex items-center gap-1">
                      <i className="fa-solid fa-heart text-[9px]" />
                      <span>{formatCompactNumber(vid.likes)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Favorites */}
        {activeSubTab === 'favorites' && (
          <div className="p-2 space-y-2">
            <div className="text-[11px] font-bold text-amber-300 mb-1 px-1">
              ⭐ أفضل مقاطع وسيارات ساري X المختارة
            </div>
            <div className="grid grid-cols-3 gap-1">
              {favoriteVideos.map((vid, idx) => (
                <div
                  key={vid.id}
                  onClick={() => openProfileVideoFeed(favoriteVideos, idx)}
                  className="relative aspect-9/16 bg-neutral-900 rounded-sm overflow-hidden cursor-pointer group"
                >
                  {isVideoMediaUrl(vid.mediaUrl, vid.mediaType) ? (
                    <video
                      src={vid.mediaUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <img
                      src={vid.mediaUrl}
                      alt={vid.carSpecs.model}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute top-1 right-1 bg-amber-500/90 text-black px-1 rounded text-[8px] font-black">
                    مميّز
                  </div>
                  <div className="absolute bottom-1 right-1 left-1 text-[10px] text-amber-300 font-mono truncate">
                    {vid.carSpecs.model}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 4: Saved Videos */}
        {activeSubTab === 'saved' && (
          <div>
            {savedVideos.length === 0 ? (
              <div className="p-12 text-center text-xs text-neutral-500 space-y-2">
                <i className="fa-regular fa-bookmark text-2xl text-neutral-600 block" />
                <span>لا توجد فيديوهات محفوظة حتى الآن في مرآبك الشخصي.</span>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1 p-1">
                {savedVideos.map((vid, idx) => (
                  <div
                    key={vid.id}
                    onClick={() => openProfileVideoFeed(savedVideos, idx)}
                    className="relative aspect-9/16 bg-neutral-900 rounded-sm overflow-hidden cursor-pointer group"
                  >
                    {isVideoMediaUrl(vid.mediaUrl, vid.mediaType) ? (
                      <video
                        src={vid.mediaUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <img
                        src={vid.mediaUrl}
                        alt={vid.carSpecs.model}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none" />
                    <div className="absolute bottom-1 right-1 left-1 text-[10px] text-amber-400 font-mono">
                      <i className="fa-solid fa-bookmark text-[9px] ml-1" />
                      <span>محفوظ</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 5: Garage Cards */}
        {activeSubTab === 'garage' && (
          <div className="p-3 space-y-3">
            {garageCars.map((car, idx) => (
              <div
                key={idx}
                className="p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800 text-right overflow-hidden shadow-lg relative group"
              >
                <div className="relative h-32 rounded-xl overflow-hidden mb-2.5">
                  <img
                    src={car.image}
                    alt={car.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[9px] font-bold bg-cyan-950/90 text-cyan-400 border border-cyan-800">
                    {car.status}
                  </span>
                  <span className="absolute bottom-2 right-2 text-xs font-bold text-white">
                    {car.name} — فئة {car.year}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-1.5 rounded-lg bg-neutral-950 border border-neutral-800">
                    <span className="text-[9px] text-neutral-500 block">القوة</span>
                    <span className="text-xs font-mono font-bold text-white">{car.hp}</span>
                  </div>
                  <div className="p-1.5 rounded-lg bg-neutral-950 border border-neutral-800">
                    <span className="text-[9px] text-neutral-500 block">التسارع 0-100</span>
                    <span className="text-xs font-mono font-bold text-cyan-400">{car.acceleration}</span>
                  </div>
                  <div className="p-1.5 rounded-lg bg-neutral-950 border border-neutral-800">
                    <span className="text-[9px] text-neutral-500 block">السرعة القصوى</span>
                    <span className="text-xs font-mono font-bold text-amber-400">{car.topSpeed}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setReferenceSectorId(car.sectorId)}
                  className="mt-2.5 w-full py-1.5 rounded-xl bg-neutral-950 hover:bg-cyan-500 hover:text-black border border-neutral-800 text-[10px] font-bold text-cyan-400 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <i className="fa-solid fa-globe text-[10px]" />
                  <span>استعراض الدليل المرجعي للمركبة 🌐</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Tab 6: Historical Activity Log */}
        {activeSubTab === 'activity' && (
          <ActivityHistoryView
            videos={videos}
            onSelectVideo={onSelectVideo}
            onOpenMonetization={onOpenMonetization}
            onShowToast={showToast}
          />
        )}
      </div>

      {/* Stats Modal (Followers / Following / Likes Drawer) */}
      {statsModalType && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setStatsModalType(null)}
        >
          <div
            className="w-full max-w-[430px] max-h-[80vh] bg-neutral-950 border-t sm:border border-neutral-800 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl animate-in slide-in-from-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 border-b border-neutral-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setStatsModalType(null)}
                  className="py-1 px-2.5 rounded-lg bg-neutral-900 border border-neutral-700 text-xs text-white flex items-center gap-1 font-bold cursor-pointer"
                >
                  <i className="fa-solid fa-arrow-right text-[10px] text-cyan-400" />
                  <span>رجوع</span>
                </button>
                <h3 className="text-sm font-black text-white">
                  {statsModalType === 'following'
                    ? 'الحسابات التي أتابعها (142)'
                    : statsModalType === 'followers'
                    ? 'المتابعون (428.5K)'
                    : 'تسجيلات الإعجاب (3.2M)'}
                </h3>
              </div>
              <button
                onClick={() => setStatsModalType(null)}
                className="w-7 h-7 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs"
              >
                ✕
              </button>
            </div>

            {/* Search Input for followers/following */}
            {statsModalType !== 'likes' && (
              <div className="p-3 border-b border-neutral-800 bg-neutral-900/50">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white">
                  <i className="fa-solid fa-magnifying-glass text-neutral-400" />
                  <input
                    type="text"
                    value={statsSearch}
                    onChange={(e) => setStatsSearch(e.target.value)}
                    placeholder="ابحث بالاسم أو المعرف أو نوع السيارة..."
                    className="w-full bg-transparent focus:outline-hidden text-xs text-white"
                  />
                  {statsSearch && (
                    <button onClick={() => setStatsSearch('')} className="text-neutral-500 text-xs">
                      ✕
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* List Body */}
            <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-2">
              {statsModalType === 'likes' ? (
                /* Likes Summary and Breakdown */
                <div className="space-y-3 p-2 text-right">
                  <div className="p-4 rounded-2xl bg-linear-to-r from-rose-950/40 to-neutral-900 border border-rose-600/30 text-center">
                    <i className="fa-solid fa-heart text-3xl text-rose-500 mb-2 block" />
                    <div className="text-2xl font-black text-white font-mono">3,248,910</div>
                    <div className="text-xs text-neutral-400">إجمالي الإعجابات على مقاطع ساري X</div>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between p-2.5 rounded-xl bg-neutral-900 border border-neutral-800">
                      <span className="text-neutral-400">أعلى مقطع إعجاباً:</span>
                      <span className="font-bold text-cyan-400">استوديو الإبداع وصناعة المحتوى (1.4M)</span>
                    </div>
                    <div className="flex justify-between p-2.5 rounded-xl bg-neutral-900 border border-neutral-800">
                      <span className="text-neutral-400">إعجابات البث المباشر (LIVE):</span>
                      <span className="font-bold text-rose-400">890,200</span>
                    </div>
                    <div className="flex justify-between p-2.5 rounded-xl bg-neutral-900 border border-neutral-800">
                      <span className="text-neutral-400">شارات الإعجاب الذهبية:</span>
                      <span className="font-bold text-amber-400">VIP Creator Elite ⭐</span>
                    </div>
                  </div>
                </div>
              ) : (
                /* Followers / Following List */
                (statsModalType === 'following' ? followingList : followersList)
                  .filter(
                    (u) =>
                      u.name.toLowerCase().includes(statsSearch.toLowerCase()) ||
                      u.handle.toLowerCase().includes(statsSearch.toLowerCase()) ||
                      u.car.toLowerCase().includes(statsSearch.toLowerCase())
                  )
                  .map((u) => (
                    <div
                      key={u.id}
                      className="p-2.5 rounded-xl bg-neutral-900/60 border border-neutral-800/80 flex items-center justify-between gap-3 text-right"
                    >
                      <div className="flex items-center gap-2.5">
                        <img src={u.avatar} alt={u.name} className="w-10 h-10 rounded-full object-cover border border-neutral-700" />
                        <div>
                          <div className="text-xs font-bold text-white flex items-center gap-1">
                            <span>{u.name}</span>
                            <i className="fa-solid fa-circle-check text-cyan-400 text-[10px]" />
                          </div>
                          <div className="text-[10px] text-neutral-400 font-mono">@{u.handle}</div>
                          <div className="text-[9px] text-cyan-400 font-medium">{u.car}</div>
                        </div>
                      </div>

                      <button
                        onClick={() => toggleFollowUser(u.id, statsModalType === 'following')}
                        className={`py-1.5 px-3 rounded-xl text-xs font-bold cursor-pointer transition-all active:scale-95 ${
                          u.isFollowing
                            ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700'
                            : 'bg-cyan-500 hover:bg-cyan-400 text-black font-black'
                        }`}
                      >
                        {u.isFollowing ? 'تتابع' : 'رد المتابعة +'}
                      </button>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Story Viewer Modal */}
      {activeStoryGroup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-md p-0 sm:p-4 select-none"
          onClick={() => setActiveStoryGroup(null)}
        >
          <div
            className="relative w-full max-w-[430px] h-full sm:h-[90vh] bg-black sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl border border-neutral-800"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Story Top Progress Bars */}
            <div className="absolute top-3 left-3 right-3 z-30 flex items-center gap-1.5">
              {activeStoryGroup.stories.map((_, idx) => (
                <div key={idx} className="flex-1 h-1 bg-white/30 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-100"
                    style={{
                      width:
                        idx < storyIndex
                          ? '100%'
                          : idx === storyIndex
                          ? `${storyProgress}%`
                          : '0%',
                    }}
                  />
                </div>
              ))}
            </div>

            {/* Story Header */}
            <div className="absolute top-6 left-3 right-3 z-30 flex items-center justify-between text-white">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveStoryGroup(null)}
                  className="py-1 px-2.5 rounded-lg bg-black/60 backdrop-blur-md border border-white/20 text-xs text-white flex items-center gap-1 font-bold cursor-pointer mr-1"
                >
                  <i className="fa-solid fa-arrow-right text-[10px] text-cyan-400" />
                  <span>رجوع</span>
                </button>
                <img
                  src={activeStoryGroup.coverImage}
                  alt={activeStoryGroup.title}
                  className="w-8 h-8 rounded-full border border-cyan-400 object-cover"
                />
                <div className="text-right">
                  <div className="text-xs font-black">{activeStoryGroup.title} {activeStoryGroup.emoji}</div>
                  <div className="text-[10px] text-neutral-300">ساري العتيبي • منذ ساعتين</div>
                </div>
              </div>
              <button
                onClick={() => setActiveStoryGroup(null)}
                className="w-7 h-7 rounded-full bg-black/50 text-white flex items-center justify-center text-xs"
              >
                ✕
              </button>
            </div>

            {/* Story Visual & Tap Areas (Edges: Prev/Next, Center: Pause/Resume) */}
            <div className="relative flex-1 w-full h-full flex items-center justify-center">
              <img
                src={activeStoryGroup.stories[storyIndex].image}
                alt="Story"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/40 pointer-events-none" />

              {/* Center tap to pause/resume */}
              <div
                className="absolute inset-y-0 left-1/4 right-1/4 z-20 cursor-pointer"
                onClick={() => setHighlightPaused((p) => !p)}
              />
              {/* Right edge: next */}
              <div
                className="absolute inset-y-0 right-0 w-1/4 z-20 cursor-pointer"
                onClick={() => {
                  if (storyIndex < activeStoryGroup.stories.length - 1) {
                    setStoryIndex(storyIndex + 1);
                    setStoryProgress(0);
                  } else {
                    setActiveStoryGroup(null);
                  }
                }}
              />
              {/* Left edge: previous */}
              <div
                className="absolute inset-y-0 left-0 w-1/4 z-20 cursor-pointer"
                onClick={() => {
                  if (storyIndex > 0) {
                    setStoryIndex(storyIndex - 1);
                    setStoryProgress(0);
                  }
                }}
              />

              {highlightPaused && (
                <div className="absolute inset-0 z-20 bg-black/40 flex items-center justify-center pointer-events-none">
                  <span className="bg-amber-500 text-black font-black px-4 py-1.5 rounded-full text-xs shadow-lg">
                    متوقف مؤقتاً ⏸ — اضغط للمتابعة
                  </span>
                </div>
              )}

              {/* Story Bottom Content & Interactions */}
              {(() => {
                const hlKey = `${activeStoryGroup.id}-${storyIndex}`;
                const isHlLiked = Boolean(highlightLikedMap[hlKey]);
                const isHlSaved = Boolean(highlightSavedMap[hlKey]);
                const hlReplies = highlightRepliesMap[hlKey] || [];
                return (
                  <div className="absolute bottom-4 right-4 left-4 z-30 text-right space-y-2.5">
                    <div className="pointer-events-none space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-950/80 border border-cyan-500/80 text-cyan-300 text-xs font-mono font-bold">
                        <i className="fa-solid fa-gauge-high text-[10px]" />
                        <span>{activeStoryGroup.stories[storyIndex].speed}</span>
                        <span className="text-white/60">|</span>
                        <span>{activeStoryGroup.stories[storyIndex].car}</span>
                      </div>
                      <p className="text-sm font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] leading-relaxed">
                        {activeStoryGroup.stories[storyIndex].caption}
                      </p>
                    </div>

                    {hlReplies.length > 0 && (
                      <div className="space-y-1 max-h-20 overflow-y-auto no-scrollbar">
                        {hlReplies.map((r, idx) => (
                          <div key={idx} className="bg-black/75 border border-white/15 rounded-lg px-2.5 py-1 text-[11px] text-white flex justify-between">
                            <span><strong className="text-amber-300">{r.sender}:</strong> {r.text}</span>
                            <span className="text-zinc-400">{r.time}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setHighlightLikedMap((prev) => ({ ...prev, [hlKey]: !prev[hlKey] }))
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                            isHlLiked
                              ? 'bg-rose-500/30 text-rose-200 border-rose-400'
                              : 'bg-black/60 text-white border-white/25'
                          }`}
                        >
                          {isHlLiked ? '♥ معجب' : '♡ إعجاب'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHighlightSavedMap((prev) => ({ ...prev, [hlKey]: true }));
                            const imgSrc = activeStoryGroup.stories[storyIndex].image;
                            if (imgSrc) {
                              const link = document.createElement('a');
                              link.href = imgSrc;
                              link.download = `${hlKey}.jpg`;
                              document.body.appendChild(link);
                              link.click();
                              document.body.removeChild(link);
                            }
                            showToast('تم حفظ القصة بنجاح ✓');
                          }}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-black/60 text-emerald-300 border border-white/25 cursor-pointer"
                        >
                          {isHlSaved ? 'تم الحفظ ✓' : 'حفظ القصة'}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setHighlightReplyOpen((o) => !o);
                          setHighlightPaused(true);
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500 text-black cursor-pointer"
                      >
                        رد على القصة ↩
                      </button>
                    </div>

                    {highlightReplyOpen && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!highlightReplyText.trim()) return;
                          const time = new Date().toLocaleTimeString('ar-YE', {
                            hour: '2-digit',
                            minute: '2-digit',
                          });
                          setHighlightRepliesMap((prev) => ({
                            ...prev,
                            [hlKey]: [
                              ...(prev[hlKey] || []),
                              { sender: 'أنت', text: highlightReplyText.trim(), time },
                            ],
                          }));
                          setHighlightReplyText('');
                          setHighlightReplyOpen(false);
                          setHighlightPaused(false);
                          showToast('تم إرسال ردك على القصة ↩');
                        }}
                        className="flex gap-1.5"
                      >
                        <input
                          type="text"
                          value={highlightReplyText}
                          onChange={(e) => setHighlightReplyText(e.target.value)}
                          placeholder="اكتب ردك على القصة..."
                          className="flex-1 bg-black/80 border border-white/25 rounded-xl px-3 py-1.5 text-xs text-white"
                        />
                        <button
                          type="submit"
                          className="bg-amber-500 text-black font-bold px-3 rounded-xl text-xs cursor-pointer"
                        >
                          إرسال
                        </button>
                      </form>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Story Creator & Viewer Studio Modal */}
      {isStoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3"
          dir="rtl"
          onClick={() => setIsStoryModalOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[90vh] overflow-y-auto no-scrollbar rounded-2xl bg-zinc-950 border border-amber-500/30 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-3 bg-zinc-950/95 backdrop-blur-md border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <h3 className="text-sm font-black text-white">قصص ولحظات ساري X</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsStoryModalOpen(false)}
                className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer"
              >
                رجوع ✕
              </button>
            </div>
            <div className="p-3">
              <SariStoriesProSuite
                key={`${storyModalMode}-${selectedUserStoryId ?? 'none'}`}
                availablePosts={videos}
                authorName={currentProfile.name}
                initialEditorMode={storyModalMode === 'create' ? 'create' : 'closed'}
                initialStoryId={selectedUserStoryId}
                onNotify={showToast}
              />
            </div>
          </div>
        </div>
      )}

      {/* In-Profile Full-Screen Vertical Swipe Video Reel Modal */}
      {profileReelList && profileReelList[profileReelIndex] && (() => {
        const activeVid = profileReelList[profileReelIndex];
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-md p-0 sm:p-4 select-none"
            onClick={() => setProfileReelList(null)}
          >
            <div
              className="relative w-full max-w-[430px] h-full sm:h-[90vh] bg-black sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl border border-neutral-800 touch-pan-x"
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => {
                if (e.touches.length === 1) {
                  reelTouchStartYRef.current = e.touches[0].clientY;
                  reelTouchStartXRef.current = e.touches[0].clientX;
                }
              }}
              onTouchEnd={(e) => {
                if (e.changedTouches.length !== 1) return;
                const dy = e.changedTouches[0].clientY - reelTouchStartYRef.current;
                const dx = e.changedTouches[0].clientX - reelTouchStartXRef.current;
                if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 40) {
                  if (dy < -40 && profileReelIndex < profileReelList.length - 1) {
                    audioService.playClickSound();
                    setProfileReelIndex((prev) => prev + 1);
                  } else if (dy > 40 && profileReelIndex > 0) {
                    audioService.playClickSound();
                    setProfileReelIndex((prev) => prev - 1);
                  }
                }
              }}
              onWheel={(e) => {
                const now = Date.now();
                if (now - reelWheelLockRef.current < 550) return;
                if (e.deltaY > 35 && profileReelIndex < profileReelList.length - 1) {
                  reelWheelLockRef.current = now;
                  setProfileReelIndex((prev) => prev + 1);
                } else if (e.deltaY < -35 && profileReelIndex > 0) {
                  reelWheelLockRef.current = now;
                  setProfileReelIndex((prev) => prev - 1);
                }
              }}
            >
              {/* Top Bar with Prominent Back Button */}
              <div className="absolute top-3 left-3 right-3 z-30 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setProfileReelList(null)}
                  className="min-h-[40px] px-3 rounded-xl bg-black/65 backdrop-blur-md border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <i className="fa-solid fa-arrow-right text-[11px] text-cyan-400" />
                  <span>رجوع</span>
                </button>

                <span className="px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md border border-white/15 text-[10px] font-mono text-white">
                  {profileReelIndex + 1} / {profileReelList.length}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setProfileReelList(null);
                    onSelectVideo(activeVid.id);
                  }}
                  className="min-h-[40px] px-2.5 rounded-xl bg-cyan-500 text-black text-[10px] font-black cursor-pointer"
                >
                  فتح بالرئيسية
                </button>
              </div>

              {/* Tap Center to Pause/Play */}
              <div
                onClick={() => setProfileReelPaused((p) => !p)}
                className="relative flex-1 w-full h-full flex items-center justify-center cursor-pointer"
              >
                {(() => {
                  const baseFilter =
                    activeVid.filterStyle && activeVid.filterStyle !== 'none'
                      ? activeVid.filterStyle
                      : '';
                  const combinedFilter = baseFilter || undefined;

                  return isVideoMediaUrl(activeVid.mediaUrl, activeVid.mediaType) ? (
                    <video
                      key={activeVid.id}
                      ref={profileReelVideoRef}
                      src={activeVid.mediaUrl}
                      autoPlay={!profileReelPaused}
                      loop
                      muted={profileReelPaused || Boolean(activeProfileReelMix?.isOriginalMuted)}
                      playsInline
                      preload={reelPreloadStrategy}
                      data-video-quality={effectiveVideoQuality}
                      style={{
                        filter: combinedFilter,
                        transform: activeVid.transformStyle || undefined,
                      }}
                      className="w-full h-full object-cover transition-all duration-500"
                    />
                  ) : (
                    <img
                      src={activeVid.mediaUrl}
                      alt={activeVid.carSpecs.model}
                      style={{
                        filter: combinedFilter,
                        transform: activeVid.transformStyle || undefined,
                      }}
                      className={`w-full h-full object-cover transition-all duration-500 ${
                        profileReelPaused ? '' : activeVid.motionClass || ''
                      }`}
                    />
                  );
                })()}
                {activeProfileReelMix?.resolvedLayers.map((layer) => (
                  <audio
                    key={`${activeVid.id}-${layer.id}`}
                    ref={(el) => {
                      profileReelLayerRefs.current[layer.id] = el;
                    }}
                    src={layer.resolvedAudioUrl}
                    preload={reelPreloadStrategy}
                    className="hidden"
                  />
                ))}
                {activeProfileReelMix?.resolvedVoiceovers.map((vo) => (
                  <audio
                    key={`${activeVid.id}-${vo.id}`}
                    ref={(el) => {
                      profileReelVoiceRefs.current[vo.id] = el;
                    }}
                    src={vo.audioUrl}
                    preload={reelPreloadStrategy}
                    className="hidden"
                  />
                ))}
                <div
                  className={`absolute bottom-0 left-0 right-0 pointer-events-none transition-all duration-300 ${
                    isSuperReading
                      ? 'h-32 bg-gradient-to-t from-black/60 to-transparent'
                      : 'h-24 bg-gradient-to-t from-black/35 to-transparent'
                  }`}
                />

                {profileReelPaused && (
                  <div className="w-16 h-16 rounded-full bg-black/60 backdrop-blur-md border border-white/25 flex items-center justify-center text-white z-20">
                    <i className="fa-solid fa-play text-2xl mr-[-3px]" />
                  </div>
                )}
              </div>

              {/* Bottom Caption Overlay (Right above bottom, 4s auto-hide on tap) */}
              <div
                onClick={(e) => e.stopPropagation()}
                className={`absolute bottom-4 right-3 left-3 z-30 text-right space-y-1.5 ${
                  isSuperReading ? 'super-reading-text' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-white">@{activeVid.creator.handle}</span>
                  {!profileReelCaptionOpen && (
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        setProfileReelCaptionOpen(true);
                        if (reelCaptionTimerRef.current) clearTimeout(reelCaptionTimerRef.current);
                        reelCaptionTimerRef.current = setTimeout(() => {
                          setProfileReelCaptionOpen(false);
                        }, 4000);
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                        isSuperReading
                          ? 'bg-neutral-950/95 border-cyan-400/75 text-white'
                          : 'bg-black/65 border-white/20 text-cyan-300'
                      }`}
                    >
                      عرض الوصف
                    </button>
                  )}
                </div>

                {profileReelCaptionOpen && (
                  <div
                    className={`p-2.5 rounded-xl backdrop-blur-md border text-xs text-white animate-in fade-in ${
                      isSuperReading
                        ? 'bg-neutral-950/95 border-cyan-400/80 font-semibold'
                        : 'bg-black/80 border-cyan-500/40'
                    }`}
                  >
                    <p>{activeVid.caption}</p>
                  </div>
                )}

                <div
                  className={`flex items-center justify-between text-[10px] ${
                    isSuperReading ? 'text-white font-semibold' : 'text-neutral-300'
                  }`}
                >
                  <span>{activeVid.carSpecs.model}</span>
                  <span className="text-cyan-300 font-mono">اسحب للأعلى/للأسفل للتنقل ↕</span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Edit Profile Modal */}
      <EditProfileModal
        isOpen={isEditProfileOpen}
        onClose={() => {
          setIsEditProfileOpen(false);
          setEditModalInitialTab('info');
        }}
        profile={currentProfile}
        onSaveProfile={handleSaveProfile}
        initialTab={editModalInitialTab}
      />

      <InAppBrowserModal
        sectorId={referenceSectorId}
        onClose={() => setReferenceSectorId(null)}
      />
    </div>
  );
};
