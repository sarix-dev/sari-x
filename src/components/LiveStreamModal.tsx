import React, { useState, useEffect, useRef } from 'react';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import { audioService } from '../services/audioService.ts';
import { OWNER_CONFIG_EVENT, readOwnerQuickConfig } from './SariOwnerQuickPanel.tsx';
import { SARI_NEUTRAL_AVATAR } from '../utils/avatarUtils.ts';
import {
  fetchSharedFeed,
  sendSharedLiveComment,
  subscribeSharedSyncEvents,
  updateSharedLiveState,
} from '../services/sharedSyncService.ts';

interface LiveStreamModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface LiveComment {
  id: string;
  user: string;
  badge: string;
  text: string;
  isHost?: boolean;
  replyTo?: {
    user: string;
    text: string;
  };
}

export const LIVE_CATEGORIES = [
  'تسلية',
  'دراما',
  'عبر وحكم',
  'منتجات',
  'تحديات',
  'موسيقى',
  'فن',
  'رقص',
  'سيارات ومحركات',
  'سباقات ودريفت',
  'دردشة VIP',
  'محاكاة وألعاب',
] as const;

export type LiveCategoryType = (typeof LIVE_CATEGORIES)[number];

type StreamSource = 'voice' | 'camera' | 'studio';
type GuestLayout = 'single' | 'split' | 'grid4' | 'grid8';

interface ActivePoll {
  question: string;
  optionA: { text: string; votes: number };
  optionB: { text: string; votes: number };
  isActive: boolean;
}

interface LiveGoal {
  title: string;
  targetAmount: number;
  currentAmount: number;
  rewardText: string;
  isActive: boolean;
}

interface GuestUser {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  badge: string;
  status: 'online' | 'connected' | 'invited';
  score?: number;
  isMuted?: boolean;
}

interface LiveModerator {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  role: 'super' | 'standard';
  canMuteViewers: boolean;
  canPinComments: boolean;
  canManageGuests: boolean;
  canStartPolls: boolean;
  canFilterWords: boolean;
  assignedAt: string;
}

interface FloatingHeart {
  id: number;
  x: number;
  y: number;
  color: string;
  icon: string;
  size: number;
  rotation: number;
  drift?: number;
  showBadge?: boolean;
}

export const LiveStreamModal: React.FC<LiveStreamModalProps> = ({
  isOpen,
  onClose,
}) => {
  const modalContainerRef = React.useRef<HTMLDivElement>(null);

  // 1. Live State & Phase (Pre-Live Setup vs Active Broadcast)
  const [isLiveActive, setIsLiveActive] = useState(false);
  const [countdownStart, setCountdownStart] = useState<number | null>(null);

  // Pre-live Setup Settings
  const [streamSource, setStreamSource] = useState<StreamSource>('camera');
  const [streamTitle, setStreamTitle] = useState('بث مباشر تفاعلي: عروض النخبة وتجارب ساري X الحية');
  const [streamTopic, setStreamTopic] = useState<LiveCategoryType>('تسلية');
  const [isChallengeJoined, setIsChallengeJoined] = useState(false);
  const [enableLiveCategories, setEnableLiveCategories] = useState<boolean>(
    () => readOwnerQuickConfig().enableLiveCategories
  );

  useEffect(() => {
    const syncConfig = () => setEnableLiveCategories(readOwnerQuickConfig().enableLiveCategories);
    window.addEventListener(OWNER_CONFIG_EVENT, syncConfig);
    window.addEventListener('storage', syncConfig);
    return () => {
      window.removeEventListener(OWNER_CONFIG_EVENT, syncConfig);
      window.removeEventListener('storage', syncConfig);
    };
  }, []);

  // Live Hardware Camera Engine State (Front/Back Flip & Permission Handling)
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraStatus, setCameraStatus] = useState<'idle' | 'active' | 'denied' | 'fallback'>('idle');
  const [cameraStatusMessage, setCameraStatusMessage] = useState<string>('');

  // Active Broadcast Telemetry & Stats
  const [viewersCount, setViewersCount] = useState(24850);
  const [streamDuration, setStreamDuration] = useState(864); // in seconds
  const [liveGiftsEarned, setLiveGiftsEarned] = useState(3840); // SAR
  const [likesCount, setLikesCount] = useState(184250);
  const [likesBump, setLikesBump] = useState(false);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [activeCam, setActiveCam] = useState<'cockpit' | 'exhaust' | 'track'>('cockpit');
  const [activeAudioFx, setActiveAudioFx] = useState<'echo' | 'cabin' | 'normal'>('echo');
  const [gyroStabilizer, setGyroStabilizer] = useState(true);

  // Floating Hearts Burst Effect
  const [floatingHearts, setFloatingHearts] = useState<FloatingHeart[]>([]);

  // Multi-Guest & PK Battle State
  const [guestLayout, setGuestLayout] = useState<GuestLayout>('single');
  const [isPkBattleActive, setIsPkBattleActive] = useState(false);
  const [pkTimeRemaining, setPkTimeRemaining] = useState(298); // 5 min battle
  const [pkHostScore, setPkHostScore] = useState(24850);
  const [pkOpponentScore, setPkOpponentScore] = useState(19420);

  // Guest Quick Control & Enlarge State
  const [selectedGuestForControl, setSelectedGuestForControl] = useState<GuestUser | null>(null);
  const [enlargedGuestId, setEnlargedGuestId] = useState<string | null>(null);

  // Moderators & Live Permissions State
  const [moderatorsList, setModeratorsList] = useState<LiveModerator[]>([
    {
      id: 'mod-1',
      name: 'عبدالله العتيبي',
      handle: 'Abdullah_VIP',
      avatar: SARI_NEUTRAL_AVATAR,
      role: 'super',
      canMuteViewers: true,
      canPinComments: true,
      canManageGuests: true,
      canStartPolls: true,
      canFilterWords: true,
      assignedAt: 'منذ يومين',
    },
    {
      id: 'mod-2',
      name: 'كابتن ريان',
      handle: 'Rayan_Drift',
      avatar: '/src/assets/images/modern_neutral_suv_1797015458219.jpg',
      role: 'standard',
      canMuteViewers: true,
      canPinComments: true,
      canManageGuests: false,
      canStartPolls: true,
      canFilterWords: true,
      assignedAt: 'منذ أسبوع',
    },
  ]);
  const [isAddingModerator, setIsAddingModerator] = useState(false);

  // Beauty & Visual Filters
  const [beautySmoothness, setBeautySmoothness] = useState(70);
  const [activeVisualFilter, setActiveVisualFilter] = useState<'none' | 'sari_night' | 'desert_gold' | 'neon_cyber'>('sari_night');

  // Active Drawers / Modals
  const [activeDrawer, setActiveDrawer] = useState<
    | 'none'
    | 'settings'
    | 'promotion'
    | 'share'
    | 'polls'
    | 'fan_club'
    | 'goals'
    | 'rewards'
    | 'beauty'
    | 'audio'
    | 'multi_guest'
    | 'quick_settings'
    | 'messages'
    | 'highlights'
    | 'moderators'
    | 'guest_control'
  >('none');

  // Multi-Guest list
  // Multi-Guest list (Expanded to 8+ guests for up to 8 live multi-guests)
  const [guestList, setGuestList] = useState<GuestUser[]>([
    {
      id: 'g-1',
      name: 'فهد_ساري',
      handle: 'Fahad_VIP',
      avatar: '/src/assets/images/modern_neutral_coupe_1797015457954.jpg',
      badge: 'VIP 5 Super Star',
      status: 'online',
      score: 19420,
    },
    {
      id: 'g-2',
      name: 'سلطان_الرياض',
      handle: 'Sultan_SariX',
      avatar: '/src/assets/images/modern_neutral_suv_1797015458219.jpg',
      badge: 'عضو النخبة VIP',
      status: 'online',
      score: 8300,
    },
    {
      id: 'g-3',
      name: 'كابتن_ديراب',
      handle: 'Dirab_VIP',
      avatar: '/src/assets/images/modern_neutral_sedan_1797015458445.jpg',
      badge: 'بطل التحديات 🏆',
      status: 'online',
      score: 14200,
    },
    {
      id: 'g-4',
      name: 'تركي_العنزي',
      handle: 'Turki_SariX',
      avatar: SARI_NEUTRAL_AVATAR,
      badge: 'VIP 3',
      status: 'online',
      score: 5100,
    },
    {
      id: 'g-5',
      name: 'بدر_العتيبي',
      handle: 'Bader_SariX',
      avatar: '/src/assets/images/modern_neutral_sedan_1797015458445.jpg',
      badge: 'VIP 4 الذهبي',
      status: 'online',
      score: 9750,
    },
    {
      id: 'g-6',
      name: 'سعود_المطيري',
      handle: 'Saud_Elite',
      avatar: '/src/assets/images/modern_neutral_coupe_1797015457954.jpg',
      badge: 'نجم البث 🌟',
      status: 'online',
      score: 11200,
    },
    {
      id: 'g-7',
      name: 'مشعل_الرياض',
      handle: 'Meshal_SariX',
      avatar: '/src/assets/images/modern_neutral_suv_1797015458219.jpg',
      badge: 'داعم مميز',
      status: 'online',
      score: 6400,
    },
    {
      id: 'g-8',
      name: 'نايف_الشمري',
      handle: 'Naif_Riyadh',
      avatar: SARI_NEUTRAL_AVATAR,
      badge: 'VIP 2',
      status: 'online',
      score: 4300,
    },
  ]);

  // Connected guest slots (in grid or split mode, up to 8 guests)
  const [connectedGuests, setConnectedGuests] = useState<GuestUser[]>([]);

  // Polls & Live Goals State
  const [activePoll, setActivePoll] = useState<ActivePoll>({
    question: 'ما الفقرة القادمة التي تفضلونها في البث؟',
    optionA: { text: 'استعراض عروض المتاجر والمنتجات', votes: 1420 },
    optionB: { text: 'تحديات تفاعلية وجوائز الجمهور', votes: 980 },
    isActive: true,
  });

  const [liveGoal, setLiveGoal] = useState<LiveGoal>({
    title: 'التاج الملكي',
    targetAmount: 5000,
    currentAmount: 3840,
    rewardText: 'فقرة احتفالية خاصة وتكريم الداعمين المباشر 👑',
    isActive: true,
  });

  // Settings State
  const [streamQuality, setStreamQuality] = useState<'1080p' | '720p' | 'auto'>('1080p');
  const [filterOffensiveComments, setFilterOffensiveComments] = useState(true);
  const [slowModeComments, setSlowModeComments] = useState(false);
  const [ageRestricted, setAgeRestricted] = useState(false);
  const [saveReplay, setSaveReplay] = useState(true);
  const [antiFlicker, setAntiFlicker] = useState<'50Hz' | '60Hz'>('60Hz');
  const [streamOrientation, setStreamOrientation] = useState<'portrait' | 'landscape'>('portrait');

  // Promotion State
  const [promoBoostLevel, setPromoBoostLevel] = useState<'starter' | 'pro' | 'vip'>('pro');
  const [isPromoActive, setIsPromoActive] = useState(false);

  // Gift Alert State
  const [activeGiftAnimation, setActiveGiftAnimation] = useState<{
    name: string;
    sender: string;
    icon: string;
  } | null>(null);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Chat comments & Swipe-to-reply state
  const [comments, setComments] = useState<LiveComment[]>([
    { id: '1', user: 'فهد_ساري', badge: 'VIP 5', text: 'ما شاء الله تبارك الرحمن! أجواء البث والصوت ولا أروع 🔥🔥' },
    { id: '2', user: 'سلطان_الرياض', badge: 'عضو النخبة VIP', text: 'مستمتعين بالتفاعل والفقرات المميزة يا كابتن ساري 👏' },
    { id: '3', user: 'خالد_الشمري', badge: 'VIP 3', text: 'أقوى بث مباشر شفته على منصة ساري X اليوم 👑' },
  ]);
  const [inputChat, setInputChat] = useState('');
  const [replyingToComment, setReplyingToComment] = useState<LiveComment | null>(null);
  const [swipedCommentId, setSwipedCommentId] = useState<string | null>(null);
  const [swipeTranslateX, setSwipeTranslateX] = useState<number>(0);
  const touchStartRef = React.useRef<{ x: number; y: number } | null>(null);
  const chatInputRef = React.useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  // Live Timer & Chat & PK battle ticker
  useEffect(() => {
    if (!isOpen || !isLiveActive) return;

    const streamTimer = setInterval(() => {
      setStreamDuration((prev) => prev + 1);
      if (isPkBattleActive) {
        setPkTimeRemaining((prev) => (prev > 0 ? prev - 1 : 0));
        // Random slight fluctuation in PK scores
        setPkHostScore((prev) => prev + Math.floor(Math.random() * 80));
        setPkOpponentScore((prev) => prev + Math.floor(Math.random() * 65));
      }
    }, 1000);

    const chatTimer = setInterval(() => {
      const mockUsers = ['تركي_العنزي', 'بدر_العتيبي', 'سعود_المطيري', 'مشعل_الرياض', 'نايف_VIP', 'عبدالله_VIP'];
      const mockTexts = [
        'مبدع ومتميز دائماً ما شاء الله 🔥🔥',
        'تغطية احترافية وعروض قوية!',
        'أرسلت لك شعلة التقدير الفضية ✨',
        'جودة الصوت والأجواء خيالية 🖤',
        'ساري X منصة النخبة الأولى 🌟',
        'تفاعل وحماس الجمهور ولا غلطه!',
      ];
      const randomUser = mockUsers[Math.floor(Math.random() * mockUsers.length)];
      const randomText = mockTexts[Math.floor(Math.random() * mockTexts.length)];

      setComments((prev) => [
        ...prev.slice(-15),
        {
          id: Date.now().toString(),
          user: randomUser,
          badge: 'عضو VIP',
          text: randomText,
        },
      ]);

      // Fluctuate viewers & likes
      setViewersCount((prev) => prev + Math.floor(Math.random() * 25) - 10);
      setLikesCount((prev) => prev + Math.floor(Math.random() * 35));
    }, 2800);

    return () => {
      clearInterval(streamTimer);
      clearInterval(chatTimer);
    };
  }, [isOpen, isLiveActive, isPkBattleActive]);

  // Real-time cross-device live chat & room state synchronization
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetchSharedFeed().then((snap) => {
      if (!active || !snap?.live) return;
      if (snap.live.comments?.length) {
        setComments((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          const incoming = snap.live.comments
            .filter((c) => !seen.has(c.id))
            .map((c) => ({
              id: c.id,
              user: c.user,
              badge: c.badge,
              text: c.text,
              isHost: c.isHost,
              replyTo: c.replyTo,
            }));
          return incoming.length > 0 ? [...prev, ...incoming].slice(-40) : prev;
        });
      }
    });

    const unsub = subscribeSharedSyncEvents((evt) => {
      if (!active) return;
      if (evt.type === 'live_comment') {
        setComments((prev) => {
          if (prev.some((c) => c.id === evt.comment.id)) return prev;
          return [
            ...prev.slice(-39),
            {
              id: evt.comment.id,
              user: evt.comment.user,
              badge: evt.comment.badge,
              text: evt.comment.text,
              isHost: evt.comment.isHost,
              replyTo: evt.comment.replyTo,
            },
          ];
        });
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [isOpen]);

  const stopLiveCameraStream = () => {
    if (liveStreamRef.current) {
      liveStreamRef.current.getTracks().forEach((track) => track.stop());
      liveStreamRef.current = null;
    }
    const videoStream = liveVideoRef.current?.srcObject as MediaStream | null;
    if (videoStream) {
      videoStream.getTracks().forEach((track) => track.stop());
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = null;
      }
    }
  };

  const startLiveCameraStream = async (targetFacing: 'environment' | 'user') => {
    setCameraStatusMessage('');
    stopLiveCameraStream();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('fallback');
      setCameraStatusMessage('المتصفح لا يدعم الوصول المباشر للكاميرا؛ تم تفعيل وضع المعاينة البديل.');
      return;
    }

    try {
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: targetFacing } },
          audio: true,
        });
      } catch (primaryErr) {
        const errName = primaryErr instanceof DOMException ? primaryErr.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          throw primaryErr;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: targetFacing } },
          audio: false,
        });
      }

      liveStreamRef.current = stream;
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        await liveVideoRef.current.play().catch(() => {});
      }
      setCameraStatus('active');
    } catch {
      setCameraStatus('denied');
      setCameraStatusMessage(
        'لم يتم السماح بالكاميرا أو الكاميرا غير متاحة حالياً. فعّل إذن الكاميرا والميكروفون من إعدادات المتصفح/الجهاز ثم اضغط إعادة المحاولة.'
      );
    }
  };

  useEffect(() => {
    if (isOpen && streamSource === 'camera') {
      startLiveCameraStream(facingMode);
    } else {
      stopLiveCameraStream();
    }
    return () => {
      stopLiveCameraStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, streamSource, facingMode]);

  if (!isOpen) return null;

  const handleSelectLiveCategory = (cat: LiveCategoryType) => {
    audioService.playClickSound();
    setStreamTopic(cat);
    if (!streamTitle.trim()) {
      setStreamTitle(`بث مباشر (${cat}) - منصة ساري X`);
    }
  };

  const handleFlipLiveCamera = () => {
    audioService.playClickSound();
    if (streamSource === 'camera') {
      const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
      setFacingMode(nextFacing);
      showToast(
        nextFacing === 'user'
          ? 'تم التبديل إلى الكاميرا الأمامية 🔄'
          : 'تم التبديل إلى الكاميرا الخلفية 🔄'
      );
    } else {
      const angles: ('cockpit' | 'exhaust' | 'track')[] = ['cockpit', 'exhaust', 'track'];
      const next = angles[(angles.indexOf(activeCam) + 1) % angles.length];
      setActiveCam(next);
      showToast(`زاوية العرض: ${next === 'cockpit' ? 'القريبة' : next === 'exhaust' ? 'الجانبية' : 'الواسعة'}`);
    }
  };

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Launch Live with 3-second countdown
  const handleStartLiveCountdown = () => {
    audioService.playClickSound();
    setCountdownStart(3);
    const countdownTimer = setInterval(() => {
      setCountdownStart((prev) => {
        if (!prev || prev <= 1) {
          clearInterval(countdownTimer);
          audioService.playRecordBeep(true);
          setIsLiveActive(true);
          updateSharedLiveState({
            isActive: true,
            title: streamTitle || 'بث ساري X المباشر',
            hostName: 'ساري العتيبي',
          });
          showToast('أنت الآن على الهواء مباشرة! 🔴 استمتع بالبث');
          return null;
        }
        audioService.playClickSound();
        return prev - 1;
      });
    }, 1000);
  };

  const handleSendGift = (name: string, sarValue: number, icon: string) => {
    audioService.playCelebrationSound();
    setLiveGiftsEarned((prev) => prev + sarValue);
    setPkHostScore((prev) => prev + sarValue * 10);
    setLiveGoal((prev) => ({
      ...prev,
      currentAmount: Math.min(prev.targetAmount, prev.currentAmount + sarValue),
    }));
    setActiveGiftAnimation({
      name,
      sender: 'أنت (عضو داعم VIP)',
      icon,
    });
    setTimeout(() => {
      setActiveGiftAnimation(null);
    }, 2500);
  };

  const handleTriggerReply = (comment: LiveComment) => {
    audioService.playClickSound();
    setReplyingToComment(comment);
    showToast(`تم تفعيل الرد على تعليق @${comment.user} 💬`);
    setTimeout(() => {
      chatInputRef.current?.focus();
    }, 60);
  };

  const handleSendComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputChat.trim()) return;
    const newComment: LiveComment = {
      id: `lc-${Date.now()}`,
      user: 'ساري العتيبي (أنت)',
      badge: 'مضيف البث 👑',
      text: inputChat.trim(),
      isHost: true,
      replyTo: replyingToComment
        ? {
            user: replyingToComment.user,
            text: replyingToComment.text,
          }
        : undefined,
    };
    setComments((prev) => [...prev, newComment]);
    sendSharedLiveComment(newComment);
    setInputChat('');
    setReplyingToComment(null);
  };

  // Ultra-responsive Tap-to-Like with Zero Latency & +10 Likes Multiplier
  const handleSpawnHeart = (e?: React.MouseEvent | React.TouchEvent) => {
    // 1. Instant state update: increment likes by 10 per single tap & pulse top counter!
    setLikesCount((prev) => prev + 10);
    setLikesBump(true);
    setTimeout(() => setLikesBump(false), 220);

    if (isPkBattleActive) {
      setPkHostScore((prev) => prev + 10);
    }

    // Play light click sound non-blocking
    audioService.playClickSound();

    // 2. Coordinate calculation (at click position or center-right if triggered by button)
    let clientX = window.innerWidth * 0.75;
    let clientY = window.innerHeight * 0.7;

    if (e && 'clientX' in e && e.clientX && e.clientY) {
      clientX = e.clientX;
      clientY = e.clientY;
    } else if (e && 'touches' in e && e.touches && e.touches[0]) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    }

    // Convert to percentage inside modal container (bounded)
    const bounds = modalContainerRef.current?.getBoundingClientRect();
    let x = 75;
    let y = 70;
    if (bounds) {
      x = Math.max(10, Math.min(90, ((clientX - bounds.left) / bounds.width) * 100));
      y = Math.max(15, Math.min(85, ((clientY - bounds.top) / bounds.height) * 100));
    }

    // Vibrant TikTok color palette
    const colors = ['#f43f5e', '#ec4899', '#22d3ee', '#fbbf24', '#a855f7', '#ff007f'];
    const now = Date.now();

    // Spawn a burst of 3 energetic hearts + a +10 badge, all floating upwards towards top counter
    const newHearts: FloatingHeart[] = [
      {
        id: now,
        x: x,
        y: y,
        color: colors[Math.floor(Math.random() * colors.length)],
        icon: 'fa-heart',
        size: 32,
        rotation: (Math.random() - 0.5) * 35,
        drift: (Math.random() - 0.5) * 45,
        showBadge: true,
      },
      {
        id: now + 1,
        x: Math.max(8, Math.min(92, x + (Math.random() * 10 - 5))),
        y: y + (Math.random() * 6 - 3),
        color: colors[Math.floor(Math.random() * colors.length)],
        icon: 'fa-heart',
        size: 24,
        rotation: (Math.random() - 0.5) * 45,
        drift: (Math.random() - 0.5) * 60,
        showBadge: false,
      },
      {
        id: now + 2,
        x: Math.max(8, Math.min(92, x + (Math.random() * 14 - 7))),
        y: y + (Math.random() * 8 - 4),
        color: colors[Math.floor(Math.random() * colors.length)],
        icon: 'fa-heart',
        size: 20,
        rotation: (Math.random() - 0.5) * 50,
        drift: (Math.random() - 0.5) * 55,
        showBadge: false,
      },
    ];

    setFloatingHearts((prev) => [...prev.slice(-20), ...newHearts]);

    // Fast cleanup after flying to the top
    setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((h) => h.id < now));
    }, 700);
  };

  // Global screen tap handler - ignores interactive controls & forms
  const handleScreenTap = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isLiveActive || activeDrawer !== 'none') return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, textarea, form, a, [role="button"], .no-tap-like')) {
      return;
    }
    handleSpawnHeart(e);
  };

  const handleVotePoll = (option: 'A' | 'B') => {
    audioService.playClickSound();
    setActivePoll((prev) => ({
      ...prev,
      [option === 'A' ? 'optionA' : 'optionB']: {
        ...prev[option === 'A' ? 'optionA' : 'optionB'],
        votes: prev[option === 'A' ? 'optionA' : 'optionB'].votes + 1,
      },
    }));
    showToast('تم تسجيل تصويتك في استطلاع البث بنجاح!');
  };

  // Multi-guest connection handler (Supports up to 8 guests)
  const handleConnectGuest = (guest: GuestUser) => {
    audioService.playAirHorn();
    if (!connectedGuests.some((g) => g.id === guest.id)) {
      if (connectedGuests.length >= 8) {
        showToast('تم الوصول للحد الأقصى لعدد الضيوف (8 ضيوف في البث)');
        return;
      }
      const nextGuests = [...connectedGuests, { ...guest, status: 'connected' as const }];
      setConnectedGuests(nextGuests);
      if (guestLayout === 'single') {
        setGuestLayout('split');
      } else if (nextGuests.length > 3 && guestLayout !== 'grid8') {
        setGuestLayout('grid8');
      }
      showToast(`تم ربط الاتصال المباشر مع ${guest.name}! (${nextGuests.length}/8 ضيوف) 👥`);
    }
    setActiveDrawer('none');
  };

  const handleDisconnectGuest = (guestId: string) => {
    setConnectedGuests((prev) => prev.filter((g) => g.id !== guestId));
    if (enlargedGuestId === guestId) {
      setEnlargedGuestId(null);
    }
    if (connectedGuests.length <= 1) {
      setGuestLayout('single');
      setIsPkBattleActive(false);
    }
    showToast('تم فصل اتصال الضيف');
  };

  // 1. كتم / إلغاء كتم صوت الضيف
  const handleToggleMuteGuest = (guestId: string) => {
    audioService.playClickSound();
    setConnectedGuests((prev) =>
      prev.map((g) => {
        if (g.id === guestId) {
          const nextMuted = !g.isMuted;
          showToast(nextMuted ? `تم كتم صوت الضيف ${g.name} 🔇` : `تم تفعيل صوت الضيف ${g.name} 🎙️`);
          return { ...g, isMuted: nextMuted };
        }
        return g;
      })
    );
    setSelectedGuestForControl((prev) => (prev && prev.id === guestId ? { ...prev, isMuted: !prev.isMuted } : prev));
  };

  // 2. إخراج الضيف من البث
  const handleKickGuest = (guestId: string) => {
    audioService.playAirHorn();
    const guest = connectedGuests.find((g) => g.id === guestId) || guestList.find((g) => g.id === guestId);
    handleDisconnectGuest(guestId);
    setSelectedGuestForControl(null);
    setActiveDrawer('none');
    showToast(`تم إخراج الضيف ${guest?.name || ''} من البث المباشر`);
  };

  // 3. تكبير / توسيع مشهد الضيف أو المساحة
  const handleToggleEnlargeGuest = (guestId: string) => {
    audioService.playClickSound();
    const guest = connectedGuests.find((g) => g.id === guestId) || guestList.find((g) => g.id === guestId);
    if (enlargedGuestId === guestId) {
      setEnlargedGuestId(null);
      showToast('تمت استعادة مشهد التقسيم المتساوي');
    } else {
      setEnlargedGuestId(guestId);
      showToast(`تم تكبير وتوسيع مساحة مشهد الضيف ${guest?.name || ''} 🔍`);
    }
    setActiveDrawer('none');
  };

  // 4. إدارة صلاحيات المشرفين
  const handleToggleModeratorPermission = (
    modId: string,
    permission: 'canMuteViewers' | 'canPinComments' | 'canManageGuests' | 'canStartPolls' | 'canFilterWords'
  ) => {
    audioService.playClickSound();
    setModeratorsList((prev) =>
      prev.map((m) => {
        if (m.id === modId) {
          const updated = { ...m, [permission]: !m[permission] };
          showToast(`تم تحديث صلاحية المشرف ${m.name}`);
          return updated;
        }
        return m;
      })
    );
  };

  const handleRemoveModerator = (modId: string) => {
    audioService.playClickSound();
    const mod = moderatorsList.find((m) => m.id === modId);
    setModeratorsList((prev) => prev.filter((m) => m.id !== modId));
    showToast(`تم إلغاء صلاحيات الإشراف عن ${mod?.name || ''}`);
  };

  const handleAddModerator = (user: { name: string; handle: string; avatar: string }) => {
    audioService.playCelebrationSound();
    const newMod: LiveModerator = {
      id: `mod-${Date.now()}`,
      name: user.name,
      handle: user.handle,
      avatar: user.avatar,
      role: 'standard',
      canMuteViewers: true,
      canPinComments: true,
      canManageGuests: true,
      canStartPolls: true,
      canFilterWords: true,
      assignedAt: 'الآن',
    };
    setModeratorsList((prev) => [...prev, newMod]);
    setIsAddingModerator(false);
    showToast(`تم تعيين ${user.name} كمشرف للبث بنجاح ومنحه الصلاحيات 🛡️`);
  };

  // Start PK Battle
  const handleStartPkBattle = () => {
    audioService.playAirHorn();
    if (connectedGuests.length === 0) {
      // Auto-connect top guest for PK
      setConnectedGuests([guestList[0]]);
      setGuestLayout('split');
    }
    setIsPkBattleActive(true);
    setPkTimeRemaining(300);
    setActiveDrawer('none');
    showToast('بدأت جولة تحدي الـ PK التنافسية! أرسل الدعم لرفع نقاط ساري ⚔️🔥');
  };

  const totalPollVotes = activePoll.optionA.votes + activePoll.optionB.votes;
  const percentA = totalPollVotes > 0 ? Math.round((activePoll.optionA.votes / totalPollVotes) * 100) : 50;
  const percentB = 100 - percentA;

  const totalPk = pkHostScore + pkOpponentScore;
  const hostPkPercent = totalPk > 0 ? Math.round((pkHostScore / totalPk) * 100) : 50;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 select-none animate-in fade-in">
      <div
        ref={modalContainerRef}
        className={`relative w-full h-full ${
          streamOrientation === 'landscape'
            ? 'max-w-[980px] md:h-[600px] md:max-h-[92vh] md:rounded-3xl border border-cyan-500/40 shadow-[0_0_60px_rgba(6,182,212,0.25)]'
            : 'max-w-[430px]'
        } bg-neutral-950 flex flex-col overflow-hidden shadow-2xl text-right transition-all duration-300`}
      >
        {/* Prominent Floating Back Button in Landscape Mode or 8-Seat Cinematic Guest Grid */}
        {(streamOrientation === 'landscape' || guestLayout === 'grid8') && (
          <div className="absolute top-3 right-3 z-50 pointer-events-auto flex items-center gap-2 animate-in fade-in duration-200">
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                if (streamOrientation === 'landscape') {
                  setStreamOrientation('portrait');
                  showToast('تمت العودة إلى الوضع الطولي 📱');
                } else if (guestLayout === 'grid8') {
                  setGuestLayout('single');
                  showToast('تمت العودة لعرض الكاميرا الفردية 🎥');
                }
              }}
              className="py-1.5 px-3 rounded-full bg-black/85 hover:bg-black border-2 border-cyan-400 text-cyan-300 hover:text-white text-xs font-black shadow-[0_0_20px_rgba(6,182,212,0.6)] backdrop-blur-md flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
              title="العودة للخلف فوراً"
            >
              <i className="fa-solid fa-arrow-right text-[11px] text-cyan-400" />
              <span>
                {streamOrientation === 'landscape' ? 'رجوع للوضع الطولي 📱' : 'رجوع للمقعد الفردي ↩️'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-red-950/90 hover:bg-red-900 border border-red-500 text-white flex items-center justify-center text-xs shadow-lg cursor-pointer transition-transform active:scale-95"
              title="مغادرة البث المباشر والعودة للتطبيق"
            >
              ✕
            </button>
          </div>
        )}

        {/* Floating Animated Hearts & +10 Badges Layer */}
        <div className="absolute inset-0 pointer-events-none z-40 overflow-hidden">
          {floatingHearts.map((h) => (
            <div
              key={h.id}
              style={{
                left: `${h.x}%`,
                top: `${h.y}%`,
                '--rot': `${h.rotation}deg`,
                '--drift': `${h.drift || 0}px`,
              } as React.CSSProperties}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none animate-burst-heart select-none"
            >
              <i
                className={`fa-solid ${h.icon}`}
                style={{
                  color: h.color,
                  fontSize: `${h.size}px`,
                  filter: `drop-shadow(0 0 10px ${h.color}) drop-shadow(0 0 20px ${h.color})`,
                }}
              />
              {h.showBadge && (
                <span
                  style={{
                    color: '#ffffff',
                    backgroundColor: h.color,
                    boxShadow: `0 0 10px ${h.color}`,
                  }}
                  className="mt-1 px-1.5 py-0.2 rounded-full font-black text-[10px] font-mono leading-none tracking-tight animate-plus-ten border border-white/80"
                >
                  +10
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Background Visual Stream & Zero-Latency Screen Tap Zone */}
        <div
          onClick={handleScreenTap}
          className={`absolute inset-0 z-0 ${isLiveActive ? 'cursor-pointer active:scale-[0.998] transition-transform' : ''}`}
          aria-label="انقر لإرسال 10 إعجابات فورية"
        >
          {streamSource === 'camera' && (
            <video
              ref={liveVideoRef}
              autoPlay
              playsInline
              muted
              style={{
                filter:
                  activeVisualFilter === 'sari_night'
                    ? 'contrast(1.15) saturate(1.15)'
                    : activeVisualFilter === 'desert_gold'
                    ? 'sepia(0.25) contrast(1.1) saturate(1.2)'
                    : activeVisualFilter === 'neon_cyber'
                    ? 'saturate(1.4) contrast(1.2) hue-rotate(160deg)'
                    : 'none',
              }}
              className={`w-full h-full object-cover ${
                facingMode === 'user' ? '-scale-x-100' : ''
              } ${cameraStatus === 'active' ? 'block' : 'hidden'}`}
            />
          )}

          {(streamSource !== 'camera' || cameraStatus !== 'active') && (
            <div
              aria-hidden="true"
              className="relative w-full h-full overflow-hidden bg-gradient-to-b from-neutral-950 via-[#070b12] to-black transition-all duration-700"
            >
              {/* Soft luxury ambient light glows calibrated to visual filter & framing */}
              <div
                className={`absolute -top-24 ${
                  activeCam === 'exhaust'
                    ? '-left-20'
                    : activeCam === 'track'
                    ? 'left-1/2 -translate-x-1/2'
                    : '-right-20'
                } w-80 h-80 rounded-full blur-3xl transition-all duration-700 ${
                  activeVisualFilter === 'desert_gold'
                    ? 'bg-amber-500/15'
                    : activeVisualFilter === 'neon_cyber'
                    ? 'bg-cyan-500/20'
                    : activeVisualFilter === 'none'
                    ? 'bg-white/[0.04]'
                    : 'bg-cyan-500/12'
                }`}
              />
              <div
                className={`absolute -bottom-28 ${
                  activeCam === 'exhaust' ? '-right-16' : '-left-16'
                } w-96 h-96 rounded-full blur-3xl transition-all duration-700 ${
                  activeVisualFilter === 'desert_gold'
                    ? 'bg-amber-700/15'
                    : activeVisualFilter === 'neon_cyber'
                    ? 'bg-indigo-600/20'
                    : activeVisualFilter === 'none'
                    ? 'bg-neutral-800/20'
                    : 'bg-amber-400/10'
                }`}
              />

              {/* Subtle architectural radial sheen */}
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(34,211,238,0.06),transparent_62%)]" />

              {/* Calm minimal Sari X studio centerpiece when broadcasting without camera */}
              {isLiveActive && guestLayout === 'single' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <div
                    className={`w-28 h-28 rounded-full border border-white/10 bg-white/[0.02] backdrop-blur-xs flex items-center justify-center shadow-[0_0_50px_rgba(34,211,238,0.08)] ${
                      streamSource === 'voice' ? 'animate-pulse' : ''
                    }`}
                  >
                    <SariXBrandEmblem size={44} glow={false} />
                  </div>
                  <span className="mt-3 text-[10px] font-bold tracking-[0.22em] text-neutral-500 uppercase">
                    {streamSource === 'voice' ? 'Sari X Audio Lounge' : 'Sari X Studio'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Subtle edge gradient only when camera is active so the live viewfinder is never obscured */}
          <div
            className={`absolute inset-0 pointer-events-none ${
              streamSource === 'camera' && cameraStatus === 'active'
                ? 'bg-gradient-to-t from-black/50 via-transparent to-black/35'
                : 'bg-gradient-to-t from-black/75 via-transparent to-black/45'
            }`}
          />
        </div>

        {/* 3-2-1 Countdown Overlay */}
        {countdownStart !== null && (
          <div className="absolute inset-0 z-50 bg-black/80 flex flex-col items-center justify-center animate-in zoom-in-75">
            <span className="text-sm font-bold text-pink-400 mb-2">استعد للبث المباشر</span>
            <div className="text-8xl font-black text-rose-500 font-mono drop-shadow-[0_0_30px_#f43f5e] animate-ping">
              {countdownStart}
            </div>
          </div>
        )}

        {/* Toast feedback */}
        {toastMessage && (
          <div className="absolute top-16 left-4 right-4 z-50 p-2.5 bg-pink-950/95 border border-pink-500 rounded-xl shadow-2xl text-center text-xs font-bold text-pink-200 animate-in fade-in duration-200">
            {toastMessage}
          </div>
        )}

        {/* Big Gift Animation Pop */}
        {activeGiftAnimation && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center pointer-events-none animate-in zoom-in-75 duration-300">
            <div className="text-6xl text-amber-300 drop-shadow-[0_0_30px_rgba(252,211,77,0.9)] animate-bounce mb-3">
              <i className={`fa-solid ${activeGiftAnimation.icon}`} />
            </div>
            <div className="bg-black/85 backdrop-blur-md border border-amber-500/80 px-4 py-2 rounded-2xl text-center shadow-2xl">
              <span className="text-xs font-bold text-amber-300 block">{activeGiftAnimation.sender}</span>
              <span className="text-sm font-black text-white">أرسل هدية: {activeGiftAnimation.name} 💎</span>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PHASE 1: شاشة تحضير البث (PRE-LIVE SETUP SCREEN)                          */}
        {/* ========================================================================= */}
        {!isLiveActive ? (
          <div className="relative z-20 flex-1 flex flex-col justify-between p-3.5 overflow-y-auto no-scrollbar">
            {/* 1. شريط الأصول العلوي (Top Assets Bar) */}
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-2">
                <div className="relative">
                  <img
                    src="/assets/aistudio/1795362299344_f7d49d07.jpg"
                    alt="Host"
                    className="w-10 h-10 rounded-full object-cover object-center bg-neutral-950 border-2 border-pink-500 shadow-md"
                  />
                  <span className="absolute -bottom-1 -right-1 text-[8px] font-bold bg-pink-600 text-white px-1 rounded-sm shadow-sm">
                    غلاف
                  </span>
                </div>
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1">
                    <span>ساري العتيبي</span>
                    <i className="fa-solid fa-circle-check text-cyan-400 text-[9px]" />
                  </div>
                  <button
                    type="button"
                    onClick={() => showToast('يمكنك تغيير صورة غلاف البث من المعرض')}
                    className="text-[10px] text-neutral-400 hover:text-pink-400 cursor-pointer transition-colors"
                  >
                    تغيير الغلاف
                  </button>
                </div>
              </div>

              {/* زر مكافآت البث المتزايدة وقلب الكاميرا وزر الإغلاق */}
              <div className="flex items-center gap-1.5">
                {streamSource === 'camera' && (
                  <button
                    type="button"
                    onClick={handleFlipLiveCamera}
                    className="px-2.5 py-1 rounded-full bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700 text-amber-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer shadow-md"
                    title="تبديل الكاميرا الأمامية والخلفية"
                  >
                    <span>قلب الكاميرا 🔄</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setActiveDrawer('rewards');
                  }}
                  className="px-2.5 py-1 rounded-full bg-linear-to-r from-amber-500/25 via-pink-500/25 to-purple-500/25 border border-amber-400/80 text-amber-300 text-[10px] font-black flex items-center gap-1.5 shadow-[0_0_12px_rgba(251,191,36,0.3)] hover:scale-102 transition-transform cursor-pointer"
                >
                  <i className="fa-solid fa-gem text-amber-300 animate-pulse text-[11px]" />
                  <span>مكافآت البث</span>
                  <span className="bg-amber-400 text-black px-1 rounded-xs text-[9px] font-mono font-bold">+1,500</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="w-8 h-8 rounded-full bg-black/60 hover:bg-neutral-800 text-white flex items-center justify-center text-xs border border-neutral-700 cursor-pointer shadow-md"
                  title="إغلاق"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* شريط حالة الكاميرا وإعادة طلب الإذن عند اختيار كاميرا الجهاز */}
            {streamSource === 'camera' && (
              <div className="mt-2 bg-zinc-950/85 backdrop-blur-md border border-zinc-800 rounded-2xl p-2.5 flex items-center justify-between gap-2 shadow-lg">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-400">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        cameraStatus === 'active' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                      }`}
                    />
                    <span>الكاميرا: {facingMode === 'environment' ? 'الخلفية' : 'الأمامية'}</span>
                  </div>
                  {cameraStatus !== 'active' && (
                    <p className="text-[10px] text-amber-200 mt-0.5 leading-snug">
                      {cameraStatusMessage || 'جاري طلب صلاحية الكاميرا...'}
                    </p>
                  )}
                </div>
                {cameraStatus !== 'active' ? (
                  <button
                    type="button"
                    onClick={() => startLiveCameraStream(facingMode)}
                    className="bg-amber-500 hover:bg-amber-400 text-black font-black px-3 py-1.5 rounded-xl text-[10px] shrink-0 cursor-pointer"
                  >
                    طلب إذن وتشغيل الكاميرا الآن
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleFlipLiveCamera}
                    className="bg-zinc-800 hover:bg-zinc-700 text-white font-bold px-3 py-1.5 rounded-xl text-[10px] shrink-0 cursor-pointer"
                  >
                    {facingMode === 'environment' ? 'تبديل للأمامية 🔄' : 'تبديل للخلفية 🔄'}
                  </button>
                )}
              </div>
            )}

            {/* 2. منطقة التحديات والضيوف */}
            <div className="my-2.5">
              <div className="relative overflow-hidden rounded-2xl bg-linear-to-r from-purple-950/80 via-black/80 to-pink-950/80 border border-purple-500/60 p-3 shadow-xl">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-purple-600/30 border border-purple-400 flex items-center justify-center text-purple-300 text-base shadow-md">
                      <i className="fa-solid fa-bolt-lightning animate-bounce text-amber-400" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-black bg-rose-600 text-white px-1.5 py-0.2 rounded-xs uppercase">
                          تحدي حصري
                        </span>
                        <h4 className="text-xs font-black text-white">تحدي فري فاير: ساحة العاصفة</h4>
                      </div>
                      <p className="text-[10px] text-neutral-300 mt-0.5">
                        تنافس مع صناع المحتوى في ساحة العاصفة واكسب هدايا مضاعفة وتأهل للصدارة!
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setIsChallengeJoined(!isChallengeJoined);
                      showToast(
                        isChallengeJoined
                          ? 'تم إلغاء التسجيل في تحدي ساحة العاصفة'
                          : 'تم التسجيل في تحدي فري فاير: ساحة العاصفة بنجاح! ⚡'
                      );
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[10px] font-black shrink-0 transition-transform active:scale-95 cursor-pointer shadow-md ${
                      isChallengeJoined
                        ? 'bg-purple-950 text-purple-300 border border-purple-500'
                        : 'bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white'
                    }`}
                  >
                    {isChallengeJoined ? 'منضم للتحدي ✓' : 'انضمام الآن'}
                  </button>
                </div>
              </div>
            </div>

            {/* 3. شريط الأدوات الأوسط (الترويج، مشاركة البث، التصويت، مجتمع المعجبين، الإعدادات) */}
            <div className="my-1.5 p-2 bg-black/60 backdrop-blur-md rounded-2xl border border-neutral-800 shadow-lg">
              <div className="grid grid-cols-5 gap-1.5 text-center">
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setActiveDrawer('promotion');
                  }}
                  className="flex flex-col items-center gap-1 p-1 rounded-xl hover:bg-neutral-900/80 transition-colors cursor-pointer group"
                >
                  <div className="w-10 h-10 rounded-2xl bg-amber-950/70 border border-amber-600/80 group-hover:border-amber-400 flex items-center justify-center text-amber-400 shadow-md">
                    <i className="fa-solid fa-bullhorn text-sm" />
                  </div>
                  <span className="text-[10px] font-bold text-neutral-300 group-hover:text-amber-300">الترويج</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setActiveDrawer('share');
                  }}
                  className="flex flex-col items-center gap-1 p-1 rounded-xl hover:bg-neutral-900/80 transition-colors cursor-pointer group"
                >
                  <div className="w-10 h-10 rounded-2xl bg-sky-950/70 border border-sky-600/80 group-hover:border-sky-400 flex items-center justify-center text-sky-400 shadow-md">
                    <i className="fa-solid fa-share-nodes text-sm" />
                  </div>
                  <span className="text-[10px] font-bold text-neutral-300 group-hover:text-sky-300">المشاركة</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setActiveDrawer('polls');
                  }}
                  className="flex flex-col items-center gap-1 p-1 rounded-xl hover:bg-neutral-900/80 transition-colors cursor-pointer group"
                >
                  <div className="w-10 h-10 rounded-2xl bg-purple-950/70 border border-purple-600/80 group-hover:border-purple-400 flex items-center justify-center text-purple-400 shadow-md">
                    <i className="fa-solid fa-chart-simple text-sm" />
                  </div>
                  <span className="text-[10px] font-bold text-neutral-300 group-hover:text-purple-300">التصويت</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setActiveDrawer('fan_club');
                  }}
                  className="flex flex-col items-center gap-1 p-1 rounded-xl hover:bg-neutral-900/80 transition-colors cursor-pointer group"
                >
                  <div className="w-10 h-10 rounded-2xl bg-rose-950/70 border border-rose-600/80 group-hover:border-rose-400 flex items-center justify-center text-rose-400 shadow-md">
                    <i className="fa-solid fa-crown text-sm" />
                  </div>
                  <span className="text-[10px] font-bold text-neutral-300 group-hover:text-rose-300">المعجبين</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setActiveDrawer('settings');
                  }}
                  className="flex flex-col items-center gap-1 p-1 rounded-xl hover:bg-neutral-900/80 transition-colors cursor-pointer group"
                >
                  <div className="w-10 h-10 rounded-2xl bg-neutral-900 border border-neutral-700 group-hover:border-cyan-400 flex items-center justify-center text-cyan-400 shadow-md">
                    <i className="fa-solid fa-gear text-sm" />
                  </div>
                  <span className="text-[10px] font-bold text-neutral-300 group-hover:text-cyan-300">الإعدادات</span>
                </button>
              </div>
            </div>

            {/* 4. حقول العنوان، تحديد نوع وتصنيف البث، وهدف البث */}
            <div className="my-2 space-y-2">
              <div className="bg-black/75 backdrop-blur-md rounded-2xl border border-neutral-800 p-2.5 shadow-md space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-neutral-200 flex items-center gap-1">
                    <i className="fa-solid fa-pen-to-square text-pink-400 text-[10px]" />
                    <span>عنوان البث والموضوع:</span>
                  </span>
                  <span className="text-[10px] text-neutral-400 font-mono">{streamTitle.length}/60</span>
                </div>
                <input
                  type="text"
                  maxLength={60}
                  value={streamTitle}
                  onChange={(e) => setStreamTitle(e.target.value)}
                  placeholder="اكتب عنوان البث أو اختر نوع البث من الأسفل..."
                  className="w-full bg-neutral-900/90 text-white text-xs font-bold rounded-xl px-3 py-2 border border-neutral-700 focus:outline-hidden focus:border-pink-500"
                />

                {/* قائمة أنواع وتصنيفات البث */}
                {enableLiveCategories && (
                  <>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {LIVE_CATEGORIES.map((category) => {
                        const active = streamTopic === category;
                        return (
                          <button
                            key={category}
                            type="button"
                            onClick={() => handleSelectLiveCategory(category)}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-pink-600 border-pink-400 text-white shadow-sm'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-600 hover:text-white'
                            }`}
                          >
                            {category}
                          </button>
                        );
                      })}
                    </div>

                    <div className="bg-neutral-900/85 border border-neutral-800 rounded-xl px-2.5 py-1.5 text-[11px] text-neutral-300 flex items-center justify-between">
                      <span>نوع البث المحدد:</span>
                      <span className="text-pink-400 font-bold">{streamTopic}</span>
                    </div>
                  </>
                )}
              </div>

              {/* زر مخصص لـ "هدف البث" */}
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  setActiveDrawer('goals');
                }}
                className="w-full p-2.5 rounded-2xl bg-black/75 backdrop-blur-md border border-amber-500/60 hover:border-amber-400 flex items-center justify-between shadow-md transition-colors cursor-pointer text-right group"
              >
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-950/80 border border-amber-500 flex items-center justify-center text-amber-400 shadow-sm">
                    <i className="fa-solid fa-flag-checkered text-xs" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-amber-300">هدف البث المباشر (LIVE Goal)</div>
                    <div className="text-xs font-black text-white group-hover:text-amber-200">{liveGoal.title}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <span className="text-[10px] font-mono text-neutral-300 block">
                      {liveGoal.currentAmount}/{liveGoal.targetAmount} ر.س
                    </span>
                    <span className="text-[9px] font-bold text-amber-400">تعديل الهدف</span>
                  </div>
                  <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                </div>
              </button>
            </div>

            {/* 5. زر التشغيل البارز (بدء LIVE) */}
            <div className="my-2">
              <button
                type="button"
                onClick={handleStartLiveCountdown}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-pink-500 via-rose-500 to-pink-600 hover:from-pink-400 hover:to-rose-400 text-white font-black text-base flex items-center justify-center gap-2.5 shadow-[0_0_28px_rgba(244,63,94,0.7)] active:scale-98 transition-all cursor-pointer"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-white animate-ping" />
                <span className="tracking-wider text-lg font-black">بدء LIVE</span>
              </button>
            </div>

            {/* 6. شريط اختيار مصدر البث السفلي (الكاميرا، دردشة صوتية، استوديو LIVE) */}
            <div className="pt-2 border-t border-neutral-800/80">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStreamSource('voice');
                    audioService.playClickSound();
                  }}
                  className={`py-2 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                    streamSource === 'voice'
                      ? 'bg-pink-950/80 border-pink-500 text-white shadow-[0_0_12px_rgba(244,63,94,0.4)]'
                      : 'bg-neutral-900/80 border-neutral-800 text-neutral-400 hover:text-white'
                  }`}
                >
                  <i className={`fa-solid fa-microphone text-xs ${streamSource === 'voice' ? 'text-pink-400' : 'text-neutral-500'}`} />
                  <span className="text-[10px] font-black">دردشة صوتية</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStreamSource('camera');
                    audioService.playClickSound();
                  }}
                  className={`py-2 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                    streamSource === 'camera'
                      ? 'bg-pink-950/80 border-pink-500 text-white shadow-[0_0_12px_rgba(244,63,94,0.4)]'
                      : 'bg-neutral-900/80 border-neutral-800 text-neutral-400 hover:text-white'
                  }`}
                >
                  <i className={`fa-solid fa-camera text-xs ${streamSource === 'camera' ? 'text-pink-400' : 'text-neutral-500'}`} />
                  <span className="text-[10px] font-black">كاميرا الجهاز</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStreamSource('studio');
                    audioService.playClickSound();
                  }}
                  className={`py-2 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                    streamSource === 'studio'
                      ? 'bg-pink-950/80 border-pink-500 text-white shadow-[0_0_12px_rgba(244,63,94,0.4)]'
                      : 'bg-neutral-900/80 border-neutral-800 text-neutral-400 hover:text-white'
                  }`}
                >
                  <i className={`fa-solid fa-video text-xs ${streamSource === 'studio' ? 'text-pink-400' : 'text-neutral-500'}`} />
                  <span className="text-[10px] font-black">استوديو LIVE</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ========================================================================= */
          /* PHASE 2: شاشة البث المباشر الفعلي وأزرار التحكم                            */
          /* ========================================================================= */
          <div
            onClick={handleScreenTap}
            className={`relative z-20 flex-1 flex select-none overflow-hidden ${
              streamOrientation === 'landscape' ? 'flex-row' : 'flex-col justify-between p-3'
            }`}
          >
            {/* ===================================================================== */}
            {/* IN LANDSCAPE MODE: Main Cinematic Car Screen (Left/Center)            */}
            {/* ===================================================================== */}
            {streamOrientation === 'landscape' ? (
              <div className="flex-1 flex flex-col justify-between p-3 relative h-full overflow-hidden">
                {/* Top Live Stats Header in Landscape */}
                <div className="flex items-center justify-between no-tap-like z-30">
                  <div className="flex items-center gap-2 bg-black/60 backdrop-blur-md px-2.5 py-1.5 rounded-full border border-neutral-700/80">
                    <div className="relative">
                      <img
                        src="/assets/aistudio/1795362299344_f7d49d07.jpg"
                        alt="Sari Host"
                        className="w-7 h-7 rounded-full object-cover object-center bg-neutral-950 border border-cyan-400"
                      />
                      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-black animate-ping" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white flex items-center gap-1">
                        <span>ساري العتيبي</span>
                        <i className="fa-solid fa-circle-check text-cyan-400 text-[9px]" />
                        <span className="text-[9px] bg-cyan-950 text-cyan-300 px-1.5 py-0.2 rounded font-mono border border-cyan-800/60 mr-1">
                          الوضع الأفقي
                        </span>
                      </div>
                      <div className="text-[10px] text-cyan-400 font-mono">
                        {viewersCount.toLocaleString()} مشاهد حي
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Floating Counter in Landscape */}
                    <div
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md border transition-all duration-200 select-none ${
                        likesBump
                          ? 'scale-110 border-pink-400 text-pink-300 shadow-[0_0_16px_rgba(244,63,94,0.7)]'
                          : 'border-pink-500/40 text-pink-400 shadow-[0_0_8px_rgba(244,63,94,0.2)]'
                      }`}
                      title="إجمالي إعجابات البث الحالية (+10 لكل نقرة)"
                    >
                      <i
                        className={`fa-solid fa-heart text-xs text-rose-500 transition-transform ${
                          likesBump ? 'scale-125 text-pink-400' : 'animate-pulse'
                        }`}
                      />
                      <span className="font-mono text-xs font-black text-white">
                        {(likesCount / 1000).toFixed(1)}k
                      </span>
                      <span className="text-[9px] text-neutral-400 font-bold hidden sm:inline">إعجاب</span>
                    </div>

                    {/* زر التبديل السريع بين الوضع الأفقي والطولي */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setStreamOrientation('portrait');
                        audioService.playClickSound();
                        showToast('تم العودة إلى الوضع الطولي القياسي (Portrait) 📱');
                      }}
                      className="px-2.5 py-1 rounded-full bg-cyan-500 text-black font-black text-[10px] flex items-center gap-1 border border-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.6)] cursor-pointer"
                      title="التبديل إلى الوضع الطولي"
                    >
                      <i className="fa-solid fa-mobile-screen-button text-[10px]" />
                      <span>الوضع الطولي 📱</span>
                    </button>

                    <div className="flex items-center gap-1 bg-red-600 px-2 py-0.5 rounded-full text-white text-[10px] font-black uppercase shadow-lg shadow-red-600/40 animate-pulse">
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
                      <span>LIVE</span>
                    </div>
                    <span className="text-xs font-mono text-neutral-300 bg-black/50 px-2 py-0.5 rounded-lg border border-neutral-700">
                      {formatTime(streamDuration)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsLiveActive(false);
                        showToast('تم إنهاء البث المباشر بنجاح وحفظ التسجيل');
                      }}
                      className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center text-xs shadow-md cursor-pointer shrink-0"
                      title="إنهاء البث"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {/* PK Tug-of-war Bar in Landscape */}
                {isPkBattleActive && (
                  <div className="mt-2 bg-black/85 backdrop-blur-md rounded-2xl border border-red-500/70 p-2 shadow-2xl animate-in zoom-in-95 no-tap-like">
                    <div className="flex items-center justify-between text-xs font-black mb-1">
                      <span className="text-rose-400 flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                        <span>ساري العتيبي: {pkHostScore.toLocaleString()}</span>
                      </span>
                      <span className="bg-red-600 text-white font-mono text-[10px] px-2 py-0.5 rounded-full shadow-sm">
                        مواجهة PK {formatTime(pkTimeRemaining)}
                      </span>
                      <span className="text-sky-400 font-mono">
                        {connectedGuests[0]?.name || guestList[0].name}: {pkOpponentScore.toLocaleString()}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-neutral-900 border border-neutral-700">
                      <div
                        className="h-full bg-gradient-to-r from-rose-600 to-pink-500 transition-all duration-300 shadow-[0_0_10px_#f43f5e]"
                        style={{ width: `${hostPkPercent}%` }}
                      />
                      <div
                        className="h-full bg-gradient-to-r from-sky-500 to-blue-600 transition-all duration-300 shadow-[0_0_10px_#0ea5e9]"
                        style={{ width: `${100 - hostPkPercent}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Clean unobstructed center area in Landscape mode */}
                <div className="my-auto pointer-events-none" />

                {/* Bottom In-Stream Controls Bar in Landscape */}
                <div className="flex items-center gap-1.5 bg-black/75 backdrop-blur-md p-1.5 rounded-2xl border border-neutral-800 no-tap-like overflow-x-auto no-scrollbar z-30">
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setActiveDrawer('multi_guest');
                    }}
                    className="px-2 py-1 rounded-xl bg-purple-950 text-purple-300 text-[9px] font-black flex items-center gap-1 border border-purple-500 shrink-0 cursor-pointer"
                  >
                    <i className="fa-solid fa-users-viewfinder text-purple-400" />
                    <span>الضيوف والـ PK (8 مقاعد)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleFlipLiveCamera}
                    className="px-2 py-1 rounded-xl bg-neutral-900 text-white text-[9px] font-bold flex items-center gap-1 border border-neutral-700 shrink-0 cursor-pointer"
                  >
                    <i className="fa-solid fa-camera-rotate text-cyan-400" />
                    <span>
                      {streamSource === 'camera'
                        ? facingMode === 'environment'
                          ? 'قلب للأمامية'
                          : 'قلب للخلفية'
                        : 'تدوير الكاميرا'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setActiveDrawer('beauty');
                    }}
                    className="px-2 py-1 rounded-xl bg-neutral-900 text-white text-[9px] font-bold flex items-center gap-1 border border-neutral-700 shrink-0 cursor-pointer"
                  >
                    <i className="fa-solid fa-wand-magic-sparkles text-pink-400" />
                    <span>تجميل</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setActiveDrawer('audio');
                    }}
                    className="px-2 py-1 rounded-xl bg-neutral-900 text-white text-[9px] font-bold flex items-center gap-1 border border-neutral-700 shrink-0 cursor-pointer"
                  >
                    <i className="fa-solid fa-volume-high text-amber-400" />
                    <span>الصوت والمؤثرات</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsMicMuted(!isMicMuted);
                      audioService.playClickSound();
                      showToast(isMicMuted ? 'تم تفعيل المايك' : 'تم كتم المايك');
                    }}
                    className={`px-2 py-1 rounded-xl text-[9px] font-bold flex items-center gap-1 border shrink-0 cursor-pointer ${
                      isMicMuted ? 'bg-red-950 text-red-400 border-red-800' : 'bg-neutral-900 text-white border-neutral-700'
                    }`}
                  >
                    <i className={`fa-solid ${isMicMuted ? 'fa-microphone-slash text-red-400' : 'fa-microphone text-cyan-400'}`} />
                    <span>{isMicMuted ? 'مكتوم' : 'صوت حي'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setActiveDrawer('quick_settings');
                    }}
                    className="px-2 py-1 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-[9px] font-bold flex items-center gap-1 border border-neutral-700 shrink-0 cursor-pointer"
                  >
                    <i className="fa-solid fa-sliders text-cyan-400" />
                    <span>الإعدادات</span>
                  </button>
                </div>
              </div>
            ) : null}

            {/* ===================================================================== */}
            {/* IN LANDSCAPE MODE: Dedicated Right Side-Rail for 8 Guests & Chat       */}
            {/* ===================================================================== */}
            {streamOrientation === 'landscape' ? (
              <div className="w-80 md:w-88 h-full border-r border-neutral-800/80 bg-neutral-950/90 backdrop-blur-md flex flex-col justify-between p-2.5 gap-2 z-30 overflow-hidden shadow-2xl">
                {/* Side-rail Header: Multi-guest 8 Seats status */}
                <div>
                  <div className="flex items-center justify-between pb-1.5 border-b border-neutral-800 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-white">
                      <i className="fa-solid fa-users text-purple-400 text-xs" />
                      <span>شبكة الضيوف (8 مقاعد سينمائية)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        setActiveDrawer('multi_guest');
                      }}
                      className="px-2 py-0.5 rounded-lg bg-purple-950 text-purple-300 border border-purple-700 text-[9px] font-bold hover:bg-purple-900 cursor-pointer"
                    >
                      إدارة المقاعد 👥
                    </button>
                  </div>

                  {/* 8-Guest Grid arranged neatly in Side-rail (2 columns x 4 rows) */}
                  <div className="grid grid-cols-2 gap-1.5 mt-2 max-h-52 overflow-y-auto no-scrollbar">
                    {guestList.slice(0, 8).map((guest, idx) => {
                      const isConnected = connectedGuests.some((g) => g.id === guest.id) || connectedGuests.length === 0;
                      const isMuted = guest.isMuted || false;
                      const isEnlarged = enlargedGuestId === guest.id;

                      return (
                        <div
                          key={guest.id}
                          className={`relative aspect-16/10 rounded-xl overflow-hidden border bg-neutral-900/90 transition-all ${
                            isEnlarged
                              ? 'col-span-2 border-purple-500 ring-2 ring-purple-400 shadow-lg'
                              : isConnected
                              ? 'border-neutral-700 hover:border-cyan-400'
                              : 'border-dashed border-neutral-800 opacity-60'
                          }`}
                          title="انقر في أي مكان للإعجاب +10، أو انقر زر تحكم لتعديل الضيف"
                        >
                          <img
                            src={guest.avatar}
                            alt={guest.name}
                            className="w-full h-full object-cover"
                          />

                          {/* Live Driver Name Badge */}
                          <div className="absolute bottom-1 right-1 bg-black/85 px-1 py-0.2 rounded text-[8px] font-bold text-sky-300 flex items-center gap-1 pointer-events-none">
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                            <span className="truncate max-w-[65px]">{guest.name}</span>
                          </div>

                          {/* Status Badge: Muted */}
                          <div className="absolute top-1 right-1 flex items-center gap-1 pointer-events-none">
                            {isMuted && (
                              <span className="bg-red-600 text-white px-1 py-0.2 rounded text-[7px] font-bold flex items-center gap-0.5 shadow-md">
                                <i className="fa-solid fa-microphone-slash text-[6px]" />
                                <span>مكتوم</span>
                              </span>
                            )}
                          </div>

                          {/* Specific Guest Control Button (Strictly stops propagation so tapping card registers likes!) */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedGuestForControl(guest);
                              setActiveDrawer('guest_control');
                              audioService.playClickSound();
                            }}
                            className="absolute bottom-1 left-1 bg-black/90 hover:bg-cyan-500 hover:text-black text-cyan-300 px-1 py-0.5 rounded text-[7px] font-bold flex items-center gap-0.5 cursor-pointer transition-colors shadow-sm"
                            title="التحكم بالضيف (كتم، طرد، تكبير)"
                          >
                            <i className="fa-solid fa-sliders text-[6px]" />
                            <span>تحكم</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Chat Comments Stream in Landscape (With Swipe-to-reply) */}
                <div className="flex-1 flex flex-col justify-end overflow-hidden border-t border-neutral-800/80 pt-1.5">
                  <div className="text-[10px] font-bold text-neutral-400 mb-1 flex items-center justify-between">
                    <span>دردشة البث (اسحب أي تعليق لليسار للرد 💬)</span>
                    <span className="text-cyan-400 text-[9px] font-mono">{comments.length} تعليقات</span>
                  </div>

                  <div className="h-32 overflow-y-auto no-scrollbar space-y-1.5 pr-1">
                    {comments.map((c) => (
                      <div key={c.id} className="relative overflow-hidden rounded-xl">
                        {/* Revealed Reply action on left swipe */}
                        <div className="absolute inset-y-0 right-0 w-16 bg-cyan-600/30 flex items-center justify-center text-cyan-400 font-bold text-xs gap-1 border-r border-cyan-400">
                          <i className="fa-solid fa-reply text-xs" />
                          <span>رد</span>
                        </div>

                        {/* Swipeable comment body */}
                        <div
                          onTouchStart={(e) => {
                            touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
                            setSwipedCommentId(c.id);
                            setSwipeTranslateX(0);
                          }}
                          onTouchMove={(e) => {
                            if (!touchStartRef.current || swipedCommentId !== c.id) return;
                            const deltaX = e.touches[0].clientX - touchStartRef.current.x;
                            if (deltaX < 0) {
                              setSwipeTranslateX(Math.max(-70, deltaX));
                            }
                          }}
                          onTouchEnd={() => {
                            if (swipedCommentId === c.id && swipeTranslateX < -30) {
                              handleTriggerReply(c);
                            }
                            setSwipeTranslateX(0);
                            setSwipedCommentId(null);
                            touchStartRef.current = null;
                          }}
                          style={{
                            transform: swipedCommentId === c.id ? `translateX(${swipeTranslateX}px)` : 'translateX(0)',
                            transition: swipedCommentId === c.id ? 'none' : 'transform 0.2s ease-out',
                          }}
                          className="relative z-10 bg-black/75 backdrop-blur-xs p-1.5 px-2.5 rounded-xl border border-neutral-800/80 text-right group"
                        >
                          {/* Replied Comment Quote */}
                          {c.replyTo && (
                            <div className="mb-1 px-1.5 py-0.5 rounded bg-neutral-900/90 border-r-2 border-cyan-400 text-[9px] text-neutral-300 flex items-center gap-1 truncate">
                              <i className="fa-solid fa-reply text-cyan-400 text-[8px]" />
                              <span className="text-cyan-400 font-bold">@{c.replyTo.user}:</span>
                              <span className="truncate">{c.replyTo.text}</span>
                            </div>
                          )}

                          <div className="flex items-center justify-between mb-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[8px] text-cyan-400 font-bold bg-cyan-950/80 px-1 rounded-sm">
                                {c.badge}
                              </span>
                              <span className="text-[10px] font-bold text-neutral-300">{c.user}:</span>
                            </div>

                            {/* Quick reply button for mouse users */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTriggerReply(c);
                              }}
                              className="opacity-0 group-hover:opacity-100 transition-opacity text-[9px] text-cyan-400 hover:text-cyan-300 font-bold flex items-center gap-0.5 cursor-pointer"
                              title="الرد على هذا التعليق"
                            >
                              <i className="fa-solid fa-reply text-[8px]" />
                              <span>رد</span>
                            </button>
                          </div>
                          <p className="text-[11px] text-white leading-tight">{c.text}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Bottom Input & Quick Gifts in Landscape */}
                <div className="pt-1.5 border-t border-neutral-800/80 flex flex-col gap-1.5 no-tap-like">
                  {/* Active Reply Banner */}
                  {replyingToComment && (
                    <div className="flex items-center justify-between px-2 py-1 bg-cyan-950/90 border border-cyan-500/50 rounded-xl text-[10px] text-cyan-300 animate-in fade-in">
                      <div className="flex items-center gap-1.5 truncate">
                        <i className="fa-solid fa-reply text-cyan-400" />
                        <span className="font-bold">رد على @{replyingToComment.user}:</span>
                        <span className="text-white/80 truncate max-w-[120px]">"{replyingToComment.text}"</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyingToComment(null)}
                        className="text-neutral-400 hover:text-white px-1 font-bold text-xs cursor-pointer"
                        title="إلغاء الرد"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  {/* Quick Gifts */}
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => handleSendGift('شعلة التقدير', 25, 'fa-star')}
                      className="flex-1 py-1 rounded-lg bg-neutral-900 hover:border-cyan-400 border border-neutral-800 text-[9px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <SariXBrandEmblem size={10} glow={false} />
                      <span>شعلة (25)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSendGift('جوهرة الأداء', 125, 'fa-gem')}
                      className="flex-1 py-1 rounded-lg bg-neutral-900 hover:border-amber-400 border border-neutral-800 text-[9px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <i className="fa-solid fa-gem text-amber-400 text-[10px]" />
                      <span>جوهرة (125)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSendGift('التاج الملكي', 500, 'fa-crown')}
                      className="flex-1 py-1 rounded-lg bg-neutral-900 hover:border-yellow-400 border border-neutral-800 text-[9px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <i className="fa-solid fa-crown text-yellow-300 text-[10px]" />
                      <span>التاج (500)</span>
                    </button>
                  </div>

                  {/* Comment Form */}
                  <form onSubmit={handleSendComment} className="flex items-center gap-1.5">
                    <input
                      ref={chatInputRef}
                      type="text"
                      value={inputChat}
                      onChange={(e) => setInputChat(e.target.value)}
                      placeholder={replyingToComment ? `اكتب ردك لـ @${replyingToComment.user}...` : 'اكتب تعليقك...'}
                      className="flex-1 bg-neutral-900 text-white placeholder-neutral-500 text-[11px] rounded-full px-3 py-1.5 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                    />
                    <button
                      type="submit"
                      disabled={!inputChat.trim()}
                      className="w-7 h-7 rounded-full bg-cyan-500 hover:bg-cyan-400 disabled:bg-neutral-800 text-black flex items-center justify-center text-[10px] font-bold shrink-0 transition-transform active:scale-95 cursor-pointer shadow-md"
                    >
                      <i className="fa-solid fa-paper-plane" />
                    </button>
                  </form>
                </div>
              </div>
            ) : null}

            {/* ===================================================================== */}
            {/* IN PORTRAIT MODE: Official TikTok Layout with 8-Guest Multi-Grid       */}
            {/* ===================================================================== */}
            {streamOrientation === 'portrait' ? (
              <>
                {/* Top Live Stats Header in Portrait */}
                <div>
                  <div className="flex items-center justify-between no-tap-like">
                    <div className="flex items-center gap-2 bg-black/60 backdrop-blur-md px-2.5 py-1.5 rounded-full border border-neutral-700/80">
                      <div className="relative">
                        <img
                          src="/assets/aistudio/1795362299344_f7d49d07.jpg"
                          alt="Sari Host"
                          className="w-7 h-7 rounded-full object-cover object-center bg-neutral-950 border border-cyan-400"
                        />
                        <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-black animate-ping" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-1">
                          <span>ساري العتيبي</span>
                          <i className="fa-solid fa-circle-check text-cyan-400 text-[9px]" />
                        </div>
                        <div className="text-[10px] text-cyan-400 font-mono">
                          {viewersCount.toLocaleString()} مشاهد حي
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {/* عداد الإعجابات العارض في الأعلى - مطابق لتيك توك الرسمي */}
                      <div
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md border transition-all duration-200 select-none ${
                          likesBump
                            ? 'scale-110 border-pink-400 text-pink-300 shadow-[0_0_16px_rgba(244,63,94,0.7)]'
                            : 'border-pink-500/40 text-pink-400 shadow-[0_0_8px_rgba(244,63,94,0.2)]'
                        }`}
                        title="إجمالي إعجابات البث الحالية (+10 لكل نقرة)"
                      >
                        <i
                          className={`fa-solid fa-heart text-xs text-rose-500 transition-transform ${
                            likesBump ? 'scale-125 text-pink-400' : 'animate-pulse'
                          }`}
                        />
                        <span className="font-mono text-xs font-black text-white">
                          {(likesCount / 1000).toFixed(1)}k
                        </span>
                        <span className="text-[9px] text-neutral-400 font-bold hidden sm:inline">إعجاب</span>
                      </div>

                      {/* زر التبديل للوضع الأفقي السينمائي */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setStreamOrientation('landscape');
                          audioService.playClickSound();
                          showToast('تم تفعيل الوضع الأفقي السينمائي');
                        }}
                        className="px-2 py-1 rounded-xl bg-black/70 hover:bg-neutral-800 text-white border border-neutral-700 hover:border-cyan-400 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-all"
                        title="التبديل إلى الوضع الأفقي السينمائي"
                      >
                        <i className="fa-solid fa-film text-cyan-400 text-[10px]" />
                        <span>أفقي</span>
                      </button>

                      <div className="flex items-center gap-1 bg-red-600 px-2 py-0.5 rounded-full text-white text-[10px] font-black uppercase shadow-lg shadow-red-600/40 animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        <span>LIVE</span>
                      </div>
                      <span className="text-xs font-mono text-neutral-300 bg-black/50 px-2 py-0.5 rounded-lg border border-neutral-700">
                        {formatTime(streamDuration)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsLiveActive(false);
                          showToast('تم إنهاء البث المباشر بنجاح وحفظ التسجيل');
                        }}
                        className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center text-xs shadow-md cursor-pointer shrink-0"
                        title="إنهاء البث"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  {/* PK Battle Competitive Score Bar (When PK is active) */}
                  {isPkBattleActive && (
                    <div className="mt-2.5 bg-black/85 backdrop-blur-md rounded-2xl border border-red-500/70 p-2 shadow-2xl animate-in zoom-in-95 no-tap-like">
                      <div className="flex items-center justify-between text-xs font-black mb-1">
                        <span className="text-rose-400 flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                          <span>ساري العتيبي: {pkHostScore.toLocaleString()}</span>
                        </span>
                        <span className="bg-red-600 text-white font-mono text-[10px] px-2 py-0.5 rounded-full shadow-sm">
                          مواجهة PK {formatTime(pkTimeRemaining)}
                        </span>
                        <span className="text-sky-400 font-mono">
                          {connectedGuests[0]?.name || guestList[0].name}: {pkOpponentScore.toLocaleString()}
                        </span>
                      </div>

                      <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-neutral-900 border border-neutral-700">
                        <div
                          className="h-full bg-gradient-to-r from-rose-600 to-pink-500 transition-all duration-300 shadow-[0_0_10px_#f43f5e]"
                          style={{ width: `${hostPkPercent}%` }}
                        />
                        <div
                          className="h-full bg-gradient-to-r from-sky-500 to-blue-600 transition-all duration-300 shadow-[0_0_10px_#0ea5e9]"
                          style={{ width: `${100 - hostPkPercent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* ========================================================================= */}
                  {/* شبكة الضيوف والتحديات (MULTI-GUEST GRID & SLOTS - بدون حظر النقر)           */}
                  {/* ========================================================================= */}
                  {guestLayout !== 'single' && (
                    <div className="mt-2.5">
                      {guestLayout === 'split' ? (
                        /* Split-Screen 2-Box */
                        <div className="grid grid-cols-2 gap-2">
                          {/* Box 1: Host */}
                          <div
                            className={`relative rounded-2xl overflow-hidden border-2 border-rose-500 shadow-lg bg-neutral-900 transition-all ${
                              enlargedGuestId ? 'aspect-video' : 'aspect-4/3'
                            }`}
                          >
                            <img
                              src="/assets/aistudio/1795362299344_f7d49d07.jpg"
                              alt="Host Cam"
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute bottom-1 right-1 bg-black/70 px-1.5 py-0.5 rounded-md text-[9px] font-bold text-white flex items-center gap-1 pointer-events-none">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                              <span>ساري (المضيف)</span>
                            </div>
                          </div>

                          {/* Box 2: Connected Guest or Quick Slot */}
                          {connectedGuests[0] || guestList[0] ? (
                            <div
                              className={`relative rounded-2xl overflow-hidden border-2 shadow-lg bg-neutral-900 group cursor-pointer transition-all ${
                                enlargedGuestId === (connectedGuests[0]?.id || guestList[0].id)
                                  ? 'col-span-2 aspect-16/9 border-purple-500 shadow-purple-900/40 ring-2 ring-purple-400'
                                  : 'aspect-4/3 border-sky-400 hover:border-cyan-300'
                              }`}
                              title="انقر في أي مكان للإعجاب +10، أو انقر زر تحكم لتعديل الضيف"
                            >
                              <img
                                src={connectedGuests[0]?.avatar || guestList[0].avatar}
                                alt="Guest Cam"
                                className="w-full h-full object-cover"
                              />

                              {/* Status Indicators: Muted / Enlarged */}
                              <div className="absolute top-1.5 right-1.5 flex items-center gap-1 z-10 pointer-events-none">
                                {(connectedGuests[0]?.isMuted || guestList[0].isMuted) && (
                                  <span className="bg-red-600 text-white px-1.5 py-0.5 rounded-full text-[8px] font-bold flex items-center gap-1 shadow-md animate-pulse">
                                    <i className="fa-solid fa-microphone-slash text-[7px]" />
                                    <span>مكتوم</span>
                                  </span>
                                )}
                                {enlargedGuestId === (connectedGuests[0]?.id || guestList[0].id) && (
                                  <span className="bg-purple-600 text-white px-1.5 py-0.5 rounded-full text-[8px] font-bold flex items-center gap-1 shadow-md">
                                    <i className="fa-solid fa-expand text-[7px]" />
                                    <span>مشهد مكبر</span>
                                  </span>
                                )}
                              </div>

                              <div className="absolute bottom-1 right-1 bg-black/75 px-1.5 py-0.5 rounded-md text-[9px] font-bold text-sky-300 flex items-center gap-1 pointer-events-none">
                                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
                                <span>{connectedGuests[0]?.name || guestList[0].name}</span>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedGuestForControl(connectedGuests[0] || guestList[0]);
                                  setActiveDrawer('guest_control');
                                  audioService.playClickSound();
                                }}
                                className="absolute bottom-1 left-1 bg-black/80 hover:bg-cyan-500 hover:text-black px-1.5 py-0.5 rounded-md text-[8px] text-cyan-300 font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
                              >
                                <i className="fa-solid fa-sliders text-[8px]" />
                                <span>تحكم</span>
                              </button>
                            </div>
                          ) : null}
                        </div>
                      ) : guestLayout === 'grid4' ? (
                        /* 4-Box Multi-Guest Grid */
                        <div className="grid grid-cols-2 gap-1.5">
                          {/* Host */}
                          <div className="relative aspect-16/10 rounded-xl overflow-hidden border border-rose-500 bg-neutral-900">
                            <img
                              src="/assets/aistudio/1795362299344_f7d49d07.jpg"
                              alt="Host"
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute bottom-1 right-1 bg-black/70 px-1 py-0.2 rounded text-[8px] font-bold text-white pointer-events-none">
                              ساري (المضيف)
                            </span>
                          </div>

                          {/* Guests 1, 2, 3 */}
                          {guestList.slice(0, 3).map((g) => (
                            <div
                              key={g.id}
                              className={`relative rounded-xl overflow-hidden border bg-neutral-900 cursor-pointer group transition-all aspect-16/10 ${
                                enlargedGuestId === g.id
                                  ? 'col-span-2 border-purple-500 ring-2 ring-purple-400'
                                  : 'border-sky-400 hover:border-cyan-300'
                              }`}
                              title="انقر في أي مكان للإعجاب +10، أو انقر تحكم للضيف"
                            >
                              <img
                                src={g.avatar}
                                alt={g.name}
                                className="w-full h-full object-cover"
                              />
                              {g.isMuted && (
                                <span className="absolute top-1 right-1 bg-red-600 text-white px-1 py-0.2 rounded text-[7px] font-bold pointer-events-none">
                                  مكتوم 🔇
                                </span>
                              )}
                              <span className="absolute bottom-1 right-1 bg-black/70 px-1 py-0.2 rounded text-[8px] font-bold text-sky-300 pointer-events-none">
                                {g.name}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedGuestForControl(g);
                                  setActiveDrawer('guest_control');
                                  audioService.playClickSound();
                                }}
                                className="absolute bottom-1 left-1 bg-black/80 hover:bg-cyan-500 hover:text-black px-1.5 py-0.5 rounded text-[7px] text-cyan-300 font-bold cursor-pointer transition-colors shadow-sm"
                              >
                                تحكم ⚙️
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        /* 8-Guest Expanded Multi-Guest Grid (3x3 Grid: Host + 8 Guests) */
                        <div className="grid grid-cols-3 gap-1.5 bg-black/40 backdrop-blur-xs p-1.5 rounded-2xl border border-purple-500/40">
                          {/* Seat 1: Host */}
                          <div className="relative aspect-square rounded-xl overflow-hidden border-2 border-rose-500 bg-neutral-900 shadow-md">
                            <img
                              src="/assets/aistudio/1795362299344_f7d49d07.jpg"
                              alt="Host"
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute bottom-0.5 right-0.5 bg-black/80 px-1 py-0.2 rounded text-[7px] font-black text-rose-300 pointer-events-none">
                              👑 ساري
                            </div>
                          </div>

                          {/* Seats 2 through 9: The 8 Guests */}
                          {guestList.slice(0, 8).map((g, idx) => (
                            <div
                              key={g.id}
                              className={`relative aspect-square rounded-xl overflow-hidden border bg-neutral-900 cursor-pointer group transition-all ${
                                enlargedGuestId === g.id
                                  ? 'border-purple-400 ring-2 ring-purple-300 shadow-lg'
                                  : 'border-neutral-700 hover:border-cyan-400'
                              }`}
                              title="انقر في أي مكان لتسجيل الإعجاب وتطاير القلوب"
                            >
                              <img
                                src={g.avatar}
                                alt={g.name}
                                className="w-full h-full object-cover"
                              />

                              {/* Mute Indicator */}
                              {g.isMuted && (
                                <span className="absolute top-0.5 right-0.5 bg-red-600 text-white w-3.5 h-3.5 rounded-full flex items-center justify-center text-[7px] font-bold pointer-events-none">
                                  🔇
                                </span>
                              )}

                              {/* Driver Name */}
                              <span className="absolute bottom-0.5 right-0.5 bg-black/80 px-1 py-0.2 rounded text-[7px] font-bold text-sky-300 truncate max-w-[50px] pointer-events-none">
                                {g.name}
                              </span>

                              {/* Control button */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedGuestForControl(g);
                                  setActiveDrawer('guest_control');
                                  audioService.playClickSound();
                                }}
                                className="absolute bottom-0.5 left-0.5 bg-black/90 hover:bg-cyan-500 hover:text-black text-cyan-300 w-4 h-4 rounded flex items-center justify-center text-[7px] font-bold cursor-pointer transition-colors"
                                title="تحكم بالضيف"
                              >
                                ⚙️
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* In-Stream Middle HUD & Chat in Portrait */}
                <div className="space-y-2 mt-auto">
                  {/* شريط أداة الصوت والمؤثرات وقائمة الإعدادات السريعة */}
                  <div className="flex items-center gap-1.5 bg-black/70 backdrop-blur-md p-1.5 rounded-2xl border border-neutral-800 overflow-x-auto no-scrollbar no-tap-like">
                    {/* شبكة الضيوف والتحدي */}
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        setActiveDrawer('multi_guest');
                      }}
                      className={`px-2 py-1 rounded-xl text-[9px] font-black flex items-center gap-1 border shrink-0 cursor-pointer ${
                        guestLayout === 'grid8' || isPkBattleActive
                          ? 'bg-purple-950 text-purple-300 border-purple-500 shadow-sm'
                          : 'bg-neutral-900 text-white border-neutral-700 hover:border-purple-400'
                      }`}
                    >
                      <i className="fa-solid fa-users-viewfinder text-purple-400" />
                      <span>الضيوف (8 مقاعد) والـ PK</span>
                    </button>

                    {/* تدوير / قلب الكاميرا */}
                    <button
                      type="button"
                      onClick={handleFlipLiveCamera}
                      className="px-2 py-1 rounded-xl bg-neutral-900 text-white text-[9px] font-bold flex items-center gap-1 border border-neutral-700 shrink-0 cursor-pointer"
                    >
                      <i className="fa-solid fa-camera-rotate text-cyan-400" />
                      <span>
                        {streamSource === 'camera'
                          ? facingMode === 'environment'
                            ? 'الأمامية'
                            : 'الخلفية'
                          : 'تدوير'}
                      </span>
                    </button>

                    {/* تجميل وفلاتر الكاميرا */}
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        setActiveDrawer('beauty');
                      }}
                      className="px-2 py-1 rounded-xl bg-neutral-900 text-white text-[9px] font-bold flex items-center gap-1 border border-neutral-700 shrink-0 cursor-pointer"
                    >
                      <i className="fa-solid fa-wand-magic-sparkles text-pink-400" />
                      <span>تجميل</span>
                    </button>

                    {/* شريط أداة الصوت والمؤثرات */}
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        setActiveDrawer('audio');
                      }}
                      className="px-2 py-1 rounded-xl bg-neutral-900 text-white text-[9px] font-bold flex items-center gap-1 border border-neutral-700 shrink-0 cursor-pointer"
                    >
                      <i className="fa-solid fa-volume-high text-amber-400" />
                      <span>الصوت</span>
                    </button>

                    {/* كتم / تفعيل المايك */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsMicMuted(!isMicMuted);
                        audioService.playClickSound();
                        showToast(isMicMuted ? 'تم تفعيل المايك' : 'تم كتم المايك');
                      }}
                      className={`px-2 py-1 rounded-xl text-[9px] font-bold flex items-center gap-1 border shrink-0 cursor-pointer ${
                        isMicMuted ? 'bg-red-950 text-red-400 border-red-800' : 'bg-neutral-900 text-white border-neutral-700'
                      }`}
                    >
                      <i className={`fa-solid ${isMicMuted ? 'fa-microphone-slash text-red-400' : 'fa-microphone text-cyan-400'}`} />
                      <span>{isMicMuted ? 'مكتوم' : 'صوت حي'}</span>
                    </button>

                    {/* قائمة الإعدادات السريعة */}
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        setActiveDrawer('quick_settings');
                      }}
                      className="px-2 py-1 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-[9px] font-bold flex items-center gap-1 border border-neutral-700 shrink-0 cursor-pointer"
                    >
                      <i className="fa-solid fa-sliders text-cyan-400" />
                      <span>الإعدادات</span>
                    </button>
                  </div>

                  {/* Chat Stream Messages Box in Portrait with Swipe-to-reply */}
                  <div className="h-36 overflow-y-auto no-scrollbar space-y-1.5 pr-1 no-tap-like">
                    {comments.map((c) => (
                      <div key={c.id} className="relative overflow-hidden rounded-xl inline-block max-w-[90%]">
                        {/* Revealed Reply action on left swipe */}
                        <div className="absolute inset-y-0 right-0 w-16 bg-cyan-600/30 flex items-center justify-center text-cyan-400 font-bold text-xs gap-1 border-r border-cyan-400">
                          <i className="fa-solid fa-reply text-xs" />
                          <span>رد</span>
                        </div>

                        {/* Swipeable Card */}
                        <div
                          onTouchStart={(e) => {
                            touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
                            setSwipedCommentId(c.id);
                            setSwipeTranslateX(0);
                          }}
                          onTouchMove={(e) => {
                            if (!touchStartRef.current || swipedCommentId !== c.id) return;
                            const deltaX = e.touches[0].clientX - touchStartRef.current.x;
                            if (deltaX < 0) {
                              setSwipeTranslateX(Math.max(-70, deltaX));
                            }
                          }}
                          onTouchEnd={() => {
                            if (swipedCommentId === c.id && swipeTranslateX < -30) {
                              handleTriggerReply(c);
                            }
                            setSwipeTranslateX(0);
                            setSwipedCommentId(null);
                            touchStartRef.current = null;
                          }}
                          style={{
                            transform: swipedCommentId === c.id ? `translateX(${swipeTranslateX}px)` : 'translateX(0)',
                            transition: swipedCommentId === c.id ? 'none' : 'transform 0.2s ease-out',
                          }}
                          className="relative z-10 bg-black/75 backdrop-blur-xs p-1.5 px-2.5 rounded-xl border border-neutral-800/80 text-right group"
                        >
                          {/* Replied Comment Quote */}
                          {c.replyTo && (
                            <div className="mb-1 px-1.5 py-0.5 rounded bg-neutral-900/90 border-r-2 border-cyan-400 text-[9px] text-neutral-300 flex items-center gap-1 truncate">
                              <i className="fa-solid fa-reply text-cyan-400 text-[8px]" />
                              <span className="text-cyan-400 font-bold">@{c.replyTo.user}:</span>
                              <span className="truncate">{c.replyTo.text}</span>
                            </div>
                          )}

                          <div className="flex items-center justify-between mb-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[9px] text-cyan-400 font-bold bg-cyan-950/80 px-1 rounded-sm">
                                {c.badge}
                              </span>
                              <span className="text-[11px] font-bold text-neutral-300">{c.user}:</span>
                            </div>

                            {/* Quick reply button for mouse users */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTriggerReply(c);
                              }}
                              className="opacity-0 group-hover:opacity-100 transition-opacity text-[9px] text-cyan-400 hover:text-cyan-300 font-bold flex items-center gap-0.5 cursor-pointer mr-2"
                              title="اسحب لليسار أو انقر للرد"
                            >
                              <i className="fa-solid fa-reply text-[8px]" />
                              <span>رد</span>
                            </button>
                          </div>
                          <p className="text-xs text-white leading-tight">{c.text}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* شريط التفاعل السفلي (الهدايا السريعة والدردشة - بدون أي زر إعجاب ثابت) */}
                  <div className="p-2.5 bg-neutral-950/95 border-t border-neutral-800/80 rounded-3xl flex flex-col gap-2 no-tap-like">
                    {/* Active Reply Banner */}
                    {replyingToComment && (
                      <div className="flex items-center justify-between px-3 py-1 bg-cyan-950/90 border border-cyan-500/60 rounded-xl text-[10px] text-cyan-300 animate-in fade-in">
                        <div className="flex items-center gap-1.5 truncate">
                          <i className="fa-solid fa-reply text-cyan-400" />
                          <span className="font-bold">الرد على @{replyingToComment.user}:</span>
                          <span className="text-white/80 truncate max-w-[200px]">"{replyingToComment.text}"</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReplyingToComment(null)}
                          className="text-neutral-400 hover:text-white px-1.5 font-bold text-xs cursor-pointer"
                          title="إلغاء الرد"
                        >
                          ✕
                        </button>
                      </div>
                    )}

                    {/* شريط الهدايا السريعة */}
                    <div className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSendGift('شعلة التقدير', 25, 'fa-star')}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-[10px] font-bold text-white shrink-0 cursor-pointer hover:border-cyan-400"
                        >
                          <SariXBrandEmblem size={12} glow={false} />
                          <span>شعلة (25 ر.س)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSendGift('جوهرة الأداء', 125, 'fa-gem')}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-[10px] font-bold text-white shrink-0 cursor-pointer hover:border-amber-400"
                        >
                          <i className="fa-solid fa-gem text-amber-400 text-xs" />
                          <span>جوهرة (125)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSendGift('التاج الملكي', 500, 'fa-crown')}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-[10px] font-bold text-white shrink-0 cursor-pointer hover:border-yellow-400"
                        >
                          <i className="fa-solid fa-crown text-yellow-300 text-xs" />
                          <span>التاج (500)</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            audioService.playClickSound();
                            setActiveDrawer('rewards');
                          }}
                          className="w-8 h-8 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-amber-400 flex items-center justify-center text-xs cursor-pointer"
                          title="مكافآت وهدايا البث"
                        >
                          <i className="fa-solid fa-gift" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            audioService.playClickSound();
                            setActiveDrawer('share');
                          }}
                          className="w-8 h-8 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center text-xs cursor-pointer"
                          title="مشاركة البث"
                        >
                          <i className="fa-solid fa-share-nodes" />
                        </button>
                      </div>
                    </div>

                    {/* صندوق الدردشة والرسائل */}
                    <form onSubmit={handleSendComment} className="flex items-center gap-2">
                      <input
                        ref={chatInputRef}
                        type="text"
                        value={inputChat}
                        onChange={(e) => setInputChat(e.target.value)}
                        placeholder={replyingToComment ? `الرد على @${replyingToComment.user}...` : 'اكتب تعليقك في البث المباشر (أو اسحب أي تعليق للرد)...'}
                        className="flex-1 bg-neutral-900 text-white placeholder-neutral-500 text-xs rounded-full px-4 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                      />
                      <button
                        type="submit"
                        disabled={!inputChat.trim()}
                        className="w-8 h-8 rounded-full bg-cyan-500 hover:bg-cyan-400 disabled:bg-neutral-800 text-black flex items-center justify-center text-xs font-bold shrink-0 transition-transform active:scale-95 cursor-pointer shadow-md"
                      >
                        <i className="fa-solid fa-paper-plane" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          audioService.playClickSound();
                          setActiveDrawer('messages');
                        }}
                        className="w-8 h-8 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center text-xs shrink-0 cursor-pointer"
                        title="الرسائل وصندوق المحادثات"
                      >
                        <i className="fa-solid fa-envelope text-xs" />
                      </button>
                    </form>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        )}

        {/* ========================================================================= */}
        {/* INTERACTIVE DRAWERS & PANELS                                              */}
        {/* ========================================================================= */}

        {/* 1. DRAWER: شبكة الضيوف والتحديات (Multi-Guest & PK Battles) */}
        {activeDrawer === 'multi_guest' && (
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-purple-500/80 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8 touch-pan-x touch-pan-y"
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-purple-300">
                <i className="fa-solid fa-users-viewfinder text-purple-400" />
                <span>شبكة الضيوف والتحديات (Multi-guest & PK Battle)</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveDrawer('none')}
                  className="px-2.5 py-1 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-purple-400 text-white font-bold text-[11px] flex items-center gap-1 transition-all cursor-pointer shadow-sm active:scale-95"
                  title="الرجوع للبث"
                >
                  <i className="fa-solid fa-arrow-right text-[10px] text-purple-400" />
                  <span>رجوع</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDrawer('none')}
                  className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
                  title="إغلاق"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Layout switch tabs - Horizontal Swipe Friendly */}
            <div className="flex gap-1.5 mb-3 overflow-x-auto no-scrollbar touch-pan-x overscroll-contain pb-1">
              <button
                type="button"
                onClick={() => setGuestLayout('single')}
                className={`flex-1 min-w-[70px] py-1.5 rounded-xl text-[9px] font-bold border transition-colors cursor-pointer text-center shrink-0 ${
                  guestLayout === 'single' ? 'bg-purple-600 text-white border-purple-400' : 'bg-neutral-900 text-neutral-400 border-neutral-800'
                }`}
              >
                فردية
              </button>
              <button
                type="button"
                onClick={() => setGuestLayout('split')}
                className={`flex-1 min-w-[70px] py-1.5 rounded-xl text-[9px] font-bold border transition-colors cursor-pointer text-center shrink-0 ${
                  guestLayout === 'split' ? 'bg-purple-600 text-white border-purple-400' : 'bg-neutral-900 text-neutral-400 border-neutral-800'
                }`}
              >
                ثنائي (2)
              </button>
              <button
                type="button"
                onClick={() => setGuestLayout('grid4')}
                className={`flex-1 min-w-[70px] py-1.5 rounded-xl text-[9px] font-bold border transition-colors cursor-pointer text-center shrink-0 ${
                  guestLayout === 'grid4' ? 'bg-purple-600 text-white border-purple-400' : 'bg-neutral-900 text-neutral-400 border-neutral-800'
                }`}
              >
                شبكة 4
              </button>
              <button
                type="button"
                onClick={() => {
                  setGuestLayout('grid8');
                  if (connectedGuests.length === 0) {
                    setConnectedGuests(guestList.slice(0, 8).map(g => ({ ...g, status: 'connected' as const })));
                  }
                  showToast('تم تفعيل شبكة الـ 8 ضيوف الموسعة بنمط تيك توك 🔥');
                }}
                className={`flex-1 min-w-[85px] py-1.5 rounded-xl text-[9px] font-black border transition-colors cursor-pointer text-center shrink-0 ${
                  guestLayout === 'grid8' ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white border-purple-300 shadow-md' : 'bg-neutral-900 text-neutral-400 border-neutral-800'
                }`}
              >
                8 ضيوف 🔥
              </button>
            </div>

            {/* Quick Batch Connect / Disconnect */}
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-neutral-800 text-xs">
              <span className="text-[10px] text-neutral-400 font-bold">
                الضيوف المتصلون: <span className="text-purple-400 font-mono font-bold">{connectedGuests.length} / 8</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  audioService.playAirHorn();
                  setConnectedGuests(guestList.slice(0, 8).map(g => ({ ...g, status: 'connected' as const })));
                  setGuestLayout('grid8');
                  showToast('تم ربط وتوصيل جميع الضيوف الـ 8 دفعة واحدة للبث ✨');
                }}
                className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-black font-black text-[9px] hover:opacity-90 cursor-pointer shadow-sm"
              >
                + ربط الـ 8 ضيوف دفعة واحدة
              </button>
            </div>

            {/* Horizontal Swipeable Guests Strip (Free Swipe Right / Left) */}
            <div className="mb-2">
              <div className="text-[10px] text-neutral-400 font-bold mb-1.5 flex items-center justify-between">
                <span>اسحب أفقياً لاستعراض الضيوف ↔️:</span>
                <span className="text-[9px] text-purple-400 font-mono">Swipeable List</span>
              </div>
              <div className="flex gap-2 overflow-x-auto no-scrollbar touch-pan-x overscroll-contain pb-2">
                {guestList.map((guest) => {
                  const isConnected = connectedGuests.some((g) => g.id === guest.id);
                  return (
                    <div
                      key={guest.id}
                      className="min-w-[130px] p-2.5 rounded-2xl bg-neutral-900/90 border border-neutral-800 flex flex-col items-center text-center shrink-0 shadow-sm"
                    >
                      <div className="relative mb-1.5">
                        <img src={guest.avatar} alt={guest.name} className="w-10 h-10 rounded-full object-cover border-2 border-purple-400" />
                        {isConnected && (
                          <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 border border-neutral-950 flex items-center justify-center text-[7px] text-white">✓</span>
                        )}
                      </div>
                      <span className="text-xs font-bold text-white truncate max-w-[110px] block">{guest.name}</span>
                      <span className="text-[9px] text-purple-300 font-mono truncate max-w-[110px] block mb-2">{guest.badge}</span>
                      {isConnected ? (
                        <button
                          type="button"
                          onClick={() => handleDisconnectGuest(guest.id)}
                          className="w-full py-1 rounded-lg bg-red-950 text-red-400 border border-red-800 text-[9px] font-bold cursor-pointer"
                        >
                          فصل ✕
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConnectGuest(guest)}
                          className="w-full py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[9px] font-bold cursor-pointer shadow-xs"
                        >
                          + دعوة
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Vertical Scroll List of online guest suggestions */}
            <div className="space-y-1.5 mb-3 max-h-36 overflow-y-auto no-scrollbar touch-pan-y overscroll-contain">
              {guestList.map((guest) => {
                const isConnected = connectedGuests.some((g) => g.id === guest.id);
                return (
                  <div
                    key={`row-${guest.id}`}
                    className="flex items-center justify-between p-2 rounded-xl bg-neutral-900/80 border border-neutral-800 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <img src={guest.avatar} alt={guest.name} className="w-7 h-7 rounded-full object-cover border border-purple-400" />
                      <div>
                        <div className="font-bold text-white flex items-center gap-1">
                          <span>{guest.name}</span>
                          <span className="text-[9px] text-cyan-400 font-mono">@{guest.handle}</span>
                        </div>
                        <span className="text-[9px] text-purple-300 font-bold">{guest.badge}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isConnected ? (
                        <button
                          type="button"
                          onClick={() => handleDisconnectGuest(guest.id)}
                          className="px-2.5 py-1 rounded-lg bg-red-950 text-red-400 border border-red-800 text-[10px] font-bold cursor-pointer"
                        >
                          فصل
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConnectGuest(guest)}
                          className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-bold cursor-pointer"
                        >
                          + دعوة
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* PK Battle Trigger Button */}
            <button
              type="button"
              onClick={handleStartPkBattle}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg active:scale-98 transition-all cursor-pointer"
            >
              <i className="fa-solid fa-fire text-amber-300" />
              <span>{isPkBattleActive ? 'إعادة ضبط جولة الـ PK' : 'بدء تحدي مواجهة الـ PK التنافسية (5 دقائق)'}</span>
            </button>
          </div>
        )}

        {/* 2. DRAWER: قائمة الإعدادات السريعة أثناء البث (In-Stream Quick Settings Menu) */}
        {activeDrawer === 'quick_settings' && (
          <div className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-neutral-700 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-white">
                <i className="fa-solid fa-sliders text-cyan-400" />
                <span>قائمة الإعدادات السريعة أثناء البث</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-right">
              {/* 1. هدايا البث */}
              <button
                type="button"
                onClick={() => {
                  showToast('تم تفعيل هدايا البث ثلاثية الأبعاد ومركز الترتيب');
                  setActiveDrawer('none');
                }}
                className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-amber-400 text-right cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-lg bg-amber-950 text-amber-400 flex items-center justify-center text-xs mb-1.5">
                  <i className="fa-solid fa-gift" />
                </div>
                <div className="text-xs font-bold text-white group-hover:text-amber-300">هدايا البث</div>
                <div className="text-[10px] text-neutral-400">ترتيب الداعمين والهدايا</div>
              </button>

              {/* 2. إعدادات التعليق */}
              <button
                type="button"
                onClick={() => {
                  setSlowModeComments(!slowModeComments);
                  showToast(slowModeComments ? 'تم إلغاء الوضع البطيء للتعليقات' : 'تم تفعيل الوضع البطيء (3 ثوانٍ)');
                }}
                className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-cyan-400 text-right cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-lg bg-cyan-950 text-cyan-400 flex items-center justify-center text-xs mb-1.5">
                  <i className="fa-solid fa-comment-dots" />
                </div>
                <div className="text-xs font-bold text-white group-hover:text-cyan-300">إعدادات التعليق</div>
                <div className="text-[10px] text-neutral-400">{slowModeComments ? 'الوضع البطيء مفعل' : 'الوضع العادي'}</div>
              </button>

              {/* 3. نبذة عني */}
              <button
                type="button"
                onClick={() => {
                  showToast('ساري العتيبي | مؤسس منصة ساري X الشاملة');
                }}
                className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-purple-400 text-right cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-lg bg-purple-950 text-purple-400 flex items-center justify-center text-xs mb-1.5">
                  <i className="fa-solid fa-address-card" />
                </div>
                <div className="text-xs font-bold text-white group-hover:text-purple-300">نبذة عني</div>
                <div className="text-[10px] text-neutral-400">عرض بطاقة المضيف للمشاهدين</div>
              </button>

              {/* 4. عنوان البث */}
              <button
                type="button"
                onClick={() => {
                  setActiveDrawer('goals');
                }}
                className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-pink-400 text-right cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-lg bg-pink-950 text-pink-400 flex items-center justify-center text-xs mb-1.5">
                  <i className="fa-solid fa-pen-nib" />
                </div>
                <div className="text-xs font-bold text-white group-hover:text-pink-300">عنوان البث</div>
                <div className="text-[10px] text-neutral-400">تعديل العنوان والهدف</div>
              </button>

              {/* 5. لحظات البث البارزة */}
              <button
                type="button"
                onClick={() => {
                  audioService.playAirHorn();
                  showToast('تم تسجيل وحفظ اللقطة البارزة (آخر 30 ثانية) بنجاح! 🎬');
                }}
                className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-emerald-400 text-right cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-lg bg-emerald-950 text-emerald-400 flex items-center justify-center text-xs mb-1.5">
                  <i className="fa-solid fa-film" />
                </div>
                <div className="text-xs font-bold text-white group-hover:text-emerald-300">لحظات البث البارزة</div>
                <div className="text-[10px] text-neutral-400">قص وتوثيق آخر 30 ثانية</div>
              </button>

              {/* 6. إدارة المشرفين والصلاحيات */}
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  setActiveDrawer('moderators');
                }}
                className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-cyan-400 text-right cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-lg bg-cyan-950 text-cyan-400 flex items-center justify-center text-xs mb-1.5">
                  <i className="fa-solid fa-shield-halved" />
                </div>
                <div className="text-xs font-bold text-white group-hover:text-cyan-300">المشرفون والصلاحيات</div>
                <div className="text-[10px] text-neutral-400">{moderatorsList.length} مشرفين نشطين</div>
              </button>

              {/* 7. الوضع الأفقي السينمائي (Landscape Mode) */}
              <button
                type="button"
                onClick={() => {
                  const next = streamOrientation === 'portrait' ? 'landscape' : 'portrait';
                  setStreamOrientation(next);
                  audioService.playClickSound();
                  showToast(next === 'landscape' ? 'تم تفعيل الوضع الأفقي السينمائي للبث المباشر 🎬' : 'تم العودة للوضع الطولي 📱');
                  setActiveDrawer('none');
                }}
                className={`p-2.5 rounded-2xl border text-right cursor-pointer group transition-all ${
                  streamOrientation === 'landscape'
                    ? 'bg-cyan-950/80 border-cyan-400 text-white shadow-md'
                    : 'bg-neutral-900 border-neutral-800 hover:border-cyan-400'
                }`}
              >
                <div className="w-7 h-7 rounded-lg bg-cyan-950 text-cyan-400 flex items-center justify-center text-xs mb-1.5">
                  <i className="fa-solid fa-film" />
                </div>
                <div className="text-xs font-bold text-white group-hover:text-cyan-300">الوضع الأفقي السينمائي</div>
                <div className="text-[10px] text-neutral-400">
                  {streamOrientation === 'landscape' ? 'مفعل (شاشة عريضة جانبية)' : 'توزيع جانبي للضيوف الـ 8'}
                </div>
              </button>

              {/* 8. الإعدادات المتقدمة */}
              <button
                type="button"
                onClick={() => {
                  setActiveDrawer('settings');
                }}
                className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-neutral-400 text-right cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-lg bg-neutral-800 text-white flex items-center justify-center text-xs mb-1.5">
                  <i className="fa-solid fa-gear" />
                </div>
                <div className="text-xs font-bold text-white">الإعدادات المتقدمة</div>
                <div className="text-[10px] text-neutral-400">الجودة، التردد، وحفظ التسجيل</div>
              </button>
            </div>
          </div>
        )}

        {/* 3. DRAWER: شريط أداة الصوت والمؤثرات (Audio & FX Toolbar) */}
        {activeDrawer === 'audio' && (
          <div className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-amber-500/70 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-amber-300">
                <i className="fa-solid fa-volume-high" />
                <span>أدوات الصوت الفوري والمؤثرات الموسيقية</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              {/* Soundboard FX */}
              <div>
                <span className="text-[11px] font-bold text-neutral-300 block mb-1.5">
                  مؤثرات صوتية وتفاعلية للبث والمنصة:
                </span>
                <div className="grid grid-cols-4 gap-1.5 mb-2">
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playPerfumeSprayFx();
                      showToast('رذاذ العطر — مؤثر رذاذ ناعم أنيق للعروض والأناقة ✨');
                    }}
                    className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/50 hover:border-cyan-400 text-white text-[9px] font-black flex flex-col items-center gap-1 cursor-pointer transition-transform active:scale-95 shadow-sm"
                  >
                    <i className="fa-solid fa-spray-can-sparkles text-cyan-400 text-xs" />
                    <span>رذاذ العطر</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioService.playCalmBeatFx();
                      showToast('إيقاع هادئ — موسيقى ونبضة خلفية خفيفة وعصرية 🎵');
                    }}
                    className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-sky-500/50 hover:border-sky-400 text-white text-[9px] font-black flex flex-col items-center gap-1 cursor-pointer transition-transform active:scale-95 shadow-sm"
                  >
                    <i className="fa-solid fa-music text-sky-400 text-xs" />
                    <span>إيقاع هادئ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioService.playStoreChimeFx();
                      showToast('نغمة المتجر — تنبيه أنيق للعروض والطلبات والتفاعل 🛍️');
                    }}
                    className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-amber-500/50 hover:border-amber-400 text-white text-[9px] font-black flex flex-col items-center gap-1 cursor-pointer transition-transform active:scale-95 shadow-sm"
                  >
                    <i className="fa-solid fa-bag-shopping text-amber-400 text-xs" />
                    <span>نغمة المتجر</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioService.playWelcomeApplauseFx();
                      showToast('ترحيب وتصفيق — تفاعل حي يرفع حماس البث 👏🔥');
                    }}
                    className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-indigo-500/50 hover:border-indigo-400 text-white text-[9px] font-black flex flex-col items-center gap-1 cursor-pointer transition-transform active:scale-95 shadow-sm"
                  >
                    <i className="fa-solid fa-hands-clapping text-indigo-400 text-xs" />
                    <span>ترحيب وتصفيق</span>
                  </button>
                </div>

                {/* Additional Sound Effects */}
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playCelebrationSound();
                      showToast('تتويج VIP — نغمة فخمة للأعضاء المميزين 👑');
                    }}
                    className="p-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white text-[9px] font-bold flex flex-col items-center gap-0.5 cursor-pointer transition-transform active:scale-95"
                  >
                    <i className="fa-solid fa-crown text-yellow-400 text-xs" />
                    <span>تتويج VIP</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioService.playHypePulseFx();
                      showToast('نبضة حماس — مؤثر حي للفقرات السريعة والتحديات ⚡');
                    }}
                    className="p-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white text-[9px] font-bold flex flex-col items-center gap-0.5 cursor-pointer transition-transform active:scale-95"
                  >
                    <i className="fa-solid fa-bolt text-rose-400 text-xs" />
                    <span>نبضة حماس</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioService.playDiscussionPingFx();
                      showToast('تنبيه نقاش — إشارة صوتية واضحة للأسئلة والمداخلات 💬');
                    }}
                    className="p-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white text-[9px] font-bold flex flex-col items-center gap-0.5 cursor-pointer transition-transform active:scale-95"
                  >
                    <i className="fa-solid fa-comments text-emerald-400 text-xs" />
                    <span>تنبيه نقاش</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioService.playProEchoFx();
                      setActiveAudioFx('echo');
                      showToast('صدى احترافي — إضافة صدى صوتي متوازن للبث 🎙️');
                    }}
                    className="p-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white text-[9px] font-bold flex flex-col items-center gap-0.5 cursor-pointer transition-transform active:scale-95"
                  >
                    <i className="fa-solid fa-wave-square text-amber-400 text-xs" />
                    <span>صدى احترافي</span>
                  </button>
                </div>
              </div>

              {/* Acoustic Equalizer & Broadcast Ambiance Modes */}
              <div className="flex items-center justify-between py-1.5 border-t border-neutral-800">
                <span className="text-xs text-neutral-300">معادل الصوت وأجواء البث:</span>
                <div className="flex items-center gap-1">
                  {(['echo', 'cabin', 'normal'] as const).map((fx) => (
                    <button
                      key={fx}
                      type="button"
                      onClick={() => {
                        setActiveAudioFx(fx);
                        audioService.playClickSound();
                        showToast(
                          fx === 'echo'
                            ? 'تم تفعيل وضع: صدى ناعم 🎙️'
                            : fx === 'cabin'
                            ? 'تم تفعيل وضع: وضوح وعزل صوتي 🎧'
                            : 'تم تفعيل وضع: الصوت الطبيعي'
                        );
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                        activeAudioFx === fx ? 'bg-amber-500 text-black' : 'bg-neutral-900 text-neutral-400'
                      }`}
                    >
                      {fx === 'echo' ? 'صدى ناعم' : fx === 'cabin' ? 'وضوح وعزل' : 'طبيعي'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 4. DRAWER: تجميل الكاميرا (Beauty) */}
        {activeDrawer === 'beauty' && (
          <div className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-pink-500/70 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-pink-300">
                <i className="fa-solid fa-wand-magic-sparkles" />
                <span>إعدادات تجميل الصورة والفلاتر (Beauty & Filters)</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-neutral-300">نعومة وإضاءة الكاميرا:</span>
                  <span className="font-mono text-pink-400 font-bold">{beautySmoothness}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={beautySmoothness}
                  onChange={(e) => setBeautySmoothness(Number(e.target.value))}
                  className="w-full accent-pink-500 cursor-pointer"
                />
              </div>

              <div>
                <span className="text-xs font-bold text-neutral-300 block mb-1.5">فلاتر البث المباشر:</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: 'none', label: 'طبيعي' },
                    { id: 'sari_night', label: 'ساري ليلي' },
                    { id: 'desert_gold', label: 'ذهب نجد' },
                    { id: 'neon_cyber', label: 'نيون VIP' },
                  ].map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => {
                        setActiveVisualFilter(filter.id as 'none' | 'sari_night' | 'desert_gold' | 'neon_cyber');
                        audioService.playClickSound();
                      }}
                      className={`py-1.5 rounded-xl text-[10px] font-bold border transition-colors cursor-pointer ${
                        activeVisualFilter === filter.id
                          ? 'bg-pink-950/80 border-pink-400 text-white shadow-sm'
                          : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:bg-neutral-800'
                      }`}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 5. DRAWER: مكافآت البث المتزايدة (Rising LIVE Rewards) */}
        {activeDrawer === 'rewards' && (
          <div className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-amber-500/70 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-amber-300">
                <i className="fa-solid fa-gem text-amber-400" />
                <span>مكافآت البث المتزايدة (Rising LIVE Creator Rewards)</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-[11px] text-neutral-300 leading-relaxed mb-3">
              برنامج تحفيز صناع محتوى البث المباشر في ساري X. استمر في البث واكسب نقاط مضاعفة وجوائز مالية مباشرة!
            </p>

            <div className="space-y-2 mb-3">
              <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/40 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-white">المستوى الحالي: المبدع الصاعد (Tier 2)</div>
                  <div className="text-[10px] text-amber-300">بث 30 دقيقة اليوم = +1,500 نقطة ماسية 💎</div>
                </div>
                <span className="font-mono font-black text-amber-400 text-sm">مؤهل ✓</span>
              </div>

              <div className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between text-xs text-neutral-400">
                <div>
                  <div className="font-bold text-white">المستوى القادم: أسطورة الحلبات (VIP 1)</div>
                  <div className="text-[10px]">بث 60 دقيقة وتفاعل 5,000 مشاهد = مكافأة 500 ر.س</div>
                </div>
                <span className="text-[10px] font-bold text-neutral-500">قريباً</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveDrawer('none');
                showToast('تم تفعيل مضاعف مكافآت البث المتزايدة لهذا البث 💎');
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs cursor-pointer"
            >
              تفعيل مضاعف المكافآت والبقاء على الهواء
            </button>
          </div>
        )}

        {/* 6. DRAWER: الترويج (Promotion / Boost) */}
        {activeDrawer === 'promotion' && (
          <div className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-amber-500/60 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-amber-400">
                <i className="fa-solid fa-bullhorn" />
                <span>ترويج ودعم البث المباشر (Promotion)</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-3">
              {[
                { id: 'starter', title: 'باقة الانطلاق', viewers: '+1,500 مشاهد', price: '49 ر.س' },
                { id: 'pro', title: 'باقة المحترفين', viewers: '+5,000 مشاهد', price: '129 ر.س' },
                { id: 'vip', title: 'باقة VIP القصوى', viewers: '+15,000 مشاهد', price: '299 ر.س' },
              ].map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setPromoBoostLevel(tier.id as 'starter' | 'pro' | 'vip')}
                  className={`p-2 rounded-xl border text-right transition-all cursor-pointer ${
                    promoBoostLevel === tier.id
                      ? 'bg-amber-950/80 border-amber-400 text-white shadow-md'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-400'
                  }`}
                >
                  <div className="text-[10px] font-bold text-amber-300 truncate">{tier.title}</div>
                  <div className="text-[11px] font-black text-white font-mono">{tier.viewers}</div>
                  <div className="text-[9px] text-neutral-400 font-mono">{tier.price}</div>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setIsPromoActive(true);
                setViewersCount((prev) => prev + 2500);
                setActiveDrawer('none');
                showToast('تم تفعيل حملة الترويج بنجاح! +2,500 مشاهد ينضمون للبث الآن 🔥');
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs shadow-lg cursor-pointer"
            >
              تأكيد وبدء ترويج البث الآن
            </button>
          </div>
        )}

        {/* 7. DRAWER: المشاركة (Share) */}
        {activeDrawer === 'share' && (
          <div className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-neutral-700 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-white">
                <i className="fa-solid fa-share-nodes text-sky-400" />
                <span>مشاركة البث المباشر (Share)</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center mb-3">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(window.location.href);
                  showToast('تم نسخ رابط البث المباشر إلى الحافظة!');
                }}
                className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-cyan-400 flex flex-col items-center gap-1 cursor-pointer transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-cyan-950/80 text-cyan-400 flex items-center justify-center text-xs">
                  <i className="fa-solid fa-link" />
                </div>
                <span className="text-[10px] font-bold text-neutral-300">نسخ الرابط</span>
              </button>

              <button
                type="button"
                onClick={() => showToast('جاري فتح واتساب لمشاركة البث...')}
                className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-emerald-400 flex flex-col items-center gap-1 cursor-pointer transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-emerald-950/80 text-emerald-400 flex items-center justify-center text-xs">
                  <i className="fa-brands fa-whatsapp" />
                </div>
                <span className="text-[10px] font-bold text-neutral-300">واتساب</span>
              </button>

              <button
                type="button"
                onClick={() => showToast('جاري فتح إكس (تويتر) لمشاركة البث...')}
                className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-sky-400 flex flex-col items-center gap-1 cursor-pointer transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-sky-950/80 text-sky-400 flex items-center justify-center text-xs">
                  <i className="fa-brands fa-x-twitter" />
                </div>
                <span className="text-[10px] font-bold text-neutral-300">منصة X</span>
              </button>

              <button
                type="button"
                onClick={() => showToast('جاري إرسال إشعار البث للأصدقاء في ساري X...')}
                className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-purple-400 flex flex-col items-center gap-1 cursor-pointer transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-purple-950/80 text-purple-400 flex items-center justify-center text-xs">
                  <i className="fa-solid fa-paper-plane" />
                </div>
                <span className="text-[10px] font-bold text-neutral-300">الرسائل</span>
              </button>
            </div>
          </div>
        )}

        {/* 8. DRAWER: التصويت (Polls) */}
        {activeDrawer === 'polls' && (
          <div className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-purple-500/60 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-purple-300">
                <i className="fa-solid fa-chart-simple" />
                <span>إعداد التصويت واستطلاع رأي الجمهور (Polls)</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-white block mb-1">سؤال الاستطلاع:</label>
                <input
                  type="text"
                  value={activePoll.question}
                  onChange={(e) => setActivePoll({ ...activePoll, question: e.target.value })}
                  className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-cyan-400 block mb-1">الخيار الأول:</label>
                  <input
                    type="text"
                    value={activePoll.optionA.text}
                    onChange={(e) =>
                      setActivePoll({
                        ...activePoll,
                        optionA: { ...activePoll.optionA, text: e.target.value },
                      })
                    }
                    className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-1.5 border border-cyan-800"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-amber-400 block mb-1">الخيار الثاني:</label>
                  <input
                    type="text"
                    value={activePoll.optionB.text}
                    onChange={(e) =>
                      setActivePoll({
                        ...activePoll,
                        optionB: { ...activePoll.optionB, text: e.target.value },
                      })
                    }
                    className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-1.5 border border-amber-800"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveDrawer('none');
                  showToast('تم تفعيل ونشر التصويت التفاعلي على شاشة البث!');
                }}
                className="w-full py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                حفظ ونشر التصويت
              </button>
            </div>
          </div>
        )}

        {/* 9. DRAWER: مجتمع المعجبين (Fans Community) */}
        {activeDrawer === 'fan_club' && (
          <div className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-rose-500/60 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-rose-400">
                <i className="fa-solid fa-crown" />
                <span>مجتمع المعجبين والداعمين (Fans Community)</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 mb-3 max-h-44 overflow-y-auto no-scrollbar">
              {[
                { rank: '1', name: 'فهد_ساري', badge: 'VIP 5 Super Star', amount: '12,500 ر.س' },
                { rank: '2', name: 'سلطان_الرياض', badge: 'عضو النخبة VIP', amount: '8,400 ر.س' },
                { rank: '3', name: 'خالد_الشمري', badge: 'VIP 3', amount: '5,200 ر.س' },
                { rank: '4', name: 'تركي_العنزي', badge: 'VIP 2', amount: '3,100 ر.س' },
              ].map((fan) => (
                <div key={fan.rank} className="flex items-center justify-between p-2 rounded-xl bg-neutral-900/80 border border-neutral-800 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-rose-950 text-rose-400 font-bold font-mono text-[10px] flex items-center justify-center border border-rose-800">
                      {fan.rank}
                    </span>
                    <div>
                      <div className="font-bold text-white">{fan.name}</div>
                      <div className="text-[9px] text-rose-300 font-bold">{fan.badge}</div>
                    </div>
                  </div>
                  <span className="font-mono text-cyan-400 font-bold text-[11px]">{fan.amount}</span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                showToast('تم إرسال تنبيه شكر لجميع أعضاء نادي المعجبين 💌');
                setActiveDrawer('none');
              }}
              className="w-full py-2 bg-gradient-to-r from-rose-600 to-pink-600 text-white font-bold text-xs rounded-xl cursor-pointer"
            >
              إرسال تحية للمجتمع
            </button>
          </div>
        )}

        {/* 10. DRAWER: هدف البث (Live Goal Setup) */}
        {activeDrawer === 'goals' && (
          <div className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-amber-500/60 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-amber-300">
                <i className="fa-solid fa-flag-checkered text-amber-400" />
                <span>تحديد هدف البث المباشر (LIVE Goal)</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-white block mb-1">عنوان الهدف ومكافأة الوصول:</label>
                <input
                  type="text"
                  value={liveGoal.title}
                  onChange={(e) => setLiveGoal({ ...liveGoal, title: e.target.value })}
                  className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-white block mb-1">المبلغ المطلوب (ريال سعودي):</label>
                <input
                  type="number"
                  value={liveGoal.targetAmount}
                  onChange={(e) => setLiveGoal({ ...liveGoal, targetAmount: Number(e.target.value) })}
                  className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 font-mono"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveDrawer('none');
                  showToast('تم تحديث هدف البث المباشر بنجاح!');
                }}
                className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs rounded-xl cursor-pointer"
              >
                حفظ هدف البث
              </button>
            </div>
          </div>
        )}

        {/* 11. DRAWER: الإعدادات (Settings) */}
        {activeDrawer === 'settings' && (
          <div className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-neutral-700 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-white">
                <i className="fa-solid fa-gear text-cyan-400" />
                <span>إعدادات وتفضيلات البث المباشر (Settings)</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-neutral-300">جودة البث:</span>
                <div className="flex items-center gap-1">
                  {(['1080p', '720p', 'auto'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setStreamQuality(q)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold font-mono transition-colors ${
                        streamQuality === q ? 'bg-cyan-500 text-black' : 'bg-neutral-900 text-neutral-400'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between py-1 border-t border-neutral-800/80">
                <div>
                  <div className="font-bold text-white">تصفية وحظر التعليقات غير اللائقة</div>
                  <div className="text-[10px] text-neutral-400">حجب فوري للسب والكلمات المحظورة</div>
                </div>
                <input
                  type="checkbox"
                  checked={filterOffensiveComments}
                  onChange={(e) => setFilterOffensiveComments(e.target.checked)}
                  className="accent-cyan-400 w-4 h-4 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between py-1 border-t border-neutral-800/80">
                <div>
                  <div className="font-bold text-white">مانع الوميض (Anti-Flicker):</div>
                  <div className="text-[10px] text-neutral-400">لتوافق إضاءة الحلبات والشوارع</div>
                </div>
                <div className="flex items-center gap-1">
                  {(['50Hz', '60Hz'] as const).map((hz) => (
                    <button
                      key={hz}
                      type="button"
                      onClick={() => setAntiFlicker(hz)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                        antiFlicker === hz ? 'bg-cyan-500 text-black' : 'bg-neutral-900 text-neutral-400'
                      }`}
                    >
                      {hz}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between py-1 border-t border-neutral-800/80">
                <div>
                  <div className="font-bold text-white">تقييد البث للفئات العمرية (+18)</div>
                  <div className="text-[10px] text-neutral-400">مناسب لاستعراضات الحلبات والسرعات العالية</div>
                </div>
                <input
                  type="checkbox"
                  checked={ageRestricted}
                  onChange={(e) => setAgeRestricted(e.target.checked)}
                  className="accent-cyan-400 w-4 h-4 cursor-pointer"
                />
              </div>

              {/* تبديل وضع البث: الوضع الأفقي السينمائي للبث المباشر */}
              <div className="flex items-center justify-between py-2 border-t border-neutral-800/80">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-purple-950 text-purple-400 flex items-center justify-center text-xs shadow-sm">
                    <i className="fa-solid fa-film text-cyan-400" />
                  </div>
                  <div>
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <span>الوضع الأفقي السينمائي (Landscape Mode)</span>
                      <span className="text-[9px] bg-cyan-950 text-cyan-300 px-1.5 py-0.2 rounded font-bold border border-cyan-800/60">
                        بث سينمائي 🎬
                      </span>
                    </div>
                    <div className="text-[10px] text-neutral-400">
                      إعادة ترتيب مربعات الضيوف الـ 8 جانبياً وتوسيع مساحة العرض الرئيسية
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const next = streamOrientation === 'portrait' ? 'landscape' : 'portrait';
                    setStreamOrientation(next);
                    audioService.playClickSound();
                    showToast(
                      next === 'landscape'
                        ? 'تم تفعيل الوضع الأفقي السينمائي بنجاح! 🎬 توزيع جانبي للضيوف الـ 8'
                        : 'تم العودة إلى الوضع الطولي القياسي 📱'
                    );
                  }}
                  className={`px-3 py-1.5 rounded-xl font-black text-[10px] cursor-pointer transition-all ${
                    streamOrientation === 'landscape'
                      ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-black shadow-[0_0_12px_rgba(6,182,212,0.6)]'
                      : 'bg-neutral-900 text-neutral-300 border border-neutral-700 hover:border-cyan-400'
                  }`}
                >
                  {streamOrientation === 'landscape' ? 'مفعل (أفقي) 🖥️' : 'تبديل للأفقي 📱'}
                </button>
              </div>

              {/* قسم إدارة المشرفين والصلاحيات داخل الإعدادات */}
              <div className="flex items-center justify-between py-2 border-t border-neutral-800/80">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-cyan-950 text-cyan-400 flex items-center justify-center text-xs shadow-sm">
                    <i className="fa-solid fa-shield-halved" />
                  </div>
                  <div>
                    <div className="font-bold text-white">إدارة المشرفين وصلاحيات البث</div>
                    <div className="text-[10px] text-neutral-400">{moderatorsList.length} مشرفين نشطين لدعم وإدارة البث</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setActiveDrawer('moderators');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-[10px] cursor-pointer shadow-sm"
                >
                  إدارة المشرفين
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 12. DRAWER: صندوق الرسائل المباشرة (Direct Messages during live) */}
        {activeDrawer === 'messages' && (
          <div className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-neutral-700 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-white">
                <i className="fa-solid fa-envelope text-pink-400" />
                <span>الرسائل الخاصة وصندوق المحادثة أثناء البث</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 mb-3 max-h-44 overflow-y-auto no-scrollbar">
              {[
                { name: 'فهد_ساري', time: 'الآن', text: 'أنا جاهز لدخول مواجهة الـ PK معك يا كابتن ساري 🔥' },
                { name: 'سلطان_الرياض', time: 'منذ دقيقة', text: 'البث مشتعل اليوم ما شاء الله! جودة الصوت والأجواء رائعة' },
                { name: 'متجر_النخبة', time: 'منذ 3 دقائق', text: 'العروض الحصرية جاهزة للطرح في فقرة السوق المباشر' },
              ].map((msg, i) => (
                <div key={i} className="p-2.5 rounded-xl bg-neutral-900/80 border border-neutral-800 text-right">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-xs text-white">{msg.name}</span>
                    <span className="text-[9px] text-neutral-500 font-mono">{msg.time}</span>
                  </div>
                  <p className="text-xs text-neutral-300">{msg.text}</p>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                showToast('تم الرد السريع على الرسائل الخاصة');
                setActiveDrawer('none');
              }}
              className="w-full py-2 bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs rounded-xl cursor-pointer"
            >
              إغلاق الرسائل والعودة للبث
            </button>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 13. DRAWER: أدوات التحكم بالضيوف أثناء البث المباشر (Guest Controls)         */}
        {/* ========================================================================= */}
        {activeDrawer === 'guest_control' && selectedGuestForControl && (
          <div className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-sky-500/70 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8 no-tap-like">
            {/* Header with guest profile info */}
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="relative">
                  <img
                    src={selectedGuestForControl.avatar}
                    alt={selectedGuestForControl.name}
                    className="w-10 h-10 rounded-full object-cover border-2 border-sky-400"
                  />
                  {selectedGuestForControl.isMuted && (
                    <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center text-[8px] ring-2 ring-black">
                      <i className="fa-solid fa-microphone-slash" />
                    </span>
                  )}
                </div>
                <div>
                  <div className="text-xs font-black text-white flex items-center gap-1.5">
                    <span>{selectedGuestForControl.name}</span>
                    <span className="text-[10px] text-sky-400 font-mono">@{selectedGuestForControl.handle}</span>
                  </div>
                  <div className="text-[10px] text-neutral-400 flex items-center gap-2 mt-0.5">
                    <span className="text-purple-300 font-bold">{selectedGuestForControl.badge}</span>
                    <span>•</span>
                    <span className="text-amber-400 font-mono">{selectedGuestForControl.score?.toLocaleString() || 12000} نقطة دعم</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="w-7 h-7 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Quick 3 Guest Control Actions: كتم الصوت، إخراج الضيف، تكبير/توسيع المشهد */}
            <div className="space-y-2 mb-3">
              {/* 1. كتم / إلغاء كتم صوت الضيف */}
              <button
                type="button"
                onClick={() => handleToggleMuteGuest(selectedGuestForControl.id)}
                className={`w-full p-2.5 rounded-2xl border flex items-center justify-between text-right cursor-pointer transition-all ${
                  selectedGuestForControl.isMuted
                    ? 'bg-amber-950/60 border-amber-500/80 hover:bg-amber-900/60'
                    : 'bg-neutral-900/90 border-neutral-800 hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs ${
                      selectedGuestForControl.isMuted
                        ? 'bg-amber-500 text-black shadow-md'
                        : 'bg-neutral-800 text-white'
                    }`}
                  >
                    <i className={`fa-solid ${selectedGuestForControl.isMuted ? 'fa-microphone' : 'fa-microphone-slash'}`} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">
                      {selectedGuestForControl.isMuted ? 'إلغاء كتم صوت الضيف' : 'كتم صوت الضيف (Mute Mic)'}
                    </div>
                    <div className="text-[10px] text-neutral-400">
                      {selectedGuestForControl.isMuted ? 'إعادة تفعيل مايكروفون الضيف للمشاهدين' : 'حجب صوت الضيف مؤقتاً في البث المباشر'}
                    </div>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                    selectedGuestForControl.isMuted ? 'bg-amber-500/20 text-amber-300' : 'bg-neutral-800 text-neutral-400'
                  }`}
                >
                  {selectedGuestForControl.isMuted ? 'مكتوم حالياً 🔇' : 'مفعل 🎙️'}
                </span>
              </button>

              {/* 2. تكبير / توسيع مشهد الضيف أو المساحة */}
              <button
                type="button"
                onClick={() => handleToggleEnlargeGuest(selectedGuestForControl.id)}
                className={`w-full p-2.5 rounded-2xl border flex items-center justify-between text-right cursor-pointer transition-all ${
                  enlargedGuestId === selectedGuestForControl.id
                    ? 'bg-purple-950/70 border-purple-500/80 hover:bg-purple-900/70'
                    : 'bg-neutral-900/90 border-neutral-800 hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs ${
                      enlargedGuestId === selectedGuestForControl.id
                        ? 'bg-purple-500 text-white shadow-md'
                        : 'bg-neutral-800 text-purple-400'
                    }`}
                  >
                    <i className={`fa-solid ${enlargedGuestId === selectedGuestForControl.id ? 'fa-compress' : 'fa-expand'}`} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">
                      {enlargedGuestId === selectedGuestForControl.id ? 'إلغاء التكبير (استعادة التقسيم المتساوي)' : 'تكبير / توسيع مشهد الضيف (Spotlight)'}
                    </div>
                    <div className="text-[10px] text-neutral-400">
                      {enlargedGuestId === selectedGuestForControl.id ? 'العودة لمساحة العرض الثنائية القياسية' : 'توسيع مربع كاميرا الضيف ليأخذ الحيز الأكبر في شاشة البث'}
                    </div>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                    enlargedGuestId === selectedGuestForControl.id ? 'bg-purple-500/20 text-purple-300' : 'bg-neutral-800 text-neutral-400'
                  }`}
                >
                  {enlargedGuestId === selectedGuestForControl.id ? 'مكبر الآن 🔍' : 'عادي'}
                </span>
              </button>

              {/* 3. إخراج الضيف من البث */}
              <button
                type="button"
                onClick={() => handleKickGuest(selectedGuestForControl.id)}
                className="w-full p-2.5 rounded-2xl border border-red-900/60 bg-red-950/40 hover:bg-red-900/50 flex items-center justify-between text-right cursor-pointer transition-all"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-red-600 text-white flex items-center justify-center text-xs shadow-md">
                    <i className="fa-solid fa-user-xmark" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-red-200">إخراج الضيف من البث (Kick Guest)</div>
                    <div className="text-[10px] text-red-400/80">فصل الاتصال الفوري وإنهاء المربع التفاعلي</div>
                  </div>
                </div>
                <span className="text-[10px] font-bold bg-red-900/80 text-red-200 px-2 py-0.5 rounded-lg">
                  فصل وإخراج
                </span>
              </button>
            </div>

            <div className="pt-2 border-t border-neutral-800/80 flex items-center justify-between text-[11px] text-neutral-400">
              <span>وضع العرض: {guestLayout === 'split' ? 'تقسيم ثنائي' : 'شبكة 4 مقاعد'}</span>
              <button
                type="button"
                onClick={() => setActiveDrawer('multi_guest')}
                className="text-cyan-400 hover:underline font-bold text-[10px] cursor-pointer"
              >
                فتح إدارة شبكة الضيوف كاملة ←
              </button>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 14. DRAWER: إدارة المشرفين وصلاحيات البث (Moderators Management)             */}
        {/* ========================================================================= */}
        {activeDrawer === 'moderators' && (
          <div className="absolute inset-x-2 bottom-2 z-50 bg-neutral-950/98 backdrop-blur-md border border-cyan-500/70 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-8 no-tap-like max-h-[85vh] overflow-y-auto no-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-cyan-400">
                <i className="fa-solid fa-shield-halved text-cyan-300 text-sm" />
                <span>إدارة المشرفين وصلاحيات البث (Moderators & Roles)</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAddingModerator(false);
                  setActiveDrawer('none');
                }}
                className="w-7 h-7 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Host Banner */}
            <div className="p-2.5 rounded-2xl bg-cyan-950/30 border border-cyan-500/30 mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img
                  src="/assets/aistudio/1795362299344_f7d49d07.jpg"
                  alt="Host"
                  className="w-8 h-8 rounded-full object-cover object-center bg-neutral-950 border border-cyan-400"
                />
                <div>
                  <div className="text-xs font-black text-white flex items-center gap-1">
                    <span>ساري العتيبي</span>
                    <span className="text-[9px] bg-cyan-500 text-black font-black px-1.5 py-0.2 rounded-xs">صاحب البث 👑</span>
                  </div>
                  <div className="text-[10px] text-neutral-400">يمكنك تعيين حتى 10 مشرفين لإدارة البث المباشر</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsAddingModerator(!isAddingModerator)}
                className={`px-3 py-1.5 rounded-xl text-[10px] font-black flex items-center gap-1 transition-all cursor-pointer shadow-md ${
                  isAddingModerator
                    ? 'bg-neutral-800 text-neutral-300'
                    : 'bg-gradient-to-r from-cyan-500 to-blue-600 text-black font-bold'
                }`}
              >
                <i className={`fa-solid ${isAddingModerator ? 'fa-xmark' : 'fa-user-plus'}`} />
                <span>{isAddingModerator ? 'إلغاء' : 'إضافة مشرف'}</span>
              </button>
            </div>

            {/* Add Moderator Selector (When active) */}
            {isAddingModerator && (
              <div className="mb-3 p-3 rounded-2xl bg-neutral-900 border border-cyan-500/60 animate-in fade-in zoom-in-95">
                <div className="text-xs font-bold text-cyan-300 mb-2 flex items-center justify-between">
                  <span>اختر مستخدماً من المشاهدين لتعيينه مشرفاً:</span>
                  <span className="text-[10px] text-neutral-400 font-mono">3 مقترحات</span>
                </div>
                <div className="space-y-1.5">
                  {[
                    { name: 'سلطان_الرياض', handle: 'Sultan_SariX', avatar: '/src/assets/images/modern_neutral_suv_1797015458219.jpg', badge: 'عضو النخبة VIP' },
                    { name: 'تركي_العنزي', handle: 'Turki_SariX', avatar: SARI_NEUTRAL_AVATAR, badge: 'VIP 3' },
                    { name: 'كابتن_ديراب', handle: 'Dirab_VIP', avatar: '/src/assets/images/modern_neutral_sedan_1797015458445.jpg', badge: 'بطل التحديات' },
                  ]
                    .filter((u) => !moderatorsList.some((m) => m.handle === u.handle))
                    .map((user) => (
                      <div
                        key={user.handle}
                        className="flex items-center justify-between p-2 rounded-xl bg-black/60 border border-neutral-800"
                      >
                        <div className="flex items-center gap-2">
                          <img src={user.avatar} alt={user.name} className="w-7 h-7 rounded-full object-cover border border-cyan-400" />
                          <div>
                            <div className="text-xs font-bold text-white flex items-center gap-1">
                              <span>{user.name}</span>
                              <span className="text-[9px] text-neutral-400 font-mono">@{user.handle}</span>
                            </div>
                            <span className="text-[9px] text-purple-300 font-bold">{user.badge}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddModerator(user)}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black text-[10px] font-black cursor-pointer shadow-sm"
                        >
                          + تعيين مشرف
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* List of Active Moderators & Granular Permissions */}
            <div className="space-y-3 mb-3">
              <div className="text-xs font-bold text-neutral-300 flex items-center justify-between">
                <span>المشرفون الحاليون ({moderatorsList.length}):</span>
                <span className="text-[10px] text-neutral-500">انقر التبديل لتفعيل/تعطيل كل صلاحية</span>
              </div>

              {moderatorsList.map((mod) => (
                <div
                  key={mod.id}
                  className="p-3 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-700 transition-all text-right"
                >
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-neutral-800">
                    <div className="flex items-center gap-2">
                      <img src={mod.avatar} alt={mod.name} className="w-8 h-8 rounded-full object-cover border border-cyan-400" />
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          <span>{mod.name}</span>
                          <span className="text-[9px] text-cyan-400 font-mono">@{mod.handle}</span>
                          {mod.role === 'super' && (
                            <span className="text-[8px] bg-amber-500/20 text-amber-300 px-1.5 rounded-xs font-black">
                              مشرف رئيسي ⭐
                            </span>
                          )}
                        </div>
                        <div className="text-[9px] text-neutral-500">تم التعيين {mod.assignedAt}</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveModerator(mod.id)}
                      className="px-2 py-1 rounded-lg bg-red-950/80 hover:bg-red-900 text-red-300 border border-red-800 text-[10px] font-bold cursor-pointer"
                      title="إلغاء صلاحية الإشراف"
                    >
                      إلغاء الإشراف
                    </button>
                  </div>

                  {/* Granular Permission Toggles */}
                  <div className="space-y-1.5 pt-0.5">
                    {[
                      { key: 'canMuteViewers' as const, label: 'كتم وحظر المستخدمين المسيئين', icon: 'fa-user-slash', desc: 'حظر وكتم الحسابات من الدردشة' },
                      { key: 'canPinComments' as const, label: 'تثبيت وإدارة التعليقات الهامة', icon: 'fa-thumbtack', desc: 'تثبيت تعليقات المضيف والداعمين في أعلى الدردشة' },
                      { key: 'canManageGuests' as const, label: 'إدارة وقبول طلبات الضيوف', icon: 'fa-user-check', desc: 'الموافقة على طلبات الصعود للبث' },
                      { key: 'canStartPolls' as const, label: 'بدء استطلاعات الرأي والتصويت', icon: 'fa-square-poll-vertical', desc: 'إنشاء أسئلة تفاعلية للمشاهدين' },
                      { key: 'canFilterWords' as const, label: 'تصفية الكلمات المحظورة والحساسة', icon: 'fa-filter', desc: 'تطبيق فلترة الكلمات الممنوعة تلقائياً' },
                    ].map((perm) => (
                      <div
                        key={perm.key}
                        onClick={() => handleToggleModeratorPermission(mod.id, perm.key)}
                        className="flex items-center justify-between p-1.5 px-2 rounded-xl bg-black/40 hover:bg-black/70 border border-neutral-800/80 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <i className={`fa-solid ${perm.icon} text-cyan-400 text-xs w-4 text-center`} />
                          <div>
                            <div className="text-[11px] font-bold text-white">{perm.label}</div>
                            <div className="text-[9px] text-neutral-500">{perm.desc}</div>
                          </div>
                        </div>

                        <div
                          className={`w-8 h-4 rounded-full flex items-center px-0.5 transition-colors ${
                            mod[perm.key] ? 'bg-cyan-500 justify-end' : 'bg-neutral-800 justify-start'
                          }`}
                        >
                          <span
                            className={`w-3 h-3 rounded-full shadow-sm transition-transform ${
                              mod[perm.key] ? 'bg-black' : 'bg-neutral-500'
                            }`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Save & Close Button */}
            <button
              type="button"
              onClick={() => {
                showToast('تم حفظ وتطبيق كافة صلاحيات المشرفين بنجاح 🛡️');
                setActiveDrawer('none');
              }}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-black text-xs shadow-lg cursor-pointer transition-all active:scale-98"
            >
              حفظ وتأكيد صلاحيات المشرفين
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
