import React, { useState, useRef, useEffect } from 'react';
import { UserProfile } from '../types.ts';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import {
  cleanHandle,
  LinkAuditEntry,
  readLinkedAccountsSnapshot,
  saveLinkedAccountsWithAudit,
  validateLinkedContacts,
} from './SariProfileLinkSection.tsx';
import {
  SARI_FOUNDER_AVATAR,
  SARI_NEUTRAL_AVATAR,
  isFounderAccount,
  resolveUserAvatar,
} from '../utils/avatarUtils.ts';
import { resolvePublicAppUrl, resolveSafeProfileWebsiteUrl } from '../config/apiConfig.ts';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  onSaveProfile: (updatedProfile: UserProfile) => void;
  initialTab?: 'info' | 'avatar' | 'links';
}

const AVATAR_FILTERS = [
  { id: 'none', label: 'عادي', css: 'none' },
  { id: 'cinematic', label: 'سينمائي', css: 'contrast(1.16) saturate(1.18) brightness(0.96)' },
  { id: 'gold', label: 'ذهبي دافئ', css: 'sepia(0.28) contrast(1.08) saturate(1.25) brightness(1.03)' },
  { id: 'cyber', label: 'سماوي تقني', css: 'hue-rotate(15deg) saturate(1.3) contrast(1.12)' },
  { id: 'bw', label: 'أبيض وأسود', css: 'grayscale(1) contrast(1.2)' },
  { id: 'vivid', label: 'تباين عالٍ', css: 'contrast(1.28) saturate(1.35)' },
] as const;

const AVATAR_STICKER_STAMPS = [
  { id: 'none', label: 'بدون', emoji: '' },
  { id: 'crown', label: 'تاج', emoji: '👑' },
  { id: 'gem', label: 'ماسة', emoji: '💎' },
  { id: 'bolt', label: 'طاقة', emoji: '⚡' },
  { id: 'fire', label: 'شعلة', emoji: '🔥' },
  { id: 'star', label: 'نجمة', emoji: '⭐' },
];

const PRESET_COVER_BANNERS = [
  { id: 'none', name: 'الافتراضي الداكن', url: '' },
  {
    id: 'villa',
    name: 'إضاءة معمارية مسائية',
    url: '/src/assets/images/realestate_villa_house_1797015459833.jpg',
  },
  {
    id: 'coupe',
    name: 'استوديو كربون ليلي',
    url: '/src/assets/images/modern_neutral_coupe_1797015457954.jpg',
  },
  {
    id: 'suv',
    name: 'آفاق الصحراء الذهبية',
    url: '/src/assets/images/modern_neutral_suv_1797015458219.jpg',
  },
  {
    id: 'sedan',
    name: 'ساحة حجرية هادئة',
    url: '/src/assets/images/modern_neutral_sedan_1797015458445.jpg',
  },
];

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  isOpen,
  onClose,
  profile,
  onSaveProfile,
  initialTab = 'info',
}) => {
  const [activeTab, setActiveTab] = useState<'info' | 'avatar' | 'links'>(initialTab);

  // Form State initialized from current profile
  const [name, setName] = useState(profile.name);
  const [handle, setHandle] = useState(profile.handle);
  const [bio, setBio] = useState(profile.bio);
  const [avatar, setAvatar] = useState(() => resolveUserAvatar(profile));
  const [coverImage, setCoverImage] = useState(profile.coverImage || '');
  const [badgeText, setBadgeText] = useState(profile.badgeText || 'VIP Founder');
  const [location, setLocation] = useState(profile.location || 'اليمن (Yemen)');

  // Interactive Avatar Editor Studio State
  const [editorSourceUrl, setEditorSourceUrl] = useState<string | null>(null);
  const [editorZoom, setEditorZoom] = useState(1);
  const [editorRotation, setEditorRotation] = useState(0);
  const [editorOffsetX, setEditorOffsetX] = useState(0);
  const [editorOffsetY, setEditorOffsetY] = useState(0);
  const [editorFilterId, setEditorFilterId] = useState<(typeof AVATAR_FILTERS)[number]['id']>('none');
  const [editorStickerEmoji, setEditorStickerEmoji] = useState('');
  const editorDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  // Linked Pages & Social Media State
  const [website, setWebsite] = useState(
    resolveSafeProfileWebsiteUrl(profile.website) || resolvePublicAppUrl()
  );
  const [instagram, setInstagram] = useState(profile.instagram || 'sarix_market');
  const [youtube, setYoutube] = useState(profile.youtube || 'SariX_Channel');
  const [twitter, setTwitter] = useState(profile.twitter || 'SariX_User');
  const [tiktok, setTiktok] = useState(profile.tiktok || 'sari_x_reels');
  const [contactPhone, setContactPhone] = useState(profile.phone || '');
  const [contactEmail, setContactEmail] = useState(profile.email || '');
  const [linkAuditLog, setLinkAuditLog] = useState<LinkAuditEntry[]>(
    () => readLinkedAccountsSnapshot().auditLog
  );

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [avatarJustUpdated, setAvatarJustUpdated] = useState(false);
  const modalScrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);
  const isHandleComposingRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setActiveTab(initialTab);
      const snap = readLinkedAccountsSnapshot();
      setName(profile.name || '');
      setHandle(profile.handle || '');
      setBio(profile.bio || '');
      setAvatar(resolveUserAvatar(profile));
      setCoverImage(profile.coverImage || '');
      setEditorSourceUrl(null);
      setIsProcessingImage(false);
      setAvatarJustUpdated(false);
      setBadgeText(profile.badgeText || 'VIP Founder');
      setLocation(profile.location || 'اليمن (Yemen)');
      setWebsite(resolveSafeProfileWebsiteUrl(profile.website) || resolvePublicAppUrl());
      setInstagram(profile.instagram || 'sarix_market');
      setYoutube(profile.youtube || 'SariX_Channel');
      setTwitter(profile.twitter || 'SariX_User');
      setTiktok(profile.tiktok || 'sari_x_reels');
      setContactPhone(profile.phone || snap.savedData.contactPhone || '');
      setContactEmail(profile.email || snap.savedData.contactEmail || '');
      setLinkAuditLog(snap.auditLog);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, profile, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onHardwareBack = (e: Event) => {
      e.preventDefault();
      if (editorSourceUrl) {
        setEditorSourceUrl(null);
        return;
      }
      onClose();
    };
    window.addEventListener('sari:hardware-back', onHardwareBack);
    return () => window.removeEventListener('sari:hardware-back', onHardwareBack);
  }, [isOpen, onClose, editorSourceUrl]);

  if (!isOpen) return null;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const isOwnerAccount = isFounderAccount(profile);

  // Preset avatar options (clean neutral/unbranded presets)
  const presetAvatars = [
    ...(isOwnerAccount
      ? [
          {
            id: 'founder_personal',
            name: 'صورتي الشخصية (خاصة بحسابي)',
            url: SARI_FOUNDER_AVATAR,
          },
        ]
      : []),
    {
      id: 'default_neutral',
      name: 'أيقونة ساري X المحايدة',
      url: SARI_NEUTRAL_AVATAR,
    },
    {
      id: 'modern_coupe',
      name: 'تصميم كربون عصري',
      url: '/src/assets/images/modern_neutral_coupe_1797015457954.jpg',
    },
    {
      id: 'luxury_suv',
      name: 'أسلوب صحراوي أنيق',
      url: '/src/assets/images/modern_neutral_suv_1797015458219.jpg',
    },
    {
      id: 'night_vip',
      name: 'أسلوب تنفيذي هادئ',
      url: '/src/assets/images/modern_neutral_sedan_1797015458445.jpg',
    },
  ];

  const openAvatarEditorWithUrl = (src: string) => {
    setEditorSourceUrl(src);
    setEditorZoom(1);
    setEditorRotation(0);
    setEditorOffsetX(0);
    setEditorOffsetY(0);
    setEditorFilterId('none');
    setEditorStickerEmoji('');
    window.requestAnimationFrame(() => {
      modalScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  };

  // Infer fallback MIME synchronously without slicing content:// URIs
  const inferSafeImageMime = (file: File): string => {
    const rawType = (file.type || '').toLowerCase().trim();
    if (rawType.startsWith('image/') && rawType !== 'image/*') {
      return rawType;
    }
    const lowerName = (file.name || '').toLowerCase();
    if (lowerName.endsWith('.png')) return 'image/png';
    if (lowerName.endsWith('.webp')) return 'image/webp';
    if (lowerName.endsWith('.gif')) return 'image/gif';
    if (lowerName.endsWith('.bmp')) return 'image/bmp';
    if (lowerName.endsWith('.svg')) return 'image/svg+xml';
    return 'image/jpeg';
  };

  const downscaleImageToJpegDataUrl = (
    img: HTMLImageElement,
    maxDimension: number,
    quality: number
  ): string | null => {
    try {
      const naturalW = Math.max(1, img.naturalWidth || img.width || 1);
      const naturalH = Math.max(1, img.naturalHeight || img.height || 1);
      const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
      const targetW = Math.max(1, Math.round(naturalW * scale));
      const targetH = Math.max(1, Math.round(naturalH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const out = canvas.toDataURL('image/jpeg', quality);
      return out && out.startsWith('data:image/') ? out : null;
    } catch {
      return null;
    }
  };

  const readFileAsDataUrlSafe = (file: File, safeMime: string): Promise<string | null> => {
    return new Promise((resolve) => {
      try {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result !== 'string' || !reader.result) {
            resolve(null);
            return;
          }
          const normalized = reader.result.replace(
            /^data:(?:application\/octet-stream)?;base64,/i,
            `data:${safeMime};base64,`
          );
          resolve(normalized);
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      } catch {
        resolve(null);
      }
    });
  };

  const loadImageViaElement = (src: string): Promise<HTMLImageElement | null> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  };

  // Read any selected device image seamlessly via URL.createObjectURL, FileReader, and canvas without rejecting
  const readDeviceImageNormalized = async (
    file: File,
    maxDimension: number,
    quality: number
  ): Promise<string> => {
    const safeMime = inferSafeImageMime(file);
    let persistentObjectUrl = '';

    // 1) Direct URL.createObjectURL -> <img> -> <canvas> JPEG normalization
    try {
      persistentObjectUrl = URL.createObjectURL(file);
    } catch {
      persistentObjectUrl = '';
    }

    if (persistentObjectUrl) {
      const img = await loadImageViaElement(persistentObjectUrl);
      if (img) {
        const jpeg = downscaleImageToJpegDataUrl(img, maxDimension, quality);
        if (jpeg) {
          URL.revokeObjectURL(persistentObjectUrl);
          return jpeg;
        }
      }
    }

    // 2) Direct FileReader Data URL -> <img> -> <canvas> JPEG normalization (or raw Data URL)
    const rawDataUrl = await readFileAsDataUrlSafe(file, safeMime);
    if (rawDataUrl) {
      const img = await loadImageViaElement(rawDataUrl);
      if (img) {
        const jpeg = downscaleImageToJpegDataUrl(img, maxDimension, quality);
        if (jpeg) {
          if (persistentObjectUrl) URL.revokeObjectURL(persistentObjectUrl);
          return jpeg;
        }
      }
      if (persistentObjectUrl) URL.revokeObjectURL(persistentObjectUrl);
      return rawDataUrl;
    }

    // 3) createImageBitmap -> <canvas>
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        const natW = Math.max(1, bitmap.width);
        const natH = Math.max(1, bitmap.height);
        const scale = Math.min(1, maxDimension / Math.max(natW, natH));
        const targetW = Math.max(1, Math.round(natW * scale));
        const targetH = Math.max(1, Math.round(natH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, targetW, targetH);
          bitmap.close?.();
          const out = canvas.toDataURL('image/jpeg', quality);
          if (persistentObjectUrl) URL.revokeObjectURL(persistentObjectUrl);
          return out;
        }
        bitmap.close?.();
      } catch {
        // Proceed to direct objectUrl fallback
      }
    }

    // 4) Non-failing fallback: keep object URL alive for immediate <img> rendering & crop preview
    if (persistentObjectUrl) {
      return persistentObjectUrl;
    }
    return URL.createObjectURL(file);
  };

  // Build full updated profile payload preserving all current form fields
  const buildUpdatedProfilePayload = (
    nextAvatar: string,
    nextCoverImage: string
  ): UserProfile => {
    const cleanPhone = contactPhone.trim();
    const cleanEmail = contactEmail.trim().toLowerCase();
    const normalizedHandle =
      handle.replace(/[^a-zA-Z0-9_]/g, '').trim() || profile.handle || 'SariX_User';
    return {
      ...profile,
      name: name.trim() || profile.name,
      handle: normalizedHandle,
      bio: bio.trim(),
      avatar: nextAvatar,
      coverImage: nextCoverImage || undefined,
      badgeText: badgeText.trim(),
      location: location.trim(),
      phone: cleanPhone,
      email: cleanEmail,
      website: website.trim(),
      instagram: cleanHandle(instagram),
      youtube: youtube.trim(),
      twitter: cleanHandle(twitter),
      tiktok: cleanHandle(tiktok),
    };
  };

  // Handle local avatar image upload -> opens interactive crop/filter/rotate editor immediately
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsProcessingImage(true);
    try {
      const normalizedUrl = await readDeviceImageNormalized(file, 1200, 0.9);
      setActiveTab('avatar');
      openAvatarEditorWithUrl(normalizedUrl);
      showToast('تم تحميل الصورة — اضبط القص والتكبير ثم اضغط «اعتماد الصورة المعدلة ✓»');
    } catch {
      const directUrl = URL.createObjectURL(file);
      setActiveTab('avatar');
      openAvatarEditorWithUrl(directUrl);
      showToast('تم تحميل الصورة — اضبط القص والتكبير ثم اضغط «اعتماد الصورة المعدلة ✓»');
    } finally {
      setIsProcessingImage(false);
    }
  };

  // Handle local cover banner upload -> saves immediately
  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsProcessingImage(true);
    try {
      const normalizedCover = await readDeviceImageNormalized(file, 1100, 0.86);
      setActiveTab('avatar');
      setCoverImage(normalizedCover);
      onSaveProfile(buildUpdatedProfilePayload(avatar, normalizedCover));
      showToast('تم رفع وحفظ صورة الغلاف بوضوح كامل ✓');
    } catch {
      const directCoverUrl = URL.createObjectURL(file);
      setActiveTab('avatar');
      setCoverImage(directCoverUrl);
      onSaveProfile(buildUpdatedProfilePayload(avatar, directCoverUrl));
      showToast('تم رفع وحفظ صورة الغلاف بوضوح كامل ✓');
    } finally {
      setIsProcessingImage(false);
    }
  };

  const renderEditedAvatarToDataUrl = (sourceUrl: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      if (!/^(data:|blob:)/i.test(sourceUrl)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        const outSize = 384;
        const previewBox = 208; // matches w-52 h-52 (208px)
        const scaleToOut = outSize / previewBox;

        const canvas = document.createElement('canvas');
        canvas.width = outSize;
        canvas.height = outSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(sourceUrl);
          return;
        }

        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, outSize, outSize);

        const filterMeta = AVATAR_FILTERS.find((f) => f.id === editorFilterId);
        if ('filter' in ctx) {
          ctx.filter = filterMeta && filterMeta.css !== 'none' ? filterMeta.css : 'none';
        }

        const natW = Math.max(1, img.naturalWidth || img.width || outSize);
        const natH = Math.max(1, img.naturalHeight || img.height || outSize);

        ctx.save();
        ctx.translate(
          outSize / 2 + editorOffsetX * scaleToOut,
          outSize / 2 + editorOffsetY * scaleToOut
        );
        ctx.rotate((editorRotation * Math.PI) / 180);

        const baseScale = Math.max(outSize / natW, outSize / natH) * editorZoom;
        const drawW = natW * baseScale;
        const drawH = natH * baseScale;
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();

        if ('filter' in ctx) {
          ctx.filter = 'none';
        }
        if (editorStickerEmoji) {
          ctx.font = '68px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(editorStickerEmoji, outSize - 64, outSize - 64);
        }

        try {
          const resultDataUrl = canvas.toDataURL('image/jpeg', 0.88);
          resolve(resultDataUrl);
        } catch {
          resolve(sourceUrl);
        }
      };
      img.onerror = () => {
        resolve(sourceUrl);
      };
      img.src = sourceUrl;
    });
  };

  const handleApplyEditedAvatar = async () => {
    if (!editorSourceUrl) return;
    setIsProcessingImage(true);
    const resultDataUrl = await renderEditedAvatarToDataUrl(editorSourceUrl);
    setAvatar(resultDataUrl);
    setAvatarJustUpdated(true);
    setEditorSourceUrl(null);
    setIsProcessingImage(false);
    onSaveProfile(buildUpdatedProfilePayload(resultDataUrl, coverImage));
    showToast('تم اعتماد وحفظ الصورة الشخصية في حسابك ✓');
  };

  const handleInsertBioTag = (tag: string) => {
    setBio((prev) => `${prev} ${tag}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('يرجى إدخال الاسم الظاهر');
      return;
    }

    const normalizedHandle = handle.replace(/[^a-zA-Z0-9_]/g, '').trim();
    if (!normalizedHandle) {
      showToast('يرجى إدخال اسم مستخدم صحيح');
      return;
    }

    const cleanPhone = contactPhone.trim();
    const cleanEmail = contactEmail.trim().toLowerCase();
    const contactValidationError = validateLinkedContacts(cleanPhone, cleanEmail);
    if (contactValidationError) {
      showToast(contactValidationError);
      setActiveTab('links');
      return;
    }

    let finalAvatar = avatar;
    if (editorSourceUrl) {
      setIsProcessingImage(true);
      finalAvatar = await renderEditedAvatarToDataUrl(editorSourceUrl);
      setAvatar(finalAvatar);
      setEditorSourceUrl(null);
      setIsProcessingImage(false);
    }

    const linkAuditResult = saveLinkedAccountsWithAudit({
      website,
      instagram,
      youtube,
      twitterX: twitter,
      tiktok,
      contactPhone: cleanPhone,
      contactEmail: cleanEmail,
    });
    setLinkAuditLog(linkAuditResult.auditLog);

    const updated: UserProfile = {
      ...profile,
      name: name.trim(),
      handle: normalizedHandle,
      bio: bio.trim(),
      avatar: finalAvatar,
      coverImage: coverImage || undefined,
      badgeText: badgeText.trim(),
      location: location.trim(),
      phone: cleanPhone,
      email: cleanEmail,
      website: linkAuditResult.savedData.website,
      instagram: cleanHandle(linkAuditResult.savedData.instagram),
      youtube: linkAuditResult.savedData.youtube,
      twitter: cleanHandle(linkAuditResult.savedData.twitterX),
      tiktok: cleanHandle(linkAuditResult.savedData.tiktok),
    };

    onSaveProfile(updated);
    showToast(
      linkAuditResult.newEntriesCount > 0
        ? `تم حفظ التعديلات وتوثيق (${linkAuditResult.newEntriesCount}) حركة ربط بنجاح!`
        : 'تم حفظ وتحديث بيانات الملف الشخصي بنجاح!'
    );
    setTimeout(() => {
      onClose();
    }, 550);
  };

  const activeFilterCss =
    AVATAR_FILTERS.find((f) => f.id === editorFilterId)?.css || 'none';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 lg:p-4 animate-in fade-in">
      <div
        ref={modalScrollRef}
        className="relative w-full max-w-[440px] bg-neutral-950 border border-neutral-800 rounded-3xl p-4 shadow-2xl overflow-y-auto max-h-[92vh] no-scrollbar text-right"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
          <div className="flex items-center gap-2">
            <SariXBrandEmblem size={22} />
            <div>
              <h3 className="text-sm font-black text-white">إعدادات الملف الشخصي</h3>
              <span className="text-[10px] text-cyan-400 font-medium">
                تحرير الصورة، الغلاف، الاسم، وربط الصفحات
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Sticky Toast */}
        {toastMessage && (
          <div className="sticky top-1 z-30 mb-3 p-2.5 bg-neutral-900/95 border border-cyan-500 rounded-xl text-center text-xs font-bold text-cyan-300 shadow-xl backdrop-blur-md animate-in fade-in">
            {toastMessage}
          </div>
        )}

        {/* Tab Switcher: Info, Avatar, Links */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-900 rounded-xl mb-3.5 border border-neutral-800 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className={`py-1.5 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'info' ? 'bg-cyan-500 text-black shadow-sm' : 'text-neutral-400 hover:text-white'
            }`}
          >
            <i className="fa-solid fa-user-pen text-[10px]" />
            <span>الاسم والبيانات</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('avatar')}
            className={`py-1.5 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'avatar' ? 'bg-cyan-500 text-black shadow-sm' : 'text-neutral-400 hover:text-white'
            }`}
          >
            <i className="fa-solid fa-image text-[10px]" />
            <span>الصورة والغلاف</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('links')}
            className={`py-1.5 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'links' ? 'bg-cyan-500 text-black shadow-sm' : 'text-neutral-400 hover:text-white'
            }`}
          >
            <i className="fa-solid fa-link text-[10px]" />
            <span>ربط الصفحة</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* TAB 1: INFO & BIO */}
          {activeTab === 'info' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-3 bg-neutral-900/60 rounded-2xl border border-neutral-800 flex items-center gap-3">
                <div className="relative">
                  <img
                    src={avatar}
                    alt={name}
                    className="w-14 h-14 rounded-full object-cover object-center bg-neutral-950 border-2 border-cyan-400 shadow-md"
                  />
                  <button
                    type="button"
                    onClick={() => setActiveTab('avatar')}
                    className="absolute -bottom-1 -left-1 w-5 h-5 rounded-full bg-cyan-500 text-black flex items-center justify-center text-[10px] cursor-pointer"
                    title="تغيير الصورة"
                  >
                    <i className="fa-solid fa-camera" />
                  </button>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-white flex items-center gap-1">
                    <span>{name || 'ساري العتيبي'}</span>
                    <i className="fa-solid fa-circle-check text-cyan-400 text-[11px]" />
                  </div>
                  <div className="text-[10px] text-neutral-400 font-mono">@{handle || 'SariX_User'}</div>
                  <span className="text-[9px] bg-cyan-950 text-cyan-400 border border-cyan-800 px-1.5 py-0.2 rounded-xs inline-block mt-1">
                    {badgeText}
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-neutral-300">الاسم الظاهر (Display Name):</label>
                  <span className="text-[10px] text-neutral-500 font-mono">{name.length}/30</span>
                </div>
                <input
                  type="text"
                  maxLength={30}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: ساري العتيبي"
                  className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3.5 py-2.5 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">
                  اسم المستخدم (Username):
                </label>
                <div className="relative flex items-center">
                  <span className="absolute right-3.5 text-neutral-500 font-mono text-xs">@</span>
                  <input
                    type="text"
                    value={handle}
                    onCompositionStart={() => {
                      isHandleComposingRef.current = true;
                    }}
                    onCompositionEnd={(e) => {
                      isHandleComposingRef.current = false;
                      setHandle(e.currentTarget.value.replace(/[^a-zA-Z0-9_]/g, ''));
                    }}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (isHandleComposingRef.current || (e.nativeEvent as InputEvent)?.isComposing) {
                        setHandle(raw);
                      } else {
                        setHandle(raw.replace(/[^a-zA-Z0-9_]/g, ''));
                      }
                    }}
                    placeholder="SariX_User"
                    className="w-full bg-neutral-900 text-white font-mono text-xs rounded-xl pr-8 pl-3 py-2.5 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                    required
                  />
                </div>
                <span className="text-[10px] text-neutral-500 mt-0.5 block">
                  يمكن أن يحتوي على أحرف وأرقام وشرطة سفلية فقط.
                </span>
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">لقب العضوية والشارة:</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {['VIP Founder', 'رائد أعمال', 'صانع محتوى', 'تاجر مستقل', 'خبير تقني'].map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setBadgeText(b)}
                      className={`py-1.5 px-2 rounded-xl text-[10px] font-bold border transition-colors cursor-pointer ${
                        badgeText === b
                          ? 'bg-cyan-500 text-black border-cyan-400'
                          : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-neutral-300">السيرة الذاتية (Bio):</label>
                  <span className="text-[10px] text-neutral-500 font-mono">{bio.length}/150</span>
                </div>
                <textarea
                  rows={3}
                  maxLength={150}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="اكتب نبذة تعريفية عن نشاطك، خدماتك، أو اهتماماتك في ساري X..."
                  className="w-full bg-neutral-900 text-white text-xs rounded-xl p-3 border border-neutral-800 focus:outline-hidden focus:border-cyan-500 resize-none leading-relaxed"
                />

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mt-1.5">
                  <span className="text-[10px] text-neutral-500 shrink-0">إضافة وسم:</span>
                  {['#ساري_X', '#السوق_المفتوح', '#متاجر_ساري', '#خدمات_وأعمال', '#تقنية', '💎'].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleInsertBioTag(t)}
                      className="px-2 py-0.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-[10px] text-cyan-400 border border-neutral-800 shrink-0 cursor-pointer"
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">الدولة والمنطقة الجغرافية:</label>
                <div className="relative flex items-center">
                  <i className="fa-solid fa-location-dot absolute right-3 text-cyan-400 text-xs" />
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="اليمن (Yemen)"
                    className="w-full bg-neutral-900 text-white text-xs rounded-xl pr-8 pl-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {['اليمن (Yemen)', 'اليمن - رداع', 'المملكة العربية السعودية (الرياض)', 'الإمارات (دبي)'].map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => setLocation(loc)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                        location === loc
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/60'
                          : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                      }`}
                    >
                      {loc}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: AVATAR PHOTO STUDIO + COVER BANNER */}
          {activeTab === 'avatar' && (
            <div className="space-y-4 animate-in fade-in">
              <input
                id="sari-avatar-file-input"
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*"
                tabIndex={-1}
                aria-hidden="true"
                className="fixed -left-[9999px] top-0 w-px h-px opacity-0 pointer-events-none"
              />
              <input
                id="sari-cover-file-input"
                type="file"
                ref={coverFileInputRef}
                onChange={handleCoverFileChange}
                accept="image/*"
                tabIndex={-1}
                aria-hidden="true"
                className="fixed -left-[9999px] top-0 w-px h-px opacity-0 pointer-events-none"
              />

              {/* Interactive Avatar Photo Editor (when active) */}
              {editorSourceUrl ? (
                <div className="p-4 rounded-2xl bg-neutral-900 border border-cyan-500/60 space-y-3 animate-in fade-in shadow-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-cyan-300">
                      محرر الصورة الشخصية (تحريك، تكبير، قص، تدوير، فلاتر)
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditorSourceUrl(null)}
                      className="text-xs text-neutral-400 hover:text-white cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>

                  {/* Interactive Drag & Circular Crop Viewport (208x208) */}
                  <div className="flex flex-col items-center gap-2">
                    <div
                      className="relative w-52 h-52 rounded-full overflow-hidden border-4 border-cyan-400 bg-neutral-950 shadow-[0_0_25px_rgba(6,182,212,0.35)] cursor-grab active:cursor-grabbing touch-none select-none"
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        editorDragRef.current = {
                          startX: e.clientX,
                          startY: e.clientY,
                          origX: editorOffsetX,
                          origY: editorOffsetY,
                        };
                      }}
                      onPointerMove={(e) => {
                        if (!editorDragRef.current) return;
                        const dx = e.clientX - editorDragRef.current.startX;
                        const dy = e.clientY - editorDragRef.current.startY;
                        setEditorOffsetX(Math.max(-150, Math.min(150, editorDragRef.current.origX + dx)));
                        setEditorOffsetY(Math.max(-150, Math.min(150, editorDragRef.current.origY + dy)));
                      }}
                      onPointerUp={() => {
                        editorDragRef.current = null;
                      }}
                      onPointerCancel={() => {
                        editorDragRef.current = null;
                      }}
                    >
                      <img
                        src={editorSourceUrl}
                        alt="تحرير الصورة"
                        draggable={false}
                        className="w-full h-full object-cover pointer-events-none select-none"
                        style={{
                          transform: `translate(${editorOffsetX}px, ${editorOffsetY}px) scale(${editorZoom}) rotate(${editorRotation}deg)`,
                          filter: activeFilterCss,
                        }}
                      />
                      {editorStickerEmoji && (
                        <span className="absolute bottom-4 right-5 text-3xl drop-shadow-lg pointer-events-none">
                          {editorStickerEmoji}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-neutral-400">
                      اسحب الصورة بإصبعك داخل الدائرة لضبط التمركز والقص
                    </span>
                  </div>

                  {/* Zoom & Rotate Controls */}
                  <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                    <div className="bg-neutral-950 p-2 rounded-xl border border-neutral-800">
                      <div className="flex justify-between mb-1">
                        <span className="text-neutral-300 font-bold">التكبير والقص</span>
                        <span className="font-mono text-cyan-300">{editorZoom.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="3"
                        step="0.05"
                        value={editorZoom}
                        onChange={(e) => setEditorZoom(Number(e.target.value))}
                        className="w-full accent-cyan-400 cursor-pointer"
                      />
                    </div>
                    <div className="bg-neutral-950 p-2 rounded-xl border border-neutral-800">
                      <div className="flex justify-between mb-1">
                        <span className="text-neutral-300 font-bold">التدوير</span>
                        <span className="font-mono text-cyan-300">{editorRotation}°</span>
                      </div>
                      <input
                        type="range"
                        min="-180"
                        max="180"
                        step="5"
                        value={editorRotation}
                        onChange={(e) => setEditorRotation(Number(e.target.value))}
                        className="w-full accent-cyan-400 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Visual Filters Row */}
                  <div>
                    <span className="text-[11px] font-bold text-neutral-300 block mb-1">الفلاتر:</span>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {AVATAR_FILTERS.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setEditorFilterId(f.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                            editorFilterId === f.id
                              ? 'bg-cyan-500 text-black border-cyan-400'
                              : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:text-white'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Optional Sticker Stamp */}
                  <div>
                    <span className="text-[11px] font-bold text-neutral-300 block mb-1">ملصق اختياري على الزاوية:</span>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      {AVATAR_STICKER_STAMPS.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setEditorStickerEmoji(st.emoji)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                            editorStickerEmoji === st.emoji
                              ? 'bg-amber-400 text-black border-amber-300'
                              : 'bg-neutral-950 text-neutral-300 border-neutral-800'
                          }`}
                        >
                          {st.emoji ? `${st.emoji} ${st.label}` : st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditorRotation((r) => (r + 90 > 180 ? r - 270 : r + 90));
                      }}
                      className="px-3 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-bold text-white cursor-pointer"
                    >
                      <i className="fa-solid fa-rotate-right ml-1" />
                      90°
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditorZoom(1);
                        setEditorRotation(0);
                        setEditorOffsetX(0);
                        setEditorOffsetY(0);
                      }}
                      className="px-2.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-[11px] font-bold text-neutral-300 cursor-pointer"
                    >
                      إعادة ضبط
                    </button>
                    <button
                      type="button"
                      disabled={isProcessingImage}
                      onClick={handleApplyEditedAvatar}
                      className="flex-1 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-black text-xs font-black cursor-pointer"
                    >
                      {isProcessingImage ? 'جاري المعالجة...' : 'اعتماد الصورة المعدلة ✓'}
                    </button>
                  </div>
                </div>
              ) : (
                /* Live Combined Profile Cover + Avatar Preview Card */
                <div className="rounded-2xl bg-neutral-900/90 border border-neutral-800 overflow-hidden text-center shadow-lg">
                  <div className="relative w-full h-40 bg-neutral-950 overflow-hidden">
                    {coverImage ? (
                      <img
                        src={coverImage}
                        alt="غلاف الملف"
                        className="w-full h-full block object-cover object-center opacity-100"
                      />
                    ) : (
                      <div className="w-full h-full bg-linear-to-br from-[#0e1b30] via-neutral-900 to-[#09090b] flex items-center justify-center text-[11px] text-neutral-500">
                        اختر صورة غلاف لإبراز خلفية ملفك الشخصي
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => coverFileInputRef.current?.click()}
                      className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-black/75 hover:bg-neutral-900 border border-neutral-700 text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer backdrop-blur-xs shadow-md"
                    >
                      <i className="fa-solid fa-panorama text-cyan-400" />
                      <span>تغيير الغلاف</span>
                    </button>
                    {coverImage && (
                      <button
                        type="button"
                        onClick={() => {
                          setCoverImage('');
                          onSaveProfile(buildUpdatedProfilePayload(avatar, ''));
                          showToast('تمت إزالة صورة الغلاف وحفظ التغيير ✓');
                        }}
                        className="absolute top-2.5 right-2.5 px-2 py-1 rounded-lg bg-black/75 hover:bg-red-950/90 border border-neutral-700 text-[10px] font-bold text-neutral-200 hover:text-red-300 cursor-pointer backdrop-blur-xs shadow-md"
                      >
                        إزالة الغلاف
                      </button>
                    )}
                  </div>

                  <div className="px-4 pb-4 -mt-12 relative z-10 flex flex-col items-center">
                    <div className="relative mb-2">
                      <img
                        src={avatar}
                        alt="Preview"
                        className="w-24 h-24 rounded-full object-cover object-center bg-neutral-950 ring-4 ring-neutral-900 border-3 border-cyan-400 shadow-[0_6px_25px_rgba(6,182,212,0.4)]"
                      />
                      {avatarJustUpdated && (
                        <span className="absolute -bottom-1 -left-1 px-1.5 py-0.5 rounded-full bg-emerald-500 text-black text-[9px] font-black shadow">
                          تم التحديث ✓
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-black text-white">{name}</div>
                    <div className="text-[10px] text-neutral-400 font-mono mt-0.5">@{handle}</div>

                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer shadow-md"
                      >
                        <i className={`fa-solid ${isProcessingImage ? 'fa-spinner fa-spin' : 'fa-upload'}`} />
                        <span>{isProcessingImage ? 'جاري التحميل...' : 'تحميل وتعديل من الجهاز'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openAvatarEditorWithUrl(avatar)}
                        className="px-3 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-cyan-300 text-xs font-bold border border-cyan-500/40 cursor-pointer flex items-center gap-1"
                      >
                        <i className="fa-solid fa-wand-magic-sparkles text-[10px]" />
                        <span>قص وفلاتر</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAvatar(SARI_NEUTRAL_AVATAR);
                          setAvatarJustUpdated(true);
                          onSaveProfile(buildUpdatedProfilePayload(SARI_NEUTRAL_AVATAR, coverImage));
                          showToast('تم تعيين وحفظ الأيقونة المحايدة لـ «ساري X» ✓');
                        }}
                        className="px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-300 text-xs font-bold border border-neutral-800 transition-colors cursor-pointer"
                      >
                        أيقونة محايدة
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Cover Banner Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-neutral-300">
                    صورة غلاف الملف الشخصي (خلفية الملف):
                  </span>
                  <button
                    type="button"
                    onClick={() => coverFileInputRef.current?.click()}
                    className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                  >
                    + رفع غلاف من الجهاز
                  </button>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  {PRESET_COVER_BANNERS.map((banner) => {
                    const isSelected = coverImage === banner.url;
                    return (
                      <button
                        key={banner.id}
                        type="button"
                        onClick={() => {
                          setCoverImage(banner.url);
                          onSaveProfile(buildUpdatedProfilePayload(avatar, banner.url));
                          showToast(`تم اختيار وحفظ غلاف: ${banner.name} ✓`);
                        }}
                        className={`w-28 shrink-0 rounded-xl border overflow-hidden text-right cursor-pointer transition-all ${
                          isSelected
                            ? 'border-cyan-400 ring-1 ring-cyan-400 bg-cyan-950/30'
                            : 'border-neutral-800 bg-neutral-900 hover:border-neutral-700'
                        }`}
                      >
                        {banner.url ? (
                          <img
                            src={banner.url}
                            alt={banner.name}
                            className="w-full h-12 object-cover"
                          />
                        ) : (
                          <div className="w-full h-12 bg-linear-to-br from-neutral-900 via-cyan-950/40 to-neutral-950 flex items-center justify-center text-[10px] text-neutral-400">
                            بدون صورة
                          </div>
                        )}
                        <div className="px-2 py-1 text-[10px] font-bold text-white truncate">
                          {banner.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Preset Neutral & Platform Avatars */}
              <div>
                <span className="text-xs font-bold text-neutral-300 block mb-2">
                  أو اختر أيقونة محايدة أو صورة رمزية من معرض ساري X:
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  {presetAvatars.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => {
                        setAvatar(p.url);
                        setAvatarJustUpdated(true);
                        onSaveProfile(buildUpdatedProfilePayload(p.url, coverImage));
                        showToast(`تم اختيار وحفظ صورة: ${p.name} ✓`);
                      }}
                      className={`p-2.5 rounded-2xl border flex items-center gap-2.5 cursor-pointer transition-all ${
                        avatar === p.url
                          ? 'border-cyan-400 bg-cyan-950/40 ring-1 ring-cyan-400'
                          : 'border-neutral-800 bg-neutral-900/60 hover:bg-neutral-800'
                      }`}
                    >
                      <img
                        src={p.url}
                        alt={p.name}
                        className="w-10 h-10 rounded-full object-cover object-center bg-neutral-950 border border-neutral-700 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white truncate">{p.name}</div>
                        <div className="text-[9px] text-cyan-400 font-mono">
                          {avatar === p.url ? 'محددة ✓' : 'انقر للاختيار'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LINK PAGE & SOCIALS */}
          {activeTab === 'links' && (
            <div className="space-y-3.5 animate-in fade-in">
              <div className="p-3 bg-neutral-900/60 rounded-2xl border border-neutral-800 text-xs text-neutral-300 leading-relaxed">
                <i className="fa-solid fa-circle-info text-cyan-400 ml-1.5" />
                تظهر هذه الروابط في مقدمة صفحتك الشخصية ليتمكن المتابعون والعملاء من زيارة صفحاتك ومتجرك مباشرة.
              </div>

              <div>
                <label className="text-xs font-bold text-white flex items-center gap-1.5 mb-1">
                  <i className="fa-solid fa-globe text-cyan-400 text-xs" />
                  <span>الموقع الإلكتروني / رابط المتجر (Website):</span>
                </label>
                <div className="relative">
                  <input
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder={resolvePublicAppUrl()}
                    className="w-full bg-neutral-900 text-white font-mono text-xs rounded-xl px-3 py-2.5 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                  />
                  {website && (
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[9px] font-bold text-emerald-400 bg-emerald-950/60 px-1.5 py-0.5 rounded-sm border border-emerald-800">
                      نشط ✓
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-white flex items-center gap-1.5 mb-1">
                  <i className="fa-brands fa-instagram text-pink-400 text-xs" />
                  <span>حساب إنستغرام (Instagram):</span>
                </label>
                <div className="relative flex items-center">
                  <span className="absolute right-3.5 text-neutral-500 font-mono text-xs">@</span>
                  <input
                    type="text"
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="sarix_market"
                    className="w-full bg-neutral-900 text-white font-mono text-xs rounded-xl pr-8 pl-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-white flex items-center gap-1.5 mb-1">
                  <i className="fa-brands fa-youtube text-red-500 text-xs" />
                  <span>قناة يوتيوب (YouTube):</span>
                </label>
                <input
                  type="text"
                  value={youtube}
                  onChange={(e) => setYoutube(e.target.value)}
                  placeholder="SariX_Channel"
                  className="w-full bg-neutral-900 text-white font-mono text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-white flex items-center gap-1.5 mb-1">
                  <i className="fa-brands fa-x-twitter text-white text-xs" />
                  <span>منصة إكس / تويتر (X / Twitter):</span>
                </label>
                <div className="relative flex items-center">
                  <span className="absolute right-3.5 text-neutral-500 font-mono text-xs">@</span>
                  <input
                    type="text"
                    value={twitter}
                    onChange={(e) => setTwitter(e.target.value)}
                    placeholder="SariX_User"
                    className="w-full bg-neutral-900 text-white font-mono text-xs rounded-xl pr-8 pl-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-white flex items-center gap-1.5 mb-1">
                  <i className="fa-brands fa-tiktok text-cyan-400 text-xs" />
                  <span>حساب تيك توك (TikTok):</span>
                </label>
                <div className="relative flex items-center">
                  <span className="absolute right-3.5 text-neutral-500 font-mono text-xs">@</span>
                  <input
                    type="text"
                    value={tiktok}
                    onChange={(e) => setTiktok(e.target.value)}
                    placeholder="sari_x_reels"
                    className="w-full bg-neutral-900 text-white font-mono text-xs rounded-xl pr-8 pl-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-cyan-950/35 border border-cyan-500/35 text-[10px] text-cyan-100 leading-relaxed">
                يمكنك إضافة رقم الجوال فقط أو البريد الإلكتروني فقط أو كليهما. الحفظ يتم فوراً دون إرسال رمز تحقق.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label className="text-xs font-bold text-white flex items-center gap-1.5 mb-1">
                    <i className="fa-solid fa-phone text-emerald-400 text-[10px]" />
                    <span>رقم الجوال (اختياري):</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="مثال: 77XXXXXXXX"
                    className="w-full bg-neutral-900 text-white font-mono text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-white flex items-center gap-1.5 mb-1">
                    <i className="fa-solid fa-envelope text-amber-400 text-[10px]" />
                    <span>البريد الإلكتروني (اختياري):</span>
                  </label>
                  <input
                    type="email"
                    inputMode="email"
                    dir="ltr"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="example@domain.com"
                    className="w-full bg-neutral-900 text-white font-mono text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                  />
                </div>
              </div>

              {linkAuditLog.length > 0 && (
                <div className="pt-2 border-t border-neutral-800 space-y-1.5">
                  <p className="text-[11px] font-bold text-neutral-300">سجل توثيق حركات الربط:</p>
                  <div className="max-h-28 overflow-y-auto space-y-1 no-scrollbar">
                    {linkAuditLog.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 bg-neutral-900 px-2.5 py-1.5 rounded-lg border border-neutral-800 text-[10px]"
                      >
                        <span className="truncate">
                          <strong className="text-cyan-300">[{entry.action}]</strong> {entry.fieldLabel}:{' '}
                          <span className="text-neutral-200">{entry.valueSummary || '—'}</span>
                        </span>
                        <span className="text-neutral-500 shrink-0">{entry.timestamp}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Action CTAs */}
          <div className="pt-3 border-t border-neutral-800 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-300 text-xs font-bold border border-neutral-800 transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="flex-2 py-2.5 rounded-xl bg-linear-to-r from-cyan-400 to-sky-500 text-black text-xs font-black shadow-lg hover:brightness-110 active:scale-98 transition-all cursor-pointer flex items-center justify-center gap-1.5"
            >
              <i className="fa-solid fa-check" />
              <span>حفظ التعديلات فوراً</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
