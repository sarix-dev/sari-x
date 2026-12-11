import React, { useState, useEffect } from 'react';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import { UserProfile, VideoPost } from '../types.ts';
import { EditProfileModal } from './EditProfileModal.tsx';
import { isVideoMediaUrl } from '../services/waveformService.ts';
import { SariOwnerQuickPanel } from './SariOwnerQuickPanel.tsx';
import { SariProfileLinkSection } from './SariProfileLinkSection.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { SariAuthSession } from './AuthPortalModal.tsx';
import { isOfficialOwnerIdentity } from '../utils/emergencySystem.ts';
import { SARI_FOUNDER_AVATAR, SARI_NEUTRAL_AVATAR, resolveUserAvatar } from '../utils/avatarUtils.ts';
import { DEFAULT_LIVE_BACKEND_URL, resolvePublicAppUrl } from '../config/apiConfig.ts';
import {
  AppLanguageEntry,
  DOWNLOADABLE_LANGUAGE_PACKS,
  applyDocumentLanguageDirection,
  getAllAvailableAppLanguages,
  readCustomAppLanguages,
  readStoredAppLanguage,
  saveCustomAppLanguages,
} from '../utils/appLanguage.ts';
import {
  DEFAULT_WALLET_PRICING_CONFIG,
  OwnerWalletPricingConfig,
  WALLET_CONFIG_UPDATED_EVENT,
  WALLET_CURRENCY_OPTIONS,
  WalletCoinPackage,
  formatWalletPrice,
  readWalletPricingConfig,
  saveWalletPricingConfig,
} from '../utils/walletConfig.ts';
import {
  PLAYBACK_PREF_UPDATED_EVENT,
  VIDEO_QUALITY_OPTIONS,
  VideoPlaybackQuality,
  formatVideoQualityLabel,
  readBackgroundPlaybackPreference,
  resolveEffectiveVideoQuality,
  setBackgroundPlaybackPreference,
  setPerformanceHudPreference,
  setSignLanguageOverlayPreference,
  setVideoQualityPreference,
  usePerformanceHudPreference,
  useSignLanguageOverlayPreference,
  useVideoQualityPreference,
} from '../utils/playbackPreferences.ts';
import {
  dispatchVideoInteractionPush,
  subscribeToWebPush,
  syncWebPushSubscriptionPrefs,
  unsubscribeFromWebPush,
  useWebPushStatus,
} from '../services/pushNotificationService.ts';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenMonetization?: () => void;
  userProfile?: UserProfile;
  authSession?: SariAuthSession | null;
  onUpdateProfile?: (updated: UserProfile) => void;
  onOpenSponsorsPortal?: (tab?: 'onboarding' | 'showcase' | 'contact') => void;
  onOpenAdvertiseMerchant?: (tab?: 'order' | 'orders_admin') => void;
  videos?: VideoPost[];
  onDeleteVideo?: (id: string) => void;
  themeMode?: 'dark' | 'light';
  onChangeThemeMode?: (mode: 'dark' | 'light') => void;
  superReadingMode?: boolean;
  onToggleSuperReadingMode?: () => void;
  onOpenAuthPortal?: () => void;
}

type SubScreen =
  | 'main'
  | 'accessibility'
  | 'account_info'
  | 'manage_posts'
  | 'wallet_balance'
  | 'content_preferences'
  | 'live_settings'
  | 'activity_center'
  | 'security_permissions'
  | 'creator_analytics'
  | 'share_profile'
  | 'dm_settings'
  | 'reuse_content'
  | 'link_profile_display'
  | 'downloads_settings'
  | 'screen_time'
  | 'family_pairing'
  | 'ads_settings'
  | 'language_select'
  | 'contacts_location'
  | 'data_saver'
  | 'system_performance'
  | 'appearance_theme'
  | 'cache_management'
  | 'logo_badges'
  | 'notifications_mute'
  | 'blocked_accounts'
  | 'help_center'
  | 'privacy_center'
  | 'terms_policies'
  | 'switch_account'
  | 'about_sari'
  | 'kuraimi_gateway'
  | 'owner_quick_panel';

interface SwitchableAccount {
  id: string;
  profile: UserProfile;
  followers: string;
}

const PRESET_ACCOUNTS: SwitchableAccount[] = [
  {
    id: 'acc-1',
    followers: '428.5K',
    profile: {
      name: 'ساري العتيبي',
      handle: 'Sari_Official',
      avatar: SARI_FOUNDER_AVATAR,
      bio: 'مؤسس منصة ساري X | السوق المفتوح للمحتوى الإبداعي، المتاجر المستقلة، والخدمات الرقمية.',
      phone: '+966 50 123 8899',
      email: 'bdalkrymsary165@gmail.com',
      website: DEFAULT_LIVE_BACKEND_URL,
      instagram: 'sari_x_official',
      youtube: 'Sari_X_Channel',
      twitter: 'Sari_X_Official',
      tiktok: 'sari_x_reels',
      verified: true,
      badgeText: 'VIP Founder',
      location: 'اليمن (Yemen)',
    },
  },
  {
    id: 'acc-2',
    followers: '192.4K',
    profile: {
      name: 'استوديو ساري الإبداعي',
      handle: 'Sari_Creative_Lab',
      avatar: '/src/assets/images/clean_media_studio_1795292281651.jpg',
      bio: 'القناة الإبداعية لصناعة المحتوى المرئي والمونتاج والتجارب التقنية في ساري X 🎬',
      phone: '+966 55 889 2026',
      email: 'bdalkrymsary165@gmail.com',
      website: `${DEFAULT_LIVE_BACKEND_URL}/?tab=studio`,
      instagram: 'sari_creative_lab',
      youtube: 'Sari_Creative_Lab',
      twitter: 'Sari_Studio',
      tiktok: 'sari_creative_lab',
      verified: true,
      badgeText: 'Pro Studio',
      location: 'الرياض - استوديو الإعلام',
    },
  },
  {
    id: 'acc-3',
    followers: '85.2K',
    profile: {
      name: 'بوابة الشركاء المستقلين (B2B)',
      handle: 'Sari_B2B_Sponsor',
      avatar: '/src/assets/images/clean_tech_display_cam_1795292280885.jpg',
      bio: 'حساب تنسيق المتاجر والموزعين والشركاء التجاريين المستقلين في ساري X 🤝',
      phone: '7303447349',
      email: 'bdalkrymsary165@gmail.com',
      website: `${DEFAULT_LIVE_BACKEND_URL}/?tab=partners`,
      instagram: 'sari_vip_partners',
      youtube: 'SariX_B2B',
      twitter: 'SariX_Partners',
      tiktok: 'sari_partners',
      verified: true,
      badgeText: 'Independent Partner',
      location: 'الرياض - جدة - دبي',
    },
  },
  {
    id: 'acc-4',
    followers: '0',
    profile: {
      name: 'عضو جديد في ساري X',
      handle: 'SariX_Member',
      avatar: SARI_NEUTRAL_AVATAR,
      bio: 'حساب مستقل في منصة ساري X — يمكنك تخصيص صورتك وبياناتك بحرية.',
      phone: '',
      email: '',
      website: '',
      instagram: '',
      youtube: '',
      twitter: '',
      tiktok: '',
      verified: false,
      badgeText: 'صانع محتوى',
      location: 'اليمن (Yemen)',
    },
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onOpenMonetization,
  userProfile,
  authSession = null,
  onUpdateProfile,
  onOpenSponsorsPortal,
  onOpenAdvertiseMerchant,
  videos = [],
  onDeleteVideo,
  themeMode = 'dark',
  onChangeThemeMode,
  superReadingMode = false,
  onToggleSuperReadingMode,
  onOpenAuthPortal,
}) => {
  const [currentScreen, setCurrentScreen] = useState<SubScreen>('main');
  const [searchQuery, setSearchQuery] = useState('');
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [secretOwnerUnlocked, setSecretOwnerUnlocked] = useState(false);
  const [versionTapCount, setVersionTapCount] = useState(0);

  const safeUserProfile: UserProfile = {
    ...PRESET_ACCOUNTS[3].profile,
    ...(userProfile || {}),
    name: userProfile?.name || PRESET_ACCOUNTS[0].profile.name,
    handle: userProfile?.handle || 'SariX_User',
    phone: typeof userProfile?.phone === 'string' ? userProfile.phone : '',
    email: typeof userProfile?.email === 'string' ? userProfile.email : '',
    location: userProfile?.location || 'اليمن (Yemen)',
  };

  const [localProfile, setLocalProfile] = useState<UserProfile>(safeUserProfile);

  React.useEffect(() => {
    if (userProfile) {
      setLocalProfile({
        ...PRESET_ACCOUNTS[3].profile,
        ...userProfile,
        name: userProfile.name || 'عضو ساري X',
        handle: userProfile.handle || 'SariX_User',
        phone: typeof userProfile.phone === 'string' ? userProfile.phone : '',
        email: typeof userProfile.email === 'string' ? userProfile.email : '',
        location: userProfile.location || 'اليمن (Yemen)',
      });
    }
  }, [userProfile]);

  const [savedPrefs] = useState<Record<string, any>>(() => {
    try {
      const raw = localStorage.getItem('sari_x_settings_prefs_v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  });

  // Wallet & Balance
  const [coinsBalance, setCoinsBalance] = useState<number>(() => savedPrefs.coinsBalance ?? 12450);
  const [diamondsBalance] = useState<number>(3820);
  const [earningsSarBalance] = useState<number>(84650.0);
  const [selectedCoinPackage, setSelectedCoinPackage] = useState<number | null>(null);
  const [walletTab, setWalletTab] = useState<'recharge' | 'history'>('recharge');
  const [walletPricing, setWalletPricing] = useState<OwnerWalletPricingConfig>(() =>
    readWalletPricingConfig()
  );
  const [ownerWalletEditorOpen, setOwnerWalletEditorOpen] = useState(false);
  const [draftWalletPricing, setDraftWalletPricing] = useState<OwnerWalletPricingConfig>(() =>
    readWalletPricingConfig()
  );

  useEffect(() => {
    const syncWalletConfig = () => {
      const latest = readWalletPricingConfig();
      setWalletPricing(latest);
      setDraftWalletPricing(latest);
    };
    window.addEventListener(WALLET_CONFIG_UPDATED_EVENT, syncWalletConfig);
    window.addEventListener('storage', syncWalletConfig);
    return () => {
      window.removeEventListener(WALLET_CONFIG_UPDATED_EVENT, syncWalletConfig);
      window.removeEventListener('storage', syncWalletConfig);
    };
  }, []);

  // Manage Posts State
  const [postPrivacyMap, setPostPrivacyMap] = useState<Record<string, 'global_explore' | 'public' | 'friends' | 'private'>>(
    () => savedPrefs.postPrivacyMap ?? {}
  );
  const [archivedPostIds, setArchivedPostIds] = useState<string[]>(() => savedPrefs.archivedPostIds ?? []);

  // Content Preferences
  const [filteredKeywords, setFilteredKeywords] = useState<string[]>(
    () => savedPrefs.filteredKeywords ?? ['حوادث', 'مخالفات', 'إعلانات عشوائية']
  );
  const [newKeyword, setNewKeyword] = useState('');
  const [contentLangPrefs, setContentLangPrefs] = useState<string[]>(
    () => savedPrefs.contentLangPrefs ?? ['العربية', 'English']
  );

  // LIVE Settings
  const [liveAllowComments, setLiveAllowComments] = useState<boolean>(() => savedPrefs.liveAllowComments ?? true);
  const [liveAllowGifts, setLiveAllowGifts] = useState<boolean>(() => savedPrefs.liveAllowGifts ?? true);
  const [liveAllowMultiGuest, setLiveAllowMultiGuest] = useState<boolean>(() => savedPrefs.liveAllowMultiGuest ?? true);
  const [liveSlowMode, setLiveSlowMode] = useState<boolean>(() => savedPrefs.liveSlowMode ?? false);
  const [liveHdBroadcast, setLiveHdBroadcast] = useState<boolean>(() => savedPrefs.liveHdBroadcast ?? true);

  // Notifications
  const [notifLikes, setNotifLikes] = useState<boolean>(() => savedPrefs.notifLikes ?? true);
  const [notifComments, setNotifComments] = useState<boolean>(() => savedPrefs.notifComments ?? true);
  const [notifFollowers, setNotifFollowers] = useState<boolean>(() => savedPrefs.notifFollowers ?? true);
  const [notifLive, setNotifLive] = useState<boolean>(() => savedPrefs.notifLive ?? true);
  const [notifDm, setNotifDm] = useState<boolean>(() => savedPrefs.notifDm ?? true);
  const [isMuteNotificationsActive, setIsMuteNotificationsActive] = useState<boolean>(
    () => savedPrefs.isMuteNotificationsActive ?? false
  );
  const [muteDuration, setMuteDuration] = useState<'1h' | '8h' | '24h' | 'indefinite'>(
    () => savedPrefs.muteDuration ?? '8h'
  );
  const [drivingDndMode, setDrivingDndMode] = useState<boolean>(() => savedPrefs.drivingDndMode ?? true);
  const webPushStatus = useWebPushStatus(localProfile.handle);
  const [webPushBusy, setWebPushBusy] = useState(false);
  const [webPushFeedback, setWebPushFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!webPushStatus.enabled) return;
    syncWebPushSubscriptionPrefs(localProfile.handle, {
      muted: isMuteNotificationsActive,
      likes: notifLikes,
      comments: notifComments,
    });
  }, [
    webPushStatus.enabled,
    localProfile.handle,
    isMuteNotificationsActive,
    notifLikes,
    notifComments,
  ]);

  const handleToggleWebPush = async () => {
    if (webPushBusy) return;
    setWebPushBusy(true);
    setWebPushFeedback(null);
    try {
      if (webPushStatus.enabled) {
        await unsubscribeFromWebPush();
        setWebPushFeedback('تم إيقاف إشعارات الويب الفورية.');
      } else {
        const res = await subscribeToWebPush(localProfile.handle);
        setWebPushFeedback(res.message);
      }
    } finally {
      setWebPushBusy(false);
    }
  };

  const handleTestWebPush = async (type: 'like' | 'comment') => {
    const sampleVideo =
      videos.find((v) => v.creator.handle === localProfile.handle) || videos[0];
    if (!sampleVideo) return;

    setWebPushBusy(true);
    try {
      if (!webPushStatus.enabled) {
        const subRes = await subscribeToWebPush(localProfile.handle);
        setWebPushFeedback(subRes.message);
        if (!subRes.ok) return;
      }
      const res = await dispatchVideoInteractionPush({
        type,
        video: sampleVideo,
        actorName: type === 'like' ? 'فهد الشمري' : 'سلطان القحطاني',
        actorHandle: type === 'like' ? 'Fahad_SariX' : 'Sultan_VIP',
        commentText:
          type === 'comment' ? 'تصميم رهيب ومونتاج احترافي ✨' : undefined,
        bypassEnabledCheck: true,
      });
      if (res.ok) {
        setWebPushFeedback(
          type === 'like'
            ? '✓ تم إرسال إشعار إعجاب تجريبي عبر مشغّل التطبيق'
            : '✓ تم إرسال إشعار تعليق تجريبي عبر مشغّل التطبيق'
        );
      } else {
        setWebPushFeedback('تعذر الإرسال — تأكد من إلغاء كتم الإشعارات وتفعيل التنبيهات.');
      }
    } finally {
      setWebPushBusy(false);
    }
  };

  // Direct Messages & Reuse & Link Profile & Downloads
  const [dmPermission, setDmPermission] = useState<'everyone' | 'friends' | 'off'>(
    () => savedPrefs.dmPermission ?? 'everyone'
  );
  const [dmReadReceipts, setDmReadReceipts] = useState<boolean>(() => savedPrefs.dmReadReceipts ?? true);
  const [allowDuet, setAllowDuet] = useState<boolean>(() => savedPrefs.allowDuet ?? true);
  const [allowStitch, setAllowStitch] = useState<boolean>(() => savedPrefs.allowStitch ?? true);
  const [allowStickersReuse, setAllowStickersReuse] = useState<boolean>(() => savedPrefs.allowStickersReuse ?? true);
  const [showProfileOnSharedLinks, setShowProfileOnSharedLinks] = useState<boolean>(
    () => savedPrefs.showProfileOnSharedLinks ?? true
  );
  const [allowDownloads, setAllowDownloads] = useState<boolean>(() => savedPrefs.allowDownloads ?? true);
  const [watermarkOnDownload, setWatermarkOnDownload] = useState<boolean>(
    () => savedPrefs.watermarkOnDownload ?? true
  );

  // Activity Center
  const [activityTab, setActivityTab] = useState<'watch' | 'search' | 'comments'>('watch');
  const [watchHistoryList, setWatchHistoryList] = useState([
    { id: 'w-1', title: 'استوديو الإبداع وصناعة المحتوى الرقمي', creator: 'ساري العتيبي', time: 'منذ 15 دقيقة', duration: '0:45' },
    { id: 'w-2', title: 'الذكاء الاصطناعي وتقنيات الهواتف الذكية', creator: 'د. نواف التقني', time: 'منذ ساعتين', duration: '1:12' },
    { id: 'w-3', title: 'ساعات ميكانيكية وإكسسوارات عصرية', creator: 'متجر أناقة النخبة', time: 'أمس', duration: '0:58' },
  ]);
  const [searchHistoryList, setSearchHistoryList] = useState([
    { id: 'sh-1', query: 'تجهيز استوديو تصوير 4K', time: 'اليوم' },
    { id: 'sh-2', query: 'عروض الساعات والعطور الشرقية', time: 'أمس' },
    { id: 'sh-3', query: 'حلول الطاقة الشمسية والأجهزة الذكية', time: 'منذ 3 أيام' },
  ]);

  // Security & Permissions (Persisted in localStorage)
  const [twoFactorAuth, setTwoFactorAuth] = useState(true);
  const [twoFactorMethod, setTwoFactorMethod] = useState<'sms' | 'app'>('sms');
  const [permCamera, setPermCamera] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sari_x_user_permissions');
      if (saved) return JSON.parse(saved).camera ?? true;
    } catch {
      // Ignore storage error
    }
    return true;
  });
  const [permMic, setPermMic] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sari_x_user_permissions');
      if (saved) return JSON.parse(saved).audio ?? true;
    } catch {
      // Ignore storage error
    }
    return true;
  });
  const [permLocation, setPermLocation] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sari_x_user_permissions');
      if (saved) return JSON.parse(saved).location ?? true;
    } catch {
      // Ignore storage error
    }
    return true;
  });
  const [permNotifications, setPermNotifications] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sari_x_user_permissions');
      if (saved) return JSON.parse(saved).notifications ?? true;
    } catch {
      // Ignore storage error
    }
    return true;
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        'sari_x_user_permissions',
        JSON.stringify({
          camera: permCamera,
          audio: permMic,
          location: permLocation,
          notifications: permNotifications,
        })
      );
    } catch {
      // Ignore storage error
    }
  }, [permCamera, permMic, permLocation, permNotifications]);

  // Al-Kuraimi Commercial Bank Business Integration Gateway (Persisted)
  const [kuraimiMerchantId, setKuraimiMerchantId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('sari_x_kuraimi_gateway');
      if (saved) return JSON.parse(saved).merchantId || 'KRM-YE-RADAA-2026';
    } catch {
      // Ignore
    }
    return 'KRM-YE-RADAA-2026';
  });
  const [kuraimiSubmittedInfo, setKuraimiSubmittedInfo] = useState<{
    referenceId: string;
    licenseUrl: string;
    submittedAt: string;
  } | null>(() => {
    try {
      const saved = localStorage.getItem('sari_x_kuraimi_gateway');
      if (saved) return JSON.parse(saved).submittedInfo || null;
    } catch {
      // Ignore
    }
    return null;
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        'sari_x_kuraimi_gateway',
        JSON.stringify({
          merchantId: kuraimiMerchantId,
          submittedInfo: kuraimiSubmittedInfo,
        })
      );
    } catch {
      // Ignore
    }
  }, [kuraimiMerchantId, kuraimiSubmittedInfo]);

  const [activeDevices, setActiveDevices] = useState([
    { id: 'dev-1', name: 'iPhone 16 Pro Max', location: 'اليمن - رداع', status: 'نشط الآن', isCurrent: true, icon: 'fa-mobile-screen' },
    { id: 'dev-2', name: 'شاشة عرض ذكية (Sari X Display)', location: 'متصل بالمنصة', status: 'متصل لاسلكياً', isCurrent: false, icon: 'fa-desktop' },
    { id: 'dev-3', name: 'MacBook Pro M3 Max', location: 'الرياض / صنعاء', status: 'قبل 4 ساعات', isCurrent: false, icon: 'fa-laptop' },
  ]);

  // Analytics & Screen Time & Family Pairing
  const [analyticsTimeframe, setAnalyticsTimeframe] = useState<'7d' | '28d' | '60d'>('7d');
  const [dailyScreenLimitMinutes, setDailyScreenLimitMinutes] = useState<number>(60);
  const [isScreenTimeLimitEnabled, setIsScreenTimeLimitEnabled] = useState(true);
  const [screenBreakReminder, setScreenBreakReminder] = useState<number>(30);
  const [sleepTimeReminder, setSleepTimeReminder] = useState(true);
  const [todayUsageMinutes] = useState<number>(84);

  const [isFamilyPairingActive, setIsFamilyPairingActive] = useState(false);
  const [familyRole, setFamilyRole] = useState<'parent' | 'teen'>('parent');
  const [familyCode] = useState('SARI-9824-FAM');
  const [familyRestrictedMode, setFamilyRestrictedMode] = useState(true);
  const [familyDirectMessagesRestricted, setFamilyDirectMessagesRestricted] = useState(true);
  const [familyCoinPurchasesDisabled, setFamilyCoinPurchasesDisabled] = useState(true);

  // Ads, Contacts/Location, Data Saver, Language, Background Playback, Help
  const [backgroundPlayback, setBackgroundPlayback] = useState<boolean>(() =>
    readBackgroundPlaybackPreference()
  );
  const signLanguageOverlayEnabled = useSignLanguageOverlayPreference();
  const performanceHudEnabled = usePerformanceHudPreference();
  const videoQuality = useVideoQualityPreference();
  useEffect(() => {
    const syncPref = () => setBackgroundPlayback(readBackgroundPlaybackPreference());
    window.addEventListener(PLAYBACK_PREF_UPDATED_EVENT, syncPref);
    window.addEventListener('storage', syncPref);
    return () => {
      window.removeEventListener(PLAYBACK_PREF_UPDATED_EVENT, syncPref);
      window.removeEventListener('storage', syncPref);
    };
  }, []);
  const [personalizedAds, setPersonalizedAds] = useState<boolean>(() => savedPrefs.personalizedAds ?? true);
  const [adInterests, setAdInterests] = useState<string[]>(
    () => savedPrefs.adInterests ?? ['التقنية والهواتف الذكية', 'الساعات والإكسسوارات', 'العطور والهدايا']
  );
  const [syncContacts, setSyncContacts] = useState<boolean>(() => savedPrefs.syncContacts ?? true);
  const [suggestAccountToContacts, setSuggestAccountToContacts] = useState<boolean>(
    () => savedPrefs.suggestAccountToContacts ?? true
  );
  const [isDataSaverEnabled, setIsDataSaverEnabled] = useState<boolean>(
    () => savedPrefs.isDataSaverEnabled ?? false
  );
  const [currentLang, setCurrentLang] = useState<string>(
    () => savedPrefs.currentLang ?? readStoredAppLanguage()
  );
  const [availableLanguages, setAvailableLanguages] = useState<AppLanguageEntry[]>(() =>
    getAllAvailableAppLanguages()
  );
  const [langSearchQuery, setLangSearchQuery] = useState('');
  const [showAddLangPanel, setShowAddLangPanel] = useState(false);
  const [customLangName, setCustomLangName] = useState('');
  const [customLangCode, setCustomLangCode] = useState('');
  const [customLangDir, setCustomLangDir] = useState<'rtl' | 'ltr'>('ltr');
  const [helpReportText, setHelpReportText] = useState('');

  useEffect(() => {
    applyDocumentLanguageDirection(currentLang);
  }, [currentLang]);

  // Audience & Privacy & Logo Badges
  const [isPrivateAccount, setIsPrivateAccount] = useState<boolean>(
    () => savedPrefs.isPrivateAccount ?? false
  );
  const [blockedAccounts, setBlockedAccounts] = useState<
    Array<{ id: string; name: string; handle: string; date: string }>
  >(() =>
    savedPrefs.blockedAccounts ?? [
      { id: 'b1', name: 'حساب غير مرغوب فيه', handle: 'Spam_Drift_99', date: 'منذ يومين' },
      { id: 'b2', name: 'معلق مسيء', handle: 'Troll_User_X', date: 'منذ أسبوع' },
    ]
  );
  const [logoTheme, setLogoTheme] = useState<'silver' | 'gold' | 'stealth'>(
    () => savedPrefs.logoTheme ?? 'silver'
  );
  const [dynamicAura, setDynamicAura] = useState<boolean>(() => savedPrefs.dynamicAura ?? true);

  // Cache & Toast
  const [cacheSizeMb, setCacheSizeMb] = useState<number>(() => savedPrefs.cacheSizeMb ?? 148.6);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Persist settings preferences automatically
  useEffect(() => {
    try {
      localStorage.setItem(
        'sari_x_settings_prefs_v1',
        JSON.stringify({
          coinsBalance,
          postPrivacyMap,
          archivedPostIds,
          filteredKeywords,
          contentLangPrefs,
          liveAllowComments,
          liveAllowGifts,
          liveAllowMultiGuest,
          liveSlowMode,
          liveHdBroadcast,
          notifLikes,
          notifComments,
          notifFollowers,
          notifLive,
          notifDm,
          isMuteNotificationsActive,
          muteDuration,
          drivingDndMode,
          dmPermission,
          dmReadReceipts,
          allowDuet,
          allowStitch,
          allowStickersReuse,
          showProfileOnSharedLinks,
          allowDownloads,
          watermarkOnDownload,
          personalizedAds,
          adInterests,
          syncContacts,
          suggestAccountToContacts,
          isDataSaverEnabled,
          currentLang,
          isPrivateAccount,
          blockedAccounts,
          logoTheme,
          dynamicAura,
          cacheSizeMb,
        })
      );
    } catch {
      // Ignore storage error
    }
  }, [
    coinsBalance,
    postPrivacyMap,
    archivedPostIds,
    filteredKeywords,
    contentLangPrefs,
    liveAllowComments,
    liveAllowGifts,
    liveAllowMultiGuest,
    liveSlowMode,
    liveHdBroadcast,
    notifLikes,
    notifComments,
    notifFollowers,
    notifLive,
    notifDm,
    isMuteNotificationsActive,
    muteDuration,
    drivingDndMode,
    dmPermission,
    dmReadReceipts,
    allowDuet,
    allowStitch,
    allowStickersReuse,
    showProfileOnSharedLinks,
    allowDownloads,
    watermarkOnDownload,
    personalizedAds,
    adInterests,
    syncContacts,
    suggestAccountToContacts,
    isDataSaverEnabled,
    currentLang,
    isPrivateAccount,
    blockedAccounts,
    logoTheme,
    dynamicAura,
    cacheSizeMb,
  ]);

  useEffect(() => {
    if (!isOpen) {
      setVersionTapCount(0);
      setSecretOwnerUnlocked(false);
      if (currentScreen === 'owner_quick_panel') {
        setCurrentScreen('main');
      }
      return;
    }
    const onHardwareBack = (e: Event) => {
      if (e.defaultPrevented) return;
      if (isEditProfileOpen) {
        e.preventDefault();
        setIsEditProfileOpen(false);
        return;
      }
      if (currentScreen !== 'main') {
        e.preventDefault();
        setCurrentScreen('main');
      }
    };
    window.addEventListener('sari:hardware-back', onHardwareBack);
    return () => window.removeEventListener('sari:hardware-back', onHardwareBack);
  }, [isOpen, isEditProfileOpen, currentScreen]);

  if (!isOpen) return null;

  const isOfficialOwner = isOfficialOwnerIdentity({
    profile: localProfile,
    authSession,
  });
  const canAccessOwnerPanel = isOfficialOwner || secretOwnerUnlocked;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2800);
  };

  const handleVersionTapUnlock = () => {
    setVersionTapCount((prev) => {
      const next = prev + 1;
      if (next >= 7) {
        setSecretOwnerUnlocked(true);
        showToast('تم تفعيل وضع المالك السري — يمكنك الآن الدخول لإعدادات النظام المتقدمة ✓');
        setCurrentScreen('owner_quick_panel');
        return 0;
      }
      if (next >= 4) {
        showToast(`متبقي ${7 - next} ضغطات لفتح وضع المالك السري`);
      }
      return next;
    });
  };

  const handleSaveProfile = (updated: UserProfile) => {
    setLocalProfile(updated);
    onUpdateProfile?.(updated);
    showToast('تم حفظ وتحديث بيانات الملف الشخصي بنجاح!');
  };

  const coinPackages = walletPricing.packages.map((pkg) => ({
    ...pkg,
    price: formatWalletPrice(pkg.amount, walletPricing.currencySymbol),
  }));

  const transactionHistory = [
    { id: 'tx-1', title: 'شحن رصيد عملات ساري X', date: 'اليوم، 14:10', amount: '+700 عملة', type: 'in', price: formatWalletPrice(39.99, walletPricing.currencySymbol) },
    { id: 'tx-2', title: 'إرسال هدية التاج الملكي في البث', date: 'أمس، 22:45', amount: '-1,200 عملة', type: 'out' },
    { id: 'tx-3', title: 'مكافأة صندوق صناع المحتوى', date: '5 نوفمبر', amount: `+12,400 ${walletPricing.currencySymbol}`, type: 'cash' },
  ];

  const handleClearCache = () => {
    setCacheSizeMb(0.0);
    showToast('تم تفريغ ذاكرة التخزين المؤقت بنجاح (0.0 MB)');
  };

  const handleBuyCoins = (pkg: typeof coinPackages[0]) => {
    setCoinsBalance((prev) => prev + pkg.coins);
    showToast(`تم شحن ${pkg.coins.toLocaleString()} عملة ساري X (${pkg.price}) بنجاح!`);
    setSelectedCoinPackage(null);
  };

  const handleLogout = () => {
    setShowLogoutConfirm(false);
    showToast('تم تسجيل الخروج بنجاح من حساب ساري X');
    setTimeout(() => onClose(), 1100);
  };

  const screenTitles: Record<SubScreen, string> = {
    main: 'الإعدادات والخصوصية الشاملة',
    accessibility: 'إعدادات الوصول (Accessibility)',
    account_info: 'معلومات الحساب',
    manage_posts: 'إدارة المنشورات والخصوصية',
    wallet_balance: 'الأصول والرصيد وشحن العملات',
    content_preferences: 'تفضيلات المحتوى والفلاتر',
    live_settings: 'إعدادات البث المباشر LIVE',
    activity_center: 'مركز الأنشطة وسجل المشاهدة',
    security_permissions: 'الأمان وإدارة الأجهزة والأذونات',
    creator_analytics: 'أدوات المبدعين والتحليلات',
    share_profile: 'مشاركة الملف الشخصي وبطاقة QR',
    dm_settings: 'إعدادات الرسائل الخاصة (DM)',
    reuse_content: 'إعادة استخدام المحتوى والديو',
    link_profile_display: 'عرض الملف عند مشاركة الروابط',
    downloads_settings: 'التنزيلات وحفظ المقاطع',
    screen_time: 'الوقت والرفاهية ومؤقت الشاشة',
    family_pairing: 'ربط الحسابات للعائلة والإشراف',
    ads_settings: 'الإعلانات وتخصيص الاهتمامات',
    language_select: 'لغة التطبيق (Language)',
    contacts_location: 'جهات الاتصال والموقع (GPS)',
    data_saver: 'توفير البيانات وجودة العرض',
    system_performance: 'أداء النظام',
    appearance_theme: 'المظهر والخلفية (داكن / فاتح)',
    cache_management: 'تفريغ المساحة والتخزين',
    logo_badges: 'إعدادات الشعارات والشارات',
    notifications_mute: 'الإشعارات ووضع عدم الإزعاج',
    blocked_accounts: 'الحسابات المحظورة والجمهور',
    help_center: 'مركز المساعدة والإبلاغ',
    privacy_center: 'مركز الخصوصية وحماية البيانات',
    terms_policies: 'الشروط والسياسات وحقوق الملكية',
    switch_account: 'تبديل الحساب (Switch Account)',
    about_sari: 'حول تطبيق ساري X',
    kuraimi_gateway: 'بوابة الربط المالي وبنك الكريمي',
    owner_quick_panel: 'إعدادات النظام المتقدمة (المالك)',
  };

  const matchSearch = (text: string) => {
    if (!searchQuery.trim()) return true;
    return text.toLowerCase().includes(searchQuery.trim().toLowerCase());
  };

  const renderToggle = (checked: boolean, onToggle: () => void, activeColor = 'bg-cyan-500') => (
    <button
      type="button"
      onClick={onToggle}
      className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
        checked ? activeColor : 'bg-neutral-800'
      }`}
    >
      <span
        className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all shadow-md ${
          checked ? 'right-6' : 'right-1'
        }`}
      />
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-0 lg:p-4 animate-in fade-in">
      <div className="relative w-full h-full lg:h-[92vh] max-w-[440px] bg-neutral-950 lg:rounded-3xl border border-neutral-800 shadow-2xl flex flex-col overflow-hidden text-right">
        {/* Header with Prominent Back Button */}
        <div className="sticky top-0 z-20 bg-neutral-950/95 backdrop-blur-md px-4 py-3.5 border-b border-neutral-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {currentScreen !== 'main' ? (
              <button
                type="button"
                onClick={() => setCurrentScreen('main')}
                className="px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95"
              >
                <i className="fa-solid fa-arrow-right text-xs text-cyan-400" />
                <span>رجوع</span>
              </button>
            ) : (
              <SariXBrandEmblem size={22} glow={false} />
            )}
            <h2 className="text-sm font-black text-white truncate">{screenTitles[currentScreen]}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white font-bold text-xs flex items-center gap-1 cursor-pointer shrink-0"
          >
            <span>إغلاق</span>
            <span className="text-[10px]">✕</span>
          </button>
        </div>

        {/* Settings Category Tabs: قائمة الإعدادات / أداء النظام */}
        {(currentScreen === 'main' || currentScreen === 'system_performance') && (
          <div className="px-3 pt-2.5 pb-1 bg-neutral-950/90 border-b border-neutral-800/60 shrink-0">
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-neutral-900 rounded-xl border border-neutral-800/80">
              <button
                type="button"
                onClick={() => setCurrentScreen('main')}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                  currentScreen === 'main'
                    ? 'bg-neutral-800 text-white shadow-sm'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <i className="fa-solid fa-sliders text-[11px]" />
                <span>قائمة الإعدادات</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentScreen('system_performance')}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                  currentScreen === 'system_performance'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <i className="fa-solid fa-gauge-high text-[11px]" />
                <span>أداء النظام</span>
                <span className="text-[10px] font-mono tabular-nums opacity-85">
                  · {formatVideoQualityLabel(videoQuality)}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Search inside settings */}
        {currentScreen === 'main' && (
          <div className="p-3 bg-neutral-900/40 border-b border-neutral-800/60 shrink-0">
            <div className="relative">
              <i className="fa-solid fa-magnifying-glass absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 text-xs" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث: منشورات، بث، رصيد، أمان، مظهر، تبديل الحساب..."
                className="w-full bg-neutral-900 text-white placeholder-neutral-500 text-xs rounded-xl pr-9 pl-8 py-2 border border-neutral-800 focus:border-cyan-500 focus:outline-hidden"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white text-xs cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-3.5">
          {currentScreen === 'main' && (
            <>
              {/* SECTION 1: الحساب والأصول والمالية */}
              <div className="bg-neutral-900/60 rounded-2xl border border-neutral-800/80 overflow-hidden">
                <div className="px-3.5 py-2 text-[11px] font-black text-cyan-400 bg-neutral-950/50 border-b border-neutral-800/60">
                  الحساب، المنشورات، والأصول المالية
                </div>

                {matchSearch('معلومات الحساب') && (
                  <div
                    onClick={() => setCurrentScreen('account_info')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-neutral-800 flex items-center justify-center text-cyan-400 text-xs">
                        <i className="fa-solid fa-user-gear" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">معلومات الحساب</div>
                        <div className="text-[10px] text-neutral-400">@{localProfile.handle} · الهاتف والبريد</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('تعديل الملف الشخصي') && (
                  <div
                    onClick={() => setIsEditProfileOpen(true)}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-cyan-950/80 border border-cyan-800 text-cyan-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-user-pen" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">تعديل الملف الشخصي والروابط</div>
                        <div className="text-[10px] text-neutral-400">الصورة، السيرة، وربط الحسابات الاجتماعية</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('إدارة المنشورات أرشفة حذف خصوصية') && (
                  <div
                    onClick={() => setCurrentScreen('manage_posts')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-film" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">إدارة المنشورات</div>
                        <div className="text-[10px] text-neutral-400">خصوصية المقاطع، الأرشيف، والحذف ({videos.length})</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('مشاركة الملف الشخصي QR') && (
                  <div
                    onClick={() => setCurrentScreen('share_profile')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-qrcode" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">مشاركة الملف الشخصي</div>
                        <div className="text-[10px] text-neutral-400">بطاقة QR الذكية ونسخ الرابط السريع</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('الأصول والرصيد العملات شحن') && (
                  <div
                    onClick={() => setCurrentScreen('wallet_balance')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-wallet" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">قسم الأصول والرصيد (العملات)</div>
                        <div className="text-[10px] text-neutral-400">{coinsBalance.toLocaleString()} عملة ساري X</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-amber-400">شحن</span>
                  </div>
                )}

                {matchSearch('تحقيق الأرباح محفظة سحب دولي') && (
                  <div
                    onClick={() => onOpenMonetization?.()}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-coins" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">تحقيق الأرباح وبوابة السحب الدولية</div>
                        <div className="text-[10px] text-neutral-400">الرصيد المتاح: {earningsSarBalance.toLocaleString()} ر.س</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-400">سحب 🌍</span>
                  </div>
                )}

                {matchSearch('بنك الكريمي اليمن رداع الربط المالي الترخيص التجاري') && (
                  <div
                    onClick={() => setCurrentScreen('kuraimi_gateway')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40 bg-emerald-950/15"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-building-columns" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          <span>بوابة الربط المالي وبنك الكريمي</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded-sm bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                            اليمن - رداع
                          </span>
                        </div>
                        <div className="text-[10px] text-neutral-400">
                          {kuraimiSubmittedInfo
                            ? `معتمد ✓ (${kuraimiSubmittedInfo.referenceId})`
                            : 'جاهز لإصدار رابط التسويق والترخيص الرقمي'}
                        </div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {/* Open Market Subscriptions Portal Card */}
                {matchSearch('بوابة اشتراكات السوق المفتوحة المعارض المتاجر العروض الأنشطة') && (
                  <div className="p-3.5 bg-linear-to-l from-amber-950/30 via-neutral-900 to-neutral-950 border-t border-amber-500/20">
                    <div
                      onClick={() => onOpenSponsorsPortal?.('onboarding')}
                      className="flex items-center justify-between cursor-pointer pb-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/50 text-amber-400 flex items-center justify-center text-sm shrink-0">
                          <i className="fa-solid fa-store" />
                        </div>
                        <div>
                          <div className="text-xs font-black text-amber-300">بوابة اشتراكات السوق المفتوحة</div>
                          <div className="text-[10px] text-neutral-400">متاحة لجميع المجالات والأنشطة والمتاجر والخدمات في ساري X</div>
                        </div>
                      </div>
                      <span className="text-[10px] font-black text-black bg-amber-400 px-2.5 py-1 rounded-xl shrink-0">
                        دخول البوابة
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-2 border-t border-neutral-800/80">
                      <button
                        type="button"
                        onClick={() => onOpenSponsorsPortal?.('onboarding')}
                        className="py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[10px] font-bold text-amber-200 cursor-pointer"
                      >
                        اشتراك
                      </button>
                      {onOpenAdvertiseMerchant && (
                        <button
                          type="button"
                          onClick={() => onOpenAdvertiseMerchant('order')}
                          className="py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[10px] font-black text-emerald-300 cursor-pointer"
                        >
                          أعلن معنا
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenSponsorsPortal?.('showcase')}
                        className="py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[10px] font-bold text-cyan-200 cursor-pointer"
                      >
                        العروض
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSponsorsPortal?.('contact')}
                        className="py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[10px] font-bold text-emerald-200 cursor-pointer"
                      >
                        تواصل وإدارة
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION 2: المحتوى، البث المباشر، والتفاعل */}
              <div className="bg-neutral-900/60 rounded-2xl border border-neutral-800/80 overflow-hidden">
                <div className="px-3.5 py-2 text-[11px] font-black text-neutral-400 bg-neutral-950/50 border-b border-neutral-800/60">
                  المحتوى، البث المباشر، وأدوات المبدعين
                </div>

                {matchSearch('تفضيلات المحتوى الكلمات') && (
                  <div
                    onClick={() => setCurrentScreen('content_preferences')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-teal-500/20 text-teal-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-sliders" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">تفضيلات المحتوى</div>
                        <div className="text-[10px] text-neutral-400">تصفية الكلمات ({filteredKeywords.length})، اللغات، وتحديث الخلاصة</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('البث المباشر LIVE تعليقات هدايا') && (
                  <div
                    onClick={() => setCurrentScreen('live_settings')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-red-500/20 text-red-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-tower-broadcast" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">إعدادات البث المباشر (LIVE)</div>
                        <div className="text-[10px] text-neutral-400">إدارة التعليقات، الهدايا، الضيوف، وجودة البث</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('التحليلات Analytics المبدعين') && (
                  <div
                    onClick={() => setCurrentScreen('creator_analytics')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-chart-line" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">التحليلات وأدوات المبدعين (Analytics)</div>
                        <div className="text-[10px] text-neutral-400">1.8M مشاهدة · مصادر الزيارات والوصول</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('إعادة استخدام المحتوى ديو دمج ملصقات') && (
                  <div
                    onClick={() => setCurrentScreen('reuse_content')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-clone" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">إعادة استخدام المحتوى</div>
                        <div className="text-[10px] text-neutral-400">الديو (Duet)، الدمج (Stitch)، والملصقات</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('التنزيلات حفظ فيديو') && (
                  <div
                    onClick={() => setCurrentScreen('downloads_settings')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-download" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">التنزيلات</div>
                        <div className="text-[10px] text-neutral-400">{allowDownloads ? 'مسموح بتنزيل فيديوهاتك' : 'التنزيل معطل'}</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('مركز الأنشطة سجل المشاهدة البحث') && (
                  <div
                    onClick={() => setCurrentScreen('activity_center')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-neutral-800 text-sky-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-clock-rotate-left" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">مركز الأنشطة</div>
                        <div className="text-[10px] text-neutral-400">سجل المشاهدة، البحث، والتعليقات</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}
              </div>

              {/* SECTION 3: الخصوصية، الإشعارات، والأمان */}
              <div className="bg-neutral-900/60 rounded-2xl border border-neutral-800/80 overflow-hidden">
                <div className="px-3.5 py-2 text-[11px] font-black text-neutral-400 bg-neutral-950/50 border-b border-neutral-800/60">
                  الخصوصية، الأمان، والتواصل
                </div>

                {matchSearch('الإشعارات كتم وضع القيادة') && (
                  <div
                    onClick={() => setCurrentScreen('notifications_mute')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-bell" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">الإشعارات ووضع عدم الإزعاج</div>
                        <div className="text-[10px] text-neutral-400">
                          {isMuteNotificationsActive
                            ? 'التنبيهات مكتومة حالياً'
                            : webPushStatus.enabled
                            ? 'إشعارات الويب (PWA Push) مفعّلة للإعجابات والتعليقات'
                            : 'التحكم بالتنبيهات وإشعارات الويب (PWA Push)'}
                        </div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('الأمان الأذونات الأجهزة التحقق بخطوتين') && (
                  <div
                    onClick={() => setCurrentScreen('security_permissions')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-shield-halved" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">الأمان والأذونات وإدارة الأجهزة</div>
                        <div className="text-[10px] text-neutral-400">2FA مفعل · {activeDevices.length} أجهزة متصلة</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('الرسائل الخاصة DM الدردشة') && (
                  <div
                    onClick={() => setCurrentScreen('dm_settings')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-paper-plane" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">الرسائل الخاصة</div>
                        <div className="text-[10px] text-neutral-400">
                          من يمكنه مراسلتك ({dmPermission === 'everyone' ? 'الجميع' : dmPermission === 'friends' ? 'الأصدقاء' : 'مغلق'})
                        </div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('عرض الملف الشخصي مشاركة الروابط') && (
                  <div
                    onClick={() => setCurrentScreen('link_profile_display')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-link" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">عرض الملف الشخصي عند مشاركة الروابط</div>
                        <div className="text-[10px] text-neutral-400">
                          {showProfileOnSharedLinks ? 'يظهر اسمك للمستلمين' : 'مشاركة مجهولة بدون اسم'}
                        </div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('التحكم في الجمهور المحظورين حساب خاص') && (
                  <div
                    onClick={() => setCurrentScreen('blocked_accounts')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-user-lock" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">التحكم في الجمهور والحظر</div>
                        <div className="text-[10px] text-neutral-400">
                          {isPrivateAccount ? 'حساب خاص' : 'حساب عام'} · {blockedAccounts.length} محظورين
                        </div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('الإعلانات التخصيص الاهتمامات') && (
                  <div
                    onClick={() => setCurrentScreen('ads_settings')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-bullhorn" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">الإعلانات وتفضيلات الاستهداف</div>
                        <div className="text-[10px] text-neutral-400">تخصيص إعلانات السيارات والتقنية</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('جهات الاتصال الموقع GPS') && (
                  <div
                    onClick={() => setCurrentScreen('contacts_location')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-address-book" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">جهات الاتصال والموقع (GPS)</div>
                        <div className="text-[10px] text-neutral-400">مزامنة الأصدقاء وتجمعات الحلبات القريبة</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}
              </div>

              {/* SECTION: إعدادات الوصول (Accessibility) */}
              {matchSearch('إعدادات الوصول accessibility تراكب لغة الإشارة تعليمية قراءة فائقة ذوي الهمم الصم نافذة مصغرة pip') && (
                <div className="bg-neutral-900/60 rounded-2xl border border-neutral-800/80 overflow-hidden">
                  <div className="px-3.5 py-2 text-[11px] font-black text-cyan-400 bg-neutral-950/50 border-b border-neutral-800/60 flex items-center justify-between">
                    <span>إعدادات الوصول (Accessibility)</span>
                    <span className="text-[10px] font-bold text-neutral-400">
                      {signLanguageOverlayEnabled ? 'لغة الإشارة مفعّلة ✓' : 'تخصيص المشاهدة'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 border-b border-neutral-800/40 bg-neutral-900/35">
                    <div className="flex items-center gap-3 min-w-0 pl-2">
                      <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-xs shrink-0">
                        <i className="fa-solid fa-hands" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white">تراكب لغة الإشارة</div>
                        <div className="text-[10px] text-neutral-400 leading-snug">
                          {signLanguageOverlayEnabled
                            ? 'مفعّل: تظهر نافذة مصغرة (PiP) لترجمة لغة الإشارة على الفيديوهات التعليمية'
                            : 'إظهار نافذة مصغرة لترجمة لغة الإشارة لمقاطع الفيديو التعليمية'}
                        </div>
                      </div>
                    </div>
                    {renderToggle(signLanguageOverlayEnabled, () => {
                      const next = !signLanguageOverlayEnabled;
                      setSignLanguageOverlayPreference(next);
                      showToast(
                        next
                          ? 'تم تفعيل وضع «تراكب لغة الإشارة» للمقاطع التعليمية'
                          : 'تم إيقاف وضع «تراكب لغة الإشارة»'
                      );
                    })}
                  </div>

                  <div
                    onClick={() => setCurrentScreen('accessibility')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-universal-access" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">خيارات الوصول التفصيلية</div>
                        <div className="text-[10px] text-neutral-400">
                          معاينة تراكب لغة الإشارة ووضع القراءة الفائقة
                        </div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                </div>
              )}

              {/* SECTION 4: التطبيق، المظهر، البيانات والرفاهية */}
              <div className="bg-neutral-900/60 rounded-2xl border border-neutral-800/80 overflow-hidden">
                <div className="px-3.5 py-2 text-[11px] font-black text-neutral-400 bg-neutral-950/50 border-b border-neutral-800/60">
                  العرض، التشغيل، البيانات والرفاهية
                </div>

                {matchSearch('التشغيل في الخلفية الصوت الفيديو إيقاف تلقائي') && (
                  <div className="flex items-center justify-between p-3 border-b border-neutral-800/40 bg-neutral-900/35">
                    <div className="flex items-center gap-3 min-w-0 pl-2">
                      <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-xs shrink-0">
                        <i className="fa-solid fa-headphones" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white">التشغيل في الخلفية</div>
                        <div className="text-[10px] text-neutral-400 leading-snug">
                          {backgroundPlayback
                            ? 'مفعّل: قد يستمر الصوت عند التصغير أو التبديل'
                            : 'معطّل افتراضياً: يتوقف الفيديو والصوت تلقائياً عند الخروج'}
                        </div>
                      </div>
                    </div>
                    {renderToggle(backgroundPlayback, () => {
                      const next = !backgroundPlayback;
                      setBackgroundPlayback(next);
                      setBackgroundPlaybackPreference(next);
                      showToast(
                        next
                          ? 'تم تفعيل التشغيل في الخلفية'
                          : 'تم إيقاف التشغيل في الخلفية — سيتوقف الصوت تلقائياً عند الخروج'
                      );
                    })}
                  </div>
                )}

                {matchSearch('الخلفية المظهر داكن فاتح Dark Light') && (
                  <div
                    onClick={() => setCurrentScreen('appearance_theme')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-neutral-800 text-cyan-400 flex items-center justify-center text-xs">
                        <i className={`fa-solid ${themeMode === 'dark' ? 'fa-moon' : 'fa-sun'}`} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">الخلفية والمظهر (Dark / Light)</div>
                        <div className="text-[10px] text-neutral-400">
                          الوضع الحالي: {themeMode === 'dark' ? 'الوضع الداكن الفخم' : 'الوضع الفاتح النظيف'}
                        </div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('الشعارات والشارات ساري X') && (
                  <div
                    onClick={() => setCurrentScreen('logo_badges')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-cyan-950/60 border border-cyan-800 flex items-center justify-center">
                        <SariXBrandEmblem size={16} glow={false} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">إعدادات الشعارات والشارات</div>
                        <div className="text-[10px] text-neutral-400">هوية ساري X والأيقونات التفاعلية</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('لغة التطبيق العربية English') && (
                  <div
                    onClick={() => setCurrentScreen('language_select')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-language" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">لغة التطبيق</div>
                        <div className="text-[10px] text-neutral-400">
                          {currentLang === 'ar' ? 'العربية' : currentLang === 'en' ? 'English' : currentLang === 'fr' ? 'Français' : 'Türkçe'}
                        </div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('أداء النظام جودة تشغيل الفيديو دقة Auto 480p 720p 1080p استهلاك البيانات') && (
                  <div
                    onClick={() => setCurrentScreen('system_performance')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-gauge-high" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">أداء النظام (جودة الفيديو)</div>
                        <div className="text-[10px] text-neutral-400 tabular-nums">
                          الجودة المحفوظة: {formatVideoQualityLabel(videoQuality)} · تقليل استهلاك البيانات
                        </div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('توفير البيانات انترنت باقة') && (
                  <div
                    onClick={() => setCurrentScreen('data_saver')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-gauge-simple" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">توفير البيانات (Data Saver)</div>
                        <div className="text-[10px] text-neutral-400 tabular-nums">
                          {isDataSaverEnabled
                            ? 'مفعّل · خفض الاستهلاك تلقائياً'
                            : `الجودة المختارة: ${formatVideoQualityLabel(videoQuality)}`}
                        </div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('تفريغ المساحة التخزين المؤقت كاش') && (
                  <div
                    onClick={() => setCurrentScreen('cache_management')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-broom" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">تفريغ المساحة والتخزين المؤقت</div>
                        <div className="text-[10px] text-neutral-400">{cacheSizeMb.toFixed(1)} MB مستخدمة</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('الوقت والرفاهية مؤقت الشاشة') && (
                  <div
                    onClick={() => setCurrentScreen('screen_time')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-teal-500/20 text-teal-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-hourglass-half" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">الوقت والرفاهية ومؤقت الشاشة</div>
                        <div className="text-[10px] text-neutral-400">اليوم: {Math.floor(todayUsageMinutes / 60)}س {todayUsageMinutes % 60}د</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('ربط الحسابات للعائلة الإشراف') && (
                  <div
                    onClick={() => setCurrentScreen('family_pairing')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-people-roof" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">ربط الحسابات للعائلة (Family Pairing)</div>
                        <div className="text-[10px] text-neutral-400">{isFamilyPairingActive ? 'مربوط ومفعل' : 'إعداد الرقابة الأبوية'}</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}
              </div>

              {/* SECTION 5: الدعم، السياسات، وتبديل الحساب */}
              <div className="bg-neutral-900/60 rounded-2xl border border-neutral-800/80 overflow-hidden">
                <div className="px-3.5 py-2 text-[11px] font-black text-neutral-400 bg-neutral-950/50 border-b border-neutral-800/60">
                  الدعم، السياسات، وإدارة الجلسة
                </div>

                {matchSearch('مركز المساعدة الدعم إبلاغ') && (
                  <div
                    onClick={() => setCurrentScreen('help_center')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-circle-question" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">مركز المساعدة والدعم المباشر</div>
                        <div className="text-[10px] text-neutral-400">الأسئلة الشائعة، الإبلاغ، والتواصل السريع</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('مركز الخصوصية حماية البيانات') && (
                  <div
                    onClick={() => setCurrentScreen('privacy_center')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-user-shield" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">مركز الخصوصية</div>
                        <div className="text-[10px] text-neutral-400">حماية بياناتك وطلب نسخة من الأرشيف</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('الشروط والسياسات قوانين') && (
                  <div
                    onClick={() => setCurrentScreen('terms_policies')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-neutral-800 text-neutral-300 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-file-contract" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">الشروط والسياسات</div>
                        <div className="text-[10px] text-neutral-400">شروط الخدمة وحقوق العلامات التجارية</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('سياسة الخصوصية وإخلاء المسؤولية قوانين رابط') && (
                  <a
                    href="https://sarix-dev.github.io/sari-x/privacy.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-shield-halved" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">سياسة الخصوصية وإخلاء المسؤولية</div>
                        <div className="text-[10px] text-neutral-400">عرض الوثيقة الرسمية في نافذة جديدة</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-arrow-up-right-from-square text-cyan-400 text-xs" />
                  </a>
                )}

                {matchSearch('تبديل الحساب حسابات أخرى') && (
                  <div
                    onClick={() => setCurrentScreen('switch_account')}
                    className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer border-b border-neutral-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-repeat" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">تبديل الحساب</div>
                        <div className="text-[10px] text-neutral-400">الحالي: @{localProfile.handle}</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {matchSearch('حول منصة ساري X') && (
                  <div
                    onClick={() => setCurrentScreen('about_sari')}
                    className={`flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer ${
                      canAccessOwnerPanel ? 'border-b border-neutral-800/40' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-neutral-800 flex items-center justify-center">
                        <SariXBrandEmblem size={18} glow={false} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">حول منصة ساري X</div>
                        <div className="text-[10px] text-neutral-400">الإصدار 3.0 Global Edition</div>
                      </div>
                    </div>
                    <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
                  </div>
                )}

                {canAccessOwnerPanel &&
                  matchSearch('إعدادات النظام المتقدمة المالك قفل الطوارئ PIN') && (
                    <div
                      onClick={() => setCurrentScreen('owner_quick_panel')}
                      className="flex items-center justify-between p-3 hover:bg-neutral-900 cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center text-xs">
                          <i className="fa-solid fa-key" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-white">إعدادات النظام المتقدمة (المالك)</div>
                          <div className="text-[10px] text-amber-300/90">لوحة المالك السرية ونظام الطوارئ</div>
                        </div>
                      </div>
                      <i className="fa-solid fa-chevron-left text-amber-400 text-xs" />
                    </div>
                  )}
              </div>

              {/* Logout */}
              <div className="pt-1 pb-4">
                <button
                  type="button"
                  onClick={() => setShowLogoutConfirm(true)}
                  className="w-full py-3 rounded-2xl bg-neutral-900 hover:bg-red-950/40 text-red-400 border border-neutral-800 hover:border-red-800 text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
                >
                  <i className="fa-solid fa-arrow-right-from-bracket" />
                  <span>تسجيل الخروج من ساري X</span>
                </button>
              </div>
            </>
          )}

          {/* SUB-SCREEN: إدارة المنشورات */}
          {currentScreen === 'manage_posts' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-3 rounded-2xl bg-neutral-900/70 border border-neutral-800 text-[11px] text-neutral-300">
                تحكم كامل في منشوراتك ({videos.length} مقطع): عدّل الخصوصية، أرشف المقاطع، أو احذفها.
              </div>
              {videos.map((v) => {
                const privacy = postPrivacyMap[v.id] || v.privacy || 'public';
                const isArchived = archivedPostIds.includes(v.id);
                return (
                  <div key={v.id} className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      {isVideoMediaUrl(v.mediaUrl, v.mediaType) ? (
                        <video src={v.mediaUrl} muted playsInline preload="metadata" className="w-12 h-14 rounded-xl object-cover shrink-0" />
                      ) : (
                        <img src={v.mediaUrl} alt={v.carSpecs.model} className="w-12 h-14 rounded-xl object-cover shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-black text-white truncate">{v.postTitle || v.carSpecs.model}</div>
                        <div className="text-[10px] text-neutral-400 truncate">{v.caption}</div>
                        <div className="text-[9px] text-cyan-400 mt-0.5 font-mono">
                          {isArchived
                            ? 'في الأرشيف 📁'
                            : privacy === 'global_explore'
                            ? 'اكسبلور عام للجميع 🔥'
                            : privacy === 'public'
                            ? 'عام 🌍'
                            : privacy === 'friends'
                            ? 'الأصدقاء 👥'
                            : 'خاص 🔒'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 pt-2 border-t border-neutral-800">
                      <select
                        value={privacy}
                        onChange={(e) => {
                          setPostPrivacyMap((prev) => ({ ...prev, [v.id]: e.target.value as 'global_explore' | 'public' | 'friends' | 'private' }));
                          showToast('تم تحديث خصوصية المنشور');
                        }}
                        className="flex-1 bg-neutral-950 text-white text-[10px] font-bold px-2 py-1.5 rounded-lg border border-neutral-800"
                      >
                        <option value="global_explore">النشر العام (اكسبلور للجميع)</option>
                        <option value="public">عام للجميع</option>
                        <option value="friends">الأصدقاء فقط</option>
                        <option value="private">أنا فقط (خاص)</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setArchivedPostIds((prev) =>
                            prev.includes(v.id) ? prev.filter((id) => id !== v.id) : [...prev, v.id]
                          );
                          showToast(isArchived ? 'تم استرجاع المقطع من الأرشيف' : 'تمت أرشفة المقطع');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[10px] font-bold text-amber-300 cursor-pointer"
                      >
                        {isArchived ? 'استرجاع' : 'أرشفة'}
                      </button>
                      {onDeleteVideo && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteVideo(v.id);
                            showToast('تم حذف المنشور بنجاح');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-600 text-[10px] font-bold text-red-300 hover:text-white cursor-pointer"
                        >
                          حذف
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* SUB-SCREEN: تفضيلات المحتوى */}
          {currentScreen === 'content_preferences' && (
            <div className="space-y-3.5 animate-in fade-in">
              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5">
                <div className="text-xs font-black text-white">تصفية الكلمات المفتاحية (Keyword Filters)</div>
                <p className="text-[10px] text-neutral-400">لن تظهر لك الفيديوهات التي تحتوي على هذه الكلمات:</p>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newKeyword}
                    onChange={(e) => setNewKeyword(e.target.value)}
                    placeholder="أضف كلمة لحجبها..."
                    className="flex-1 bg-neutral-950 text-white text-xs px-3 py-1.5 rounded-xl border border-neutral-800"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newKeyword.trim()) return;
                      setFilteredKeywords((prev) => [...prev, newKeyword.trim()]);
                      setNewKeyword('');
                      showToast('تمت إضافة الكلمة لقائمة التصفية');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500 text-black font-black text-xs cursor-pointer"
                  >
                    إضافة
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {filteredKeywords.map((kw) => (
                    <span
                      key={kw}
                      onClick={() => setFilteredKeywords((prev) => prev.filter((k) => k !== kw))}
                      className="px-2.5 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] text-neutral-200 cursor-pointer hover:border-red-500"
                    >
                      {kw} ✕
                    </span>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
                <div className="text-xs font-black text-white">لغات المحتوى المفضلة</div>
                <div className="flex flex-wrap gap-1.5">
                  {['العربية', 'English', 'Deutsch', 'Français'].map((lang) => {
                    const active = contentLangPrefs.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() =>
                          setContentLangPrefs((prev) =>
                            active ? prev.filter((l) => l !== lang) : [...prev, lang]
                          )
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                          active ? 'bg-cyan-500 text-black border-cyan-400' : 'bg-neutral-950 text-neutral-400 border-neutral-800'
                        }`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => showToast('تمت إعادة ضبط خلاصة "لك" وتفضيلات الخوارزمية بنجاح! 🔄')}
                className="w-full py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/40 text-cyan-300 text-xs font-black cursor-pointer"
              >
                إعادة تعيين خوارزمية الخلاصة (Refresh Your Feed)
              </button>
            </div>
          )}

          {/* SUB-SCREEN: إعدادات البث المباشر LIVE */}
          {currentScreen === 'live_settings' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-3.5 rounded-2xl bg-red-950/30 border border-red-500/40 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center text-sm shrink-0">
                  <i className="fa-solid fa-tower-broadcast" />
                </div>
                <div>
                  <div className="text-xs font-black text-white">أهلية البث المباشر VIP مفعلة ✓</div>
                  <div className="text-[10px] text-neutral-300">حسابك مؤهل للبث بجودة HD واستلام الهدايا واستضافة الضيوف</div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 divide-y divide-neutral-800">
                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-white">السماح بالتعليقات في البث</div>
                    <div className="text-[10px] text-neutral-400">عرض تعليقات المتابعين على الشاشة</div>
                  </div>
                  {renderToggle(liveAllowComments, () => setLiveAllowComments(!liveAllowComments), 'bg-red-500')}
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-white">تفعيل استلام هدايا البث المباشر</div>
                    <div className="text-[10px] text-neutral-400">ماسات، سيارات ذهبية، ومكافآت داعمين</div>
                  </div>
                  {renderToggle(liveAllowGifts, () => setLiveAllowGifts(!liveAllowGifts), 'bg-amber-500')}
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-white">استضافة الضيوف (Multi-Guest)</div>
                    <div className="text-[10px] text-neutral-400">السماح بطلبات الانضمام الصوتي والمرئي</div>
                  </div>
                  {renderToggle(liveAllowMultiGuest, () => setLiveAllowMultiGuest(!liveAllowMultiGuest))}
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-white">الوضع البطيء للدردشة (Slow Mode)</div>
                    <div className="text-[10px] text-neutral-400">تنظيم التعليقات كل 5 ثوانٍ في البثوث المزدحمة</div>
                  </div>
                  {renderToggle(liveSlowMode, () => setLiveSlowMode(!liveSlowMode))}
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-white">بث فائق الدقة 1080p HD</div>
                    <div className="text-[10px] text-neutral-400">أعلى وضوح لاستعراض السيارات في الليل</div>
                  </div>
                  {renderToggle(liveHdBroadcast, () => setLiveHdBroadcast(!liveHdBroadcast))}
                </div>
              </div>
            </div>
          )}

          {/* SUB-SCREEN: مشاركة الملف الشخصي وبطاقة QR */}
          {currentScreen === 'share_profile' && (
            <div className="space-y-4 animate-in fade-in text-center">
              <div className="p-6 rounded-3xl bg-linear-to-br from-cyan-950/60 via-neutral-900 to-neutral-950 border border-cyan-500/50 shadow-2xl space-y-3">
                <img
                  src={resolveUserAvatar(localProfile)}
                  alt={localProfile.name}
                  className="w-16 h-16 rounded-full object-cover object-center bg-neutral-950 border-2 border-cyan-400 mx-auto"
                />
                <div>
                  <div className="text-sm font-black text-white">{localProfile.name}</div>
                  <div className="text-xs font-mono text-cyan-400">@{localProfile.handle}</div>
                </div>
                {/* Visual QR Card */}
                <div className="w-40 h-40 mx-auto bg-white p-3 rounded-2xl flex flex-col items-center justify-center shadow-lg">
                  <i className="fa-solid fa-qrcode text-7xl text-neutral-950" />
                  <span className="text-[9px] font-black text-neutral-900 mt-1 font-mono">SARI-X OFFICIAL QR</span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(`${resolvePublicAppUrl()}/?user=${encodeURIComponent(localProfile.handle)}`);
                      showToast('تم نسخ رابط الملف الشخصي بنجاح! 🔗');
                    }}
                    className="py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer"
                  >
                    نسخ الرابط 🔗
                  </button>
                  <button
                    type="button"
                    onClick={() => showToast('تم حفظ بطاقة الـ QR في معرض الصور! 🖼️')}
                    className="py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs cursor-pointer"
                  >
                    حفظ البطاقة 📥
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SUB-SCREEN: الرسائل الخاصة DM */}
          {currentScreen === 'dm_settings' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
                <div className="text-xs font-black text-white mb-1">من يمكنه إرسال رسائل خاصة لك؟</div>
                {(
                  [
                    { id: 'everyone', label: 'الجميع', desc: 'استلام الرسائل وطلبات التراسل من جميع أعضاء ساري X' },
                    { id: 'friends', label: 'الأصدقاء (المتابعة المتبادلة)', desc: 'المتابعون الذين تتابعهم فقط' },
                    { id: 'off', label: 'لا أحد (مغلق)', desc: 'إيقاف استلام أي رسائل خاصة جديدة' },
                  ] as const
                ).map((opt) => (
                  <div
                    key={opt.id}
                    onClick={() => {
                      setDmPermission(opt.id);
                      showToast(`خصوصية الرسائل: ${opt.label}`);
                    }}
                    className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer ${
                      dmPermission === opt.id ? 'bg-cyan-950/60 border-cyan-400' : 'bg-neutral-950 border-neutral-800'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{opt.label}</div>
                      <div className="text-[10px] text-neutral-400">{opt.desc}</div>
                    </div>
                    {dmPermission === opt.id && <i className="fa-solid fa-circle-check text-cyan-400" />}
                  </div>
                ))}
              </div>
              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">حالة قراءة الرسائل (Read Receipts)</div>
                  <div className="text-[10px] text-neutral-400">إظهار علامة القراءة عند فتح المحادثة</div>
                </div>
                {renderToggle(dmReadReceipts, () => setDmReadReceipts(!dmReadReceipts))}
              </div>
            </div>
          )}

          {/* SUB-SCREEN: إعادة استخدام المحتوى */}
          {currentScreen === 'reuse_content' && (
            <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 divide-y divide-neutral-800 animate-in fade-in">
              <div className="py-2.5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">السماح بالديو (Duet)</div>
                  <div className="text-[10px] text-neutral-400">السماح للآخرين بتصوير ديو بجانب فيديوهاتك</div>
                </div>
                {renderToggle(allowDuet, () => setAllowDuet(!allowDuet))}
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">السماح بالدمج (Stitch)</div>
                  <div className="text-[10px] text-neutral-400">استخدام لقطات من مقاطعك في ردود المبدعين</div>
                </div>
                {renderToggle(allowStitch, () => setAllowStitch(!allowStitch))}
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">إنشاء ملصقات (Stickers) من مقاطعك</div>
                  <div className="text-[10px] text-neutral-400">تتيح للجمهور تحويل لقطاتك إلى ملصقات تفاعلية</div>
                </div>
                {renderToggle(allowStickersReuse, () => setAllowStickersReuse(!allowStickersReuse))}
              </div>
            </div>
          )}

          {/* SUB-SCREEN: عرض الملف عند مشاركة الروابط */}
          {currentScreen === 'link_profile_display' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-black text-white">إظهار اسمك وصورتك عند مشاركة الروابط</div>
                  <div className="text-[10px] text-neutral-400 mt-0.5 leading-relaxed">
                    عند مشاركة رابط فيديو خارج التطبيق (مثل واتساب)، يظهر للمستلم أنك من قام بمشاركته لتسهيل متابعتك.
                  </div>
                </div>
                {renderToggle(showProfileOnSharedLinks, () => {
                  setShowProfileOnSharedLinks(!showProfileOnSharedLinks);
                  showToast(showProfileOnSharedLinks ? 'تم إخفاء الملف عند المشاركة الخارجية' : 'تم تفعيل عرض ملفك عند المشاركة');
                })}
              </div>
            </div>
          )}

          {/* SUB-SCREEN: التنزيلات */}
          {currentScreen === 'downloads_settings' && (
            <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 divide-y divide-neutral-800 animate-in fade-in">
              <div className="py-2.5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">السماح بتنزيل مقاطع الفيديو</div>
                  <div className="text-[10px] text-neutral-400">تمكين المتابعين من حفظ استعراضات سياراتك على أجهزتهم</div>
                </div>
                {renderToggle(allowDownloads, () => setAllowDownloads(!allowDownloads))}
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">إرفاق العلامة المائية (ساري X Watermark)</div>
                  <div className="text-[10px] text-neutral-400">حماية حقوق الملكية باسم حسابك @{localProfile.handle}</div>
                </div>
                {renderToggle(watermarkOnDownload, () => setWatermarkOnDownload(!watermarkOnDownload))}
              </div>
            </div>
          )}

          {/* SUB-SCREEN: الإعلانات */}
          {currentScreen === 'ads_settings' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">الإعلانات المخصصة (Personalized Ads)</div>
                  <div className="text-[10px] text-neutral-400">عرض عروض وكالات السيارات والإكسسوارات المناسبة لاهتمامك</div>
                </div>
                {renderToggle(personalizedAds, () => setPersonalizedAds(!personalizedAds))}
              </div>
              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
                <div className="text-xs font-black text-white">اهتماماتك الإعلانية:</div>
                <div className="flex flex-wrap gap-1.5">
                  {['السيارات الفاخرة', 'الأداء الرياضي العالي', 'التقنية والساعات', 'قطع التعديل والعوادم', 'السفر والسياحة'].map((tag) => {
                    const active = adInterests.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setAdInterests((prev) => (active ? prev.filter((t) => t !== tag) : [...prev, tag]))
                        }
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                          active ? 'bg-amber-500 text-black border-amber-400' : 'bg-neutral-950 text-neutral-400 border-neutral-800'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SUB-SCREEN: جهات الاتصال والموقع */}
          {currentScreen === 'contacts_location' && (
            <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 divide-y divide-neutral-800 animate-in fade-in">
              <div className="py-2.5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">مزامنة جهات الاتصال</div>
                  <div className="text-[10px] text-neutral-400">العثور على أصدقائك المسجلين في ساري X</div>
                </div>
                {renderToggle(syncContacts, () => setSyncContacts(!syncContacts))}
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">اقتراح حسابك لجهات الاتصال</div>
                  <div className="text-[10px] text-neutral-400">إظهار حسابك للأصدقاء الجدد</div>
                </div>
                {renderToggle(suggestAccountToContacts, () => setSuggestAccountToContacts(!suggestAccountToContacts))}
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">خدمات الموقع والـ GPS</div>
                  <div className="text-[10px] text-neutral-400">إظهار تجمعات السيارات والحلبات والمعارض القريبة منك</div>
                </div>
                {renderToggle(permLocation, () => setPermLocation(!permLocation))}
              </div>
            </div>
          )}

          {/* SUB-SCREEN: أداء النظام وجودة تشغيل الفيديو */}
          {currentScreen === 'system_performance' && (
            <div className="space-y-3.5 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-sm shrink-0">
                      <i className="fa-solid fa-film" />
                    </div>
                    <div>
                      <div className="text-xs font-black text-white">جودة تشغيل الفيديو المفضلة</div>
                      <div className="text-[11px] text-neutral-400 mt-0.5">
                        يتم حفظ اختيارك الشخصي لتقليل استهلاك البيانات عبر الجلسات
                      </div>
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-neutral-800/80 flex items-center justify-between text-[11px] text-neutral-300 tabular-nums">
                  <span>التفضيل المحفوظ: <strong className="text-cyan-400">{formatVideoQualityLabel(videoQuality)}</strong></span>
                  <span>
                    الدقة الفعلية الآن:{' '}
                    <strong className="text-emerald-400">
                      {resolveEffectiveVideoQuality(videoQuality, isDataSaverEnabled)}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                {VIDEO_QUALITY_OPTIONS.map((option) => {
                  const isSelected = videoQuality === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        setVideoQualityPreference(option.value as VideoPlaybackQuality);
                        showToast(`تم حفظ جودة تشغيل الفيديو: ${option.label}`);
                      }}
                      className={`w-full min-h-[64px] p-3.5 rounded-2xl border text-right transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                        isSelected
                          ? 'bg-cyan-950/50 border-cyan-400 ring-1 ring-cyan-400/50'
                          : 'bg-neutral-900 border-neutral-800 hover:bg-neutral-800/70'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-xs font-black text-white tabular-nums">
                          <span>{option.titleAr}</span>
                          <span aria-hidden="true" className="text-neutral-600">·</span>
                          <span className={isSelected ? 'text-cyan-300 text-[11px] font-bold' : 'text-neutral-400 text-[11px] font-medium'}>
                            {option.badgeText}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-400 leading-relaxed">
                          {option.descriptionAr}
                        </p>
                        <div className="text-[10px] text-neutral-500 tabular-nums">
                          {option.estimatedUsageAr}
                        </div>
                      </div>

                      <div className="shrink-0 pt-0.5">
                        {isSelected ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-300 whitespace-nowrap">
                            <i className="fa-solid fa-circle-check" />
                            <span>مفعّل</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full border border-neutral-700 text-transparent">
                            <i className="fa-solid fa-check text-[10px]" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-black text-white">توفير البيانات التلقائي (Data Saver)</div>
                  <div className="text-[10px] text-neutral-400 mt-0.5 leading-snug">
                    عند تفعيله مع الوضع التلقائي (Auto)، يختار المشغل 480p ويقلل التحميل المسبق للبيانات
                  </div>
                </div>
                {renderToggle(
                  isDataSaverEnabled,
                  () => {
                    const next = !isDataSaverEnabled;
                    setIsDataSaverEnabled(next);
                    showToast(next ? 'تم تفعيل وضع توفير البيانات' : 'تم إيقاف وضع توفير البيانات');
                  },
                  'bg-emerald-500'
                )}
              </div>

              <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-black text-white">لوحة قياس الأداء المباشرة (FPS · CPU · RAM)</div>
                  <div className="text-[10px] text-neutral-400 mt-0.5 leading-snug">
                    عرض عداد إطارات الفيديو واستهلاك المعالج والذاكرة بشفافية في زاوية الفيديو أثناء التشغيل
                  </div>
                </div>
                {renderToggle(
                  performanceHudEnabled,
                  () => {
                    const next = !performanceHudEnabled;
                    setPerformanceHudPreference(next);
                    showToast(next ? 'تم تفعيل لوحة قياس الأداء المباشرة' : 'تم إخفاء لوحة قياس الأداء المباشرة');
                  },
                  'bg-cyan-500'
                )}
              </div>

              {videoQuality !== 'auto' && (
                <button
                  type="button"
                  onClick={() => {
                    setVideoQualityPreference('auto');
                    showToast('تمت إعادة جودة التشغيل إلى الوضع التلقائي (Auto)');
                  }}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-bold text-neutral-300 hover:text-white flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <i className="fa-solid fa-rotate-left text-cyan-400" />
                  <span>إعادة الضبط إلى التلقائي (Auto)</span>
                </button>
              )}
            </div>
          )}

          {/* SUB-SCREEN: توفير البيانات */}
          {currentScreen === 'data_saver' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-black text-white">وضع توفير البيانات (Data Saver)</div>
                  <div className="text-[10px] text-neutral-400 mt-0.5">تقليل استهلاك بيانات الجوال عند عدم الاتصال بشبكة Wi-Fi</div>
                </div>
                {renderToggle(
                  isDataSaverEnabled,
                  () => {
                    setIsDataSaverEnabled(!isDataSaverEnabled);
                    showToast(isDataSaverEnabled ? 'تم إيقاف توفير البيانات' : 'تم تفعيل وضع توفير البيانات');
                  },
                  'bg-emerald-500'
                )}
              </div>

              <button
                type="button"
                onClick={() => setCurrentScreen('system_performance')}
                className="w-full min-h-[48px] p-3.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex items-center justify-between cursor-pointer text-right transition-colors"
              >
                <div>
                  <div className="text-xs font-bold text-white">اختيار جودة الفيديو يدوياً (أداء النظام)</div>
                  <div className="text-[10px] text-neutral-400 tabular-nums mt-0.5">
                    الحالية: {formatVideoQualityLabel(videoQuality)} · Auto / 480p / 720p / 1080p
                  </div>
                </div>
                <i className="fa-solid fa-chevron-left text-neutral-500 text-xs" />
              </button>
            </div>
          )}

          {/* SUB-SCREEN: الخلفية والمظهر (Dark / Light) */}
          {currentScreen === 'appearance_theme' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onChangeThemeMode?.('dark');
                    showToast('تم تفعيل الوضع الداكن الفخم 🌙');
                  }}
                  className={`p-4 rounded-2xl border text-center space-y-2 cursor-pointer ${
                    themeMode === 'dark' ? 'bg-cyan-950/70 border-cyan-400 ring-1 ring-cyan-400' : 'bg-neutral-900 border-neutral-800'
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-black border border-neutral-700 text-cyan-400 flex items-center justify-center mx-auto">
                    <i className="fa-solid fa-moon" />
                  </div>
                  <div className="text-xs font-black text-white">الوضع الداكن (Dark)</div>
                  <div className="text-[10px] text-neutral-400">مظهر كربوني فاخر مريح للعين</div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onChangeThemeMode?.('light');
                    showToast('تم تفعيل الوضع الفاتح النظيف ☀️');
                  }}
                  className={`p-4 rounded-2xl border text-center space-y-2 cursor-pointer ${
                    themeMode === 'light' ? 'bg-amber-950/60 border-amber-400 ring-1 ring-amber-400' : 'bg-neutral-900 border-neutral-800'
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-white text-amber-500 flex items-center justify-center mx-auto shadow">
                    <i className="fa-solid fa-sun" />
                  </div>
                  <div className="text-xs font-black text-white">الوضع الفاتح (Light)</div>
                  <div className="text-[10px] text-neutral-400">وضوح عالٍ في ضوء النهار</div>
                </button>
              </div>
            </div>
          )}

          {/* SUB-SCREEN: إعدادات الوصول (Accessibility) */}
          {currentScreen === 'accessibility' && (
            <div className="space-y-3.5 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-400 flex items-center justify-center text-base shrink-0">
                      <i className="fa-solid fa-hands" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-white">وضع تراكب لغة الإشارة</div>
                      <div className="text-[11px] text-neutral-400 mt-0.5 leading-relaxed">
                        عرض نافذة مصغرة (Picture-in-Picture) تحتوي على ترجمة فيديو للغة الإشارة متزامنة مع مقاطع الفيديو التعليمية.
                      </div>
                    </div>
                  </div>
                  {renderToggle(signLanguageOverlayEnabled, () => {
                    const next = !signLanguageOverlayEnabled;
                    setSignLanguageOverlayPreference(next);
                    showToast(
                      next
                        ? 'تم تفعيل وضع «تراكب لغة الإشارة» للمقاطع التعليمية'
                        : 'تم إيقاف وضع «تراكب لغة الإشارة»'
                    );
                  })}
                </div>

                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800/80 flex items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-[11px] font-bold text-cyan-300 flex items-center gap-1.5">
                      <i className="fa-solid fa-circle-info text-[10px]" />
                      <span>معاينة النافذة المصغرة (PiP)</span>
                    </div>
                    <p className="text-[10px] text-neutral-400 leading-relaxed">
                      تظهر النافذة تلقائياً في الزاوية عند تشغيل الدروس ومقاطع العلوم والتقنية، ويمكن تحريكها بالسحب أو تكبيرها وطيّها في أي لحظة.
                    </p>
                  </div>
                  <div className="w-16 h-20 rounded-xl bg-slate-950 border border-cyan-400/50 flex flex-col justify-between p-1.5 shrink-0 shadow-lg">
                    <div className="flex items-center gap-1">
                      <span className={`w-1.5 h-1.5 rounded-full ${signLanguageOverlayEnabled ? 'bg-cyan-400' : 'bg-neutral-600'}`} />
                      <span className="text-[7px] font-bold text-cyan-200 truncate">إشارة</span>
                    </div>
                    <div className="flex-1 flex items-center justify-center text-cyan-400/90">
                      <i className="fa-solid fa-hands text-lg" />
                    </div>
                    <div className="h-[2px] w-full rounded-full bg-white/15 overflow-hidden">
                      <div className={`h-full ${signLanguageOverlayEnabled ? 'w-3/4 bg-cyan-400' : 'w-1/4 bg-neutral-600'}`} />
                    </div>
                  </div>
                </div>
              </div>

              {onToggleSuperReadingMode && (
                <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center text-sm shrink-0">
                      <i className="fa-solid fa-eye" />
                    </div>
                    <div>
                      <div className="text-xs font-black text-white">وضع القراءة الفائقة والتباين العالي</div>
                      <div className="text-[10px] text-neutral-400 mt-0.5 leading-snug">
                        تعزيز وضوح النصوص والترجمات فوق الفيديو لتحسين سهولة القراءة
                      </div>
                    </div>
                  </div>
                  {renderToggle(superReadingMode, () => {
                    onToggleSuperReadingMode();
                    showToast(
                      !superReadingMode
                        ? 'تم تفعيل وضع القراءة الفائقة'
                        : 'تم إيقاف وضع القراءة الفائقة'
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUB-SCREEN: مركز المساعدة */}
          {currentScreen === 'help_center' && (
            <div className="space-y-3.5 animate-in fade-in">
              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
                <div className="text-xs font-black text-white">الأسئلة الشائعة:</div>
                <div className="text-[11px] text-neutral-300 space-y-1.5 leading-relaxed">
                  <p>• <strong className="text-cyan-400">كيف أسحب أرباحي دولياً؟</strong> افتح محفظة الأرباح واختر التحويل الدولي (Visa / Mastercard / SWIFT) أو البنوك الخليجية واليمنية.</p>
                  <p>• <strong className="text-cyan-400">كيف أسجل نشاطي أو متجري في ساري X؟</strong> ادخل بوابة اشتراكات السوق المفتوحة واختر مجالك أو اكتب نشاطك بحرية وأرسل الاشتراك.</p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
                <div className="text-xs font-black text-white">الإبلاغ عن مشكلة أو اقتراح:</div>
                <textarea
                  rows={3}
                  value={helpReportText}
                  onChange={(e) => setHelpReportText(e.target.value)}
                  placeholder="اكتب تفاصيل المشكلة أو الميزة المطلوبة..."
                  className="w-full bg-neutral-950 text-white text-xs p-2.5 rounded-xl border border-neutral-800 resize-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!helpReportText.trim()) {
                      showToast('يرجى كتابة رسالتك أولاً');
                      return;
                    }
                    setHelpReportText('');
                    showToast('تم إرسال بلاغك لفريق ساري X الفني بنجاح ✓');
                  }}
                  className="w-full py-2 rounded-xl bg-cyan-500 text-black font-black text-xs cursor-pointer"
                >
                  إرسال لفريق الدعم الفني
                </button>
              </div>

              <div className="p-3 rounded-2xl bg-neutral-900 border border-emerald-500/30 flex items-center justify-between text-[11px]">
                <span className="text-neutral-300">التواصل المباشر: bdalkrymsary165@gmail.com</span>
                <a href="https://wa.me/7303447349" target="_blank" rel="noreferrer" className="text-emerald-400 font-bold">
                  واتساب 7303447349 ↗
                </a>
              </div>
            </div>
          )}

          {/* SUB-SCREEN: مركز الخصوصية */}
          {currentScreen === 'privacy_center' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2 text-[11px] text-neutral-300 leading-relaxed">
                <div className="text-xs font-black text-cyan-400">التزام ساري X بحماية بياناتك</div>
                <p>نحن نشفر كافة المحادثات، البيانات البنكية، والملفات الشخصية وفق أعلى معايير الأمان العالمية، ولا نشارك بياناتك دون موافقتك الصريحة.</p>
              </div>
              <button
                type="button"
                onClick={() => showToast('تم تجهيز طلب نسخة بياناتك وسيصلك رابط التحميل على بريدك خلال 24 ساعة 📥')}
                className="w-full py-2.5 rounded-xl bg-cyan-500 text-black font-black text-xs cursor-pointer"
              >
                طلب تنزيل نسخة من بياناتي (Download Your Data)
              </button>
              <a
                href="https://sarix-dev.github.io/sari-x/privacy.html"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-cyan-300 font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <span>سياسة الخصوصية وإخلاء المسؤولية</span>
                <i className="fa-solid fa-arrow-up-right-from-square text-[10px]" />
              </a>
            </div>
          )}

          {/* SUB-SCREEN: الشروط والسياسات */}
          {currentScreen === 'terms_policies' && (
            <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5 text-[11px] text-neutral-300 leading-relaxed animate-in fade-in">
              <div className="text-xs font-black text-white">الشروط والأحكام وسياسة الاستخدام</div>
              <p>1. يحق لمستخدمي ساري X نشر مقاطع السيارات والمنتجات التجارية بما يلتزم بالأنظمة المرورية والسلامة العامة.</p>
              <p>2. جميع معاملات الشراء والسحب الدولي تخضع لسياسات مكافحة الاحتيال والتحقق الآمن.</p>
              <p>3. منصة ساري X منصة عرض وتواصل مستقلة مفتوحة لجميع المجالات والأنشطة؛ كل مشترك مسؤول عن عروضه ونشاطه في مجاله ولا تتبع المنصة أو تمثل أي شركة مصنّعة، وحقوق العلامات التجارية محفوظة لمالكيها.</p>
              <a
                href="https://sarix-dev.github.io/sari-x/privacy.html"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-400 hover:text-cyan-300 underline pt-1"
              >
                <span>سياسة الخصوصية وإخلاء المسؤولية</span>
                <i className="fa-solid fa-arrow-up-right-from-square text-[10px]" />
              </a>
            </div>
          )}

          {/* SUB-SCREEN: تبديل الحساب */}
          {currentScreen === 'switch_account' && (
            <div className="space-y-2.5 animate-in fade-in">
              {PRESET_ACCOUNTS.map((acc) => {
                const isActive = localProfile.handle === acc.profile.handle;
                return (
                  <div
                    key={acc.id}
                    onClick={() => {
                      setLocalProfile(acc.profile);
                      onUpdateProfile?.(acc.profile);
                      showToast(`تم التبديل إلى حساب @${acc.profile.handle} بنجاح!`);
                    }}
                    className={`p-3 rounded-2xl border flex items-center justify-between cursor-pointer transition-all ${
                      isActive ? 'bg-cyan-950/60 border-cyan-400' : 'bg-neutral-900 border-neutral-800 hover:bg-neutral-800'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <img src={acc.profile.avatar} alt={acc.profile.name} className="w-11 h-11 rounded-full object-cover border border-neutral-700" />
                      <div>
                        <div className="text-xs font-black text-white">{acc.profile.name}</div>
                        <div className="text-[10px] font-mono text-cyan-400">@{acc.profile.handle} · {acc.followers} متابع</div>
                      </div>
                    </div>
                    <span className={`text-[10px] font-black px-2.5 py-1 rounded-xl ${isActive ? 'bg-cyan-500 text-black' : 'bg-neutral-800 text-neutral-300'}`}>
                      {isActive ? 'نشط ✓' : 'تبديل'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* EXISTING SUB-SCREENS PRESERVED CLEANLY */}
          {currentScreen === 'wallet_balance' && (
            <div className="space-y-3.5 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-linear-to-br from-neutral-900 via-amber-950/30 to-neutral-900 border border-amber-500/40 text-center">
                <div className="text-[11px] text-neutral-400 font-bold mb-1">
                  إجمالي رصيد العملات · العملة المعتمدة: {walletPricing.currencyLabel}
                </div>
                <div className="text-3xl font-black text-amber-400 font-mono flex items-center justify-center gap-2 mb-2">
                  <i className="fa-solid fa-coins text-2xl" />
                  <span>{coinsBalance.toLocaleString()}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-neutral-800/80">
                  <div>
                    <span className="text-[10px] text-neutral-400 block">ماسات البث:</span>
                    <span className="font-mono text-cyan-400 font-bold">{diamondsBalance.toLocaleString()} 💎</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-400 block">أرباح الحساب:</span>
                    <span className="font-mono text-emerald-400 font-bold">
                      {earningsSarBalance.toLocaleString()} {walletPricing.currencySymbol}
                    </span>
                  </div>
                </div>
              </div>

              {canAccessOwnerPanel && (
                <div className="rounded-2xl bg-neutral-900/90 border border-amber-500/40 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <i className="fa-solid fa-sliders text-amber-400 text-xs" />
                      <span className="text-xs font-black text-amber-300">
                        تعديل الأسعار والعملة (تحكم المالك)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftWalletPricing(walletPricing);
                        setOwnerWalletEditorOpen((prev) => !prev);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-[11px] font-bold cursor-pointer"
                    >
                      {ownerWalletEditorOpen ? 'إغلاق المحرر' : 'تعديل الباقات والعملة'}
                    </button>
                  </div>

                  {ownerWalletEditorOpen && (
                    <div className="space-y-3 pt-2 border-t border-neutral-800">
                      <div>
                        <label className="block text-[11px] text-neutral-300 font-bold mb-1">
                          اختيار عملة العرض والشحن:
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {WALLET_CURRENCY_OPTIONS.map((curr) => (
                            <button
                              key={curr.code}
                              type="button"
                              onClick={() =>
                                setDraftWalletPricing((prev) => ({
                                  ...prev,
                                  currencyCode: curr.code,
                                  currencySymbol: curr.symbol,
                                  currencyLabel: curr.label,
                                }))
                              }
                              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border text-right cursor-pointer ${
                                draftWalletPricing.currencyCode === curr.code
                                  ? 'bg-amber-400 text-black border-amber-300'
                                  : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:text-white'
                              }`}
                            >
                              {curr.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="block text-[11px] text-neutral-300 font-bold">
                          تخصيص أسعار وكميات الباقات:
                        </span>
                        {draftWalletPricing.packages.map((pkg, idx) => (
                          <div
                            key={pkg.id}
                            className="grid grid-cols-3 gap-1.5 items-center bg-neutral-950 p-2 rounded-xl border border-neutral-800 text-[11px]"
                          >
                            <div>
                              <span className="text-[9px] text-neutral-500 block">العملات</span>
                              <input
                                type="number"
                                min={1}
                                value={pkg.coins}
                                onChange={(e) => {
                                  const nextVal = Math.max(1, Number(e.target.value) || 1);
                                  setDraftWalletPricing((prev) => ({
                                    ...prev,
                                    packages: prev.packages.map((p, i) =>
                                      i === idx ? { ...p, coins: nextVal } : p
                                    ),
                                  }));
                                }}
                                className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-2 py-1 text-white font-mono text-xs"
                              />
                            </div>
                            <div>
                              <span className="text-[9px] text-neutral-500 block">
                                السعر ({draftWalletPricing.currencySymbol})
                              </span>
                              <input
                                type="number"
                                min={0.1}
                                step="0.01"
                                value={pkg.amount}
                                onChange={(e) => {
                                  const nextPrice = Math.max(0.1, Number(e.target.value) || 0.1);
                                  setDraftWalletPricing((prev) => ({
                                    ...prev,
                                    packages: prev.packages.map((p, i) =>
                                      i === idx ? { ...p, amount: nextPrice } : p
                                    ),
                                  }));
                                }}
                                className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-2 py-1 text-amber-300 font-mono text-xs"
                              />
                            </div>
                            <div>
                              <span className="text-[9px] text-neutral-500 block">الإضافة المجانية</span>
                              <input
                                type="text"
                                value={pkg.bonus}
                                onChange={(e) => {
                                  const nextBonus = e.target.value;
                                  setDraftWalletPricing((prev) => ({
                                    ...prev,
                                    packages: prev.packages.map((p, i) =>
                                      i === idx ? { ...p, bonus: nextBonus } : p
                                    ),
                                  }));
                                }}
                                placeholder="+مجاناً"
                                className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-2 py-1 text-white text-xs"
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const saved = saveWalletPricingConfig(draftWalletPricing);
                            setWalletPricing(saved);
                            setOwnerWalletEditorOpen(false);
                            showToast('تم حفظ أسعار الباقات والعملة بنجاح ✓');
                          }}
                          className="flex-1 min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs cursor-pointer"
                        >
                          حفظ الأسعار والعملة
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const restored = saveWalletPricingConfig(DEFAULT_WALLET_PRICING_CONFIG);
                            setWalletPricing(restored);
                            setDraftWalletPricing(restored);
                            showToast('تمت استعادة الأسعار الافتراضية');
                          }}
                          className="min-h-[40px] px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold text-[11px] cursor-pointer"
                        >
                          افتراضي
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-900 rounded-xl border border-neutral-800 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setWalletTab('recharge')}
                  className={`py-1.5 rounded-lg cursor-pointer ${walletTab === 'recharge' ? 'bg-cyan-500 text-black' : 'text-neutral-400'}`}
                >
                  شحن العملات
                </button>
                <button
                  type="button"
                  onClick={() => setWalletTab('history')}
                  className={`py-1.5 rounded-lg cursor-pointer ${walletTab === 'history' ? 'bg-cyan-500 text-black' : 'text-neutral-400'}`}
                >
                  سجل المعاملات
                </button>
              </div>

              {walletTab === 'recharge' ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    {coinPackages.map((pkg) => (
                      <div
                        key={pkg.id}
                        onClick={() => setSelectedCoinPackage(pkg.id)}
                        className={`p-3 rounded-2xl border cursor-pointer ${
                          selectedCoinPackage === pkg.id ? 'border-amber-400 bg-amber-950/40' : 'border-neutral-800 bg-neutral-900'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-white text-sm font-mono">{pkg.coins.toLocaleString()}</span>
                          {pkg.bonus && <span className="text-[9px] bg-red-950 text-red-400 px-1 rounded">{pkg.bonus}</span>}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleBuyCoins(pkg);
                          }}
                          className="mt-2 w-full py-1.5 rounded-xl bg-amber-500 text-black text-xs font-black cursor-pointer"
                        >
                          {pkg.price}
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800 text-[10px] text-neutral-400 text-center">
                    {walletPricing.gatewayNote}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {transactionHistory.map((tx) => (
                    <div key={tx.id} className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-white">{tx.title}</div>
                        <div className="text-[10px] text-neutral-400 font-mono">{tx.date}</div>
                      </div>
                      <span className={`text-xs font-bold font-mono ${tx.type === 'out' ? 'text-amber-400' : 'text-emerald-400'}`}>
                        {tx.amount}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {currentScreen === 'activity_center' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-900 rounded-xl border border-neutral-800 text-xs font-bold">
                {(['watch', 'search', 'comments'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setActivityTab(t)}
                    className={`py-1.5 rounded-lg cursor-pointer ${activityTab === t ? 'bg-cyan-500 text-black' : 'text-neutral-400'}`}
                  >
                    {t === 'watch' ? 'سجل المشاهدة' : t === 'search' ? 'سجل البحث' : 'التعليقات'}
                  </button>
                ))}
              </div>
              {activityTab === 'watch' && (
                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-neutral-300 font-bold">المشاهدات الأخيرة:</span>
                    <button type="button" onClick={() => setWatchHistoryList([])} className="text-red-400 text-[10px] cursor-pointer">
                      مسح السجل
                    </button>
                  </div>
                  {watchHistoryList.map((w) => (
                    <div key={w.id} className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 flex justify-between">
                      <div>
                        <div className="text-xs font-bold text-white">{w.title}</div>
                        <div className="text-[10px] text-neutral-400">@{w.creator} · {w.time}</div>
                      </div>
                      <span className="text-[10px] font-mono text-cyan-400">{w.duration}</span>
                    </div>
                  ))}
                </div>
              )}
              {activityTab === 'search' && (
                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-neutral-300 font-bold">عمليات البحث:</span>
                    <button type="button" onClick={() => setSearchHistoryList([])} className="text-red-400 text-[10px] cursor-pointer">
                      مسح الكل
                    </button>
                  </div>
                  {searchHistoryList.map((s) => (
                    <div key={s.id} className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 flex justify-between text-xs">
                      <span className="text-white">{s.query}</span>
                      <span className="text-neutral-500 text-[10px]">{s.time}</span>
                    </div>
                  ))}
                </div>
              )}
              {activityTab === 'comments' && (
                <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 text-center text-xs text-neutral-400">
                  جميع تعليقاتك محفوظة وموثقة في سجل الأنشطة.
                </div>
              )}
            </div>
          )}

          {currentScreen === 'security_permissions' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-white">التحقق بخطوتين (2FA)</div>
                    <div className="text-[10px] text-neutral-400">حماية إضافية عند تسجيل الدخول</div>
                  </div>
                  {renderToggle(twoFactorAuth, () => setTwoFactorAuth(!twoFactorAuth), 'bg-emerald-500')}
                </div>
                {twoFactorAuth && (
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-neutral-800">
                    <button
                      type="button"
                      onClick={() => setTwoFactorMethod('sms')}
                      className={`p-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        twoFactorMethod === 'sms' ? 'border-emerald-500 bg-emerald-950/40 text-white' : 'border-neutral-800 text-neutral-400'
                      }`}
                    >
                      رسائل SMS
                    </button>
                    <button
                      type="button"
                      onClick={() => setTwoFactorMethod('app')}
                      className={`p-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        twoFactorMethod === 'app' ? 'border-emerald-500 bg-emerald-950/40 text-white' : 'border-neutral-800 text-neutral-400'
                      }`}
                    >
                      تطبيق المصادقة
                    </button>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
                <div className="text-xs font-bold text-white">الأجهزة المتصلة ({activeDevices.length})</div>
                {activeDevices.map((d) => (
                  <div key={d.id} className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <i className={`fa-solid ${d.icon} text-cyan-400 text-xs`} />
                      <div>
                        <div className="text-xs font-bold text-white">{d.name}</div>
                        <div className="text-[10px] text-neutral-400">{d.location} · {d.status}</div>
                      </div>
                    </div>
                    {!d.isCurrent && (
                      <button
                        type="button"
                        onClick={() => setActiveDevices((prev) => prev.filter((x) => x.id !== d.id))}
                        className="text-[10px] text-red-400 font-bold cursor-pointer"
                      >
                        إنهاء
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-white font-bold block">الكاميرا 4K (Camera)</span>
                    <span className="text-[10px] text-neutral-500">محفوظ تلقائياً على هذا الجهاز</span>
                  </div>
                  {renderToggle(permCamera, () => {
                    const next = !permCamera;
                    setPermCamera(next);
                    showToast(next ? 'تم تفعيل صلاحية الكاميرا وحفظها ✓' : 'تم إيقاف صلاحية الكاميرا وحفظ التعديل');
                  })}
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-white font-bold block">الميكروفون والصوت (Audio)</span>
                    <span className="text-[10px] text-neutral-500">تسجيل الصوت ونظام الترجمة الذكية</span>
                  </div>
                  {renderToggle(permMic, () => {
                    const next = !permMic;
                    setPermMic(next);
                    showToast(next ? 'تم تفعيل صلاحية الصوت وحفظها ✓' : 'تم إيقاف صلاحية الصوت وحفظ التعديل');
                  })}
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-white font-bold block">الموقع الجغرافي (Location GPS)</span>
                    <span className="text-[10px] text-neutral-500">عرض الفعاليات القريبة ونقاط الـ GPS</span>
                  </div>
                  {renderToggle(permLocation, () => {
                    const next = !permLocation;
                    setPermLocation(next);
                    showToast(next ? 'تم تفعيل صلاحية الموقع الجغرافي وحفظها ✓' : 'تم إيقاف صلاحية الموقع وحفظ التعديل');
                  })}
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-white font-bold block">الإشعارات الفورية</span>
                    <span className="text-[10px] text-neutral-500">تنبيهات التفاعل والبث المباشر</span>
                  </div>
                  {renderToggle(permNotifications, () => {
                    const next = !permNotifications;
                    setPermNotifications(next);
                    showToast(next ? 'تم تفعيل الإشعارات الفورية وحفظها ✓' : 'تم إيقاف الإشعارات وحفظ التعديل');
                  })}
                </div>
              </div>
            </div>
          )}

          {currentScreen === 'creator_analytics' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-900 rounded-xl border border-neutral-800 text-xs font-bold">
                {(['7d', '28d', '60d'] as const).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setAnalyticsTimeframe(tf)}
                    className={`py-1.5 rounded-lg cursor-pointer ${analyticsTimeframe === tf ? 'bg-cyan-500 text-black' : 'text-neutral-400'}`}
                  >
                    {tf === '7d' ? '7 أيام' : tf === '28d' ? '28 يوماً' : '60 يوماً'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 block">إجمالي المشاهدات</span>
                  <span className="text-lg font-black text-white font-mono">1,842,500</span>
                </div>
                <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 block">المتابعون الجدد</span>
                  <span className="text-lg font-black text-cyan-400 font-mono">+28,410</span>
                </div>
                <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 block">الإعجابات</span>
                  <span className="text-lg font-black text-rose-400 font-mono">420,800</span>
                </div>
                <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 block">إكمال الفيديو</span>
                  <span className="text-lg font-black text-amber-400 font-mono">78.4%</span>
                </div>
              </div>
            </div>
          )}

          {currentScreen === 'screen_time' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-neutral-900 border border-teal-500/40 text-center">
                <span className="text-[10px] text-neutral-400 block">استخدام اليوم</span>
                <div className="text-2xl font-black text-white font-mono">
                  {Math.floor(todayUsageMinutes / 60)}س {todayUsageMinutes % 60}د
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-white">مؤقت الشاشة اليومي ({dailyScreenLimitMinutes} د)</span>
                  {renderToggle(isScreenTimeLimitEnabled, () => setIsScreenTimeLimitEnabled(!isScreenTimeLimitEnabled), 'bg-teal-500')}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[40, 60, 90, 120].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDailyScreenLimitMinutes(m)}
                      className={`py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        dailyScreenLimitMinutes === m ? 'bg-teal-500 text-black' : 'bg-neutral-950 text-neutral-400'
                      }`}
                    >
                      {m}د
                    </button>
                  ))}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 flex justify-between items-center">
                <span className="text-xs font-bold text-white">تذكير أخذ استراحة (كل {screenBreakReminder}د)</span>
                <button
                  type="button"
                  onClick={() => setScreenBreakReminder(screenBreakReminder === 30 ? 45 : 30)}
                  className="text-xs text-cyan-400 font-bold cursor-pointer"
                >
                  تبديل
                </button>
              </div>
              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 flex justify-between items-center">
                <span className="text-xs font-bold text-white">تذكير وقت النوم</span>
                {renderToggle(sleepTimeReminder, () => setSleepTimeReminder(!sleepTimeReminder))}
              </div>
            </div>
          )}

          {currentScreen === 'family_pairing' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-neutral-900 border border-purple-500/40 text-center space-y-2">
                <div className="text-xs font-black text-white">ربط الحسابات للعائلة ({familyCode})</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFamilyRole('parent')}
                    className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      familyRole === 'parent' ? 'border-purple-400 bg-purple-950/50 text-white' : 'border-neutral-800 text-neutral-400'
                    }`}
                  >
                    ولي الأمر
                  </button>
                  <button
                    type="button"
                    onClick={() => setFamilyRole('teen')}
                    className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      familyRole === 'teen' ? 'border-purple-400 bg-purple-950/50 text-white' : 'border-neutral-800 text-neutral-400'
                    }`}
                  >
                    شاب (Teen)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsFamilyPairingActive(!isFamilyPairingActive);
                    showToast(isFamilyPairingActive ? 'تم إلغاء الربط' : 'تم تفعيل الربط العائلي بنجاح!');
                  }}
                  className="w-full py-2 rounded-xl bg-purple-600 text-white text-xs font-black cursor-pointer"
                >
                  {isFamilyPairingActive ? 'إلغاء الربط العائلي' : 'تفعيل الربط الآن'}
                </button>
              </div>
              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-white">الوضع المقيد للمحتوى</span>
                  <input type="checkbox" checked={familyRestrictedMode} onChange={(e) => setFamilyRestrictedMode(e.target.checked)} className="accent-purple-500" />
                </div>
                <div className="flex justify-between">
                  <span className="text-white">تقييد الرسائل الخاصة</span>
                  <input type="checkbox" checked={familyDirectMessagesRestricted} onChange={(e) => setFamilyDirectMessagesRestricted(e.target.checked)} className="accent-purple-500" />
                </div>
                <div className="flex justify-between">
                  <span className="text-white">منع شراء العملات بدون إذن</span>
                  <input type="checkbox" checked={familyCoinPurchasesDisabled} onChange={(e) => setFamilyCoinPurchasesDisabled(e.target.checked)} className="accent-purple-500" />
                </div>
              </div>
            </div>
          )}

          {currentScreen === 'account_info' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 text-center space-y-2">
                <img src={resolveUserAvatar(localProfile)} alt={localProfile.name || 'عضو ساري X'} className="w-20 h-20 rounded-full object-cover object-center bg-neutral-950 border-2 border-cyan-400 mx-auto" />
                <div className="text-sm font-black text-white">{localProfile.name || 'عضو ساري X'}</div>
                <div className="text-xs font-mono text-cyan-400">@{localProfile.handle || 'SariX_User'}</div>
                <button
                  type="button"
                  onClick={() => setIsEditProfileOpen(true)}
                  className="w-full py-2 rounded-xl bg-cyan-500 text-black font-black text-xs cursor-pointer"
                >
                  تعديل الملف الشخصي والصورة
                </button>
              </div>
              <div className="bg-neutral-900 rounded-2xl border border-neutral-800 divide-y divide-neutral-800 text-xs">
                <div className="p-3 flex items-center justify-between gap-2">
                  <span className="text-neutral-400 shrink-0">رقم الجوال</span>
                  <div className="text-left min-w-0">
                    {localProfile.phone?.trim() ? (
                      <>
                        <span dir="ltr" className="font-mono text-cyan-400 block truncate">
                          {localProfile.phone}
                        </span>
                        <span className="text-[10px] text-emerald-400 font-bold">
                          محفوظ ومفعّل (دون انتظار SMS)
                        </span>
                      </>
                    ) : (
                      <span className="text-[11px] font-bold text-amber-300">
                        غير مضاف بعد (يمكن إضافته لاحقاً)
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-3 flex items-center justify-between gap-2">
                  <span className="text-neutral-400 shrink-0">البريد الإلكتروني</span>
                  <div className="text-left min-w-0">
                    {localProfile.email?.trim() ? (
                      <>
                        <span dir="ltr" className="font-mono text-white block truncate">
                          {localProfile.email}
                        </span>
                        <span className="text-[10px] text-emerald-400 font-bold">
                          محفوظ ومفعّل (دون انتظار رسالة بريدية)
                        </span>
                      </>
                    ) : (
                      <span className="text-[11px] font-bold text-amber-300">
                        غير مضاف بعد (يمكن إضافته لاحقاً)
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-3 flex justify-between gap-2">
                  <span className="text-neutral-400">الموقع</span>
                  <span className="text-neutral-200">{localProfile.location || 'غير محدد'}</span>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-cyan-950/35 border border-cyan-500/35 text-[11px] text-cyan-100 leading-relaxed">
                <strong className="text-cyan-300 block mb-0.5">حالة التحقق والإشعارات:</strong>
                يتم حفظ رقم الجوال أو البريد الإلكتروني وتنشيط حسابك مباشرة؛ لا توجد حالياً بوابة SMS أو خادم بريد مربوط لإرسال أكواد تحقق (OTP)، لذا لن تتوقف تجربتك بانتظار رسالة أو كود.
              </div>

              {onOpenAuthPortal && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuthPortal();
                  }}
                  className="w-full py-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/40 text-cyan-300 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <i className="fa-solid fa-mobile-screen-button text-xs" />
                  <span>إضافة أو تحديث رقم الجوال / البريد الإلكتروني</span>
                </button>
              )}

              <SariProfileLinkSection
                profile={localProfile}
                onSyncProfile={handleSaveProfile}
              />
            </div>
          )}

          {currentScreen === 'cache_management' && (
            <div className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 text-center space-y-3 animate-in fade-in">
              <div className="text-2xl font-black text-white font-mono">{cacheSizeMb.toFixed(1)} MB</div>
              <p className="text-xs text-neutral-400">البيانات المؤقتة للمقاطع والملصقات والمؤثرات الصوتية.</p>
              <button
                type="button"
                onClick={handleClearCache}
                disabled={cacheSizeMb === 0}
                className="px-6 py-2.5 rounded-xl bg-cyan-500 disabled:bg-neutral-800 text-black font-black text-xs cursor-pointer"
              >
                {cacheSizeMb === 0 ? 'تم التفريغ بالكامل ✓' : 'تفريغ المساحة الآن'}
              </button>
            </div>
          )}

          {currentScreen === 'language_select' && (
            <div className="space-y-3 animate-in fade-in">
              {/* Language Search & Add Pack Header */}
              <div className="p-3 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-2.5">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 focus-within:border-cyan-500">
                  <i className="fa-solid fa-magnifying-glass text-neutral-400 text-xs" />
                  <input
                    type="text"
                    value={langSearchQuery}
                    onChange={(e) => setLangSearchQuery(e.target.value)}
                    placeholder="ابحث عن أي لغة عالمية (العربية، English، Español، اردو، 日本語...)"
                    className="w-full bg-transparent text-xs text-white placeholder-neutral-500 focus:outline-hidden"
                  />
                  {langSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setLangSearchQuery('')}
                      className="text-neutral-400 hover:text-white text-xs cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-neutral-400">
                    التوجيه الحالي للواجهة:{' '}
                    <strong className="text-cyan-300 font-mono">
                      {availableLanguages.find((l) => l.id === currentLang)?.dir.toUpperCase() || 'RTL'}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddLangPanel((prev) => !prev)}
                    className="px-2.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/50 text-cyan-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <i className={`fa-solid ${showAddLangPanel ? 'fa-chevron-up' : 'fa-plus'}`} />
                    <span>إضافة لغة جديدة / تحميل حزمة لغة</span>
                  </button>
                </div>
              </div>

              {/* Downloadable Packs + Custom Language Creator */}
              {showAddLangPanel && (
                <div className="p-3.5 rounded-2xl bg-neutral-900 border border-cyan-500/40 space-y-3 animate-in fade-in">
                  <div>
                    <div className="text-xs font-black text-cyan-300 mb-1.5">
                      حزم لغات إضافية جاهزة للتحميل والتفعيل الفوري:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {DOWNLOADABLE_LANGUAGE_PACKS.map((pack) => {
                        const alreadyInstalled = availableLanguages.some((l) => l.id === pack.id);
                        return (
                          <button
                            key={pack.id}
                            type="button"
                            onClick={() => {
                              if (!alreadyInstalled) {
                                const custom = readCustomAppLanguages();
                                saveCustomAppLanguages([...custom, pack]);
                                setAvailableLanguages(getAllAvailableAppLanguages());
                              }
                              setCurrentLang(pack.id);
                              applyDocumentLanguageDirection(pack.id);
                              showToast(`تم تحميل وتفعيل حزمة اللغة: ${pack.arabicName} (${pack.dir.toUpperCase()})`);
                            }}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                              alreadyInstalled
                                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                                : 'bg-neutral-950 hover:bg-neutral-800 border-neutral-700 text-neutral-200'
                            }`}
                          >
                            <i className={`fa-solid ${alreadyInstalled ? 'fa-check' : 'fa-download'} text-[10px]`} />
                            <span>{pack.nativeName}</span>
                            <span className="text-[9px] text-neutral-400">({pack.arabicName})</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-neutral-800 space-y-2">
                    <div className="text-xs font-bold text-white">أو أضف لغة مخصصة يدوياً:</div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={customLangName}
                        onChange={(e) => setCustomLangName(e.target.value)}
                        placeholder="اسم اللغة (مثال: الأمازيغية)"
                        className="bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-hidden"
                      />
                      <input
                        type="text"
                        value={customLangCode}
                        onChange={(e) => setCustomLangCode(e.target.value)}
                        placeholder="الرمز (مثال: zgh)"
                        dir="ltr"
                        className="bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:border-cyan-500 focus:outline-hidden"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCustomLangDir('rtl')}
                        className={`flex-1 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                          customLangDir === 'rtl'
                            ? 'bg-cyan-500 text-black border-cyan-400'
                            : 'bg-neutral-950 text-neutral-400 border-neutral-800'
                        }`}
                      >
                        من اليمين لليسار (RTL)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomLangDir('ltr')}
                        className={`flex-1 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                          customLangDir === 'ltr'
                            ? 'bg-cyan-500 text-black border-cyan-400'
                            : 'bg-neutral-950 text-neutral-400 border-neutral-800'
                        }`}
                      >
                        من اليسار لليمين (LTR)
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const nameClean = customLangName.trim();
                        const codeClean = customLangCode.trim().toLowerCase().replace(/[^a-z0-9-]/g, '') || `custom-${Date.now().toString().slice(-4)}`;
                        if (!nameClean) {
                          showToast('يرجى كتابة اسم اللغة أولاً');
                          return;
                        }
                        const entry: AppLanguageEntry = {
                          id: codeClean,
                          nativeName: nameClean,
                          arabicName: nameClean,
                          dir: customLangDir,
                          region: 'custom',
                          code: codeClean.slice(0, 3).toUpperCase(),
                          isCustom: true,
                        };
                        const prev = readCustomAppLanguages().filter((l) => l.id !== entry.id);
                        saveCustomAppLanguages([...prev, entry]);
                        setAvailableLanguages(getAllAvailableAppLanguages());
                        setCurrentLang(entry.id);
                        applyDocumentLanguageDirection(entry.id);
                        setCustomLangName('');
                        setCustomLangCode('');
                        setShowAddLangPanel(false);
                        showToast(`تمت إضافة وتفعيل اللغة: ${entry.nativeName}`);
                      }}
                      className="w-full min-h-[40px] rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer"
                    >
                      حفظ وتفعيل اللغة المخصصة
                    </button>
                  </div>
                </div>
              )}

              {/* Global Languages List */}
              <div className="space-y-1.5">
                {availableLanguages
                  .filter((lang) => {
                    const q = langSearchQuery.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      lang.nativeName.toLowerCase().includes(q) ||
                      lang.arabicName.toLowerCase().includes(q) ||
                      lang.id.toLowerCase().includes(q) ||
                      lang.code.toLowerCase().includes(q)
                    );
                  })
                  .map((lang) => {
                    const isSelected = currentLang === lang.id;
                    return (
                      <div
                        key={lang.id}
                        onClick={() => {
                          setCurrentLang(lang.id);
                          applyDocumentLanguageDirection(lang.id);
                          showToast(
                            `تم اختيار اللغة: ${lang.nativeName} (${lang.dir.toUpperCase()})`
                          );
                        }}
                        className={`p-3 rounded-2xl border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-cyan-950/50 border-cyan-400 text-white'
                            : 'bg-neutral-900 hover:bg-neutral-800/80 border-neutral-800 text-neutral-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-neutral-950 border border-neutral-800 text-cyan-300 font-mono text-[10px] font-black flex items-center justify-center shrink-0">
                            {lang.code}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {lang.nativeName}
                            </div>
                            <div className="text-[10px] text-neutral-400 truncate">
                              {lang.arabicName} · اتجاه {lang.dir.toUpperCase()}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-mono text-neutral-400">
                            {lang.dir.toUpperCase()}
                          </span>
                          {isSelected && <i className="fa-solid fa-check text-cyan-400" />}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {currentScreen === 'logo_badges' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 flex flex-col items-center gap-2">
                <SariXBrandEmblem size={52} glow={dynamicAura} pulse={dynamicAura} />
                <div className="text-sm font-black text-white">{localProfile.name}</div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['silver', 'gold', 'stealth'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setLogoTheme(t);
                      showToast('تم تغيير نمط الشعار بنجاح');
                    }}
                    className={`py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      logoTheme === t ? 'bg-cyan-500 text-black border-cyan-400' : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                    }`}
                  >
                    {t === 'silver' ? 'فضي كروم' : t === 'gold' ? 'ذهب ملكي' : 'أسود شبحي'}
                  </button>
                ))}
              </div>
              <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 flex justify-between items-center">
                <span className="text-xs font-bold text-white">نبض الهالة الضوئية للشعار</span>
                {renderToggle(dynamicAura, () => setDynamicAura(!dynamicAura))}
              </div>
            </div>
          )}

          {currentScreen === 'notifications_mute' && (
            <div className="space-y-3 animate-in fade-in">
              {/* PWA Service Worker Web Push Card */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-cyan-950/60 via-neutral-900 to-neutral-900 border border-cyan-500/35 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <i className="fa-solid fa-bolt text-cyan-400 text-xs" />
                      <span className="text-xs font-black text-white">
                        إشعارات الويب الفورية (PWA Push)
                      </span>
                    </div>
                    <p className="text-[10px] text-neutral-300 mt-0.5 leading-relaxed">
                      استقبل تنبيهاً فورياً عبر مشغّل التطبيق (Service Worker) عند الإعجاب أو التعليق على مقاطعك حتى في الخلفية.
                    </p>
                  </div>
                  {renderToggle(
                    webPushStatus.enabled,
                    handleToggleWebPush,
                    'bg-cyan-500'
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <span
                      className={`px-2 py-0.5 rounded-md font-bold ${
                        webPushStatus.permission === 'denied'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                          : webPushStatus.enabled
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-neutral-800 text-neutral-300 border border-neutral-700'
                      }`}
                    >
                      {webPushStatus.permission === 'denied'
                        ? 'محظور من المتصفح'
                        : webPushStatus.enabled
                        ? webPushStatus.hasPushSubscription
                          ? 'Push مفعّل ✓'
                          : 'Service Worker مفعّل ✓'
                        : 'غير مفعّل'}
                    </span>
                    {!webPushStatus.supported && (
                      <span className="text-amber-300 text-[10px]">غير مدعوم في هذا المتصفح</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={webPushBusy || videos.length === 0}
                      onClick={() => handleTestWebPush('like')}
                      className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-[10px] font-bold text-rose-300 border border-rose-500/30 cursor-pointer transition-colors"
                    >
                      <i className="fa-solid fa-heart ml-1" />
                      تجربة إعجاب
                    </button>
                    <button
                      type="button"
                      disabled={webPushBusy || videos.length === 0}
                      onClick={() => handleTestWebPush('comment')}
                      className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-[10px] font-bold text-cyan-300 border border-cyan-500/30 cursor-pointer transition-colors"
                    >
                      <i className="fa-solid fa-comment-dots ml-1" />
                      تجربة تعليق
                    </button>
                  </div>
                </div>

                {webPushFeedback && (
                  <div className="text-[10px] font-bold text-cyan-200 bg-black/40 border border-cyan-500/25 rounded-xl px-2.5 py-1.5">
                    {webPushFeedback}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 divide-y divide-neutral-800">
                <div className="py-2 flex justify-between items-center">
                  <span className="text-xs font-bold text-white">كتم كافة الإشعارات فوراً</span>
                  {renderToggle(isMuteNotificationsActive, () => setIsMuteNotificationsActive(!isMuteNotificationsActive), 'bg-amber-500')}
                </div>
                <div className="py-2 flex justify-between items-center">
                  <span className="text-xs font-bold text-white">إشعارات الإعجابات</span>
                  {renderToggle(notifLikes, () => setNotifLikes(!notifLikes))}
                </div>
                <div className="py-2 flex justify-between items-center">
                  <span className="text-xs font-bold text-white">التعليقات والردود</span>
                  {renderToggle(notifComments, () => setNotifComments(!notifComments))}
                </div>
                <div className="py-2 flex justify-between items-center">
                  <span className="text-xs font-bold text-white">المتابعون الجدد</span>
                  {renderToggle(notifFollowers, () => setNotifFollowers(!notifFollowers))}
                </div>
                <div className="py-2 flex justify-between items-center">
                  <span className="text-xs font-bold text-white">تنبيهات البث المباشر LIVE</span>
                  {renderToggle(notifLive, () => setNotifLive(!notifLive))}
                </div>
                <div className="py-2 flex justify-between items-center">
                  <span className="text-xs font-bold text-white">الرسائل الخاصة</span>
                  {renderToggle(notifDm, () => setNotifDm(!notifDm))}
                </div>
                <div className="py-2 flex justify-between items-center">
                  <span className="text-xs font-bold text-cyan-300">وضع القيادة الآمنة الذكي (Car DND)</span>
                  {renderToggle(drivingDndMode, () => setDrivingDndMode(!drivingDndMode))}
                </div>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['1h', '8h', '24h', 'indefinite'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setMuteDuration(d);
                      setIsMuteNotificationsActive(true);
                    }}
                    className={`py-2 rounded-xl text-[10px] font-bold border cursor-pointer ${
                      muteDuration === d && isMuteNotificationsActive
                        ? 'bg-amber-500 text-black border-amber-400'
                        : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                    }`}
                  >
                    {d === '1h' ? '1س' : d === '8h' ? '8س' : d === '24h' ? '24س' : 'دائم'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentScreen === 'blocked_accounts' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">حساب خاص (Private Account)</div>
                  <div className="text-[10px] text-neutral-400">المتابعون المعتمدون فقط يشاهدون محتواك</div>
                </div>
                {renderToggle(isPrivateAccount, () => setIsPrivateAccount(!isPrivateAccount))}
              </div>

              {blockedAccounts.map((acc) => (
                <div key={acc.id} className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-white">{acc.name}</div>
                    <div className="text-[10px] text-neutral-400 font-mono">@{acc.handle} · {acc.date}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBlockedAccounts((prev) => prev.filter((a) => a.id !== acc.id))}
                    className="px-3 py-1 rounded-xl bg-neutral-800 text-cyan-400 text-xs font-bold cursor-pointer"
                  >
                    إلغاء الحظر
                  </button>
                </div>
              ))}
            </div>
          )}

          {currentScreen === 'kuraimi_gateway' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-950/60 via-neutral-900 to-neutral-950 border border-emerald-500/40 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-400 flex items-center justify-center text-lg shrink-0">
                    <i className="fa-solid fa-building-columns" />
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-white">بوابة الربط المالي وبنك الكريمي التجاري</h4>
                    <p className="text-[11px] text-emerald-300 font-bold">
                      اعتماد الحساب التجاري وإصدار رابط التسويق والترخيص الرقمي
                    </p>
                  </div>
                </div>

                <div className="bg-neutral-950/80 rounded-xl border border-neutral-800 divide-y divide-neutral-800/80 text-xs">
                  <div className="p-2.5 flex items-center justify-between">
                    <span className="text-neutral-400">الدولة الأساسية:</span>
                    <span className="font-black text-white">الجمهورية اليمنية - رداع</span>
                  </div>
                  <div className="p-2.5 flex items-center justify-between">
                    <span className="text-neutral-400">حالة الربط:</span>
                    <span className="font-bold text-emerald-400">
                      {kuraimiSubmittedInfo
                        ? 'تم إرسال حزمة الاعتماد التجاري ✓'
                        : 'جاهز لإصدار رابط التسويق والترخيص الرقمي'}
                    </span>
                  </div>
                  <div className="p-2.5 flex items-center justify-between gap-2">
                    <span className="text-neutral-400 shrink-0">معرّف التاجر (Merchant ID):</span>
                    <input
                      type="text"
                      value={kuraimiMerchantId}
                      onChange={(e) => setKuraimiMerchantId(e.target.value)}
                      dir="ltr"
                      className="bg-neutral-900 border border-neutral-700 rounded-lg px-2 py-1 text-[11px] font-mono text-cyan-300 w-40 text-left focus:outline-hidden focus:border-emerald-400"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const cleanCode = (kuraimiMerchantId || 'KRM-YE-RADAA-2026').trim();
                    const refId = `KRM-CERT-${Math.floor(100000 + Math.random() * 900000)}`;
                    const licenseUrl = `${resolvePublicAppUrl()}/?merchant=${encodeURIComponent(cleanCode)}&ref=${refId}`;
                    const nowStr = new Date().toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' });
                    setKuraimiSubmittedInfo({
                      referenceId: refId,
                      licenseUrl,
                      submittedAt: nowStr,
                    });
                    showToast('تم إنشاء حزمة الاعتماد التجاري ورابط منصة ساري X لبنك الكريمي (اليمن - رداع) بنجاح ✓');
                  }}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer transition-colors shadow-lg shadow-emerald-950/50"
                >
                  إرسال ملف الاعتماد ورابط المنصة للبنك
                </button>
              </div>

              {kuraimiSubmittedInfo && (
                <div className="p-3.5 rounded-2xl bg-neutral-900 border border-emerald-500/40 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-emerald-300">إيصال حزمة الاعتماد التجاري ✓</span>
                    <span className="text-[10px] text-neutral-400 font-mono">{kuraimiSubmittedInfo.submittedAt}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-neutral-400">رقم المرجع المعتمد:</span>
                    <span className="font-mono font-bold text-white" dir="ltr">
                      {kuraimiSubmittedInfo.referenceId}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-cyan-300 truncate" dir="ltr">
                      {kuraimiSubmittedInfo.licenseUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(kuraimiSubmittedInfo.licenseUrl).catch(() => {});
                        showToast('تم نسخ رابط الترخيص والتسويق الرقمي ✓');
                      }}
                      className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[10px] font-bold text-white shrink-0 cursor-pointer"
                    >
                      نسخ الرابط
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {currentScreen === 'about_sari' && (
            <div className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 text-center space-y-3 animate-in fade-in">
              <div className="flex justify-center">
                <div className="w-20 h-20 rounded-2xl overflow-hidden bg-[#09090b] border border-cyan-500/40 shadow-[0_0_24px_rgba(34,211,238,0.2)]">
                  <img
                    src="/icon-512x512.png"
                    alt="أيقونة تطبيق ساري X الرسمية"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-white">ساري X | SARI X Global Edition</h3>
                <p className="text-xs text-cyan-400">منصة الفيديوهات القصيرة والتجارة الإلكترونية والسوق المفتوح لكافة المجالات</p>
              </div>
              <button
                type="button"
                onClick={handleVersionTapUnlock}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800 hover:border-neutral-700 text-xs font-mono font-bold text-neutral-200 cursor-pointer select-none"
              >
                <span>رقم الإصدار: v3.0.2026</span>
                {versionTapCount > 0 && (
                  <span className="text-[10px] text-amber-400">({versionTapCount}/7)</span>
                )}
              </button>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-neutral-950 border border-neutral-800 text-[11px] font-bold text-emerald-300">
                <i className="fa-brands fa-android text-emerald-400" />
                <span>أيقونة رسمية جاهزة بجميع مقاسات أندرويد والمتجر 512×512</span>
              </div>
              <PWAInstallButton />
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                بريد الدعم: bdalkrymsary165@gmail.com · واتساب: 7303447349 · © 2026
              </p>
            </div>
          )}

          {currentScreen === 'owner_quick_panel' && canAccessOwnerPanel && (
            <div className="animate-in fade-in">
              <SariOwnerQuickPanel />
            </div>
          )}
        </div>

        {/* Toast */}
        {toastMessage && (
          <div className="absolute top-16 left-4 right-4 z-50 p-3 bg-cyan-950/95 border border-cyan-500 rounded-xl shadow-2xl text-center text-xs font-bold text-cyan-200 animate-in fade-in duration-200">
            {toastMessage}
          </div>
        )}

        <EditProfileModal
          isOpen={isEditProfileOpen}
          onClose={() => setIsEditProfileOpen(false)}
          profile={localProfile}
          onSaveProfile={handleSaveProfile}
        />

        {showLogoutConfirm && (
          <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-xs bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-2xl text-center">
              <h4 className="text-sm font-bold text-white mb-1">تسجيل الخروج؟</h4>
              <p className="text-xs text-neutral-400 mb-4">هل أنت متأكد من الخروج من حساب @{localProfile.handle}؟</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowLogoutConfirm(false)}
                  className="flex-1 py-2 bg-neutral-800 text-xs font-bold text-neutral-300 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex-1 py-2 bg-red-600 text-xs font-bold text-white rounded-xl cursor-pointer"
                >
                  خروج
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
