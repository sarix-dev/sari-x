import React, { useEffect, useRef, useState } from 'react';
import {
  AutoCaptionItem,
  GpsStoreVerification,
  SariPostCategory,
  SariPostVisibilityId,
  StudioAudioEngineering,
  StudioClip,
  TextOverlayItem,
} from '../../types.ts';
import { SariFieldVerifiedBadge } from '../SariFieldVerifiedBadge.tsx';
import {
  SARI_PLATFORM_CATEGORIES,
  SariPostCreationConfig,
  getCategoryMeta,
  validateAndPublishPost,
} from '../../config/sariPlatformConfig.ts';
import { audioService } from '../../services/audioService.ts';
import {
  formatFileSizeLabel,
  isPlayableVideoClip,
} from '../../services/waveformService.ts';
import { SariXBrandEmblem } from '../SariXBrandEmblem.tsx';
import { AspectRatioOption, CINEMATIC_PUBLISH_FILTERS } from './studioData.ts';
import type { ExportQualityOption } from './TimelineEditingSuite.tsx';

interface PublishPostScreenProps {
  clips: StudioClip[];
  aspectRatio: AspectRatioOption['id'];
  exportQuality?: ExportQualityOption;
  activeFilterId?: string;
  onChangeActiveFilterId?: (filterId: string) => void;
  combinedFilterStyle: string;
  transformStyle: string;
  motionClass: string;
  musicTitle: string;
  videoSpeed: string;
  audioEngineering: StudioAudioEngineering;
  textOverlays: TextOverlayItem[];
  autoCaptions: AutoCaptionItem[];
  model: string;
  horsepower: string;
  acceleration: string;
  caption: string;
  privacy: SariPostVisibilityId;
  postCategory: SariPostCategory;
  taggedUsers: string[];
  locationName: string;
  gpsVerification: GpsStoreVerification | null;
  isFetchingGps: boolean;
  gpsError: string | null;
  publishAsStoreOffer: boolean;
  storeName: string;
  offerPriceSAR: string;
  allowDuet: boolean;
  scheduledAt: string | null;
  onChangeModel: (v: string) => void;
  onChangeHorsepower: (v: string) => void;
  onChangeAcceleration: (v: string) => void;
  onChangeCaption: (v: string) => void;
  onChangePrivacy: (v: SariPostVisibilityId) => void;
  onChangePostCategory: (cat: SariPostCategory) => void;
  onChangeTaggedUsers: (users: string[]) => void;
  onChangeLocationName: (loc: string) => void;
  onFetchCurrentStoreGps: () => void;
  onClearStoreGps: () => void;
  onChangePublishAsStoreOffer: (enabled: boolean) => void;
  onChangeStoreName: (name: string) => void;
  onChangeOfferPriceSAR: (price: string) => void;
  onChangeAllowDuet: (allow: boolean) => void;
  onChangeScheduledAt: (isoOrNull: string | null) => void;
  onBackToStudio: () => void;
  onSaveDraft: () => void;
  onPublishNow: (coverUrl: string) => void;
  onNotify: (msg: string) => void;
}

export const PublishPostScreen: React.FC<PublishPostScreenProps> = ({
  clips,
  aspectRatio,
  exportQuality = '1080P',
  activeFilterId = 'original',
  onChangeActiveFilterId,
  combinedFilterStyle,
  transformStyle,
  motionClass,
  musicTitle,
  videoSpeed,
  audioEngineering,
  textOverlays,
  autoCaptions,
  model,
  horsepower,
  acceleration,
  caption,
  privacy,
  postCategory,
  taggedUsers,
  locationName,
  gpsVerification,
  isFetchingGps,
  gpsError,
  publishAsStoreOffer,
  storeName,
  offerPriceSAR,
  allowDuet,
  scheduledAt,
  onChangeModel,
  onChangeHorsepower,
  onChangeAcceleration,
  onChangeCaption,
  onChangePrivacy,
  onChangePostCategory,
  onChangeTaggedUsers,
  onChangeLocationName,
  onFetchCurrentStoreGps,
  onClearStoreGps,
  onChangePublishAsStoreOffer,
  onChangeStoreName,
  onChangeOfferPriceSAR,
  onChangeAllowDuet,
  onChangeScheduledAt,
  onBackToStudio,
  onSaveDraft,
  onPublishNow,
  onNotify,
}) => {
  const primaryPlayableVideoClip =
    clips.find((c) => isPlayableVideoClip(c.url, c.mediaType)) || null;
  const [selectedCoverUrl, setSelectedCoverUrl] = useState<string>(
    clips[0]?.url || '/src/assets/images/clean_media_studio_1795292281651.jpg'
  );
  useEffect(() => {
    if (clips[0]?.url) {
      setSelectedCoverUrl((prev) =>
        clips.some((c) => c.url === prev) ? prev : clips[0].url
      );
    }
  }, [clips]);

  const [safetyError, setSafetyError] = useState<string | null>(null);
  const [isVideoPreviewOpen, setIsVideoPreviewOpen] = useState<boolean>(false);
  const [isSmartFallbackPreview, setIsSmartFallbackPreview] = useState<boolean>(
    primaryPlayableVideoClip?.codecFallbackMode === 'smart_cover'
  );
  useEffect(() => {
    setIsSmartFallbackPreview(
      primaryPlayableVideoClip?.codecFallbackMode === 'smart_cover'
    );
  }, [primaryPlayableVideoClip?.id, primaryPlayableVideoClip?.codecFallbackMode]);
  const [previewMuted, setPreviewMuted] = useState<boolean>(
    Boolean(audioEngineering.originalMuted)
  );
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const [activeSmartDrawer, setActiveSmartDrawer] = useState<'tag' | 'location' | 'schedule' | null>(
    null
  );
  const [tagInput, setTagInput] = useState('');
  const [customLocationInput, setCustomLocationInput] = useState(locationName);

  const selectedCategoryMeta = getCategoryMeta(postCategory);
  const SUGGESTED_HANDLES = ['SariX_User', 'Riyadh_Market', 'Tech_Lab', 'Wisdom_AR', 'Creator_VIP'];
  const SUGGESTED_LOCATIONS = [
    'الرياض · بوليفارد سيتي',
    'جدة · الواجهة البحرية',
    'دبي · داون تاون',
    'العلا · التراث والإبداع',
    'بث إبداعي أونلاين',
  ];

  const handleAddTag = (rawHandle: string) => {
    const clean = rawHandle.trim().replace(/^@+/, '');
    if (!clean) return;
    if (taggedUsers.includes(clean)) {
      onNotify(`تمت الإشارة إلى @${clean} مسبقاً`);
      return;
    }
    audioService.playClickSound();
    onChangeTaggedUsers([...taggedUsers, clean]);
    setTagInput('');
  };

  const totalDuration = clips.reduce(
    (sum, c) => sum + Math.max(0.5, c.trimEndSec - c.trimStartSec),
    0
  );

  const handleGenerateSmartHashtags = () => {
    audioService.playClickSound();
    const cleanTopic = model.trim().replace(/[\s-]+/g, '_');
    const cleanCat = selectedCategoryMeta.shortLabel.replace(/[\s-]+/g, '_');
    const tagsToAppend = selectedCategoryMeta.isPartnerHub
      ? `#ساري_X #${cleanTopic || 'السوق_المفتوح'} #متاجر_ساري #اكسبلور`
      : `#ساري_X #${cleanCat} #${cleanTopic || 'إبداع'} #اكسبلور`;
    if (!caption.includes('#ساري_X')) {
      onChangeCaption(`${caption.trim()} ${tagsToAppend}`.trim());
    } else {
      onChangeCaption(`${caption.trim()} #${cleanCat} #منصة_ساري_X`.trim());
    }
    onNotify('تمت إضافة هاشتاقات التصنيف الذكية ✨');
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-neutral-950 text-right">
      {/* Top Bar */}
      <div className="h-[54px] px-3 border-b border-neutral-800 bg-neutral-950 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            audioService.playClickSound();
            onBackToStudio();
          }}
          className="min-h-[44px] px-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-cyan-400 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <i className="fa-solid fa-arrow-right text-[11px] text-cyan-400" />
          <span>العودة للاستوديو</span>
        </button>

        <div className="flex items-center gap-1.5">
          <SariXBrandEmblem size={18} />
          <h3 className="text-xs font-black text-white">نشر المشاركة</h3>
        </div>

        <button
          type="button"
          onClick={onSaveDraft}
          className="min-h-[44px] px-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-amber-400 text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
        >
          <i className="fa-regular fa-floppy-disk text-xs" />
          <span>مسودة</span>
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto no-scrollbar p-3.5 space-y-4">
        {/* Final Summary Preview Card */}
        <div className="p-3 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-2.5">
          <div className="flex items-start gap-3">
            <div className="relative w-24 h-32 rounded-xl overflow-hidden border border-neutral-700 bg-black shrink-0">
              {(() => {
                const coverClip = clips.find((c) => c.url === selectedCoverUrl) || clips[0];
                const videoSrcClip = primaryPlayableVideoClip || coverClip;
                const displaySrc = coverClip?.posterUrl || selectedCoverUrl || '/src/assets/images/clean_media_studio_1795292281651.jpg';
                const isVideoOnly = !coverClip?.posterUrl && isPlayableVideoClip(videoSrcClip?.url, videoSrcClip?.mediaType);
                return isVideoOnly && !isSmartFallbackPreview && videoSrcClip?.url ? (
                  <video
                    src={videoSrcClip.url}
                    muted
                    playsInline
                    preload="auto"
                    onError={() => setIsSmartFallbackPreview(true)}
                    style={{
                      filter: combinedFilterStyle !== 'none' ? combinedFilterStyle : undefined,
                      transform: transformStyle || undefined,
                    }}
                    className={`w-full h-full object-cover ${motionClass}`}
                  />
                ) : (
                  <img
                    src={displaySrc}
                    alt="Cover Preview"
                    style={{
                      filter: combinedFilterStyle !== 'none' ? combinedFilterStyle : undefined,
                      transform: transformStyle || undefined,
                    }}
                    className={`w-full h-full object-cover ${motionClass}`}
                  />
                );
              })()}
              {primaryPlayableVideoClip && (
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setIsVideoPreviewOpen((prev) => !prev);
                  }}
                  className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/40 transition-colors cursor-pointer"
                  title="معاينة الفيديو قبل النشر"
                >
                  <span className="w-9 h-9 rounded-full bg-black/70 border border-white/30 flex items-center justify-center text-white text-xs shadow-lg">
                    <i className={`fa-solid ${isVideoPreviewOpen ? 'fa-compress' : 'fa-play mr-[-2px]'}`} />
                  </span>
                </button>
              )}
              <div className="absolute bottom-1 right-1 left-1 bg-black/75 backdrop-blur-xs rounded-md px-1.5 py-0.5 text-[9px] text-white font-mono text-center tabular-nums pointer-events-none">
                {aspectRatio === 'custom' ? 'مخصص' : aspectRatio} · {exportQuality} · {totalDuration.toFixed(1)}ث
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-2">
              <div>
                <span className="text-[10px] font-bold text-cyan-400 block mb-1">
                  ملخص المشروع الجاهز للنشر
                </span>
                <p className="text-xs font-bold text-white leading-snug">
                  {clips.length} {clips.length > 1 ? 'مقاطع مدمجة' : 'مقطع واحد'} · سرعة {videoSpeed}
                </p>
              </div>

              <div className="text-[11px] text-neutral-400 space-y-1">
                <div className="flex items-center gap-1.5 truncate">
                  <i className="fa-solid fa-music text-cyan-400 text-[10px]" />
                  <span className="truncate">{musicTitle}</span>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-mono tabular-nums text-neutral-300">
                  <span>نصوص: {textOverlays.length}</span>
                  <span>·</span>
                  <span>كلمات تلقائية: {autoCaptions.length}</span>
                </div>
                <div className="text-[10px] text-emerald-400 font-bold">
                  {audioEngineering.originalMuted ? 'الصوت الأصلي مكتوم' : 'مكساج صوتي مفعّل'}
                  {audioEngineering.noiseReduction ? ' · عزل ضوضاء' : ''}
                </div>
              </div>

              {primaryPlayableVideoClip && (
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setIsVideoPreviewOpen((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/25 text-[11px] font-bold cursor-pointer transition-colors"
                >
                  <i className={`fa-solid ${isVideoPreviewOpen ? 'fa-eye-slash' : 'fa-play'} text-[10px]`} />
                  <span>{isVideoPreviewOpen ? 'إخفاء المعاينة' : 'معاينة الفيديو قبل النشر'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Expandable Live Video Preview Player (Native or Smart Fallback Card) */}
          {isVideoPreviewOpen && primaryPlayableVideoClip && (
            <div className="rounded-xl overflow-hidden bg-black border border-neutral-800 space-y-2 p-2 animate-in fade-in">
              {isSmartFallbackPreview ? (
                <div className="space-y-2">
                  <div className="relative rounded-lg overflow-hidden bg-neutral-950 aspect-[9/12] max-h-[260px] mx-auto flex items-center justify-center border border-cyan-500/35">
                    {primaryPlayableVideoClip.posterUrl && (
                      <img
                        src={primaryPlayableVideoClip.posterUrl}
                        alt={primaryPlayableVideoClip.title}
                        style={{
                          filter: combinedFilterStyle !== 'none' ? combinedFilterStyle : undefined,
                          transform: transformStyle || undefined,
                        }}
                        className="w-full h-full object-cover animate-cinematic-zoom"
                      />
                    )}
                    <div className="absolute bottom-2 inset-x-2 p-2 rounded-xl bg-black/80 backdrop-blur-md border border-cyan-500/40 text-right space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-black text-cyan-300">
                        <span>وضع التوافق الذكي للمعاينة والنشر</span>
                        <span className="font-mono">{primaryPlayableVideoClip.fileFormat || 'VIDEO'}</span>
                      </div>
                      <p className="text-[10px] text-neutral-300 leading-snug">
                        الملف محفوظ بكامل بياناته ({formatFileSizeLabel(primaryPlayableVideoClip.fileSizeBytes) || `${primaryPlayableVideoClip.durationSec}ث`}) ويمكنك نشره الآن بشكل طبيعي.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsSmartFallbackPreview(false);
                        setTimeout(() => {
                          previewVideoRef.current?.load();
                          previewVideoRef.current?.play().catch(() => setIsSmartFallbackPreview(true));
                        }, 50);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-700 hover:border-cyan-400 text-neutral-200 text-[10px] font-bold cursor-pointer"
                    >
                      تجربة المشغل المباشر
                    </button>
                    <button
                      type="button"
                      onClick={onBackToStudio}
                      className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-700 text-neutral-300 text-[10px] font-bold cursor-pointer"
                    >
                      استبدال / تعديل في الاستوديو
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative rounded-lg overflow-hidden bg-black aspect-[9/12] max-h-[280px] mx-auto flex items-center justify-center">
                  <video
                    ref={previewVideoRef}
                    src={primaryPlayableVideoClip.url}
                    poster={primaryPlayableVideoClip.posterUrl}
                    autoPlay
                    loop
                    controls
                    muted={previewMuted}
                    playsInline
                    preload="auto"
                    onError={() => setIsSmartFallbackPreview(true)}
                    style={{
                      filter: combinedFilterStyle !== 'none' ? combinedFilterStyle : undefined,
                      transform: transformStyle || undefined,
                    }}
                    className="w-full h-full object-contain bg-black"
                  />
                  <button
                    type="button"
                    onClick={() => setPreviewMuted((m) => !m)}
                    className="absolute top-2 left-2 px-2.5 py-1 rounded-lg bg-black/75 border border-white/20 text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer"
                  >
                    <i className={`fa-solid ${previewMuted ? 'fa-volume-xmark text-rose-400' : 'fa-volume-high text-cyan-400'}`} />
                    <span>{previewMuted ? 'مكتوم' : 'صوت مفعّل'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Non-Destructive Cinematic CSS Filters Library */}
        {onChangeActiveFilterId && (
          <div className="p-3 rounded-2xl bg-neutral-900/75 border border-neutral-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black text-white flex items-center gap-1.5">
                <i className="fa-solid fa-wand-magic-sparkles text-cyan-400 text-[10px]" />
                <span>مكتبة الفلاتر السينمائية</span>
              </span>
              <span className="text-[9px] text-neutral-400 font-medium">
                تأثير CSS فوري دون تعديل الملف الأصلي
              </span>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {CINEMATIC_PUBLISH_FILTERS.map((flt) => {
                const isSelected = activeFilterId === flt.id;
                const swatchSrc =
                  clips.find((c) => c.posterUrl || c.mediaType === 'image')?.posterUrl ||
                  clips.find((c) => c.mediaType === 'image')?.url ||
                  '/src/assets/images/clean_media_studio_1795292281651.jpg';
                return (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      onChangeActiveFilterId(flt.id);
                    }}
                    title={flt.desc}
                    className={`w-16 shrink-0 rounded-xl p-1 border text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-500/15 border-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                        : 'bg-neutral-950 border-neutral-800 hover:border-neutral-600'
                    }`}
                  >
                    <div className="w-full h-11 rounded-lg overflow-hidden bg-neutral-900 mb-1">
                      <img
                        src={swatchSrc}
                        alt={flt.name}
                        style={{
                          filter: flt.baseFilter !== 'none' ? flt.baseFilter : undefined,
                        }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div
                      className={`text-[10px] font-black truncate ${
                        isSelected ? 'text-cyan-300' : 'text-neutral-200'
                      }`}
                    >
                      {flt.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Cover Selection from Clips */}
        {clips.length > 1 && (
          <div>
            <span className="text-[11px] font-bold text-neutral-300 block mb-1.5">
              اختر صورة الغلاف (Cover):
            </span>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {clips.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setSelectedCoverUrl(c.url);
                  }}
                  className={`relative w-14 h-16 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
                    selectedCoverUrl === c.url ? 'border-cyan-400' : 'border-neutral-800'
                  }`}
                >
                  {c.posterUrl ? (
                    <img src={c.posterUrl} alt={`Cover ${idx + 1}`} className="w-full h-full object-cover" />
                  ) : isPlayableVideoClip(c.url, c.mediaType) ? (
                    <video src={c.url} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                  ) : c.url ? (
                    <img src={c.url} alt={`Cover ${idx + 1}`} className="w-full h-full object-cover" />
                  ) : null}
                  <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/75 text-[9px] font-mono text-white">
                    #{idx + 1}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Platform Super-App Category Selector */}
        <div className="p-3 rounded-2xl bg-neutral-900/70 border border-neutral-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black text-white flex items-center gap-1.5">
              <i className={`${selectedCategoryMeta.icon} text-cyan-400 text-[10px]`} />
              <span>تصنيف المنشور في منصة ساري X</span>
            </span>
            <span
              className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
                selectedCategoryMeta.isPartnerHub
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                  : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
              }`}
            >
              {selectedCategoryMeta.isPartnerHub ? 'شريك السيارات المعتمد' : 'نشر إبداعي مفتوح'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {SARI_PLATFORM_CATEGORIES.map((cat) => {
              const isActive = postCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    onChangePostCategory(cat.id);
                    if (cat.id === 'accessories_and_stores' || cat.id === 'exclusive_partner_hub') {
                      onChangePublishAsStoreOffer(true);
                    }
                    if (!cat.isPartnerHub && model.includes('رياضية هجينة')) {
                      onChangeModel(cat.shortLabel);
                    }
                  }}
                  className={`p-2 rounded-xl border text-right transition-all cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? cat.isPartnerHub
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-sm'
                        : 'bg-cyan-500/20 border-cyan-400 text-cyan-200 shadow-sm'
                      : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                  }`}
                >
                  <i className={`${cat.icon} text-[10px] shrink-0`} />
                  <span className="text-[10px] font-bold truncate">{cat.shortLabel}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-neutral-400 leading-snug">
            {selectedCategoryMeta.description}
          </p>
        </div>

        {/* Caption & Smart Hashtags */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-bold text-white">الوصف والهاشتاقات</label>
            <button
              type="button"
              onClick={handleGenerateSmartHashtags}
              className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer"
            >
              + إضافة هاشتاقات ذكية
            </button>
          </div>
          <textarea
            rows={3}
            value={caption}
            onChange={(e) => {
              setSafetyError(null);
              onChangeCaption(e.target.value);
            }}
            placeholder="اكتب وصفاً جذاباً وتفاصيل المحتوى أو الإبداع..."
            className="w-full bg-neutral-900 text-white text-xs rounded-2xl p-3 border border-neutral-800 focus:border-cyan-500 focus:outline-hidden resize-none leading-relaxed"
          />
          {safetyError && (
            <div className="mt-2 p-2.5 rounded-xl bg-rose-950/80 border border-rose-500/70 text-[11px] font-bold text-rose-200 flex items-center gap-2">
              <i className="fa-solid fa-shield-halved text-rose-400 shrink-0" />
              <span>{safetyError}</span>
            </div>
          )}
        </div>

        {/* Adaptive Details: Partner Car Specs vs General Creative/Store Title */}
        {selectedCategoryMeta.isPartnerHub ? (
          <div className="p-3 rounded-2xl bg-neutral-900/70 border border-amber-500/40 space-y-2.5">
            <span className="text-[11px] font-black text-amber-300 flex items-center gap-1.5">
              <i className="fa-solid fa-crown text-[10px]" />
              <span>بيانات قسم الشركاء والسوق المفتوح — ساري X</span>
            </span>
            <input
              type="text"
              value={model}
              onChange={(e) => {
                setSafetyError(null);
                onChangeModel(e.target.value);
              }}
              placeholder="عنوان الفئة أو العرض المستقل"
              className="w-full bg-neutral-950 text-white text-xs rounded-xl px-3 py-2.5 border border-neutral-800 focus:border-cyan-500 font-bold"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={horsepower}
                onChange={(e) => onChangeHorsepower(e.target.value)}
                placeholder="القوة / المواصفة (مثلاً 720 حصان)"
                className="bg-neutral-950 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 font-mono"
              />
              <input
                type="text"
                value={acceleration}
                onChange={(e) => onChangeAcceleration(e.target.value)}
                placeholder="الأداء / المدة (مثلاً 2.9 ث)"
                className="bg-neutral-950 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 font-mono"
              />
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-2xl bg-neutral-900/70 border border-neutral-800 space-y-2">
            <span className="text-[11px] font-black text-neutral-200 block">
              عنوان المنشور ({selectedCategoryMeta.shortLabel})
            </span>
            <input
              type="text"
              value={model}
              onChange={(e) => {
                setSafetyError(null);
                onChangeModel(e.target.value);
              }}
              placeholder={`أدخل عنوان ${selectedCategoryMeta.shortLabel}...`}
              className="w-full bg-neutral-950 text-white text-xs rounded-xl px-3 py-2.5 border border-neutral-800 focus:border-cyan-500 font-bold"
            />
          </div>
        )}

        {/* Store Offer & GPS Field Verification Card */}
        <div className="p-3 rounded-2xl bg-neutral-900/80 border border-cyan-500/35 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <i className="fa-solid fa-store text-cyan-400 text-[11px] shrink-0" />
              <span className="text-[11px] font-black text-white truncate">
                ربط العرض بالسوق وتوثيق المتجر عبر GPS
              </span>
            </div>
            {gpsVerification && <SariFieldVerifiedBadge compact gps={gpsVerification} />}
          </div>

          <label className="flex items-center justify-between gap-2 p-2 rounded-xl bg-neutral-950 border border-neutral-800 cursor-pointer">
            <span className="text-[11px] font-bold text-neutral-200">
              نشر كعرض متجر مستقل في صفحة «السوق واكتشف»
            </span>
            <input
              type="checkbox"
              checked={publishAsStoreOffer}
              onChange={(e) => onChangePublishAsStoreOffer(e.target.checked)}
              className="accent-cyan-400 w-4 h-4 cursor-pointer"
            />
          </label>

          {(publishAsStoreOffer ||
            postCategory === 'accessories_and_stores' ||
            selectedCategoryMeta.isPartnerHub) && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={storeName}
                onChange={(e) => onChangeStoreName(e.target.value)}
                placeholder="اسم المتجر / المعرض المستقل"
                className="bg-neutral-950 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-cyan-500"
              />
              <input
                type="number"
                min={1}
                value={offerPriceSAR}
                onChange={(e) => onChangeOfferPriceSAR(e.target.value)}
                placeholder="السعر (ر.س)"
                className="bg-neutral-950 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 font-mono focus:border-cyan-500"
              />
            </div>
          )}

          {gpsVerification ? (
            <div className="p-2.5 rounded-xl bg-cyan-950/35 border border-cyan-500/45 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="font-black text-emerald-300 flex items-center gap-1">
                  <i className="fa-solid fa-circle-check" />
                  <span>تم حفظ الموقع الجغرافي للمتجر كـ «موثق ميدانياً»</span>
                </span>
                <span className="font-mono text-amber-300 tabular-nums">{gpsVerification.verifiedAt}</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-neutral-300">
                <span dir="ltr" className="text-cyan-300">
                  {gpsVerification.lat.toFixed(5)}, {gpsVerification.lng.toFixed(5)}
                </span>
                <span className="text-neutral-400">±{gpsVerification.accuracyMeters} متر</span>
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onFetchCurrentStoreGps}
                  disabled={isFetchingGps}
                  className="flex-1 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[10px] font-bold text-cyan-300 cursor-pointer"
                >
                  تحديث إحداثيات GPS
                </button>
                <button
                  type="button"
                  onClick={onClearStoreGps}
                  className="px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-[10px] font-bold text-neutral-400 hover:text-rose-300 cursor-pointer"
                >
                  إزالة
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={onFetchCurrentStoreGps}
                disabled={isFetchingGps}
                className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-linear-to-r from-cyan-950 via-neutral-900 to-amber-950/60 hover:from-cyan-900/80 hover:to-amber-900/50 border border-cyan-500/50 text-xs font-black text-cyan-200 flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-70"
              >
                {isFetchingGps ? (
                  <>
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-cyan-400/30 border-t-amber-300 animate-spin" />
                    <span>جاري جلب موقعك الجغرافي الحالي عبر GPS...</span>
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-location-crosshairs text-amber-300" />
                    <span>جلب الموقع الحالي وتوثيق المتجر «موثق ميدانياً»</span>
                  </>
                )}
              </button>
              {gpsError && (
                <p className="text-[10px] text-rose-300 font-bold leading-snug">{gpsError}</p>
              )}
            </div>
          )}
        </div>

        {/* Visibility & Global Explore Selector */}
        <div className="p-3 rounded-2xl bg-neutral-900/70 border border-neutral-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-white flex items-center gap-1.5">
              <i className="fa-solid fa-eye text-cyan-400 text-[10px]" />
              <span>خيارات الوصول والخصوصية</span>
            </span>
            {privacy === 'global_explore' && (
              <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/60 text-cyan-300">
                انتشار شامل ⚡
              </span>
            )}
          </div>

          {/* Highlighted Global Explore Option */}
          {(() => {
            const globalOpt = SariPostCreationConfig.visibilityOptions[0];
            const isGlobalActive = privacy === 'global_explore';
            return (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  onChangePrivacy('global_explore');
                }}
                className={`w-full p-2.5 rounded-xl border text-right transition-all cursor-pointer flex items-start gap-2.5 ${
                  isGlobalActive
                    ? 'bg-linear-to-r from-cyan-500/20 via-sky-500/15 to-amber-500/15 border-cyan-400 shadow-[0_0_16px_rgba(6,182,212,0.18)]'
                    : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                    isGlobalActive
                      ? 'bg-cyan-400 text-black'
                      : 'bg-neutral-900 text-neutral-400'
                  }`}
                >
                  <i className={`${globalOpt.icon} text-xs`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-black ${
                        isGlobalActive ? 'text-cyan-200' : 'text-white'
                      }`}
                    >
                      {globalOpt.name}
                    </span>
                    <i
                      className={`fa-solid ${
                        isGlobalActive ? 'fa-circle-check text-cyan-400' : 'fa-circle text-neutral-700'
                      } text-xs`}
                    />
                  </div>
                  <p className="text-[10px] text-neutral-400 leading-relaxed mt-0.5">
                    {globalOpt.description}
                  </p>
                </div>
              </button>
            );
          })()}

          {/* Standard Privacy Options */}
          <div className="grid grid-cols-3 gap-2">
            {SariPostCreationConfig.visibilityOptions.slice(1).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  onChangePrivacy(opt.id);
                }}
                className={`min-h-[42px] px-2 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  privacy === opt.id
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                }`}
              >
                <i className={`${opt.icon} text-[10px]`} />
                <span>{opt.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Smart Publishing Add-ons (@Tag, Location, Allow Duet, Schedule) */}
        <div className="p-3 rounded-2xl bg-neutral-900/70 border border-neutral-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-white flex items-center gap-1.5">
              <i className="fa-solid fa-wand-magic-sparkles text-cyan-400 text-[10px]" />
              <span>الإضافات الذكية للمنشور</span>
            </span>
            <span className="text-[10px] text-neutral-400">اختياري لتعزيز التفاعل</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {SariPostCreationConfig.advancedPostFeatures.enableTagging && (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  setActiveSmartDrawer((prev) => (prev === 'tag' ? null : 'tag'));
                }}
                className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between cursor-pointer transition-colors ${
                  activeSmartDrawer === 'tag' || taggedUsers.length > 0
                    ? 'bg-cyan-500/15 border-cyan-400/70 text-cyan-200'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <i className="fa-solid fa-at text-cyan-400 text-[11px]" />
                  <span>إشارة للأصدقاء</span>
                </span>
                {taggedUsers.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-cyan-500 text-black text-[9px] font-black">
                    {taggedUsers.length}
                  </span>
                )}
              </button>
            )}

            {SariPostCreationConfig.advancedPostFeatures.enableLocation && (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  setActiveSmartDrawer((prev) => (prev === 'location' ? null : 'location'));
                }}
                className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between cursor-pointer transition-colors ${
                  activeSmartDrawer === 'location' || locationName
                    ? 'bg-emerald-500/15 border-emerald-400/70 text-emerald-200'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <i className="fa-solid fa-location-dot text-emerald-400 text-[11px]" />
                  <span className="truncate">{locationName || 'الموقع الجغرافي'}</span>
                </span>
                {locationName && <i className="fa-solid fa-check text-[9px] text-emerald-400" />}
              </button>
            )}

            {SariPostCreationConfig.advancedPostFeatures.enableDuet && (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  onChangeAllowDuet(!allowDuet);
                }}
                className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between cursor-pointer transition-colors ${
                  allowDuet
                    ? 'bg-violet-500/15 border-violet-400/70 text-violet-200'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <i className="fa-solid fa-users-viewfinder text-violet-400 text-[11px]" />
                  <span>السماح بالدويتو</span>
                </span>
                <span
                  className={`text-[9px] font-black px-1.5 py-0.5 rounded ${
                    allowDuet ? 'bg-violet-400 text-black' : 'bg-neutral-800 text-neutral-400'
                  }`}
                >
                  {allowDuet ? 'مفعّل' : 'مغلق'}
                </span>
              </button>
            )}

            {SariPostCreationConfig.advancedPostFeatures.enableScheduling && (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  setActiveSmartDrawer((prev) => (prev === 'schedule' ? null : 'schedule'));
                }}
                className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between cursor-pointer transition-colors ${
                  activeSmartDrawer === 'schedule' || scheduledAt
                    ? 'bg-amber-500/15 border-amber-400/70 text-amber-200'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <i className="fa-regular fa-clock text-amber-400 text-[11px]" />
                  <span>{scheduledAt ? 'منشور مجدول' : 'جدولة النشر'}</span>
                </span>
                {scheduledAt && <i className="fa-solid fa-check text-[9px] text-amber-400" />}
              </button>
            )}
          </div>

          {/* Expandable Drawer: Tagging (@Tag) */}
          {activeSmartDrawer === 'tag' && (
            <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2 animate-in fade-in">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag(tagInput);
                    }
                  }}
                  placeholder="اكتب اسم الحساب مثل: Sari_Official"
                  className="flex-1 bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5 text-[11px] text-white focus:border-cyan-400 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => handleAddTag(tagInput)}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 text-black text-[11px] font-black cursor-pointer"
                >
                  إضافة
                </button>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {SUGGESTED_HANDLES.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => handleAddTag(h)}
                    className="px-2 py-0.5 rounded-md bg-neutral-900 border border-neutral-800 hover:border-cyan-500/60 text-[10px] text-neutral-300 cursor-pointer"
                  >
                    + @{h}
                  </button>
                ))}
              </div>
              {taggedUsers.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-neutral-800">
                  {taggedUsers.map((u) => (
                    <span
                      key={u}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-[10px] text-cyan-200 font-bold"
                    >
                      <span>@{u}</span>
                      <button
                        type="button"
                        onClick={() => onChangeTaggedUsers(taggedUsers.filter((x) => x !== u))}
                        className="text-cyan-300 hover:text-white cursor-pointer"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Expandable Drawer: Location + Live GPS Field Verification */}
          {activeSmartDrawer === 'location' && (
            <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2 animate-in fade-in">
              <button
                type="button"
                onClick={onFetchCurrentStoreGps}
                disabled={isFetchingGps}
                className="w-full py-2 px-3 rounded-lg bg-cyan-950/60 hover:bg-cyan-900/70 border border-cyan-500/50 text-[11px] font-black text-cyan-200 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-70"
              >
                <i className="fa-solid fa-location-crosshairs text-amber-300" />
                <span>
                  {isFetchingGps
                    ? 'جاري جلب الإحداثيات...'
                    : gpsVerification
                    ? 'تحديث موقع GPS الموثّق ميدانياً'
                    : 'جلب الموقع الجغرافي الحالي (GPS) للتوثيق الميداني'}
                </span>
              </button>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={customLocationInput}
                  onChange={(e) => setCustomLocationInput(e.target.value)}
                  placeholder="أدخل المدينة أو اسم المكان..."
                  className="flex-1 bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5 text-[11px] text-white focus:border-emerald-400 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    onChangeLocationName(customLocationInput.trim());
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 text-black text-[11px] font-black cursor-pointer"
                >
                  تثبيت
                </button>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {SUGGESTED_LOCATIONS.map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setCustomLocationInput(loc);
                      onChangeLocationName(loc);
                    }}
                    className={`px-2 py-0.5 rounded-md border text-[10px] cursor-pointer ${
                      locationName === loc
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-bold'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-emerald-500/50'
                    }`}
                  >
                    📍 {loc}
                  </button>
                ))}
                {locationName && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomLocationInput('');
                      onChangeLocationName('');
                    }}
                    className="px-2 py-0.5 rounded-md bg-rose-950/60 border border-rose-500/40 text-[10px] text-rose-300 cursor-pointer"
                  >
                    إزالة الموقع
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Expandable Drawer: Scheduling */}
          {activeSmartDrawer === 'schedule' && (
            <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2 animate-in fade-in">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    onChangeScheduledAt(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                    !scheduledAt
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-300'
                  }`}
                >
                  نشر فوري الآن
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    const d = new Date(Date.now() + 60 * 60 * 1000);
                    onChangeScheduledAt(d.toISOString().slice(0, 16));
                  }}
                  className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-800 hover:border-amber-400 text-[10px] text-amber-200 font-bold cursor-pointer"
                >
                  بعد ساعة ⏱️
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
                    d.setHours(20, 0, 0, 0);
                    onChangeScheduledAt(d.toISOString().slice(0, 16));
                  }}
                  className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-800 hover:border-amber-400 text-[10px] text-amber-200 font-bold cursor-pointer"
                >
                  غداً 8:00 م 📅
                </button>
              </div>
              <input
                type="datetime-local"
                value={scheduledAt || ''}
                onChange={(e) => onChangeScheduledAt(e.target.value || null)}
                className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5 text-[11px] text-white font-mono focus:border-amber-400 focus:outline-hidden"
              />
            </div>
          )}
        </div>
      </div>

      {/* Clear Strategic Footer: Save Draft vs Publish */}
      <div className="p-3 border-t border-neutral-800 bg-neutral-950 flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            audioService.playClickSound();
            onSaveDraft();
          }}
          className="min-h-[48px] px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 active:scale-95 transition-transform"
        >
          <i className="fa-regular fa-floppy-disk text-amber-400" />
          <span>حفظ كمسودة</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!caption.trim()) {
              onNotify('يرجى إضافة وصف للمنشور قبل النشر');
              return;
            }
            try {
              const res = validateAndPublishPost({
                description: caption,
                title: model,
                visibility: privacy,
                scheduledAt,
              });
              setSafetyError(null);
              audioService.playClickSound();
              onNotify(res.message);
              onPublishNow(selectedCoverUrl);
            } catch (err) {
              const msg =
                err instanceof Error
                  ? err.message
                  : 'عذراً، هذا المحتوى مخالف لسياسة الأمان والأخلاق لمنصة ساري إكس.';
              setSafetyError(msg);
              onNotify(msg);
            }
          }}
          className="flex-1 min-h-[48px] px-4 rounded-xl bg-linear-to-r from-cyan-400 via-sky-500 to-rose-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/25 hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer"
        >
          <SariXBrandEmblem size={18} glow={false} />
          <span>
            {scheduledAt
              ? 'جدولة النشر على ساري X ⏰'
              : privacy === 'global_explore'
              ? 'نشر في الاكسبلور العام 🚀'
              : 'نشر الآن على ساري X 🚀'}
          </span>
        </button>
      </div>
    </div>
  );
};
