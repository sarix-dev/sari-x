import React, { useRef, useState } from 'react';
import { StudioClip } from '../../types.ts';
import { audioService } from '../../services/audioService.ts';
import {
  describeVideoPlaybackError,
  formatFileSizeLabel,
  isPlayableVideoClip,
  loadStudioMediaFromFile,
} from '../../services/waveformService.ts';
import {
  CURATED_GALLERY_MEDIA,
  GalleryMediaItem,
  StudioDraft,
  formatStudioTime,
} from './studioData.ts';

interface MediaGalleryPortalProps {
  initialClips?: StudioClip[];
  drafts: StudioDraft[];
  onBackToCamera: () => void;
  onEnterStudio: (clips: StudioClip[], shouldMerge: boolean) => void;
  onQuickPublish?: (clips: StudioClip[], shouldMerge: boolean) => void;
  onLoadDraft: (draft: StudioDraft) => void;
  onDeleteDraft: (draftId: string) => void;
  onRenameDraft?: (draftId: string, newTitle: string) => void;
  onDuplicateDraft?: (draftId: string) => void;
  onNewProject?: () => void;
  onNotify: (msg: string) => void;
}

export const MediaGalleryPortal: React.FC<MediaGalleryPortalProps> = ({
  initialClips = [],
  drafts,
  onBackToCamera,
  onEnterStudio,
  onQuickPublish,
  onLoadDraft,
  onDeleteDraft,
  onRenameDraft,
  onDuplicateDraft,
  onNewProject,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'video' | 'image' | 'drafts'>('all');
  const [selectedAlbum, setSelectedAlbum] = useState<string>('الكل');
  const [galleryItems, setGalleryItems] = useState<GalleryMediaItem[]>(CURATED_GALLERY_MEDIA);
  const [selectedClips, setSelectedClips] = useState<StudioClip[]>(initialClips);
  const [mergeMode, setMergeMode] = useState<boolean>(true);
  const [preTrimClipId, setPreTrimClipId] = useState<string | null>(null);
  const [pendingChoiceClips, setPendingChoiceClips] = useState<StudioClip[] | null>(null);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [draftTitleInput, setDraftTitleInput] = useState<string>('');
  const [isImportingMedia, setIsImportingMedia] = useState<boolean>(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [smartImportNotice, setSmartImportNotice] = useState<string | null>(null);
  const [isPreviewingChoiceVideo, setIsPreviewingChoiceVideo] = useState<boolean>(false);
  const [choiceVideoFallbackActive, setChoiceVideoFallbackActive] = useState<boolean>(false);
  const multiFileInputRef = useRef<HTMLInputElement>(null);

  const albumCategories = [
    'الكل',
    ...Array.from(new Set(galleryItems.map((item) => item.category))),
  ];

  const preTrimClip = selectedClips.find((c) => c.id === preTrimClipId) || null;

  const getSelectionIndex = (galleryId: string) =>
    selectedClips.findIndex((c) => c.id.startsWith(`${galleryId}__`) || c.id === galleryId);

  const handleToggleItem = (item: GalleryMediaItem) => {
    audioService.playClickSound();
    const existingIdx = getSelectionIndex(item.id);
    if (existingIdx !== -1) {
      const removed = selectedClips[existingIdx];
      setSelectedClips((prev) => prev.filter((_, i) => i !== existingIdx));
      if (preTrimClipId === removed.id) setPreTrimClipId(null);
      return;
    }

    const newClip: StudioClip = {
      id: `${item.id}__${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: item.title,
      url: item.url,
      posterUrl: item.posterUrl,
      mediaType: item.mediaType,
      durationSec: item.durationSec,
      trimStartSec: 0,
      trimEndSec: item.durationSec,
      transitionAfter: 'fade',
    };
    setSelectedClips((prev) => [...prev, newClip]);
  };

  const handleMultiDeviceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setIsImportingMedia(true);
    setImportError(null);
    setSmartImportNotice(null);
    const loadedItems: GalleryMediaItem[] = [];
    const loadedClips: StudioClip[] = [];
    let smartFallbackCount = 0;
    let emptyFileCount = 0;

    try {
      for (const file of files) {
        try {
          const loaded = await loadStudioMediaFromFile(file);
          const baseId = `device-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          if (loaded.codecFallbackMode === 'smart_cover') {
            smartFallbackCount += 1;
          }
          loadedItems.push({
            id: baseId,
            title: loaded.title,
            url: loaded.url,
            posterUrl: loaded.posterUrl,
            mediaType: loaded.mediaType,
            durationSec: loaded.durationSec,
            category: 'من جهازك',
            fileSizeBytes: loaded.fileSizeBytes,
            fileFormat: loaded.fileFormat,
            codecFallbackMode: loaded.codecFallbackMode,
          });

          loadedClips.push({
            id: `${baseId}__clip`,
            title: loaded.title,
            url: loaded.url,
            posterUrl: loaded.posterUrl,
            mediaType: loaded.mediaType,
            durationSec: loaded.durationSec,
            trimStartSec: 0,
            trimEndSec: loaded.durationSec,
            transitionAfter: 'fade',
            fileSizeBytes: loaded.fileSizeBytes,
            fileFormat: loaded.fileFormat,
            codecFallbackMode: loaded.codecFallbackMode,
          });
        } catch {
          emptyFileCount += 1;
        }
      }

      if (loadedClips.length > 0) {
        const activeUserClips = selectedClips.filter((c) => c.id !== 'init-clip-1');
        const updatedSelection = [...activeUserClips, ...loadedClips];
        setGalleryItems((prev) => [...loadedItems, ...prev]);
        setSelectedClips(updatedSelection);
        setActiveTab('all');
        setSelectedAlbum('الكل');
        setIsPreviewingChoiceVideo(false);
        setChoiceVideoFallbackActive(
          loadedClips[0]?.codecFallbackMode === 'smart_cover'
        );
        audioService.playClickSound();

        if (smartFallbackCount > 0) {
          const fmt = loadedClips[0]?.fileFormat || 'VIDEO';
          setSmartImportNotice(
            `تم قبول المقطع (${fmt}) وتفعيل وضع التوافق الذكي والغلاف التلقائي — جاهز للتعديل والنشر بدون قيود.`
          );
          onNotify(`تم استيراد المقطع (${fmt}) بوضع التوافق الذكي ✨`);
        } else {
          onNotify(
            loadedClips.length === 1
              ? `تم تحميل المقطع بكامل مدته (${loadedClips[0].durationSec}ث) ✨`
              : `تم استيراد وإضافة ${loadedClips.length} مقاطع بكامل مدتها الحقيقية ✨`
          );
        }
        // عرض واجهة خيارات النشر السريعة (نشر فوري أو تعديل في محرك الفيديو)
        setPendingChoiceClips(updatedSelection);
      } else if (emptyFileCount > 0) {
        const errMsg = describeVideoPlaybackError('VIDEO_EMPTY_FILE');
        setImportError(errMsg);
        onNotify(errMsg);
      }
    } finally {
      setIsImportingMedia(false);
    }
  };

  const handleMoveClip = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= selectedClips.length) return;
    audioService.playClickSound();
    setSelectedClips((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleUpdatePreTrim = (clipId: string, start: number, end: number) => {
    setSelectedClips((prev) =>
      prev.map((c) => {
        if (c.id !== clipId) return c;
        const clampedStart = Math.max(0, Math.min(start, c.durationSec - 0.5));
        const clampedEnd = Math.min(c.durationSec, Math.max(end, clampedStart + 0.5));
        return { ...c, trimStartSec: clampedStart, trimEndSec: clampedEnd };
      })
    );
  };

  const totalSelectedDuration = selectedClips.reduce(
    (acc, c) => acc + Math.max(0.5, c.trimEndSec - c.trimStartSec),
    0
  );

  const filteredGallery = galleryItems.filter((item) => {
    if (activeTab === 'video' && item.mediaType !== 'video') return false;
    if (activeTab === 'image' && item.mediaType !== 'image') return false;
    if (selectedAlbum !== 'الكل' && item.category !== selectedAlbum) return false;
    return true;
  });

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-neutral-950 text-right relative">
      {isImportingMedia && (
        <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-xs flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 rounded-full border-3 border-cyan-400 border-t-transparent animate-spin" />
          <span className="text-xs font-black text-white">جاري استيراد المقطع...</span>
        </div>
      )}
      {/* Hidden Multiple File Picker */}
      <input
        ref={multiFileInputRef}
        type="file"
        multiple
        accept="image/*,video/*,.mp4,.mov,.mkv,.avi,.webm,.3gp,.m4v,.hevc,.h265,.ts,.flv,.wmv"
        className="hidden"
        onChange={handleMultiDeviceUpload}
      />

      {/* Sticky Compact Top App Bar */}
      <div className="h-[54px] px-3 border-b border-neutral-800 bg-neutral-950 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onBackToCamera}
          className="min-h-[40px] px-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-cyan-400 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <i className="fa-solid fa-arrow-right text-[11px] text-cyan-400" />
          <span>رجوع</span>
        </button>

        <div className="text-center min-w-0">
          <h3 className="text-xs font-black text-white truncate">بوابة الوسائط الذكية</h3>
          <p className="text-[10px] text-neutral-400 truncate">تحديد متعدد · قص مسبق · دمج</p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setSelectedClips([]);
              setPreTrimClipId(null);
              onNewProject?.();
            }}
            className="min-h-[40px] px-2.5 rounded-xl bg-neutral-900 border border-rose-500/40 hover:border-rose-400 text-rose-300 text-[11px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="بدء مشروع جديد وتصفير التعديلات السابقة"
          >
            <i className="fa-solid fa-rotate-left text-[10px]" />
            <span>مشروع جديد</span>
          </button>

          <button
            type="button"
            onClick={() => multiFileInputRef.current?.click()}
            className="min-h-[40px] px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black flex items-center gap-1 cursor-pointer whitespace-nowrap active:scale-95 transition-transform"
          >
            <i className="fa-solid fa-plus" />
            <span>من جهازك</span>
          </button>
        </div>
      </div>

      {/* Category & Drafts Tabs */}
      <div className="px-3 py-2 border-b border-neutral-800/80 bg-neutral-950 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800 flex-1">
          {[
            { id: 'all', label: 'الكل' },
            { id: 'video', label: 'فيديو' },
            { id: 'image', label: 'صور' },
            { id: 'drafts', label: `المسودات (${drafts.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setActiveTab(tab.id as typeof activeTab);
              }}
              className={`flex-1 py-2 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-cyan-500 text-black font-black'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {selectedClips.length > 0 && activeTab !== 'drafts' && (
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setSelectedClips([]);
              setPreTrimClipId(null);
            }}
            className="min-h-[38px] px-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-[10px] font-bold text-rose-400 hover:border-rose-500/60 cursor-pointer whitespace-nowrap shrink-0"
          >
            مسح ({selectedClips.length})
          </button>
        )}
      </div>

      {/* Main Content Grid or Drafts List */}
      <div className="flex-1 overflow-y-auto no-scrollbar p-3">
        {smartImportNotice && (
          <div className="mb-3 p-3 rounded-2xl bg-cyan-950/50 border border-cyan-500/50 text-right space-y-1 animate-in fade-in">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <i className="fa-solid fa-wand-magic-sparkles text-cyan-400 text-sm mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-black text-cyan-100">تم قبول المقطع بوضع التوافق الذكي</div>
                  <p className="text-[11px] text-cyan-200/90 leading-relaxed mt-0.5">{smartImportNotice}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSmartImportNotice(null)}
                className="text-cyan-300 hover:text-white text-xs cursor-pointer shrink-0"
                aria-label="إغلاق الإشعار"
              >
                ✕
              </button>
            </div>
          </div>
        )}
        {importError && (
          <div className="mb-3 p-3 rounded-2xl bg-neutral-900 border border-amber-500/50 text-right space-y-2 animate-in fade-in">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <i className="fa-solid fa-circle-info text-amber-400 text-sm mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-black text-white">تعذّرت قراءة الملف الفارغ</div>
                  <p className="text-[11px] text-neutral-300 leading-relaxed mt-0.5">{importError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setImportError(null)}
                className="text-neutral-400 hover:text-white text-xs cursor-pointer shrink-0"
                aria-label="إغلاق التنبيه"
              >
                ✕
              </button>
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setImportError(null);
                  multiFileInputRef.current?.click();
                }}
                className="min-h-[36px] px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-[11px] font-black cursor-pointer flex items-center gap-1.5"
              >
                <i className="fa-solid fa-rotate-right text-[10px]" />
                <span>اختيار ملف آخر</span>
              </button>
            </div>
          </div>
        )}
        {activeTab === 'drafts' ? (
          drafts.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mx-auto text-neutral-500 text-xl">
                <i className="fa-solid fa-folder-open" />
              </div>
              <p className="text-xs font-bold text-neutral-300">لا توجد مسودات محفوظة بعد</p>
              <p className="text-[11px] text-neutral-500 max-w-[260px] mx-auto">
                عند بدء تعديل أي مشروع داخل استوديو المونتاج يمكنك حفظه كمسودة والعودة إليه في أي وقت.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {drafts.map((draft) => {
                const isEditing = editingDraftId === draft.id;
                return (
                  <div
                    key={draft.id}
                    className="p-3 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-14 h-14 rounded-xl overflow-hidden border border-neutral-700 shrink-0 bg-black flex items-center justify-center">
                          {draft.clips[0]?.posterUrl ? (
                            <img
                              src={draft.clips[0].posterUrl}
                              alt={draft.title}
                              className="w-full h-full object-cover"
                            />
                          ) : draft.clips[0]?.url && isPlayableVideoClip(draft.clips[0].url, draft.clips[0].mediaType) ? (
                            <video
                              src={draft.clips[0].url}
                              muted
                              playsInline
                              preload="metadata"
                              className="w-full h-full object-cover"
                            />
                          ) : draft.clips[0]?.url ? (
                            <img
                              src={draft.clips[0].url}
                              alt={draft.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <i className="fa-solid fa-film text-neutral-600 text-base" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={draftTitleInput}
                                onChange={(e) => setDraftTitleInput(e.target.value)}
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-cyan-500/60 text-xs text-white focus:outline-none"
                                placeholder="اسم المسودة..."
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  onRenameDraft?.(draft.id, draftTitleInput);
                                  setEditingDraftId(null);
                                }}
                                className="min-h-[34px] px-2.5 rounded-lg bg-cyan-500 text-black text-[11px] font-black cursor-pointer shrink-0"
                              >
                                حفظ
                              </button>
                            </div>
                          ) : (
                            <div className="text-xs font-black text-white truncate">{draft.title}</div>
                          )}
                          <div className="text-[11px] text-neutral-400 font-mono tabular-nums mt-1 truncate">
                            {draft.isAutoSaved ? 'حفظ تلقائي عند الخروج · ' : ''}
                            {draft.clips.length} مقاطع · {draft.aspectRatio} · {draft.savedAt}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onLoadDraft(draft)}
                        className="min-h-[44px] px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black cursor-pointer whitespace-nowrap shrink-0"
                      >
                        متابعة
                      </button>
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-neutral-800/80">
                      {onRenameDraft && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingDraftId(null);
                            } else {
                              setEditingDraftId(draft.id);
                              setDraftTitleInput(draft.title);
                            }
                          }}
                          className="min-h-[38px] px-3 rounded-xl bg-neutral-950 border border-neutral-800 hover:border-cyan-500/50 text-neutral-300 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <i className="fa-solid fa-pen text-[10px]" />
                          <span>{isEditing ? 'إلغاء' : 'تسمية'}</span>
                        </button>
                      )}
                      {onDuplicateDraft && (
                        <button
                          type="button"
                          onClick={() => onDuplicateDraft(draft.id)}
                          className="min-h-[38px] px-3 rounded-xl bg-neutral-950 border border-neutral-800 hover:border-cyan-500/50 text-neutral-300 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <i className="fa-solid fa-copy text-[10px]" />
                          <span>نسخ</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteDraft(draft.id)}
                        className="min-h-[38px] px-3 rounded-xl bg-neutral-950 border border-neutral-800 hover:border-rose-500/60 text-rose-400 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                        title="حذف المسودة"
                      >
                        <i className="fa-solid fa-trash text-[10px]" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="space-y-3">
            {/* Album Filter Row */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {albumCategories.map((album) => (
                <button
                  key={album}
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setSelectedAlbum(album);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 cursor-pointer border transition-colors ${
                    selectedAlbum === album
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                  }`}
                >
                  {album}
                </button>
              ))}
            </div>

            {/* Helpful non-jumping guidance line */}
            <div className="flex items-center justify-between text-[11px] text-neutral-400 px-0.5">
              <span>اضغط على الصور أو الفيديوهات لتحديدها بالترتيب (بدون انتقال مفاجئ)</span>
              <span className="font-mono text-cyan-400 tabular-nums">
                {selectedClips.length} محدد
              </span>
            </div>

            {/* 3-Column Multi-Select Grid */}
            <div className="grid grid-cols-3 gap-2">
              {/* Upload Tile */}
              <button
                type="button"
                onClick={() => multiFileInputRef.current?.click()}
                className="aspect-[3/4] rounded-2xl border-2 border-dashed border-cyan-500/60 bg-cyan-950/25 hover:bg-cyan-950/45 flex flex-col items-center justify-center gap-2 p-2 text-center cursor-pointer transition-colors"
              >
                <div className="w-10 h-10 rounded-full bg-cyan-500/20 border border-cyan-400/60 flex items-center justify-center text-cyan-300">
                  <i className="fa-solid fa-photo-film text-base" />
                </div>
                <span className="text-[11px] font-black text-cyan-200 leading-tight">
                  استيراد متعدد من الجهاز
                </span>
                <span className="text-[9px] text-neutral-400">كل صيغ الفيديو والصور</span>
              </button>

              {filteredGallery.length === 0 && (
                <div className="col-span-2 aspect-[3/4] rounded-2xl border border-neutral-800 bg-neutral-900/70 p-3 flex flex-col items-center justify-center text-center gap-2">
                  <i className="fa-solid fa-film text-cyan-400 text-xl" />
                  <div className="text-[11px] font-black text-white">ارفع أي فيديو من جهازك</div>
                  <p className="text-[10px] text-neutral-400 leading-relaxed">
                    يدعم MP4, MOV, MKV, AVI, WEBM, 3GP, HEVC/H.265 مع معالجة وتوافق تلقائي.
                  </p>
                </div>
              )}

              {filteredGallery.map((item) => {
                const selectionOrder = getSelectionIndex(item.id);
                const isSelected = selectionOrder !== -1;
                return (
                  <div
                    key={item.id}
                    onClick={() => handleToggleItem(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggleItem(item);
                      }
                    }}
                    className={`relative aspect-[3/4] rounded-2xl overflow-hidden cursor-pointer border-2 transition-all group ${
                      isSelected
                        ? 'border-cyan-400 ring-2 ring-cyan-400/30 scale-[0.98]'
                        : 'border-neutral-800 hover:border-neutral-600'
                    }`}
                  >
                    {item.posterUrl ? (
                      <img
                        src={item.posterUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : item.url && isPlayableVideoClip(item.url, item.mediaType) ? (
                      <video
                        src={item.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : item.url ? (
                      <img
                        src={item.url}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : null}

                    {/* Subtle Gradient Scrim */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/35 pointer-events-none" />

                    {/* Top Right Selection Circle Badge (1, 2, 3...) */}
                    <div
                      className={`absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black font-mono transition-all border ${
                        isSelected
                          ? 'bg-cyan-400 text-black border-white shadow-lg'
                          : 'bg-black/55 text-white/70 border-white/50'
                      }`}
                    >
                      {isSelected ? selectionOrder + 1 : ''}
                    </div>

                    {/* Top Left Media Type & Duration */}
                    <div className="absolute top-2 left-2 flex items-center gap-1 text-[9px] font-mono font-bold text-white bg-black/65 px-1.5 py-0.5 rounded-md">
                      <i
                        className={`fa-solid ${
                          item.mediaType === 'video' ? 'fa-video text-cyan-400' : 'fa-image text-amber-400'
                        } text-[8px]`}
                      />
                      <span className="tabular-nums">{item.durationSec}ث</span>
                    </div>

                    {/* Bottom Label */}
                    <div className="absolute bottom-1.5 right-2 left-2 text-right">
                      <div className="text-[10px] font-bold text-white truncate">{item.title}</div>
                      <div className="text-[9px] text-neutral-300 truncate">{item.category}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Inline Pre-Trim Modal if triggered for a selected clip */}
      {preTrimClip && (
        <div className="border-t border-cyan-500/40 bg-neutral-900/95 p-3 space-y-2.5 animate-in slide-in-from-bottom shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <i className="fa-solid fa-scissors text-cyan-400 text-xs" />
              <span className="text-xs font-black text-white truncate">
                القص المسبق: {preTrimClip.title}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPreTrimClipId(null)}
              className="px-2.5 py-1 rounded-lg bg-cyan-500 text-black text-[10px] font-black cursor-pointer"
            >
              تطبيق
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-[10px]">
            <div>
              <div className="flex justify-between text-neutral-300 mb-1">
                <span>بداية القص</span>
                <span className="font-mono text-cyan-400 tabular-nums">
                  {formatStudioTime(preTrimClip.trimStartSec)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0.5, preTrimClip.durationSec - 0.5)}
                step={0.5}
                value={preTrimClip.trimStartSec}
                onChange={(e) =>
                  handleUpdatePreTrim(preTrimClip.id, Number(e.target.value), preTrimClip.trimEndSec)
                }
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-neutral-300 mb-1">
                <span>نهاية القص</span>
                <span className="font-mono text-cyan-400 tabular-nums">
                  {formatStudioTime(preTrimClip.trimEndSec)}
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={preTrimClip.durationSec}
                step={0.5}
                value={preTrimClip.trimEndSec}
                onChange={(e) =>
                  handleUpdatePreTrim(preTrimClip.id, preTrimClip.trimStartSec, Number(e.target.value))
                }
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-neutral-400 font-mono tabular-nums">
            <span>المدة الأصلية: {preTrimClip.durationSec}ث</span>
            <span className="text-emerald-400 font-bold">
              المدة بعد القص: {(preTrimClip.trimEndSec - preTrimClip.trimStartSec).toFixed(1)}ث
            </span>
          </div>
        </div>
      )}

      {/* Bottom Selected Media Tray & Merge + Enter Studio CTA */}
      {selectedClips.length > 0 && (
        <div className="border-t border-neutral-800 bg-neutral-950/98 p-3 space-y-2.5 shrink-0">
          {/* Selected Clips Sequence Strip */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {selectedClips.map((clip, idx) => (
              <div
                key={clip.id}
                className="relative shrink-0 w-24 rounded-xl bg-neutral-900 border border-neutral-800 p-1.5 space-y-1"
              >
                <div className="relative h-12 rounded-lg overflow-hidden bg-black">
                  {clip.posterUrl ? (
                    <img src={clip.posterUrl} alt={clip.title} className="w-full h-full object-cover" />
                  ) : isPlayableVideoClip(clip.url, clip.mediaType) ? (
                    <video
                      src={clip.url}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : clip.url ? (
                    <img src={clip.url} alt={clip.title} className="w-full h-full object-cover" />
                  ) : null}
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-cyan-400 text-black text-[9px] font-black font-mono flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClips((prev) => prev.filter((c) => c.id !== clip.id));
                      if (preTrimClipId === clip.id) setPreTrimClipId(null);
                    }}
                    className="absolute top-1 left-1 w-4 h-4 rounded-full bg-black/75 text-white text-[9px] flex items-center justify-center cursor-pointer"
                    title="إزالة"
                  >
                    ✕
                  </button>
                </div>

                {/* Per-clip Pre-Trim & Reorder Row */}
                <div className="flex items-center justify-between gap-0.5">
                  <button
                    type="button"
                    onClick={() => handleMoveClip(idx, -1)}
                    disabled={idx === 0}
                    className="w-5 h-5 rounded bg-neutral-800 text-neutral-300 disabled:opacity-30 text-[9px] flex items-center justify-center cursor-pointer"
                    title="تقديم"
                  >
                    <i className="fa-solid fa-chevron-right" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPreTrimClipId((prev) => (prev === clip.id ? null : clip.id))
                    }
                    className={`flex-1 h-5 rounded text-[9px] font-bold flex items-center justify-center gap-0.5 cursor-pointer ${
                      preTrimClipId === clip.id
                        ? 'bg-cyan-500 text-black'
                        : 'bg-neutral-800 text-cyan-300 hover:bg-neutral-700'
                    }`}
                    title="قص مسبق للمقطع"
                  >
                    <i className="fa-solid fa-scissors text-[8px]" />
                    <span className="font-mono tabular-nums">
                      {(clip.trimEndSec - clip.trimStartSec).toFixed(0)}ث
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveClip(idx, 1)}
                    disabled={idx === selectedClips.length - 1}
                    className="w-5 h-5 rounded bg-neutral-800 text-neutral-300 disabled:opacity-30 text-[9px] flex items-center justify-center cursor-pointer"
                    title="تأخير"
                  >
                    <i className="fa-solid fa-chevron-left" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Merge Option + Quick Publish vs Video Editor Engine CTAs */}
          <div className="flex items-center gap-2">
            {selectedClips.length >= 2 && (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  setMergeMode((prev) => !prev);
                }}
                className={`min-h-[46px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  mergeMode
                    ? 'bg-emerald-950/70 border-emerald-400 text-emerald-300'
                    : 'bg-neutral-900 border-neutral-700 text-neutral-300'
                }`}
              >
                <i className={`fa-solid ${mergeMode ? 'fa-link' : 'fa-layer-group'}`} />
                <span>{mergeMode ? 'دمج' : 'عادي'}</span>
              </button>
            )}

            {onQuickPublish && (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  const shouldMerge = selectedClips.length >= 2 && mergeMode;
                  const prepared = selectedClips.map((c) => ({
                    ...c,
                    isMerged: shouldMerge,
                  }));
                  onQuickPublish(prepared, shouldMerge);
                }}
                className="min-h-[46px] px-3.5 rounded-xl bg-linear-to-r from-cyan-500 to-sky-500 hover:brightness-110 text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-cyan-500/20 cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.98] transition-all"
              >
                <i className="fa-solid fa-paper-plane text-[11px]" />
                <span>نشر مباشر</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                const prepared = selectedClips.map((c) => ({
                  ...c,
                  isMerged: selectedClips.length >= 2 && mergeMode,
                }));
                onEnterStudio(prepared, selectedClips.length >= 2 && mergeMode);
              }}
              className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/60 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all"
            >
              <span className="truncate">
                {selectedClips.length >= 2 && mergeMode
                  ? `دمج وتعديل (${selectedClips.length})`
                  : `استديو المونتاج (${selectedClips.length})`}
              </span>
              <span className="font-mono text-[10px] text-cyan-300 tabular-nums shrink-0">
                · {totalSelectedDuration.toFixed(1)}ث
              </span>
              <i className="fa-solid fa-wand-magic-sparkles text-cyan-400 text-xs shrink-0" />
            </button>
          </div>
        </div>
      )}

      {/* Publication Choice Dialog (Modal / Bottom Sheet): Quick Publish vs Video Editor Engine */}
      {pendingChoiceClips && pendingChoiceClips.length > 0 && (
        <div
          className="absolute inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4 animate-in fade-in"
          onClick={() => setPendingChoiceClips(null)}
        >
          <div
            className="w-full max-w-[390px] rounded-3xl bg-neutral-950 border border-neutral-800 p-4 space-y-3.5 text-right shadow-2xl animate-in slide-in-from-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Dialog Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/50 flex items-center justify-center text-cyan-300">
                  <i className="fa-solid fa-clapperboard text-sm" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-white">خيارات النشر</h4>
                  <span className="text-[10px] font-mono text-cyan-400">
                    {pendingChoiceClips.length} {pendingChoiceClips.length > 1 ? 'مقاطع محددة' : 'مقطع محدد'} ·{' '}
                    {pendingChoiceClips
                      .reduce((acc, c) => acc + Math.max(0.5, c.trimEndSec - c.trimStartSec), 0)
                      .toFixed(1)}
                    ث
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingChoiceClips(null)}
                className="w-8 h-8 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
                aria-label="إغلاق"
              >
                ✕
              </button>
            </div>

            {/* Selected Clip Preview Strip (live player + smart fallback preview for HEVC/MOV) */}
            <div className="space-y-2">
              {(() => {
                const first = pendingChoiceClips[0];
                const canPlayVideo = isPlayableVideoClip(first.url, first.mediaType);
                const useSmartCard =
                  choiceVideoFallbackActive || first.codecFallbackMode === 'smart_cover';
                const sizeLabel = formatFileSizeLabel(first.fileSizeBytes);
                return isPreviewingChoiceVideo && canPlayVideo ? (
                  <div className="relative rounded-2xl overflow-hidden bg-black border border-cyan-500/50 aspect-[9/12] max-h-[240px] mx-auto flex items-center justify-center">
                    {useSmartCard ? (
                      <div className="w-full h-full relative flex flex-col items-center justify-center bg-neutral-950">
                        {first.posterUrl && (
                          <img
                            src={first.posterUrl}
                            alt={first.title}
                            className="w-full h-full object-cover animate-cinematic-zoom"
                          />
                        )}
                        <div className="absolute bottom-2 inset-x-2 p-2 rounded-xl bg-black/80 backdrop-blur-md border border-cyan-500/40 text-center space-y-1">
                          <div className="text-[10px] font-black text-cyan-300">
                            وضع المعاينة التوافقية ({first.fileFormat || 'VIDEO'})
                          </div>
                          <div className="text-[9px] text-neutral-300 font-mono">
                            {[sizeLabel, `${first.durationSec}ث`, 'جاهز للنشر'].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <video
                        src={first.url}
                        poster={first.posterUrl}
                        controls
                        autoPlay
                        playsInline
                        className="w-full h-full object-contain bg-black"
                        onError={() => {
                          setChoiceVideoFallbackActive(true);
                        }}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setIsPreviewingChoiceVideo(false)}
                      className="absolute top-2 left-2 px-2.5 py-1 rounded-lg bg-black/75 border border-white/20 text-[10px] font-bold text-white cursor-pointer"
                    >
                      إنهاء المعاينة
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-neutral-900/90 border border-neutral-800">
                    <div className="relative w-12 h-14 rounded-xl overflow-hidden bg-black border border-neutral-700 shrink-0">
                      {first.posterUrl ? (
                        <img src={first.posterUrl} alt={first.title} className="w-full h-full object-cover" />
                      ) : canPlayVideo ? (
                        <video
                          src={first.url}
                          muted
                          playsInline
                          preload="auto"
                          className="w-full h-full object-cover"
                        />
                      ) : first.url ? (
                        <img src={first.url} alt={first.title} className="w-full h-full object-cover" />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-white truncate">{first.title}</span>
                        {first.fileFormat && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/35 text-[9px] font-mono text-cyan-300 shrink-0">
                            {first.fileFormat}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-300 leading-relaxed mt-0.5">
                        {useSmartCard
                          ? `تم قبول الملف (${sizeLabel || `${first.durationSec}ث`}) بوضع التوافق الذكي — جاهز للنشر أو التعديل.`
                          : 'هل تريد نشر الفيديو مباشرة أم التعديل عليه أولاً في استديو ساري؟'}
                      </p>
                      {canPlayVideo && (
                        <button
                          type="button"
                          onClick={() => setIsPreviewingChoiceVideo(true)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                        >
                          <i className="fa-solid fa-play text-[10px]" />
                          <span>معاينة الفيديو قبل النشر</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Action 1: Quick Publish (Skip Editor) & Action 2: Edit in Sari Studio */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  const shouldMerge = pendingChoiceClips.length >= 2 && mergeMode;
                  const prepared = pendingChoiceClips.map((c) => ({
                    ...c,
                    isMerged: shouldMerge,
                  }));
                  setPendingChoiceClips(null);
                  if (onQuickPublish) {
                    onQuickPublish(prepared, shouldMerge);
                  } else {
                    onEnterStudio(prepared, shouldMerge);
                  }
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-linear-to-r from-cyan-400 via-sky-500 to-cyan-500 hover:brightness-110 text-black font-black text-xs flex items-center justify-between cursor-pointer shadow-lg shadow-cyan-500/20 transition-all active:scale-[0.98]"
              >
                <span className="flex items-center gap-2">
                  <i className="fa-solid fa-paper-plane" />
                  <span>نشر فوري ومباشر الآن</span>
                </span>
                <span className="text-[10px] font-black bg-black/15 px-2 py-0.5 rounded-lg">
                  تخطي المونتاج ⚡
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  const shouldMerge = pendingChoiceClips.length >= 2 && mergeMode;
                  const prepared = pendingChoiceClips.map((c) => ({
                    ...c,
                    isMerged: shouldMerge,
                  }));
                  setPendingChoiceClips(null);
                  onEnterStudio(prepared, shouldMerge);
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/60 text-white font-black text-xs flex items-center justify-between cursor-pointer transition-colors active:scale-[0.98]"
              >
                <span className="flex items-center gap-2">
                  <i className="fa-solid fa-wand-magic-sparkles text-cyan-400" />
                  <span>تعديل احترافي في استديو ساري</span>
                </span>
                <span className="text-[10px] font-bold text-cyan-300">
                  محرك الفيديو 🎬
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setPendingChoiceClips(null);
              }}
              className="w-full py-2 rounded-xl bg-neutral-900/70 hover:bg-neutral-900 text-neutral-400 hover:text-white text-[11px] font-bold cursor-pointer"
            >
              تحديد مقاطع إضافية أولاً
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
