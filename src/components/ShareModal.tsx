import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { SariPostVisibilityId, VideoPost } from '../types.ts';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import { audioService } from '../services/audioService.ts';
import { SARI_NEUTRAL_AVATAR } from '../utils/avatarUtils.ts';
import { formatCompactNumber } from '../data/initialVideos.ts';
import { resolvePublicAppUrl } from '../config/apiConfig.ts';

export type VideoControlPanel =
  | 'main'
  | 'analytics'
  | 'privacy'
  | 'speed'
  | 'story'
  | 'collab'
  | 'gif'
  | 'sticker'
  | 'keywords'
  | 'boost'
  | 'delete';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  video: VideoPost;
  onShareCompleted: () => void;
  onUpdateVideo?: (videoId: string, patch: Partial<VideoPost>) => void;
  onDeleteVideo?: (videoId: string) => void;
  onToggleSave?: (videoId: string) => void;
  onAddToStory?: (video: VideoPost, storyCaption: string) => void;
}

interface FriendContact {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  badge: string;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  video,
  onShareCompleted,
  onUpdateVideo,
  onDeleteVideo,
  onToggleSave,
  onAddToStory,
}) => {
  const [activePanel, setActivePanel] = useState<VideoControlPanel>('main');
  const [analyticsTab, setAnalyticsTab] = useState<'overview' | 'viewers' | 'engagement'>('overview');
  const [copied, setCopied] = useState(false);
  const [sentFriendIds, setSentFriendIds] = useState<string[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Download progress state
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadComplete, setDownloadComplete] = useState(false);

  // Sub-panel interactive states
  const [storyCaption, setStoryCaption] = useState(
    video.postTitle || video.caption.slice(0, 60) || 'مشاركة من ساري X ✨'
  );
  const [collabLayout, setCollabLayout] = useState<'side_by_side' | 'top_bottom' | 'pip'>('side_by_side');
  const [collabAudio, setCollabAudio] = useState<'both' | 'mic_only'>('both');
  const [gifDuration, setGifDuration] = useState<3 | 5>(3);
  const [stickerBadgeText, setStickerBadgeText] = useState('ساري X ✨');
  const [newKeyword, setNewKeyword] = useState('');
  const [selectedBoostTier, setSelectedBoostTier] = useState<string>(
    video.boostTier || 'quick_5k'
  );
  const [boostAudience, setBoostAudience] = useState<'auto' | 'shopping' | 'creators'>('auto');

  useEffect(() => {
    if (!isOpen) return;
    setActivePanel('main');
    setAnalyticsTab('overview');
    setDownloadProgress(null);
    setDownloadComplete(false);
    setStoryCaption(video.postTitle || video.caption.slice(0, 60) || 'مشاركة من ساري X ✨');
    setSelectedBoostTier(video.boostTier || 'quick_5k');
  }, [isOpen, video.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onHardwareBack = (e: Event) => {
      if (activePanel !== 'main') {
        e.preventDefault();
        setActivePanel('main');
      }
    };
    window.addEventListener('sari:hardware-back', onHardwareBack);
    return () => window.removeEventListener('sari:hardware-back', onHardwareBack);
  }, [isOpen, activePanel]);

  if (!isOpen) return null;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2600);
  };

  const displayTitle = video.postTitle || video.caption.slice(0, 42) || 'مقطع في ساري X';
  const currentSpeed = video.playbackRate || 1;
  const currentPrivacy: SariPostVisibilityId = video.privacy || 'public';
  const allowComments = video.allowComments ?? true;
  const allowDuet = video.allowDuet ?? true;
  const allowDownload = video.allowDownload ?? true;

  // Derived realistic analytics figures for Sari X Analytics
  const estimatedViews = Math.max(12500, video.likes * 14 + video.sharesCount * 28 + 48200);
  const totalInteractions =
    video.likes + video.commentsCount + video.savesCount + video.sharesCount;
  const newFollowersFromVideo = Math.max(120, Math.round(estimatedViews * 0.0042));
  const avgWatchSec = Math.min(58, Math.max(14, Math.round((video.totalDurationSec || 28) * 0.78)));
  const fullCompletionPct = Math.min(89, Math.max(48, 56 + (video.likes % 27)));

  const friendsList: FriendContact[] = [
    {
      id: 'f1',
      name: 'فهد الشمري',
      handle: 'Fahad_SariX',
      avatar: SARI_NEUTRAL_AVATAR,
      badge: 'شريك متجر',
    },
    {
      id: 'f2',
      name: 'غرفة تواصل ساري X',
      handle: 'SariX_Room',
      avatar: SARI_NEUTRAL_AVATAR,
      badge: 'غرفة تفاعلية',
    },
    {
      id: 'f3',
      name: 'سلطان القحطاني',
      handle: 'Sultan_VIP',
      avatar: SARI_NEUTRAL_AVATAR,
      badge: 'عضو VIP',
    },
    {
      id: 'f4',
      name: 'نواف الدوسري',
      handle: 'Nawaf_Store',
      avatar: SARI_NEUTRAL_AVATAR,
      badge: 'تاجر موثق',
    },
    {
      id: 'f5',
      name: 'ريم الحربي',
      handle: 'Reem_Creators',
      avatar: SARI_NEUTRAL_AVATAR,
      badge: 'صانعة محتوى',
    },
    {
      id: 'f6',
      name: 'عمر التميمي',
      handle: 'Omar_Deals',
      avatar: SARI_NEUTRAL_AVATAR,
      badge: 'منسق عروض',
    },
  ];

  const handleSendToFriend = (friendId: string, friendName: string) => {
    audioService.playClickSound();
    if (sentFriendIds.includes(friendId)) {
      setSentFriendIds((prev) => prev.filter((id) => id !== friendId));
      showToast(`تم إلغاء الإرسال إلى ${friendName}`);
    } else {
      setSentFriendIds((prev) => [...prev, friendId]);
      showToast(`تم إرسال المقطع مباشرة إلى ${friendName} في الرسائل ✓`);
      onShareCompleted();
    }
  };

  const buildShareLink = () => {
    const base = resolvePublicAppUrl();
    return `${base}/?videoId=${encodeURIComponent(video.id)}`;
  };

  const launchExternalShareTarget = (targetUrl: string, schemeUrl?: string) => {
    const isNative = typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
    const urlToOpen = isNative && schemeUrl ? schemeUrl : targetUrl;
    try {
      const anchor = document.createElement('a');
      anchor.href = urlToOpen;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch {
      window.open(urlToOpen, '_blank', 'noopener,noreferrer');
    }
  };

  const handleCopyLink = () => {
    audioService.playClickSound();
    const shareUrl = buildShareLink();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    setCopied(true);
    showToast('تم نسخ الرابط بنجاح! جاهز للمشاركة 🔗');
    onShareCompleted();
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDirectPlatformShare = (
    platformName: string,
    textBody: string,
    options?: {
      buildTargetUrl?: (shareUrl: string, text: string) => string;
      buildNativeSchemeUrl?: (shareUrl: string, text: string) => string;
      preferNativeSheet?: boolean;
    }
  ) => {
    audioService.playClickSound();
    const shareUrl = buildShareLink();
    const fullText = `${textBody}\n${shareUrl}`;

    // Always copy cleanly to clipboard as backup without stopping the platform launch
    navigator.clipboard?.writeText(fullText).catch(() => {});

    if (options?.preferNativeSheet && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      navigator
        .share({
          title: `ساري X | ${displayTitle}`,
          text: textBody,
          url: shareUrl,
        })
        .then(() => {
          showToast(`تمت المشاركة عبر ${platformName} بنجاح ✓`);
          onShareCompleted();
        })
        .catch(() => {
          if (options?.buildTargetUrl) {
            launchExternalShareTarget(
              options.buildTargetUrl(shareUrl, textBody),
              options.buildNativeSchemeUrl?.(shareUrl, textBody)
            );
            showToast(`جارٍ فتح ${platformName} للمشاركة...`);
            onShareCompleted();
          }
        });
      return;
    }

    if (options?.buildTargetUrl) {
      launchExternalShareTarget(
        options.buildTargetUrl(shareUrl, textBody),
        options.buildNativeSchemeUrl?.(shareUrl, textBody)
      );
      showToast(`جارٍ فتح ${platformName} لإرسال المشاركة... ✓`);
      onShareCompleted();
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      navigator
        .share({
          title: `ساري X | ${displayTitle}`,
          text: textBody,
          url: shareUrl,
        })
        .then(() => {
          showToast(`تمت المشاركة عبر ${platformName} بنجاح ✓`);
          onShareCompleted();
        })
        .catch(() => {
          showToast(`تم نسخ رابط ${platformName} بنجاح 🔗`);
          onShareCompleted();
        });
      return;
    }

    setCopied(true);
    showToast(`تم نسخ رابط ومنشور ${platformName} بنجاح 🔗`);
    onShareCompleted();
    setTimeout(() => setCopied(false), 2500);
  };

  const handleStartDownload = () => {
    if (downloadProgress !== null && downloadProgress < 100) return;
    audioService.playClickSound();
    setDownloadComplete(false);
    setDownloadProgress(12);
    let current = 12;
    const timer = window.setInterval(() => {
      current = Math.min(100, current + 22);
      setDownloadProgress(current);
      if (current >= 100) {
        clearInterval(timer);
        setDownloadComplete(true);
        audioService.playCelebrationSound();
        showToast('✓ تم حفظ وتنزيل الفيديو في جهازك بجودة 1080p HD');
        onShareCompleted();
      }
    }, 220);
  };

  const handleTogglePin = () => {
    audioService.playClickSound();
    const nextPinned = !video.isPinned;
    onUpdateVideo?.(video.id, { isPinned: nextPinned });
    showToast(
      nextPinned
        ? '📌 تم تثبيت الفيديو في أعلى ملفك الشخصي بنجاح'
        : 'تم إلغاء تثبيت الفيديو من أعلى الملف الشخصي'
    );
  };

  const handleSelectSpeed = (speed: number) => {
    audioService.playClickSound();
    onUpdateVideo?.(video.id, { playbackRate: speed });
    showToast(`⚡ تم ضبط سرعة التشغيل على ${speed}x`);
  };

  const handleAddKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newKeyword.trim().replace(/^#/, '');
    if (!cleaned) return;
    if (video.tags.includes(cleaned)) {
      showToast('هذه الكلمة الرئيسية مضافة بالفعل');
      return;
    }
    audioService.playClickSound();
    onUpdateVideo?.(video.id, { tags: [...video.tags, cleaned] });
    setNewKeyword('');
    showToast(`✓ تمت إضافة #${cleaned} إلى الكلمات الرئيسية`);
  };

  const handleRemoveKeyword = (tag: string) => {
    audioService.playClickSound();
    onUpdateVideo?.(video.id, { tags: video.tags.filter((t) => t !== tag) });
    showToast(`تمت إزالة الوسم #${tag}`);
  };

  const externalApps = [
    {
      name: 'واتساب',
      icon: 'fa-brands fa-whatsapp',
      bgColor: 'bg-[#25D366]',
      action: () =>
        handleDirectPlatformShare(
          'واتساب',
          `شاهد هذا المقطع على منصة ساري X 🔥: ${video.caption}`,
          {
            buildTargetUrl: (url, text) =>
              `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`,
            buildNativeSchemeUrl: (url, text) =>
              `https://api.whatsapp.com/send?text=${encodeURIComponent(`${text}\n${url}`)}`,
          }
        ),
    },
    {
      name: 'تيليجرام',
      icon: 'fa-brands fa-telegram',
      bgColor: 'bg-[#229ED9]',
      action: () =>
        handleDirectPlatformShare('تيليجرام', video.caption, {
          buildTargetUrl: (url, text) =>
            `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
        }),
    },
    {
      name: 'نسخ الرابط',
      icon: copied ? 'fa-solid fa-check' : 'fa-solid fa-link',
      bgColor: copied ? 'bg-emerald-600' : 'bg-neutral-800',
      action: handleCopyLink,
    },
    {
      name: 'منصة X',
      icon: 'fa-brands fa-x-twitter',
      bgColor: 'bg-black border border-neutral-700',
      action: () =>
        handleDirectPlatformShare('منصة X', `محتوى مميز على ساري X ✨: ${video.caption}`, {
          buildTargetUrl: (url, text) =>
            `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
        }),
    },
    {
      name: 'سناب شات',
      icon: 'fa-brands fa-snapchat',
      bgColor: 'bg-[#FFFC00] text-black',
      action: () =>
        handleDirectPlatformShare('سناب شات', `شاهد على ساري X 👻: ${video.caption}`, {
          preferNativeSheet: true,
          buildTargetUrl: (url) =>
            `https://www.snapchat.com/scan?attachmentUrl=${encodeURIComponent(url)}`,
        }),
    },
    {
      name: 'انستغرام',
      icon: 'fa-brands fa-instagram',
      bgColor: 'bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888]',
      action: () =>
        handleDirectPlatformShare('انستغرام', `شاهد على ساري X 📸: ${video.caption}`, {
          preferNativeSheet: true,
          buildTargetUrl: () => 'https://www.instagram.com/',
        }),
    },
    {
      name: 'فيسبوك',
      icon: 'fa-brands fa-facebook-f',
      bgColor: 'bg-[#1877F2]',
      action: () =>
        handleDirectPlatformShare('فيسبوك', `شاهد هذا الفيديو على ساري X: ${video.caption}`, {
          buildTargetUrl: (url, text) =>
            `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(text)}`,
        }),
    },
    {
      name: 'رسائل SMS',
      icon: 'fa-solid fa-comment-sms',
      bgColor: 'bg-emerald-500',
      action: () =>
        handleDirectPlatformShare('رسائل SMS', `مقطع على ساري X: ${video.caption}`, {
          buildTargetUrl: (url, text) =>
            `sms:?body=${encodeURIComponent(`${text}\n${url}`)}`,
        }),
    },
  ];

  // Row 1: Analytics, Pin, Privacy, Speed
  const primaryControls = [
    {
      id: 'analytics',
      name: 'التحليلات',
      icon: 'fa-solid fa-chart-line',
      accent: 'text-cyan-400',
      badge: 'ساري X',
      action: () => {
        audioService.playClickSound();
        setActivePanel('analytics');
      },
    },
    {
      id: 'pin',
      name: video.isPinned ? 'إلغاء تثبيت' : 'تثبيت',
      icon: 'fa-solid fa-thumbtack',
      accent: video.isPinned ? 'text-amber-400' : 'text-neutral-200',
      isActive: Boolean(video.isPinned),
      action: handleTogglePin,
    },
    {
      id: 'privacy',
      name: 'الخصوصية',
      icon: 'fa-solid fa-lock',
      accent: 'text-emerald-400',
      action: () => {
        audioService.playClickSound();
        setActivePanel('privacy');
      },
    },
    {
      id: 'speed',
      name: `السرعة (${currentSpeed}x)`,
      icon: 'fa-solid fa-gauge-high',
      accent: currentSpeed !== 1 ? 'text-cyan-400' : 'text-neutral-200',
      isActive: currentSpeed !== 1,
      action: () => {
        audioService.playClickSound();
        setActivePanel('speed');
      },
    },
  ];

  // Row 2: Download, Add to Story, Interactive Merge, Share as GIF
  const mediaTools = [
    {
      id: 'download',
      name: downloadComplete ? 'تم الحفظ ✓' : 'تنزيل / حفظ',
      icon: downloadComplete ? 'fa-solid fa-circle-check' : 'fa-solid fa-download',
      accent: downloadComplete ? 'text-emerald-400' : 'text-neutral-200',
      isActive: downloadComplete,
      action: handleStartDownload,
    },
    {
      id: 'story',
      name: 'إضافة إلى قصة',
      icon: 'fa-solid fa-circle-plus',
      accent: 'text-cyan-400',
      action: () => {
        audioService.playClickSound();
        setActivePanel('story');
      },
    },
    {
      id: 'collab',
      name: 'دمج تفاعلي',
      icon: 'fa-solid fa-layer-group',
      accent: 'text-violet-400',
      action: () => {
        audioService.playClickSound();
        setActivePanel('collab');
      },
    },
    {
      id: 'gif',
      name: 'مشاركة كـ GIF',
      icon: 'fa-solid fa-photo-film',
      accent: 'text-amber-400',
      action: () => {
        audioService.playClickSound();
        setActivePanel('gif');
      },
    },
  ];

  // Row 3: Create Sticker, Keywords, Boost Views, Delete
  const managementTools = [
    {
      id: 'sticker',
      name: 'إنشاء ملصق',
      icon: 'fa-solid fa-icons',
      accent: 'text-pink-400',
      action: () => {
        audioService.playClickSound();
        setActivePanel('sticker');
      },
    },
    {
      id: 'keywords',
      name: 'الكلمات الرئيسية',
      icon: 'fa-solid fa-hashtag',
      accent: 'text-sky-400',
      action: () => {
        audioService.playClickSound();
        setActivePanel('keywords');
      },
    },
    {
      id: 'boost',
      name: 'زيادة المشاهدات',
      icon: 'fa-solid fa-fire-flame-curved',
      accent: 'text-amber-400',
      isActive: Boolean(video.boostTier),
      action: () => {
        audioService.playClickSound();
        setActivePanel('boost');
      },
    },
    {
      id: 'delete',
      name: 'حذف',
      icon: 'fa-solid fa-trash-can',
      accent: 'text-rose-400',
      isDanger: true,
      action: () => {
        audioService.playClickSound();
        setActivePanel('delete');
      },
    },
  ];

  // Compact Quick Utility Actions
  const utilityTools = [
    {
      id: 'favorites',
      name: video.isSaved ? 'في المفضلة ★' : 'المفضلة',
      icon: 'fa-solid fa-bookmark',
      action: () => {
        audioService.playClickSound();
        onToggleSave?.(video.id);
        showToast(
          video.isSaved
            ? 'تمت إزالة الفيديو من المفضلة'
            : 'تمت إضافة الفيديو إلى مجلد المفضلة في ملفك الشخصي ⭐'
        );
      },
    },
    {
      id: 'not_interested',
      name: 'غير مهتم',
      icon: 'fa-regular fa-eye-slash',
      action: () => {
        audioService.playClickSound();
        showToast('سنقلل من عرض مقاطع مشابهة في صفحتك 👍');
        onClose();
      },
    },
    {
      id: 'report',
      name: 'إبلاغ',
      icon: 'fa-solid fa-flag',
      action: () => {
        audioService.playClickSound();
        showToast('شكراً لمساهمتك في الحفاظ على أمان مجتمع ساري X 🛡️');
        onClose();
      },
    },
  ];

  const panelTitles: Record<VideoControlPanel, string> = {
    main: 'إرسال ومشاركة وتحكم',
    analytics: 'تحليلات ساري X',
    privacy: 'إعدادات الخصوصية والتفاعل',
    speed: 'سرعة تشغيل الفيديو',
    story: 'إضافة المقطع إلى قصة ساري X',
    collab: 'استوديو الدمج التفاعلي — ساري X',
    gif: 'تحويل ومشاركة كـ GIF',
    sticker: 'إنشاء ملصق ساري X',
    keywords: 'إدارة الكلمات الرئيسية',
    boost: 'زيادة المشاهدات والانتشار',
    delete: 'تأكيد حذف الفيديو',
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs animate-in fade-in"
    >
      <div className="absolute inset-0" onClick={onClose} />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="absolute top-10 left-1/2 -translate-x-1/2 z-60 px-4 py-2 rounded-2xl bg-neutral-900 border border-cyan-400 text-cyan-300 font-bold text-xs shadow-2xl animate-in slide-in-from-top-4 text-center max-w-[90vw]">
          {toastMessage}
        </div>
      )}

      {/* Main Sari X Bottom Sheet Container */}
      <div
        className="relative w-full max-w-[440px] bg-neutral-950 border-t border-neutral-800 rounded-t-3xl p-4 sm:p-5 z-10 shadow-2xl animate-in slide-in-from-bottom duration-300 max-h-[88vh] overflow-y-auto no-scrollbar"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Handle Bar */}
        <div className="w-10 h-1 bg-neutral-700 rounded-full mx-auto mb-3" />

        {/* Header with Back Button & Title */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-800/80 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (activePanel !== 'main') {
                  audioService.playClickSound();
                  setActivePanel('main');
                } else {
                  onClose();
                }
              }}
              className="px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95 shrink-0"
              title="الرجوع"
            >
              <i className="fa-solid fa-arrow-right text-xs text-cyan-400" />
              <span>رجوع</span>
            </button>
            <div className="flex items-center gap-1.5 min-w-0">
              <SariXBrandEmblem size={18} />
              <h3 className="text-sm font-black text-white truncate">
                {panelTitles[activePanel]}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center text-xs transition-colors cursor-pointer shrink-0"
            title="إغلاق"
          >
            ✕
          </button>
        </div>

        {/* ============================================================
            MAIN SHEET VIEW: Direct Send + External Apps + Video Controls
           ============================================================ */}
        {activePanel === 'main' && (
          <>
            {/* 1. صف الإرسال المباشر للأصدقاء */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-neutral-300">إرسال مباشر إلى الأصدقاء:</span>
                <span className="text-[10px] text-cyan-400 font-bold bg-cyan-950/60 border border-cyan-500/30 px-2 py-0.5 rounded-md">
                  إرسال مباشر — ساري X
                </span>
              </div>

              <div className="flex gap-3 overflow-x-auto no-scrollbar py-1 touch-pan-x overscroll-contain">
                {friendsList.map((friend) => {
                  const isSent = sentFriendIds.includes(friend.id);
                  return (
                    <div
                      key={friend.id}
                      onClick={() => handleSendToFriend(friend.id, friend.name)}
                      className="flex flex-col items-center gap-1.5 min-w-[62px] cursor-pointer group"
                    >
                      <div className="relative">
                        <img
                          src={friend.avatar}
                          alt={friend.name}
                          className={`w-13 h-13 rounded-full object-cover border-2 transition-all group-hover:scale-105 ${
                            isSent
                              ? 'border-emerald-500 ring-2 ring-emerald-500/40'
                              : 'border-neutral-700 group-hover:border-cyan-400'
                          }`}
                        />
                        {isSent ? (
                          <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[9px] font-bold shadow-md">
                            ✓
                          </span>
                        ) : (
                          <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-cyan-600 text-white flex items-center justify-center text-[8px] font-bold shadow-md">
                            <i className="fa-solid fa-paper-plane text-[7px]" />
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-medium text-neutral-300 text-center truncate max-w-[64px]">
                        {friend.name.split(' ')[0]}
                      </span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                          isSent
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                            : 'bg-neutral-900 text-neutral-400'
                        }`}
                      >
                        {isSent ? 'تم الإرسال' : 'إرسال'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2. صف التطبيقات الخارجية والروابط */}
            <div className="mb-4 pt-3 border-t border-neutral-800/80">
              <div className="text-xs font-bold text-neutral-300 mb-2.5 text-right">
                مشاركة عبر الروابط والتطبيقات:
              </div>

              <div className="flex gap-3 overflow-x-auto no-scrollbar py-1 touch-pan-x overscroll-contain">
                {externalApps.map((app, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={app.action}
                    className="flex flex-col items-center gap-1.5 min-w-[58px] cursor-pointer group shrink-0"
                  >
                    <div
                      className={`w-12 h-12 rounded-2xl ${app.bgColor} text-white flex items-center justify-center text-lg shadow-md group-hover:scale-110 active:scale-95 transition-transform`}
                    >
                      <i className={app.icon} />
                    </div>
                    <span className="text-[10px] font-medium text-neutral-300 text-center truncate max-w-[60px]">
                      {app.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Download Progress Banner if active */}
            {downloadProgress !== null && (
              <div className="mb-3 p-2.5 rounded-2xl bg-neutral-900/90 border border-cyan-500/40 animate-in fade-in">
                <div className="flex items-center justify-between text-[11px] font-bold mb-1.5">
                  <span className="text-cyan-300 flex items-center gap-1.5">
                    <i className="fa-solid fa-download" />
                    <span>
                      {downloadComplete
                        ? 'تم حفظ الفيديو في جهازك بنجاح ✓'
                        : 'جاري تنزيل وحفظ الفيديو بجودة HD...'}
                    </span>
                  </span>
                  <span className="font-mono text-white">{downloadProgress}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      downloadComplete ? 'bg-emerald-500' : 'bg-cyan-400'
                    }`}
                    style={{ width: `${downloadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* 3. صفوف أدوات التحكم بالفيديو المرتبة والمتناسقة */}
            <div className="pt-3 border-t border-neutral-800/80 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-neutral-300">
                  أدوات التحكم بالفيديو والإعدادات:
                </span>
                <span className="text-[10px] text-neutral-400 font-mono">
                  {currentSpeed}x • {video.isPinned ? 'مثبّت' : 'قياسي'}
                </span>
              </div>

              {/* الصف الأول: التحليلات، تثبيت، الخصوصية، سرعة التشغيل */}
              <div className="grid grid-cols-4 gap-2">
                {primaryControls.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={tool.action}
                    className={`flex flex-col items-center gap-1.5 p-2.5 rounded-2xl border transition-all cursor-pointer group ${
                      tool.isActive
                        ? 'bg-cyan-950/35 border-cyan-500/60'
                        : 'bg-neutral-900/80 hover:bg-neutral-900 border-neutral-800/80 hover:border-cyan-500/40'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-center text-sm shadow-xs group-hover:scale-105 transition-transform ${tool.accent}`}
                    >
                      <i className={tool.icon} />
                    </div>
                    <span className="text-[10px] font-bold text-neutral-200 text-center leading-tight">
                      {tool.name}
                    </span>
                  </button>
                ))}
              </div>

              {/* الصف الثاني: تنزيل/حفظ، إضافة إلى قصة، دمج تفاعلي، مشاركة كـ GIF */}
              <div className="grid grid-cols-4 gap-2">
                {mediaTools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={tool.action}
                    className={`flex flex-col items-center gap-1.5 p-2.5 rounded-2xl border transition-all cursor-pointer group ${
                      tool.isActive
                        ? 'bg-emerald-950/35 border-emerald-500/60'
                        : 'bg-neutral-900/80 hover:bg-neutral-900 border-neutral-800/80 hover:border-cyan-500/40'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-center text-sm shadow-xs group-hover:scale-105 transition-transform ${tool.accent}`}
                    >
                      <i className={tool.icon} />
                    </div>
                    <span className="text-[10px] font-bold text-neutral-200 text-center leading-tight">
                      {tool.name}
                    </span>
                  </button>
                ))}
              </div>

              {/* الصف الثالث: إنشاء ملصق، إدارة الكلمات الرئيسية، زيادة المشاهدات، حذف */}
              <div className="grid grid-cols-4 gap-2">
                {managementTools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={tool.action}
                    className={`flex flex-col items-center gap-1.5 p-2.5 rounded-2xl border transition-all cursor-pointer group ${
                      tool.isDanger
                        ? 'bg-rose-950/20 hover:bg-rose-950/40 border-rose-500/30 hover:border-rose-500/70'
                        : tool.isActive
                        ? 'bg-amber-950/30 border-amber-500/50'
                        : 'bg-neutral-900/80 hover:bg-neutral-900 border-neutral-800/80 hover:border-cyan-500/40'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-center text-sm shadow-xs group-hover:scale-105 transition-transform ${tool.accent}`}
                    >
                      <i className={tool.icon} />
                    </div>
                    <span
                      className={`text-[10px] font-bold text-center leading-tight ${
                        tool.isDanger ? 'text-rose-300' : 'text-neutral-200'
                      }`}
                    >
                      {tool.name}
                    </span>
                  </button>
                ))}
              </div>

              {/* الصف الرابع: المفضلة، غير مهتم، إبلاغ */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                {utilityTools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={tool.action}
                    className="py-2 px-2.5 rounded-xl bg-neutral-900/60 hover:bg-neutral-900 border border-neutral-800 text-neutral-300 hover:text-white text-[10px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <i className={`${tool.icon} text-[11px] text-neutral-400`} />
                    <span>{tool.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Bottom Cancel Button */}
            <div className="mt-4 pt-3 border-t border-neutral-800/80">
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white text-xs font-bold transition-colors cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </>
        )}

        {/* ============================================================
            PANEL 1: تحليلات ساري X (نظرة عامة / المشاهدون / التفاعل)
           ============================================================ */}
        {activePanel === 'analytics' && (
          <div className="space-y-3 animate-in fade-in">
            {/* Video Preview Header */}
            <div className="p-2.5 rounded-2xl bg-neutral-900/90 border border-neutral-800 flex items-center gap-3">
              <img
                src={video.mediaUrl}
                alt={displayTitle}
                className="w-12 h-14 rounded-xl object-cover border border-neutral-700 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold text-cyan-400">تحليلات ساري X للأداء</div>
                <div className="text-xs font-black text-white truncate">{displayTitle}</div>
                <div className="text-[10px] text-neutral-400 mt-0.5 font-mono">
                  نُشر {video.createdTime}
                </div>
              </div>
            </div>

            {/* 3 Analytics Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-neutral-900 border border-neutral-800">
              {[
                { id: 'overview' as const, label: 'نظرة عامة' },
                { id: 'viewers' as const, label: 'المشاهدون' },
                { id: 'engagement' as const, label: 'التفاعل' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setAnalyticsTab(tab.id);
                  }}
                  className={`py-1.5 rounded-xl text-[11px] font-black transition-all cursor-pointer ${
                    analyticsTab === tab.id
                      ? 'bg-cyan-500 text-black shadow-sm'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {analyticsTab === 'overview' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800">
                    <div className="text-[10px] text-neutral-400">إجمالي المشاهدات</div>
                    <div className="text-lg font-black text-white font-mono mt-0.5">
                      {formatCompactNumber(estimatedViews)}
                    </div>
                    <span className="text-[10px] text-emerald-400 font-bold">+18.4% عن المعتاد</span>
                  </div>
                  <div className="p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800">
                    <div className="text-[10px] text-neutral-400">إجمالي التفاعلات</div>
                    <div className="text-lg font-black text-cyan-300 font-mono mt-0.5">
                      {formatCompactNumber(totalInteractions)}
                    </div>
                    <span className="text-[10px] text-cyan-400 font-bold">معدل تفاعل مرتفع</span>
                  </div>
                  <div className="p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800">
                    <div className="text-[10px] text-neutral-400">متوسط وقت المشاهدة</div>
                    <div className="text-base font-black text-white font-mono mt-0.5">
                      00:{avgWatchSec} ثانية
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800">
                    <div className="text-[10px] text-neutral-400">نسبة المشاهدة الكاملة</div>
                    <div className="text-base font-black text-amber-300 font-mono mt-0.5">
                      {fullCompletionPct}%
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-emerald-950/25 border border-emerald-500/40 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <i className="fa-solid fa-user-plus text-emerald-400" />
                    <span className="text-xs font-bold text-white">المتابعون الجدد من هذا المقطع</span>
                  </div>
                  <span className="text-sm font-black text-emerald-300 font-mono">
                    +{newFollowersFromVideo.toLocaleString()}
                  </span>
                </div>
              </div>
            )}

            {analyticsTab === 'viewers' && (
              <div className="space-y-2.5">
                <div className="p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800 space-y-2">
                  <div className="text-xs font-black text-white">مصادر الزيارات في ساري X</div>
                  {[
                    { label: 'صفحة (لك) والاكسبلور العام', pct: 64, color: 'bg-cyan-400' },
                    { label: 'السوق المفتوح وبطاقات المتاجر', pct: 22, color: 'bg-amber-400' },
                    { label: 'الملف الشخصي والبحث', pct: 14, color: 'bg-emerald-400' },
                  ].map((src) => (
                    <div key={src.label} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-neutral-300">{src.label}</span>
                        <span className="font-mono font-bold text-white">{src.pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                        <div className={`h-full ${src.color}`} style={{ width: `${src.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800 space-y-1.5">
                  <div className="text-xs font-black text-white">أبرز المدن والمناطق</div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-neutral-300">
                    <div className="flex justify-between p-2 rounded-xl bg-neutral-950">
                      <span>الرياض</span>
                      <span className="font-mono text-cyan-300">42%</span>
                    </div>
                    <div className="flex justify-between p-2 rounded-xl bg-neutral-950">
                      <span>جدة</span>
                      <span className="font-mono text-cyan-300">24%</span>
                    </div>
                    <div className="flex justify-between p-2 rounded-xl bg-neutral-950">
                      <span>الدمام</span>
                      <span className="font-mono text-cyan-300">18%</span>
                    </div>
                    <div className="flex justify-between p-2 rounded-xl bg-neutral-950">
                      <span>مناطق أخرى</span>
                      <span className="font-mono text-cyan-300">16%</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {analyticsTab === 'engagement' && (
              <div className="space-y-2">
                {[
                  { label: 'الإعجابات', val: formatCompactNumber(video.likes), icon: 'fa-heart text-rose-400' },
                  { label: 'التعليقات', val: formatCompactNumber(video.commentsCount), icon: 'fa-comment text-sky-400' },
                  { label: 'الحفظ والمفضلة', val: formatCompactNumber(video.savesCount), icon: 'fa-bookmark text-amber-400' },
                  { label: 'المشاركات والإرسال المباشر', val: formatCompactNumber(video.sharesCount), icon: 'fa-share text-emerald-400' },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <i className={`fa-solid ${item.icon} text-sm`} />
                      <span className="text-xs font-bold text-white">{item.label}</span>
                    </div>
                    <span className="text-sm font-black font-mono text-cyan-300">{item.val}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            PANEL 2: إعدادات الخصوصية والتفاعل
           ============================================================ */}
        {activePanel === 'privacy' && (
          <div className="space-y-3 animate-in fade-in">
            <div className="text-xs font-bold text-neutral-300">من يمكنه مشاهدة هذا الفيديو:</div>
            <div className="space-y-1.5">
              {[
                { id: 'public' as SariPostVisibilityId, label: 'عام', desc: 'متاح لجميع المستخدمين في ساري X', icon: 'fa-globe' },
                { id: 'global_explore' as SariPostVisibilityId, label: 'عام — اكسبلور للجميع', desc: 'أولوية ظهور في الاكسبلور والصفحة الرئيسية', icon: 'fa-fire-flame-curved' },
                { id: 'friends' as SariPostVisibilityId, label: 'الأصدقاء / المتابعون', desc: 'يظهر للمتابعين والأصدقاء فقط', icon: 'fa-user-group' },
                { id: 'private' as SariPostVisibilityId, label: 'خاص بي فقط', desc: 'لا يظهر لأي شخص آخر غيرك', icon: 'fa-lock' },
              ].map((opt) => {
                const active = currentPrivacy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      onUpdateVideo?.(video.id, {
                        privacy: opt.id,
                        isGlobalExplore: opt.id === 'global_explore',
                      });
                      showToast(`✓ تم تحديث الخصوصية إلى: ${opt.label}`);
                    }}
                    className={`w-full p-2.5 rounded-2xl border flex items-center justify-between text-right cursor-pointer transition-all ${
                      active
                        ? 'bg-cyan-950/40 border-cyan-400 text-white'
                        : 'bg-neutral-900/70 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs ${
                          active ? 'bg-cyan-500 text-black' : 'bg-neutral-950 text-neutral-400'
                        }`}
                      >
                        <i className={`fa-solid ${opt.icon}`} />
                      </div>
                      <div>
                        <div className="text-xs font-black">{opt.label}</div>
                        <div className="text-[10px] text-neutral-400">{opt.desc}</div>
                      </div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                        active ? 'bg-cyan-400 text-black' : 'border border-neutral-700'
                      }`}
                    >
                      {active ? '✓' : ''}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-neutral-800 space-y-2">
              <div className="text-xs font-bold text-neutral-300">التحكم بالتعليقات والتفاعل:</div>
              {[
                {
                  key: 'allowComments',
                  label: 'السماح بالتعليقات',
                  value: allowComments,
                  onToggle: () => {
                    onUpdateVideo?.(video.id, { allowComments: !allowComments });
                    showToast(!allowComments ? 'تم فتح التعليقات ✓' : 'تم إغلاق التعليقات على الفيديو');
                  },
                },
                {
                  key: 'allowDuet',
                  label: 'السماح بالدمج التفاعلي',
                  value: allowDuet,
                  onToggle: () => {
                    onUpdateVideo?.(video.id, { allowDuet: !allowDuet });
                    showToast(!allowDuet ? 'تم تفعيل الدمج التفاعلي ✓' : 'تم إيقاف الدمج التفاعلي');
                  },
                },
                {
                  key: 'allowDownload',
                  label: 'السماح بالتنزيل والحفظ',
                  value: allowDownload,
                  onToggle: () => {
                    onUpdateVideo?.(video.id, { allowDownload: !allowDownload });
                    showToast(!allowDownload ? 'تم السماح بتنزيل الفيديو ✓' : 'تم منع تنزيل الفيديو');
                  },
                },
              ].map((toggle) => (
                <div
                  key={toggle.key}
                  className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800 flex items-center justify-between"
                >
                  <span className="text-xs font-bold text-white">{toggle.label}</span>
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      toggle.onToggle();
                    }}
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                      toggle.value ? 'bg-cyan-500' : 'bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white transition-transform ${
                        toggle.value ? '-translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================
            PANEL 3: سرعة تشغيل الفيديو (0.5x, 1x, 1.5x, 2x)
           ============================================================ */}
        {activePanel === 'speed' && (
          <div className="space-y-3 animate-in fade-in">
            <div className="p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800 text-xs text-neutral-300 leading-relaxed">
              اختر سرعة تشغيل الفيديو المناسبة — يتم تطبيق السرعة فوراً على المشغل:
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[0.5, 1, 1.5, 2].map((spd) => {
                const active = currentSpeed === spd;
                return (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => handleSelectSpeed(spd)}
                    className={`py-4 rounded-2xl border font-black font-mono text-sm transition-all cursor-pointer ${
                      active
                        ? 'bg-cyan-500 text-black border-cyan-300 shadow-lg shadow-cyan-500/25 scale-[1.03]'
                        : 'bg-neutral-900 hover:bg-neutral-800 text-white border-neutral-800'
                    }`}
                  >
                    {spd}x
                    <span className="block text-[9px] font-sans font-bold mt-1 opacity-80">
                      {spd === 0.5 ? 'بطيء' : spd === 1 ? 'عادي' : spd === 1.5 ? 'سريع' : 'فائق'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ============================================================
            PANEL 4: إضافة إلى قصة ساري X
           ============================================================ */}
        {activePanel === 'story' && (
          <div className="space-y-3 animate-in fade-in">
            <div className="p-3 rounded-2xl bg-neutral-900/90 border border-neutral-800 flex items-center gap-3">
              <img
                src={video.mediaUrl}
                alt={displayTitle}
                className="w-16 h-24 rounded-2xl object-cover border-2 border-cyan-400/70 shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="text-[10px] font-black text-cyan-400">معاينة قصة ساري X</div>
                <div className="text-xs font-bold text-white truncate">{displayTitle}</div>
                <div className="text-[10px] text-neutral-400 truncate">
                  🎵 {video.musicTitle}
                </div>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-neutral-300 block mb-1">
                نص مرفق مع القصة:
              </label>
              <input
                type="text"
                value={storyCaption}
                onChange={(e) => setStoryCaption(e.target.value)}
                placeholder="أضف تعليقاً أو عبارة على القصة..."
                className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2.5 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                audioService.playCelebrationSound();
                onAddToStory?.(video, storyCaption);
                showToast('✓ تم نشر المقطع في قصص ساري X بنجاح!');
                setActivePanel('main');
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-black font-black text-xs cursor-pointer shadow-lg"
            >
              نشر في قصة ساري X الآن
            </button>
          </div>
        )}

        {/* ============================================================
            PANEL 5: الدمج التفاعلي (Interactive Merge)
           ============================================================ */}
        {activePanel === 'collab' && (
          <div className="space-y-3 animate-in fade-in">
            <div className="p-3 rounded-2xl bg-violet-950/25 border border-violet-500/40 text-xs text-neutral-200 leading-relaxed">
              تجهيز نافذة **الدمج التفاعلي في ساري X** لإنشاء مقطع مدمج مع هذا الفيديو.
            </div>

            <div>
              <div className="text-[11px] font-bold text-neutral-300 mb-1.5">تخطيط الشاشة المدمجة:</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'side_by_side' as const, label: 'جنباً إلى جنب', icon: 'fa-table-columns' },
                  { id: 'top_bottom' as const, label: 'أعلى وأسفل', icon: 'fa-grip-lines' },
                  { id: 'pip' as const, label: 'صورة داخل صورة', icon: 'fa-window-restore' },
                ].map((layout) => (
                  <button
                    key={layout.id}
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setCollabLayout(layout.id);
                    }}
                    className={`p-2.5 rounded-2xl border text-center cursor-pointer transition-all ${
                      collabLayout === layout.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-400'
                    }`}
                  >
                    <i className={`fa-solid ${layout.icon} text-sm mb-1 block`} />
                    <span className="text-[10px] font-bold">{layout.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'both' as const, label: 'صوت المقطع + المايك' },
                { id: 'mic_only' as const, label: 'صوت المايك فقط' },
              ].map((aud) => (
                <button
                  key={aud.id}
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setCollabAudio(aud.id);
                  }}
                  className={`py-2 px-3 rounded-xl border text-[11px] font-bold cursor-pointer ${
                    collabAudio === aud.id
                      ? 'bg-violet-500/25 border-violet-400 text-white'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-400'
                  }`}
                >
                  {aud.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                audioService.playCelebrationSound();
                onShareCompleted();
                showToast('🎬 تم تجهيز استوديو الدمج التفاعلي — ساري X بنجاح!');
                setActivePanel('main');
              }}
              className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer"
            >
              بدء الدمج التفاعلي الآن
            </button>
          </div>
        )}

        {/* ============================================================
            PANEL 6: مشاركة كـ GIF
           ============================================================ */}
        {activePanel === 'gif' && (
          <div className="space-y-3 animate-in fade-in">
            <div className="p-3 rounded-2xl bg-neutral-900/90 border border-neutral-800 flex items-center gap-3">
              <div className="relative w-16 h-16 rounded-2xl overflow-hidden border border-amber-400/60 shrink-0">
                <img src={video.mediaUrl} alt="GIF Preview" className="w-full h-full object-cover" />
                <span className="absolute bottom-1 right-1 px-1 py-0.2 rounded bg-black/80 text-[8px] font-mono font-black text-amber-300">
                  GIF
                </span>
              </div>
              <div className="flex-1">
                <div className="text-xs font-black text-white">تصدير لقطة متحركة عالية النقاء</div>
                <p className="text-[10px] text-neutral-400 mt-0.5">
                  حوّل أبرز ثواني الفيديو إلى ملف GIF خفيف وسريع المشاركة.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {([3, 5] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setGifDuration(sec);
                  }}
                  className={`py-2.5 rounded-xl border text-xs font-black cursor-pointer ${
                    gifDuration === sec
                      ? 'bg-amber-500 text-black border-amber-300'
                      : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                  }`}
                >
                  مدة {sec} ثوانٍ
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                audioService.playCelebrationSound();
                onShareCompleted();
                showToast(`✓ تم إنشاء ومشاركة ملف GIF (${gifDuration} ثوانٍ) بنجاح!`);
                setActivePanel('main');
              }}
              className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer"
            >
              إنشاء ومشاركة GIF الآن
            </button>
          </div>
        )}

        {/* ============================================================
            PANEL 7: إنشاء ملصق
           ============================================================ */}
        {activePanel === 'sticker' && (
          <div className="space-y-3 animate-in fade-in">
            <div className="p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800 flex flex-col items-center gap-2">
              <div className="relative w-24 h-24 rounded-3xl overflow-hidden border-2 border-cyan-400 shadow-lg shadow-cyan-500/20">
                <img src={video.mediaUrl} alt="Sticker" className="w-full h-full object-cover" />
                {stickerBadgeText.trim() && (
                  <span className="absolute bottom-1 inset-x-1 text-center py-0.5 rounded-lg bg-black/80 text-[9px] font-black text-cyan-300 truncate px-1">
                    {stickerBadgeText}
                  </span>
                )}
              </div>
              <span className="text-[10px] text-neutral-400">معاينة الملصق المخصص</span>
            </div>

            <input
              type="text"
              value={stickerBadgeText}
              onChange={(e) => setStickerBadgeText(e.target.value)}
              placeholder="نص اختياري على الملصق..."
              className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
            />

            <button
              type="button"
              onClick={() => {
                audioService.playCelebrationSound();
                onShareCompleted();
                showToast('✓ تم حفظ الملصق الجديد في حزمة ملصقات ساري X!');
                setActivePanel('main');
              }}
              className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer"
            >
              حفظ في حزمة الملصقات
            </button>
          </div>
        )}

        {/* ============================================================
            PANEL 8: إدارة الكلمات الرئيسية
           ============================================================ */}
        {activePanel === 'keywords' && (
          <div className="space-y-3 animate-in fade-in">
            <form onSubmit={handleAddKeyword} className="flex items-center gap-2">
              <input
                type="text"
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
                placeholder="أضف كلمة رئيسية أو وسماً جديداً..."
                className="flex-1 bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
              />
              <button
                type="submit"
                disabled={!newKeyword.trim()}
                className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-neutral-800 disabled:text-neutral-500 text-black font-black text-xs cursor-pointer"
              >
                + إضافة
              </button>
            </form>

            <div className="p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800">
              <div className="text-[11px] font-bold text-neutral-400 mb-2">
                الكلمات الرئيسية الحالية ({video.tags.length}):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {video.tags.length === 0 ? (
                  <span className="text-xs text-neutral-500">لا توجد كلمات رئيسية مضافة بعد.</span>
                ) : (
                  video.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-cyan-950/60 border border-cyan-500/40 text-cyan-300 text-[11px] font-bold"
                    >
                      <span>#{tag}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveKeyword(tag)}
                        className="text-neutral-400 hover:text-rose-400 text-[10px] cursor-pointer"
                        title="حذف الكلمة الرئيسية"
                      >
                        ✕
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            PANEL 9: زيادة المشاهدات والانتشار
           ============================================================ */}
        {activePanel === 'boost' && (
          <div className="space-y-3 animate-in fade-in">
            <div className="text-xs font-bold text-neutral-300">اختر باقة زيادة الوصول في ساري X:</div>
            <div className="space-y-1.5">
              {[
                { id: 'quick_5k', title: 'انتشار سريع', reach: '+5,000 مشاهدة مستهدفة', price: '49 ر.س' },
                { id: 'explore_25k', title: 'اكسبلور ذهبية', reach: '+25,000 مشاهدة مستهدفة', price: '149 ر.س' },
                { id: 'pro_100k', title: 'ترويج شامل VIP', reach: '+100,000 مشاهدة عالية التفاعل', price: '399 ر.س' },
              ].map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setSelectedBoostTier(tier.id);
                  }}
                  className={`w-full p-3 rounded-2xl border flex items-center justify-between text-right cursor-pointer ${
                    selectedBoostTier === tier.id
                      ? 'bg-amber-950/35 border-amber-400 text-white'
                      : 'bg-neutral-900/80 border-neutral-800 text-neutral-300'
                  }`}
                >
                  <div>
                    <div className="text-xs font-black">{tier.title}</div>
                    <div className="text-[10px] text-neutral-400">{tier.reach}</div>
                  </div>
                  <span className="text-xs font-black font-mono text-amber-300">{tier.price}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'auto' as const, label: 'تلقائي ذكي' },
                { id: 'shopping' as const, label: 'مهتمو المتاجر' },
                { id: 'creators' as const, label: 'جمهور الإبداع' },
              ].map((aud) => (
                <button
                  key={aud.id}
                  type="button"
                  onClick={() => setBoostAudience(aud.id)}
                  className={`py-2 rounded-xl border text-[10px] font-bold cursor-pointer ${
                    boostAudience === aud.id
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-400'
                  }`}
                >
                  {aud.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                audioService.playCelebrationSound();
                onUpdateVideo?.(video.id, {
                  boostTier: selectedBoostTier,
                  isGlobalExplore: true,
                });
                showToast('🚀 تم تفعيل حملة زيادة المشاهدات بنجاح!');
                setActivePanel('main');
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-cyan-400 text-black font-black text-xs cursor-pointer shadow-lg"
            >
              تفعيل زيادة المشاهدات الآن
            </button>
          </div>
        )}

        {/* ============================================================
            PANEL 10: نافذة تأكيد الحذف
           ============================================================ */}
        {activePanel === 'delete' && (
          <div className="space-y-3 animate-in fade-in text-center py-2">
            <div className="w-12 h-12 rounded-2xl bg-rose-950/60 border border-rose-500/50 text-rose-400 flex items-center justify-center text-xl mx-auto">
              <i className="fa-solid fa-triangle-exclamation" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-black text-white">تأكيد حذف الفيديو</h4>
              <p className="text-xs text-neutral-400 leading-relaxed">
                هل أنت متأكد من حذف «{displayTitle}» نهائياً؟ لا يمكن التراجع عن هذا الإجراء بعد التنفيذ.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  onDeleteVideo?.(video.id);
                  onClose();
                }}
                className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs cursor-pointer shadow-lg"
              >
                تأكيد الحذف النهائي
              </button>
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  setActivePanel('main');
                }}
                className="py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 font-bold text-xs cursor-pointer"
              >
                إلغاء وتراجع
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
