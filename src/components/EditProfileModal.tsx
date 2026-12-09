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
  const [badgeText, setBadgeText] = useState(profile.badgeText || 'VIP Founder');
  const [location, setLocation] = useState(profile.location || 'اليمن (Yemen)');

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
  const fileInputRef = useRef<HTMLInputElement>(null);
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
      onClose();
    };
    window.addEventListener('sari:hardware-back', onHardwareBack);
    return () => window.removeEventListener('sari:hardware-back', onHardwareBack);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const isOwnerAccount = isFounderAccount(profile);

  // Preset avatar options (neutral Sari X avatar for all users; founder portrait strictly for founder account)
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
      name: 'تصميم كلاسيكي داكن',
      url: '/src/assets/images/sari_amg_gt_1794172519974.jpg',
    },
    {
      id: 'luxury_suv',
      name: 'أسلوب صحراوي فاخر',
      url: '/src/assets/images/sari_g63_brabus_1794172520067.jpg',
    },
    {
      id: 'night_vip',
      name: 'أسلوب ليلي أنيق',
      url: '/src/assets/images/sari_maybach_night_1794172521009.jpg',
    },
  ];

  // Handle local image file upload
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        showToast('حجم الصورة كبير جداً، يرجى اختيار صورة أقل من 5 ميجابايت');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setAvatar(reader.result);
          showToast('تم تحميل الصورة بنجاح! لا تنسَ حفظ التغييرات');
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleInsertBioTag = (tag: string) => {
    setBio((prev) => `${prev} ${tag}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('يرجى إدخال الاسم الظاهر');
      return;
    }

    // Clean handle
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
      avatar,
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
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 lg:p-4 animate-in fade-in">
      <div className="relative w-full max-w-[440px] bg-neutral-950 border border-neutral-800 rounded-3xl p-4 shadow-2xl overflow-y-auto max-h-[92vh] no-scrollbar text-right">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
          <div className="flex items-center gap-2">
            <SariXBrandEmblem size={22} />
            <div>
              <h3 className="text-sm font-black text-white">إعدادات الملف الشخصي</h3>
              <span className="text-[10px] text-cyan-400 font-medium">تعديل الصورة، الاسم، السيرة، وربط الصفحات</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Toast */}
        {toastMessage && (
          <div className="mb-3 p-2.5 bg-neutral-900/95 border border-cyan-500 rounded-xl text-center text-xs font-bold text-cyan-300 shadow-xl animate-in fade-in">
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
            <span>التحكم بالصورة</span>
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
          {/* TAB 1: الاسم والسيرة الذاتية (INFO & BIO) */}
          {activeTab === 'info' && (
            <div className="space-y-3 animate-in fade-in">
              {/* Profile Avatar Quick Snippet */}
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
                    className="absolute -bottom-1 -left-1 w-5 h-5 rounded-full bg-cyan-500 text-black flex items-center justify-center text-[10px]"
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

              {/* Display Name */}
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

              {/* Handle / Username */}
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

              {/* Title / Badge selection */}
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

              {/* Bio (السيرة الذاتية) */}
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

                {/* Quick Bio Tag suggestions */}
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

              {/* Location */}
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

          {/* TAB 2: التحكم في الصورة (AVATAR & PHOTO CONTROLS) */}
          {activeTab === 'avatar' && (
            <div className="space-y-4 animate-in fade-in">
              {/* Big Avatar Preview */}
              <div className="p-5 rounded-2xl bg-neutral-900/80 border border-neutral-800 text-center flex flex-col items-center">
                <div className="relative mb-3 group">
                  <img
                    src={avatar}
                    alt="Preview"
                    className="w-24 h-24 rounded-full object-cover object-center bg-neutral-950 border-4 border-cyan-400 shadow-[0_0_25px_rgba(6,182,212,0.4)]"
                  />
                  <div className="absolute inset-0 bg-black/40 rounded-full opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer">
                    <span className="text-[10px] font-bold text-white">معاينة حية</span>
                  </div>
                </div>

                <div className="text-xs font-black text-white">{name}</div>
                <div className="text-[10px] text-neutral-400 font-mono mt-0.5">@{handle}</div>

                {/* Upload from Device Button */}
                <div className="mt-4 flex items-center gap-2">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept="image/*"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer shadow-md"
                  >
                    <i className="fa-solid fa-upload" />
                    <span>تحميل صورة من جهازك</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAvatar(SARI_NEUTRAL_AVATAR);
                      showToast('تم تعيين الأيقونة الافتراضية المحايدة لـ «ساري X»');
                    }}
                    className="px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-300 text-xs font-bold border border-neutral-800 transition-colors cursor-pointer"
                  >
                    أيقونة محايدة
                  </button>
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
                        showToast(`تم اختيار صورة: ${p.name}`);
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

          {/* TAB 3: ربط الصفحة والروابط الخارجية (LINK PAGE & SOCIALS) */}
          {activeTab === 'links' && (
            <div className="space-y-3.5 animate-in fade-in">
              <div className="p-3 bg-neutral-900/60 rounded-2xl border border-neutral-800 text-xs text-neutral-300 leading-relaxed">
                <i className="fa-solid fa-circle-info text-cyan-400 ml-1.5" />
                تظهر هذه الروابط في مقدمة صفحتك الشخصية ليتمكن المتابعون والعملاء من زيارة صفحاتك ومتجرك مباشرة.
              </div>

              {/* Website / Portfolio Link */}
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

              {/* Instagram */}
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

              {/* YouTube */}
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

              {/* Twitter / X */}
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

              {/* TikTok */}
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

              {/* Contact Phone & Email Verification */}
              <div className="p-2.5 rounded-xl bg-cyan-950/35 border border-cyan-500/35 text-[10px] text-cyan-100 leading-relaxed">
                يمكنك إضافة رقم الجوال فقط أو البريد الإلكتروني فقط أو كليهما. الحفظ يتم فوراً دون إرسال رمز تحقق (لا توجد بوابة SMS أو خادم بريد مفعّل حالياً).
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
