/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { VideoPost, ActiveTab, FeedType, CommentItem, CommentReplyRef, UserProfile, VoiceCommentPayload } from './types.ts';
import { applyDocumentLanguageDirection, readStoredAppLanguage } from './utils/appLanguage.ts';
import { INITIAL_VIDEOS, formatCompactNumber } from './data/initialVideos.ts';
import { VideoPlayerCard } from './components/VideoPlayerCard.tsx';
import { CommentsModal } from './components/CommentsModal.tsx';
import { ShareModal } from './components/ShareModal.tsx';
import { SearchModal } from './components/SearchModal.tsx';
import { CreatePostModal } from './components/CreatePostModal.tsx';
import { DiscoverView } from './components/DiscoverView.tsx';
import { MessagesView } from './components/MessagesView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { MonetizationModal } from './components/MonetizationModal.tsx';
import { LiveStreamModal } from './components/LiveStreamModal.tsx';
import { SponsorsPortalModal } from './components/SponsorsPortalModal.tsx';
import { AdvertiseMerchantModal } from './components/AdvertiseMerchantModal.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { SariXBrandEmblem } from './components/SariXBrandEmblem.tsx';
import { MercedesPublishButton } from './components/MercedesPublishButton.tsx';
import { SariSplashScreen } from './components/SariSplashScreen.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import {
  AuthPortalModal,
  readAuthSession,
  SariAuthSession,
} from './components/AuthPortalModal.tsx';
import {
  SariHomeGateIcon,
  SariMarketGemIcon,
  SariMessagesWaveIcon,
  SariProfileCrownIcon,
} from './components/SariNavIcons.tsx';
import { audioService } from './services/audioService.ts';
import { aiService, AITelemetryReport } from './services/aiService.ts';
import { getCategoryMeta, SariPlatformConfig } from './config/sariPlatformConfig.ts';
import { isVideoMediaUrl } from './services/waveformService.ts';
import {
  OWNER_CONFIG_EVENT,
  OwnerQuickConfig,
  readOwnerQuickConfig,
} from './components/SariOwnerQuickPanel.tsx';
import { EmergencyLockScreen } from './components/EmergencyLockScreen.tsx';
import {
  EMERGENCY_STATE_EVENT,
  SariEmergencyState,
  fetchCentralEmergencyState,
  isOfficialOwnerIdentity,
  readEmergencyState,
  writeEmergencyState,
} from './utils/emergencySystem.ts';
import {
  SARI_FOUNDER_AVATAR,
  SARI_NEUTRAL_AVATAR,
  isFounderAccount,
  resolveUserAvatar,
} from './utils/avatarUtils.ts';
import { recordUserInteraction, recordVideoWatch } from './utils/activityHistory.ts';
import {
  pauseAllDomMediaElements,
  useBackgroundPlaybackPreference,
} from './utils/playbackPreferences.ts';
import { dispatchVideoInteractionPush } from './services/pushNotificationService.ts';
import {
  apiUrl,
  DEFAULT_LIVE_BACKEND_URL,
  resolvePublicAppUrl,
  resolveSafeProfileWebsiteUrl,
} from './config/apiConfig.ts';
import {
  deleteSharedPost,
  fetchSharedFeed,
  flushPendingSharedPosts,
  publishSharedPost,
  readCachedCloudPosts,
  registerSharedUser,
  subscribeSharedSyncEvents,
  syncSharedPostComment,
  syncSharedPostLike,
  updateSharedPost,
} from './services/sharedSyncService.ts';
import {
  flushSessionTimeSnapshot,
  incrementSessionTimeTick,
  readSessionTimeSnapshot,
  resetSessionTimeSnapshot,
} from './utils/sessionTimeTracker.ts';

const SARI_PROFILE_STORAGE_KEY = 'sari_x_user_profile';
const SARI_INTERACTION_BROADCAST_CHANNEL = 'sari_x_interactions_v1';
const SARI_SUPER_READING_STORAGE_KEY = 'sari_x_super_reading_mode';

function isCurrentUsersVideo(video: VideoPost, profile: UserProfile): boolean {
  return (
    video.creator.handle === profile.handle ||
    (isFounderAccount(profile) && video.creator.handle === 'Sari_Official')
  );
}

const DEFAULT_USER_PROFILE: UserProfile = {
  name: 'ساري العتيبي',
  handle: 'SariX_User',
  avatar: SARI_FOUNDER_AVATAR,
  bio: 'مؤسس منصة ساري X | السوق المفتوح للمحتوى، المتاجر المستقلة، والخدمات الإبداعية.',
  phone: '+966 50 123 8899',
  email: 'bdalkrymsary165@gmail.com',
  website: DEFAULT_LIVE_BACKEND_URL,
  instagram: 'sarix_market',
  youtube: 'SariX_Channel',
  twitter: 'SariX_User',
  tiktok: 'sari_x_reels',
  verified: true,
  badgeText: 'VIP Founder',
  location: 'اليمن (Yemen)',
};

export default function App() {
  const [videos, setVideos] = useState<VideoPost[]>(() => {
    const cachedCloud = readCachedCloudPosts();
    if (cachedCloud.length === 0) return INITIAL_VIDEOS;
    const cachedIds = new Set(cachedCloud.map((p) => p.id));
    return [...cachedCloud, ...INITIAL_VIDEOS.filter((v) => !cachedIds.has(v.id))];
  });
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [feedType, setFeedType] = useState<FeedType>('foryou');
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('sari_x_theme_mode');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore storage error
    }
    return 'dark';
  });

  const [ownerConfig, setOwnerConfig] = useState<OwnerQuickConfig>(() => readOwnerQuickConfig());
  const [emergencyState, setEmergencyState] = useState<SariEmergencyState>(() =>
    readEmergencyState()
  );

  useEffect(() => {
    applyDocumentLanguageDirection(readStoredAppLanguage());
    const syncOwner = () => setOwnerConfig(readOwnerQuickConfig());
    const syncEmergency = () => setEmergencyState(readEmergencyState());
    window.addEventListener(OWNER_CONFIG_EVENT, syncOwner);
    window.addEventListener(EMERGENCY_STATE_EVENT, syncEmergency);
    window.addEventListener('storage', syncOwner);
    window.addEventListener('storage', syncEmergency);

    fetchCentralEmergencyState().then((remote) => {
      if (remote) {
        setEmergencyState(remote);
      }
    });

    const emergencyPoll = window.setInterval(() => {
      fetchCentralEmergencyState().then((remote) => {
        if (remote) {
          setEmergencyState(remote);
        }
      });
    }, 15000);

    return () => {
      window.removeEventListener(OWNER_CONFIG_EVENT, syncOwner);
      window.removeEventListener(EMERGENCY_STATE_EVENT, syncEmergency);
      window.removeEventListener('storage', syncOwner);
      window.removeEventListener('storage', syncEmergency);
      window.clearInterval(emergencyPoll);
    };
  }, []);

  const [superReadingMode, setSuperReadingMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SARI_SUPER_READING_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (superReadingMode) {
      root.classList.add('super-reading-mode');
    } else {
      root.classList.remove('super-reading-mode');
    }
    try {
      localStorage.setItem(SARI_SUPER_READING_STORAGE_KEY, String(superReadingMode));
    } catch {
      // Ignore storage error
    }
  }, [superReadingMode]);

  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('sari_x_theme_mode', themeMode);
    } catch {
      // Ignore storage error
    }
  }, [themeMode]);

  // User Profile state (persisted in localStorage and synchronized across ProfileView, Settings, and Account)
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem(SARI_PROFILE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<UserProfile>;
        const merged = { ...DEFAULT_USER_PROFILE, ...parsed };
        return {
          ...merged,
          website: resolveSafeProfileWebsiteUrl(merged.website),
          avatar: resolveUserAvatar(merged),
        };
      }
    } catch {
      // Ignore malformed storage
    }
    return DEFAULT_USER_PROFILE;
  });

  const [viewingCreatorProfile, setViewingCreatorProfile] = useState<UserProfile | null>(null);

  const handleUpdateUserProfile = useCallback((updated: UserProfile) => {
    setCurrentUserProfile(updated);
    const payload = JSON.stringify(updated);
    try {
      localStorage.setItem(SARI_PROFILE_STORAGE_KEY, payload);
    } catch {
      try {
        localStorage.removeItem('sari_x_cloud_posts_cache_v1');
        localStorage.setItem(SARI_PROFILE_STORAGE_KEY, payload);
      } catch {
        // Ignore storage quota errors
      }
    }
  }, []);

  const videosRef = useRef(videos);
  videosRef.current = videos;
  const currentUserProfileRef = useRef(currentUserProfile);
  currentUserProfileRef.current = currentUserProfile;
  const interactionChannelRef = useRef<BroadcastChannel | null>(null);

  // Open target video when launched via PWA Push Notification URL or active SW notificationclick
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const videoId = params.get('videoId');
      const action = params.get('action');
      if (videoId) {
        const idx = videosRef.current.findIndex((v) => v.id === videoId);
        if (idx !== -1) {
          setFeedType('foryou');
          setCurrentVideoIndex(idx);
          setActiveTab('home');
          if (action === 'comment') {
            setIsCommentsOpen(true);
          }
        }
        window.history.replaceState({}, '', window.location.pathname);
      }
    }

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const onSwMessage = (event: MessageEvent) => {
        const data = event.data as
          | { type?: string; videoId?: string; interactionType?: 'like' | 'comment' }
          | undefined;
        if (data?.type !== 'SARI_PUSH_NOTIFICATION_CLICK' || !data.videoId) return;
        const idx = videosRef.current.findIndex((v) => v.id === data.videoId);
        if (idx !== -1) {
          setFeedType('foryou');
          setCurrentVideoIndex(idx);
          setActiveTab('home');
          setIsSettingsOpen(false);
          if (data.interactionType === 'comment') {
            setIsCommentsOpen(true);
          }
        }
      };
      navigator.serviceWorker.addEventListener('message', onSwMessage);
      return () => {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      };
    }
  }, []);

  // Real-time cross-tab interaction channel to push notifications when another user/tab likes or comments on user's video
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(SARI_INTERACTION_BROADCAST_CHANNEL);
    interactionChannelRef.current = channel;
    channel.onmessage = (event: MessageEvent) => {
      const msg = event.data as
        | {
            type?: 'like' | 'comment';
            videoId?: string;
            actorName?: string;
            actorHandle?: string;
            commentText?: string;
          }
        | undefined;
      if (!msg?.type || !msg.videoId || !msg.actorHandle) return;
      if (msg.actorHandle === currentUserProfileRef.current.handle) return;
      const target = videosRef.current.find((v) => v.id === msg.videoId);
      if (!target) return;
      if (isCurrentUsersVideo(target, currentUserProfileRef.current)) {
        dispatchVideoInteractionPush({
          type: msg.type,
          video: target,
          actorName: msg.actorName || msg.actorHandle,
          actorHandle: msg.actorHandle,
          commentText: msg.commentText,
        }).catch(() => {});
      }
    };
    return () => {
      channel.close();
      interactionChannelRef.current = null;
    };
  }, []);

  const notifyCreatorOnInteraction = useCallback(
    (params: {
      type: 'like' | 'comment';
      video: VideoPost;
      commentText?: string;
    }) => {
      const actorHandle = currentUserProfileRef.current.handle || 'SariX_User';
      const actorName = currentUserProfileRef.current.name || 'مستخدم ساري X';
      if (actorHandle === params.video.creator.handle) return;

      interactionChannelRef.current?.postMessage({
        type: params.type,
        videoId: params.video.id,
        actorName,
        actorHandle,
        commentText: params.commentText,
      });

      fetch(apiUrl('/api/push/notify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: params.type,
          videoId: params.video.id,
          videoTitle: params.video.postTitle || params.video.carSpecs?.model || 'مقطع على ساري X',
          actorName,
          actorHandle,
          ownerHandle: params.video.creator.handle,
          commentText: params.commentText,
        }),
      }).catch(() => {});
    },
    []
  );

  const syncFeedNowRef = useRef<() => Promise<void>>(async () => {});

  // Shared cross-device feed sync (flush pending queue + fetch server snapshot + listen to live SSE events)
  useEffect(() => {
    let active = true;

    const mergeIncomingPostWithLocal = (
      localPost: VideoPost | undefined,
      incomingPost: VideoPost
    ): VideoPost => {
      if (!localPost) return incomingPost;

      const localHasPlayableVideo =
        localPost.mediaType === 'video' &&
        isVideoMediaUrl(localPost.mediaUrl, localPost.mediaType);
      const localHasActiveBlobVideo =
        localHasPlayableVideo && localPost.mediaUrl.startsWith('blob:');
      const incomingHasPlayableVideo =
        incomingPost.mediaType === 'video' &&
        isVideoMediaUrl(incomingPost.mediaUrl, incomingPost.mediaType);

      // Keep local blob playback smooth during active session while syncing metadata
      if (localHasActiveBlobVideo || (localHasPlayableVideo && !incomingHasPlayableVideo)) {
        return {
          ...incomingPost,
          mediaUrl: localPost.mediaUrl,
          mediaType: localPost.mediaType,
          posterUrl: localPost.posterUrl || incomingPost.posterUrl,
        };
      }

      if (
        localPost.mediaUrl === incomingPost.mediaUrl &&
        localPost.mediaType === incomingPost.mediaType &&
        localPost.likes === incomingPost.likes &&
        localPost.commentsCount === incomingPost.commentsCount &&
        localPost.isPinned === incomingPost.isPinned &&
        localPost.privacy === incomingPost.privacy &&
        localPost.playbackRate === incomingPost.playbackRate
      ) {
        return localPost;
      }

      return incomingPost;
    };

    const applySnapshot = async () => {
      await flushPendingSharedPosts();
      const snap = await fetchSharedFeed();
      if (!active || !snap) return;
      const deletedSet = new Set(snap.deletedIds || []);
      setVideos((prev) => {
        const prevById = new Map(prev.map((item) => [item.id, item]));
        const snapPostIds = new Set((snap.posts || []).map((sp) => sp.id));
        const mergedMap = new Map<string, VideoPost>();
        let changed = false;

        for (const p of snap.posts || []) {
          if (!deletedSet.has(p.id)) {
            mergedMap.set(p.id, mergeIncomingPostWithLocal(prevById.get(p.id), p));
          }
        }
        for (const v of prev) {
          if (deletedSet.has(v.id)) {
            changed = true;
            continue;
          }
          if (!mergedMap.has(v.id)) {
            mergedMap.set(v.id, v);
          }
        }

        const nextList = Array.from(mergedMap.values()).map((v) => {
          const prevItem = prevById.get(v.id);
          const candidate = prevItem && !snapPostIds.has(v.id) ? prevItem : v;
          const stats = snap.interactions?.[v.id];

          let resolved = candidate;
          if (stats) {
            const existingCommentIds = new Set(candidate.comments.map((c) => c.id));
            const freshComments = (stats.comments || []).filter((c) => !existingCommentIds.has(c.id));
            const baseLikes = INITIAL_VIDEOS.find((iv) => iv.id === v.id)?.likes ?? candidate.likes;
            const targetLikes = Math.max(0, baseLikes + (stats.likesDelta || 0));
            const likesChanged = stats.likesDelta ? targetLikes !== candidate.likes : false;

            if (likesChanged || freshComments.length > 0) {
              resolved = {
                ...candidate,
                likes: likesChanged ? targetLikes : candidate.likes,
                comments:
                  freshComments.length > 0
                    ? [...freshComments, ...candidate.comments]
                    : candidate.comments,
                commentsCount:
                  freshComments.length > 0
                    ? candidate.commentsCount + freshComments.length
                    : candidate.commentsCount,
              };
            }
          }

          if (!prevItem || prevItem !== resolved) {
            changed = true;
          }
          return resolved;
        });

        if (!changed && nextList.length === prev.length && nextList.every((item, i) => item === prev[i])) {
          return prev;
        }
        return nextList;
      });
    };

    syncFeedNowRef.current = applySnapshot;
    applySnapshot();

    const unsubscribe = subscribeSharedSyncEvents((event) => {
      if (!active) return;
      if (event.type === 'post_created') {
        setVideos((prev) => {
          const existingLocal = prev.find((p) => p.id === event.post.id);
          const safePost = mergeIncomingPostWithLocal(existingLocal, event.post);
          if (existingLocal && existingLocal === safePost && prev[0]?.id === safePost.id) {
            return prev;
          }
          return [safePost, ...prev.filter((p) => p.id !== event.post.id)];
        });
      } else if (event.type === 'post_updated') {
        setVideos((prev) =>
          prev.map((p) =>
            p.id === event.post.id ? mergeIncomingPostWithLocal(p, event.post) : p
          )
        );
      } else if (event.type === 'post_deleted') {
        setVideos((prev) => prev.filter((p) => p.id !== event.postId));
      } else if (event.type === 'post_liked') {
        setVideos((prev) =>
          prev.map((v) => {
            if (v.id !== event.postId) return v;
            const baseLikes = INITIAL_VIDEOS.find((iv) => iv.id === v.id)?.likes ?? 1;
            return {
              ...v,
              likes: Math.max(0, baseLikes + event.likesDelta),
            };
          })
        );
      } else if (event.type === 'post_commented') {
        setVideos((prev) =>
          prev.map((v) => {
            if (v.id !== event.postId) return v;
            if (v.comments.some((c) => c.id === event.comment.id)) return v;
            return {
              ...v,
              comments: [event.comment, ...v.comments],
              commentsCount: v.commentsCount + 1,
            };
          })
        );
      } else if (event.type === 'emergency_state' && event.emergencyState) {
        const synced = writeEmergencyState(event.emergencyState);
        setEmergencyState(synced);
      }
    });

    const onOnlineOrVisible = () => {
      if (document.visibilityState === 'visible') {
        applySnapshot();
      }
    };
    window.addEventListener('online', applySnapshot);
    document.addEventListener('visibilitychange', onOnlineOrVisible);

    const fallbackPoll = window.setInterval(applySnapshot, 9000);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('online', applySnapshot);
      document.removeEventListener('visibilitychange', onOnlineOrVisible);
      window.clearInterval(fallbackPoll);
    };
  }, []);

  // Modals & Onboarding state
  const [authSession, setAuthSession] = useState<SariAuthSession | null>(() => readAuthSession());
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [feedSyncToast, setFeedSyncToast] = useState<string | null>(null);
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsInitialScreen, setSettingsInitialScreen] = useState<string | null>(null);
  const [isMonetizationOpen, setIsMonetizationOpen] = useState(false);
  const [isLiveStreamOpen, setIsLiveStreamOpen] = useState(false);
  const [isSponsorsPortalOpen, setIsSponsorsPortalOpen] = useState(false);
  const [sponsorsPortalTab, setSponsorsPortalTab] = useState<'onboarding' | 'showcase' | 'contact'>('onboarding');
  const [isAdvertiseMerchantOpen, setIsAdvertiseMerchantOpen] = useState(false);
  const [advertiseMerchantTab, setAdvertiseMerchantTab] = useState<'order' | 'orders_admin'>('order');
  const [isAiTelemetryModalOpen, setIsAiTelemetryModalOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const handleFinishSplash = useCallback(() => setShowSplash(false), []);

  const showFeedSyncMessage = useCallback((msg: string) => {
    setFeedSyncToast(msg);
    window.setTimeout(() => {
      setFeedSyncToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const handleAuthCompleted = useCallback(
    (session: SariAuthSession) => {
      setAuthSession(session);
      setIsAuthModalOpen(false);
      const prev = currentUserProfileRef.current;
      const founderMatch =
        session.email === 'bdalkrymsary165@gmail.com' ||
        session.phone.includes('50 123 8899') ||
        session.phone.includes('501238899');
      const nextHandle = founderMatch ? 'Sari_Official' : session.handle;
      const candidate: UserProfile = {
        ...prev,
        name: session.displayName || prev.name,
        handle: nextHandle,
        phone: session.phone || '',
        email: session.email || '',
        verified: founderMatch ? true : prev.verified,
        badgeText: founderMatch ? 'VIP Founder' : 'عضو ساري X',
      };
      const resolved: UserProfile = {
        ...candidate,
        avatar: resolveUserAvatar(candidate),
      };
      handleUpdateUserProfile(resolved);
      registerSharedUser({
        phone: session.phone || '',
        email: session.email || '',
        name: resolved.name,
        handle: resolved.handle,
        avatar: resolved.avatar,
      }).catch(() => {});
      const missingNotice =
        !session.phone || !session.email
          ? ' (تم الحفظ والتفعيل فوراً دون انتظار كود، ويمكنك استكمال الوسيلة الأخرى لاحقاً من الملف الشخصي)'
          : '';
      showFeedSyncMessage(`مرحباً ${resolved.name}، تم تفعيل حسابك ومزامنته ✓${missingNotice}`);
      syncFeedNowRef.current().catch(() => {});
    },
    [handleUpdateUserProfile, showFeedSyncMessage]
  );

  // AI Telemetry Diagnostics state
  const [aiReport, setAiReport] = useState<AITelemetryReport | null>(null);
  const [isLoadingAiReport, setIsLoadingAiReport] = useState<boolean>(false);

  // Per-Video Audio Mute/Unmute & Playback Lifecycle state
  const [isPlayingAudio, setIsPlayingAudio] = useState(true);
  const backgroundPlayback = useBackgroundPlaybackPreference();
  const [isAppHidden, setIsAppHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState !== 'visible' : false
  );

  // Smart Session Time (Tracked in ref/module so root App never re-renders every 1s)
  const [isProfileReelPlaying, setIsProfileReelPlaying] = useState(false);
  const initialSessionTimeSnapshot = useRef(readSessionTimeSnapshot());
  const isWatchingVideoNowRef = useRef(false);

  const handleResetSessionTime = useCallback(() => {
    resetSessionTimeSnapshot();
  }, []);

  // Filtered feed for the 4 tabs: 'tech' | 'community' | 'following' | 'foryou'
  const displayVideos = React.useMemo(() => {
    switch (feedType) {
      case 'following':
        return videos.filter((v) => v.isFollowing || v.creator.isFollowing);
      case 'community': {
        const communityFiltered = videos.filter(
          (v) =>
            v.isLiked ||
            v.isSaved ||
            v.comments.length > 0 ||
            v.category === 'stories_and_novels' ||
            v.category === 'wisdom_and_quotes' ||
            v.category === 'general_talents' ||
            v.category === 'entertainment_videos' ||
            v.tags.some((t) => ['المجتمع', 'السوق_المفتوح', 'سرد', 'حكم_وخواطر', 'الرياض'].some((w) => t.includes(w)))
        );
        return communityFiltered.length > 0 ? communityFiltered : videos;
      }
      case 'tech': {
        const techFiltered = videos.filter(
          (v) =>
            v.category === 'science_and_technology' ||
            v.tags.some((t) =>
              ['العلوم_والتقنية', 'الذكاء_الاصطناعي', 'تقنية', 'ابتكار', 'طاقة_شمسية', 'هندسة'].some((kw) =>
                t.includes(kw)
              )
            ) ||
            ['ذكاء', 'تقنية', 'طاقة', 'هواتف', 'هندسة', 'علم', 'برمجة', 'ابتكار'].some(
              (kw) => v.caption.includes(kw) || (v.postTitle || '').includes(kw)
            )
        );
        return techFiltered.length > 0 ? techFiltered : videos;
      }
      case 'foryou':
      default:
        return videos;
    }
  }, [videos, feedType]);

  // Reset video index when feed category tab changes
  useEffect(() => {
    setCurrentVideoIndex(0);
  }, [feedType]);

  const safeIndex = Math.min(currentVideoIndex, Math.max(0, displayVideos.length - 1));
  const currentVideo =
    feedType === 'following' && displayVideos.length === 0
      ? null
      : displayVideos[safeIndex] || videos[0];

  const isWatchingMainFeed =
    activeTab === 'home' &&
    Boolean(currentVideo) &&
    !showSplash &&
    !isSettingsOpen &&
    !isMonetizationOpen &&
    !isShareOpen &&
    !isCommentsOpen &&
    !isSearchOpen &&
    !isCreateOpen;
  const isWatchingVideoNow = isWatchingMainFeed || isLiveStreamOpen || (activeTab === 'profile' && isProfileReelPlaying);
  isWatchingVideoNowRef.current = isWatchingVideoNow;

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      incrementSessionTimeTick(isWatchingVideoNowRef.current);
    }, 1000);
    const onVisibilityOrPageHide = () => {
      if (document.visibilityState !== 'visible') {
        flushSessionTimeSnapshot();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityOrPageHide);
    window.addEventListener('pagehide', flushSessionTimeSnapshot);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityOrPageHide);
      window.removeEventListener('pagehide', flushSessionTimeSnapshot);
      flushSessionTimeSnapshot();
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'home' && currentVideo) {
      recordVideoWatch(currentVideo);
    }
  }, [activeTab, currentVideo?.id]);

  // Navigation between videos
  const handleNextVideo = useCallback(() => {
    if (safeIndex < displayVideos.length - 1) {
      setCurrentVideoIndex(safeIndex + 1);
    }
  }, [safeIndex, displayVideos.length]);

  const handlePrevVideo = useCallback(() => {
    if (safeIndex > 0) {
      setCurrentVideoIndex(safeIndex - 1);
    }
  }, [safeIndex]);

  // Dynamic Pulse Effect for Mercedes Logo in Telemetry sidebar when video changes
  const [logoPulseKey, setLogoPulseKey] = useState<number>(Date.now());
  const [isLogoPulsing, setIsLogoPulsing] = useState<boolean>(true);

  // Trigger pulse effect whenever currentVideoIndex or video changes
  useEffect(() => {
    setLogoPulseKey(Date.now());
    setIsLogoPulsing(true);
    const timer = setTimeout(() => {
      setIsLogoPulsing(false);
    }, 1500);
    return () => clearTimeout(timer);
  }, [currentVideoIndex]);

  const triggerManualPulse = () => {
    setLogoPulseKey(Date.now());
    setIsLogoPulsing(true);
    setTimeout(() => setIsLogoPulsing(false), 1500);
  };

  // AI Telemetry Diagnostics Handler
  const handleRunAITelemetry = async () => {
    if (!currentVideo) return;
    setIsLoadingAiReport(true);
    setIsAiTelemetryModalOpen(true);
    try {
      const report = await aiService.analyzeCarTelemetry(currentVideo.carSpecs);
      setAiReport(report);
    } catch {
      // Keep state resilient
    } finally {
      setIsLoadingAiReport(false);
    }
  };

  const isOverlayPageOpen =
    emergencyState.isEmergencyLocked ||
    isSettingsOpen ||
    isMonetizationOpen ||
    isLiveStreamOpen ||
    isSponsorsPortalOpen ||
    isAdvertiseMerchantOpen ||
    isSearchOpen ||
    isCreateOpen ||
    isAiTelemetryModalOpen;

  // 1) Stop audio immediately when scrolling/switching to a new video
  useEffect(() => {
    audioService.stopAllAudioImmediate();
  }, [currentVideo?.id]);

  // 2) Stop audio & video immediately when leaving the feed screen or switching tabs/pages (unless background playback is enabled)
  useEffect(() => {
    const leavingFeedScreen = activeTab !== 'home' || isOverlayPageOpen;
    if (leavingFeedScreen && (!backgroundPlayback || isLiveStreamOpen || isCreateOpen)) {
      audioService.stopAllAudioImmediate();
      if (activeTab !== 'profile') {
        pauseAllDomMediaElements();
      }
    }
  }, [activeTab, isOverlayPageOpen, isLiveStreamOpen, isCreateOpen, backgroundPlayback]);

  // 3) Stop audio & video immediately when minimizing, hiding, or switching away from the app (when background playback is off)
  useEffect(() => {
    const handleVisibilityChange = () => {
      const hidden = document.visibilityState !== 'visible';
      setIsAppHidden(hidden);
      if (hidden && !backgroundPlayback) {
        audioService.stopAllAudioImmediate();
        pauseAllDomMediaElements();
      }
    };
    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        setIsAppHidden(false);
      }
    };
    const handleBackgroundExit = () => {
      if (!backgroundPlayback) {
        audioService.stopAllAudioImmediate();
        pauseAllDomMediaElements();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pagehide', handleBackgroundExit);
    window.addEventListener('beforeunload', handleBackgroundExit);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pagehide', handleBackgroundExit);
      window.removeEventListener('beforeunload', handleBackgroundExit);
    };
  }, [backgroundPlayback]);

  // Per-video audio mute/unmute toggle (uses each video's own embedded + saved mix audio, never global synth)
  const handleToggleAudio = () => {
    audioService.stopAllAudioImmediate();
    setIsPlayingAudio((prev) => !prev);
  };

  // Like action
  const handleToggleLike = (id: string) => {
    const target = videos.find((v) => v.id === id);
    const nextLikedState = target ? !target.isLiked : true;
    syncSharedPostLike(id, nextLikedState);
    if (target && !target.isLiked) {
      recordUserInteraction({
        actionType: 'like',
        video: target,
        title: `أعجبت بـ ${target.postTitle || target.carSpecs.model}`,
        subtitle: `حساب @${target.creator.handle}`,
        statusLabel: 'إعجاب',
      });
      notifyCreatorOnInteraction({ type: 'like', video: target });
    }
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id === id) {
          const nextLiked = !v.isLiked;
          return {
            ...v,
            isLiked: nextLiked,
            likes: nextLiked ? v.likes + 1 : Math.max(0, v.likes - 1),
          };
        }
        return v;
      })
    );
  };

  // Save action
  const handleToggleSave = (id: string) => {
    const target = videos.find((v) => v.id === id);
    if (target && !target.isSaved) {
      recordUserInteraction({
        actionType: 'save',
        video: target,
        title: `حفظت ${target.postTitle || target.carSpecs.model} في المحفوظات`,
        subtitle: `حساب @${target.creator.handle}`,
        statusLabel: 'حفظ',
      });
    }
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id === id) {
          const nextSaved = !v.isSaved;
          return {
            ...v,
            isSaved: nextSaved,
            savesCount: nextSaved ? v.savesCount + 1 : Math.max(0, v.savesCount - 1),
          };
        }
        return v;
      })
    );
  };

  // Follow action
  const handleToggleFollow = (id: string) => {
    const target = videos.find((v) => v.id === id);
    if (target && !target.isFollowing) {
      recordUserInteraction({
        actionType: 'follow',
        video: target,
        title: `تابعت ${target.creator.name}`,
        subtitle: `@${target.creator.handle}`,
        statusLabel: 'متابعة',
        targetHandle: target.creator.handle,
      });
    }
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id === id) {
          const nextFollow = !v.isFollowing;
          return {
            ...v,
            isFollowing: nextFollow,
            creator: {
              ...v.creator,
              isFollowing: nextFollow,
            },
          };
        }
        return v;
      })
    );
  };

  // Add comment (text or voice clip with optional replyTo reference)
  const handleAddComment = (
    text: string,
    voice?: VoiceCommentPayload,
    replyTo?: CommentReplyRef
  ) => {
    if (!currentVideo) return;
    const isVoice = Boolean(voice?.audioUrl);
    const displayText = isVoice ? text.trim() || 'مقطع صوتي' : text;
    const durSec = voice ? Math.max(1, Math.round(voice.durationSec)) : 0;

    recordUserInteraction({
      actionType: 'comment',
      video: currentVideo,
      title: `علّقت على ${currentVideo.postTitle || currentVideo.carSpecs.model}`,
      subtitle: isVoice ? `مقطع صوتي (${durSec} ث)` : displayText,
      statusLabel: isVoice ? 'مقطع صوتي' : 'تعليق',
    });
    notifyCreatorOnInteraction({
      type: 'comment',
      video: currentVideo,
      commentText: isVoice ? `مقطع صوتي (${durSec} ث)` : displayText,
    });
    const newComment: CommentItem = {
      id: `c-user-${Date.now()}`,
      author: currentUserProfile.name || 'أنت (عضو VIP)',
      handle: currentUserProfile.handle || 'SariX_User',
      avatar:
        currentUserProfile.avatar ||
        (isFounderAccount(currentUserProfile) ? SARI_FOUNDER_AVATAR : SARI_NEUTRAL_AVATAR),
      text: displayText,
      time: 'الآن',
      likes: 0,
      isLiked: false,
      commentType: isVoice ? 'voice' : 'text',
      audioUrl: voice?.audioUrl,
      audioDurationSec: voice?.durationSec,
      audioPeaks: voice?.peaks,
      replyTo,
    };

    syncSharedPostComment(currentVideo.id, newComment);

    setVideos((prev) =>
      prev.map((v) => {
        if (v.id === currentVideo.id) {
          return {
            ...v,
            commentsCount: v.commentsCount + 1,
            comments: [newComment, ...v.comments],
          };
        }
        return v;
      })
    );
  };

  // Like comment
  const handleLikeComment = (commentId: string) => {
    if (!currentVideo) return;
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id === currentVideo.id) {
          return {
            ...v,
            comments: v.comments.map((c) => {
              if (c.id === commentId) {
                const nextLiked = !c.isLiked;
                return {
                  ...c,
                  isLiked: nextLiked,
                  likes: nextLiked ? c.likes + 1 : Math.max(0, c.likes - 1),
                };
              }
              return c;
            }),
          };
        }
        return v;
      })
    );
  };

  // Share increment
  const handleShareCompleted = () => {
    if (!currentVideo) return;
    recordUserInteraction({
      actionType: 'share',
      video: currentVideo,
      title: `شاركت ${currentVideo.postTitle || currentVideo.carSpecs.model}`,
      subtitle: `حساب @${currentVideo.creator.handle}`,
      statusLabel: 'مشاركة',
    });
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id === currentVideo.id) {
          return {
            ...v,
            sharesCount: v.sharesCount + 1,
          };
        }
        return v;
      })
    );
  };

  // Select video from search or discover
  const handleSelectVideo = (videoId: string) => {
    const index = videos.findIndex((v) => v.id === videoId);
    if (index !== -1) {
      setFeedType('foryou');
      setCurrentVideoIndex(index);
      setActiveTab('home');
    }
  };

  // Publish new reel or photo post & sync to shared cloud database
  const handlePublishPost = async (newPost: VideoPost) => {
    setVideos((prev) => [newPost, ...prev]);
    setFeedType('foryou');
    setCurrentVideoIndex(0);
    setActiveTab('home');
    setIsAppHidden(false);
    showFeedSyncMessage('جاري حفظ المنشور في قاعدة البيانات المشتركة...');

    const syncedPost = await publishSharedPost(newPost);
    if (syncedPost) {
      setVideos((prev) =>
        prev.map((item) => {
          if (item.id !== newPost.id) return item;
          // Preserve active local blob playback if present while adopting permanent metadata/poster
          if (item.mediaUrl.startsWith('blob:')) {
            return {
              ...syncedPost,
              mediaUrl: item.mediaUrl,
              mediaType: item.mediaType,
            };
          }
          return syncedPost;
        })
      );
      showFeedSyncMessage('✓ تم نشر المنشور ومشاركته مع جميع المستخدمين');
    } else {
      showFeedSyncMessage('تم النشر محلياً وسيتم رفعه للسيرفر تلقائياً عند توفر الاتصال');
    }
  };

  // Update reel fields (pin, privacy, speed, tags, boost, etc.) & sync
  const handleUpdateVideo = (id: string, patch: Partial<VideoPost>) => {
    setVideos((prev) =>
      prev.map((v) => (v.id === id ? { ...v, ...patch } : v))
    );
    updateSharedPost(id, patch);
  };

  // Delete reel from Settings or Share/Options Sheet
  const handleDeleteVideo = (id: string) => {
    deleteSharedPost(id);
    setVideos((prev) => {
      const next = prev.filter((v) => v.id !== id);
      setCurrentVideoIndex((idx) => Math.max(0, Math.min(idx, next.length - 1)));
      return next;
    });
  };

  // Safe ref snapshot for Android hardware backButton (placed after all state hooks to prevent TDZ)
  const backNavStateRef = useRef({
    showSplash,
    hasAuth: Boolean(authSession),
    isAuthModalOpen,
    isAiTelemetryModalOpen,
    isAdvertiseMerchantOpen,
    isSponsorsPortalOpen,
    isMonetizationOpen,
    isSettingsOpen,
    isLiveStreamOpen,
    isCreateOpen,
    isSearchOpen,
    isCommentsOpen,
    isShareOpen,
    viewingCreatorProfile,
    activeTab,
  });
  backNavStateRef.current = {
    showSplash,
    hasAuth: Boolean(authSession),
    isAuthModalOpen,
    isAiTelemetryModalOpen,
    isAdvertiseMerchantOpen,
    isSponsorsPortalOpen,
    isMonetizationOpen,
    isSettingsOpen,
    isLiveStreamOpen,
    isCreateOpen,
    isSearchOpen,
    isCommentsOpen,
    isShareOpen,
    viewingCreatorProfile,
    activeTab,
  };

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let listenerHandle: { remove: () => Promise<void> } | null = null;
    let disposed = false;

    CapApp.addListener('backButton', () => {
      const st = backNavStateRef.current;
      if (st.showSplash) return;

      // Dispatch cancelable event so active modal/tab internal sub-views step back cleanly first
      const hardwareBackEvent = new CustomEvent('sari:hardware-back', { cancelable: true });
      const notPrevented = window.dispatchEvent(hardwareBackEvent);
      if (!notPrevented) {
        return;
      }

      if (!st.hasAuth) {
        CapApp.exitApp();
        return;
      }
      if (st.isAiTelemetryModalOpen) {
        setIsAiTelemetryModalOpen(false);
        return;
      }
      if (st.isAuthModalOpen) {
        setIsAuthModalOpen(false);
        return;
      }
      if (st.isAdvertiseMerchantOpen) {
        setIsAdvertiseMerchantOpen(false);
        return;
      }
      if (st.isSponsorsPortalOpen) {
        setIsSponsorsPortalOpen(false);
        return;
      }
      if (st.isMonetizationOpen) {
        setIsMonetizationOpen(false);
        return;
      }
      if (st.isSettingsOpen) {
        setIsSettingsOpen(false);
        return;
      }
      if (st.isLiveStreamOpen) {
        setIsLiveStreamOpen(false);
        return;
      }
      if (st.isCreateOpen) {
        setIsCreateOpen(false);
        return;
      }
      if (st.isSearchOpen) {
        setIsSearchOpen(false);
        return;
      }
      if (st.isCommentsOpen) {
        setIsCommentsOpen(false);
        return;
      }
      if (st.isShareOpen) {
        setIsShareOpen(false);
        return;
      }
      if (st.viewingCreatorProfile) {
        setViewingCreatorProfile(null);
        setActiveTab('home');
        return;
      }
      if (st.activeTab !== 'home') {
        setActiveTab('home');
        syncFeedNowRef.current().catch(() => {});
        return;
      }

      CapApp.exitApp();
    }).then((handle) => {
      if (disposed) {
        handle.remove().catch(() => {});
      } else {
        listenerHandle = handle;
      }
    });

    return () => {
      disposed = true;
      listenerHandle?.remove().catch(() => {});
    };
  }, []);

  // Keyboard controls (strictly disabled while typing in any field or when any overlay/tab is open)
  useEffect(() => {
    const onOpenSecretOwnerGate = () => {
      if (emergencyState.isEmergencyLocked || !authSession) return;
      setSettingsInitialScreen("owner_quick_panel");
      setIsSettingsOpen(true);
    };
    window.addEventListener("sari:open-secret-owner-gate", onOpenSecretOwnerGate);
    return () => {
      window.removeEventListener("sari:open-secret-owner-gate", onOpenSecretOwnerGate);
    };
  }, [emergencyState.isEmergencyLocked, authSession]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        e.isComposing ||
        !target ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
        target.isContentEditable ||
        Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
      ) {
        return;
      }

      const st = backNavStateRef.current;
      if (
        st.showSplash ||
        !st.hasAuth ||
        st.isAuthModalOpen ||
        st.activeTab !== 'home' ||
        st.isCommentsOpen ||
        st.isShareOpen ||
        st.isSearchOpen ||
        st.isCreateOpen ||
        st.isSettingsOpen ||
        st.isMonetizationOpen ||
        st.isLiveStreamOpen ||
        st.isSponsorsPortalOpen ||
        st.isAdvertiseMerchantOpen ||
        st.isAiTelemetryModalOpen
      ) {
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        handleNextVideo();
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        handlePrevVideo();
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        handleToggleAudio();
      } else if (e.key === 'l' || e.key === 'L') {
        if (currentVideo) handleToggleLike(currentVideo.id);
      } else if (e.key === 'c' || e.key === 'C') {
        setIsCommentsOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleNextVideo, handlePrevVideo, currentVideo]);

  return (
    <div
      className={`h-dvh min-h-0 flex flex-col items-center justify-center relative overflow-hidden font-sans transition-colors duration-300 ${
        themeMode === 'light' ? 'bg-neutral-100 text-neutral-900' : 'bg-black text-white'
      }`}
    >
      <SariSplashScreen isVisible={showSplash} onFinish={handleFinishSplash} />
      {feedSyncToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[110] px-4 py-2 rounded-2xl bg-neutral-950/95 border border-cyan-500/70 text-cyan-300 text-xs font-bold shadow-2xl text-center max-w-[90vw] pointer-events-none">
          {feedSyncToast}
        </div>
      )}
      {/* Subtle luxury background glow & carbon texture on wide desktop */}
      <div className="fixed inset-0 pointer-events-none opacity-20 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-neutral-800 via-black to-black" />
      <div className="fixed -top-40 -left-40 w-96 h-96 bg-cyan-900/20 rounded-full blur-3xl pointer-events-none" />
      <div className="fixed -bottom-40 -right-40 w-96 h-96 bg-red-900/15 rounded-full blur-3xl pointer-events-none" />

      {/* Main Studio Container: Full 1440px desktop balance with central phone canvas + side telemetry */}
      <div className="relative z-10 w-full max-w-7xl h-dvh min-h-0 flex items-center justify-center lg:px-8 py-0 lg:py-6">
        {/* Left Desktop Panel: Companion controls & timeline */}
        <aside className="hidden xl:flex flex-col justify-between w-80 h-[92vh] p-5 rounded-3xl bg-neutral-950/80 border border-neutral-800/80 backdrop-blur-xl shadow-2xl ml-6 text-right">
          <div>
            <div className="flex items-center gap-2.5 pb-4 border-b border-neutral-800">
              <SariXBrandEmblem size={32} glow={true} />
              <div>
                <h1 className="text-base font-black tracking-tight text-white">
                  ساري X | {SariPlatformConfig.platformName}
                </h1>
                <p className="text-[11px] text-cyan-400 font-medium">
                  منصة شاملة للإبداع والمحتوى والمتاجر
                </p>
              </div>
            </div>

            {ownerConfig.announcementBanner.trim() && (
              <div
                className={`mt-3 px-3 py-2 rounded-xl border text-[11px] font-bold leading-snug ${
                  ownerConfig.emergencyFreeze
                    ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                }`}
              >
                {ownerConfig.emergencyFreeze && (
                  <div className="text-rose-400 text-[10px] mb-0.5">
                    🔒 وضع قفل الطوارئ الإداري مفعّل
                  </div>
                )}
                <span>{ownerConfig.announcementBanner}</span>
              </div>
            )}

            {/* Per-Video Audio Controller */}
            <div className="mt-5 p-4 rounded-2xl bg-neutral-900/70 border border-neutral-800">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-neutral-200">
                  صوت المقطع الحالي
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    isPlayingAudio
                      ? 'bg-cyan-500 text-black'
                      : 'bg-neutral-800 text-neutral-400'
                  }`}
                >
                  {isPlayingAudio ? 'مفعّل' : 'مكتوم'}
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 leading-relaxed mb-3 truncate">
                {currentVideo?.musicTitle || 'الصوت الأصلي للفيديو'}
              </p>
              <button
                onClick={handleToggleAudio}
                className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs flex items-center justify-center gap-2 transition-transform active:scale-98 cursor-pointer"
              >
                <i
                  className={`fa-solid ${
                    isPlayingAudio ? 'fa-volume-high' : 'fa-volume-xmark'
                  } text-xs`}
                />
                <span>
                  {isPlayingAudio ? 'كتم صوت المقطع' : 'تفعيل صوت المقطع'}
                </span>
              </button>
            </div>

            {/* Quick Reel Thumbnails Selector */}
            <div className="mt-5">
              <span className="text-xs font-bold text-neutral-300 block mb-2.5">
                مقاطع الفيديو المتوفرة ({videos.length})
              </span>
              <div className="space-y-2 max-h-56 overflow-y-auto no-scrollbar">
                {videos.map((vid, idx) => {
                  const catMeta = getCategoryMeta(vid.category);
                  const isPartner = vid.isPartnerHub !== false;
                  const titleText = vid.postTitle || vid.carSpecs.model;
                  return (
                    <div
                      key={vid.id}
                      onClick={() => {
                        setFeedType('foryou');
                        setCurrentVideoIndex(idx);
                        setActiveTab('home');
                      }}
                      className={`flex items-center gap-3 p-2 rounded-xl cursor-pointer transition-all border ${
                        idx === currentVideoIndex && activeTab === 'home' && feedType === 'foryou'
                          ? 'bg-neutral-800 border-cyan-500 ring-1 ring-cyan-500/40'
                          : 'bg-neutral-900/50 border-neutral-800/60 hover:bg-neutral-900'
                      }`}
                    >
                      {vid.mediaUrl ? (
                        isVideoMediaUrl(vid.mediaUrl, vid.mediaType) ? (
                          <video
                            src={vid.mediaUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-12 h-14 object-cover rounded-lg shrink-0"
                          />
                        ) : (
                          <img
                            src={vid.mediaUrl}
                            alt={titleText}
                            className="w-12 h-14 object-cover rounded-lg shrink-0"
                          />
                        )
                      ) : null}
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {titleText}
                        </div>
                        <div className="text-[10px] text-neutral-400 truncate flex items-center gap-1.5 mt-0.5">
                          <span>@{vid.creator.handle}</span>
                          {!isPartner && (
                            <span className="text-cyan-400 font-bold">· {catMeta.shortLabel}</span>
                          )}
                        </div>
                        <div className="text-[10px] text-red-400 font-bold mt-0.5">
                          <i className="fa-solid fa-heart text-[8px] ml-1" />
                          {formatCompactNumber(vid.likes)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Desktop Quick VIP Hub: LIVE, Monetization, Settings */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                onClick={() => setIsLiveStreamOpen(true)}
                className="py-2 px-2.5 rounded-xl bg-red-950/60 hover:bg-red-900/80 border border-red-600/60 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                <span>بث مباشر LIVE</span>
              </button>

              <button
                onClick={() => setIsMonetizationOpen(true)}
                className="py-2 px-2.5 rounded-xl bg-amber-950/50 hover:bg-amber-900/70 border border-amber-500/60 text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <i className="fa-solid fa-coins text-amber-400 text-xs" />
                <span>الأرباح والمحفظة</span>
              </button>
            </div>

            {/* Desktop Settings & Privacy Trigger */}
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="mt-2 w-full py-2 px-3 rounded-xl bg-neutral-900/80 hover:bg-neutral-900 border border-neutral-800 hover:border-cyan-500/50 text-xs text-neutral-300 hover:text-white flex items-center justify-between transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <i className="fa-solid fa-gear text-cyan-400 text-xs" />
                <span className="font-bold">الإعدادات والخصوصية</span>
              </div>
              <span className="text-[10px] text-cyan-400 font-bold">ساري X</span>
            </button>

            {/* Desktop B2B Auto Sponsors & Sound Hub */}
            <button
              onClick={() => {
                setSponsorsPortalTab('onboarding');
                setIsSponsorsPortalOpen(true);
              }}
              className="mt-2 w-full py-2 px-3 rounded-xl bg-gradient-to-r from-amber-950/40 via-neutral-900 to-amber-950/30 hover:border-amber-500/70 border border-amber-600/40 text-xs text-amber-300 hover:text-amber-200 flex items-center justify-between transition-all cursor-pointer shadow-xs shadow-amber-500/10"
            >
              <div className="flex items-center gap-2">
                <i className="fa-solid fa-store text-amber-400 text-xs" />
                <span className="font-bold">بوابة اشتراكات السوق المفتوحة</span>
              </div>
              <span className="text-[10px] bg-amber-500 text-black font-black px-1.5 py-0.2 rounded-xs">
                ساري X
              </span>
            </button>

            <div className="mt-2">
              <PWAInstallButton />
            </div>
          </div>

          {/* Keyboard shortcuts */}
          <div className="pt-3 border-t border-neutral-800 text-[11px] text-neutral-400">
            <div className="font-bold text-neutral-300 mb-1">اختصارات لوحة المفاتيح:</div>
            <div className="flex justify-between py-0.5">
              <span>الفيديو التالي / السابق</span>
              <span className="font-mono text-neutral-200">↓ / ↑</span>
            </div>
            <div className="flex justify-between py-0.5">
              <span>تشغيل / إيقاف الصوت</span>
              <span className="font-mono text-neutral-200">المسافة Space</span>
            </div>
            <div className="flex justify-between py-0.5">
              <span>تسجيل إعجاب سريع</span>
              <span className="font-mono text-neutral-200">L</span>
            </div>
          </div>
        </aside>

        {/* Center: The Phone Canvas (Native TikTok/Reels Mobile Container) */}
        <main className="relative w-full lg:max-w-[430px] h-dvh lg:h-[92dvh] bg-black lg:rounded-[36px] overflow-hidden shadow-[0_0_50px_rgba(0,0,0,0.9)] border-0 lg:border-4 lg:border-neutral-800 flex flex-col shrink-0">
          {/* Phone Dynamic Island / Notch on Desktop Bezel */}
          <div className="hidden lg:flex absolute top-2.5 left-1/2 -translate-x-1/2 w-28 h-4 bg-black rounded-full z-40 items-center justify-center">
            <div className="w-2.5 h-2.5 rounded-full bg-neutral-900 border border-neutral-800 ml-4" />
            <div className="w-1.5 h-1.5 rounded-full bg-neutral-800" />
          </div>

          {/* Tab Content Display (Strictly bounded above fixed Bottom Navigation Bar) */}
          <div className="relative flex-1 min-h-0 w-full overflow-hidden">
            <div className="absolute inset-0 w-full h-full overflow-hidden">
            {ownerConfig.emergencyFreeze && (
              <div className="lg:hidden absolute top-48 left-3 right-3 z-30 bg-rose-950/90 backdrop-blur-md border border-rose-500/50 rounded-xl px-3 py-1.5 text-[10px] font-bold text-rose-200 text-center pointer-events-none">
                🔒 وضع قفل الطوارئ الإداري مفعّل على العمليات المالية الحساسة
              </div>
            )}
            {activeTab === 'home' && !currentVideo && feedType === 'following' && (
              <div className="relative w-full h-full bg-neutral-950 flex flex-col items-center justify-center p-6 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-cyan-400 text-2xl">
                  <i className="fa-solid fa-user-plus" />
                </div>
                <div className="space-y-1 max-w-xs">
                  <h3 className="text-sm font-black text-white">لا توجد منشورات في "أتابعه" حالياً</h3>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    تابع صناع المحتوى المفضلين لديك في تبويب "لك" لتظهر أحدث مقاطعهم هنا فوراً.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFeedType('foryou')}
                  className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer transition-transform active:scale-95"
                >
                  الانتقال إلى تبويب "لك"
                </button>
              </div>
            )}

            {activeTab === 'home' && currentVideo && (
              <VideoPlayerCard
                video={currentVideo}
                feedType={feedType}
                onChangeFeedType={setFeedType}
                onOpenSearch={() => setIsSearchOpen(true)}
                onToggleLike={handleToggleLike}
                onToggleSave={handleToggleSave}
                onToggleFollow={handleToggleFollow}
                onOpenComments={() => setIsCommentsOpen(true)}
                onOpenShare={() => setIsShareOpen(true)}
                isPlayingAudio={isPlayingAudio}
                onToggleAudio={handleToggleAudio}
                onNextVideo={handleNextVideo}
                onPrevVideo={handlePrevVideo}
                hasPrev={safeIndex > 0}
                hasNext={safeIndex < displayVideos.length - 1}
                isLogoPulsing={isLogoPulsing}
                logoPulseKey={logoPulseKey}
                superReadingMode={superReadingMode}
                forcePaused={showSplash || isOverlayPageOpen || (isAppHidden && !backgroundPlayback)}
                onOpenLiveStream={() => setIsLiveStreamOpen(true)}
                onOpenSponsorsPortal={(tab) => {
                  setSponsorsPortalTab(tab || 'onboarding');
                  setIsSponsorsPortalOpen(true);
                }}
                onOpenCreatorProfile={(creator) => {
                  if (creator.handle === currentUserProfile.handle) {
                    setViewingCreatorProfile(null);
                  } else {
                    setViewingCreatorProfile({
                      name: creator.name,
                      handle: creator.handle,
                      avatar: creator.avatar,
                      bio: creator.bio || 'عضو مبدع في منصة ساري X.',
                      verified: creator.verified ?? true,
                      badgeText: creator.badgeText || 'VIP Creator',
                      email: 'bdalkrymsary165@gmail.com',
                      phone: '+966 50 123 8899',
                      website: resolvePublicAppUrl(),
                      location: 'اليمن (Yemen)',
                      instagram: creator.handle,
                      twitter: creator.handle,
                      youtube: creator.handle,
                      tiktok: creator.handle,
                    });
                  }
                  setActiveTab('profile');
                }}
              />
            )}

            {activeTab === 'discover' && (
              <DiscoverView
                videos={videos}
                onSelectVideo={handleSelectVideo}
                onOpenSearch={() => setIsSearchOpen(true)}
                onOpenSponsorsPortal={(tab) => {
                  setSponsorsPortalTab(tab || 'onboarding');
                  setIsSponsorsPortalOpen(true);
                }}
                onOpenAdvertiseMerchant={(tab) => {
                  setAdvertiseMerchantTab(tab || 'order');
                  setIsAdvertiseMerchantOpen(true);
                }}
              />
            )}

            {activeTab === 'inbox' && (
              <MessagesView
                videos={videos}
                onOpenPost={(videoId) => {
                  if (videoId) {
                    handleSelectVideo(videoId);
                  } else {
                    setViewingCreatorProfile(null);
                    setActiveTab('profile');
                  }
                }}
                onOpenUserProfile={(user) => {
                  if (user.handle === currentUserProfile.handle) {
                    setViewingCreatorProfile(null);
                  } else {
                    setViewingCreatorProfile({
                      name: user.name,
                      handle: user.handle,
                      avatar: user.avatar || SARI_NEUTRAL_AVATAR,
                      bio: user.bio || 'عضو نشط في منصة ساري X.',
                      verified: user.verified ?? true,
                      badgeText: user.badgeText || 'عضو ساري X',
                      email: 'contact@sari-x.com',
                      phone: '+966 50 123 8899',
                      website: resolvePublicAppUrl(),
                      location: 'السعودية',
                      instagram: user.handle,
                      twitter: user.handle,
                      youtube: user.handle,
                      tiktok: user.handle,
                    });
                  }
                  setActiveTab('profile');
                }}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileView
                videos={videos}
                onSelectVideo={handleSelectVideo}
                onOpenSettings={() => setIsSettingsOpen(true)}
                onOpenMonetization={() => setIsMonetizationOpen(true)}
                onOpenLiveStream={() => setIsLiveStreamOpen(true)}
                onOpenSponsorsPortal={(tab) => {
                  setSponsorsPortalTab(tab || 'onboarding');
                  setIsSponsorsPortalOpen(true);
                }}
                onOpenAdvertiseMerchant={(tab) => {
                  setAdvertiseMerchantTab(tab || 'order');
                  setIsAdvertiseMerchantOpen(true);
                }}
                userProfile={viewingCreatorProfile || currentUserProfile}
                onUpdateProfile={handleUpdateUserProfile}
                isReadOnlyProfile={Boolean(viewingCreatorProfile)}
                onResetToMyProfile={() => setViewingCreatorProfile(null)}
                superReadingMode={superReadingMode}
                onToggleSuperReadingMode={() => setSuperReadingMode((prev) => !prev)}
                sessionTime={initialSessionTimeSnapshot.current}
                onResetSessionTime={handleResetSessionTime}
                onProfileReelWatchingChange={setIsProfileReelPlaying}
                onBack={() => {
                  setIsProfileReelPlaying(false);
                  setViewingCreatorProfile(null);
                  setActiveTab('home');
                }}
              />
            )}
            </div>
          </div>

          {/* Fixed Bottom Tab Navigation Bar — Shown on all regular browsing screens, hidden only during full-screen Live Stream */}
          {!isLiveStreamOpen && (
            <nav
              aria-label="التنقل السفلي"
              className="min-h-16 pb-[env(safe-area-inset-bottom)] bg-neutral-950/95 backdrop-blur-xl border-t border-neutral-800/80 flex items-center justify-around px-2 relative z-40 pointer-events-auto shrink-0 shadow-[0_-8px_30px_rgba(0,0,0,0.65)]"
            >
            {/* الرئيسية - أيقونة البوابة الهندسية */}
            <button
              onClick={() => {
                setViewingCreatorProfile(null);
                setActiveTab('home');
              }}
              className={`group relative flex flex-col items-center justify-center min-w-[54px] min-h-[48px] px-2 py-1 rounded-2xl transition-all duration-300 active:scale-90 cursor-pointer ${
                activeTab === 'home'
                  ? 'bg-neutral-900/75 border border-cyan-500/35 shadow-[0_0_16px_rgba(34,211,238,0.2)] text-cyan-300'
                  : 'border border-transparent text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900/40'
              }`}
            >
              <div className={`transition-transform duration-300 ${activeTab === 'home' ? 'scale-105' : 'group-hover:scale-105'}`}>
                <SariHomeGateIcon active={activeTab === 'home'} size={22} />
              </div>
              <span className={`text-[10px] font-bold mt-0.5 leading-none ${activeTab === 'home' ? 'text-cyan-300' : 'text-neutral-400'}`}>
                الرئيسية
              </span>
              {activeTab === 'home' && (
                <span className="w-5 h-0.5 rounded-full bg-linear-to-r from-cyan-400 via-amber-400 to-cyan-400 mt-1 shadow-[0_0_8px_rgba(34,211,238,0.75)]" />
              )}
            </button>

            {/* السوق واكتشف - جوهرة سداسية وبوصلة ضوئية */}
            <button
              onClick={() => setActiveTab('discover')}
              className={`group relative flex flex-col items-center justify-center min-w-[54px] min-h-[48px] px-2 py-1 rounded-2xl transition-all duration-300 active:scale-90 cursor-pointer ${
                activeTab === 'discover'
                  ? 'bg-neutral-900/75 border border-cyan-500/35 shadow-[0_0_16px_rgba(34,211,238,0.2)] text-cyan-300'
                  : 'border border-transparent text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900/40'
              }`}
            >
              <div className={`transition-transform duration-300 ${activeTab === 'discover' ? 'scale-105' : 'group-hover:scale-105'}`}>
                <SariMarketGemIcon active={activeTab === 'discover'} size={22} />
              </div>
              <span className={`text-[10px] font-bold mt-0.5 leading-none ${activeTab === 'discover' ? 'text-cyan-300' : 'text-neutral-400'}`}>
                السوق واكتشف
              </span>
              {activeTab === 'discover' && (
                <span className="w-5 h-0.5 rounded-full bg-linear-to-r from-cyan-400 via-amber-400 to-cyan-400 mt-1 shadow-[0_0_8px_rgba(34,211,238,0.75)]" />
              )}
            </button>

            {/* زر النشر الخاص بمنصة ساري X */}
            <MercedesPublishButton
              active={isCreateOpen}
              onClick={() => setIsCreateOpen(true)}
            />

            {/* الرسائل - فقاعة تواصل مستقبلية بموجة ذكية */}
            <button
              onClick={() => setActiveTab('inbox')}
              className={`group relative flex flex-col items-center justify-center min-w-[54px] min-h-[48px] px-2 py-1 rounded-2xl transition-all duration-300 active:scale-90 cursor-pointer ${
                activeTab === 'inbox'
                  ? 'bg-neutral-900/75 border border-cyan-500/35 shadow-[0_0_16px_rgba(34,211,238,0.2)] text-cyan-300'
                  : 'border border-transparent text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900/40'
              }`}
            >
              <div className={`relative transition-transform duration-300 ${activeTab === 'inbox' ? 'scale-105' : 'group-hover:scale-105'}`}>
                <SariMessagesWaveIcon active={activeTab === 'inbox'} size={22} />
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-cyan-400 ring-2 ring-neutral-950 animate-pulse" />
              </div>
              <span className={`text-[10px] font-bold mt-0.5 leading-none ${activeTab === 'inbox' ? 'text-cyan-300' : 'text-neutral-400'}`}>
                الرسائل
              </span>
              {activeTab === 'inbox' && (
                <span className="w-5 h-0.5 rounded-full bg-linear-to-r from-cyan-400 via-amber-400 to-cyan-400 mt-1 shadow-[0_0_8px_rgba(34,211,238,0.75)]" />
              )}
            </button>

            {/* صفحتي - تاج وجواز الهوية الفاخر */}
            <button
              onClick={() => {
                setViewingCreatorProfile(null);
                setActiveTab('profile');
              }}
              className={`group relative flex flex-col items-center justify-center min-w-[54px] min-h-[48px] px-2 py-1 rounded-2xl transition-all duration-300 active:scale-90 cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-neutral-900/75 border border-amber-400/40 shadow-[0_0_16px_rgba(251,191,36,0.2)] text-amber-300'
                  : 'border border-transparent text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900/40'
              }`}
            >
              <div className={`transition-transform duration-300 ${activeTab === 'profile' ? 'scale-105' : 'group-hover:scale-105'}`}>
                <SariProfileCrownIcon active={activeTab === 'profile'} size={22} />
              </div>
              <span className={`text-[10px] font-bold mt-0.5 leading-none ${activeTab === 'profile' ? 'text-amber-300' : 'text-neutral-400'}`}>
                صفحتي
              </span>
              {activeTab === 'profile' && (
                <span className="w-5 h-0.5 rounded-full bg-linear-to-r from-amber-400 via-cyan-400 to-amber-400 mt-1 shadow-[0_0_8px_rgba(251,191,36,0.75)]" />
              )}
            </button>
          </nav>
          )}
        </main>

        {/* Right Desktop Panel: Super Platform Context & Exclusive Mercedes Partner Hub */}
        <aside className="hidden xl:flex flex-col justify-between w-80 h-[92vh] p-5 rounded-3xl bg-neutral-950/80 border border-neutral-800/80 backdrop-blur-xl shadow-2xl mr-6 text-right">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
              <span className="text-xs font-black text-cyan-400 uppercase tracking-widest font-mono">
                {currentVideo?.isPartnerHub === false ? 'SARI X SUPER HUB' : 'TELEMETRY & SPECS'}
              </span>
              <button
                onClick={triggerManualPulse}
                title="اضغط لتشغيل تأثير نبض شعار ساري X"
                className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-neutral-900/90 border border-neutral-800 hover:border-cyan-500/60 transition-all cursor-pointer group"
              >
                <SariXBrandEmblem
                  size={20}
                  glow={true}
                  pulse={isLogoPulsing}
                  pulseKey={logoPulseKey}
                  glowColor="cyan"
                />
                <span className="text-xs font-bold text-white group-hover:text-cyan-400 transition-colors">
                  SARI X VIP
                </span>
                {isLogoPulsing && (
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
                )}
              </button>
            </div>

            {currentVideo && currentVideo.isPartnerHub === false && (() => {
              const catMeta = getCategoryMeta(currentVideo.category);
              return (
                <div className="mt-5 space-y-4">
                  <div className="p-4 rounded-2xl bg-neutral-900/80 border border-cyan-500/40 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-black ${catMeta.accentClass}`}
                      >
                        <i className={`${catMeta.icon} text-[10px]`} />
                        <span>{catMeta.label}</span>
                      </span>
                    </div>
                    <h3 className="text-sm font-black text-white leading-snug">
                      {currentVideo.postTitle || currentVideo.carSpecs.model}
                    </h3>
                    <p className="text-[11px] text-neutral-300 leading-relaxed line-clamp-3">
                      {currentVideo.caption}
                    </p>
                    <div className="text-[11px] text-neutral-400 pt-1 border-t border-neutral-800/80 flex items-center justify-between">
                      <span>المبدع: @{currentVideo.creator.handle}</span>
                      <span className="text-emerald-400 font-bold">محتوى إبداعي آمن ✓</span>
                    </div>
                  </div>

                  {/* Open Market Subscriptions Highlight */}
                  <div className="p-4 rounded-2xl bg-linear-to-br from-amber-950/35 via-neutral-900 to-neutral-950 border border-amber-500/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <SariXBrandEmblem size={22} glow={true} glowColor="amber" />
                        <span className="text-xs font-black text-amber-300">
                          {SariPlatformConfig.exclusivePartnerHub.sectionName}
                        </span>
                      </div>
                      <span className="text-[9px] font-black bg-amber-400 text-black px-1.5 py-0.5 rounded">
                        لجميع المجالات
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-300 leading-relaxed">
                      بوابة مفتوحة للاشتراك والترويج في ساري X لجميع المتاجر والمعارض والخدمات والأنشطة — منصة عرض وتواصل مستقلة.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSponsorsPortalTab('onboarding');
                        setIsSponsorsPortalOpen(true);
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <i className="fa-solid fa-store text-[10px]" />
                      <span>دخول بوابة اشتراكات السوق المفتوحة</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            {currentVideo && currentVideo.isPartnerHub !== false && (
              <div className="mt-5 space-y-4">
                {/* Active Car Card with Dynamic Pulse Glow */}
                <div
                  className={`p-4 rounded-2xl bg-neutral-900/80 border transition-all duration-700 ${
                    isLogoPulsing
                      ? 'border-cyan-500/80 shadow-[0_0_25px_rgba(6,182,212,0.3)] bg-gradient-to-b from-neutral-900 via-cyan-950/25 to-neutral-900'
                      : 'border-neutral-800'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] text-cyan-400 font-bold">
                      العرض المميّز حالياً:
                    </span>
                    <div className="flex items-center gap-1.5 bg-neutral-950/90 px-2 py-0.5 rounded-full border border-neutral-800">
                      <SariXBrandEmblem
                        size={15}
                        glow={isLogoPulsing}
                        pulse={isLogoPulsing}
                        pulseKey={logoPulseKey}
                        glowColor="cyan"
                      />
                      <span className="text-[10px] font-mono font-bold text-cyan-400">
                        {isLogoPulsing ? 'PULSE ACTIVE' : 'LIVE TELEMETRY'}
                      </span>
                    </div>
                  </div>
                  <h3 className="text-sm font-black text-white leading-tight">
                    {currentVideo.carSpecs.model}
                  </h3>
                  <div className="text-[11px] text-neutral-400 mt-1 flex items-center justify-between">
                    <span>بقيادة: @{currentVideo.creator.handle}</span>
                    <span
                      className={`text-[10px] font-medium transition-colors ${
                        isLogoPulsing ? 'text-cyan-300 font-bold' : 'text-neutral-500'
                      }`}
                    >
                      {isLogoPulsing ? '⚡ نبض ساري X متزامن' : 'متصل'}
                    </span>
                  </div>
                </div>

                {/* Performance Grid */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-xl bg-neutral-900/50 border border-neutral-800/80">
                    <span className="text-[10px] text-neutral-400 block mb-0.5">
                      القوة الحصانية
                    </span>
                    <span className="text-sm font-black text-white font-mono">
                      {currentVideo.carSpecs.horsepower}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-neutral-900/50 border border-neutral-800/80">
                    <span className="text-[10px] text-neutral-400 block mb-0.5">
                      التسارع (0-100)
                    </span>
                    <span className="text-sm font-black text-cyan-400 font-mono">
                      {currentVideo.carSpecs.acceleration}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-neutral-900/50 border border-neutral-800/80">
                    <span className="text-[10px] text-neutral-400 block mb-0.5">
                      السرعة القصوى
                    </span>
                    <span className="text-sm font-black text-white font-mono">
                      {currentVideo.carSpecs.topSpeed}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-neutral-900/50 border border-neutral-800/80">
                    <span className="text-[10px] text-neutral-400 block mb-0.5">
                      سعة المحرك
                    </span>
                    <span className="text-xs font-bold text-neutral-200">
                      {currentVideo.carSpecs.engine}
                    </span>
                  </div>
                </div>

                {/* AI Telemetry Dyno Diagnostics Button */}
                <button
                  onClick={handleRunAITelemetry}
                  className="w-full py-2.5 px-3 rounded-2xl bg-linear-to-r from-cyan-950/80 via-neutral-900 to-purple-950/80 border border-cyan-500/70 hover:border-cyan-400 text-cyan-300 hover:text-white text-xs font-bold flex items-center justify-between cursor-pointer shadow-lg transition-all active:scale-98 group"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-cyan-500 text-black flex items-center justify-center text-xs group-hover:scale-110 transition-transform">
                      <i className="fa-solid fa-microchip" />
                    </div>
                    <span>تحليل الذكاء الاصطناعي (AI Dyno)</span>
                  </div>
                  <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950 px-2 py-0.5 rounded-sm border border-cyan-800">
                    تشغيل ⚡
                  </span>
                </button>

                {/* VIP Club Membership Card */}
                <div className="p-4 rounded-2xl bg-linear-to-br from-neutral-900 via-neutral-950 to-neutral-900 border border-neutral-800/80 relative overflow-hidden">
                  <div className="flex items-center justify-between mb-2">
                    <SariXBrandEmblem
                      size={24}
                      pulse={isLogoPulsing}
                      pulseKey={logoPulseKey}
                      glowColor="cyan"
                    />
                    <span className="text-[10px] font-mono text-cyan-400 font-bold">
                      SARI-VIP #0087
                    </span>
                  </div>
                  <div className="text-xs font-bold text-white mb-0.5">
                    عضوية منصة ساري X المعتمدة
                  </div>
                  <div className="text-[11px] text-neutral-400">
                    وصول مميّز لتجارب الحلبات والفعاليات والمحتوى الإبداعي في الرياض وجدة ودبي.
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Desktop Branding */}
          <div className="pt-3 border-t border-neutral-800/80 flex items-center justify-between text-[11px] text-neutral-400">
            <span>© 2026 تطبيق ساري X</span>
            <span className="text-neutral-500 font-mono">v2.5 Luxury Edition</span>
          </div>
        </aside>
      </div>

      {/* Interactive Drawers & Modals */}
      {currentVideo && (
        <>
          <CommentsModal
            isOpen={isCommentsOpen}
            onClose={() => setIsCommentsOpen(false)}
            comments={currentVideo.comments}
            commentsCount={currentVideo.commentsCount}
            onAddComment={handleAddComment}
            onLikeComment={handleLikeComment}
          />

          <ShareModal
            isOpen={isShareOpen}
            onClose={() => setIsShareOpen(false)}
            video={currentVideo}
            onShareCompleted={handleShareCompleted}
            onUpdateVideo={handleUpdateVideo}
            onDeleteVideo={handleDeleteVideo}
            onToggleSave={handleToggleSave}
            onAddToStory={(targetVideo, storyCaption) => {
              try {
                const raw = localStorage.getItem('sari_story_clips');
                const existing = raw ? JSON.parse(raw) : [];
                const nextStories = [
                  {
                    id: `story-${Date.now()}`,
                    videoId: targetVideo.id,
                    mediaUrl: targetVideo.mediaUrl,
                    caption: storyCaption,
                    createdAt: new Date().toISOString(),
                  },
                  ...(Array.isArray(existing) ? existing : []),
                ].slice(0, 20);
                localStorage.setItem('sari_story_clips', JSON.stringify(nextStories));
              } catch {
                // ignore storage errors
              }
            }}
          />
        </>
      )}

      <ErrorBoundary
        onReset={() => setIsSearchOpen(false)}
        fallbackTitle="البحث الذكي — ساري X"
      >
        <SearchModal
          isOpen={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
          videos={videos}
          onSelectVideo={handleSelectVideo}
        />
      </ErrorBoundary>

      <ErrorBoundary
        onReset={() => setIsCreateOpen(false)}
        fallbackTitle="استوديو النشر — ساري X"
      >
        <CreatePostModal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          userProfile={currentUserProfile}
          onReturnHome={() => {
            setIsCreateOpen(false);
            setActiveTab('home');
          }}
          onPublish={handlePublishPost}
          onOpenLiveStream={() => {
            setIsCreateOpen(false);
            setIsLiveStreamOpen(true);
          }}
        />
      </ErrorBoundary>

      <ErrorBoundary
        onReset={() => setIsSettingsOpen(false)}
        fallbackTitle="الإعدادات والخصوصية — ساري X"
      >
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          onOpenMonetization={() => {
            setIsSettingsOpen(false);
            setIsMonetizationOpen(true);
          }}
          onOpenSponsorsPortal={(tab) => {
            setIsSettingsOpen(false);
            setSponsorsPortalTab(tab || 'onboarding');
            setIsSponsorsPortalOpen(true);
          }}
          onOpenAdvertiseMerchant={(tab) => {
            setIsSettingsOpen(false);
            setAdvertiseMerchantTab(tab || 'order');
            setIsAdvertiseMerchantOpen(true);
          }}
          onOpenAuthPortal={() => {
            setIsSettingsOpen(false);
            setIsAuthModalOpen(true);
          }}
          userProfile={currentUserProfile}
          initialScreen={settingsInitialScreen}
          onClearInitialScreen={() => setSettingsInitialScreen(null)}
          authSession={authSession}
          onUpdateProfile={handleUpdateUserProfile}
          videos={videos}
          onDeleteVideo={handleDeleteVideo}
          themeMode={themeMode}
          onChangeThemeMode={setThemeMode}
          superReadingMode={superReadingMode}
          onToggleSuperReadingMode={() => setSuperReadingMode((prev) => !prev)}
        />
      </ErrorBoundary>

      {!showSplash && (!authSession || isAuthModalOpen) && (
        <ErrorBoundary
          onReset={() => setIsAuthModalOpen(false)}
          fallbackTitle="بوابة الدخول — ساري X"
        >
          <AuthPortalModal
            isOpen={true}
            isRequired={!authSession}
            initialSession={authSession}
            onAuthenticated={handleAuthCompleted}
            onClose={() => setIsAuthModalOpen(false)}
          />
        </ErrorBoundary>
      )}

      <ErrorBoundary
        onReset={() => setIsMonetizationOpen(false)}
        fallbackTitle="بوابة الأرباح — ساري X"
      >
        <MonetizationModal
          isOpen={isMonetizationOpen}
          onClose={() => setIsMonetizationOpen(false)}
        />
      </ErrorBoundary>

      <ErrorBoundary
        onReset={() => setIsLiveStreamOpen(false)}
        fallbackTitle="البث المباشر — ساري X"
      >
        <LiveStreamModal
          isOpen={isLiveStreamOpen}
          onClose={() => setIsLiveStreamOpen(false)}
        />
      </ErrorBoundary>

      {isSponsorsPortalOpen && (
        <ErrorBoundary
          onReset={() => setIsSponsorsPortalOpen(false)}
          fallbackTitle="بوابة اشتراكات السوق المفتوحة — ساري X"
        >
          <SponsorsPortalModal
            isOpen={isSponsorsPortalOpen}
            onClose={() => setIsSponsorsPortalOpen(false)}
            onOpenLiveStream={() => setIsLiveStreamOpen(true)}
            onOpenAdvertiseMerchant={(tab) => {
              setAdvertiseMerchantTab(tab || 'order');
              setIsAdvertiseMerchantOpen(true);
            }}
            defaultTab={sponsorsPortalTab}
          />
        </ErrorBoundary>
      )}

      {isAdvertiseMerchantOpen && (
        <ErrorBoundary
          onReset={() => setIsAdvertiseMerchantOpen(false)}
          fallbackTitle="أعلن معنا / اشترك كتاجر — ساري X"
        >
          <AdvertiseMerchantModal
            isOpen={isAdvertiseMerchantOpen}
            onClose={() => setIsAdvertiseMerchantOpen(false)}
            defaultTab={advertiseMerchantTab}
            initialMerchantName={currentUserProfile.name}
            initialPhone={currentUserProfile.phone}
            onNotify={showFeedSyncMessage}
          />
        </ErrorBoundary>
      )}

      {/* AI Telemetry Dyno Diagnostics Modal */}
      {isAiTelemetryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in select-none">
          <div className="w-full max-w-md bg-neutral-950 border border-neutral-800 rounded-3xl p-5 shadow-2xl text-right overflow-hidden relative">
            {/* Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-neutral-800 mb-3.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-cyan-950 border border-cyan-800 text-cyan-400 flex items-center justify-center text-sm shadow-md">
                  <i className="fa-solid fa-microchip" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">تحليل التيليمتري بالذكاء الاصطناعي</h3>
                  <span className="text-[10px] text-cyan-400 font-mono">Sari X AI Dyno & Track Diagnostics</span>
                </div>
              </div>
              <button
                onClick={() => setIsAiTelemetryModalOpen(false)}
                className="w-7 h-7 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            {isLoadingAiReport ? (
              <div className="py-14 text-center space-y-3">
                <div className="w-12 h-12 rounded-full border-2 border-cyan-500 border-t-transparent animate-spin mx-auto" />
                <p className="text-xs font-bold text-white">جارِ تحليل أداء المحرك وعزم الدوران...</p>
                <p className="text-[11px] text-neutral-500">
                  فحص ضغط التيربو، حساب كفاءة الانطلاق، ومطابقة زوايا الدريفت
                </p>
              </div>
            ) : aiReport ? (
              <div className="space-y-3.5 animate-in fade-in">
                {/* Vehicle header */}
                <div className="p-3 bg-neutral-900/80 rounded-2xl border border-neutral-800 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-neutral-400 block">طراز السيارة:</span>
                    <span className="text-xs font-black text-white">{aiReport.vehicleModel}</span>
                  </div>
                  <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950 px-2 py-0.5 rounded-full border border-cyan-800">
                    تم التقييم {aiReport.timestamp}
                  </span>
                </div>

                {/* Metrics Grid */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800 text-right">
                    <span className="text-[10px] text-neutral-400 block mb-0.5">عزم الدوران التقديري (Dyno Torque)</span>
                    <span className="text-xs font-black text-white font-mono">{aiReport.dynoTorqueEst}</span>
                  </div>

                  <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800 text-right">
                    <span className="text-[10px] text-neutral-400 block mb-0.5">كفاءة الانطلاق (Launch Grip)</span>
                    <span className="text-xs font-black text-cyan-400 font-mono">{aiReport.launchEfficiency}</span>
                  </div>

                  <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800 text-right">
                    <span className="text-[10px] text-neutral-400 block mb-0.5">ثبات المنعطفات والتحكم</span>
                    <span className="text-xs font-black text-emerald-400 font-mono">{aiReport.handlingRating}</span>
                  </div>

                  <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800 text-right">
                    <span className="text-[10px] text-neutral-400 block mb-0.5">تبديل القير المثالي (Shift RPM)</span>
                    <span className="text-xs font-black text-amber-400 font-mono">{aiReport.suggestedShiftRpm}</span>
                  </div>
                </div>

                {/* AI Coaching Tip */}
                <div className="p-3.5 bg-linear-to-r from-cyan-950/60 to-neutral-900 rounded-2xl border border-cyan-800/80 text-right">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300 mb-1">
                    <i className="fa-solid fa-graduation-cap" />
                    <span>نصيحة مدرب الذكاء الاصطناعي لحلبات السباق:</span>
                  </div>
                  <p className="text-xs text-neutral-200 leading-relaxed">
                    {aiReport.aiCoachingTip}
                  </p>
                </div>

                {/* Track Suitability */}
                <div className="p-2.5 bg-neutral-900/50 rounded-xl border border-neutral-800 flex items-center justify-between text-xs">
                  <span className="text-neutral-400 text-[11px]">المسار والحلبة الأنسب:</span>
                  <span className="font-bold text-white">{aiReport.trackSuitability}</span>
                </div>

                <button
                  onClick={() => setIsAiTelemetryModalOpen(false)}
                  className="w-full py-2.5 bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs rounded-xl transition-all cursor-pointer shadow-md"
                >
                  إغلاق التقرير الذكي
                </button>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {emergencyState.isEmergencyLocked && (
        <EmergencyLockScreen
          emergencyState={emergencyState}
          isOfficialOwner={isOfficialOwnerIdentity({
            profile: currentUserProfile,
            authSession,
          })}
          onUnlocked={(restored) => {
            setEmergencyState(restored);
            showFeedSyncMessage('تم إلغاء وضع الطوارئ وإعادة تشغيل التطبيق ✓');
          }}
        />
      )}
    </div>
  );
}

