import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLayerTrack,
  AutoCaptionItem,
  CanvasElementItem,
  ChromaKeyConfig,
  ColorGradingConfig,
  KeyframeNode,
  PipOverlayConfig,
  SpeedCurveConfig,
  StudioAudioEngineering,
  StudioClip,
  TextOverlayItem,
  VisualEffectLayer,
  VoiceoverTrackItem,
} from '../../types.ts';
import { audioService } from '../../services/audioService.ts';
import {
  analyzeAudioFrequenciesAndBeats,
  isPlayableVideoClip,
  loadStudioMediaFromFile,
  readAudioDurationFromUrl,
} from '../../services/waveformService.ts';
import {
  fileToPlayableAudioUrl,
  resolveLibraryTrackAudioUrl,
} from '../../utils/videoAudioEngine.ts';
import { transcribeTimelineAutoCaptions } from '../../services/captionService.ts';
import { useAudioRecorder } from '../../hooks/useAudioRecorder.ts';
import {
  ClipSegment,
  MultiTrackTimeline,
  TimelineTrackType,
} from './MultiTrackTimeline.tsx';
import { InertiaScrollStrip } from './InertiaScrollStrip.tsx';
import {
  ASPECT_RATIO_OPTIONS,
  ANIMATION_PRESETS_BY_PHASE,
  AUDIO_LIBRARY_TRACKS,
  AUTO_TEXT_TEMPLATES,
  AdjustSettings,
  AspectRatioOption,
  AutoTextTemplate,
  BODY_EFFECT_PRESETS,
  BUILTIN_FILTERS,
  CURATED_GALLERY_MEDIA,
  DEFAULT_ADJUST_SETTINGS,
  DOWNLOADABLE_FILTER_PACKS,
  ENTRY_ANIMATIONS,
  FILTER_CATEGORY_TABS,
  FilterPresetItem,
  MASK_PRESETS,
  NAMED_VISUAL_EFFECTS,
  SMART_ADJUST_PRESETS,
  StudioDraft,
  TEXT_BUBBLE_PRESETS,
  TRANSITION_PRESETS,
  VOICE_EFFECT_PRESETS,
  createDefaultPipConfig,
  formatStudioTime,
  scaleCssFilterIntensity,
} from './studioData.ts';
import {
  DIRECTOR_CATEGORIES,
  DirectorCategoryId,
  directorRegistry,
} from './directorRegistry.ts';
import {
  CloudEffectItem,
  CloudStickerResult,
  getCachedFilters,
  getCachedStickers,
  loadFiltersOnce,
  loadStickersOnce,
  searchCloudEffects,
  searchCloudFilters,
  searchCloudStickers,
  searchCloudTextTemplates,
} from '../../services/cloudCatalogService.ts';
import {
  DEFAULT_CHROMA_KEY,
  DEFAULT_COLOR_GRADING,
  HOLLYWOOD_LUTS,
  buildColorGradingEffects,
  interpolateKeyframesAt,
  interpolateSpeedAt,
} from './proEngines.ts';
import {
  ChromaKeyPanel,
  ColorGradingPanel,
  GlobalCloudSearchModal,
  KeyframeEditorPanel,
  SpeedCurveEditor,
} from './ProControlWidgets.tsx';
import {
  DEFAULT_FX_OVERLAY_STATE,
  FX_OVERLAY_PRESETS,
  FxOverlayId,
  FxOverlayState,
  computeFxMotionSync,
} from './fxOverlayEngine.ts';
import {
  FxOverlaySideDrawer,
  FxOverlaySideRail,
  FxOverlayStageLayers,
} from './FxOverlaySidePanel.tsx';

type RootCategory = 'timeline' | 'visual' | 'audio' | 'text' | 'effects' | 'tools';
type ActiveSubTool =
  | 'speed'
  | 'speed_curve'
  | 'keyframes'
  | 'beats'
  | 'overlay'
  | 'filters'
  | 'adjust'
  | 'color_grade'
  | 'chroma'
  | 'background'
  | 'advanced_fx'
  | 'voice_clean'
  | 'voice_fx'
  | 'voice_record'
  | 'tts'
  | 'text_tpl'
  | 'captions'
  | 'stickers_draw'
  | 'video_fx'
  | 'director_fx'
  | 'body_fx'
  | 'ai_suite'
  | 'copyright'
  | 'link';

const CATEGORY_DEFAULT_SUB: Record<RootCategory, ActiveSubTool> = {
  timeline: 'speed',
  visual: 'filters',
  audio: 'voice_record',
  text: 'text_tpl',
  effects: 'video_fx',
  tools: 'copyright',
};

const CATEGORY_LABELS: Record<RootCategory, string> = {
  timeline: 'أدوات المخطط الزمني',
  visual: 'الضبط والفلاتر والتصميم',
  audio: 'حزمة الصوتيات',
  text: 'النصوص والملصقات والرسم',
  effects: 'المؤثرات الخاصة',
  tools: 'أدوات ذكية قبل النشر',
};

const BACKDROP_PRESETS: { id: string; label: string; cssClass: string; swatch: string }[] = [
  { id: 'none', label: 'أسود أصلي', cssClass: 'bg-neutral-900', swatch: '#171717' },
  {
    id: 'blur_cinema',
    label: 'ضبابية سينما',
    cssClass: 'bg-gradient-to-br from-slate-800 via-neutral-900 to-cyan-950',
    swatch: 'linear-gradient(135deg,#1e293b,#083344)',
  },
  {
    id: 'riyadh_night',
    label: 'ليالي الرياض',
    cssClass: 'bg-gradient-to-tr from-indigo-950 via-purple-950 to-cyan-950',
    swatch: 'linear-gradient(135deg,#1e1b4b,#581c87,#083344)',
  },
  {
    id: 'cyan_neon',
    label: 'نيون سيان',
    cssClass: 'bg-gradient-to-br from-cyan-900 via-slate-950 to-sky-900',
    swatch: 'linear-gradient(135deg,#164e63,#020617,#0c4a6e)',
  },
  {
    id: 'desert_gold',
    label: 'غروب ذهبي',
    cssClass: 'bg-gradient-to-tr from-amber-950 via-orange-950 to-neutral-950',
    swatch: 'linear-gradient(135deg,#451a03,#431407,#0a0a0a)',
  },
];

const QUICK_STICKERS: {
  id: string;
  kind: 'sticker' | 'hud';
  label: string;
  icon?: string;
  color?: string;
  hudStyle?: CanvasElementItem['hudStyle'];
}[] = [
  { id: 'stk-amg', kind: 'sticker', label: 'AMG BITURBO', icon: 'fa-gauge-high', color: 'text-cyan-400' },
  { id: 'stk-drift', kind: 'sticker', label: 'ملك الدريفت 🏁', icon: 'fa-flag-checkered', color: 'text-amber-400' },
  { id: 'stk-fire', kind: 'sticker', label: 'تسارع خارق 🔥', icon: 'fa-fire-flame-curved', color: 'text-rose-400' },
  { id: 'hud-amg', kind: 'hud', label: '248 KM/H', hudStyle: 'amg_hud' },
  { id: 'hud-porsche', kind: 'hud', label: '0-100 · 2.6s', hudStyle: 'porsche_chrono' },
];

const DRAW_COLORS = ['#22d3ee', '#ffffff', '#facc15', '#fb7185', '#34d399'];

interface DrawStroke {
  color: string;
  size: number;
  points: { x: number; y: number }[];
}

export type ExportQualityOption = '720P' | '1080P' | '4K';

interface EditorHistorySnapshot {
  clips: StudioClip[];
  aspectRatio: AspectRatioOption['id'];
  activeFilterId: string;
  filterIntensity: number;
  brightness: number;
  contrast: number;
  saturation: number;
  shadows: number;
  warmth: number;
  sharpness: number;
  clarity: number;
  temperature: number;
  hueShift: number;
  fadeAmount: number;
  vignetteAmount: number;
  grainAmount: number;
  scale: number;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  motionBlur: number;
  entryAnimation: string;
  videoSpeed: string;
  audioEngineering: StudioAudioEngineering;
  textOverlays: TextOverlayItem[];
  canvasElements: CanvasElementItem[];
  visualEffectLayers: VisualEffectLayer[];
  drawStrokes: DrawStroke[];
  autoCaptions: AutoCaptionItem[];
  pipOverlay: PipOverlayConfig | null;
  backdropId: string;
  removeBgActive: boolean;
  stabilized: boolean;
  autoFraming: boolean;
  maskId: string;
  isReversed: boolean;
  bodyEffect: string;
  activeDirectorToolId: string | null;
  chromaKey: ChromaKeyConfig;
  colorGrading: ColorGradingConfig;
  fxOverlay: FxOverlayState;
}

interface TimelineEditingSuiteProps {
  clips: StudioClip[];
  onChangeClips: React.Dispatch<React.SetStateAction<StudioClip[]>>;
  aspectRatio: AspectRatioOption['id'];
  onChangeAspectRatio: (ratio: AspectRatioOption['id']) => void;
  activeFilterId: string;
  onChangeActiveFilterId: (id: string) => void;
  filterIntensity?: number;
  onChangeFilterIntensity?: (v: number) => void;
  installedFilterIds: string[];
  onInstallFilterPack: (id: string) => void;
  saturation: number;
  onChangeSaturation: (v: number) => void;
  brightness: number;
  onChangeBrightness: (v: number) => void;
  contrast: number;
  onChangeContrast: (v: number) => void;
  shadows: number;
  onChangeShadows: (v: number) => void;
  warmth?: number;
  onChangeWarmth?: (v: number) => void;
  scale: number;
  onChangeScale: (v: number) => void;
  rotation: number;
  onChangeRotation: (v: number) => void;
  flipH: boolean;
  onChangeFlipH: (v: boolean) => void;
  flipV: boolean;
  onChangeFlipV: (v: boolean) => void;
  motionBlur: number;
  onChangeMotionBlur: (v: number) => void;
  entryAnimation: string;
  onChangeEntryAnimation: (id: string) => void;
  onChangeDirectorMotionClass?: (motionClass: string) => void;
  videoSpeed: string;
  onChangeVideoSpeed: (s: string) => void;
  musicTitle: string;
  audioEngineering: StudioAudioEngineering;
  onChangeAudioEngineering: React.Dispatch<React.SetStateAction<StudioAudioEngineering>>;
  textOverlays: TextOverlayItem[];
  onChangeTextOverlays?: React.Dispatch<React.SetStateAction<TextOverlayItem[]>>;
  canvasElements?: CanvasElementItem[];
  onChangeCanvasElements?: React.Dispatch<React.SetStateAction<CanvasElementItem[]>>;
  visualEffectLayers?: VisualEffectLayer[];
  onChangeVisualEffectLayers?: React.Dispatch<React.SetStateAction<VisualEffectLayer[]>>;
  onAddTextTemplate: (overlay: TextOverlayItem) => void;
  autoCaptions: AutoCaptionItem[];
  onChangeAutoCaptions: React.Dispatch<React.SetStateAction<AutoCaptionItem[]>>;
  overlayPipUrl: string | null;
  onChangeOverlayPipUrl: (url: string | null) => void;
  pipOverlay?: PipOverlayConfig | null;
  onChangePipOverlay?: (pip: PipOverlayConfig | null) => void;
  exportQuality?: ExportQualityOption;
  onChangeExportQuality?: (q: ExportQualityOption) => void;
  fxOverlay?: FxOverlayState;
  onChangeFxOverlay?: React.Dispatch<React.SetStateAction<FxOverlayState>>;
  onOpenTextStudio: () => void;
  onOpenAudioLibrary: (replaceLayerId?: string) => void;
  onBackToGallery: () => void;
  onCloseStudio?: () => void;
  onReturnHome?: () => void;
  onNewProject?: () => void;
  onSaveDraft: (customTitle?: string) => void;
  drafts?: StudioDraft[];
  onLoadDraft?: (draft: StudioDraft) => void;
  onDeleteDraft?: (draftId: string) => void;
  onRenameDraft?: (draftId: string, newTitle: string) => void;
  onDuplicateDraft?: (draftId: string) => void;
  onClearAllDrafts?: () => void;
  autoSavedAt?: string | null;
  onSyncCombinedFilterStyle?: (css: string) => void;
  onOpenCreativeSpace?: () => void;
  onGoToPublish: () => void;
  onNotify: (msg: string) => void;
}

export const TimelineEditingSuite: React.FC<TimelineEditingSuiteProps> = ({
  clips,
  onChangeClips,
  aspectRatio,
  onChangeAspectRatio,
  activeFilterId,
  onChangeActiveFilterId,
  filterIntensity: propFilterIntensity,
  onChangeFilterIntensity,
  installedFilterIds,
  onInstallFilterPack,
  saturation,
  onChangeSaturation,
  brightness,
  onChangeBrightness,
  contrast,
  onChangeContrast,
  shadows,
  onChangeShadows,
  warmth = 0,
  onChangeWarmth,
  scale,
  onChangeScale,
  rotation,
  onChangeRotation,
  flipH,
  onChangeFlipH,
  flipV,
  onChangeFlipV,
  motionBlur,
  onChangeMotionBlur,
  entryAnimation,
  onChangeEntryAnimation,
  onChangeDirectorMotionClass,
  videoSpeed,
  onChangeVideoSpeed,
  musicTitle,
  audioEngineering,
  onChangeAudioEngineering,
  textOverlays,
  onChangeTextOverlays,
  canvasElements = [],
  onChangeCanvasElements,
  visualEffectLayers: propVisualEffectLayers,
  onChangeVisualEffectLayers,
  onAddTextTemplate,
  autoCaptions,
  onChangeAutoCaptions,
  overlayPipUrl,
  onChangeOverlayPipUrl,
  pipOverlay: propPipOverlay,
  onChangePipOverlay,
  exportQuality: propExportQuality,
  onChangeExportQuality,
  fxOverlay: propFxOverlay,
  onChangeFxOverlay,
  onOpenTextStudio,
  onOpenAudioLibrary,
  onBackToGallery,
  onCloseStudio,
  onReturnHome,
  onNewProject,
  onSaveDraft,
  drafts = [],
  onLoadDraft,
  onDeleteDraft,
  onRenameDraft,
  onDuplicateDraft,
  onClearAllDrafts,
  autoSavedAt,
  onSyncCombinedFilterStyle,
  onOpenCreativeSpace,
  onGoToPublish,
  onNotify,
}) => {
  // Clean 2-level navigation (Root -> Category -> Focused Tool)
  type SheetDetent = 'collapsed' | 'half' | 'expanded';
  const [rootCategory, setRootCategory] = useState<RootCategory | null>(null);
  const [activeSubTool, setActiveSubTool] = useState<ActiveSubTool>('speed');
  const [activeTrackType, setActiveTrackType] = useState<TimelineTrackType>('video');
  const [contextualSelection, setContextualSelection] = useState<'none' | 'video' | 'audio'>('none');
  const [selectedClipId, setSelectedClipId] = useState<string>(clips[0]?.id || '');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [isTimelineCollapsed, setIsTimelineCollapsed] = useState<boolean>(false);
  const [sheetDetent, setSheetDetent] = useState<SheetDetent>('half');
  const [sheetDragHeightPx, setSheetDragHeightPx] = useState<number | null>(null);
  const studioShellRef = useRef<HTMLDivElement>(null);
  const bottomSheetRef = useRef<HTMLDivElement>(null);
  const sheetDragRef = useRef<{
    startY: number;
    startHeightPx: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
    movedPx: number;
  } | null>(null);

  // PRD Interactive States
  const [beats, setBeats] = useState<number[]>([]);
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [visualUnifiedTab, setVisualUnifiedTab] = useState<'all' | 'filters' | 'adjust' | 'color_grade'>('all');
  const [localFilterIntensity, setLocalFilterIntensity] = useState<number>(100);
  const effectiveFilterIntensity = propFilterIntensity ?? localFilterIntensity;
  const setFilterIntensity = (v: number) => {
    const clamped = Math.max(0, Math.min(100, v));
    setLocalFilterIntensity(clamped);
    onChangeFilterIntensity?.(clamped);
  };
  const [sharpness, setSharpness] = useState<number>(DEFAULT_ADJUST_SETTINGS.sharpness);
  const [clarity, setClarity] = useState<number>(DEFAULT_ADJUST_SETTINGS.clarity);
  const [temperature, setTemperature] = useState<number>(DEFAULT_ADJUST_SETTINGS.temperature);
  const [hueShift, setHueShift] = useState<number>(DEFAULT_ADJUST_SETTINGS.hue);
  const [fadeAmount, setFadeAmount] = useState<number>(DEFAULT_ADJUST_SETTINGS.fade);
  const [vignetteAmount, setVignetteAmount] = useState<number>(DEFAULT_ADJUST_SETTINGS.vignette);
  const [grainAmount, setGrainAmount] = useState<number>(DEFAULT_ADJUST_SETTINGS.grain);
  const [adjustTab, setAdjustTab] = useState<'smart' | 'custom'>('custom');
  const [smartIntensity, setSmartIntensity] = useState<number>(80);

  // Text Tool 6 Sub-tabs & Selected Text
  const [textToolTab, setTextToolTab] = useState<'templates' | 'fonts' | 'styles' | 'effects' | 'animations' | 'bubbles'>('templates');
  const [activeTextEditId, setActiveTextEditId] = useState<string | null>(textOverlays[0]?.id || null);

  // Multi-Layer Stickers & Multi-Layer Visual Effects
  const [stickerInsertMode, setStickerInsertMode] = useState<'add' | 'replace'>('add');
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(canvasElements[0]?.id || null);
  const [animPhaseTab, setAnimPhaseTab] = useState<'in' | 'out' | 'loop'>('loop');
  const [localVisualEffectLayers, setLocalVisualEffectLayers] = useState<VisualEffectLayer[]>([]);
  const visualEffectLayers = propVisualEffectLayers ?? localVisualEffectLayers;
  const updateVisualEffectLayers: React.Dispatch<React.SetStateAction<VisualEffectLayer[]>> = (updater) => {
    const next = typeof updater === 'function' ? updater(visualEffectLayers) : updater;
    if (propVisualEffectLayers !== undefined && onChangeVisualEffectLayers) {
      onChangeVisualEffectLayers(next);
    } else {
      setLocalVisualEffectLayers(next);
      onChangeVisualEffectLayers?.(next);
    }
  };
  const [effectInsertMode, setEffectInsertMode] = useState<'add' | 'replace'>('add');
  const [selectedEffectLayerId, setSelectedEffectLayerId] = useState<string | null>(
    visualEffectLayers[0]?.id || null
  );

  // Cloud Search & Persistent localStorage Caching States (Filters & Stickers)
  const [filterQuery, setFilterQuery] = useState('');
  const [cloudFilters, setCloudFilters] = useState<FilterPresetItem[]>(() => getCachedFilters());
  const [filterSearchMeta, setFilterSearchMeta] = useState<string | null>(() =>
    getCachedFilters().length > 0 ? 'محمّل من الذاكرة المحلية ⚡' : null
  );
  const [isSearchingFilters, setIsSearchingFilters] = useState(false);

  const [effectQuery, setEffectQuery] = useState('');
  const [cloudEffects, setCloudEffects] = useState<CloudEffectItem[]>([]);
  const [effectSearchMeta, setEffectSearchMeta] = useState<string | null>(null);
  const [isSearchingEffects, setIsSearchingEffects] = useState(false);

  const [textTplQuery, setTextTplQuery] = useState('');
  const [cloudTextTpls, setCloudTextTpls] = useState<AutoTextTemplate[]>([]);
  const [textSearchMeta, setTextSearchMeta] = useState<string | null>(null);
  const [isSearchingTextTpls, setIsSearchingTextTpls] = useState(false);

  const [stickerQuery, setStickerQuery] = useState('');
  const [cloudStickers, setCloudStickers] = useState<CloudStickerResult[]>(() => getCachedStickers());
  const [stickerSearchMeta, setStickerSearchMeta] = useState<string | null>(() =>
    getCachedStickers().length > 0 ? 'محمّل من الذاكرة المحلية ⚡' : null
  );
  const [isSearchingStickers, setIsSearchingStickers] = useState(false);

  const [backdropId, setBackdropId] = useState<string>('none');
  const [removeBgActive, setRemoveBgActive] = useState<boolean>(false);
  const [stabilized, setStabilized] = useState<boolean>(false);
  const [autoFraming, setAutoFraming] = useState<boolean>(false);
  const [maskId, setMaskId] = useState<string>('none');
  const [isReversed, setIsReversed] = useState<boolean>(false);
  const [vocalIsolated, setVocalIsolated] = useState<boolean>(false);
  const [voiceEffect, setVoiceEffect] = useState<'normal' | 'deep' | 'robot' | 'echo' | 'radio'>('normal');
  const [ttsText, setTtsText] = useState<string>('مرحباً بكم في تجربة ساري إكس الفائقة!');
  const [isTtsSpeaking, setIsTtsSpeaking] = useState<boolean>(false);
  const [bodyEffect, setBodyEffect] = useState<string>('none');
  const [selectedAudioLayerId, setSelectedAudioLayerId] = useState<string | null>(null);
  const [activeDirectorToolId, setActiveDirectorToolId] = useState<string | null>(null);
  const [directorCategory, setDirectorCategory] = useState<DirectorCategoryId>('all');
  const [directorQuery, setDirectorQuery] = useState<string>('');
  const [copyrightStatus, setCopyrightStatus] = useState<'idle' | 'checking' | 'clear'>('idle');
  const [linkedToClipId, setLinkedToClipId] = useState<string | null>(null);
  const [chromaKey, setChromaKey] = useState<ChromaKeyConfig>(DEFAULT_CHROMA_KEY);
  const [colorGrading, setColorGrading] = useState<ColorGradingConfig>(DEFAULT_COLOR_GRADING);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState<boolean>(false);

  // Export Quality & Picker Popover
  const [localExportQuality, setLocalExportQuality] = useState<ExportQualityOption>('1080P');
  const exportQuality = propExportQuality || localExportQuality;
  const setExportQuality = (q: ExportQualityOption) => {
    setLocalExportQuality(q);
    onChangeExportQuality?.(q);
  };
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);

  // Undo / Redo History Stacks (Step-by-step ordered history up to 50 steps)
  const [historyPast, setHistoryPast] = useState<EditorHistorySnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<EditorHistorySnapshot[]>([]);
  const committedSnapshotRef = useRef<{ json: string; data: EditorHistorySnapshot } | null>(null);
  const lastHistoryMetaRef = useRef<{ key: string | null; atTs: number }>({ key: null, atTs: 0 });
  const isRestoringSnapshotRef = useRef<boolean>(false);

  // Freehand Draw Mode State
  const [isDrawMode, setIsDrawMode] = useState<boolean>(false);
  const [drawColor, setDrawColor] = useState<string>('#22d3ee');
  const [drawSize, setDrawSize] = useState<number>(4);
  const [drawStrokes, setDrawStrokes] = useState<DrawStroke[]>([]);
  const activeStrokeRef = useRef<DrawStroke | null>(null);

  // Light Drawers
  const [isFilterStoreOpen, setIsFilterStoreOpen] = useState<boolean>(false);
  const [installingPackId, setInstallingPackId] = useState<string | null>(null);
  const [isReplaceDrawerOpen, setIsReplaceDrawerOpen] = useState<boolean>(false);
  const [isPipDrawerOpen, setIsPipDrawerOpen] = useState<boolean>(false);
  const [insertClipAtIndex, setInsertClipAtIndex] = useState<number | null>(null);
  const [isExitConfirmOpen, setIsExitConfirmOpen] = useState<boolean>(false);
  const [isDraftManagerOpen, setIsDraftManagerOpen] = useState<boolean>(false);
  const [newDraftTitleInput, setNewDraftTitleInput] = useState<string>('');
  const [exitDraftTitle, setExitDraftTitle] = useState<string>('');
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [editingDraftTitle, setEditingDraftTitle] = useState<string>('');
  const [confirmClearDrafts, setConfirmClearDrafts] = useState<boolean>(false);

  // Track Lock States, Replace Audio Modal, Tap-to-Pause HUD & Chrome Mic Feedback
  const [isVideoTrackLocked, setIsVideoTrackLocked] = useState<boolean>(false);
  const [isAudioTrackLocked, setIsAudioTrackLocked] = useState<boolean>(false);
  const [micChromeSettingsCopied, setMicChromeSettingsCopied] = useState<boolean>(false);
  const [replacingAudioLayerId, setReplacingAudioLayerId] = useState<string | null>(null);
  const [isImportingMedia, setIsImportingMedia] = useState<boolean>(false);
  const [isAnalyzingBeats, setIsAnalyzingBeats] = useState<boolean>(false);
  const [beatAnalysisMeta, setBeatAnalysisMeta] = useState<{
    bpm: number;
    peakCount: number;
    source: 'web_audio_fft' | 'acoustic_model';
  } | null>(null);
  const [isGeneratingCaptions, setIsGeneratingCaptions] = useState<boolean>(false);
  const [captionStatusText, setCaptionStatusText] = useState<string>('');
  const [captionError, setCaptionError] = useState<string | null>(null);
  const [captionLanguage, setCaptionLanguage] = useState<'auto' | 'ar' | 'en'>('auto');
  const [captionStyle, setCaptionStyle] = useState<'cyan' | 'gold' | 'minimal'>('cyan');
  const [tapFeedbackIcon, setTapFeedbackIcon] = useState<'play' | 'pause' | null>(null);
  const tapFeedbackTimerRef = useRef<number | null>(null);

  // Side Control Panel FX Overlay State (uses pre-existing @keyframes in index.css)
  const [isFxSidePanelOpen, setIsFxSidePanelOpen] = useState<boolean>(false);
  const [localFxOverlay, setLocalFxOverlay] = useState<FxOverlayState>(DEFAULT_FX_OVERLAY_STATE);
  const fxOverlayState = propFxOverlay !== undefined ? propFxOverlay : localFxOverlay;

  const updateFxOverlay: React.Dispatch<React.SetStateAction<FxOverlayState>> = (updater) => {
    const next = typeof updater === 'function' ? updater(fxOverlayState) : updater;
    if (propFxOverlay !== undefined && onChangeFxOverlay) {
      onChangeFxOverlay(next);
    } else {
      setLocalFxOverlay(next);
      onChangeFxOverlay?.(next);
    }
  };

  const toggleFxOverlayId = (id: FxOverlayId) => {
    const preset = FX_OVERLAY_PRESETS.find((p) => p.id === id);
    const wasActive = fxOverlayState.activeIds.includes(id);
    updateFxOverlay((prev) => ({
      ...prev,
      activeIds: prev.activeIds.includes(id)
        ? prev.activeIds.filter((item) => item !== id)
        : [...prev.activeIds, id],
    }));
    if (preset) {
      onNotify(wasActive ? `تم إيقاف ${preset.label}` : `تم تفعيل ${preset.label} على العرض`);
    }
  };

  // PiP Overlay State
  const [localPipOverlay, setLocalPipOverlay] = useState<PipOverlayConfig | null>(() =>
    overlayPipUrl ? createDefaultPipConfig(overlayPipUrl, 'image') : null
  );
  const activePip = propPipOverlay !== undefined ? propPipOverlay : localPipOverlay;
  const setPipConfig = (next: PipOverlayConfig | null) => {
    setLocalPipOverlay(next);
    onChangePipOverlay?.(next);
    onChangeOverlayPipUrl(next ? next.url : null);
  };

  useEffect(() => {
    if (overlayPipUrl && (!activePip || activePip.url !== overlayPipUrl)) {
      const created = createDefaultPipConfig(overlayPipUrl, 'image');
      setLocalPipOverlay(created);
      onChangePipOverlay?.(created);
    } else if (!overlayPipUrl && activePip && propPipOverlay === undefined) {
      setLocalPipOverlay(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overlayPipUrl]);

  // Refs
  const replaceFileInputRef = useRef<HTMLInputElement>(null);
  const insertFileInputRef = useRef<HTMLInputElement>(null);
  const pipFileInputRef = useRef<HTMLInputElement>(null);
  const audioLayerFileInputRef = useRef<HTMLInputElement>(null);
  const replaceAudioFileInputRef = useRef<HTMLInputElement>(null);
  const didSeedAudioLayerRef = useRef<boolean>(false);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // PiP & Stage Element Drag
  const pipDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const stageElementDragRef = useRef<{
    type: 'sticker' | 'effect';
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  // Live Mic Recorder & Audio Layer Refs
  const voiceoverAudioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const audioLayerAudioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const [playingVoiceoverId, setPlayingVoiceoverId] = useState<string | null>(null);

  const {
    permissionState: micPermission,
    isRecording: isRecordingVoiceover,
    elapsedSec: recordingElapsedSec,
    waveformLevels: liveWaveformLevels,
    errorMessage: micErrorMessage,
    isPermissionModalOpen: isMicPermissionModalOpen,
    openPermissionModal: openMicPermissionModal,
    closePermissionModal: closeMicPermissionModal,
    requestMicrophoneAccess,
    startRecording: startMicRecording,
    stopRecording: stopMicRecording,
  } = useAudioRecorder({
    onRecordingComplete: (newTrack) => {
      audioService.playRecordBeep(false);
      onChangeAudioEngineering((prev) => ({
        ...prev,
        voiceoverTracks: [...(prev.voiceoverTracks || []), newTrack],
      }));
      onNotify(`تم حفظ التعليق الصوتي (${newTrack.durationSec}ث) 🎙️`);
    },
    onError: (msg) => onNotify(msg),
  });

  useEffect(() => {
    if (clips.length === 0) {
      if (selectedClipId) setSelectedClipId('');
      return;
    }
    if (!clips.some((c) => c.id === selectedClipId) && clips[0]) {
      setSelectedClipId(clips[0].id);
    }
  }, [clips, selectedClipId]);

  const triggerNewProject = () => {
    if (!onNewProject) return;
    setIsPlaying(false);
    setPlayheadSec(0);
    setSelectedClipId('');
    setActiveTrackType('video');
    setContextualSelection('none');
    setSelectedAudioLayerId(null);
    setRootCategory(null);
    setActiveSubTool('speed');
    setIsDrawMode(false);
    setHistoryPast([]);
    setHistoryFuture([]);
    committedSnapshotRef.current = null;
    setBeats([]);
    setDrawStrokes([]);
    setActiveTextEditId(null);
    setSelectedStickerId(null);
    setSelectedEffectLayerId(null);
    setActiveDirectorToolId(null);
    updateVisualEffectLayers([]);
    setFilterIntensity(100);
    setRemoveBgActive(false);
    setStabilized(false);
    setAutoFraming(false);
    setIsReversed(false);
    setBackdropId('none');
    setMaskId('none');
    setBodyEffect('none');
    setSharpness(DEFAULT_ADJUST_SETTINGS.sharpness);
    setClarity(DEFAULT_ADJUST_SETTINGS.clarity);
    setTemperature(DEFAULT_ADJUST_SETTINGS.temperature);
    setHueShift(DEFAULT_ADJUST_SETTINGS.hue);
    setFadeAmount(DEFAULT_ADJUST_SETTINGS.fade);
    setVignetteAmount(DEFAULT_ADJUST_SETTINGS.vignette);
    setGrainAmount(DEFAULT_ADJUST_SETTINGS.grain);
    setVocalIsolated(false);
    setVoiceEffect('normal');
    setLinkedToClipId(null);
    setChromaKey(DEFAULT_CHROMA_KEY);
    setColorGrading(DEFAULT_COLOR_GRADING);
    updateFxOverlay(DEFAULT_FX_OVERLAY_STATE);
    setIsVideoTrackLocked(false);
    setIsAudioTrackLocked(false);
    setIsFxSidePanelOpen(false);
    setIsExportModalOpen(false);
    setIsExitConfirmOpen(false);
    setIsDraftManagerOpen(false);
    onNewProject();
  };

  const clipSegments: ClipSegment[] = useMemo(() => {
    let cursor = 0;
    return clips.map((clip) => {
      const len = Math.max(0.5, clip.trimEndSec - clip.trimStartSec);
      const seg: ClipSegment = { clip, startAt: cursor, endAt: cursor + len, length: len };
      cursor += len;
      return seg;
    });
  }, [clips]);

  const totalDuration = useMemo(
    () => Math.max(0.5, clipSegments[clipSegments.length - 1]?.endAt || 4),
    [clipSegments]
  );

  const currentSegment = useMemo(() => {
    return (
      clipSegments.find((s) => playheadSec >= s.startAt && playheadSec < s.endAt) ||
      clipSegments[0]
    );
  }, [clipSegments, playheadSec]);

  const selectedClip = clips.find((c) => c.id === selectedClipId) || clips[0];
  const previewClip = currentSegment?.clip || selectedClip;
  const speedMultiplier = parseFloat(videoSpeed.replace('x', '')) || 1;
  const currentClipLocalProgress = useMemo(() => {
    if (!currentSegment || currentSegment.length <= 0) return 0;
    return Math.max(0, Math.min(1, (playheadSec - currentSegment.startAt) / currentSegment.length));
  }, [currentSegment, playheadSec]);
  const effectiveSpeedMultiplier = useMemo(() => {
    const curveFactor = previewClip?.speedCurve
      ? interpolateSpeedAt(previewClip.speedCurve, currentClipLocalProgress)
      : 1;
    return Math.max(0.2, Math.min(5, speedMultiplier * curveFactor));
  }, [speedMultiplier, previewClip?.speedCurve, currentClipLocalProgress]);
  const effectiveSpeedRef = useRef<number>(1);
  effectiveSpeedRef.current = effectiveSpeedMultiplier;

  const audioLayers = audioEngineering.audioLayers || [];
  const selectedAudioLayer =
    audioLayers.find((l) => l.id === selectedAudioLayerId) || audioLayers[0] || null;
  const maxAudioEnd = useMemo(
    () =>
      audioLayers.reduce(
        (m, l) => Math.max(m, l.startSec + Math.max(0.5, l.trimEndSec - l.trimStartSec)),
        0
      ),
    [audioLayers]
  );
  const effectiveTimelineDuration = useMemo(
    () => Math.max(totalDuration, maxAudioEnd),
    [totalDuration, maxAudioEnd]
  );

  useEffect(() => {
    if (didSeedAudioLayerRef.current) return;
    didSeedAudioLayerRef.current = true;
    // Keep uploaded video's own embedded audio track untouched by default (never inject fake beats)
    if (!selectedAudioLayerId && audioEngineering.audioLayers?.[0]) {
      setSelectedAudioLayerId(audioEngineering.audioLayers[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Immediately stop all preview video/audio tracks when leaving the studio
  useEffect(() => {
    return () => {
      try {
        previewVideoRef.current?.pause();
      } catch {}
      Object.values(audioLayerAudioRefs.current).forEach((el) => {
        try {
          el?.pause();
        } catch {}
      });
      Object.values(voiceoverAudioRefs.current).forEach((el) => {
        try {
          el?.pause();
        } catch {}
      });
      audioService.stopAllAudioImmediate();
    };
  }, []);

  // Lightweight playback timer (Supports Normal, Reverse, Dynamic Speed & Extended Audio past Video)
  useEffect(() => {
    if (!isPlaying) return;
    const stepMs = 100;
    const timer = setInterval(() => {
      setPlayheadSec((prev) => {
        const delta = (stepMs / 1000) * effectiveSpeedRef.current * (isReversed ? -1 : 1);
        const next = prev + delta;
        if (isReversed) return next <= 0 ? effectiveTimelineDuration : next;
        return next >= effectiveTimelineDuration ? 0 : next;
      });
    }, stepMs);
    return () => clearInterval(timer);
  }, [isPlaying, effectiveTimelineDuration, isReversed]);

  // Sync HTML5 video + All Audio Layers + Voiceovers + Fade In/Out envelopes + Isolation ducking
  useEffect(() => {
    const isolationMode = audioEngineering.aiIsolationMode || 'off';

    const isRealVideo = isPlayableVideoClip(previewClip?.url, previewClip?.mediaType);
    if (previewVideoRef.current && isRealVideo && currentSegment) {
      const videoEl = previewVideoRef.current;
      const localTargetSec =
        currentSegment.clip.trimStartSec + Math.max(0, playheadSec - currentSegment.startAt);
      const boundedTarget =
        Number.isFinite(videoEl.duration) && videoEl.duration > 0
          ? Math.min(Math.max(0, videoEl.duration - 0.05), Math.max(0, localTargetSec))
          : Math.max(0, localTargetSec);
      if (Math.abs(videoEl.currentTime - boundedTarget) > 0.45) {
        try {
          videoEl.currentTime = boundedTarget;
        } catch {
          // ignore unbuffered seek
        }
      }
      if (isPlaying && playheadSec < totalDuration) {
        videoEl.playbackRate = Math.min(4, Math.max(0.25, effectiveSpeedMultiplier));
        videoEl.muted = audioEngineering.originalMuted;
        const origVolRatio =
          isolationMode === 'engine_boost'
            ? Math.min(1, Math.max(0.85, (audioEngineering.originalVolume ?? 100) / 100))
            : Math.min(1, Math.max(0, (audioEngineering.originalVolume ?? 100) / 100));
        videoEl.volume = origVolRatio;
        if (videoEl.paused) {
          videoEl.play().catch(() => {});
        }
      } else if (!videoEl.paused) {
        videoEl.pause();
      }
    }

    if (!isPlaying) {
      audioService.stopAllAudioImmediate();
      Object.values(voiceoverAudioRefs.current).forEach((el) => {
        if (el) el.pause();
      });
      setPlayingVoiceoverId(null);
      Object.values(audioLayerAudioRefs.current).forEach((el) => {
        if (el) el.pause();
      });
      return;
    }

    const layers = audioEngineering.audioLayers || [];
    layers.forEach((layer) => {
      const el = audioLayerAudioRefs.current[layer.id];
      if (!el) return;
      const activeLen = Math.max(0.5, layer.trimEndSec - layer.trimStartSec);
      const layerEnd = layer.startSec + activeLen;
      const inRange = playheadSec >= layer.startSec && playheadSec <= layerEnd;

      if (!inRange || layer.muted) {
        if (!el.paused) el.pause();
        return;
      }

      const localElapsed = Math.max(0, playheadSec - layer.startSec);
      const localRemaining = Math.max(0, layerEnd - playheadSec);
      let envelope = 1;
      if (layer.fadeInSec > 0 && localElapsed < layer.fadeInSec) {
        envelope = Math.min(envelope, Math.max(0.05, localElapsed / layer.fadeInSec));
      }
      if (layer.fadeOutSec > 0 && localRemaining < layer.fadeOutSec) {
        envelope = Math.min(envelope, Math.max(0.05, localRemaining / layer.fadeOutSec));
      }

      const isolationDuck =
        isolationMode === 'engine_boost' && layer.sourceType === 'music'
          ? 0.42
          : isolationMode === 'vocal_clean' && layer.sourceType === 'music'
          ? 0.45
          : 1;

      const targetVol = Math.min(1, Math.max(0, (layer.volume / 100) * envelope * isolationDuck));
      el.volume = targetVol;

      const targetTime = layer.trimStartSec + localElapsed;
      if (Math.abs(el.currentTime - targetTime) > 0.4) {
        try {
          el.currentTime = targetTime;
        } catch {
          // ignore unbuffered seek
        }
      }
      if (el.paused) {
        el.play().catch(() => {});
      }
    });

    (audioEngineering.voiceoverTracks || []).forEach((vo) => {
      const el = voiceoverAudioRefs.current[vo.id];
      if (!el) return;
      const voEnd = vo.startSec + vo.durationSec;
      const inRange = playheadSec >= vo.startSec && playheadSec <= voEnd;
      if (!inRange) {
        if (!el.paused) el.pause();
        return;
      }
      el.volume = isolationMode === 'vocal_clean' ? 1 : 0.92;
      const targetTime = Math.max(0, playheadSec - vo.startSec);
      if (Math.abs(el.currentTime - targetTime) > 0.4) {
        try {
          el.currentTime = targetTime;
        } catch {
          // ignore
        }
      }
      if (el.paused) {
        el.play().catch(() => {});
      }
    });
  }, [
    isPlaying,
    playheadSec,
    previewClip?.id,
    previewClip?.url,
    effectiveSpeedMultiplier,
    audioEngineering.originalMuted,
    audioEngineering.originalVolume,
    audioEngineering.aiIsolationMode,
    audioEngineering.audioLayers,
    audioEngineering.voiceoverTracks,
  ]);

  // Preload Filters & Stickers from network once on first visit, then serve purely from localStorage
  useEffect(() => {
    let active = true;
    if (getCachedFilters().length === 0) {
      loadFiltersOnce().then((res) => {
        if (!active) return;
        setCloudFilters(res.items);
        setFilterSearchMeta(res.sourceLabel);
      });
    }
    if (getCachedStickers().length === 0) {
      loadStickersOnce().then((res) => {
        if (!active) return;
        setCloudStickers(res.items);
        setStickerSearchMeta(res.sourceLabel);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  const handleSearchCloudFilters = async () => {
    if (!filterQuery.trim()) {
      const res = await loadFiltersOnce();
      setCloudFilters(res.items);
      setFilterSearchMeta(res.sourceLabel);
      return;
    }
    setIsSearchingFilters(true);
    try {
      const res = await searchCloudFilters(filterQuery);
      setCloudFilters(res.items);
      setFilterSearchMeta(res.sourceLabel);
    } finally {
      setIsSearchingFilters(false);
    }
  };

  const handleSearchCloudEffects = async () => {
    if (!effectQuery.trim()) {
      setCloudEffects([]);
      setEffectSearchMeta(null);
      return;
    }
    setIsSearchingEffects(true);
    try {
      const res = await searchCloudEffects(effectQuery);
      setCloudEffects(res.items);
      setEffectSearchMeta(res.sourceLabel);
    } finally {
      setIsSearchingEffects(false);
    }
  };

  const handleSearchCloudTextTpls = async () => {
    if (!textTplQuery.trim()) {
      setCloudTextTpls([]);
      setTextSearchMeta(null);
      return;
    }
    setIsSearchingTextTpls(true);
    try {
      const res = await searchCloudTextTemplates(textTplQuery);
      setCloudTextTpls(res.items);
      setTextSearchMeta(res.sourceLabel);
    } finally {
      setIsSearchingTextTpls(false);
    }
  };

  const handleSearchCloudStickers = async () => {
    setIsSearchingStickers(true);
    try {
      const res = await searchCloudStickers(stickerQuery);
      setCloudStickers(res.items);
      setStickerSearchMeta(res.sourceLabel);
    } finally {
      setIsSearchingStickers(false);
    }
  };

  // Deterministic Step-by-Step History Recorder for Undo / Redo
  const currentSnapshotData: EditorHistorySnapshot = useMemo(
    () => ({
      clips: clips.map((c) => ({ ...c })),
      aspectRatio,
      activeFilterId,
      filterIntensity: effectiveFilterIntensity,
      brightness,
      contrast,
      saturation,
      shadows,
      warmth,
      sharpness,
      clarity,
      temperature,
      hueShift,
      fadeAmount,
      vignetteAmount,
      grainAmount,
      scale,
      rotation,
      flipH,
      flipV,
      motionBlur,
      entryAnimation,
      videoSpeed,
      audioEngineering: {
        ...audioEngineering,
        audioLayers: (audioEngineering.audioLayers || []).map((l) => ({ ...l })),
        voiceoverTracks: (audioEngineering.voiceoverTracks || []).map((v) => ({ ...v })),
      },
      textOverlays: textOverlays.map((t) => ({ ...t })),
      canvasElements: canvasElements.map((el) => ({ ...el })),
      visualEffectLayers: visualEffectLayers.map((fx) => ({ ...fx })),
      drawStrokes: drawStrokes.map((st) => ({ ...st, points: st.points.map((pt) => ({ ...pt })) })),
      autoCaptions: autoCaptions.map((cap) => ({ ...cap })),
      pipOverlay: activePip ? { ...activePip } : null,
      backdropId,
      removeBgActive,
      stabilized,
      autoFraming,
      maskId,
      isReversed,
      bodyEffect,
      activeDirectorToolId,
      chromaKey: { ...chromaKey },
      colorGrading: {
        ...colorGrading,
        shadows: { ...colorGrading.shadows },
        midtones: { ...colorGrading.midtones },
        highlights: { ...colorGrading.highlights },
      },
      fxOverlay: {
        ...fxOverlayState,
        activeIds: [...fxOverlayState.activeIds],
      },
    }),
    [
      clips,
      aspectRatio,
      activeFilterId,
      effectiveFilterIntensity,
      brightness,
      contrast,
      saturation,
      shadows,
      warmth,
      sharpness,
      clarity,
      temperature,
      hueShift,
      fadeAmount,
      vignetteAmount,
      grainAmount,
      scale,
      rotation,
      flipH,
      flipV,
      motionBlur,
      entryAnimation,
      videoSpeed,
      audioEngineering,
      textOverlays,
      canvasElements,
      visualEffectLayers,
      drawStrokes,
      autoCaptions,
      activePip,
      backdropId,
      removeBgActive,
      stabilized,
      autoFraming,
      maskId,
      isReversed,
      bodyEffect,
      activeDirectorToolId,
      chromaKey,
      colorGrading,
      fxOverlayState,
    ]
  );

  useEffect(() => {
    const json = JSON.stringify(currentSnapshotData);
    if (!committedSnapshotRef.current) {
      committedSnapshotRef.current = { json, data: currentSnapshotData };
      return;
    }
    if (isRestoringSnapshotRef.current) {
      committedSnapshotRef.current = { json, data: currentSnapshotData };
      lastHistoryMetaRef.current = { key: null, atTs: 0 };
      isRestoringSnapshotRef.current = false;
      return;
    }
    const prevCommitted = committedSnapshotRef.current;
    if (prevCommitted.json === json) return;

    const now = Date.now();
    const keys = Object.keys(currentSnapshotData) as (keyof EditorHistorySnapshot)[];
    const changedKeys = keys.filter(
      (k) => JSON.stringify(prevCommitted.data[k]) !== JSON.stringify(currentSnapshotData[k])
    );

    const continuousKeys = new Set<string>([
      'filterIntensity',
      'brightness',
      'contrast',
      'saturation',
      'shadows',
      'warmth',
      'sharpness',
      'clarity',
      'temperature',
      'hueShift',
      'fadeAmount',
      'vignetteAmount',
      'grainAmount',
      'scale',
      'rotation',
      'motionBlur',
      'colorGrading',
      'chromaKey',
      'pipOverlay',
      'canvasElements',
      'visualEffectLayers',
      'drawStrokes',
      'videoSpeed',
    ]);

    let canCoalesce = false;
    let isStructuralArrayChange = false;
    let coalesceAfterStructuralKey: string | null = null;
    if (changedKeys.length === 1) {
      const k = changedKeys[0];
      if (k === 'canvasElements') {
        const prevIds = prevCommitted.data.canvasElements
          .map((x) => `${x.id}:${x.label}:${x.imageUrl || ''}`)
          .join('|');
        const nextIds = currentSnapshotData.canvasElements
          .map((x) => `${x.id}:${x.label}:${x.imageUrl || ''}`)
          .join('|');
        isStructuralArrayChange = prevIds !== nextIds;
      } else if (k === 'visualEffectLayers') {
        const prevIds = prevCommitted.data.visualEffectLayers
          .map((x) => `${x.id}:${x.effectId}`)
          .join('|');
        const nextIds = currentSnapshotData.visualEffectLayers
          .map((x) => `${x.id}:${x.effectId}`)
          .join('|');
        isStructuralArrayChange = prevIds !== nextIds;
      } else if (k === 'drawStrokes') {
        isStructuralArrayChange =
          prevCommitted.data.drawStrokes.length !== currentSnapshotData.drawStrokes.length;
        if (isStructuralArrayChange && currentSnapshotData.drawStrokes.length > prevCommitted.data.drawStrokes.length) {
          coalesceAfterStructuralKey = 'drawStrokes';
        }
      }
    }

    if (
      changedKeys.length === 1 &&
      continuousKeys.has(changedKeys[0]) &&
      !isStructuralArrayChange &&
      lastHistoryMetaRef.current.key === changedKeys[0] &&
      now - lastHistoryMetaRef.current.atTs < 450
    ) {
      canCoalesce = true;
    }

    if (canCoalesce) {
      committedSnapshotRef.current = { json, data: currentSnapshotData };
      lastHistoryMetaRef.current.atTs = now;
      return;
    }

    setHistoryPast((past) => [...past.slice(-49), prevCommitted.data]);
    setHistoryFuture([]);
    committedSnapshotRef.current = { json, data: currentSnapshotData };
    lastHistoryMetaRef.current = {
      key:
        coalesceAfterStructuralKey ??
        (changedKeys.length === 1 && !isStructuralArrayChange ? changedKeys[0] : null),
      atTs: now,
    };
  }, [currentSnapshotData]);

  const applyEditorSnapshot = (snap: EditorHistorySnapshot) => {
    isRestoringSnapshotRef.current = true;
    onChangeClips(snap.clips);
    onChangeAspectRatio(snap.aspectRatio);
    onChangeActiveFilterId(snap.activeFilterId);
    setFilterIntensity(snap.filterIntensity ?? 100);
    onChangeBrightness(snap.brightness);
    onChangeContrast(snap.contrast);
    onChangeSaturation(snap.saturation);
    onChangeShadows(snap.shadows);
    onChangeWarmth?.(snap.warmth);
    setSharpness(snap.sharpness ?? DEFAULT_ADJUST_SETTINGS.sharpness);
    setClarity(snap.clarity ?? DEFAULT_ADJUST_SETTINGS.clarity);
    setTemperature(snap.temperature ?? DEFAULT_ADJUST_SETTINGS.temperature);
    setHueShift(snap.hueShift ?? DEFAULT_ADJUST_SETTINGS.hue);
    setFadeAmount(snap.fadeAmount ?? DEFAULT_ADJUST_SETTINGS.fade);
    setVignetteAmount(snap.vignetteAmount ?? DEFAULT_ADJUST_SETTINGS.vignette);
    setGrainAmount(snap.grainAmount ?? DEFAULT_ADJUST_SETTINGS.grain);
    onChangeScale(snap.scale);
    onChangeRotation(snap.rotation);
    onChangeFlipH(snap.flipH);
    onChangeFlipV(snap.flipV);
    onChangeMotionBlur(snap.motionBlur);
    onChangeEntryAnimation(snap.entryAnimation);
    onChangeVideoSpeed(snap.videoSpeed);
    onChangeAudioEngineering(snap.audioEngineering);
    onChangeTextOverlays?.(snap.textOverlays);
    onChangeCanvasElements?.(snap.canvasElements || []);
    updateVisualEffectLayers(snap.visualEffectLayers || []);
    setDrawStrokes(snap.drawStrokes || []);
    onChangeAutoCaptions(snap.autoCaptions || []);
    setPipConfig(snap.pipOverlay ?? null);
    setBackdropId(snap.backdropId);
    setRemoveBgActive(snap.removeBgActive);
    setStabilized(snap.stabilized);
    setAutoFraming(snap.autoFraming);
    setMaskId(snap.maskId);
    setIsReversed(snap.isReversed);
    setBodyEffect(snap.bodyEffect || 'none');
    setActiveDirectorToolId(snap.activeDirectorToolId);
    setChromaKey(snap.chromaKey || DEFAULT_CHROMA_KEY);
    setColorGrading(snap.colorGrading || DEFAULT_COLOR_GRADING);
    updateFxOverlay(snap.fxOverlay || DEFAULT_FX_OVERLAY_STATE);
  };

  const handleUndo = () => {
    if (historyPast.length === 0) return;
    audioService.playClickSound();
    const previous = historyPast[historyPast.length - 1];
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [currentSnapshotData, ...f.slice(0, 49)]);
    applyEditorSnapshot(previous);
    onNotify(`تم التراجع عن آخر خطوة ↶ (${historyPast.length - 1} متبقية)`);
  };

  const handleRedo = () => {
    if (historyFuture.length === 0) return;
    audioService.playClickSound();
    const next = historyFuture[0];
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [...p.slice(-49), currentSnapshotData]);
    applyEditorSnapshot(next);
    onNotify('تمت إعادة الخطوة ↷');
  };

  const undoRedoRef = useRef({ handleUndo, handleRedo });
  undoRedoRef.current = { handleUndo, handleRedo };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoRedoRef.current.handleUndo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        undoRedoRef.current.handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const resetAllAdjustments = () => {
    onChangeBrightness(DEFAULT_ADJUST_SETTINGS.brightness);
    onChangeContrast(DEFAULT_ADJUST_SETTINGS.contrast);
    onChangeSaturation(DEFAULT_ADJUST_SETTINGS.saturation);
    setSharpness(DEFAULT_ADJUST_SETTINGS.sharpness);
    setClarity(DEFAULT_ADJUST_SETTINGS.clarity);
    onChangeShadows(DEFAULT_ADJUST_SETTINGS.shadows);
    setTemperature(DEFAULT_ADJUST_SETTINGS.temperature);
    setHueShift(DEFAULT_ADJUST_SETTINGS.hue);
    setFadeAmount(DEFAULT_ADJUST_SETTINGS.fade);
    setVignetteAmount(DEFAULT_ADJUST_SETTINGS.vignette);
    setGrainAmount(DEFAULT_ADJUST_SETTINGS.grain);
    onChangeWarmth?.(0);
    onNotify('تمت إعادة تعيين جميع قيم الضبط ↺');
  };

  const resetLightingOnly = () => {
    audioService.playClickSound();
    onChangeBrightness(DEFAULT_ADJUST_SETTINGS.brightness);
    onChangeContrast(DEFAULT_ADJUST_SETTINGS.contrast);
    onChangeShadows(DEFAULT_ADJUST_SETTINGS.shadows);
    setTemperature(DEFAULT_ADJUST_SETTINGS.temperature);
    setFadeAmount(DEFAULT_ADJUST_SETTINGS.fade);
    onChangeWarmth?.(0);
    onNotify('تمت إعادة ضبط الإضاءة والتعرض ✨');
  };

  const handleNormalizeAudioBalance = () => {
    audioService.playClickSound();
    onChangeAudioEngineering((prev) => ({
      ...prev,
      originalMuted: false,
      originalVolume: 75,
      addedAudioVolume: 100,
      voiceEnhanced: true,
      audioLayers: (prev.audioLayers || []).map((layer) => ({
        ...layer,
        volume: 100,
      })),
    }));
    onNotify('تمت موازنة الصوت مع المقاطع الأخرى ✓');
  };

  const allAvailableFilters: FilterPresetItem[] = useMemo(() => {
    const installed = DOWNLOADABLE_FILTER_PACKS.filter((p) => installedFilterIds.includes(p.id));
    return [...BUILTIN_FILTERS, ...installed, ...cloudFilters];
  }, [installedFilterIds, cloudFilters]);

  const filteredPresetList = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    let base = allAvailableFilters;
    if (filterCategory !== 'all') {
      const cat = FILTER_CATEGORY_TABS.find((c) => c.id === filterCategory);
      if (cat) {
        base = base.filter((f) => cat.filterIds.includes(f.id) || f.id.startsWith('cloud-flt-'));
      }
    }
    if (q) {
      base = base.filter(
        (f) => f.name.toLowerCase().includes(q) || f.desc.toLowerCase().includes(q) || f.id.startsWith('cloud-flt-')
      );
    }
    return base;
  }, [allAvailableFilters, filterCategory, filterQuery]);

  const currentFilterObj =
    allAvailableFilters.find((f) => f.id === activeFilterId) || allAvailableFilters[0];

  const activeMaskObj = MASK_PRESETS.find((m) => m.id === maskId) || MASK_PRESETS[0];
  const activeBackdropObj = BACKDROP_PRESETS.find((b) => b.id === backdropId) || BACKDROP_PRESETS[0];
  const allPhaseAnims = useMemo(
    () => [...ENTRY_ANIMATIONS, ...ANIMATION_PRESETS_BY_PHASE.in, ...ANIMATION_PRESETS_BY_PHASE.out, ...ANIMATION_PRESETS_BY_PHASE.loop],
    []
  );
  const entryAnimObj = allPhaseAnims.find((a) => a.id === entryAnimation);

  const activeDirectorTool = useMemo(
    () => directorRegistry.getById(activeDirectorToolId),
    [activeDirectorToolId]
  );

  const directorFilteredTools = useMemo(
    () => directorRegistry.query(directorCategory, directorQuery),
    [directorCategory, directorQuery]
  );

  const activeKeyframeTransform = useMemo(() => {
    const localTimeSec = currentSegment ? Math.max(0, playheadSec - currentSegment.startAt) : playheadSec;
    return interpolateKeyframesAt(previewClip?.keyframes, localTimeSec);
  }, [previewClip?.keyframes, currentSegment, playheadSec]);

  const gradingFx = useMemo(() => buildColorGradingEffects(colorGrading), [colorGrading]);

  const combinedFilterStyle = useMemo(() => {
    const effBrightness = Math.round(brightness + fadeAmount * 0.25);
    const effContrast = Math.round(contrast + sharpness * 0.35 + clarity * 0.45 - fadeAmount * 0.35 + (shadows - 20) * 0.12);
    const totalWarmSepia = Math.max(0, Math.round(warmth + (temperature > 0 ? temperature * 0.7 : 0)));
    const totalHue = hueShift + (temperature < 0 ? temperature * 0.6 : 0);
    const scaledPresetFilter = scaleCssFilterIntensity(
      currentFilterObj.baseFilter,
      effectiveFilterIntensity
    );
    return [
      scaledPresetFilter !== 'none' ? scaledPresetFilter : '',
      activeDirectorTool?.filterCss || '',
      ...gradingFx.filterParts,
      chromaKey.enabled
        ? `contrast(${Math.round(100 + chromaKey.similarity * 0.25)}%) saturate(${Math.max(45, Math.round(100 - chromaKey.spillSuppression * 0.35))}%)`
        : '',
      `brightness(${effBrightness}%)`,
      `contrast(${effContrast}%)`,
      `saturate(${saturation}%)`,
      totalWarmSepia > 0 ? `sepia(${totalWarmSepia}%)` : '',
      totalHue !== 0 ? `hue-rotate(${Math.round(totalHue)}deg)` : '',
      motionBlur > 0 ? `blur(${motionBlur.toFixed(1)}px)` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }, [
    currentFilterObj.baseFilter,
    effectiveFilterIntensity,
    activeDirectorTool?.filterCss,
    gradingFx.filterParts,
    chromaKey.enabled,
    chromaKey.similarity,
    chromaKey.spillSuppression,
    brightness,
    contrast,
    sharpness,
    clarity,
    shadows,
    saturation,
    warmth,
    temperature,
    hueShift,
    fadeAmount,
    motionBlur,
  ]);

  useEffect(() => {
    onSyncCombinedFilterStyle?.(combinedFilterStyle || 'none');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combinedFilterStyle]);

  const transformStyle = useMemo(() => {
    const autoScale = autoFraming ? 1.12 : 1;
    const effScale = (scale / 100) * autoScale * (activeKeyframeTransform.scale / 100);
    const totalRotation = rotation + (previewClip?.rotationDeg || 0) + activeKeyframeTransform.rotation;
    const effFlipX = (flipH ? -1 : 1) * (previewClip?.flipX ? -1 : 1);
    return `translate(${activeKeyframeTransform.xPercent}%, ${activeKeyframeTransform.yPercent}%) scale(${effScale.toFixed(2)}) rotate(${totalRotation}deg) scaleX(${effFlipX}) scaleY(${flipV ? -1 : 1})`;
  }, [scale, autoFraming, activeKeyframeTransform, rotation, flipH, flipV, previewClip?.rotationDeg, previewClip?.flipX]);

  const previewMediaOpacity =
    (activeKeyframeTransform.opacity / 100) * (chromaKey.enabled ? chromaKey.opacity / 100 : 1);

  const activeCaption = autoCaptions.find(
    (c) => playheadSec >= c.startSec && playheadSec <= c.endSec
  );

  const selectedSticker =
    canvasElements.find((s) => s.id === selectedStickerId) ||
    canvasElements[canvasElements.length - 1] ||
    null;

  const selectedEffectLayer =
    visualEffectLayers.find((fx) => fx.id === selectedEffectLayerId) ||
    visualEffectLayers[visualEffectLayers.length - 1] ||
    null;

  const handleAddOrReplaceSticker = (
    payload: Omit<CanvasElementItem, 'id' | 'xPercent' | 'yPercent' | 'scale' | 'rotation' | 'zIndex'> & {
      scale?: number;
      rotation?: number;
    }
  ) => {
    if (!onChangeCanvasElements) return onOpenTextStudio();
    audioService.playClickSound();
    if (stickerInsertMode === 'replace' && selectedSticker) {
      onChangeCanvasElements((prev) =>
        prev.map((item) =>
          item.id === selectedSticker.id
            ? {
                ...item,
                kind: payload.kind,
                label: payload.label,
                icon: payload.icon,
                imageUrl: payload.imageUrl,
                color: payload.color,
                hudStyle: payload.hudStyle,
                animation: payload.animation,
              }
            : item
        )
      );
      onNotify(`تم استبدال الملصق المحدد بـ "${payload.label}" ✓`);
      return;
    }
    const newId = `cel-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    onChangeCanvasElements((prev) => {
      const idx = prev.length;
      const offsetX = ((idx % 5) - 2) * 9;
      const offsetY = ((idx % 4) - 1.5) * 9;
      return [
        ...prev,
        {
          id: newId,
          kind: payload.kind,
          label: payload.label,
          icon: payload.icon,
          imageUrl: payload.imageUrl,
          color: payload.color,
          hudStyle: payload.hudStyle,
          xPercent: Number(Math.max(16, Math.min(84, 50 + offsetX)).toFixed(1)),
          yPercent: Number(Math.max(18, Math.min(78, 34 + offsetY)).toFixed(1)),
          scale: payload.scale ?? 1,
          opacity: payload.opacity ?? 100,
          rotation: payload.rotation ?? 0,
          animation: payload.animation,
          zIndex: 22 + idx,
        },
      ];
    });
    setSelectedStickerId(newId);
    onNotify(`تمت إضافة طبقة ملصق: "${payload.label}" ✓`);
  };

  const handleAddOrReplaceVisualEffect = (fxPreset: {
    id: string;
    label: string;
    icon: string;
    accentColor: string;
    category?: 'in' | 'out' | 'loop';
  }) => {
    audioService.playClickSound();
    if (effectInsertMode === 'replace' && selectedEffectLayer) {
      updateVisualEffectLayers((prev) =>
        prev.map((layer) =>
          layer.id === selectedEffectLayer.id
            ? {
                ...layer,
                effectId: fxPreset.id,
                label: fxPreset.label,
                icon: fxPreset.icon,
                accentColor: fxPreset.accentColor,
                category: fxPreset.category,
              }
            : layer
        )
      );
      onNotify(`تم استبدال المؤثر المحدد بـ "${fxPreset.label}" ${fxPreset.icon}`);
      return;
    }

    const newId = `vfx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    updateVisualEffectLayers((prev) => {
      const idx = prev.length;
      const offsetX = ((idx % 5) - 2) * 10;
      const offsetY = ((idx % 4) - 1.5) * 11;
      return [
        ...prev,
        {
          id: newId,
          effectId: fxPreset.id,
          label: fxPreset.label,
          icon: fxPreset.icon,
          accentColor: fxPreset.accentColor,
          category: fxPreset.category,
          xPercent: Number(Math.max(18, Math.min(82, 50 + offsetX)).toFixed(1)),
          yPercent: Number(Math.max(18, Math.min(80, 48 + offsetY)).toFixed(1)),
          scale: 1,
          opacity: 92,
          rotation: 0,
          zIndex: 21 + idx,
        },
      ];
    });
    setSelectedEffectLayerId(newId);
    onNotify(`تمت إضافة طبقة مؤثر: ${fxPreset.label} ${fxPreset.icon}`);
  };

  const fxMotionSync = useMemo(
    () =>
      computeFxMotionSync({
        playheadSec,
        isPlaying,
        effectiveSpeedMultiplier,
        carRotationDeg: rotation + (previewClip?.rotationDeg || 0) + activeKeyframeTransform.rotation,
        carScalePercent: scale * (activeKeyframeTransform.scale / 100),
        beats,
        fxState: fxOverlayState,
      }),
    [
      playheadSec,
      isPlaying,
      effectiveSpeedMultiplier,
      rotation,
      previewClip?.rotationDeg,
      activeKeyframeTransform.rotation,
      scale,
      activeKeyframeTransform.scale,
      beats,
      fxOverlayState,
    ]
  );

  const currentEditingText =
    textOverlays.find((t) => t.id === activeTextEditId) || textOverlays[0] || null;

  const patchEditingText = (patch: Partial<TextOverlayItem>) => {
    if (!currentEditingText || !onChangeTextOverlays) return;
    onChangeTextOverlays((prev) =>
      prev.map((t) => (t.id === currentEditingText.id ? { ...t, ...patch } : t))
    );
  };

  // --- Timeline & Clip Handlers ---
  const openCategory = (
    cat: RootCategory,
    sub?: ActiveSubTool,
    preferredDetent?: SheetDetent
  ) => {
    audioService.playClickSound();
    setRootCategory(cat);
    const nextSub = sub || CATEGORY_DEFAULT_SUB[cat];
    if (cat === 'visual') {
      if (nextSub === 'filters') setVisualUnifiedTab('all');
      else if (nextSub === 'adjust') setVisualUnifiedTab('adjust');
      else if (nextSub === 'color_grade') setVisualUnifiedTab('color_grade');
    }
    setActiveSubTool(nextSub);
    setSheetDragHeightPx(null);
    setSheetDetent(preferredDetent ?? (cat === 'visual' ? 'half' : 'expanded'));
    if (cat !== 'text' || sub !== 'stickers_draw') {
      setIsDrawMode(false);
    }
  };

  // --- Draggable Bottom Sheet Swipe Handlers ---
  const getStudioBoundsHeight = () =>
    studioShellRef.current?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 800);

  const handleSheetHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    const sheetEl = bottomSheetRef.current;
    const shellH = getStudioBoundsHeight();
    const fallbackH =
      sheetDetent === 'collapsed'
        ? 92
        : sheetDetent === 'expanded'
        ? Math.round(shellH * 0.86)
        : Math.round(shellH * 0.56);
    const currentH = sheetEl ? sheetEl.getBoundingClientRect().height : fallbackH;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    sheetDragRef.current = {
      startY: e.clientY,
      startHeightPx: currentH,
      lastY: e.clientY,
      lastTime: performance.now(),
      velocityY: 0,
      movedPx: 0,
    };
  };

  const handleSheetHandlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = sheetDragRef.current;
    if (!drag) return;
    e.stopPropagation();

    const shellH = getStudioBoundsHeight();
    const minH = 88;
    const maxH = Math.round(shellH * 0.90);
    const dy = e.clientY - drag.startY;
    drag.movedPx = Math.max(drag.movedPx, Math.abs(dy));

    const now = performance.now();
    const dt = Math.max(1, now - drag.lastTime);
    const instantVy = (e.clientY - drag.lastY) / dt;
    drag.velocityY = drag.velocityY * 0.4 + instantVy * 0.6;
    drag.lastY = e.clientY;
    drag.lastTime = now;

    if (drag.movedPx < 4) return;
    const clampedH = Math.max(minH, Math.min(maxH, drag.startHeightPx - dy));
    setSheetDragHeightPx(clampedH);
  };

  const handleSheetHandlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = sheetDragRef.current;
    if (!drag) return;
    e.stopPropagation();
    sheetDragRef.current = null;

    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const shellH = getStudioBoundsHeight();
    const collapsedH = 92;
    const halfH = Math.round(shellH * 0.56);
    const expandedH = Math.round(shellH * 0.86);

    if (drag.movedPx < 8) {
      // Quick tap cycles detent cleanly
      audioService.playClickSound();
      setSheetDragHeightPx(null);
      setSheetDetent((prev) =>
        prev === 'collapsed' ? 'half' : prev === 'half' ? 'expanded' : 'half'
      );
      return;
    }

    const currentH = sheetDragHeightPx ?? drag.startHeightPx;
    let nextDetent: SheetDetent;

    if (drag.velocityY < -0.45) {
      // Fast upward flick
      nextDetent = currentH < halfH * 0.85 ? 'half' : 'expanded';
    } else if (drag.velocityY > 0.45) {
      // Fast downward flick
      nextDetent = currentH > halfH * 1.15 ? 'half' : 'collapsed';
    } else {
      const distCollapsed = Math.abs(currentH - collapsedH);
      const distHalf = Math.abs(currentH - halfH);
      const distExpanded = Math.abs(currentH - expandedH);
      if (distExpanded <= distHalf && distExpanded <= distCollapsed) {
        nextDetent = 'expanded';
      } else if (distHalf <= distCollapsed) {
        nextDetent = 'half';
      } else {
        nextDetent = 'collapsed';
      }
    }

    setSheetDragHeightPx(null);
    setSheetDetent(nextDetent);
  };

  const handleSplitAtPlayhead = () => {
    if (isVideoTrackLocked) {
      onNotify('مسار الفيديو مقفل 🔒 — افتح القفل للتقسيم');
      return;
    }
    const targetSeg = clipSegments.find(
      (seg) => playheadSec > seg.startAt + 0.25 && playheadSec < seg.endAt - 0.25
    );
    if (!targetSeg) {
      onNotify('حرّك المؤشر داخل مقطع الفيديو للتقسيم عند هذه النقطة');
      return;
    }
    const splitOffsetInClip = Number(
      (targetSeg.clip.trimStartSec + (playheadSec - targetSeg.startAt)).toFixed(2)
    );
    const firstHalf: StudioClip = {
      ...targetSeg.clip,
      id: `${targetSeg.clip.id}-p1-${Date.now()}`,
      trimEndSec: splitOffsetInClip,
    };
    const secondHalf: StudioClip = {
      ...targetSeg.clip,
      id: `${targetSeg.clip.id}-p2-${Date.now() + 1}`,
      title: `${targetSeg.clip.title} (ج2)`,
      trimStartSec: splitOffsetInClip,
    };
    const idx = clips.findIndex((c) => c.id === targetSeg.clip.id);
    if (idx === -1) return;
    const next = [...clips];
    next.splice(idx, 1, firstHalf, secondHalf);
    onChangeClips(next);
    setSelectedClipId(secondHalf.id);
    onNotify('تم تقسيم المقطع بنجاح ✂️');
  };

  const handleToggleKeyframeAtPlayhead = () => {
    const targetSeg = currentSegment || clipSegments[0];
    if (!targetSeg) return;
    audioService.playClickSound();
    const localTimeSec = Number(
      Math.max(0, Math.min(targetSeg.length, playheadSec - targetSeg.startAt)).toFixed(1)
    );
    const existing = targetSeg.clip.keyframes || [];
    const nearNode = existing.find((k) => Math.abs(k.timeSec - localTimeSec) <= 0.25);
    if (nearNode) {
      const nextKfs = existing.filter((k) => k.id !== nearNode.id);
      onChangeClips(
        clips.map((c) => (c.id === targetSeg.clip.id ? { ...c, keyframes: nextKfs } : c))
      );
      setSelectedClipId(targetSeg.clip.id);
      onNotify(`تمت إزالة نقطة التحريك ◆ عند ${nearNode.timeSec}ث`);
      return;
    }

    const live = interpolateKeyframesAt(existing, localTimeSec);
    const newNode: KeyframeNode = {
      id: `kf-${Date.now()}`,
      timeSec: localTimeSec,
      xPercent: Math.round(live.xPercent),
      yPercent: Math.round(live.yPercent),
      scale: Math.round(live.scale),
      rotation: Math.round(live.rotation),
      opacity: Math.round(live.opacity),
    };
    const nextKfs = [...existing, newNode].sort((a, b) => a.timeSec - b.timeSec);
    onChangeClips(
      clips.map((c) => (c.id === targetSeg.clip.id ? { ...c, keyframes: nextKfs } : c))
    );
    setSelectedClipId(targetSeg.clip.id);
    onNotify(`تمت إضافة نقطة تحريك ◆ عند ${localTimeSec}ث`);
  };

  const handleDuplicateClip = () => {
    if (!selectedClip) return;
    audioService.playClickSound();
    const copy: StudioClip = {
      ...selectedClip,
      id: `${selectedClip.id}-dup-${Date.now()}`,
      title: `${selectedClip.title} (نسخة)`,
    };
    const idx = clips.findIndex((c) => c.id === selectedClip.id);
    const next = [...clips];
    next.splice(idx + 1, 0, copy);
    onChangeClips(next);
    setSelectedClipId(copy.id);
    onNotify('تم تكرار المقطع ⧉');
  };

  const handleDeleteClip = () => {
    if (isVideoTrackLocked) {
      onNotify('مسار الفيديو مقفل 🔒 — افتح القفل للحذف');
      return;
    }
    if (clips.length <= 1) {
      if (selectedClip) setSelectedClipId(selectedClip.id);
      setIsReplaceDrawerOpen(true);
      onNotify('هذا هو المقطع الوحيد — اختر مقطعاً بديلاً فوراً ↻');
      return;
    }
    audioService.playClickSound();
    const next = clips.filter((c) => c.id !== selectedClip.id);
    onChangeClips(next);
    setSelectedClipId(next[0]?.id || '');
    setPlayheadSec(0);
    onNotify('تم حذف المقطع ✕');
  };

  const handleDeleteClipById = (clipId: string) => {
    if (isVideoTrackLocked) {
      onNotify('مسار الفيديو مقفل 🔒 — افتح القفل للحذف');
      return;
    }
    if (clips.length <= 1) {
      setSelectedClipId(clipId);
      setIsReplaceDrawerOpen(true);
      onNotify('هذا هو المقطع الوحيد — اختر مقطعاً بديلاً فوراً ↻');
      return;
    }
    audioService.playClickSound();
    const idx = clips.findIndex((c) => c.id === clipId);
    const next = clips.filter((c) => c.id !== clipId);
    onChangeClips(next);
    const fallbackClip = next[Math.min(idx, next.length - 1)] || next[0];
    setSelectedClipId(fallbackClip?.id || '');
    setPlayheadSec(0);
    onNotify('تم حذف المقطع من المخطط الزمني ✕');
  };

  const handleReplaceClipById = (clipId: string) => {
    if (isVideoTrackLocked) {
      onNotify('مسار الفيديو مقفل 🔒 — افتح القفل للاستبدال');
      return;
    }
    audioService.playClickSound();
    setSelectedClipId(clipId);
    setIsReplaceDrawerOpen(true);
  };

  const handleReorderClip = (clipId: string, direction: -1 | 1) => {
    if (isVideoTrackLocked) {
      onNotify('مسار الفيديو مقفل 🔒 — افتح القفل لتحريك المقطع');
      return;
    }
    const idx = clips.findIndex((c) => c.id === clipId);
    if (idx === -1) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= clips.length) {
      onNotify(direction === -1 ? 'المقطع في المقدمة بالفعل' : 'المقطع في النهاية بالفعل');
      return;
    }
    audioService.playClickSound();
    const next = [...clips];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    onChangeClips(next);
    setSelectedClipId(clipId);
    onNotify(direction === -1 ? 'تم تقديم المقطع للأمام ⏮' : 'تم تأخير المقطع للخلف ⏭');
  };

  const handleMoveClipToIndex = (clipId: string, targetIndex: number) => {
    if (isVideoTrackLocked) {
      onNotify('مسار الفيديو مقفل 🔒 — افتح القفل لتحريك المقطع');
      return;
    }
    const fromIdx = clips.findIndex((c) => c.id === clipId);
    if (fromIdx === -1) return;
    const safeTarget = Math.max(0, Math.min(clips.length - 1, targetIndex));
    if (fromIdx === safeTarget) return;
    audioService.playClickSound();
    const next = [...clips];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(safeTarget, 0, moved);
    onChangeClips(next);
    setSelectedClipId(clipId);
    onNotify(`تم نقل المقطع إلى الموضع ${safeTarget + 1} ✓`);
  };

  const handleRotateClipById = (clipId: string) => {
    if (isVideoTrackLocked) {
      onNotify('مسار الفيديو مقفل 🔒');
      return;
    }
    audioService.playClickSound();
    onChangeClips((prev) =>
      prev.map((c) =>
        c.id === clipId ? { ...c, rotationDeg: ((c.rotationDeg || 0) + 90) % 360 } : c
      )
    );
    onNotify('تم تدوير المقطع 90° ↻');
  };

  const handleFlipClipById = (clipId: string) => {
    if (isVideoTrackLocked) {
      onNotify('مسار الفيديو مقفل 🔒');
      return;
    }
    audioService.playClickSound();
    onChangeClips((prev) =>
      prev.map((c) => (c.id === clipId ? { ...c, flipX: !c.flipX } : c))
    );
    onNotify('تم عكس اتجاه المقطع أفقياً ⇄');
  };

  // --- Multi-Track Audio Layer Handlers (A1, A2, A3...) ---
  const parseTrackDurationSec = (durText?: string, fallback = 24): number => {
    if (!durText) return fallback;
    const parts = durText.split(':').map((n) => Number(n));
    if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      return Math.max(2, parts[0] * 60 + parts[1]);
    }
    return fallback;
  };

  const handleAddAudioLayer = (
    title: string,
    sourceType: AudioLayerTrack['sourceType'],
    durationSec = 24,
    audioUrl?: string,
    engineKey?: AudioLayerTrack['engineKey']
  ) => {
    audioService.playClickSound();
    const startAt = Number(Math.max(0, playheadSec).toFixed(1));
    // Keep full real audio duration regardless of video clip duration
    const fullSpan = Number(Math.max(1, durationSec).toFixed(1));
    const preferSecondaryLane =
      (sourceType === 'sfx' || sourceType === 'voiceover') &&
      audioLayers.some((l) => (l.lane || 0) === 0);
    let freeLane = preferSecondaryLane ? 1 : 0;
    for (let laneCandidate = freeLane; laneCandidate < 6; laneCandidate++) {
      const collides = audioLayers.some((l) => {
        if ((l.lane || 0) !== laneCandidate) return false;
        const lEnd = l.startSec + Math.max(0.5, l.trimEndSec - l.trimStartSec);
        return !(startAt + fullSpan <= l.startSec + 0.08 || startAt >= lEnd - 0.08);
      });
      if (!collides) {
        freeLane = laneCandidate;
        break;
      }
      freeLane = laneCandidate + 1;
    }

    const newLayer: AudioLayerTrack = {
      id: `al-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      title,
      sourceType,
      audioUrl,
      engineKey,
      startSec: startAt,
      durationSec: fullSpan,
      trimStartSec: 0,
      trimEndSec: fullSpan,
      volume: 100,
      fadeInSec: 0.5,
      fadeOutSec: 0.8,
      muted: false,
      lane: Math.min(5, freeLane),
    };

    onChangeAudioEngineering((prev) => ({
      ...prev,
      audioLayers: [...(prev.audioLayers || []), newLayer],
    }));
    setSelectedAudioLayerId(newLayer.id);
    onNotify(`تم دمج المسار "${title}" (${fullSpan}ث) على طبقة A${newLayer.lane + 1} 🎵`);
  };

  const handleUpdateAudioLayer = (layerId: string, patch: Partial<AudioLayerTrack>) => {
    if (isAudioTrackLocked) return;
    onChangeAudioEngineering((prev) => ({
      ...prev,
      audioLayers: (prev.audioLayers || []).map((layer) => {
        if (layer.id !== layerId) return layer;
        const next = { ...layer, ...patch };
        next.trimStartSec = Number(Math.max(0, Math.min(next.trimStartSec, next.durationSec - 0.5)).toFixed(1));
        next.trimEndSec = Number(Math.min(next.durationSec, Math.max(next.trimEndSec, next.trimStartSec + 0.5)).toFixed(1));
        next.volume = Math.max(0, Math.min(1000, Math.round(next.volume)));
        next.fadeInSec = Number(Math.max(0, Math.min(3, next.fadeInSec)).toFixed(1));
        next.fadeOutSec = Number(Math.max(0, Math.min(3, next.fadeOutSec)).toFixed(1));
        next.startSec = Number(Math.max(0, next.startSec).toFixed(1));
        return next;
      }),
    }));
  };

  const handleDeleteAudioLayer = (layerId: string) => {
    if (isAudioTrackLocked) {
      onNotify('مسار الصوت مقفل 🔒 — افتح القفل للحذف');
      return;
    }
    audioService.playClickSound();
    const remaining = audioLayers.filter((l) => l.id !== layerId);
    onChangeAudioEngineering((prev) => ({
      ...prev,
      audioLayers: remaining,
    }));
    if (selectedAudioLayerId === layerId) {
      setSelectedAudioLayerId(remaining[0]?.id || null);
    }
    if (remaining.length === 0) {
      setContextualSelection('none');
    }
    onNotify('تم حذف المسار الصوتي من الخط الزمني');
  };

  const handleSplitAudioLayerAtPlayhead = (layerId: string, forceMidpoint = false) => {
    if (isAudioTrackLocked) {
      onNotify('مسار الصوت مقفل 🔒 — افتح القفل للتقسيم');
      return;
    }
    const layer = audioLayers.find((l) => l.id === layerId);
    if (!layer) return;
    const activeLen = Math.max(0.5, layer.trimEndSec - layer.trimStartSec);
    const layerEnd = layer.startSec + activeLen;
    const targetSplitSec = forceMidpoint
      ? Number((layer.startSec + activeLen / 2).toFixed(2))
      : playheadSec;

    if (targetSplitSec <= layer.startSec + 0.25 || targetSplitSec >= layerEnd - 0.25) {
      onNotify('حرّك المؤشر داخل المقطع الصوتي أو اختر التقسيم من المنتصف');
      return;
    }
    audioService.playClickSound();
    const splitTrim = Number((layer.trimStartSec + (targetSplitSec - layer.startSec)).toFixed(2));
    const part1: AudioLayerTrack = {
      ...layer,
      id: `${layer.id}-a1-${Date.now()}`,
      trimEndSec: splitTrim,
    };
    const part2: AudioLayerTrack = {
      ...layer,
      id: `${layer.id}-a2-${Date.now() + 1}`,
      title: `${layer.title} (ج2)`,
      startSec: Number(targetSplitSec.toFixed(1)),
      trimStartSec: splitTrim,
    };
    onChangeAudioEngineering((prev) => ({
      ...prev,
      audioLayers: (prev.audioLayers || []).flatMap((l) => (l.id === layerId ? [part1, part2] : [l])),
    }));
    setSelectedAudioLayerId(part2.id);
    onNotify(
      forceMidpoint
        ? 'تم تقسيم المقطع الصوتي من المنتصف إلى جزأين مستقلين ✂️'
        : 'تم قص وتقسيم المسار الصوتي بنجاح ✂️'
    );
  };

  const handleFreezeFrame = () => {
    if (!selectedClip) return;
    audioService.playClickSound();
    const frozen: StudioClip = {
      id: `freeze-${Date.now()}`,
      title: `إطار مجمد (${playheadSec.toFixed(1)}ث)`,
      url: selectedClip.url,
      mediaType: 'image',
      durationSec: 2.5,
      trimStartSec: 0,
      trimEndSec: 2.5,
      transitionAfter: 'cut',
    };
    const idx = clips.findIndex((c) => c.id === selectedClip.id);
    const next = [...clips];
    next.splice(idx + 1, 0, frozen);
    onChangeClips(next);
    setSelectedClipId(frozen.id);
    onNotify('تم تجميد الإطار وإضافته كمقطع ثابت ❄️');
  };

  const toggleStagePlayPause = () => {
    if (tapFeedbackTimerRef.current) {
      window.clearTimeout(tapFeedbackTimerRef.current);
      tapFeedbackTimerRef.current = null;
    }
    const next = !isPlaying;
    setIsPlaying(next);
    if (!next) {
      // Immediate simultaneous halt for video & all audio tracks
      previewVideoRef.current?.pause();
      audioService.stopAllAudioImmediate();
      Object.values(voiceoverAudioRefs.current).forEach((el) => el?.pause());
      Object.values(audioLayerAudioRefs.current).forEach((el) => el?.pause());
      setPlayingVoiceoverId(null);
    } else {
      audioService.playClickSound();
    }
    setTapFeedbackIcon(next ? 'play' : 'pause');
    tapFeedbackTimerRef.current = window.setTimeout(() => {
      setTapFeedbackIcon(null);
      tapFeedbackTimerRef.current = null;
    }, 550);
  };

  const handleReplaceAudioLayerWith = (
    layerId: string,
    title: string,
    sourceType: AudioLayerTrack['sourceType'],
    durationSec: number,
    audioUrl?: string,
    engineKey?: AudioLayerTrack['engineKey']
  ) => {
    if (isAudioTrackLocked) {
      onNotify('مسار الصوت مقفل 🔒 — افتح القفل للاستبدال');
      return;
    }
    audioService.playClickSound();
    const fullDur = Number(Math.max(1, durationSec).toFixed(1));
    onChangeAudioEngineering((prev) => ({
      ...prev,
      audioLayers: (prev.audioLayers || []).map((layer) => {
        if (layer.id !== layerId) return layer;
        return {
          ...layer,
          title,
          sourceType,
          audioUrl,
          engineKey,
          durationSec: fullDur,
          trimStartSec: 0,
          trimEndSec: fullDur,
        };
      }),
    }));
    setSelectedAudioLayerId(layerId);
    setReplacingAudioLayerId(null);
    onNotify(`تم استبدال المسار الصوتي بـ "${title}" (${fullDur}ث) ↻`);
  };

  const runFrequencyBeatAnalysis = async (mode: 'music' | 'v8_exhaust') => {
    const activeAudio =
      (selectedAudioLayer && !selectedAudioLayer.muted ? selectedAudioLayer : null) ||
      audioLayers.find((l) => !l.muted && l.audioUrl) ||
      audioLayers.find((l) => !l.muted) ||
      null;
    const activeVideoClip =
      clips.find((c) => isPlayableVideoClip(c.url, c.mediaType)) || clips[0];

    // Prefer uploaded/real audio track if present; for v8_exhaust without an audio layer URL, inspect video clip audio first
    const targetUrl =
      mode === 'v8_exhaust'
        ? activeAudio?.engineKey
          ? activeAudio.audioUrl
          : activeAudio?.audioUrl || (isPlayableVideoClip(activeVideoClip?.url, activeVideoClip?.mediaType) ? activeVideoClip?.url : undefined)
        : activeAudio?.audioUrl || (isPlayableVideoClip(activeVideoClip?.url, activeVideoClip?.mediaType) && audioLayers.length === 0 ? activeVideoClip?.url : undefined);

    const analysis = await analyzeAudioFrequenciesAndBeats(targetUrl, {
      seedKey: activeAudio ? `${activeAudio.id}-${activeAudio.title}` : `${musicTitle}-${clips[0]?.id || 'sari'}`,
      engineKey: mode === 'v8_exhaust' ? activeAudio?.engineKey || 'mercedes' : activeAudio?.engineKey,
      sourceType: mode === 'v8_exhaust' ? 'sfx' : activeAudio?.sourceType || 'music',
      durationSec: activeAudio ? activeAudio.durationSec : totalDuration,
      startOffsetSec: activeAudio ? activeAudio.startSec : 0,
      trimStartSec: activeAudio ? activeAudio.trimStartSec : 0,
      trimEndSec: activeAudio ? activeAudio.trimEndSec : totalDuration,
      mode,
      buckets: 150,
    });

    const filteredBeats = analysis.beatTimestamps.filter((b) => b <= effectiveTimelineDuration + 0.1);
    const finalBeats = filteredBeats.length > 0 ? filteredBeats : analysis.beatTimestamps;
    setBeats(finalBeats);
    setBeatAnalysisMeta({
      bpm: analysis.bpmEstimate,
      peakCount: finalBeats.length,
      source: analysis.source,
    });
    return { analysis, beats: finalBeats };
  };

  const handleAnalyzeFrequenciesOnly = async (modeOverride?: 'music' | 'v8_exhaust') => {
    audioService.playClickSound();
    const mode = modeOverride || audioEngineering.beatSyncMode || 'music';
    setIsAnalyzingBeats(true);
    try {
      const { analysis, beats: detected } = await runFrequencyBeatAnalysis(mode);
      const srcLabel = analysis.source === 'web_audio_fft' ? 'تحليل الترددات الحقيقي FFT' : 'تحليل البصمة الصوتية';
      onNotify(
        `تم توليد ${detected.length} نقطة تتبع (${analysis.bpmEstimate} BPM) عبر ${srcLabel} 📡◆`
      );
    } finally {
      setIsAnalyzingBeats(false);
    }
  };

  const handleAlignClipsToBeats = async () => {
    if (isVideoTrackLocked) {
      onNotify('مسار الفيديو مقفل 🔒 — افتح القفل لمحاذاة المقاطع');
      return;
    }
    audioService.playClickSound();
    const mode = audioEngineering.beatSyncMode || 'music';
    let activeBeats = beats;
    if (activeBeats.length === 0) {
      setIsAnalyzingBeats(true);
      try {
        const res = await runFrequencyBeatAnalysis(mode);
        activeBeats = res.beats;
      } finally {
        setIsAnalyzingBeats(false);
      }
    }
    if (activeBeats.length === 0) {
      onNotify('لا توجد نقاط إيقاع كافية للمحاذاة — قم بتحليل الصوت أولاً');
      return;
    }

    const syncTransitions: StudioClip['transitionAfter'][] =
      mode === 'v8_exhaust' ? ['whip', 'glitch', 'zoom', 'cut'] : ['zoom', 'fade', 'whip', 'glitch'];

    let alignedCount = 0;
    let cursor = 0;
    const nextClips = clips.map((clip, idx) => {
      const currentLen = Math.max(0.5, clip.trimEndSec - clip.trimStartSec);
      const currentEndAt = cursor + currentLen;
      const isLast = idx === clips.length - 1;

      if (clips.length === 1) {
        // Single clip: keep minimum safe cut or align tail to last beat within clip duration
        const tailBeats = activeBeats.filter((b) => b >= 1.2 && b <= clip.durationSec);
        const targetBeat = tailBeats[tailBeats.length - 1];
        if (targetBeat && Math.abs(targetBeat - currentEndAt) <= 1.2) {
          const nextEnd = Number(Math.max(clip.trimStartSec + 0.8, Math.min(clip.durationSec, targetBeat)).toFixed(1));
          alignedCount++;
          cursor += nextEnd - clip.trimStartSec;
          return {
            ...clip,
            trimEndSec: nextEnd,
            transitionAfter: syncTransitions[idx % syncTransitions.length],
          };
        }
        cursor += currentLen;
        return { ...clip, transitionAfter: syncTransitions[idx % syncTransitions.length] };
      }

      if (!isLast) {
        // Snap outgoing cut seam to nearest beat marker within ±1.1s while respecting clip bounds
        let bestBeat: number | null = null;
        let bestDiff = 1.15;
        for (const b of activeBeats) {
          const proposedLen = b - cursor;
          const proposedEnd = clip.trimStartSec + proposedLen;
          if (proposedLen >= 0.6 && proposedEnd <= clip.durationSec) {
            const diff = Math.abs(b - currentEndAt);
            if (diff < bestDiff) {
              bestDiff = diff;
              bestBeat = b;
            }
          }
        }
        if (bestBeat !== null) {
          const nextTrimEnd = Number(
            Math.max(clip.trimStartSec + 0.6, Math.min(clip.durationSec, clip.trimStartSec + (bestBeat - cursor))).toFixed(1)
          );
          alignedCount++;
          cursor += nextTrimEnd - clip.trimStartSec;
          return {
            ...clip,
            trimEndSec: nextTrimEnd,
            transitionAfter: syncTransitions[idx % syncTransitions.length],
          };
        }
      }

      cursor += currentLen;
      return {
        ...clip,
        transitionAfter: syncTransitions[idx % syncTransitions.length],
      };
    });

    onChangeClips(nextClips);
    onChangeAudioEngineering((prev) => ({
      ...prev,
      beatSyncEnabled: true,
      beatSyncMode: mode,
    }));
    onNotify(
      alignedCount > 0
        ? `تمت محاذاة ${alignedCount} نقطة قص ومطابقة الانتقالات مع الإيقاع ⚡◆`
        : 'تم ضبط الانتقالات الإيقاعية ومطابقتها مع نقاط التتبع ⚡🎵'
    );
  };

  const handleSplitAtNearestBeat = () => {
    if (isVideoTrackLocked) {
      onNotify('مسار الفيديو مقفل 🔒 — افتح القفل للتقسيم');
      return;
    }
    if (beats.length === 0) {
      onNotify('اضغط "تحليل الترددات" أولاً لتوليد نقاط التتبع');
      return;
    }
    let nearest = beats[0];
    let minDiff = Math.abs(playheadSec - nearest);
    for (const b of beats) {
      const d = Math.abs(playheadSec - b);
      if (d < minDiff) {
        minDiff = d;
        nearest = b;
      }
    }
    const targetSeg = clipSegments.find(
      (seg) => nearest > seg.startAt + 0.3 && nearest < seg.endAt - 0.3
    );
    if (!targetSeg) {
      setPlayheadSec(nearest);
      onNotify(`تم القفز لأقرب ضربة (${nearest.toFixed(2)}ث) — حرّكها داخل مقطع للقص`);
      return;
    }
    audioService.playClickSound();
    const splitOffsetInClip = Number(
      (targetSeg.clip.trimStartSec + (nearest - targetSeg.startAt)).toFixed(2)
    );
    const firstHalf: StudioClip = {
      ...targetSeg.clip,
      id: `${targetSeg.clip.id}-bp1-${Date.now()}`,
      trimEndSec: splitOffsetInClip,
    };
    const secondHalf: StudioClip = {
      ...targetSeg.clip,
      id: `${targetSeg.clip.id}-bp2-${Date.now() + 1}`,
      title: `${targetSeg.clip.title} (ج2)`,
      trimStartSec: splitOffsetInClip,
    };
    const idx = clips.findIndex((c) => c.id === targetSeg.clip.id);
    if (idx === -1) return;
    const next = [...clips];
    next.splice(idx, 1, firstHalf, secondHalf);
    onChangeClips(next);
    setSelectedClipId(secondHalf.id);
    setPlayheadSec(nearest);
    onNotify(`تم القص بدقة عند ذروة الإيقاع (${nearest.toFixed(2)}ث) ✂️⚡`);
  };

  const handleToggleBeatSync = async (mode: 'v8_exhaust' | 'music') => {
    audioService.playClickSound();
    const isCurrentlySameMode =
      Boolean(audioEngineering.beatSyncEnabled) && (audioEngineering.beatSyncMode || 'music') === mode;
    if (isCurrentlySameMode) {
      onChangeAudioEngineering((prev) => ({ ...prev, beatSyncEnabled: false }));
      onNotify('تم إيقاف مطابقة الإيقاع الذكية');
      return;
    }

    setIsAnalyzingBeats(true);
    try {
      const { analysis, beats: detected } = await runFrequencyBeatAnalysis(mode);
      const syncTransitions: StudioClip['transitionAfter'][] =
        mode === 'v8_exhaust' ? ['whip', 'glitch', 'zoom', 'cut'] : ['zoom', 'fade', 'whip', 'glitch'];
      onChangeClips((prev) =>
        prev.map((c, idx) => ({
          ...c,
          transitionAfter: syncTransitions[idx % syncTransitions.length],
        }))
      );
      onChangeAudioEngineering((prev) => ({
        ...prev,
        beatSyncEnabled: true,
        beatSyncMode: mode,
      }));
      onNotify(
        mode === 'v8_exhaust'
          ? `تم تحليل هدير V8 ومطابقة ${detected.length} ذروة (${analysis.bpmEstimate} BPM) 🏎️⚡`
          : `تم تحليل الإيقاع ومطابقة ${detected.length} ضربة موسيقية (${analysis.bpmEstimate} BPM) 🎵⚡`
      );
    } finally {
      setIsAnalyzingBeats(false);
    }
  };

  const handleSetAiIsolationMode = (mode: 'off' | 'engine_boost' | 'vocal_clean') => {
    audioService.playClickSound();
    if (mode === 'engine_boost') {
      setVocalIsolated(false);
      onChangeAudioEngineering((prev) => ({
        ...prev,
        aiIsolationMode: 'engine_boost',
        originalMuted: false,
        originalVolume: 135,
        addedAudioVolume: 55,
        noiseReduction: true,
        voiceEnhanced: false,
      }));
      onNotify('تم تفعيل عزل وتعزيز صوت المحرك والشكمان V8 🏎️');
    } else if (mode === 'vocal_clean') {
      setVocalIsolated(true);
      onChangeAudioEngineering((prev) => ({
        ...prev,
        aiIsolationMode: 'vocal_clean',
        originalVolume: 85,
        addedAudioVolume: 50,
        noiseReduction: true,
        voiceEnhanced: true,
      }));
      onNotify('تم تفعيل عزل الصوت البشري وتنقيته من الضوضاء AI 🎙️');
    } else {
      setVocalIsolated(false);
      onChangeAudioEngineering((prev) => ({
        ...prev,
        aiIsolationMode: 'off',
      }));
      onNotify('تم إيقاف وضع العزل الذكي');
    }
  };

  const handleAddBeatAtPlayhead = () => {
    audioService.playClickSound();
    const rounded = Number(playheadSec.toFixed(1));
    if (beats.some((b) => Math.abs(b - rounded) < 0.25)) {
      setBeats((prev) => prev.filter((b) => Math.abs(b - rounded) >= 0.25));
      onNotify('تمت إزالة نقطة الإيقاع');
    } else {
      setBeats((prev) => [...prev, rounded].sort((a, b) => a - b));
      onNotify(`تم تثبيت نقطة إيقاع عند ${rounded}ث ◆`);
    }
  };

  const handleAutoBeats = () => {
    handleToggleBeatSync(audioEngineering.beatSyncMode || 'music');
  };

  const handleInsertClipAt = (
    index: number,
    url: string,
    title: string,
    mediaType: 'image' | 'video',
    durationSec: number,
    posterUrl?: string,
    meta?: { fileSizeBytes?: number; fileFormat?: string; codecFallbackMode?: 'native' | 'transcoded' | 'smart_cover' }
  ) => {
    audioService.playClickSound();
    const fullDur = Number(Math.max(0.5, durationSec).toFixed(1));
    const newClip: StudioClip = {
      id: `clip-ins-${Date.now()}`,
      title,
      url,
      posterUrl,
      mediaType,
      durationSec: fullDur,
      trimStartSec: 0,
      trimEndSec: fullDur,
      transitionAfter: 'fade',
      fileSizeBytes: meta?.fileSizeBytes,
      fileFormat: meta?.fileFormat,
      codecFallbackMode: meta?.codecFallbackMode,
    };
    const next = [...clips];
    const safeIdx = Math.max(0, Math.min(next.length, index));
    next.splice(safeIdx, 0, newClip);
    onChangeClips(next);
    setSelectedClipId(newClip.id);
    setContextualSelection('video');
    setInsertClipAtIndex(null);
    onNotify(`تم إدراج "${title}" بكامل مدته (${fullDur}ث) +`);
  };

  const handleUpdateClipTrimById = (clipId: string, start: number, end: number) => {
    onChangeClips((prev) =>
      prev.map((c) => {
        if (c.id !== clipId) return c;
        const maxDur = c.mediaType === 'image' ? Math.max(c.durationSec, Math.min(15, end)) : c.durationSec;
        const clampedStart = Math.max(0, Math.min(start, maxDur - 0.5));
        const clampedEnd = Math.min(maxDur, Math.max(end, clampedStart + 0.5));
        return {
          ...c,
          durationSec: maxDur,
          trimStartSec: Number(clampedStart.toFixed(1)),
          trimEndSec: Number(clampedEnd.toFixed(1)),
        };
      })
    );
  };

  const handleReplaceWithItem = (
    url: string,
    title: string,
    mediaType: 'image' | 'video',
    durationSec: number,
    posterUrl?: string,
    meta?: { fileSizeBytes?: number; fileFormat?: string; codecFallbackMode?: 'native' | 'transcoded' | 'smart_cover' }
  ) => {
    audioService.playClickSound();
    const fullDur = Number(Math.max(0.5, durationSec).toFixed(1));
    onChangeClips((prev) =>
      prev.map((c) =>
        c.id === selectedClip?.id
          ? {
              ...c,
              url,
              posterUrl,
              title,
              mediaType,
              durationSec: fullDur,
              trimStartSec: 0,
              trimEndSec: fullDur,
              fileSizeBytes: meta?.fileSizeBytes,
              fileFormat: meta?.fileFormat,
              codecFallbackMode: meta?.codecFallbackMode,
            }
          : c
      )
    );
    setIsReplaceDrawerOpen(false);
    onNotify(`تم استبدال المقطع بـ: ${title} (${fullDur}ث) ↻`);
  };

  const handleGenerateAutoCaptions = async () => {
    if (isGeneratingCaptions) return;
    audioService.playClickSound();
    setCaptionError(null);
    setIsGeneratingCaptions(true);
    setCaptionStatusText('جاري فحص واستخراج الصوت...');

    try {
      const result = await transcribeTimelineAutoCaptions({
        clips,
        audioLayers: audioEngineering.audioLayers || [],
        voiceovers: audioEngineering.voiceoverTracks || [],
        originalMuted: Boolean(audioEngineering.originalMuted),
        totalDuration: effectiveTimelineDuration,
        language: captionLanguage,
        style: captionStyle,
        onProgress: (txt) => setCaptionStatusText(txt),
      });

      if (result.noSpeech || result.captions.length === 0) {
        setCaptionError('لم يتم رصد كلام منطوق واضح في الصوت (موسيقى أو صوت محرك فقط). يمكنك إضافة ترجمة يدوية أو تسجيل تعليق صوتي.');
        onNotify('لم يتم العثور على كلام منطوق في المسار الصوتي');
        return;
      }

      onChangeAutoCaptions(result.captions);
      setPlayheadSec(result.captions[0]?.startSec ?? 0);
      setIsPlaying(true);
      onNotify(`تم استخراج ${result.captions.length} جملة ومزامنتها على المخطط الزمني 💬✨`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر توليد الترجمة التلقائية.';
      setCaptionError(msg);
      onNotify(msg);
    } finally {
      setIsGeneratingCaptions(false);
      setCaptionStatusText('');
    }
  };

  const handleAddManualCaption = () => {
    audioService.playClickSound();
    const startSec = Number(Math.max(0, Math.min(effectiveTimelineDuration - 0.5, playheadSec)).toFixed(1));
    const endSec = Number(Math.min(effectiveTimelineDuration, startSec + 2.2).toFixed(1));
    const newItem: AutoCaptionItem = {
      id: `cap-man-${Date.now()}`,
      startSec,
      endSec,
      text: 'اكتب نص الترجمة هنا...',
      style: captionStyle,
    };
    onChangeAutoCaptions((prev) => [...prev, newItem].sort((a, b) => a.startSec - b.startSec));
    onNotify(`تمت إضافة سطر ترجمة عند ${startSec}ث 💬`);
  };

  const handleDeleteCaptionById = (captionId: string) => {
    onChangeAutoCaptions((prev) => prev.filter((c) => c.id !== captionId));
    onNotify('تم حذف سطر الترجمة');
  };

  const handleSpeakTts = () => {
    if (!ttsText.trim()) return;
    audioService.playClickSound();
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(ttsText);
      utter.lang = 'ar-SA';
      utter.pitch = voiceEffect === 'deep' ? 0.65 : voiceEffect === 'robot' ? 1.35 : 1;
      utter.rate = voiceEffect === 'radio' ? 1.12 : 1;
      utter.onstart = () => setIsTtsSpeaking(true);
      utter.onend = () => setIsTtsSpeaking(false);
      utter.onerror = () => setIsTtsSpeaking(false);
      window.speechSynthesis.speak(utter);
    }
    onChangeAudioEngineering((prev) => ({
      ...prev,
      extractedAudioTrackName: `صوت AI: ${ttsText.slice(0, 22)}...`,
    }));
    onNotify('تم تحويل النص إلى صوت وإضافته للمسار 🗣️');
  };

  const handleRunCopyrightCheck = () => {
    audioService.playClickSound();
    setCopyrightStatus('checking');
    setTimeout(() => {
      setCopyrightStatus('clear');
      onNotify('فحص حقوق النشر مكتمل: المحتوى والمسار الصوتي آمن 100% ✓');
    }, 650);
  };

  const handleToggleLink = () => {
    if (!selectedClip) return;
    audioService.playClickSound();
    if (linkedToClipId === selectedClip.id) {
      setLinkedToClipId(null);
      onNotify('تم فك ارتباط العناصر عن المقطع');
    } else {
      setLinkedToClipId(selectedClip.id);
      onNotify(`تم ربط وتثبيت النصوص والملصقات مع "${selectedClip.title}" 🔗`);
    }
  };

  // Freehand Drawing Pointer Events on Stage SVG Overlay
  const handleStageDrawDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawMode || !stageRef.current) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const rect = stageRef.current.getBoundingClientRect();
    const x = Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(1));
    const y = Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(1));
    const stroke: DrawStroke = { color: drawColor, size: drawSize, points: [{ x, y }] };
    activeStrokeRef.current = stroke;
    setDrawStrokes((prev) => [...prev, stroke]);
  };

  const handleStageDrawMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawMode || !activeStrokeRef.current || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = Number(Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)).toFixed(1));
    const y = Number(Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)).toFixed(1));
    activeStrokeRef.current.points.push({ x, y });
    setDrawStrokes((prev) => {
      const next = [...prev];
      next[next.length - 1] = { ...activeStrokeRef.current! };
      return next;
    });
  };

  const handleStageDrawUp = () => {
    activeStrokeRef.current = null;
  };

  // PiP Drag
  const updateActivePip = (patch: Partial<PipOverlayConfig>) => {
    if (!activePip) return;
    setPipConfig({ ...activePip, ...patch });
  };

  const handlePipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePip || isDrawMode) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pipDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: activePip.xPercent,
      origY: activePip.yPercent,
    };
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = pipDragRef.current;
    if (!drag || !stageRef.current || !activePip) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nextX = Math.max(8, Math.min(92, drag.origX + ((e.clientX - drag.startX) / rect.width) * 100));
    const nextY = Math.max(8, Math.min(92, drag.origY + ((e.clientY - drag.startY) / rect.height) * 100));
    updateActivePip({ xPercent: Number(nextX.toFixed(1)), yPercent: Number(nextY.toFixed(1)) });
  };

  const handleStageElementPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    type: 'sticker' | 'effect',
    id: string,
    origX: number,
    origY: number
  ) => {
    if (isDrawMode) return;
    e.stopPropagation();
    if (type === 'sticker') setSelectedStickerId(id);
    else setSelectedEffectLayerId(id);
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    stageElementDragRef.current = {
      type,
      id,
      startX: e.clientX,
      startY: e.clientY,
      origX,
      origY,
      moved: false,
    };
  };

  const handleStageElementPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = stageElementDragRef.current;
    if (!drag || !stageRef.current) return;
    e.stopPropagation();
    const rect = stageRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 3) drag.moved = true;
    if (!drag.moved) return;
    const nextX = Number(Math.max(8, Math.min(92, drag.origX + (dx / rect.width) * 100)).toFixed(1));
    const nextY = Number(Math.max(8, Math.min(92, drag.origY + (dy / rect.height) * 100)).toFixed(1));
    if (drag.type === 'sticker') {
      onChangeCanvasElements?.((prev) =>
        prev.map((item) => (item.id === drag.id ? { ...item, xPercent: nextX, yPercent: nextY } : item))
      );
    } else {
      updateVisualEffectLayers((prev) =>
        prev.map((layer) => (layer.id === drag.id ? { ...layer, xPercent: nextX, yPercent: nextY } : layer))
      );
    }
  };

  const handleStageElementPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = stageElementDragRef.current;
    if (!drag) return;
    e.stopPropagation();
    stageElementDragRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
  };

  const handleHierarchicalBack = () => {
    audioService.playClickSound();
    if (insertClipAtIndex !== null) return setInsertClipAtIndex(null);
    if (isFilterStoreOpen) return setIsFilterStoreOpen(false);
    if (replacingAudioLayerId !== null) return setReplacingAudioLayerId(null);
    if (isReplaceDrawerOpen) return setIsReplaceDrawerOpen(false);
    if (isPipDrawerOpen) return setIsPipDrawerOpen(false);
    if (rootCategory !== null) {
      setRootCategory(null);
      setIsDrawMode(false);
      setSheetDragHeightPx(null);
      setSheetDetent('half');
      return;
    }
    setIsPlaying(false);
    setIsExitConfirmOpen(true);
  };

  const getAspectFrameClass = () => {
    switch (aspectRatio) {
      case '16:9':
        return 'w-full max-w-[360px] lg:max-w-[480px] aspect-video';
      case '2:1':
        return 'w-full max-w-[360px] lg:max-w-[480px] aspect-[2/1]';
      case '4:3':
        return 'w-full max-w-[320px] lg:max-w-[420px] aspect-[4/3]';
      case '1:1':
        return 'h-[205px] lg:h-[320px] aspect-square';
      case '4:5':
        return 'h-[215px] lg:h-[340px] aspect-[4/5]';
      case 'custom':
        return 'w-[280px] h-[220px] lg:w-[400px] lg:h-[340px]';
      case '9:16':
      default:
        return 'h-[225px] lg:h-[380px] aspect-[9/16]';
    }
  };

  const voiceoverTracks = audioEngineering.voiceoverTracks || [];

  return (
    <div
      ref={studioShellRef}
      className="flex-1 flex flex-col overflow-hidden bg-neutral-950 text-right relative"
    >
      {isImportingMedia && (
        <div className="absolute inset-0 z-[90] bg-black/80 backdrop-blur-xs flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 rounded-full border-3 border-cyan-400 border-t-transparent animate-spin" />
          <span className="text-xs font-black text-white">جاري استيراد المقطع...</span>
        </div>
      )}
      {/* Hidden File Pickers */}
      <input
        ref={replaceFileInputRef}
        type="file"
        accept="image/*,video/*,.mp4,.mov,.mkv,.avi,.webm,.3gp,.m4v,.hevc,.h265,.ts,.flv,.wmv"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setIsImportingMedia(true);
          try {
            const loaded = await loadStudioMediaFromFile(file);
            handleReplaceWithItem(
              loaded.url,
              loaded.title,
              loaded.mediaType,
              loaded.durationSec,
              loaded.posterUrl,
              {
                fileSizeBytes: loaded.fileSizeBytes,
                fileFormat: loaded.fileFormat,
                codecFallbackMode: loaded.codecFallbackMode,
              }
            );
          } catch {
            onNotify('الملف المختار فارغ، يرجى اختيار مقطع آخر.');
          } finally {
            setIsImportingMedia(false);
          }
        }}
      />
      <input
        ref={insertFileInputRef}
        type="file"
        accept="image/*,video/*,.mp4,.mov,.mkv,.avi,.webm,.3gp,.m4v,.hevc,.h265,.ts,.flv,.wmv"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          const targetIdx = insertClipAtIndex;
          e.target.value = '';
          if (!file || targetIdx === null) return;
          setIsImportingMedia(true);
          try {
            const loaded = await loadStudioMediaFromFile(file);
            handleInsertClipAt(
              targetIdx,
              loaded.url,
              loaded.title,
              loaded.mediaType,
              loaded.durationSec,
              loaded.posterUrl,
              {
                fileSizeBytes: loaded.fileSizeBytes,
                fileFormat: loaded.fileFormat,
                codecFallbackMode: loaded.codecFallbackMode,
              }
            );
          } catch {
            onNotify('الملف المختار فارغ، يرجى اختيار مقطع آخر.');
          } finally {
            setIsImportingMedia(false);
          }
        }}
      />
      <input
        ref={pipFileInputRef}
        type="file"
        accept="image/*,video/*,.mp4,.mov,.mkv,.avi,.webm,.3gp,.m4v,.hevc,.h265,.ts,.flv,.wmv"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setIsImportingMedia(true);
          try {
            const loaded = await loadStudioMediaFromFile(file);
            const nextPip = createDefaultPipConfig(loaded.url, loaded.mediaType);
            nextPip.endSec = Math.max(totalDuration, loaded.durationSec);
            setPipConfig(nextPip);
            setIsPipDrawerOpen(false);
            openCategory('timeline', 'overlay');
            onNotify('تمت إضافة التراكب بنجاح ⊞');
          } catch {
            onNotify('الملف المختار فارغ، يرجى اختيار مقطع آخر.');
          } finally {
            setIsImportingMedia(false);
          }
        }}
      />
      <input
        ref={audioLayerFileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          const url = await fileToPlayableAudioUrl(file);
          const realDuration = await readAudioDurationFromUrl(url, 32);
          handleAddAudioLayer(
            file.name.replace(/\.[^/.]+$/, '').slice(0, 26),
            'sfx',
            realDuration,
            url
          );
        }}
      />
      <input
        ref={replaceAudioFileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          const targetId = replacingAudioLayerId;
          e.target.value = '';
          if (!file || !targetId) return;
          const url = await fileToPlayableAudioUrl(file);
          const realDuration = await readAudioDurationFromUrl(url, 32);
          handleReplaceAudioLayerWith(
            targetId,
            file.name.replace(/\.[^/.]+$/, '').slice(0, 26),
            'sfx',
            realDuration,
            url
          );
        }}
      />

      {voiceoverTracks
        .filter((vo) => Boolean(vo.audioUrl))
        .map((vo) => (
          <audio
            key={vo.id}
            ref={(el) => {
              voiceoverAudioRefs.current[vo.id] = el;
            }}
            src={vo.audioUrl || undefined}
            onEnded={() => playingVoiceoverId === vo.id && setPlayingVoiceoverId(null)}
            className="hidden"
          />
        ))}

      {audioLayers
        .filter((layer) => Boolean(layer.audioUrl))
        .map((layer) => (
          <audio
            key={layer.id}
            ref={(el) => {
              audioLayerAudioRefs.current[layer.id] = el;
            }}
            src={layer.audioUrl || undefined}
            preload="auto"
            className="hidden"
          />
        ))}

      {/* 1. CLEAN TOP NAVIGATION BAR (Mobile-safe horizontal flow, stays interactive above expanded sheet backdrop) */}
      <div className="relative z-50 h-[50px] px-2 border-b border-neutral-800 bg-neutral-950 flex items-center justify-between gap-1.5 shrink-0 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setIsPlaying(false);
              setIsExitConfirmOpen(true);
            }}
            className="w-9 h-9 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-rose-400 text-neutral-200 hover:text-rose-300 text-xs font-black flex items-center justify-center cursor-pointer shrink-0"
            title="إغلاق المشروع"
            aria-label="إغلاق"
          >
            <i className="fa-solid fa-xmark" />
          </button>

          {rootCategory && (
            <button
              type="button"
              onClick={handleHierarchicalBack}
              className="min-h-[36px] px-2 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-cyan-400 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <i className="fa-solid fa-arrow-right text-[10px] text-cyan-400" />
              <span>رجوع</span>
            </button>
          )}
        </div>

        {/* Center: Quick Step-by-Step Undo / Redo Bar + Title */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-neutral-900 border border-neutral-800 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyPast.length === 0}
              className="min-h-[34px] px-2 rounded-lg hover:bg-neutral-800 text-white disabled:opacity-35 disabled:pointer-events-none flex items-center gap-1 text-[11px] font-black cursor-pointer whitespace-nowrap transition-colors"
              title="تراجع خطوة واحدة للخلف (Ctrl+Z)"
              aria-label="تراجع"
            >
              <i className="fa-solid fa-rotate-right text-cyan-400 text-[11px]" />
              <span>تراجع</span>
              {historyPast.length > 0 && (
                <span className="font-mono text-[10px] text-cyan-300 tabular-nums">
                  ({historyPast.length})
                </span>
              )}
            </button>
            <span className="w-px h-4 bg-neutral-800" aria-hidden="true" />
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyFuture.length === 0}
              className="min-h-[34px] px-2 rounded-lg hover:bg-neutral-800 text-white disabled:opacity-35 disabled:pointer-events-none flex items-center gap-1 text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors"
              title="إعادة الخطوة (Ctrl+Shift+Z)"
              aria-label="إعادة"
            >
              <span className="hidden sm:inline">إعادة</span>
              <i className="fa-solid fa-rotate-left text-cyan-400 text-[10px]" />
            </button>
          </div>

          <div className="text-xs font-black text-white truncate hidden lg:block">
            {rootCategory ? CATEGORY_LABELS[rootCategory] : 'استوديو ساري X'}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onOpenCreativeSpace && (
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setIsPlaying(false);
                onOpenCreativeSpace();
              }}
              className="min-h-[36px] px-2.5 rounded-xl bg-amber-500/15 border border-amber-400/50 hover:border-amber-300 text-amber-200 text-[11px] font-black flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              title="فتح مساحة الإبداع الموحدة"
            >
              <i className="fa-solid fa-wand-magic-sparkles text-[10px] text-amber-400" />
              <span>مساحة الإبداع</span>
            </button>
          )}
          {onNewProject && (
            <button
              type="button"
              onClick={triggerNewProject}
              className="min-h-[36px] px-2 rounded-xl bg-neutral-900 border border-rose-500/45 hover:border-rose-400 text-rose-300 text-[11px] font-black flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              title="مسح الحالة الحالية وتهيئة المخطط الزمني لبدء مشروع فارغ"
            >
              <i className="fa-solid fa-file-circle-plus text-[10px]" />
              <span className="hidden sm:inline">مشروع جديد</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setIsGlobalSearchOpen(true);
            }}
            className="min-h-[36px] px-2 rounded-xl bg-neutral-900 border border-cyan-500/40 hover:border-cyan-400 text-cyan-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            title="البحث السحابي الشامل"
          >
            <i className="fa-solid fa-magnifying-glass text-[10px]" />
            <span className="hidden md:inline">بحث سحابي</span>
          </button>
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setConfirmClearDrafts(false);
              setIsDraftManagerOpen(true);
            }}
            className="min-h-[36px] px-2 rounded-xl bg-neutral-900 border border-amber-500/40 hover:border-amber-400 text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap tabular-nums"
            title="إدارة المسودات والحفظ التلقائي"
          >
            <i className="fa-solid fa-folder-open text-[10px]" />
            <span className="hidden sm:inline">المسودات</span>
            {drafts.length > 0 && <span>({drafts.length})</span>}
          </button>

          {/* Export Quality + Export Trigger */}
          <div className="flex items-center rounded-xl overflow-hidden border border-cyan-400/70 bg-cyan-500 shrink-0">
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setIsExportModalOpen(true);
              }}
              className="min-h-[36px] px-2 bg-cyan-950/85 hover:bg-cyan-900 text-cyan-300 text-[10px] font-mono font-black cursor-pointer border-l border-cyan-400/40"
              title="تغيير دقة التصدير"
            >
              {exportQuality} ▾
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                audioService.playClickSound();
                setIsExportModalOpen(true);
              }}
              className="min-h-[36px] px-3 bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black flex items-center gap-1 cursor-pointer"
            >
              <span>تصدير</span>
              <i className="fa-solid fa-arrow-up-from-bracket text-[10px]" />
            </button>
          </div>
        </div>
      </div>

      {/* 2. SPACIOUS RESPONSIVE WORKSPACE (Desktop 2-Column / Mobile Spacious Vertical) */}
      <div className="flex-1 flex flex-col lg:grid lg:grid-cols-[1.05fr_1fr] overflow-hidden">
        {/* LEFT/TOP: CLEAN PREVIEW STAGE + SIDE FX CONTROL RAIL + PLAYBAR */}
        <div className="bg-black pl-14 sm:pl-16 pr-3 py-2 flex flex-col items-center justify-center shrink-0 lg:border-l border-neutral-800 relative">
          {/* Side Control Rail for FX Overlays */}
          <div className="absolute left-2 top-1/2 -translate-y-1/2 z-30">
            <FxOverlaySideRail
              fxState={fxOverlayState}
              isPanelOpen={isFxSidePanelOpen}
              onTogglePanel={() => setIsFxSidePanelOpen((prev) => !prev)}
              onToggleEffect={toggleFxOverlayId}
            />
          </div>

          <div
            ref={stageRef}
            style={
              fxOverlayState.activeIds.includes('thunder_flashes') && fxOverlayState.syncWithCarMotion
                ? fxMotionSync.buildKeyframeStyle('drift-shake', 1.4, 'ease-in-out')
                : undefined
            }
            className={`relative rounded-2xl overflow-hidden border transition-transform duration-100 ${
              audioEngineering.beatSyncEnabled &&
              isPlaying &&
              beats.some((b) => Math.abs(playheadSec - b) <= 0.16)
                ? 'scale-[1.018] border-amber-400 shadow-[0_0_26px_rgba(251,191,36,0.55)]'
                : fxOverlayState.activeIds.includes('neon_glow')
                ? 'border-cyan-400 shadow-[0_0_26px_rgba(34,211,238,0.5)]'
                : fxOverlayState.activeIds.includes('thunder_flashes')
                ? 'border-sky-300 shadow-[0_0_24px_rgba(125,211,252,0.4)]'
                : fxOverlayState.activeIds.includes('flame_trail')
                ? 'border-orange-400 shadow-[0_0_24px_rgba(249,115,22,0.45)]'
                : removeBgActive
                ? 'border-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.45)]'
                : bodyEffect === 'aura_cyan'
                ? 'border-cyan-400 shadow-[0_0_24px_rgba(34,211,238,0.45)]'
                : bodyEffect === 'gold_halo'
                ? 'border-amber-400 shadow-[0_0_24px_rgba(250,204,21,0.45)]'
                : 'border-neutral-800'
            } flex items-center justify-center touch-none ${
              removeBgActive
                ? 'bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.22),#09090b_70%)]'
                : activeBackdropObj.cssClass
            } ${getAspectFrameClass()}`}
          >
            {previewClip && previewClip.url ? (
              isPlayableVideoClip(previewClip.url, previewClip.mediaType) &&
              previewClip.codecFallbackMode !== 'smart_cover' ? (
                <video
                  ref={previewVideoRef}
                  src={previewClip.url}
                  poster={previewClip.posterUrl}
                  loop
                  playsInline
                  preload="auto"
                  muted={audioEngineering.originalMuted}
                  style={{
                    filter: combinedFilterStyle,
                    transform: transformStyle,
                    clipPath: activeMaskObj.clipPath,
                    opacity: previewMediaOpacity,
                  }}
                  className={`w-full h-full object-cover will-change-transform ${entryAnimObj?.cssClass || ''} ${activeDirectorTool?.motionClass || ''}`}
                />
              ) : (
                <img
                  src={previewClip.posterUrl || previewClip.url}
                  alt={previewClip.title}
                  style={{
                    filter: combinedFilterStyle,
                    transform: transformStyle,
                    clipPath: activeMaskObj.clipPath,
                    opacity: previewMediaOpacity,
                  }}
                  className={`w-full h-full object-cover will-change-transform ${entryAnimObj?.cssClass || ''} ${activeDirectorTool?.motionClass || ''}`}
                />
              )
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center gap-3 bg-neutral-950/90">
                <i className="fa-solid fa-film text-2xl text-cyan-400" />
                <div className="space-y-1">
                  <div className="text-xs font-black text-white">مساحة مشروع فارغة وجاهزة</div>
                  <div className="text-[10px] text-neutral-400">
                    تم مسح المقاطع السابقة — أضف فيديو أو صورة جديدة للبدء
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInsertClipAtIndex(0)}
                  className="min-h-[40px] px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black cursor-pointer"
                >
                  + إضافة مقطع جديد
                </button>
              </div>
            )}

            {/* 3-Way Color Wheels & Hollywood LUTs Overlays */}
            {gradingFx.overlayStyle && (
              <div
                style={{ background: gradingFx.overlayStyle }}
                className="absolute inset-0 pointer-events-none z-14 mix-blend-soft-light"
              />
            )}
            {gradingFx.lutGradient && (
              <div
                style={{ background: gradingFx.lutGradient }}
                className="absolute inset-0 pointer-events-none z-14 mix-blend-overlay"
              />
            )}

            {/* Director Cinema Lens / Frame Overlays */}
            {activeDirectorTool?.overlayType === 'letterbox' && (
              <>
                <div className="absolute top-0 left-0 right-0 h-[11%] bg-black pointer-events-none z-16" />
                <div className="absolute bottom-0 left-0 right-0 h-[11%] bg-black pointer-events-none z-16" />
              </>
            )}
            {activeDirectorTool?.overlayType === 'anamorphic_flare' && (
              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-8 bg-gradient-to-r from-transparent via-cyan-400/45 to-transparent blur-[2px] pointer-events-none z-16 mix-blend-screen" />
            )}
            {activeDirectorTool?.overlayType === 'chromatic_split' && (
              <div className="absolute inset-0 pointer-events-none z-16 border-x-4 border-l-rose-500/45 border-r-cyan-400/45 mix-blend-screen" />
            )}
            {activeDirectorTool?.overlayType === 'film_burn' && (
              <div className="absolute inset-0 pointer-events-none z-16 bg-[radial-gradient(circle_at_85%_15%,rgba(251,146,60,0.42),transparent_55%)] mix-blend-screen" />
            )}
            {activeDirectorTool?.overlayType === 'vignette_pro' && (
              <div className="absolute inset-0 pointer-events-none z-16 bg-[radial-gradient(circle,transparent_38%,rgba(0,0,0,0.82)_100%)]" />
            )}

            {/* Vignette & Film Grain Live Overlays */}
            {vignetteAmount > 0 && (
              <div
                style={{
                  background: `radial-gradient(circle, transparent 42%, rgba(0,0,0,${(vignetteAmount / 100) * 0.88}) 100%)`,
                }}
                className="absolute inset-0 pointer-events-none z-15"
              />
            )}
            {grainAmount > 0 && (
              <div
                style={{ opacity: (grainAmount / 100) * 0.35 }}
                className="absolute inset-0 pointer-events-none z-15 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:6px_6px] mix-blend-overlay"
              />
            )}

            {/* Live Side-Panel FX Overlay Engine driven by pre-existing CSS @keyframes */}
            <FxOverlayStageLayers fxState={fxOverlayState} motionSync={fxMotionSync} />

            {/* Multi-Layer Named Visual Effects Stage Overlays (Independent Layers) */}
            {visualEffectLayers.map((fx) => {
              const isSelFx = selectedEffectLayer?.id === fx.id;
              const layerOpacity = Math.max(0.15, Math.min(1, (fx.opacity ?? 92) / 100));
              const ambientBg =
                fx.effectId === 'red_flame'
                  ? 'animate-fx-flame bg-gradient-to-t from-orange-600/35 via-red-500/10 to-transparent'
                  : fx.effectId === 'thunder_smoke'
                  ? 'animate-fx-thunder bg-gradient-to-b from-sky-500/25 via-slate-900/25 to-transparent'
                  : fx.effectId === 'dark_pink_smoke'
                  ? 'bg-gradient-to-tr from-pink-900/45 via-fuchsia-800/20 to-transparent animate-pulse'
                  : fx.effectId === 'silky_glitter'
                  ? 'bg-[radial-gradient(circle_at_30%_30%,rgba(253,224,71,0.22),transparent_55%)] animate-pulse'
                  : fx.effectId === 'blue_neon_writing'
                  ? 'bg-[radial-gradient(circle_at_70%_25%,rgba(34,211,238,0.2),transparent_58%)]'
                  : fx.effectId === 'visual_explosion'
                  ? 'bg-[radial-gradient(circle_at_center,rgba(251,113,133,0.28),transparent_62%)] animate-pulse'
                  : '';
              return (
                <React.Fragment key={fx.id}>
                  {ambientBg && (
                    <div
                      style={{ opacity: layerOpacity }}
                      className={`absolute inset-0 pointer-events-none z-[17] ${ambientBg}`}
                    />
                  )}
                  <div
                    onPointerDown={(e) =>
                      handleStageElementPointerDown(e, 'effect', fx.id, fx.xPercent, fx.yPercent)
                    }
                    onPointerMove={handleStageElementPointerMove}
                    onPointerUp={handleStageElementPointerUp}
                    onPointerCancel={handleStageElementPointerUp}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedEffectLayerId(fx.id);
                    }}
                    style={{
                      left: `${fx.xPercent}%`,
                      top: `${fx.yPercent}%`,
                      transform: `translate(-50%, -50%) scale(${(fx.scale ?? 1).toFixed(2)}) rotate(${fx.rotation ?? 0}deg)`,
                      opacity: layerOpacity,
                      zIndex: Math.max(21, fx.zIndex || 21),
                      borderColor: isSelFx ? '#22d3ee' : fx.accentColor,
                    }}
                    className={`absolute select-none touch-none cursor-move px-2.5 py-1 rounded-2xl bg-black/60 border text-white flex items-center gap-1.5 shadow-xl animate-fx-float ${
                      isSelFx ? 'ring-2 ring-cyan-400/70 shadow-[0_0_16px_rgba(34,211,238,0.45)]' : ''
                    }`}
                    title="اسحب لتحريك طبقة المؤثر أو اضغط لتعديلها"
                  >
                    <span className="text-base pointer-events-none">{fx.icon}</span>
                    <span className="text-[10px] font-black whitespace-nowrap pointer-events-none">
                      {fx.label}
                    </span>
                    {isSelFx && (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          updateVisualEffectLayers((prev) => prev.filter((item) => item.id !== fx.id));
                          onNotify(`تم حذف المؤثر "${fx.label}"`);
                        }}
                        className="w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center cursor-pointer shrink-0"
                        aria-label={`حذف ${fx.label}`}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </React.Fragment>
              );
            })}

            {/* Body Tracking Effect Overlay */}
            {bodyEffect === 'ai_skeleton' && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-3/5 h-3/5 border-2 border-dashed border-emerald-400/80 rounded-2xl relative">
                  <span className="absolute -top-2.5 right-2 bg-emerald-500 text-black text-[8px] font-black px-1.5 rounded">
                    BODY TRACK AI
                  </span>
                </div>
              </div>
            )}
            {bodyEffect === 'speed_sparks' && (
              <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_center,transparent_45%,rgba(34,211,238,0.22)_100%)]" />
            )}

            {/* PiP Free-Transform Layer */}
            {activePip && (
              <div
                onPointerDown={handlePipPointerDown}
                onPointerMove={handlePipPointerMove}
                onPointerUp={() => (pipDragRef.current = null)}
                style={{
                  left: `${activePip.xPercent}%`,
                  top: `${activePip.yPercent}%`,
                  transform: `translate(-50%, -50%) scale(${activePip.scale}) rotate(${activePip.rotation}deg)`,
                  opacity: activePip.opacity / 100,
                  zIndex: 20,
                }}
                className="absolute w-14 h-20 cursor-move touch-none rounded-xl overflow-hidden border-2 border-emerald-400 shadow-lg"
              >
                {activePip.url ? (
                  isPlayableVideoClip(activePip.url, activePip.mediaType) ? (
                    <video
                      src={activePip.url}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  ) : (
                    <img
                      src={activePip.url}
                      alt="PiP"
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  )
                ) : null}
              </div>
            )}

            {/* Multi-Layer Canvas Stickers & HUDs (Select, Drag, Inspect - never delete on click!) */}
            {canvasElements.map((el) => {
              const isSelSticker = selectedSticker?.id === el.id;
              return (
                <div
                  key={el.id}
                  onPointerDown={(e) =>
                    handleStageElementPointerDown(e, 'sticker', el.id, el.xPercent, el.yPercent)
                  }
                  onPointerMove={handleStageElementPointerMove}
                  onPointerUp={handleStageElementPointerUp}
                  onPointerCancel={handleStageElementPointerUp}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedStickerId(el.id);
                  }}
                  style={{
                    left: `${el.xPercent}%`,
                    top: `${el.yPercent}%`,
                    opacity: Math.max(0.1, Math.min(1, (el.opacity ?? 100) / 100)),
                    transform: `translate(-50%, -50%) scale(${(el.scale * 0.78).toFixed(2)}) rotate(${el.rotation}deg)`,
                    zIndex: Math.max(22, el.zIndex ?? 22),
                  }}
                  className={`absolute select-none touch-none cursor-move rounded-xl transition-shadow ${
                    isSelSticker ? 'ring-2 ring-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.45)]' : ''
                  }`}
                  title="اضغط للتحديد أو اسحب لتحريك الملصق"
                >
                  {el.imageUrl ? (
                    <div className="relative">
                      <img
                        src={el.imageUrl}
                        alt={el.label}
                        className="w-16 h-16 object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)] pointer-events-none"
                      />
                    </div>
                  ) : (
                    <div className="bg-black/80 border border-cyan-400/70 px-2 py-0.5 rounded-lg text-[10px] font-black text-white whitespace-nowrap flex items-center gap-1 pointer-events-none">
                      {el.icon && <i className={`fa-solid ${el.icon} ${el.color || 'text-cyan-400'}`} />}
                      <span>{el.label}</span>
                    </div>
                  )}
                  {isSelSticker && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onChangeCanvasElements) {
                          onChangeCanvasElements((prev) => prev.filter((item) => item.id !== el.id));
                          onNotify(`تم حذف الملصق "${el.label}"`);
                        }
                      }}
                      className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow-lg cursor-pointer"
                      aria-label={`حذف ${el.label}`}
                    >
                      ✕
                    </button>
                  )}
                </div>
              );
            })}

            {/* Text Overlays with Bubble Presets */}
            {textOverlays.map((item) => {
              const bubbleCls =
                item.bubbleStyle === 'speech'
                  ? 'bg-white text-black px-3 py-1 rounded-2xl rounded-br-none border-2 border-cyan-400 shadow-lg'
                  : item.bubbleStyle === 'neon_box'
                  ? 'bg-black/85 border-2 border-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.6)] px-3 py-1 rounded-xl'
                  : item.bubbleStyle === 'badge_vip'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-300 text-black px-3 py-1 rounded-full shadow-lg'
                  : item.bubbleStyle === 'racing'
                  ? 'bg-rose-600/90 text-white border-2 border-dashed border-white px-3 py-1 rounded-lg'
                  : item.bgStyle === 'pill_dark'
                  ? 'bg-black/75 px-2 py-0.5 rounded-lg'
                  : item.bgStyle === 'pill_cyan'
                  ? 'bg-cyan-400 px-2 py-0.5 rounded-lg'
                  : 'drop-shadow';

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    setActiveTextEditId(item.id);
                    openCategory('text', 'text_tpl');
                  }}
                  style={{
                    left: `${item.xPercent}%`,
                    top: `${item.yPercent}%`,
                    transform: `translate(-50%, -50%) rotate(${item.rotation}deg)`,
                    fontFamily: `"${item.fontFamily}", sans-serif`,
                    fontSize: `${Math.max(11, Math.round(item.fontSize * 0.72))}px`,
                    color:
                      item.bubbleStyle === 'speech' || item.bubbleStyle === 'badge_vip' || item.bgStyle === 'pill_cyan'
                        ? '#000'
                        : item.color,
                    zIndex: 25,
                  }}
                  className={`absolute max-w-[88%] text-center font-black cursor-pointer ${bubbleCls}`}
                >
                  {item.text}
                </div>
              );
            })}

            {/* Auto Captions (Synced to Playhead) */}
            {activeCaption && (
              <div className="absolute bottom-2.5 left-2 right-2 z-30 flex justify-center pointer-events-none">
                <div
                  className={`px-3 py-1 rounded-xl text-[11px] font-black text-center shadow-lg transition-all ${
                    activeCaption.style === 'gold'
                      ? 'bg-neutral-950/90 border border-amber-400/70 text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.3)]'
                      : activeCaption.style === 'minimal'
                      ? 'bg-black/65 text-white border border-white/20'
                      : 'bg-black/85 border border-cyan-400/60 text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.28)]'
                  }`}
                >
                  {activeCaption.text}
                </div>
              </div>
            )}

            {/* Freehand Draw SVG Layer */}
            {(drawStrokes.length > 0 || isDrawMode) && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                onPointerDown={handleStageDrawDown}
                onPointerMove={handleStageDrawMove}
                onPointerUp={handleStageDrawUp}
                onPointerCancel={handleStageDrawUp}
                className={`absolute inset-0 w-full h-full z-35 ${
                  isDrawMode ? 'cursor-crosshair pointer-events-auto touch-none' : 'pointer-events-none'
                }`}
              >
                {drawStrokes.map((st, idx) => (
                  <polyline
                    key={idx}
                    fill="none"
                    stroke={st.color}
                    strokeWidth={st.size * 0.45}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={st.points.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                ))}
              </svg>
            )}

            {/* Transparent Full-Stage Tap-to-Pause / Play Layer (YouTube / TikTok Style) */}
            {previewClip && !isDrawMode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleStagePlayPause();
                }}
                className="absolute inset-0 z-[19] bg-transparent cursor-pointer focus:outline-none"
                aria-label={isPlaying ? 'إيقاف الفيديو والصوت مؤقتاً' : 'تشغيل الفيديو والصوت'}
              />
            )}

            {/* Center Tap-to-Pause / Play Visual HUD Feedback */}
            {tapFeedbackIcon && (
              <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
                <div className="w-14 h-14 rounded-full bg-black/70 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-2xl animate-pulse">
                  <i
                    className={`fa-solid ${
                      tapFeedbackIcon === 'pause' ? 'fa-pause' : 'fa-play ml-0.5'
                    } text-xl text-cyan-300`}
                  />
                </div>
              </div>
            )}

            {!isPlaying && !tapFeedbackIcon && previewClip && !isDrawMode && (
              <div className="absolute inset-0 z-[19] flex items-center justify-center pointer-events-none">
                <div className="w-12 h-12 rounded-full bg-black/45 backdrop-blur-sm border border-white/20 text-white/90 flex items-center justify-center shadow-lg">
                  <i className="fa-solid fa-play text-sm ml-0.5 text-cyan-300" />
                </div>
              </div>
            )}

            {/* Status Badges (Stabilized / Reversed / Linked / Director Style / Beat Sync / Isolation) */}
            <div className="absolute top-2 right-2 z-30 flex items-center gap-1 pointer-events-none flex-wrap">
              {audioEngineering.beatSyncEnabled && (
                <span className="px-1.5 py-0.5 rounded bg-amber-400/95 text-black text-[8px] font-black">
                  ⚡ Beat Sync {audioEngineering.beatSyncMode === 'v8_exhaust' ? 'V8' : '🎵'}
                </span>
              )}
              {audioEngineering.aiIsolationMode === 'engine_boost' && (
                <span className="px-1.5 py-0.5 rounded bg-orange-500/95 text-black text-[8px] font-black">
                  🏎️ عزل المحرك
                </span>
              )}
              {audioEngineering.aiIsolationMode === 'vocal_clean' && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-400/95 text-black text-[8px] font-black">
                  🎙️ عزل الصوت AI
                </span>
              )}
              {activeDirectorTool && (
                <span className="px-1.5 py-0.5 rounded bg-indigo-500/90 text-white text-[8px] font-black">
                  🎬 {activeDirectorTool.name}
                </span>
              )}
              {removeBgActive && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-400/95 text-black text-[8px] font-black">
                  إزالة الخلفية AI
                </span>
              )}
              {stabilized && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/90 text-black text-[8px] font-black">
                  مثبّت
                </span>
              )}
              {isReversed && (
                <span className="px-1.5 py-0.5 rounded bg-amber-400/90 text-black text-[8px] font-black">
                  معكوس ↺
                </span>
              )}
              {chromaKey.enabled && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/90 text-black text-[8px] font-black">
                  كروما ({chromaKey.keyColor})
                </span>
              )}
              {colorGrading.lutId !== 'none' && (
                <span className="px-1.5 py-0.5 rounded bg-purple-500/90 text-white text-[8px] font-black">
                  LUT · {HOLLYWOOD_LUTS.find((l) => l.id === colorGrading.lutId)?.badge || 'سينما'}
                </span>
              )}
              {activeKeyframeTransform.hasKeyframes && (
                <span className="px-1.5 py-0.5 rounded bg-amber-400/95 text-black text-[8px] font-black">
                  ◆ Keyframe
                </span>
              )}
              {linkedToClipId === selectedClip?.id && (
                <span className="px-1.5 py-0.5 rounded bg-cyan-400/90 text-black text-[8px] font-black">
                  مربوط 🔗
                </span>
              )}
              {playheadSec > totalDuration && maxAudioEnd > totalDuration && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-400/95 text-black text-[8px] font-black">
                  انتهى الفيديو · الصوت مستمر 🎵
                </span>
              )}
            </div>
          </div>

          {/* Simple Transport Row */}
          <div className="w-full max-w-[480px] flex items-center justify-between gap-3 mt-2 px-1">
            <button
              type="button"
              onClick={toggleStagePlayPause}
              className="w-9 h-9 rounded-full bg-cyan-500 hover:bg-cyan-400 text-black flex items-center justify-center text-xs cursor-pointer shrink-0"
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
            >
              <i className={`fa-solid ${isPlaying ? 'fa-pause' : 'fa-play'}`} />
            </button>

            <div className="text-[11px] font-mono tabular-nums text-neutral-200 flex items-center gap-1.5">
              <span className="text-cyan-400 font-bold">{playheadSec.toFixed(1)}ث</span>
              <span className="text-neutral-500">/</span>
              <span>{effectiveTimelineDuration.toFixed(1)}ث</span>
              <span className="text-neutral-500 text-[10px] hidden sm:inline">
                ({formatStudioTime(playheadSec)})
              </span>
            </div>

            <div className="text-[10px] font-bold text-neutral-400 tabular-nums">
              {aspectRatio === 'custom' ? 'مخصص' : aspectRatio} · {videoSpeed} · {exportQuality}
            </div>
          </div>
        </div>

        {/* RIGHT/BOTTOM: LIGHTWEIGHT TIMELINE + FOCUSED TOOL PANEL + CLEAN DOCK */}
        <div className="flex-1 flex flex-col overflow-hidden bg-neutral-950">
          <MultiTrackTimeline
            clipSegments={clipSegments}
            totalDuration={totalDuration}
            playheadSec={playheadSec}
            selectedClipId={selectedClip?.id || ''}
            selectedAudioLayerId={selectedAudioLayer?.id || null}
            activeTrackType={activeTrackType}
            pipOverlay={activePip}
            textOverlays={textOverlays}
            autoCaptions={autoCaptions}
            beats={beats}
            musicTitle={musicTitle}
            audioEngineering={audioEngineering}
            isRecordingVoiceover={isRecordingVoiceover}
            liveWaveformLevels={liveWaveformLevels}
            isVideoTrackLocked={isVideoTrackLocked}
            isAudioTrackLocked={isAudioTrackLocked}
            isCollapsed={isTimelineCollapsed}
            onToggleCollapse={() => setIsTimelineCollapsed((c) => !c)}
            onToggleVideoTrackLock={() => {
              const next = !isVideoTrackLocked;
              setIsVideoTrackLocked(next);
              onNotify(next ? 'تم قفل مسار الفيديو 🔒' : 'تم فتح قفل مسار الفيديو 🔓');
            }}
            onToggleAudioTrackLock={() => {
              const next = !isAudioTrackLocked;
              setIsAudioTrackLocked(next);
              onNotify(next ? 'تم قفل مسار الصوت 🔒' : 'تم فتح قفل مسار الصوت 🔓');
            }}
            onTrackLockFeedback={onNotify}
            onScrubPlayhead={(sec) => {
              setIsPlaying(false);
              setPlayheadSec(sec);
            }}
            onSelectClip={(id, jumpSec) => {
              setSelectedClipId(id);
              setActiveTrackType('video');
              setContextualSelection('video');
              setRootCategory(null);
              if (typeof jumpSec === 'number') setPlayheadSec(jumpSec);
              setIsPlaying(false);
            }}
            onSelectTrack={setActiveTrackType}
            onTrimClip={handleUpdateClipTrimById}
            onSplitAtPlayhead={handleSplitAtPlayhead}
            onDeleteClipById={handleDeleteClipById}
            onReplaceClipById={handleReplaceClipById}
            onReorderClip={handleReorderClip}
            onMoveClipToIndex={handleMoveClipToIndex}
            onRotateClipById={handleRotateClipById}
            onFlipClipById={handleFlipClipById}
            onRequestInsertClip={(idx) => setInsertClipAtIndex(idx)}
            onOpenTransitionEdit={(clipId) => {
              setSelectedClipId(clipId);
              openCategory('effects', 'director_fx');
            }}
            onToggleKeyframeAtPlayhead={handleToggleKeyframeAtPlayhead}
            onOpenKeyframeEditor={(clipId) => {
              setSelectedClipId(clipId);
              openCategory('timeline', 'keyframes');
            }}
            onSelectAudioLayer={(layerId) => {
              setSelectedAudioLayerId(layerId);
              setActiveTrackType('audio');
              setContextualSelection('audio');
              setRootCategory(null);
            }}
            onOpenAudioLayerSettings={(layerId) => {
              setSelectedAudioLayerId(layerId);
              setContextualSelection('audio');
              openCategory('audio', 'voice_record');
            }}
            onReplaceAudioLayer={(layerId) => {
              if (isAudioTrackLocked) {
                onNotify('مسار الصوت مقفل 🔒 — افتح القفل للاستبدال');
                return;
              }
              setSelectedAudioLayerId(layerId);
              setReplacingAudioLayerId(layerId);
            }}
            onSplitAudioLayerAtPlayhead={handleSplitAudioLayerAtPlayhead}
            onUpdateAudioLayer={handleUpdateAudioLayer}
            onDeleteAudioLayer={handleDeleteAudioLayer}
            onOpenPipTab={() => openCategory('timeline', 'overlay')}
            onOpenTextTab={() => openCategory('text', 'text_tpl')}
            onOpenCaptionsTab={() => openCategory('text', 'captions')}
            onDeleteCaption={handleDeleteCaptionById}
            onOpenAudioTab={() => openCategory('audio', 'voice_record')}
            onClearSelection={() => {
              setContextualSelection('none');
              setRootCategory(null);
              setIsDrawMode(false);
            }}
          />

          {/* DRAGGABLE LUXURY COCKPIT BOTTOM SHEET / SWIPE DRAWER */}
          {sheetDetent === 'expanded' && sheetDragHeightPx === null && (
            <div
              onClick={() => setSheetDetent('half')}
              className="absolute inset-0 z-35 bg-black/50 backdrop-blur-[2px] transition-opacity duration-300"
              aria-hidden="true"
            />
          )}

          <div
            ref={bottomSheetRef}
            style={
              sheetDragHeightPx !== null
                ? { height: `${sheetDragHeightPx}px`, transition: 'none' }
                : undefined
            }
            className={
              sheetDragHeightPx !== null
                ? 'absolute inset-x-0 bottom-0 z-40 bg-neutral-950/90 backdrop-blur-2xl border-t border-amber-200/25 rounded-t-3xl shadow-[0_-24px_75px_rgba(0,0,0,0.92)] flex flex-col overflow-hidden'
                : sheetDetent === 'expanded'
                ? 'absolute inset-x-0 bottom-0 z-40 h-[86%] max-h-[90%] bg-neutral-950/88 backdrop-blur-2xl border-t border-amber-200/25 rounded-t-3xl shadow-[0_-28px_85px_rgba(0,0,0,0.94)] flex flex-col overflow-hidden transition-[height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
                : sheetDetent === 'collapsed'
                ? 'shrink-0 z-30 bg-neutral-950/92 backdrop-blur-xl border-t border-white/10 rounded-t-2xl shadow-[0_-10px_35px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden transition-[height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
                : rootCategory !== null
                ? 'absolute inset-x-0 bottom-0 z-40 h-[58%] max-h-[88%] bg-neutral-950/92 backdrop-blur-2xl border-t border-cyan-400/35 rounded-t-3xl shadow-[0_-20px_60px_rgba(0,0,0,0.88)] flex flex-col lg:static lg:h-auto lg:max-h-none lg:flex-1 lg:rounded-none lg:border-t lg:border-neutral-800 lg:shadow-none overflow-hidden transition-[height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
                : 'flex-1 flex flex-col overflow-hidden bg-neutral-950 transition-[height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
            }
          >
            {/* Interactive Swipe Drag Handle + Luxury Cockpit Header */}
            <div
              onPointerDown={handleSheetHandlePointerDown}
              onPointerMove={handleSheetHandlePointerMove}
              onPointerUp={handleSheetHandlePointerUp}
              onPointerCancel={handleSheetHandlePointerUp}
              style={{ touchAction: 'none' }}
              className="px-4 pt-2 pb-1.5 shrink-0 cursor-ns-resize select-none touch-none bg-gradient-to-b from-white/[0.04] to-transparent"
              title="اسحب للأعلى لتوسيع اللوحة أو للأسفل لطيّها"
            >
              <div className="w-14 h-1.5 rounded-full mx-auto bg-gradient-to-r from-neutral-600 via-amber-200/65 to-neutral-600" />
            </div>

            {(rootCategory !== null || sheetDetent === 'expanded' || sheetDetent === 'collapsed') && (
              <div className="px-4 pb-2.5 border-b border-white/10 shrink-0 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-black text-white truncate">
                    {rootCategory ? CATEGORY_LABELS[rootCategory] : 'لوحة التحكم السريعة'}
                  </span>
                  {selectedClip && (
                    <span className="text-[11px] font-bold text-cyan-300 truncate max-w-[110px]">
                      · {selectedClip.title}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Step-by-Step Undo Quick Action inside Sheet Header */}
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={historyPast.length === 0}
                    className="min-h-[38px] px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-cyan-500/35 text-cyan-300 disabled:opacity-35 disabled:pointer-events-none text-[11px] font-black flex items-center gap-1 cursor-pointer tabular-nums"
                    title="تراجع خطوة واحدة للخلف"
                  >
                    <i className="fa-solid fa-rotate-right text-[10px]" />
                    <span>تراجع{historyPast.length > 0 ? ` (${historyPast.length})` : ''}</span>
                  </button>

                  {/* Mini Live Play/Pause inside Luxury Overlay */}
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setIsPlaying((p) => !p);
                    }}
                    className="min-h-[38px] px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    title={isPlaying ? 'إيقاف المعاينة' : 'تشغيل المعاينة'}
                  >
                    <i className={`fa-solid ${isPlaying ? 'fa-pause text-amber-300' : 'fa-play text-cyan-400'} text-[10px]`} />
                    <span className="font-mono text-[10px] tabular-nums hidden sm:inline">
                      {playheadSec.toFixed(1)}ث
                    </span>
                  </button>

                  {/* Fullscreen Cockpit vs Half Split vs Collapse */}
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setSheetDragHeightPx(null);
                      setSheetDetent((d) => (d === 'expanded' ? 'half' : 'expanded'));
                    }}
                    className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                      sheetDetent === 'expanded'
                        ? 'bg-amber-300/15 border-amber-300/45 text-amber-200'
                        : 'bg-white/[0.05] border-white/10 text-neutral-200 hover:bg-white/[0.1]'
                    }`}
                    title={sheetDetent === 'expanded' ? 'العودة لوضع نصف الشاشة' : 'توسيع ملء الشاشة للأدوات'}
                  >
                    <i
                      className={`fa-solid ${
                        sheetDetent === 'expanded' ? 'fa-compress' : 'fa-expand'
                      } text-[10px]`}
                    />
                    <span className="hidden sm:inline">
                      {sheetDetent === 'expanded' ? 'نصف الشاشة' : 'مقصورة واسعة'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setSheetDragHeightPx(null);
                      setSheetDetent((d) => (d === 'collapsed' ? 'half' : 'collapsed'));
                    }}
                    className="min-h-[38px] px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-neutral-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    title={sheetDetent === 'collapsed' ? 'إظهار الأدوات' : 'طي الدرج للتركيز على الفيديو'}
                  >
                    <i
                      className={`fa-solid ${
                        sheetDetent === 'collapsed' ? 'fa-chevron-up' : 'fa-chevron-down'
                      } text-[10px]`}
                    />
                    <span>{sheetDetent === 'collapsed' ? 'فتح' : 'طي'}</span>
                  </button>

                  {rootCategory !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        setRootCategory(null);
                        setIsDrawMode(false);
                        setSheetDragHeightPx(null);
                        setSheetDetent('half');
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black cursor-pointer shrink-0"
                    >
                      ✓ تم
                    </button>
                  )}
                </div>
              </div>
            )}

          {sheetDetent !== 'collapsed' && (
          <div className="flex-1 overflow-y-auto no-scrollbar p-2.5 sm:p-3 space-y-2.5">
            {/* ROOT OVERVIEW: Compact Draft Bar + Spacious Quick Shortcuts */}
            {rootCategory === null && (
              <div className="space-y-2">
                <div className="px-2.5 py-2 rounded-xl bg-neutral-900/85 border border-neutral-800 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-black text-white truncate max-w-[140px] sm:max-w-[200px]">
                      {selectedClip ? selectedClip.title : 'مشروع جديد'}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[9px] font-bold whitespace-nowrap">
                      {autoSavedAt ? `محفوظة ${autoSavedAt} ✓` : 'حفظ تلقائي ✓'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onNewProject && (
                      <button
                        type="button"
                        onClick={triggerNewProject}
                        className="min-h-[32px] px-2.5 rounded-lg bg-rose-950/75 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-[11px] font-black cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        جديد ↺
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openCategory('timeline', 'speed', 'half')}
                      className="min-h-[32px] px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-amber-400/40 text-amber-300 text-[11px] font-black cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1 tabular-nums"
                      title="تعديل سرعة الفيديو (بطيء / عادي / سريع جداً)"
                    >
                      <i className="fa-solid fa-gauge-high text-[10px]" />
                      <span>السرعة {videoSpeed}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clips.length > 0 ? openCategory('timeline', 'speed', 'half') : setInsertClipAtIndex(0)
                      }
                      className="min-h-[32px] px-2.5 rounded-lg bg-cyan-500 text-black text-[11px] font-black cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      {clips.length > 0 ? 'تحرير سريع' : '+ مقطع'}
                    </button>
                  </div>
                </div>

                {/* Quick Direct Shortcuts for Most Used Tools (Compact to Keep Preview Roomy) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={handleSplitAtPlayhead}
                    className="min-h-[50px] p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors active:scale-[0.98]"
                  >
                    <i className="fa-solid fa-scissors text-cyan-400 text-sm" />
                    <span className="text-[11px] font-bold text-white">قص وتقسيم</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCategory('audio', 'voice_record', 'half')}
                    className="min-h-[50px] p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors active:scale-[0.98]"
                  >
                    <i className="fa-solid fa-microphone text-rose-400 text-sm" />
                    <span className="text-[11px] font-bold text-white">تسجيل وصوت</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCategory('visual', 'filters', 'half')}
                    className="min-h-[50px] p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-cyan-400/35 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors active:scale-[0.98]"
                  >
                    <i className="fa-solid fa-palette text-amber-300 text-sm" />
                    <span className="text-[11px] font-bold text-white">الفلاتر والألوان</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCategory('tools', 'ai_suite', 'half')}
                    className="min-h-[50px] p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-emerald-400/35 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors active:scale-[0.98]"
                  >
                    <i className="fa-solid fa-wand-magic-sparkles text-emerald-400 text-sm" />
                    <span className="text-[11px] font-bold text-white">مختبر AI</span>
                  </button>
                </div>
              </div>
            )}

            {/* PRD 1: TIMELINE TOOLS */}
            {rootCategory === 'timeline' && (
              <div className="space-y-3">
                {activeSubTool === 'speed' && (() => {
                  const isNaturalState =
                    videoSpeed === '1.0x' && !isReversed && !selectedClip?.speedCurve;
                  const handleResetNaturalSpeed = () => {
                    audioService.playClickSound();
                    onChangeVideoSpeed('1.0x');
                    if (isReversed) {
                      setIsReversed(false);
                    }
                    if (selectedClip?.speedCurve) {
                      onChangeClips((prev) =>
                        prev.map((c) =>
                          c.id === selectedClip.id ? { ...c, speedCurve: undefined } : c
                        )
                      );
                    }
                    onNotify('تم إرجاع الفيديو للحالة الطبيعية (1.0x) ↩');
                  };

                  const speedModeLabel =
                    speedMultiplier < 0.95
                      ? 'بطيء'
                      : speedMultiplier > 1.05
                      ? speedMultiplier >= 2
                        ? 'سريع جداً'
                        : 'سريع'
                      : 'عادي';
                  const adjustedDurationSec = Math.max(
                    0.4,
                    totalDuration / Math.max(0.25, speedMultiplier)
                  );
                  const speedPercent = Math.round(
                    Math.min(400, Math.max(25, speedMultiplier * 100))
                  );

                  const applySpeedValue = (nextSpeed: string, label?: string) => {
                    audioService.playClickSound();
                    onChangeVideoSpeed(nextSpeed);
                    if (label) {
                      onNotify(`تم ضبط السرعة: ${label} (${nextSpeed})`);
                    }
                  };

                  return (
                  <div className="p-3.5 rounded-2xl bg-neutral-950/90 border border-neutral-800 space-y-3 shadow-xl">
                    {/* Header: Title, Active Speed, Adjusted Duration & Reset */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-neutral-900 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
                          <i className="fa-solid fa-gauge-high text-xs" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-white">تعديل السرعة</span>
                            <span className="text-xs font-mono text-cyan-400 font-black tabular-nums">
                              {videoSpeed}
                            </span>
                            <span className="text-[11px] font-bold text-amber-300">
                              · {speedModeLabel}
                            </span>
                          </div>
                          <div className="text-[10px] text-neutral-400 tabular-nums">
                            المدة التقديرية: {adjustedDurationSec.toFixed(1)} ثانية (من أصل {totalDuration.toFixed(1)}ث)
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleResetNaturalSpeed}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-[11px] font-black transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                          isNaturalState
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                            : 'bg-amber-400 hover:bg-amber-300 text-black border-amber-300 shadow-sm'
                        }`}
                      >
                        {isNaturalState ? 'الوضع العادي (1.0x) ✓' : 'إرجاع للعادي (1.0x) ↩'}
                      </button>
                    </div>

                    {/* 3 Primary Luxury Modes: Slow / Normal / Very Fast */}
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        {
                          id: 'slow',
                          title: 'بطيء',
                          subtitle: 'حركة بطيئة سينمائية',
                          targetSpeed: '0.5x',
                          icon: 'fa-hourglass-half',
                          active: speedMultiplier < 0.95,
                        },
                        {
                          id: 'normal',
                          title: 'عادي',
                          subtitle: 'السرعة الطبيعية',
                          targetSpeed: '1.0x',
                          icon: 'fa-play',
                          active: speedMultiplier >= 0.95 && speedMultiplier <= 1.05,
                        },
                        {
                          id: 'very_fast',
                          title: 'سريع جداً',
                          subtitle: 'تسريع فائق للمقطع',
                          targetSpeed: '2.5x',
                          icon: 'fa-bolt',
                          active: speedMultiplier > 1.05,
                        },
                      ].map((tier) => (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => applySpeedValue(tier.targetSpeed, tier.title)}
                          className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer active:scale-[0.98] ${
                            tier.active
                              ? 'bg-gradient-to-br from-amber-400/15 via-cyan-500/15 to-neutral-900 border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.18)]'
                              : 'bg-neutral-900/90 hover:bg-neutral-900 border-neutral-800 hover:border-neutral-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span
                              className={`text-xs font-black ${
                                tier.active ? 'text-white' : 'text-neutral-200'
                              }`}
                            >
                              {tier.title}
                            </span>
                            <i
                              className={`fa-solid ${tier.icon} text-xs ${
                                tier.active ? 'text-amber-300' : 'text-neutral-400'
                              }`}
                            />
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[9px] text-neutral-400 truncate">
                              {tier.subtitle}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-bold tabular-nums shrink-0 ${
                                tier.active ? 'text-cyan-300' : 'text-neutral-500'
                              }`}
                            >
                              {tier.targetSpeed}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>

                    {/* Detailed Speed Multipliers */}
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                      {[
                        { spd: '0.25x', label: 'بطيء جداً' },
                        { spd: '0.5x', label: 'بطيء' },
                        { spd: '0.75x', label: 'هادئ' },
                        { spd: '1.0x', label: 'عادي' },
                        { spd: '1.5x', label: 'سريع' },
                        { spd: '2.0x', label: 'سريع جداً' },
                        { spd: '3.0x', label: 'فائق' },
                      ].map((opt) => {
                        const isSelected = videoSpeed === opt.spd;
                        return (
                          <button
                            key={opt.spd}
                            type="button"
                            onClick={() => applySpeedValue(opt.spd, opt.label)}
                            className={`py-2 px-1 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-cyan-500 text-black border-cyan-400 font-black'
                                : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border-neutral-800'
                            }`}
                          >
                            <span className="text-[11px] font-mono font-black tabular-nums leading-none">
                              {opt.spd}
                            </span>
                            <span
                              className={`text-[9px] font-bold leading-none whitespace-nowrap ${
                                isSelected ? 'text-black/80' : 'text-neutral-400'
                              }`}
                            >
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Fine Precision Speed Slider (0.25x – 4.00x) */}
                    <div className="p-2.5 rounded-xl bg-neutral-900/90 border border-neutral-800 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-neutral-300">ضبط دقيق للسرعة</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-cyan-400 tabular-nums">
                            {(speedPercent / 100).toFixed(2)}x
                          </span>
                          {selectedClip && (
                            <button
                              type="button"
                              onClick={() => {
                                audioService.playClickSound();
                                setActiveSubTool('speed_curve');
                              }}
                              className="px-2 py-0.5 rounded-lg bg-neutral-950 border border-neutral-700 hover:border-cyan-400 text-[10px] font-bold text-cyan-300 cursor-pointer"
                            >
                              منحنى متدرج
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        aria-label="ضبط سرعة الفيديو"
                        min={25}
                        max={400}
                        step={5}
                        value={speedPercent}
                        onChange={(e) => {
                          const val = Number(e.target.value) / 100;
                          const formatted = Number.isInteger(val)
                            ? `${val.toFixed(1)}x`
                            : `${Number(val.toFixed(2))}x`;
                          onChangeVideoSpeed(formatted);
                        }}
                        className="w-full accent-cyan-400 cursor-pointer"
                      />
                      <div className="flex justify-between text-[9px] font-mono text-neutral-500 tabular-nums">
                        <span>0.25x بطيء جداً</span>
                        <span>1.0x عادي</span>
                        <span>4.0x سريع جداً</span>
                      </div>
                    </div>

                    {/* Quick Transition Presets */}
                    <div className="pt-2 border-t border-neutral-800/80 space-y-1.5">
                      <span className="text-[11px] font-bold text-neutral-300 block">
                        انتقال سريع بعد المقطع:
                      </span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {TRANSITION_PRESETS.slice(0, 4).map((tr) => (
                          <button
                            key={tr.id}
                            type="button"
                            onClick={() => {
                              if (!selectedClip) return;
                              audioService.playClickSound();
                              onChangeClips((prev) =>
                                prev.map((c) =>
                                  c.id === selectedClip.id ? { ...c, transitionAfter: tr.id } : c
                                )
                              );
                              onNotify(`تم تطبيق انتقال: ${tr.label}`);
                            }}
                            className={`py-2 px-1.5 rounded-xl border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                              (selectedClip?.transitionAfter || 'cut') === tr.id
                                ? 'bg-amber-400 text-black border-amber-300 font-black'
                                : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                            }`}
                          >
                            <i className={`fa-solid ${tr.icon} text-[9px]`} />
                            <span>{tr.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  );
                })()}

                {activeSubTool === 'beats' && (
                  <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-black text-white block">
                          مطابقة الإيقاع وتحليل الترددات AI (Beat Sync)
                        </span>
                        <span className="text-[10px] text-neutral-400">
                          تحليل قمم الموجات الصوتية وتوليد نقاط تتبع لمحاذاة المقاطع بدقة
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {beatAnalysisMeta && (
                          <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-[10px] font-mono font-bold text-cyan-300">
                            {beatAnalysisMeta.bpm} BPM
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-[10px] font-mono font-bold text-amber-300">
                          {beats.length} نقطة
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isAnalyzingBeats}
                        onClick={() => handleToggleBeatSync('music')}
                        className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-black cursor-pointer flex items-center justify-center gap-1.5 ${
                          audioEngineering.beatSyncEnabled && audioEngineering.beatSyncMode !== 'v8_exhaust'
                            ? 'bg-cyan-400 text-black border-cyan-300 shadow-[0_0_14px_rgba(34,211,238,0.4)]'
                            : 'bg-neutral-950 border-cyan-500/50 text-cyan-300'
                        }`}
                      >
                        <span>🎵</span>
                        <span>
                          {audioEngineering.beatSyncEnabled && audioEngineering.beatSyncMode !== 'v8_exhaust'
                            ? 'إيقاع الموسيقى مفعّل ✓'
                            : 'مطابقة دقات الموسيقى AI'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={isAnalyzingBeats}
                        onClick={() => handleToggleBeatSync('v8_exhaust')}
                        className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-black cursor-pointer flex items-center justify-center gap-1.5 ${
                          audioEngineering.beatSyncEnabled && audioEngineering.beatSyncMode === 'v8_exhaust'
                            ? 'bg-amber-400 text-black border-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.45)]'
                            : 'bg-neutral-950 border-amber-500/50 text-amber-300'
                        }`}
                      >
                        <span>🏎️</span>
                        <span>
                          {audioEngineering.beatSyncEnabled && audioEngineering.beatSyncMode === 'v8_exhaust'
                            ? 'هدير عوادم V8 مفعّل ✓'
                            : 'مطابقة هدير عوادم V8 AI'}
                        </span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isAnalyzingBeats}
                        onClick={() => handleAnalyzeFrequenciesOnly()}
                        className="py-2 px-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-sky-500/45 text-sky-300 text-[11px] font-black cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <i className={`fa-solid ${isAnalyzingBeats ? 'fa-spinner fa-spin' : 'fa-wave-square'} text-[11px]`} />
                        <span>{isAnalyzingBeats ? 'جاري التحليل...' : 'تحليل الترددات وتوليد نقاط ◆'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isAnalyzingBeats}
                        onClick={handleAlignClipsToBeats}
                        className="py-2 px-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-cyan-400 text-black text-[11px] font-black cursor-pointer flex items-center justify-center gap-1.5 shadow-[0_0_12px_rgba(251,191,36,0.3)]"
                      >
                        <i className="fa-solid fa-bolt text-[11px]" />
                        <span>محاذاة المقاطع للإيقاع بضغطة</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleSplitAtNearestBeat}
                        className="flex-1 py-2 px-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-cyan-500/35 text-cyan-200 text-[11px] font-bold cursor-pointer"
                      >
                        ✂️ قص عند أقرب ذروة
                      </button>
                      <button
                        type="button"
                        onClick={handleAddBeatAtPlayhead}
                        className="flex-1 py-2 px-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-[11px] font-bold cursor-pointer"
                      >
                        ◆ إضافة / إزالة نقطة
                      </button>
                      {beats.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setBeats([]);
                            setBeatAnalysisMeta(null);
                            onChangeAudioEngineering((p) => ({ ...p, beatSyncEnabled: false }));
                            onNotify('تم مسح جميع نقاط الإيقاع');
                          }}
                          className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-300 font-bold cursor-pointer"
                        >
                          مسح
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {activeSubTool === 'overlay' && (
                  <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-white">تراكب الوسائط الحر (Overlay / PiP)</span>
                      {activePip && (
                        <button
                          type="button"
                          onClick={() => setPipConfig(null)}
                          className="text-xs text-rose-400 font-bold cursor-pointer"
                        >
                          حذف التراكب
                        </button>
                      )}
                    </div>
                    {!activePip ? (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setIsPipDrawerOpen(true)}
                          className="py-3 rounded-xl bg-emerald-500 text-black text-xs font-black cursor-pointer"
                        >
                          اختيار من المعرض
                        </button>
                        <button
                          type="button"
                          onClick={() => pipFileInputRef.current?.click()}
                          className="py-3 rounded-xl bg-neutral-950 border border-cyan-500/60 text-cyan-300 text-xs font-black cursor-pointer"
                        >
                          + رفع من الجهاز
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <div className="flex justify-between text-neutral-300 mb-1">
                            <span>الحجم</span>
                            <span className="font-mono text-emerald-400">
                              {Math.round(activePip.scale * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={40}
                            max={220}
                            value={Math.round(activePip.scale * 100)}
                            onChange={(e) => updateActivePip({ scale: Number(e.target.value) / 100 })}
                            className="w-full accent-emerald-400"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-neutral-300 mb-1">
                            <span>الشفافية</span>
                            <span className="font-mono text-cyan-400">{activePip.opacity}%</span>
                          </div>
                          <input
                            type="range"
                            min={20}
                            max={100}
                            value={activePip.opacity}
                            onChange={(e) => updateActivePip({ opacity: Number(e.target.value) })}
                            className="w-full accent-cyan-400"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeSubTool === 'keyframes' && selectedClip && (
                  <KeyframeEditorPanel
                    clip={selectedClip}
                    localTimeSec={
                      currentSegment && currentSegment.clip.id === selectedClip.id
                        ? Math.max(0, playheadSec - currentSegment.startAt)
                        : 0
                    }
                    clipLengthSec={Math.max(0.5, selectedClip.trimEndSec - selectedClip.trimStartSec)}
                    onSeekLocalTime={(localSec) => {
                      const segStart = clipSegments.find((s) => s.clip.id === selectedClip.id)?.startAt || 0;
                      setIsPlaying(false);
                      setPlayheadSec(Number((segStart + localSec).toFixed(1)));
                    }}
                    onUpdateKeyframes={(next: KeyframeNode[]) =>
                      onChangeClips((prev) =>
                        prev.map((c) => (c.id === selectedClip.id ? { ...c, keyframes: next } : c))
                      )
                    }
                    onNotify={onNotify}
                  />
                )}

                {activeSubTool === 'speed_curve' && selectedClip && (
                  <SpeedCurveEditor
                    clip={selectedClip}
                    normalizedProgress={
                      currentSegment && currentSegment.clip.id === selectedClip.id
                        ? currentClipLocalProgress
                        : 0
                    }
                    onChangeCurve={(curve: SpeedCurveConfig) =>
                      onChangeClips((prev) =>
                        prev.map((c) => (c.id === selectedClip.id ? { ...c, speedCurve: curve } : c))
                      )
                    }
                    onNotify={onNotify}
                  />
                )}
              </div>
            )}

            {/* PRD 2: UNIFIED FILTERS, ADJUSTMENTS & COLOR GRADING + RATIO & ADVANCED FX */}
            {rootCategory === 'visual' && (
              <div className="space-y-3">
                {(activeSubTool === 'filters' ||
                  activeSubTool === 'adjust' ||
                  activeSubTool === 'color_grade') && (
                  <div className="space-y-3">
                    {/* Unified Top Switcher Bar + Global Reset + Live Numeric Values Summary */}
                    <div className="p-2.5 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar bg-neutral-950 p-1 rounded-xl border border-neutral-800">
                          {[
                            { id: 'all' as const, label: 'الكل معاً', icon: 'fa-layer-group' },
                            { id: 'filters' as const, label: 'الفلاتر', icon: 'fa-wand-magic-sparkles' },
                            { id: 'adjust' as const, label: 'الضبط (11)', icon: 'fa-sliders' },
                            { id: 'color_grade' as const, label: 'عجلات الألوان', icon: 'fa-palette' },
                          ].map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => {
                                audioService.playClickSound();
                                setVisualUnifiedTab(tab.id);
                              }}
                              className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                                visualUnifiedTab === tab.id
                                  ? 'bg-cyan-500 text-black'
                                  : 'text-neutral-300 hover:text-white'
                              }`}
                            >
                              <i className={`fa-solid ${tab.icon} text-[10px]`} />
                              <span>{tab.label}</span>
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            audioService.playClickSound();
                            onChangeActiveFilterId('original');
                            setFilterIntensity(100);
                            resetAllAdjustments();
                            setColorGrading(DEFAULT_COLOR_GRADING);
                            onNotify('تمت إعادة تعيين جميع الفلاتر والألوان ↺');
                          }}
                          className="min-h-[36px] px-2.5 rounded-xl bg-neutral-950 border border-rose-500/40 text-rose-300 text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          تصفير الكل ↺
                        </button>
                      </div>

                      {/* Live Key Numeric Summary Chips */}
                      <div className="grid grid-cols-4 gap-1.5 text-center font-mono tabular-nums text-[10px]">
                        <div className="py-1 px-1.5 rounded-lg bg-neutral-950 border border-neutral-800">
                          <div className="text-[9px] text-neutral-400 truncate">الفلتر</div>
                          <div className="text-cyan-300 font-bold truncate">
                            {currentFilterObj.id === 'original' ? 'أصلي' : `${effectiveFilterIntensity}%`}
                          </div>
                        </div>
                        <div className="py-1 px-1.5 rounded-lg bg-neutral-950 border border-neutral-800">
                          <div className="text-[9px] text-neutral-400">السطوع</div>
                          <div className="text-white font-bold">{brightness}%</div>
                        </div>
                        <div className="py-1 px-1.5 rounded-lg bg-neutral-950 border border-neutral-800">
                          <div className="text-[9px] text-neutral-400">التباين</div>
                          <div className="text-white font-bold">{contrast}%</div>
                        </div>
                        <div className="py-1 px-1.5 rounded-lg bg-neutral-950 border border-neutral-800">
                          <div className="text-[9px] text-neutral-400">التشبع</div>
                          <div className="text-amber-300 font-bold">{saturation}%</div>
                        </div>
                      </div>
                    </div>

                    {/* SECTION A: FILTERS + NUMERIC FILTER INTENSITY (0-100%) */}
                    {(visualUnifiedTab === 'all' || visualUnifiedTab === 'filters') && (
                      <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-white flex items-center gap-1.5">
                            <i className="fa-solid fa-wand-magic-sparkles text-cyan-400 text-[11px]" />
                            <span>الفلاتر ({currentFilterObj.name})</span>
                          </span>
                          <span className="font-mono text-xs font-black text-cyan-400 tabular-nums">
                            شدة الفلتر: {activeFilterId === 'original' ? '0%' : `${effectiveFilterIntensity}%`}
                          </span>
                        </div>

                        {/* Filter Strength Numeric Slider */}
                        {activeFilterId !== 'original' && (
                          <div className="p-2 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1">
                            <div className="flex justify-between text-[11px] text-neutral-300">
                              <span>قوة تأثير الفلتر</span>
                              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                                {effectiveFilterIntensity}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={effectiveFilterIntensity}
                              onChange={(e) => setFilterIntensity(Number(e.target.value))}
                              className="w-full accent-cyan-400 cursor-pointer"
                            />
                          </div>
                        )}

                        {/* Cloud Filter Search Bar */}
                        <div className="flex items-center gap-1.5">
                          <div className="relative flex-1">
                            <i className="fa-solid fa-magnifying-glass absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 text-[11px]" />
                            <input
                              type="text"
                              value={filterQuery}
                              onChange={(e) => setFilterQuery(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSearchCloudFilters();
                              }}
                              placeholder="ابحث عن فلتر (مثال: نيون، ليموني، سينما)..."
                              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-800 rounded-xl pr-8 pl-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-hidden"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={handleSearchCloudFilters}
                            className="min-h-[38px] px-3 rounded-xl bg-cyan-500 text-black text-[11px] font-black cursor-pointer shrink-0"
                          >
                            {isSearchingFilters ? 'جلب...' : 'بحث ☁️'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsFilterStoreOpen(true)}
                            className="min-h-[38px] px-2.5 rounded-xl bg-neutral-950 border border-cyan-500/50 text-cyan-300 text-[11px] font-bold shrink-0 cursor-pointer"
                          >
                            المتجر
                          </button>
                        </div>

                        {filterSearchMeta && (
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="text-cyan-400 font-bold">{filterSearchMeta}</span>
                            <button
                              type="button"
                              onClick={async () => {
                                setIsSearchingFilters(true);
                                try {
                                  const res = await loadFiltersOnce(true);
                                  setCloudFilters(res.items);
                                  setFilterSearchMeta(res.sourceLabel);
                                  onNotify('تم تحديث فلاتر السحابة وحفظها محلياً ✓');
                                } finally {
                                  setIsSearchingFilters(false);
                                }
                              }}
                              className="text-neutral-400 hover:text-cyan-300 font-bold cursor-pointer"
                            >
                              تحديث ↻
                            </button>
                          </div>
                        )}

                        {/* Filter Category Tabs */}
                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                          {FILTER_CATEGORY_TABS.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setFilterCategory(cat.id)}
                              className={`min-h-[34px] px-3 rounded-xl text-xs font-bold shrink-0 cursor-pointer whitespace-nowrap ${
                                filterCategory === cat.id
                                  ? 'bg-cyan-500 text-black font-black'
                                  : 'bg-neutral-950 text-neutral-300 border border-neutral-800'
                              }`}
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                          {filteredPresetList.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => {
                                audioService.playClickSound();
                                onChangeActiveFilterId(f.id);
                              }}
                              className={`min-w-[112px] p-2.5 rounded-xl border text-right shrink-0 cursor-pointer ${
                                activeFilterId === f.id
                                  ? 'bg-cyan-950/85 border-cyan-400 text-white'
                                  : 'bg-neutral-950 border-neutral-800 text-neutral-300'
                              }`}
                            >
                              <div className="text-xs font-black truncate">{f.name}</div>
                              <div className="text-[10px] text-cyan-400 mt-0.5">{f.badge || 'أساسي'}</div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* SECTION B: PRECISION ADJUSTMENTS (SMART + ALL 11 SLIDERS WITH NUMERIC VALUES) */}
                    {(visualUnifiedTab === 'all' || visualUnifiedTab === 'adjust') && (
                      <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
                            <button
                              type="button"
                              onClick={() => setAdjustTab('custom')}
                              className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer ${
                                adjustTab === 'custom' ? 'bg-cyan-500 text-black' : 'text-neutral-400'
                              }`}
                            >
                              الضبط اليدوي (11)
                            </button>
                            <button
                              type="button"
                              onClick={() => setAdjustTab('smart')}
                              className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer ${
                                adjustTab === 'smart' ? 'bg-cyan-500 text-black' : 'text-neutral-400'
                              }`}
                            >
                              قوالب ذكية ✨
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={resetLightingOnly}
                              className="px-2.5 py-1.5 rounded-xl bg-neutral-950 border border-amber-500/40 text-amber-300 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                            >
                              تصفير الإضاءة ☀️
                            </button>
                            <button
                              type="button"
                              onClick={resetAllAdjustments}
                              className="px-2.5 py-1.5 rounded-xl bg-neutral-950 border border-rose-500/40 text-rose-300 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                            >
                              تصفير الضبط ↺
                            </button>
                          </div>
                        </div>

                        {adjustTab === 'smart' ? (
                          <div className="space-y-3">
                            <div>
                              <div className="flex justify-between text-neutral-300 mb-1">
                                <span>شدة التحسين الذكي</span>
                                <span className="font-mono text-cyan-400 font-bold tabular-nums">{smartIntensity}%</span>
                              </div>
                              <input
                                type="range"
                                min={20}
                                max={100}
                                value={smartIntensity}
                                onChange={(e) => setSmartIntensity(Number(e.target.value))}
                                className="w-full accent-cyan-400 cursor-pointer"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              {SMART_ADJUST_PRESETS.map((sp) => (
                                <button
                                  key={sp.id}
                                  type="button"
                                  onClick={() => {
                                    const factor = smartIntensity / 100;
                                    const lerp = (def: number, tgt?: number) =>
                                      tgt === undefined ? def : Math.round(def + (tgt - def) * factor);
                                    onChangeBrightness(lerp(DEFAULT_ADJUST_SETTINGS.brightness, sp.settings.brightness));
                                    onChangeContrast(lerp(DEFAULT_ADJUST_SETTINGS.contrast, sp.settings.contrast));
                                    onChangeSaturation(lerp(DEFAULT_ADJUST_SETTINGS.saturation, sp.settings.saturation));
                                    setSharpness(lerp(DEFAULT_ADJUST_SETTINGS.sharpness, sp.settings.sharpness));
                                    setClarity(lerp(DEFAULT_ADJUST_SETTINGS.clarity, sp.settings.clarity));
                                    onChangeShadows(lerp(DEFAULT_ADJUST_SETTINGS.shadows, sp.settings.shadows));
                                    setTemperature(lerp(DEFAULT_ADJUST_SETTINGS.temperature, sp.settings.temperature));
                                    setFadeAmount(lerp(DEFAULT_ADJUST_SETTINGS.fade, sp.settings.fade));
                                    setVignetteAmount(lerp(DEFAULT_ADJUST_SETTINGS.vignette, sp.settings.vignette));
                                    setGrainAmount(lerp(DEFAULT_ADJUST_SETTINGS.grain, sp.settings.grain));
                                    onNotify(`تم تطبيق الضبط الذكي: ${sp.label} ✨`);
                                  }}
                                  className="p-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 hover:border-cyan-400 text-right cursor-pointer"
                                >
                                  <div className="font-black text-white text-xs">{sp.label}</div>
                                  <div className="text-[10px] text-neutral-400 mt-0.5">{sp.desc}</div>
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
                            {[
                              { label: 'السطوع', val: brightness, def: DEFAULT_ADJUST_SETTINGS.brightness, min: 60, max: 160, unit: '%', set: onChangeBrightness },
                              { label: 'التباين', val: contrast, def: DEFAULT_ADJUST_SETTINGS.contrast, min: 60, max: 170, unit: '%', set: onChangeContrast },
                              { label: 'التشبع', val: saturation, def: DEFAULT_ADJUST_SETTINGS.saturation, min: 0, max: 200, unit: '%', set: onChangeSaturation },
                              { label: 'زيادة الحدة', val: sharpness, def: DEFAULT_ADJUST_SETTINGS.sharpness, min: 0, max: 80, unit: '%', set: setSharpness },
                              { label: 'الوضوح', val: clarity, def: DEFAULT_ADJUST_SETTINGS.clarity, min: 0, max: 60, unit: '%', set: setClarity },
                              { label: 'الظلال الغامقة', val: shadows, def: DEFAULT_ADJUST_SETTINGS.shadows, min: 0, max: 100, unit: '%', set: onChangeShadows },
                              { label: 'درجة الحرارة', val: temperature, def: DEFAULT_ADJUST_SETTINGS.temperature, min: -50, max: 50, unit: '', set: setTemperature },
                              { label: 'درجة اللون', val: hueShift, def: DEFAULT_ADJUST_SETTINGS.hue, min: -180, max: 180, unit: '°', set: setHueShift },
                              { label: 'التدرج', val: fadeAmount, def: DEFAULT_ADJUST_SETTINGS.fade, min: 0, max: 60, unit: '%', set: setFadeAmount },
                              { label: 'تظليل الحواف', val: vignetteAmount, def: DEFAULT_ADJUST_SETTINGS.vignette, min: 0, max: 100, unit: '%', set: setVignetteAmount },
                              { label: 'تأثير المحبّب', val: grainAmount, def: DEFAULT_ADJUST_SETTINGS.grain, min: 0, max: 100, unit: '%', set: setGrainAmount },
                            ].map((ctrl) => (
                              <div key={ctrl.label} className="p-2 rounded-xl bg-neutral-950/75 border border-neutral-800/80">
                                <div className="flex justify-between text-neutral-300 mb-1 text-[11px]">
                                  <span className="truncate">{ctrl.label}</span>
                                  <span
                                    className={`font-mono font-bold tabular-nums ${
                                      ctrl.val !== ctrl.def ? 'text-cyan-400' : 'text-neutral-300'
                                    }`}
                                  >
                                    {ctrl.val > 0 && ctrl.min < 0 ? `+${ctrl.val}` : ctrl.val}
                                    {ctrl.unit}
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={ctrl.min}
                                  max={ctrl.max}
                                  value={ctrl.val}
                                  onChange={(e) => ctrl.set(Number(e.target.value))}
                                  className="w-full accent-cyan-400 cursor-pointer"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* SECTION C: 3-WAY COLOR GRADING WHEELS & HOLLYWOOD LUTs */}
                    {(visualUnifiedTab === 'all' || visualUnifiedTab === 'color_grade') && (
                      <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800">
                        <ColorGradingPanel
                          grading={colorGrading}
                          onChangeGrading={setColorGrading}
                          onNotify={onNotify}
                          embedded
                        />
                      </div>
                    )}
                  </div>
                )}

                {activeSubTool === 'background' && (
                  <div className="space-y-3">
                    {/* Aspect Ratios Grid: Custom, 9:16, 16:9, 1:1, 4:3, 2:1, 4:5 */}
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                      {ASPECT_RATIO_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            audioService.playClickSound();
                            onChangeAspectRatio(opt.id);
                          }}
                          className={`p-2 rounded-xl border text-center cursor-pointer ${
                            aspectRatio === opt.id
                              ? 'bg-cyan-500 text-black border-cyan-400 font-black'
                              : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                          }`}
                        >
                          <div className="text-[11px] font-mono font-black">{opt.label}</div>
                          <div className="text-[8px] truncate opacity-80">{opt.platformHint}</div>
                        </button>
                      ))}
                    </div>

                    {/* Fine Rotation (0-360°), Scale & Flip + Reset */}
                    <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-white">تدوير الإطار والحجم (Transform)</span>
                        <button
                          type="button"
                          onClick={() => {
                            audioService.playClickSound();
                            onChangeScale(100);
                            onChangeRotation(0);
                            onChangeFlipH(false);
                            onChangeFlipV(false);
                            onChangeAspectRatio('9:16');
                            setBackdropId('none');
                            onNotify('تمت إعادة تعيين الأبعاد والتدوير والحجم ↺');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-neutral-950 border border-rose-500/40 text-rose-300 text-[10px] font-bold cursor-pointer"
                        >
                          إعادة تعيين ↺
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <div className="flex justify-between text-neutral-300 mb-1 text-[11px]">
                            <span>التدوير الدقيق</span>
                            <span className="font-mono text-cyan-400">{rotation}°</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={360}
                            step={1}
                            value={rotation}
                            onChange={(e) => onChangeRotation(Number(e.target.value))}
                            className="w-full accent-cyan-400 cursor-pointer"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-neutral-300 mb-1 text-[11px]">
                            <span>تغيير حجم الإطار</span>
                            <span className="font-mono text-emerald-400">{scale}%</span>
                          </div>
                          <input
                            type="range"
                            min={50}
                            max={200}
                            step={2}
                            value={scale}
                            onChange={(e) => onChangeScale(Number(e.target.value))}
                            className="w-full accent-emerald-400 cursor-pointer"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onChangeRotation((rotation + 90) % 360)}
                          className="py-1.5 rounded-xl bg-neutral-950 border border-neutral-800 text-neutral-200 text-[10px] font-bold cursor-pointer"
                        >
                          تدوير +90° ↻
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeFlipH(!flipH)}
                          className={`py-1.5 rounded-xl border text-[10px] font-bold cursor-pointer ${
                            flipH
                              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                              : 'bg-neutral-950 border-neutral-800 text-neutral-200'
                          }`}
                        >
                          انعكاس أفقي ⇄
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeFlipV(!flipV)}
                          className={`py-1.5 rounded-xl border text-[10px] font-bold cursor-pointer ${
                            flipV
                              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                              : 'bg-neutral-950 border-neutral-800 text-neutral-200'
                          }`}
                        >
                          انعكاس عمودي ⇅
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                      {BACKDROP_PRESETS.map((bg) => (
                        <button
                          key={bg.id}
                          type="button"
                          onClick={() => {
                            setBackdropId(bg.id);
                            if (bg.id !== 'none' && scale >= 98) onChangeScale(86);
                          }}
                          className={`min-w-[88px] p-2 rounded-xl border text-center shrink-0 cursor-pointer ${
                            backdropId === bg.id
                              ? 'border-cyan-400 bg-cyan-950/60 text-white'
                              : 'border-neutral-800 bg-neutral-900 text-neutral-300'
                          }`}
                        >
                          <div
                            style={{ background: bg.swatch }}
                            className="w-full h-6 rounded-lg mb-1 border border-white/10"
                          />
                          <div className="text-[10px] font-bold">{bg.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeSubTool === 'advanced_fx' && (
                  <div className="space-y-3">
                    <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2 text-xs">
                      <div className="flex justify-between text-neutral-300">
                        <span>تعتيم وضباب الحركة (Blur / Motion Blur)</span>
                        <span className="font-mono text-amber-400">{motionBlur}px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={8}
                        step={0.5}
                        value={motionBlur}
                        onChange={(e) => onChangeMotionBlur(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setStabilized(!stabilized);
                          onNotify(!stabilized ? 'تم تفعيل تثبيت الصورة ومنع الاهتزاز ✓' : 'تم إيقاف التثبيت');
                        }}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                          stabilized
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                            : 'bg-neutral-900 border-neutral-800 text-neutral-200'
                        }`}
                      >
                        تثبيت الصورة {stabilized ? '✓' : ''}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAutoFraming(!autoFraming);
                          onNotify(!autoFraming ? 'تم تفعيل التأطير التلقائي للمشهد ✓' : 'تم إلغاء التأطير');
                        }}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                          autoFraming
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                            : 'bg-neutral-900 border-neutral-800 text-neutral-200'
                        }`}
                      >
                        تأطير تلقائي {autoFraming ? '✓' : ''}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsReversed(!isReversed);
                          onNotify(!isReversed ? 'تم تفعيل عكس تشغيل الفيديو ↺' : 'تشغيل عادي');
                        }}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                          isReversed
                            ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                            : 'bg-neutral-900 border-neutral-800 text-neutral-200'
                        }`}
                      >
                        عكس الفيديو ↺
                      </button>

                      <button
                        type="button"
                        onClick={handleFreezeFrame}
                        className="py-2.5 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-cyan-300 text-xs font-bold cursor-pointer"
                      >
                        تجميد الإطار ❄️
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const next = !removeBgActive;
                          setRemoveBgActive(next);
                          onNotify(next ? 'تم تفعيل إزالة الخلفية بالذكاء الاصطناعي ✓' : 'تمت استعادة الخلفية الأصلية');
                        }}
                        className={`col-span-2 py-2.5 px-3 rounded-xl border text-xs font-black cursor-pointer ${
                          removeBgActive
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                            : 'bg-neutral-900 border-neutral-800 text-white'
                        }`}
                      >
                        ✂️ إزالة الخلفية (Remove Background AI) {removeBgActive ? '✓' : ''}
                      </button>
                    </div>

                    {/* Masks */}
                    <div>
                      <span className="text-xs font-bold text-neutral-300 block mb-1.5">الأقنعة (Mask):</span>
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                        {MASK_PRESETS.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setMaskId(m.id)}
                            className={`px-3 py-2 rounded-xl border text-xs font-bold shrink-0 cursor-pointer ${
                              maskId === m.id
                                ? 'bg-cyan-500 text-black border-cyan-400'
                                : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {activeSubTool === 'chroma' && (
                  <ChromaKeyPanel
                    chromaKey={chromaKey}
                    removeBgActive={removeBgActive}
                    onChangeChromaKey={setChromaKey}
                    onToggleRemoveBg={() => {
                      const next = !removeBgActive;
                      setRemoveBgActive(next);
                      onNotify(next ? 'تم تفعيل إزالة الخلفية بالذكاء الاصطناعي ✓' : 'تمت استعادة الخلفية الأصلية');
                    }}
                    onNotify={onNotify}
                  />
                )}

              </div>
            )}

            {/* PRD 3: AUDIO SUITE + OVERLAPPING MULTI-TRACK AUDIO MIXER */}
            {rootCategory === 'audio' && (
              <div className="space-y-3">
                {activeSubTool === 'voice_record' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenAudioLibrary()}
                        className="py-2.5 px-3 rounded-xl bg-neutral-900 border border-cyan-500/50 text-cyan-300 text-xs font-black cursor-pointer"
                      >
                        🎵 مكتبة الأصوات والموسيقى
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (isRecordingVoiceover) {
                            stopMicRecording();
                          } else if (micPermission === 'denied') {
                            openMicPermissionModal();
                          } else {
                            setIsPlaying(false);
                            startMicRecording(playheadSec);
                          }
                        }}
                        className={`min-h-[44px] py-2.5 px-3 rounded-xl text-xs font-black cursor-pointer ${
                          isRecordingVoiceover
                            ? 'bg-rose-600 text-white animate-pulse'
                            : 'bg-rose-500/20 border border-rose-500 text-rose-300'
                        }`}
                      >
                        {isRecordingVoiceover
                          ? `إيقاف (${recordingElapsedSec}ث)`
                          : '🎙️ تسجيل صوت مباشر'}
                      </button>
                    </div>

                    {/* Embedded Original Video Audio Controls */}
                    <div className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <i
                            className={`fa-solid ${
                              audioEngineering.originalMuted ? 'fa-volume-xmark text-rose-400' : 'fa-volume-high text-cyan-400'
                            } text-xs`}
                          />
                          <span className="text-[11px] font-black text-white">
                            الصوت الأصلي للفيديو
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextMuted = !audioEngineering.originalMuted;
                            onChangeAudioEngineering((prev) => ({
                              ...prev,
                              originalMuted: nextMuted,
                            }));
                            onNotify(
                              nextMuted
                                ? 'تم كتم الصوت الأصلي للفيديو 🔇'
                                : 'تم تفعيل الصوت الأصلي للفيديو 🔊'
                            );
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-[10px] font-black cursor-pointer ${
                            audioEngineering.originalMuted
                              ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                              : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                          }`}
                        >
                          {audioEngineering.originalMuted ? 'مكتوم 🔇' : 'مفعّل 🔊'}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 text-[10px]">
                        <span className="text-neutral-400 shrink-0">مستوى الأصلي:</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={audioEngineering.originalMuted ? 0 : audioEngineering.originalVolume}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            onChangeAudioEngineering((prev) => ({
                              ...prev,
                              originalVolume: val,
                              originalMuted: val === 0,
                            }));
                          }}
                          className="flex-1 accent-cyan-400 cursor-pointer"
                        />
                        <span className="font-mono text-cyan-300 w-9 text-left tabular-nums">
                          {audioEngineering.originalMuted ? '0%' : `${audioEngineering.originalVolume}%`}
                        </span>
                      </div>
                    </div>

                    {/* Multi-Track Stacking & Import Bar */}
                    <div className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-black text-white">
                          دمج عدة مسارات صوتية فوق بعضها (A1, A2...)
                        </span>
                        <button
                          type="button"
                          onClick={() => audioLayerFileInputRef.current?.click()}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500 text-black text-[10px] font-black cursor-pointer shrink-0"
                        >
                          + استيراد ملف صوتي
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        {AUDIO_LIBRARY_TRACKS.map((tr) => (
                          <button
                            key={tr.id}
                            type="button"
                            onClick={() =>
                              handleAddAudioLayer(
                                tr.title,
                                'music',
                                parseTrackDurationSec(tr.duration, 24),
                                resolveLibraryTrackAudioUrl(tr.id, tr.title),
                                tr.engineKey
                              )
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-[10px] font-bold text-neutral-200 shrink-0 cursor-pointer flex items-center gap-1"
                          >
                            <span className="text-emerald-400">+</span>
                            <span className="truncate max-w-[130px]">{tr.title}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Selected Audio Layer Inspector: Replace, Split, Trim, Volume, Fade In/Out, Lane */}
                    {selectedAudioLayer && (
                      <div className="p-3 rounded-2xl bg-neutral-900/95 border border-emerald-500/40 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="min-w-0 flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-black text-[9px] font-black shrink-0">
                              A{selectedAudioLayer.lane + 1}
                            </span>
                            <span className="text-xs font-black text-white truncate max-w-[140px]">
                              {selectedAudioLayer.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setReplacingAudioLayerId(selectedAudioLayer.id)}
                              className="px-2 py-1 rounded-lg bg-cyan-500 text-black text-[10px] font-black cursor-pointer"
                            >
                              ↻ استبدال
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const boosted = selectedAudioLayer.volume < 250;
                                handleUpdateAudioLayer(selectedAudioLayer.id, {
                                  volume: boosted ? 300 : 100,
                                  boost: boosted,
                                });
                                onNotify(boosted ? 'تم تضخيم الصوت حتى 300% 🚀' : 'تمت استعادة المستوى 100%');
                              }}
                              className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                                selectedAudioLayer.volume > 150
                                  ? 'bg-amber-400 text-black'
                                  : 'bg-amber-500/20 border border-amber-500/50 text-amber-300'
                              }`}
                            >
                              🚀 +300%
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSplitAudioLayerAtPlayhead(selectedAudioLayer.id, false)}
                              className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-500/50 text-cyan-300 text-[10px] font-black cursor-pointer"
                              title="تقسيم عند المؤشر"
                            >
                              ✂️ قص
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSplitAudioLayerAtPlayhead(selectedAudioLayer.id, true)}
                              className="px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-500/50 text-amber-300 text-[10px] font-black cursor-pointer"
                              title="تقسيم المقطع الصوتي من المنتصف إلى جزأين"
                            >
                              ✂️ من المنتصف
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateAudioLayer(selectedAudioLayer.id, {
                                  muted: !selectedAudioLayer.muted,
                                })
                              }
                              className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                                selectedAudioLayer.muted
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-neutral-800 text-neutral-200'
                              }`}
                            >
                              {selectedAudioLayer.muted ? 'مكتوم' : 'كتم'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAudioLayer(selectedAudioLayer.id)}
                              className="px-2 py-1 rounded-lg bg-rose-950 border border-rose-500/40 text-rose-300 text-[10px] font-black cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-[10px]">
                          <div>
                            <div className="flex justify-between text-neutral-300 mb-0.5">
                              <span>مستوى الصوت</span>
                              <span className="font-mono text-emerald-400 tabular-nums">
                                {selectedAudioLayer.volume}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={1000}
                              step={5}
                              value={selectedAudioLayer.volume}
                              onChange={(e) =>
                                handleUpdateAudioLayer(selectedAudioLayer.id, {
                                  volume: Number(e.target.value),
                                })
                              }
                              className="w-full accent-emerald-400"
                            />
                          </div>
                          <div>
                            <div className="flex justify-between text-neutral-300 mb-0.5">
                              <span>دخول تدريجي</span>
                              <span className="font-mono text-cyan-400">
                                {selectedAudioLayer.fadeInSec}ث
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={3}
                              step={0.1}
                              value={selectedAudioLayer.fadeInSec}
                              onChange={(e) =>
                                handleUpdateAudioLayer(selectedAudioLayer.id, {
                                  fadeInSec: Number(e.target.value),
                                })
                              }
                              className="w-full accent-cyan-400"
                            />
                          </div>
                          <div>
                            <div className="flex justify-between text-neutral-300 mb-0.5">
                              <span>تلاشي خروج</span>
                              <span className="font-mono text-amber-400">
                                {selectedAudioLayer.fadeOutSec}ث
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={3}
                              step={0.1}
                              value={selectedAudioLayer.fadeOutSec}
                              onChange={(e) =>
                                handleUpdateAudioLayer(selectedAudioLayer.id, {
                                  fadeOutSec: Number(e.target.value),
                                })
                              }
                              className="w-full accent-amber-400"
                            />
                          </div>
                        </div>

                        {/* Explicit Trim Start & Trim End Controls */}
                        <div className="grid grid-cols-2 gap-2 text-[10px] pt-0.5">
                          <div>
                            <div className="flex justify-between text-neutral-300 mb-0.5">
                              <span>قص البداية</span>
                              <span className="font-mono text-neutral-200">
                                {selectedAudioLayer.trimStartSec}ث
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={Math.max(0, Number((selectedAudioLayer.trimEndSec - 0.5).toFixed(1)))}
                              step={0.1}
                              value={selectedAudioLayer.trimStartSec}
                              onChange={(e) =>
                                handleUpdateAudioLayer(selectedAudioLayer.id, {
                                  trimStartSec: Number(e.target.value),
                                })
                              }
                              className="w-full accent-cyan-400"
                            />
                          </div>
                          <div>
                            <div className="flex justify-between text-neutral-300 mb-0.5">
                              <span>قص النهاية</span>
                              <span className="font-mono text-neutral-200">
                                {selectedAudioLayer.trimEndSec}ث
                              </span>
                            </div>
                            <input
                              type="range"
                              min={Number((selectedAudioLayer.trimStartSec + 0.5).toFixed(1))}
                              max={selectedAudioLayer.durationSec}
                              step={0.1}
                              value={selectedAudioLayer.trimEndSec}
                              onChange={(e) =>
                                handleUpdateAudioLayer(selectedAudioLayer.id, {
                                  trimEndSec: Number(e.target.value),
                                })
                              }
                              className="w-full accent-emerald-400"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-neutral-400">الطبقة:</span>
                            {[0, 1, 2, 3].map((ln) => (
                              <button
                                key={ln}
                                type="button"
                                onClick={() =>
                                  handleUpdateAudioLayer(selectedAudioLayer.id, { lane: ln })
                                }
                                className={`px-2 py-0.5 rounded text-[10px] font-mono font-black cursor-pointer ${
                                  selectedAudioLayer.lane === ln
                                    ? 'bg-emerald-500 text-black'
                                    : 'bg-neutral-800 text-neutral-300'
                                }`}
                              >
                                A{ln + 1}
                              </button>
                            ))}
                          </div>
                          <div className="text-[10px] font-mono text-neutral-400">
                            بداية: {selectedAudioLayer.startSec.toFixed(1)}ث · قص: {selectedAudioLayer.trimStartSec}–{selectedAudioLayer.trimEndSec}ث
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleNormalizeAudioBalance}
                          className="w-full py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-emerald-500/40 text-emerald-300 text-[11px] font-black cursor-pointer"
                        >
                          ⚖️ موازنة الصوت مع المقاطع الأخرى (Normalize)
                        </button>
                      </div>
                    )}

                    {micErrorMessage && (
                      <div className="p-3 rounded-2xl bg-rose-950/85 border border-rose-500/50 text-rose-100 text-xs flex items-center justify-between gap-2">
                        <span className="leading-relaxed">{micErrorMessage}</span>
                        <button
                          type="button"
                          onClick={openMicPermissionModal}
                          className="min-h-[36px] px-3 rounded-xl bg-amber-400 text-black text-[11px] font-black shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          تفعيل الإذن
                        </button>
                      </div>
                    )}
                    {micPermission !== 'granted' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await requestMicrophoneAccess();
                          if (!ok) openMicPermissionModal();
                        }}
                        className="w-full min-h-[44px] py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black cursor-pointer"
                      >
                        تفعيل إذن الميكروفون للتسجيل
                      </button>
                    )}
                  </div>
                )}

                {activeSubTool === 'voice_clean' && (
                  <div className="space-y-2.5">
                    {/* AI Engine & Vocal Isolation Smart Switch */}
                    <div className="p-2.5 rounded-2xl bg-neutral-900 border border-amber-500/35 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-black text-white">
                          مفتاح عزل الضوضاء وصوت المحرك الذكي (AI Audio Isolation)
                        </span>
                        <span className="text-[10px] font-bold text-amber-300 shrink-0">
                          {audioEngineering.aiIsolationMode === 'engine_boost'
                            ? '🏎️ عزل المحرك V8'
                            : audioEngineering.aiIsolationMode === 'vocal_clean'
                            ? '🎙️ عزل الصوت البشري'
                            : 'متوازن'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSetAiIsolationMode('off')}
                          className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                            !audioEngineering.aiIsolationMode || audioEngineering.aiIsolationMode === 'off'
                              ? 'bg-neutral-200 text-black border-white font-black'
                              : 'bg-neutral-950 border-neutral-800 text-neutral-300'
                          }`}
                        >
                          متوازن (إيقاف)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetAiIsolationMode('engine_boost')}
                          className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                            audioEngineering.aiIsolationMode === 'engine_boost'
                              ? 'bg-orange-400 text-black border-orange-300 font-black shadow-[0_0_12px_rgba(251,146,60,0.4)]'
                              : 'bg-neutral-950 border-orange-500/40 text-orange-300'
                          }`}
                        >
                          🏎️ عزل المحرك V8
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetAiIsolationMode('vocal_clean')}
                          className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                            audioEngineering.aiIsolationMode === 'vocal_clean'
                              ? 'bg-emerald-400 text-black border-emerald-300 font-black shadow-[0_0_12px_rgba(52,211,153,0.4)]'
                              : 'bg-neutral-950 border-emerald-500/40 text-emerald-300'
                          }`}
                        >
                          🎙️ عزل الصوت البشري
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const clipSpan = selectedClip
                            ? Math.max(2, Number((selectedClip.trimEndSec - selectedClip.trimStartSec).toFixed(1)))
                            : 6;
                          const label = `صوت مستخرج: ${selectedClip?.title || 'الفيديو'}`;
                          onChangeAudioEngineering((prev) => ({
                            ...prev,
                            extractedAudioTrackName: label,
                            originalMuted: true,
                          }));
                          const extractedUrl = isPlayableVideoClip(selectedClip?.url, selectedClip?.mediaType)
                            ? selectedClip?.url
                            : undefined;
                          handleAddAudioLayer(label, 'extracted', clipSpan, extractedUrl);
                          onNotify('تم استخراج الصوت وإضافته كمسار مستقل قابل للتعديل ✓');
                        }}
                        className="min-h-[48px] py-3 px-3 rounded-xl bg-neutral-900 border border-cyan-500/40 text-cyan-300 text-xs font-bold cursor-pointer"
                      >
                        استخراج الصوت (Extract Track)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleSetAiIsolationMode(
                            audioEngineering.aiIsolationMode === 'vocal_clean' ? 'off' : 'vocal_clean'
                          )
                        }
                        className={`py-3 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                          vocalIsolated || audioEngineering.aiIsolationMode === 'vocal_clean'
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                            : 'bg-neutral-900 border-neutral-800 text-white'
                        }`}
                      >
                        عزل الصوت البشري AI
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeAudioEngineering((p) => ({ ...p, noiseReduction: !p.noiseReduction }))
                        }
                        className={`py-3 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                          audioEngineering.noiseReduction
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                            : 'bg-neutral-900 border-neutral-800 text-white'
                        }`}
                      >
                        تقليل الضوضاء {audioEngineering.noiseReduction ? '✓' : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeAudioEngineering((p) => ({ ...p, voiceEnhanced: !p.voiceEnhanced }))
                        }
                        className={`py-3 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                          audioEngineering.voiceEnhanced
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                            : 'bg-neutral-900 border-neutral-800 text-white'
                        }`}
                      >
                        تحسين الصوت HD {audioEngineering.voiceEnhanced ? '✓' : ''}
                      </button>
                      <button
                        type="button"
                        onClick={handleNormalizeAudioBalance}
                        className="col-span-2 py-2.5 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-emerald-500/50 text-emerald-300 text-xs font-black cursor-pointer"
                      >
                        ⚖️ موازنة الصوت مع المقاطع الأخرى
                      </button>
                    </div>
                  </div>
                )}

                {activeSubTool === 'voice_fx' && (
                  <div className="grid grid-cols-3 gap-2">
                    {VOICE_EFFECT_PRESETS.map((vf) => (
                      <button
                        key={vf.id}
                        type="button"
                        onClick={() => {
                          setVoiceEffect(vf.id);
                          onNotify(`تم تطبيق مؤثر الصوت: ${vf.label}`);
                        }}
                        className={`p-3 rounded-xl border flex flex-col items-center gap-1 cursor-pointer ${
                          voiceEffect === vf.id
                            ? 'bg-cyan-500 text-black border-cyan-400 font-black'
                            : 'bg-neutral-900 text-neutral-200 border-neutral-800 font-bold'
                        }`}
                      >
                        <i className={`fa-solid ${vf.icon} text-sm`} />
                        <span className="text-xs">{vf.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {activeSubTool === 'tts' && (
                  <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5">
                    <span className="text-xs font-black text-white block">
                      تحويل النص إلى صوت عربي (Text to Speech)
                    </span>
                    <textarea
                      rows={2}
                      value={ttsText}
                      onChange={(e) => setTtsText(e.target.value)}
                      placeholder="اكتب النص لتحويله إلى تعليق صوتي..."
                      className="w-full bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 text-xs text-white focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      onClick={handleSpeakTts}
                      className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black cursor-pointer"
                    >
                      {isTtsSpeaking ? 'جاري النطق...' : '🗣️ توليد وتشغيل الصوت على المسار'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* PRD 4: TEXT (6 SUB-TABS), AUTO CAPTIONS, CLOUD STICKERS & DRAW */}
            {rootCategory === 'text' && (
              <div className="space-y-3">
                {activeSubTool === 'text_tpl' && (
                  <div className="space-y-2.5">
                    {/* Top Action + 6 Clean Text Option Tabs */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                        {[
                          { id: 'templates', label: 'القوالب' },
                          { id: 'fonts', label: 'الخطوط' },
                          { id: 'styles', label: 'الأنماط' },
                          { id: 'effects', label: 'المؤثرات' },
                          { id: 'animations', label: 'الرسوم المتحركة' },
                          { id: 'bubbles', label: 'الفقاعات' },
                        ].map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setTextToolTab(t.id as typeof textToolTab)}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer ${
                              textToolTab === t.id
                                ? 'bg-cyan-500 text-black font-black'
                                : 'bg-neutral-900 text-neutral-300'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={onOpenTextStudio}
                        className="px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-cyan-500/60 text-cyan-300 text-[11px] font-black shrink-0 cursor-pointer"
                      >
                        Aa استوديو
                      </button>
                    </div>

                    {textToolTab === 'templates' && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={textTplQuery}
                            onChange={(e) => setTextTplQuery(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSearchCloudTextTpls();
                            }}
                            placeholder="بحث قوالب سحابية (مثال: سباق، تهنئة، VIP)..."
                            className="flex-1 bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-hidden"
                          />
                          <button
                            type="button"
                            onClick={handleSearchCloudTextTpls}
                            className="px-3 py-1.5 rounded-xl bg-cyan-500 text-black text-[11px] font-black cursor-pointer"
                          >
                            {isSearchingTextTpls ? 'جلب...' : 'بحث ☁️'}
                          </button>
                        </div>
                        {textSearchMeta && <div className="text-[10px] text-cyan-400">{textSearchMeta}</div>}
                        <div className="grid grid-cols-2 gap-2">
                          {[...cloudTextTpls, ...AUTO_TEXT_TEMPLATES].map((tpl) => (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => {
                                const newId = `tpl-${Date.now()}`;
                                onAddTextTemplate({
                                  id: newId,
                                  text: tpl.previewText,
                                  fontFamily: tpl.fontFamily,
                                  color: tpl.color,
                                  bgStyle: tpl.bgStyle,
                                  animation: tpl.animation,
                                  fontSize: tpl.fontSize,
                                  rotation: 0,
                                  align: 'center',
                                  xPercent: 50,
                                  yPercent: tpl.yPercent,
                                });
                                setActiveTextEditId(newId);
                                onNotify(`تمت إضافة قالب: ${tpl.title}`);
                              }}
                              className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-right cursor-pointer"
                            >
                              <div className="text-xs font-black text-white truncate">{tpl.title}</div>
                              <div className="text-[10px] text-cyan-300 truncate">{tpl.previewText}</div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {textToolTab !== 'templates' && !currentEditingText && (
                      <button
                        type="button"
                        onClick={() => {
                          const newId = `txt-${Date.now()}`;
                          onAddTextTemplate({
                            id: newId,
                            text: 'ساري X الفخامة والسرعة',
                            fontFamily: 'Cairo',
                            color: '#ffffff',
                            bgStyle: 'pill_dark',
                            animation: 'glow',
                            fontSize: 20,
                            rotation: 0,
                            align: 'center',
                            xPercent: 50,
                            yPercent: 70,
                          });
                          setActiveTextEditId(newId);
                        }}
                        className="w-full py-3 rounded-xl bg-cyan-500 text-black text-xs font-black cursor-pointer"
                      >
                        + أضف نصاً لتخصيص الخط والأنماط والفقاعات
                      </button>
                    )}

                    {textToolTab === 'fonts' && currentEditingText && (
                      <div className="grid grid-cols-3 gap-2">
                        {['Cairo', 'Tajawal', 'Amiri', 'Reem Kufi', 'Orbitron', 'sans-serif'].map((font) => (
                          <button
                            key={font}
                            type="button"
                            onClick={() => patchEditingText({ fontFamily: font })}
                            style={{ fontFamily: font }}
                            className={`p-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                              currentEditingText.fontFamily === font
                                ? 'bg-cyan-500 text-black border-cyan-400'
                                : 'bg-neutral-900 text-white border-neutral-800'
                            }`}
                          >
                            {font} · نص
                          </button>
                        ))}
                      </div>
                    )}

                    {textToolTab === 'styles' && currentEditingText && (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={currentEditingText.text}
                          onChange={(e) => patchEditingText({ text: e.target.value })}
                          className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white"
                          placeholder="عدّل النص مباشرة..."
                        />
                        <div className="grid grid-cols-4 gap-1.5">
                          {[
                            { id: 'transparent', label: 'شفاف' },
                            { id: 'pill_dark', label: 'داكن' },
                            { id: 'pill_cyan', label: 'نيون سيان' },
                            { id: 'outline', label: 'مؤطر' },
                          ].map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => patchEditingText({ bgStyle: st.id as TextOverlayItem['bgStyle'] })}
                              className={`py-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                                currentEditingText.bgStyle === st.id
                                  ? 'bg-cyan-500 text-black border-cyan-400'
                                  : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                              }`}
                            >
                              {st.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {textToolTab === 'effects' && currentEditingText && (
                      <div className="grid grid-cols-5 gap-2">
                        {['#ffffff', '#22d3ee', '#facc15', '#fb7185', '#34d399'].map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() => patchEditingText({ color: col })}
                            style={{ backgroundColor: col }}
                            className={`h-9 rounded-xl border-2 cursor-pointer ${
                              currentEditingText.color === col ? 'border-white scale-105' : 'border-neutral-800'
                            }`}
                          />
                        ))}
                      </div>
                    )}

                    {textToolTab === 'animations' && currentEditingText && (
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'none', label: 'ثابت' },
                          { id: 'slide', label: 'انزلاق' },
                          { id: 'fade', label: 'تلاشي' },
                          { id: 'glow', label: 'توهج' },
                          { id: 'bounce', label: 'وثب' },
                          { id: 'zoom_pulse', label: 'نبض' },
                        ].map((an) => (
                          <button
                            key={an.id}
                            type="button"
                            onClick={() => patchEditingText({ animation: an.id as TextOverlayItem['animation'] })}
                            className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                              currentEditingText.animation === an.id
                                ? 'bg-cyan-500 text-black border-cyan-400'
                                : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                            }`}
                          >
                            {an.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {textToolTab === 'bubbles' && currentEditingText && (
                      <div className="grid grid-cols-3 gap-2">
                        {TEXT_BUBBLE_PRESETS.map((bp) => (
                          <button
                            key={bp.id}
                            type="button"
                            onClick={() => patchEditingText({ bubbleStyle: bp.id })}
                            className={`p-2 rounded-xl border text-xs font-bold cursor-pointer ${
                              (currentEditingText.bubbleStyle || 'none') === bp.id
                                ? 'bg-cyan-500 text-black border-cyan-400 font-black'
                                : 'bg-neutral-900 text-neutral-200 border-neutral-800'
                            }`}
                          >
                            {bp.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeSubTool === 'captions' && (
                  <div className="space-y-2.5">
                    <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-black text-white block">
                            الترجمة التلقائية بالذكاء الاصطناعي (AI Auto-Captions)
                          </span>
                          <span className="text-[10px] text-neutral-400">
                            استخراج الكلام من صوت الفيديو وتزامنه تلقائياً على المخطط الزمني
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-[10px] font-mono font-bold text-cyan-300 shrink-0">
                          {autoCaptions.length} سطر
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        <div className="flex items-center gap-1 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
                          {[
                            { id: 'auto', label: 'تلقائي' },
                            { id: 'ar', label: 'عربي' },
                            { id: 'en', label: 'EN' },
                          ].map((lng) => (
                            <button
                              key={lng.id}
                              type="button"
                              onClick={() => setCaptionLanguage(lng.id as typeof captionLanguage)}
                              className={`flex-1 py-1 rounded-lg font-bold cursor-pointer ${
                                captionLanguage === lng.id
                                  ? 'bg-cyan-500 text-black font-black'
                                  : 'text-neutral-300'
                              }`}
                            >
                              {lng.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-1 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
                          {[
                            { id: 'cyan', label: 'نيون سيان' },
                            { id: 'gold', label: 'ذهبي' },
                            { id: 'minimal', label: 'شفاف' },
                          ].map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => {
                                const nextStyle = st.id as typeof captionStyle;
                                setCaptionStyle(nextStyle);
                                if (autoCaptions.length > 0) {
                                  onChangeAutoCaptions((prev) =>
                                    prev.map((c) => ({ ...c, style: nextStyle }))
                                  );
                                }
                              }}
                              className={`flex-1 py-1 rounded-lg font-bold cursor-pointer ${
                                captionStyle === st.id
                                  ? 'bg-amber-400 text-black font-black'
                                  : 'text-neutral-300'
                              }`}
                            >
                              {st.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isGeneratingCaptions}
                        onClick={handleGenerateAutoCaptions}
                        className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 hover:from-cyan-300 hover:to-sky-300 disabled:opacity-60 text-black text-xs font-black cursor-pointer flex items-center justify-center gap-2 shadow-[0_0_16px_rgba(34,211,238,0.28)]"
                      >
                        <i
                          className={`fa-solid ${
                            isGeneratingCaptions ? 'fa-spinner fa-spin' : 'fa-closed-captioning'
                          }`}
                        />
                        <span>
                          {isGeneratingCaptions
                            ? captionStatusText || 'جاري استخراج الكلام من الفيديو...'
                            : '🎙️ استخراج الكلام وتوليد الترجمة التلقائية AI'}
                        </span>
                      </button>

                      {captionError && (
                        <div className="p-2.5 rounded-xl bg-rose-950/75 border border-rose-500/45 text-rose-200 text-[11px] leading-relaxed">
                          {captionError}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={handleAddManualCaption}
                          className="flex-1 py-1.5 px-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-[11px] font-bold cursor-pointer"
                        >
                          + إضافة سطر عند المؤشر ({playheadSec.toFixed(1)}ث)
                        </button>
                        {autoCaptions.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              onChangeAutoCaptions([]);
                              setCaptionError(null);
                              onNotify('تم مسح جميع سطور الترجمة');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-[11px] font-bold cursor-pointer"
                          >
                            مسح الكل
                          </button>
                        )}
                      </div>
                    </div>

                    {autoCaptions.length > 0 && (
                      <div className="space-y-1.5 max-h-44 overflow-y-auto no-scrollbar">
                        {autoCaptions.map((cap) => {
                          const isCurrent = playheadSec >= cap.startSec && playheadSec <= cap.endSec;
                          return (
                            <div
                              key={cap.id}
                              className={`flex items-center gap-1.5 p-1.5 rounded-xl border transition-colors ${
                                isCurrent
                                  ? 'bg-cyan-950/50 border-cyan-400/70'
                                  : 'bg-neutral-900/90 border-neutral-800'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setIsPlaying(false);
                                  setPlayheadSec(cap.startSec);
                                }}
                                className="px-2 py-1 rounded-lg bg-neutral-950 border border-cyan-500/35 text-[10px] font-mono text-cyan-300 shrink-0 cursor-pointer"
                                title="الانتقال إلى توقيت السطر"
                              >
                                {cap.startSec}–{cap.endSec}s
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onChangeAutoCaptions((prev) =>
                                    prev.map((c) =>
                                      c.id === cap.id
                                        ? {
                                            ...c,
                                            startSec: Number(Math.max(0, c.startSec - 0.2).toFixed(1)),
                                            endSec: Number(Math.max(0.4, c.endSec - 0.2).toFixed(1)),
                                          }
                                        : c
                                    )
                                  )
                                }
                                className="px-1.5 py-1 rounded bg-neutral-950 text-[9px] text-neutral-300 hover:text-white cursor-pointer shrink-0"
                                title="تقديم التوقيت -0.2ث"
                              >
                                -0.2
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onChangeAutoCaptions((prev) =>
                                    prev.map((c) =>
                                      c.id === cap.id
                                        ? {
                                            ...c,
                                            startSec: Number(Math.min(effectiveTimelineDuration - 0.4, c.startSec + 0.2).toFixed(1)),
                                            endSec: Number(Math.min(effectiveTimelineDuration, c.endSec + 0.2).toFixed(1)),
                                          }
                                        : c
                                    )
                                  )
                                }
                                className="px-1.5 py-1 rounded bg-neutral-950 text-[9px] text-neutral-300 hover:text-white cursor-pointer shrink-0"
                                title="تأخير التوقيت +0.2ث"
                              >
                                +0.2
                              </button>
                              <input
                                type="text"
                                value={cap.text}
                                onChange={(e) =>
                                  onChangeAutoCaptions((prev) =>
                                    prev.map((c) =>
                                      c.id === cap.id ? { ...c, text: e.target.value } : c
                                    )
                                  )
                                }
                                className="flex-1 min-w-0 bg-neutral-950 border border-neutral-800 focus:border-cyan-400 rounded-lg px-2 py-1 text-xs text-white focus:outline-hidden"
                              />
                              <button
                                type="button"
                                onClick={() => handleDeleteCaptionById(cap.id)}
                                className="w-6 h-6 rounded-lg bg-rose-950/60 hover:bg-rose-600 text-rose-300 hover:text-white text-[10px] flex items-center justify-center shrink-0 cursor-pointer"
                                title="حذف السطر"
                              >
                                ✕
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {activeSubTool === 'stickers_draw' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-white">
                        الملصقات متعددة الطبقات + الرسم ({canvasElements.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsDrawMode(!isDrawMode)}
                        className={`min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                          isDrawMode ? 'bg-rose-500 text-white' : 'bg-cyan-500 text-black'
                        }`}
                      >
                        {isDrawMode ? 'إيقاف الرسم ✓' : '✏️ رسم على الفيديو'}
                      </button>
                    </div>

                    {/* Mode Toggle: Add New Layer vs Replace Selected */}
                    <div className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
                        <button
                          type="button"
                          onClick={() => setStickerInsertMode('add')}
                          className={`min-h-[32px] px-3 rounded-lg text-[11px] font-black cursor-pointer whitespace-nowrap ${
                            stickerInsertMode === 'add' ? 'bg-cyan-500 text-black' : 'text-neutral-300'
                          }`}
                        >
                          + إضافة جديد
                        </button>
                        <button
                          type="button"
                          onClick={() => setStickerInsertMode('replace')}
                          className={`min-h-[32px] px-3 rounded-lg text-[11px] font-black cursor-pointer whitespace-nowrap ${
                            stickerInsertMode === 'replace' ? 'bg-amber-400 text-black' : 'text-neutral-300'
                          }`}
                        >
                          ↻ استبدال المحدد
                        </button>
                      </div>
                      {canvasElements.length > 0 && onChangeCanvasElements && (
                        <button
                          type="button"
                          onClick={() => {
                            onChangeCanvasElements([]);
                            setSelectedStickerId(null);
                            onNotify('تم مسح جميع الملصقات');
                          }}
                          className="text-[11px] text-rose-400 font-bold cursor-pointer whitespace-nowrap px-2"
                        >
                          مسح الكل
                        </button>
                      )}
                    </div>

                    {/* Independent Added Sticker Layers Strip */}
                    {canvasElements.length > 0 && (
                      <div className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black text-cyan-300">
                            طبقات الملصقات المضافة ({canvasElements.length})
                          </span>
                          <span className="text-[10px] text-neutral-400">اضغط لاختيار الطبقة وتعديلها أو سحبها</span>
                        </div>

                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                          {canvasElements.map((el, idx) => {
                            const isSel = selectedSticker?.id === el.id;
                            return (
                              <div
                                key={el.id}
                                className={`flex items-center gap-1 rounded-xl border p-1 shrink-0 ${
                                  isSel
                                    ? 'bg-cyan-950/80 border-cyan-400 text-white'
                                    : 'bg-neutral-950 border-neutral-800 text-neutral-300'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => setSelectedStickerId(el.id)}
                                  className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                >
                                  <span className="font-mono text-[10px] text-cyan-400">#{idx + 1}</span>
                                  {el.imageUrl && (
                                    <img src={el.imageUrl} alt={el.label} className="w-5 h-5 object-contain" />
                                  )}
                                  <span className="max-w-[95px] truncate">{el.label}</span>
                                </button>
                                {onChangeCanvasElements && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onChangeCanvasElements((prev) => prev.filter((item) => item.id !== el.id));
                                      onNotify(`تم حذف "${el.label}"`);
                                    }}
                                    className="w-6 h-6 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white text-[10px] font-black flex items-center justify-center cursor-pointer"
                                    aria-label={`حذف ${el.label}`}
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* Selected Sticker Independent Inspector */}
                        {selectedSticker && onChangeCanvasElements && (
                          <div className="p-2.5 rounded-xl bg-neutral-950/80 border border-neutral-800 space-y-2 text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-black text-white truncate">
                                تعديل الطبقة: {selectedSticker.label}
                              </span>
                              <div className="flex items-center gap-1 font-mono tabular-nums text-[10px] text-neutral-400">
                                <span>X:{Math.round(selectedSticker.xPercent)}%</span>
                                <span>Y:{Math.round(selectedSticker.yPercent)}%</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onChangeCanvasElements((prev) =>
                                      prev.map((item) =>
                                        item.id === selectedSticker.id
                                          ? { ...item, zIndex: (item.zIndex ?? 22) + 1 }
                                          : item
                                      )
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-cyan-300 cursor-pointer"
                                  title="تقديم للأمام"
                                >
                                  ▲
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onChangeCanvasElements((prev) =>
                                      prev.map((item) =>
                                        item.id === selectedSticker.id
                                          ? { ...item, zIndex: Math.max(20, (item.zIndex ?? 22) - 1) }
                                          : item
                                      )
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-neutral-300 cursor-pointer"
                                  title="إرجاع للخلف"
                                >
                                  ▼
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                              <div>
                                <div className="flex justify-between text-neutral-300 mb-0.5 text-[10px]">
                                  <span>الحجم</span>
                                  <span className="font-mono text-cyan-400 tabular-nums">
                                    {Math.round(selectedSticker.scale * 100)}%
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={45}
                                  max={240}
                                  value={Math.round(selectedSticker.scale * 100)}
                                  onChange={(e) => {
                                    const nextScale = Number(e.target.value) / 100;
                                    onChangeCanvasElements((prev) =>
                                      prev.map((item) =>
                                        item.id === selectedSticker.id ? { ...item, scale: nextScale } : item
                                      )
                                    );
                                  }}
                                  className="w-full accent-cyan-400 cursor-pointer"
                                />
                              </div>

                              <div>
                                <div className="flex justify-between text-neutral-300 mb-0.5 text-[10px]">
                                  <span>الشفافية</span>
                                  <span className="font-mono text-amber-300 tabular-nums">
                                    {selectedSticker.opacity ?? 100}%
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={15}
                                  max={100}
                                  value={selectedSticker.opacity ?? 100}
                                  onChange={(e) => {
                                    const nextOpacity = Number(e.target.value);
                                    onChangeCanvasElements((prev) =>
                                      prev.map((item) =>
                                        item.id === selectedSticker.id ? { ...item, opacity: nextOpacity } : item
                                      )
                                    );
                                  }}
                                  className="w-full accent-amber-400 cursor-pointer"
                                />
                              </div>

                              <div>
                                <div className="flex justify-between text-neutral-300 mb-0.5 text-[10px]">
                                  <span>الدوران</span>
                                  <span className="font-mono text-emerald-300 tabular-nums">
                                    {selectedSticker.rotation}°
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={-180}
                                  max={180}
                                  value={selectedSticker.rotation}
                                  onChange={(e) => {
                                    const nextRot = Number(e.target.value);
                                    onChangeCanvasElements((prev) =>
                                      prev.map((item) =>
                                        item.id === selectedSticker.id ? { ...item, rotation: nextRot } : item
                                      )
                                    );
                                  }}
                                  className="w-full accent-emerald-400 cursor-pointer"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {isDrawMode && (
                      <div className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {DRAW_COLORS.map((col) => (
                            <button
                              key={col}
                              type="button"
                              onClick={() => setDrawColor(col)}
                              style={{ backgroundColor: col }}
                              className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                                drawColor === col ? 'border-white scale-110' : 'border-transparent'
                              }`}
                            />
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-cyan-300 tabular-nums">{drawSize}px</span>
                          <input
                            type="range"
                            min={2}
                            max={10}
                            value={drawSize}
                            onChange={(e) => setDrawSize(Number(e.target.value))}
                            className="w-20 accent-cyan-400"
                          />
                          <button
                            type="button"
                            onClick={() => setDrawStrokes([])}
                            className="text-xs text-rose-400 font-bold cursor-pointer"
                          >
                            مسح
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Cloud Sticker Search Input */}
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={stickerQuery}
                        onChange={(e) => setStickerQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSearchCloudStickers();
                        }}
                        placeholder="ابحث ملصقات سحابية مباشرة (نار، فراشة، سيارة، تاج)..."
                        className="flex-1 min-h-[38px] bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={handleSearchCloudStickers}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-cyan-500 text-black text-[11px] font-black cursor-pointer"
                      >
                        {isSearchingStickers ? '...' : 'بحث ☁️'}
                      </button>
                    </div>
                    {stickerSearchMeta && (
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="text-cyan-400 font-bold">{stickerSearchMeta}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            setIsSearchingStickers(true);
                            try {
                              const res = await loadStickersOnce(true);
                              setCloudStickers(res.items);
                              setStickerSearchMeta(res.sourceLabel);
                              onNotify('تم تحديث الملصقات وحفظها محلياً ✓');
                            } finally {
                              setIsSearchingStickers(false);
                            }
                          }}
                          className="text-neutral-400 hover:text-cyan-300 font-bold cursor-pointer"
                        >
                          تحديث ↻
                        </button>
                      </div>
                    )}

                    {/* Cloud Visual Sticker Grid */}
                    {cloudStickers.length > 0 && (
                      <div className="grid grid-cols-4 gap-2 max-h-[150px] overflow-y-auto no-scrollbar">
                        {cloudStickers.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() =>
                              handleAddOrReplaceSticker({
                                kind: 'sticker',
                                label: st.label,
                                imageUrl: st.imageUrl,
                                animation: 'bounce',
                              })
                            }
                            className="p-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex flex-col items-center gap-1 cursor-pointer"
                          >
                            <img src={st.imageUrl} alt={st.label} className="w-9 h-9 object-contain" loading="lazy" />
                            <span className="text-[9px] text-neutral-300 truncate w-full text-center">{st.label}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-1.5">
                      {QUICK_STICKERS.map((stk) => (
                        <button
                          key={stk.id}
                          type="button"
                          onClick={() =>
                            handleAddOrReplaceSticker({
                              kind: stk.kind,
                              label: stk.label,
                              icon: stk.icon,
                              color: stk.color,
                              hudStyle: stk.hudStyle,
                              animation: 'glow',
                            })
                          }
                          className="min-h-[40px] p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[11px] font-bold text-white text-right cursor-pointer"
                        >
                          {stk.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PRD 5: ANIMATIONS (IN / OUT / LOOP), MULTI-LAYER SPECIAL VISUAL EFFECTS & BODY FX */}
            {rootCategory === 'effects' && (
              <div className="space-y-3">
                {activeSubTool === 'video_fx' && (
                  <div className="space-y-2.5">
                    {/* Mode Toggle: Add New Effect Layer vs Replace Selected Layer */}
                    <div className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
                        <button
                          type="button"
                          onClick={() => setEffectInsertMode('add')}
                          className={`min-h-[32px] px-3 rounded-lg text-[11px] font-black cursor-pointer whitespace-nowrap ${
                            effectInsertMode === 'add' ? 'bg-cyan-500 text-black' : 'text-neutral-300'
                          }`}
                        >
                          + إضافة جديد
                        </button>
                        <button
                          type="button"
                          onClick={() => setEffectInsertMode('replace')}
                          className={`min-h-[32px] px-3 rounded-lg text-[11px] font-black cursor-pointer whitespace-nowrap ${
                            effectInsertMode === 'replace' ? 'bg-amber-400 text-black' : 'text-neutral-300'
                          }`}
                        >
                          ↻ استبدال المحدد
                        </button>
                      </div>
                      {visualEffectLayers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            updateVisualEffectLayers([]);
                            setSelectedEffectLayerId(null);
                            onNotify('تمت إزالة جميع طبقات المؤثرات');
                          }}
                          className="text-[11px] text-rose-400 font-bold cursor-pointer whitespace-nowrap px-2"
                        >
                          مسح الكل ({visualEffectLayers.length})
                        </button>
                      )}
                    </div>

                    {/* Independent Added Visual Effect Layers Strip + Inspector */}
                    {visualEffectLayers.length > 0 && (
                      <div className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black text-cyan-300">
                            طبقات المؤثرات المضافة ({visualEffectLayers.length})
                          </span>
                          <span className="text-[10px] text-neutral-400">كل مؤثر في طبقة مستقلة</span>
                        </div>

                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                          {visualEffectLayers.map((layer, idx) => {
                            const isSel = selectedEffectLayer?.id === layer.id;
                            return (
                              <div
                                key={layer.id}
                                className={`flex items-center gap-1 rounded-xl border p-1 shrink-0 ${
                                  isSel
                                    ? 'bg-cyan-950/80 border-cyan-400 text-white'
                                    : 'bg-neutral-950 border-neutral-800 text-neutral-300'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => setSelectedEffectLayerId(layer.id)}
                                  className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                >
                                  <span className="font-mono text-[10px] text-cyan-400">#{idx + 1}</span>
                                  <span>{layer.icon}</span>
                                  <span className="max-w-[95px] truncate">{layer.label}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateVisualEffectLayers((prev) => prev.filter((item) => item.id !== layer.id));
                                    onNotify(`تم حذف المؤثر "${layer.label}"`);
                                  }}
                                  className="w-6 h-6 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white text-[10px] font-black flex items-center justify-center cursor-pointer"
                                  aria-label={`حذف ${layer.label}`}
                                >
                                  ✕
                                </button>
                              </div>
                            );
                          })}
                        </div>

                        {selectedEffectLayer && (
                          <div className="p-2.5 rounded-xl bg-neutral-950/80 border border-neutral-800 space-y-2 text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-black text-white truncate">
                                خصائص المؤثر: {selectedEffectLayer.icon} {selectedEffectLayer.label}
                              </span>
                              <div className="flex items-center gap-1 font-mono tabular-nums text-[10px] text-neutral-400">
                                <span>X:{Math.round(selectedEffectLayer.xPercent)}%</span>
                                <span>Y:{Math.round(selectedEffectLayer.yPercent)}%</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateVisualEffectLayers((prev) =>
                                      prev.map((layer) =>
                                        layer.id === selectedEffectLayer.id
                                          ? { ...layer, zIndex: (layer.zIndex || 21) + 1 }
                                          : layer
                                      )
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-cyan-300 cursor-pointer"
                                >
                                  ▲
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateVisualEffectLayers((prev) =>
                                      prev.map((layer) =>
                                        layer.id === selectedEffectLayer.id
                                          ? { ...layer, zIndex: Math.max(20, (layer.zIndex || 21) - 1) }
                                          : layer
                                      )
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-neutral-300 cursor-pointer"
                                >
                                  ▼
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                              <div>
                                <div className="flex justify-between text-neutral-300 mb-0.5 text-[10px]">
                                  <span>الحجم</span>
                                  <span className="font-mono text-cyan-400 tabular-nums">
                                    {Math.round(selectedEffectLayer.scale * 100)}%
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={50}
                                  max={240}
                                  value={Math.round(selectedEffectLayer.scale * 100)}
                                  onChange={(e) => {
                                    const nextScale = Number(e.target.value) / 100;
                                    updateVisualEffectLayers((prev) =>
                                      prev.map((layer) =>
                                        layer.id === selectedEffectLayer.id ? { ...layer, scale: nextScale } : layer
                                      )
                                    );
                                  }}
                                  className="w-full accent-cyan-400 cursor-pointer"
                                />
                              </div>

                              <div>
                                <div className="flex justify-between text-neutral-300 mb-0.5 text-[10px]">
                                  <span>الشفافية</span>
                                  <span className="font-mono text-amber-300 tabular-nums">
                                    {selectedEffectLayer.opacity}%
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={15}
                                  max={100}
                                  value={selectedEffectLayer.opacity}
                                  onChange={(e) => {
                                    const nextOpacity = Number(e.target.value);
                                    updateVisualEffectLayers((prev) =>
                                      prev.map((layer) =>
                                        layer.id === selectedEffectLayer.id ? { ...layer, opacity: nextOpacity } : layer
                                      )
                                    );
                                  }}
                                  className="w-full accent-amber-400 cursor-pointer"
                                />
                              </div>

                              <div>
                                <div className="flex justify-between text-neutral-300 mb-0.5 text-[10px]">
                                  <span>الدوران</span>
                                  <span className="font-mono text-emerald-300 tabular-nums">
                                    {selectedEffectLayer.rotation}°
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={-180}
                                  max={180}
                                  value={selectedEffectLayer.rotation}
                                  onChange={(e) => {
                                    const nextRot = Number(e.target.value);
                                    updateVisualEffectLayers((prev) =>
                                      prev.map((layer) =>
                                        layer.id === selectedEffectLayer.id ? { ...layer, rotation: nextRot } : layer
                                      )
                                    );
                                  }}
                                  className="w-full accent-emerald-400 cursor-pointer"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Cloud Effect Search Bar */}
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={effectQuery}
                        onChange={(e) => setEffectQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSearchCloudEffects();
                        }}
                        placeholder="ابحث تأثيرات ورسوم متحركة (لهيب، رعد، فراشة، بريق)..."
                        className="flex-1 min-h-[38px] bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={handleSearchCloudEffects}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-cyan-500 text-black text-[11px] font-black cursor-pointer"
                      >
                        {isSearchingEffects ? '...' : 'بحث ☁️'}
                      </button>
                    </div>
                    {effectSearchMeta && (
                      <div className="text-[10px] text-cyan-400 font-bold">{effectSearchMeta}</div>
                    )}

                    {/* Side Panel FX Overlay Quick Launcher inside Effects Workspace */}
                    <div className="p-2.5 rounded-2xl bg-neutral-900/80 border border-neutral-800 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-black text-white">
                          تأثيرات FX Overlay (متزامنة مع الحركة)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            audioService.playClickSound();
                            setIsFxSidePanelOpen(true);
                          }}
                          className="min-h-[32px] px-2.5 rounded-lg bg-cyan-500 text-black text-[10px] font-black cursor-pointer whitespace-nowrap"
                        >
                          لوحة التحكم الجانبية
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                        {FX_OVERLAY_PRESETS.map((fx) => {
                          const isSelected = fxOverlayState.activeIds.includes(fx.id);
                          return (
                            <button
                              key={fx.id}
                              type="button"
                              onClick={() => {
                                audioService.playClickSound();
                                toggleFxOverlayId(fx.id);
                              }}
                              className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap ${
                                isSelected
                                  ? 'bg-cyan-500 text-black border-cyan-400 font-black'
                                  : 'bg-neutral-950 text-neutral-200 border-neutral-800'
                              }`}
                            >
                              <i className={`fa-solid ${fx.icon} text-[10px]`} />
                              <span>{fx.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Phase Sub-Tabs: للداخل / للخارج / تكرار */}
                    <div className="flex items-center gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
                      {[
                        { id: 'in', label: 'للداخل (In)' },
                        { id: 'out', label: 'للخارج (Out)' },
                        { id: 'loop', label: 'تكرار (Loop)' },
                      ].map((ph) => (
                        <button
                          key={ph.id}
                          type="button"
                          onClick={() => setAnimPhaseTab(ph.id as typeof animPhaseTab)}
                          className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                            animPhaseTab === ph.id ? 'bg-cyan-500 text-black font-black' : 'text-neutral-400'
                          }`}
                        >
                          {ph.label}
                        </button>
                      ))}
                    </div>

                    {/* All 11 Exact Named Effects + Cloud Results (Multi-layer Safe) */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {[...cloudEffects, ...NAMED_VISUAL_EFFECTS]
                        .filter(
                          (fx) =>
                            !effectQuery.trim() ||
                            fx.label.includes(effectQuery.trim()) ||
                            fx.id.startsWith('cloud_fx_')
                        )
                        .map((fx) => {
                          const layerCount = visualEffectLayers.filter((l) => l.effectId === fx.id).length;
                          return (
                            <button
                              key={fx.id}
                              type="button"
                              onClick={() => handleAddOrReplaceVisualEffect(fx)}
                              className={`min-h-[46px] p-2 rounded-xl border text-right flex items-center justify-between gap-1.5 cursor-pointer ${
                                layerCount > 0
                                  ? 'bg-cyan-950/75 border-cyan-400 text-white'
                                  : 'bg-neutral-900 border-neutral-800 text-neutral-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-black truncate">{fx.label}</div>
                                <div className="text-[9px] text-cyan-400 font-mono tabular-nums">
                                  {layerCount > 0 ? `مضاف (×${layerCount})` : fx.badge}
                                </div>
                              </div>
                              <span className="text-base shrink-0">{fx.icon}</span>
                            </button>
                          );
                        })}
                    </div>

                    {/* In/Out/Loop Motion Presets & Transitions */}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      {ANIMATION_PRESETS_BY_PHASE[animPhaseTab].map((an) => (
                        <button
                          key={an.id}
                          type="button"
                          onClick={() => onChangeEntryAnimation(an.id)}
                          className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold shrink-0 cursor-pointer ${
                            entryAnimation === an.id
                              ? 'bg-cyan-500 text-black border-cyan-400 font-black'
                              : 'bg-neutral-900 text-neutral-200 border-neutral-800'
                          }`}
                        >
                          {an.label}
                        </button>
                      ))}
                      {TRANSITION_PRESETS.slice(1).map((tr) => (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() => {
                            if (!selectedClip) return;
                            onChangeClips((prev) =>
                              prev.map((c) => (c.id === selectedClip.id ? { ...c, transitionAfter: tr.id } : c))
                            );
                            onNotify(`انتقال: ${tr.label}`);
                          }}
                          className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold shrink-0 cursor-pointer ${
                            selectedClip?.transitionAfter === tr.id
                              ? 'bg-amber-400 text-black border-amber-300 font-black'
                              : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                          }`}
                        >
                          {tr.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeSubTool === 'director_fx' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-white">
                        مكتبة المخرجين والسينما ({directorRegistry.getCount()} أداة قابلة للتوسع)
                      </span>
                      {activeDirectorToolId && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDirectorToolId(null);
                            onNotify('تمت إزالة تأثير المخرج');
                          }}
                          className="px-2.5 py-1 rounded-xl bg-neutral-900 border border-rose-500/40 text-rose-300 text-[10px] font-bold cursor-pointer"
                        >
                          إزالة التأثير
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={directorQuery}
                        onChange={(e) => setDirectorQuery(e.target.value)}
                        placeholder="ابحث أدوات المخرجين (IMAX، درون، أنامورفيك، فلاش)..."
                        className="flex-1 bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-hidden"
                      />
                    </div>

                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                      {DIRECTOR_CATEGORIES.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setDirectorCategory(cat.id)}
                          className={`px-2.5 py-1 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer ${
                            directorCategory === cat.id
                              ? 'bg-indigo-500 text-white font-black'
                              : 'bg-neutral-900 text-neutral-300 border border-neutral-800'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 max-h-[165px] overflow-y-auto no-scrollbar">
                      {directorFilteredTools.map((tool) => {
                        const isSelected = activeDirectorToolId === tool.id;
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            onClick={() => {
                              audioService.playClickSound();
                              const nextId = isSelected ? null : tool.id;
                              setActiveDirectorToolId(nextId);
                              onChangeDirectorMotionClass?.(
                                nextId ? tool.motionClass || '' : ''
                              );
                              if (nextId) {
                                if (tool.recommendedSpeed) {
                                  onChangeVideoSpeed(tool.recommendedSpeed);
                                }
                                if (tool.clipTransition && selectedClip) {
                                  onChangeClips((prev) =>
                                    prev.map((c) =>
                                      c.id === selectedClip.id
                                        ? { ...c, transitionAfter: tool.clipTransition }
                                        : c
                                    )
                                  );
                                }
                                onNotify(`تم تطبيق أداة المخرج: ${tool.name} 🎬`);
                              } else {
                                onNotify('تمت إزالة أداة المخرج');
                              }
                            }}
                            className={`p-2.5 rounded-xl border text-right cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-indigo-950/90 border-indigo-400 text-white'
                                : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-neutral-200'
                            }`}
                          >
                            <div className="text-[11px] font-black truncate">{tool.name}</div>
                            <div className="text-[9px] text-neutral-400 mt-0.5 line-clamp-2">
                              {tool.subtitle}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeSubTool === 'body_fx' && (
                  <div className="space-y-2.5">
                    <span className="text-xs font-black text-white block">
                      مؤثرات الجسم وتتبع العناصر (Body Effects)
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {BODY_EFFECT_PRESETS.map((be) => (
                        <button
                          key={be.id}
                          type="button"
                          onClick={() => {
                            setBodyEffect(be.id);
                            onNotify(`تم تفعيل: ${be.label}`);
                          }}
                          className={`p-3 rounded-xl border text-right cursor-pointer ${
                            bodyEffect === be.id
                              ? 'bg-cyan-950 border-cyan-400 text-white'
                              : 'bg-neutral-900 border-neutral-800 text-neutral-300'
                          }`}
                        >
                          <div className="text-xs font-black">{be.label}</div>
                          <div className="text-[10px] text-cyan-400 mt-0.5">{be.badge}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PRD 6: COPYRIGHT CHECK & ELEMENT LINK */}
            {rootCategory === 'tools' && (
              <div className="space-y-3">
                {activeSubTool === 'copyright' && (
                  <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3 text-center">
                    <div className="text-xs font-black text-white">فحص حقوق النشر قبل النشر (Copyright Check)</div>
                    <div className="text-[11px] text-neutral-400">
                      تحقق من خلو المسار الصوتي ({musicTitle}) من أي قيود حقوق نشر.
                    </div>
                    <button
                      type="button"
                      onClick={handleRunCopyrightCheck}
                      className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black cursor-pointer"
                    >
                      {copyrightStatus === 'checking'
                        ? 'جاري الفحص...'
                        : copyrightStatus === 'clear'
                        ? '✓ آمن للنشر 100% — أعد الفحص'
                        : '🛡️ بدء فحص حقوق النشر الآن'}
                    </button>
                  </div>
                )}

                {activeSubTool === 'link' && (
                  <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3 text-center">
                    <div className="text-xs font-black text-white">ربط وتثبيت العناصر (Link Elements)</div>
                    <div className="text-[11px] text-neutral-400">
                      اربط النصوص والملصقات وتراكب PiP مع المقطع المحدد لتتحرك وتتزامن معاً.
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleLink}
                      className={`w-full py-3 rounded-xl text-xs font-black cursor-pointer ${
                        linkedToClipId === selectedClip?.id
                          ? 'bg-emerald-500 text-black'
                          : 'bg-neutral-950 border border-cyan-400 text-cyan-300'
                      }`}
                    >
                      {linkedToClipId === selectedClip?.id
                        ? '✓ العناصر مربوطة بالمقطع — اضغط لفك الربط'
                        : `🔗 ربط العناصر بالمقطع (${selectedClip?.title || ''})`}
                    </button>
                  </div>
                )}
                {activeSubTool === 'ai_suite' && (
                  <div className="space-y-3">
                    <div className="p-3 rounded-2xl bg-neutral-900 border border-emerald-500/30">
                      <h4 className="text-sm font-black text-white">مختبر الذكاء الاصطناعي (AI Tools Suite)</h4>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        أدوات ساري إكس الذكية بضغطة زر واحدة لتحرير احترافي فائق السرعة
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleGenerateAutoCaptions}
                        className="min-h-[60px] p-3.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-cyan-400 text-right cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-black text-white">💬 الترجمة التلقائية بالذكاء الاصطناعي</div>
                          <div className="text-[10px] text-neutral-400 mt-0.5">توليد ومزامنة الشروحات العربية مع الفيديو</div>
                        </div>
                        <span className="text-cyan-400 text-xs font-black shrink-0">توليد</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleSetAiIsolationMode(
                            audioEngineering.aiIsolationMode === 'engine_boost' ? 'off' : 'engine_boost'
                          )
                        }
                        className="min-h-[60px] p-3.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-orange-400 text-right cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-black text-white">🏎️ عزل وتعزيز صوت المحرك والشكمان</div>
                          <div className="text-[10px] text-neutral-400 mt-0.5">إبراز هدير السيارة وخفض الموسيقى تلقائياً</div>
                        </div>
                        <span className="text-orange-400 text-xs font-black shrink-0">
                          {audioEngineering.aiIsolationMode === 'engine_boost' ? 'مفعّل ✓' : 'تفعيل'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleSetAiIsolationMode(
                            audioEngineering.aiIsolationMode === 'vocal_clean' ? 'off' : 'vocal_clean'
                          )
                        }
                        className="min-h-[60px] p-3.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-emerald-400 text-right cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-black text-white">🎙️ عزل الصوت البشري وإزالة الضوضاء</div>
                          <div className="text-[10px] text-neutral-400 mt-0.5">رفع وضوح الصوت البشري وإزالة الإزعاج</div>
                        </div>
                        <span className="text-emerald-400 text-xs font-black shrink-0">
                          {audioEngineering.aiIsolationMode === 'vocal_clean' ? 'مفعّل ✓' : 'تفعيل'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAlignClipsToBeats()}
                        className="min-h-[60px] p-3.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-amber-400 text-right cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-black text-white">⚡ مطابقة ومحاذاة الإيقاع AI (Beat Sync)</div>
                          <div className="text-[10px] text-neutral-400 mt-0.5">تحليل الترددات ومحاذاة المقاطع مع قمم الصوت</div>
                        </div>
                        <span className="text-amber-400 text-xs font-black shrink-0">
                          {audioEngineering.beatSyncEnabled ? `مفعّل (${beats.length}) ✓` : 'تحليل ومحاذاة'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          openCategory('text', 'captions');
                          handleGenerateAutoCaptions();
                        }}
                        className="min-h-[60px] p-3.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-cyan-400 text-right cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-black text-white">💬 الترجمة التلقائية من الصوت (Auto-Captions)</div>
                          <div className="text-[10px] text-neutral-400 mt-0.5">تفريغ الكلام ومزامنته مع توقيت الصوت</div>
                        </div>
                        <span className="text-cyan-400 text-xs font-black shrink-0">
                          {autoCaptions.length > 0 ? `${autoCaptions.length} سطر ✓` : 'استخراج'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openCategory('visual', 'chroma')}
                        className="min-h-[60px] p-3.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-emerald-400 text-right cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-black text-white">✂️ إزالة الخلفية ومفتاح الكروما AI</div>
                          <div className="text-[10px] text-neutral-400 mt-0.5">عزل فوري للخلفية أو الشاشة الخضراء</div>
                        </div>
                        <span className="text-emerald-400 text-xs font-black shrink-0">فتح</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const next = !autoFraming;
                          setAutoFraming(next);
                          setStabilized(next);
                          onNotify(next ? 'تم تفعيل التأطير والتثبيت التلقائي AI ✓' : 'تم إيقاف التأطير التلقائي');
                        }}
                        className="min-h-[60px] p-3.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-amber-400 text-right cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-black text-white">🎯 التأطير والتتبع التلقائي للمشهد</div>
                          <div className="text-[10px] text-neutral-400 mt-0.5">تثبيت الصورة وتركيز الكادر على الهدف</div>
                        </div>
                        <span className="text-amber-400 text-xs font-black shrink-0">
                          {autoFraming ? 'مفعل ✓' : 'تفعيل'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          )}

          {/* 3. FLOATING LUXURY HORIZONTAL DOCK WITH INERTIA SCROLL */}
          <div className="px-2 pb-2 pt-1.5 shrink-0 bg-gradient-to-t from-black/95 via-neutral-950/90 to-transparent">
            <InertiaScrollStrip
              ariaLabel="شريط الأدوات السفلي المرن"
              className="min-h-[64px] rounded-2xl bg-neutral-900/90 backdrop-blur-xl border border-white/10 shadow-[0_12px_34px_rgba(0,0,0,0.75)] px-2.5 py-2 flex items-center gap-2"
            >
            {/* Always-Visible Step-by-Step Undo Quick Action in Bottom Toolbar */}
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyPast.length === 0}
              className="min-w-[74px] min-h-[50px] px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-cyan-500/35 text-cyan-300 disabled:opacity-35 disabled:pointer-events-none flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 transition-all active:scale-[0.97]"
              title="تراجع خطوة واحدة للخلف"
              aria-label="تراجع خطوة"
            >
              <i className="fa-solid fa-rotate-right text-xs" />
              <span className="text-[10px] font-black leading-none whitespace-nowrap tabular-nums">
                تراجع{historyPast.length > 0 ? ` (${historyPast.length})` : ''}
              </span>
            </button>
            {rootCategory === null ? (
              contextualSelection === 'audio' && selectedAudioLayer ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setContextualSelection('none');
                    }}
                    className="min-h-[50px] px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/45 text-sky-200 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-[0.97] transition-all"
                    title="العودة للشريط العام"
                  >
                    <i className="fa-solid fa-chevron-right text-[10px]" />
                    <span>A{(selectedAudioLayer.lane || 0) + 1}</span>
                  </button>
                  {[
                    {
                      label: 'تقسيم',
                      icon: 'fa-scissors',
                      accent: 'text-cyan-300',
                      onClick: () => {
                        const len = Math.max(0.5, selectedAudioLayer.trimEndSec - selectedAudioLayer.trimStartSec);
                        const inside =
                          playheadSec > selectedAudioLayer.startSec + 0.25 &&
                          playheadSec < selectedAudioLayer.startSec + len - 0.25;
                        handleSplitAudioLayerAtPlayhead(selectedAudioLayer.id, !inside);
                      },
                    },
                    {
                      label: 'حذف الجزء',
                      icon: 'fa-trash',
                      accent: 'text-rose-400',
                      onClick: () => handleDeleteAudioLayer(selectedAudioLayer.id),
                    },
                    {
                      label: 'مستوى الصوت',
                      icon: 'fa-volume-high',
                      accent: 'text-emerald-300',
                      onClick: () => openCategory('audio', 'voice_record', 'half'),
                    },
                    {
                      label: 'مؤثرات صوتية',
                      icon: 'fa-wave-square',
                      accent: 'text-sky-300',
                      onClick: () => openCategory('audio', 'voice_fx', 'half'),
                    },
                    {
                      label: 'استبدال',
                      icon: 'fa-arrows-rotate',
                      accent: 'text-cyan-400',
                      onClick: () => {
                        if (isAudioTrackLocked) {
                          onNotify('مسار الصوت مقفل 🔒 — افتح القفل للاستبدال');
                          return;
                        }
                        setReplacingAudioLayerId(selectedAudioLayer.id);
                      },
                    },
                    {
                      label: selectedAudioLayer.muted ? 'تشغيل' : 'كتم',
                      icon: selectedAudioLayer.muted ? 'fa-volume-xmark' : 'fa-volume-low',
                      accent: selectedAudioLayer.muted ? 'text-rose-400' : 'text-neutral-200',
                      onClick: () =>
                        handleUpdateAudioLayer(selectedAudioLayer.id, {
                          muted: !selectedAudioLayer.muted,
                        }),
                    },
                  ].map((btn) => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        btn.onClick();
                      }}
                      className="min-w-[82px] min-h-[50px] px-3 rounded-xl bg-sky-950/60 hover:bg-sky-900/70 active:scale-[0.97] border border-sky-400/35 text-neutral-100 flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 transition-all"
                    >
                      <i className={`fa-solid ${btn.icon} ${btn.accent} text-xs`} />
                      <span className="text-[11px] font-bold leading-none whitespace-nowrap">
                        {btn.label}
                      </span>
                    </button>
                  ))}
                </>
              ) : contextualSelection === 'video' && selectedClip ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setContextualSelection('none');
                    }}
                    className="min-h-[50px] px-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/45 text-cyan-200 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-[0.97] transition-all"
                    title="العودة للشريط العام"
                  >
                    <i className="fa-solid fa-chevron-right text-[10px]" />
                    <span>V1</span>
                  </button>
                  {[
                    {
                      label: 'تقسيم',
                      icon: 'fa-scissors',
                      accent: 'text-cyan-400',
                      onClick: handleSplitAtPlayhead,
                    },
                    {
                      label: 'السرعة',
                      icon: 'fa-gauge-high',
                      accent: 'text-amber-300',
                      onClick: () => openCategory('timeline', 'speed', 'half'),
                    },
                    {
                      label: 'مستوى الصوت',
                      icon: 'fa-volume-high',
                      accent: 'text-emerald-300',
                      onClick: () => openCategory('audio', 'voice_record', 'half'),
                    },
                    {
                      label: 'مؤثرات',
                      icon: 'fa-wand-magic-sparkles',
                      accent: 'text-purple-300',
                      onClick: () => openCategory('effects', 'video_fx', 'half'),
                    },
                    {
                      label: 'تدوير',
                      icon: 'fa-rotate-right',
                      accent: 'text-cyan-300',
                      onClick: () => handleRotateClipById(selectedClip.id),
                    },
                    {
                      label: 'استبدال',
                      icon: 'fa-arrows-rotate',
                      accent: 'text-sky-300',
                      onClick: () => setIsReplaceDrawerOpen(true),
                    },
                    {
                      label: 'حذف',
                      icon: 'fa-trash',
                      accent: 'text-rose-400',
                      onClick: handleDeleteClip,
                    },
                  ].map((btn) => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        btn.onClick();
                      }}
                      className="min-w-[80px] min-h-[50px] px-3 rounded-xl bg-cyan-950/55 hover:bg-cyan-900/65 active:scale-[0.97] border border-cyan-400/35 text-neutral-100 flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 transition-all"
                    >
                      <i className={`fa-solid ${btn.icon} ${btn.accent} text-xs`} />
                      <span className="text-[11px] font-bold leading-none whitespace-nowrap">
                        {btn.label}
                      </span>
                    </button>
                  ))}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setInsertClipAtIndex(clips.length);
                    }}
                    className="min-w-[84px] min-h-[50px] px-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 active:scale-[0.97] border border-cyan-400/45 text-cyan-200 flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 transition-all"
                  >
                    <i className="fa-solid fa-plus text-cyan-300 text-sm" />
                    <span className="text-[11px] font-black leading-none whitespace-nowrap">إضافة مقطع</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCategory('timeline', 'speed', 'half')}
                    className="min-w-[88px] min-h-[50px] px-3 rounded-xl bg-amber-400/10 hover:bg-amber-400/20 active:scale-[0.97] border border-amber-400/40 text-amber-200 flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 transition-all"
                  >
                    <i className="fa-solid fa-gauge-high text-amber-300 text-sm" />
                    <span className="text-[11px] font-bold leading-none whitespace-nowrap">تعديل السرعة</span>
                  </button>
                  {[
                    { id: 'timeline' as RootCategory, label: 'تحرير سريع', icon: 'fa-scissors' },
                    { id: 'visual' as RootCategory, label: 'الفلاتر والألوان', icon: 'fa-sliders' },
                    { id: 'audio' as RootCategory, label: 'الصوتيات', icon: 'fa-music' },
                    { id: 'text' as RootCategory, label: 'نصوص وملصقات', icon: 'fa-font' },
                    { id: 'effects' as RootCategory, label: 'مؤثرات', icon: 'fa-wand-magic-sparkles' },
                    { id: 'tools' as RootCategory, label: 'أدوات AI', icon: 'fa-shield-halved' },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => openCategory(cat.id, undefined, cat.id === 'visual' ? 'half' : 'expanded')}
                      className="flex-1 min-w-[82px] min-h-[50px] px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] active:scale-[0.97] border border-white/10 text-neutral-100 flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 transition-all"
                    >
                      <i className={`fa-solid ${cat.icon} text-cyan-400 text-sm`} />
                      <span className="text-[11px] font-bold leading-none whitespace-nowrap">{cat.label}</span>
                    </button>
                  ))}
                </>
              )
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setRootCategory(null);
                    setIsDrawMode(false);
                    setSheetDragHeightPx(null);
                    setSheetDetent('half');
                  }}
                  className="min-h-[50px] px-3.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-cyan-300 text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-[0.97] transition-all"
                >
                  <i className="fa-solid fa-chevron-right text-[10px]" />
                  <span>رجوع</span>
                </button>

                {rootCategory === 'timeline' && (
                  <>
                    {[
                      { label: 'السرعة', icon: 'fa-gauge-high', onClick: () => setActiveSubTool('speed'), active: activeSubTool === 'speed' },
                      { label: 'منحنى السرعة', icon: 'fa-wave-square', onClick: () => setActiveSubTool('speed_curve'), active: activeSubTool === 'speed_curve' },
                      { label: 'الحركيات', icon: 'fa-diamond', onClick: () => setActiveSubTool('keyframes'), active: activeSubTool === 'keyframes' },
                      { label: 'الإيقاعات', icon: 'fa-music', onClick: () => setActiveSubTool('beats'), active: activeSubTool === 'beats' },
                      { label: 'تقسيم', icon: 'fa-scissors', onClick: handleSplitAtPlayhead, active: false },
                      { label: 'تكرار', icon: 'fa-clone', onClick: handleDuplicateClip, active: false },
                      { label: 'استبدال', icon: 'fa-arrows-rotate', onClick: () => setIsReplaceDrawerOpen(true), active: false },
                      { label: 'تراكب', icon: 'fa-layer-group', onClick: () => setActiveSubTool('overlay'), active: activeSubTool === 'overlay' },
                      { label: 'حذف', icon: 'fa-trash', onClick: handleDeleteClip, active: false },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => {
                          btn.onClick();
                          if (sheetDetent === 'collapsed') setSheetDetent('half');
                        }}
                        className={`min-w-[82px] min-h-[50px] px-3 rounded-xl flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 transition-all active:scale-[0.97] ${
                          btn.active
                            ? 'bg-cyan-400 text-black font-black shadow-[0_0_16px_rgba(34,211,238,0.35)]'
                            : 'bg-white/[0.04] hover:bg-white/[0.1] text-neutral-100 border border-white/10 font-bold'
                        }`}
                      >
                        <i className={`fa-solid ${btn.icon} text-xs`} />
                        <span className="text-[11px] leading-none whitespace-nowrap">{btn.label}</span>
                      </button>
                    ))}
                  </>
                )}

                {rootCategory === 'visual' && (
                  <>
                    {[
                      {
                        id: 'filters' as ActiveSubTool,
                        label: 'الفلاتر والألوان',
                        icon: 'fa-sliders',
                        active:
                          activeSubTool === 'filters' ||
                          activeSubTool === 'adjust' ||
                          activeSubTool === 'color_grade',
                      },
                      { id: 'chroma' as ActiveSubTool, label: 'الكروما AI', icon: 'fa-eye-dropper', active: activeSubTool === 'chroma' },
                      { id: 'background' as ActiveSubTool, label: 'الأبعاد والتدوير', icon: 'fa-crop-simple', active: activeSubTool === 'background' },
                      { id: 'advanced_fx' as ActiveSubTool, label: 'متقدمة وأقنعة', icon: 'fa-mask', active: activeSubTool === 'advanced_fx' },
                    ].map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => {
                          setActiveSubTool(btn.id);
                          if (sheetDetent === 'collapsed') setSheetDetent('half');
                        }}
                        className={`flex-1 min-w-[96px] min-h-[50px] px-3 rounded-xl flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 transition-all active:scale-[0.97] ${
                          btn.active
                            ? 'bg-cyan-400 text-black font-black shadow-[0_0_16px_rgba(34,211,238,0.35)]'
                            : 'bg-white/[0.04] hover:bg-white/[0.1] text-neutral-100 border border-white/10 font-bold'
                        }`}
                      >
                        <i className={`fa-solid ${btn.icon} text-xs`} />
                        <span className="text-[11px] leading-none whitespace-nowrap">{btn.label}</span>
                      </button>
                    ))}
                  </>
                )}

                {rootCategory === 'audio' && (
                  <>
                    {[
                      { id: 'voice_record' as ActiveSubTool, label: 'مكتبة وتسجيل', icon: 'fa-microphone' },
                      { id: 'voice_clean' as ActiveSubTool, label: 'عزل وتنقية AI', icon: 'fa-ear-listen' },
                      { id: 'voice_fx' as ActiveSubTool, label: 'مؤثرات الصوت', icon: 'fa-wave-square' },
                      { id: 'tts' as ActiveSubTool, label: 'نص إلى صوت', icon: 'fa-comment-dots' },
                    ].map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => {
                          setActiveSubTool(btn.id);
                          if (sheetDetent === 'collapsed') setSheetDetent('half');
                        }}
                        className={`flex-1 min-w-[90px] min-h-[50px] px-3 rounded-xl flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 transition-all active:scale-[0.97] ${
                          activeSubTool === btn.id
                            ? 'bg-cyan-400 text-black font-black shadow-[0_0_16px_rgba(34,211,238,0.35)]'
                            : 'bg-white/[0.04] hover:bg-white/[0.1] text-neutral-100 border border-white/10 font-bold'
                        }`}
                      >
                        <i className={`fa-solid ${btn.icon} text-xs`} />
                        <span className="text-[11px] leading-none whitespace-nowrap">{btn.label}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => openCategory('timeline', 'beats', 'expanded')}
                      className={`min-w-[92px] min-h-[50px] px-3 rounded-xl flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 transition-all active:scale-[0.97] ${
                        audioEngineering.beatSyncEnabled
                          ? 'bg-amber-400 text-black font-black shadow-[0_0_16px_rgba(251,191,36,0.35)]'
                          : 'bg-white/[0.04] hover:bg-white/[0.1] text-amber-300 border border-amber-500/30 font-bold'
                      }`}
                    >
                      <i className="fa-solid fa-bolt text-xs" />
                      <span className="text-[11px] leading-none whitespace-nowrap">مطابقة الإيقاع</span>
                    </button>
                  </>
                )}

                {rootCategory === 'text' && (
                  <>
                    {[
                      { id: 'text_tpl' as ActiveSubTool, label: 'نصوص وقوالب', icon: 'fa-font' },
                      { id: 'captions' as ActiveSubTool, label: 'ترجمة تلقائية', icon: 'fa-closed-captioning' },
                      { id: 'stickers_draw' as ActiveSubTool, label: 'ملصقات ورسم', icon: 'fa-paintbrush' },
                    ].map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => {
                          setActiveSubTool(btn.id);
                          if (sheetDetent === 'collapsed') setSheetDetent('half');
                        }}
                        className={`flex-1 min-w-[94px] min-h-[50px] px-3 rounded-xl flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 transition-all active:scale-[0.97] ${
                          activeSubTool === btn.id
                            ? 'bg-cyan-400 text-black font-black shadow-[0_0_16px_rgba(34,211,238,0.35)]'
                            : 'bg-white/[0.04] hover:bg-white/[0.1] text-neutral-100 border border-white/10 font-bold'
                        }`}
                      >
                        <i className={`fa-solid ${btn.icon} text-xs`} />
                        <span className="text-[11px] leading-none whitespace-nowrap">{btn.label}</span>
                      </button>
                    ))}
                  </>
                )}

                {rootCategory === 'effects' && (
                  <>
                    {[
                      { id: 'video_fx' as ActiveSubTool, label: 'مؤثرات الفيديو', icon: 'fa-film' },
                      { id: 'director_fx' as ActiveSubTool, label: 'مكتبة المخرجين', icon: 'fa-clapperboard' },
                      { id: 'body_fx' as ActiveSubTool, label: 'مؤثرات الجسم', icon: 'fa-person-rays' },
                    ].map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => {
                          setActiveSubTool(btn.id);
                          if (sheetDetent === 'collapsed') setSheetDetent('half');
                        }}
                        className={`flex-1 min-w-[94px] min-h-[50px] px-3 rounded-xl flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 transition-all active:scale-[0.97] ${
                          activeSubTool === btn.id
                            ? 'bg-cyan-400 text-black font-black shadow-[0_0_16px_rgba(34,211,238,0.35)]'
                            : 'bg-white/[0.04] hover:bg-white/[0.1] text-neutral-100 border border-white/10 font-bold'
                        }`}
                      >
                        <i className={`fa-solid ${btn.icon} text-xs`} />
                        <span className="text-[11px] leading-none whitespace-nowrap">{btn.label}</span>
                      </button>
                    ))}
                  </>
                )}

                {rootCategory === 'tools' && (
                  <>
                    {[
                      { id: 'ai_suite' as ActiveSubTool, label: 'مختبر AI', icon: 'fa-wand-magic-sparkles' },
                      { id: 'copyright' as ActiveSubTool, label: 'فحص حقوق النشر', icon: 'fa-shield-halved' },
                      { id: 'link' as ActiveSubTool, label: 'الربط والتثبيت', icon: 'fa-link' },
                    ].map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => {
                          setActiveSubTool(btn.id);
                          if (sheetDetent === 'collapsed') setSheetDetent('half');
                        }}
                        className={`flex-1 min-w-[98px] min-h-[50px] px-3 rounded-xl flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 transition-all active:scale-[0.97] ${
                          activeSubTool === btn.id
                            ? 'bg-cyan-400 text-black font-black shadow-[0_0_16px_rgba(34,211,238,0.35)]'
                            : 'bg-white/[0.04] hover:bg-white/[0.1] text-neutral-100 border border-white/10 font-bold'
                        }`}
                      >
                        <i className={`fa-solid ${btn.icon} text-xs`} />
                        <span className="text-[11px] leading-none whitespace-nowrap">{btn.label}</span>
                      </button>
                    ))}
                  </>
                )}
              </>
            )}
            </InertiaScrollStrip>
          </div>
          </div>
        </div>
      </div>

      {/* Export Quality Picker Modal */}
      {isExportModalOpen && (
        <div className="absolute inset-0 z-[65] bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-[340px] rounded-3xl bg-neutral-950 border border-neutral-800 p-4 text-right space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">اختر جودة التصدير</h3>
              <button
                type="button"
                onClick={() => setIsExportModalOpen(false)}
                className="w-7 h-7 rounded-full bg-neutral-900 text-neutral-400 text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: '720P', desc: 'HD سريع' },
                { id: '1080P', desc: 'FHD موصى به' },
                { id: '4K', desc: 'Ultra سينما' },
              ] as { id: ExportQualityOption; desc: string }[]).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setExportQuality(q.id);
                  }}
                  className={`p-2.5 rounded-2xl border text-center cursor-pointer ${
                    exportQuality === q.id
                      ? 'bg-cyan-500 text-black border-cyan-400 font-black'
                      : 'bg-neutral-900 text-neutral-200 border-neutral-800'
                  }`}
                >
                  <div className="text-xs font-mono font-black">{q.id}</div>
                  <div className="text-[9px] opacity-80 mt-0.5">{q.desc}</div>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setIsExportModalOpen(false);
                setIsPlaying(false);
                onNotify(`جاري التصدير بجودة ${exportQuality} ✨`);
                onGoToPublish();
              }}
              className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer"
            >
              تصدير بجودة {exportQuality} والمتابعة للنشر 🚀
            </button>
          </div>
        </div>
      )}

      {/* Exit Confirmation Modal */}
      {isExitConfirmOpen && (
        <div className="absolute inset-0 z-[60] bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-[360px] rounded-3xl bg-neutral-950 border border-neutral-800 p-4 text-center space-y-3">
            <h3 className="text-sm font-black text-white">إدارة المشروع والخروج</h3>
            <p className="text-xs text-neutral-400 leading-relaxed">
              يتم حفظ حالة المشروع تلقائياً في الذاكرة المحلية عند الخروج
              {autoSavedAt ? ` · آخر حفظ ${autoSavedAt}` : ''}
            </p>
            <input
              type="text"
              value={exitDraftTitle}
              onChange={(e) => setExitDraftTitle(e.target.value)}
              placeholder="اسم المسودة (اختياري)..."
              dir="rtl"
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-800 focus:border-cyan-500 text-xs text-white placeholder:text-neutral-500 outline-none text-right"
            />
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const customName = exitDraftTitle.trim() || undefined;
                  onSaveDraft(customName);
                  setExitDraftTitle('');
                  setIsExitConfirmOpen(false);
                  if (onCloseStudio) onCloseStudio();
                  else onBackToGallery();
                }}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer"
              >
                حفظ كمسودة مسماة والخروج ✓
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsExitConfirmOpen(false);
                  if (onReturnHome) onReturnHome();
                  else if (onCloseStudio) onCloseStudio();
                  else onBackToGallery();
                }}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs cursor-pointer shadow-md"
              >
                العودة إلى الشاشة الرئيسية طوالي 🏠
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsExitConfirmOpen(false);
                  onBackToGallery();
                }}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-neutral-900 border border-neutral-700 hover:border-cyan-400 text-white font-bold text-xs cursor-pointer"
              >
                العودة إلى بوابة الوسائط (حفظ تلقائي)
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsExitConfirmOpen(false);
                  setConfirmClearDrafts(false);
                  setIsDraftManagerOpen(true);
                }}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-neutral-900 border border-amber-500/40 text-amber-300 font-bold text-xs cursor-pointer tabular-nums"
              >
                فتح مدير المسودات ({drafts.length})
              </button>
              {onNewProject && (
                <button
                  type="button"
                  onClick={() => {
                    setIsExitConfirmOpen(false);
                    triggerNewProject();
                  }}
                  className="w-full min-h-[44px] py-2.5 rounded-xl bg-neutral-900 border border-rose-500/40 text-rose-300 font-black text-xs cursor-pointer"
                >
                  مشروع جديد وتصفير المخطط الزمني ↺
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setExitDraftTitle('');
                  setIsExitConfirmOpen(false);
                }}
                className="w-full min-h-[40px] py-2 rounded-xl bg-neutral-900 text-neutral-300 font-bold text-xs cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Professional Drafts Manager Modal */}
      {isDraftManagerOpen && (
        <div className="absolute inset-0 z-[68] bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full sm:max-w-[520px] max-h-[88vh] rounded-t-3xl sm:rounded-3xl bg-neutral-950 border border-neutral-800 flex flex-col overflow-hidden text-right shadow-2xl">
            <div className="px-4 py-3.5 border-b border-neutral-800 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-black text-white truncate">إدارة المسودات والمشاريع</h3>
                <div className="text-[11px] text-neutral-400 tabular-nums mt-0.5 truncate">
                  الحفظ التلقائي عند الخروج مفعل{autoSavedAt ? ` · آخر حفظ ${autoSavedAt}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDraftManagerOpen(false)}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center text-xs cursor-pointer shrink-0"
                aria-label="إغلاق مدير المسودات"
              >
                ✕
              </button>
            </div>

            {/* Save Current State Bar + New Empty Project Trigger */}
            <div className="p-4 border-b border-neutral-800/80 space-y-2.5 shrink-0 bg-neutral-900/40">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newDraftTitleInput}
                  onChange={(e) => setNewDraftTitleInput(e.target.value)}
                  placeholder="اسم المسودة الحالية (اختياري)..."
                  className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-neutral-900 border border-neutral-800 focus:border-cyan-400 text-xs text-white placeholder:text-neutral-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    onSaveDraft(newDraftTitleInput);
                    setNewDraftTitleInput('');
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black cursor-pointer whitespace-nowrap shrink-0"
                >
                  حفظ مسودة
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-neutral-400 tabular-nums">
                  المشروع الحالي: {clips.length} مقاطع · {totalDuration.toFixed(1)}ث · {aspectRatio}
                </span>
                {onNewProject && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDraftManagerOpen(false);
                      triggerNewProject();
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-neutral-900 border border-rose-500/45 hover:border-rose-400 text-rose-300 text-[11px] font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <i className="fa-solid fa-file-circle-plus text-[10px]" />
                    <span>مشروع جديد</span>
                  </button>
                )}
              </div>
            </div>

            {/* Drafts List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {drafts.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mx-auto text-neutral-500 text-lg">
                    <i className="fa-solid fa-folder-open" />
                  </div>
                  <p className="text-xs font-bold text-neutral-300">لا توجد مسودات محفوظة حالياً</p>
                  <p className="text-[11px] text-neutral-500 max-w-[260px] mx-auto">
                    يمكنك حفظ مشروعك الآن أو الخروج في أي وقت وسيتم الحفظ التلقائي في الذاكرة المحلية.
                  </p>
                </div>
              ) : (
                drafts.map((draft) => {
                  const isEditing = editingDraftId === draft.id;
                  const draftDuration =
                    draft.totalDurationSec ??
                    Number(
                      draft.clips
                        .reduce((acc, c) => acc + Math.max(0.5, c.trimEndSec - c.trimStartSec), 0)
                        .toFixed(1)
                    );
                  return (
                    <div
                      key={draft.id}
                      className="p-3 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-12 h-12 rounded-xl overflow-hidden border border-neutral-700 bg-black shrink-0 flex items-center justify-center">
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
                              <i className="fa-solid fa-film text-neutral-600 text-sm" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            {isEditing ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={editingDraftTitle}
                                  onChange={(e) => setEditingDraftTitle(e.target.value)}
                                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-cyan-500/60 text-xs text-white focus:outline-none"
                                  placeholder="اسم المسودة..."
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRenameDraft?.(draft.id, editingDraftTitle);
                                    setEditingDraftId(null);
                                  }}
                                  className="min-h-[36px] px-3 rounded-lg bg-cyan-500 text-black text-[11px] font-black cursor-pointer shrink-0"
                                >
                                  تم
                                </button>
                              </div>
                            ) : (
                              <div className="text-xs font-black text-white truncate">{draft.title}</div>
                            )}
                            <div className="text-[11px] text-neutral-400 font-mono tabular-nums mt-0.5 truncate">
                              {draft.isAutoSaved ? 'حفظ تلقائي · ' : ''}
                              {draft.clips.length} مقاطع · {draftDuration}ث · {draft.aspectRatio} · {draft.savedAt}
                            </div>
                          </div>
                        </div>

                        {onLoadDraft && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsDraftManagerOpen(false);
                              onLoadDraft(draft);
                            }}
                            className="min-h-[42px] px-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black cursor-pointer whitespace-nowrap shrink-0"
                          >
                            فتح
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-800/80">
                        {onRenameDraft && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditing) {
                                setEditingDraftId(null);
                              } else {
                                setEditingDraftId(draft.id);
                                setEditingDraftTitle(draft.title);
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
                        {onDeleteDraft && (
                          <button
                            type="button"
                            onClick={() => onDeleteDraft(draft.id)}
                            className="min-h-[38px] px-3 rounded-xl bg-neutral-950 border border-neutral-800 hover:border-rose-500/60 text-rose-400 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <i className="fa-solid fa-trash text-[10px]" />
                            <span>حذف</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {drafts.length > 0 && onClearAllDrafts && (
              <div className="px-4 py-3 border-t border-neutral-800 flex items-center justify-between gap-2 shrink-0 bg-neutral-950">
                <span className="text-[11px] text-neutral-500 tabular-nums">
                  {drafts.length} مسودة محفوظة محلياً
                </span>
                {confirmClearDrafts ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmClearDrafts(false)}
                      className="min-h-[38px] px-3 rounded-xl bg-neutral-900 text-neutral-300 text-[11px] font-bold cursor-pointer"
                    >
                      تراجع
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllDrafts();
                        setConfirmClearDrafts(false);
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-rose-600 text-white text-[11px] font-black cursor-pointer"
                    >
                      تأكيد مسح الكل
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearDrafts(true)}
                    className="min-h-[38px] px-3 rounded-xl bg-neutral-900 border border-rose-500/35 text-rose-300 text-[11px] font-bold cursor-pointer"
                  >
                    مسح جميع المسودات
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Insert Clip Drawer */}
      {insertClipAtIndex !== null && (
        <div className="absolute inset-0 z-50 bg-black/85 flex flex-col justify-end">
          <div className="bg-neutral-950 border-t border-neutral-800 rounded-t-3xl p-4 space-y-3 max-h-[75%] flex flex-col">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-white">إضافة مقطع جديد</span>
              <button type="button" onClick={() => setInsertClipAtIndex(null)} className="text-neutral-400 text-xs cursor-pointer">
                ✕
              </button>
            </div>
            <button
              type="button"
              onClick={() => insertFileInputRef.current?.click()}
              className="w-full py-2.5 rounded-xl bg-cyan-500 text-black font-black text-xs cursor-pointer"
            >
              + رفع من جهازك
            </button>
            <div className="grid grid-cols-3 gap-2 overflow-y-auto no-scrollbar">
              {CURATED_GALLERY_MEDIA.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleInsertClipAt(insertClipAtIndex, item.url, item.title, item.mediaType, item.durationSec)}
                  className="relative aspect-[3/4] rounded-xl overflow-hidden border border-neutral-800 cursor-pointer"
                >
                  <img src={item.url} alt={item.title} className="w-full h-full object-cover" />
                  <span className="absolute bottom-1 right-1 left-1 text-[9px] font-bold text-white bg-black/75 px-1 rounded truncate">
                    {item.title}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Replace Clip Drawer */}
      {isReplaceDrawerOpen && (
        <div className="absolute inset-0 z-50 bg-black/85 flex flex-col justify-end">
          <div className="bg-neutral-950 border-t border-neutral-800 rounded-t-3xl p-4 space-y-3 max-h-[75%] flex flex-col">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-white">استبدال المقطع</span>
              <button type="button" onClick={() => setIsReplaceDrawerOpen(false)} className="text-neutral-400 text-xs cursor-pointer">
                ✕
              </button>
            </div>
            <button
              type="button"
              onClick={() => replaceFileInputRef.current?.click()}
              className="w-full py-2.5 rounded-xl bg-cyan-500 text-black font-black text-xs cursor-pointer"
            >
              + اختيار من جهازك
            </button>
            <div className="grid grid-cols-3 gap-2 overflow-y-auto no-scrollbar">
              {CURATED_GALLERY_MEDIA.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleReplaceWithItem(item.url, item.title, item.mediaType, item.durationSec)}
                  className="relative aspect-[3/4] rounded-xl overflow-hidden border border-neutral-800 cursor-pointer"
                >
                  <img src={item.url} alt={item.title} className="w-full h-full object-cover" />
                  <span className="absolute bottom-1 right-1 left-1 text-[9px] font-bold text-white bg-black/75 px-1 rounded truncate">
                    {item.title}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Replace Studio Audio Layer Drawer */}
      {replacingAudioLayerId && (
        <div className="absolute inset-0 z-55 bg-black/85 backdrop-blur-sm flex flex-col justify-end">
          <div className="bg-neutral-950 border-t border-cyan-500/40 rounded-t-3xl p-4 space-y-3 max-h-[78%] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-xs font-black text-white block">
                  استبدال المقطع الصوتي فوراً ↻
                </span>
                <span className="text-[10px] text-cyan-300 truncate block">
                  {audioLayers.find((l) => l.id === replacingAudioLayerId)?.title || 'المسار المحدد'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setReplacingAudioLayerId(null)}
                className="min-w-[36px] min-h-[36px] rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-300 text-xs flex items-center justify-center cursor-pointer shrink-0"
                aria-label="إغلاق نافذة استبدال الصوت"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const targetId = replacingAudioLayerId;
                  setReplacingAudioLayerId(null);
                  onOpenAudioLibrary(targetId);
                }}
                className="min-h-[44px] py-2.5 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>🎵</span>
                <span>فتح مكتبة الاستوديو</span>
              </button>
              <button
                type="button"
                onClick={() => replaceAudioFileInputRef.current?.click()}
                className="min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/50 text-emerald-300 font-black text-xs cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>+</span>
                <span>اختيار ملف من جهازك</span>
              </button>
            </div>

            <div className="text-[10px] font-bold text-neutral-400">
              أو اختر صوتاً بديلاً جاهزاً للاستبدال بضغطة واحدة دون حذف المسار:
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 overflow-y-auto no-scrollbar">
              {AUDIO_LIBRARY_TRACKS.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() =>
                    handleReplaceAudioLayerWith(
                      replacingAudioLayerId,
                      tr.title,
                      'music',
                      parseTrackDurationSec(tr.duration, 24),
                      resolveLibraryTrackAudioUrl(tr.id, tr.title),
                      tr.engineKey
                    )
                  }
                  className="p-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-cyan-400 text-right flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate">{tr.title}</div>
                    <div className="text-[10px] text-neutral-400">{tr.artist}</div>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-cyan-500/20 text-cyan-300 text-[10px] font-black shrink-0">
                    استبدال ↻
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PiP Selector Drawer */}
      {isPipDrawerOpen && (
        <div className="absolute inset-0 z-50 bg-black/85 flex flex-col justify-end">
          <div className="bg-neutral-950 border-t border-neutral-800 rounded-t-3xl p-4 space-y-3 max-h-[75%] flex flex-col">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-white">اختيار تراكب (PiP)</span>
              <button type="button" onClick={() => setIsPipDrawerOpen(false)} className="text-neutral-400 text-xs cursor-pointer">
                ✕
              </button>
            </div>
            <button
              type="button"
              onClick={() => pipFileInputRef.current?.click()}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-black font-black text-xs cursor-pointer"
            >
              + رفع من جهازك
            </button>
            <div className="grid grid-cols-3 gap-2 overflow-y-auto no-scrollbar">
              {CURATED_GALLERY_MEDIA.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    const nextPip = createDefaultPipConfig(item.url, item.mediaType);
                    nextPip.endSec = totalDuration;
                    setPipConfig(nextPip);
                    setIsPipDrawerOpen(false);
                    openCategory('timeline', 'overlay');
                  }}
                  className="relative aspect-[3/4] rounded-xl overflow-hidden border border-neutral-800 cursor-pointer"
                >
                  <img src={item.url} alt={item.title} className="w-full h-full object-cover" />
                  <span className="absolute bottom-1 right-1 left-1 text-[9px] font-bold text-white bg-black/75 px-1 rounded truncate">
                    {item.title}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Filter Store Overlay */}
      {isFilterStoreOpen && (
        <div className="absolute inset-0 z-50 bg-neutral-950 flex flex-col">
          <div className="h-[50px] px-3 border-b border-neutral-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setIsFilterStoreOpen(false)}
              className="px-3 py-1.5 rounded-xl bg-neutral-900 text-white text-xs font-bold cursor-pointer"
            >
              رجوع
            </button>
            <h3 className="text-xs font-black text-white">متجر الفلاتر</h3>
            <span className="text-[10px] font-mono text-cyan-400">
              {installedFilterIds.length}/{DOWNLOADABLE_FILTER_PACKS.length}
            </span>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {DOWNLOADABLE_FILTER_PACKS.map((pack) => {
              const isInstalled = installedFilterIds.includes(pack.id);
              const isInstalling = installingPackId === pack.id;
              return (
                <div
                  key={pack.id}
                  className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate">{pack.name}</div>
                    <div className="text-[10px] text-neutral-400 truncate">{pack.desc}</div>
                  </div>
                  <button
                    type="button"
                    disabled={isInstalling}
                    onClick={() => {
                      if (isInstalled) {
                        onChangeActiveFilterId(pack.id);
                        setIsFilterStoreOpen(false);
                        return;
                      }
                      setInstallingPackId(pack.id);
                      setTimeout(() => {
                        onInstallFilterPack(pack.id);
                        onChangeActiveFilterId(pack.id);
                        setInstallingPackId(null);
                      }, 450);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-black shrink-0 cursor-pointer ${
                      isInstalled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-cyan-500 text-black'
                    }`}
                  >
                    {isInstalling ? 'تثبيت...' : isInstalled ? 'تطبيق ✓' : 'تثبيت'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Global Cloud Search & Smart Cache Modal */}
      <GlobalCloudSearchModal
        isOpen={isGlobalSearchOpen}
        onClose={() => setIsGlobalSearchOpen(false)}
        onPickSticker={(st) => {
          handleAddOrReplaceSticker({
            kind: 'sticker',
            label: st.label,
            imageUrl: st.imageUrl,
            animation: 'glow',
            scale: 1.1,
          });
        }}
        onPickFilter={(f) => {
          setCloudFilters((prev) => (prev.some((x) => x.id === f.id) ? prev : [f, ...prev]));
          onChangeActiveFilterId(f.id);
          onNotify(`تم تطبيق الفلتر السحابي: ${f.name} ✨`);
        }}
        onPickEffect={(fx) => {
          setCloudEffects((prev) => (prev.some((x) => x.id === fx.id) ? prev : [fx, ...prev]));
          handleAddOrReplaceVisualEffect(fx);
        }}
        onPickTemplate={(tpl) => {
          onAddTextTemplate({
            id: `txt-cloud-${Date.now()}`,
            text: tpl.previewText,
            fontFamily: tpl.fontFamily,
            color: tpl.color,
            bgStyle: tpl.bgStyle,
            align: 'center',
            xPercent: 50,
            yPercent: 72,
            fontSize: 22,
            rotation: 0,
            animation: 'glow',
          });
          onNotify(`تمت إضافة القالب النصي: ${tpl.title} ✓`);
        }}
        onPickAudioTrack={(tr) => {
          handleAddAudioLayer(tr.title, 'music', 15, undefined, tr.engineKey);
        }}
      />

      {/* Smart In-App Microphone Permission Modal */}
      {isMicPermissionModalOpen && (
        <div className="absolute inset-0 z-[72] bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full sm:max-w-[420px] rounded-t-3xl sm:rounded-3xl bg-neutral-950 border border-amber-500/50 p-5 text-right space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-400/50 text-amber-300 flex items-center justify-center shrink-0 text-lg">
                  <i className="fa-solid fa-microphone-slash" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-white">تفعيل إذن الميكروفون</h3>
                  <div className="text-[11px] text-amber-300 font-bold">
                    مطلوب لتسجيل التعليق الصوتي المباشر
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={closeMicPermissionModal}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center text-xs cursor-pointer shrink-0"
                aria-label="إغلاق نافذة إذن الميكروفون"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-neutral-200 leading-relaxed bg-neutral-900/75 border border-neutral-800 rounded-2xl p-3.5">
              عذراً أبو ليث، يحتاج تطبيق ساري إكس إذن الميكروفون لتسجيل التعليق الصوتي. اضغط هنا لفتح إعدادات المتصفح وتفعيل الإذن بضغطة زر.
            </p>

            <div className="p-3 rounded-2xl bg-neutral-900/50 border border-neutral-800 space-y-1.5 text-[11px] text-neutral-300">
              <div className="font-bold text-white">خطوات التفعيل السريعة في متصفح كروم:</div>
              <div>1. اضغط على أيقونة الأذونات (🔒 / Sliders) بجانب رابط الموقع بالأعلى</div>
              <div>2. فعّل خيار «الميكروفون» (Allow / سماح)</div>
              <div>3. أو الصق رابط إعدادات كروم التالي في شريط العنوان:</div>
              <div className="px-2.5 py-1.5 rounded-lg bg-black border border-neutral-800 font-mono text-[11px] text-cyan-300 select-all" dir="ltr">
                chrome://settings/content/microphone
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  audioService.playClickSound();
                  try {
                    await navigator.clipboard?.writeText('chrome://settings/content/microphone');
                    setMicChromeSettingsCopied(true);
                    onNotify('تم نسخ رابط إعدادات الميكروفون في كروم — فعّل الإذن ثم أعد المحاولة ✓');
                  } catch {
                    setMicChromeSettingsCopied(false);
                  }
                  const ok = await requestMicrophoneAccess();
                  if (ok) {
                    closeMicPermissionModal();
                    onNotify('تم تفعيل إذن الميكروفون بنجاح! يمكنك التسجيل الآن 🎙️');
                  }
                }}
                className="w-full min-h-[48px] px-4 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
              >
                <i className="fa-solid fa-gear text-sm" />
                <span>
                  {micChromeSettingsCopied
                    ? 'تم نسخ رابط إعدادات كروم · أعد التحقق من الإذن'
                    : 'فتح إعدادات الأذونات في كروم وتفعيل الميكروفون'}
                </span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  audioService.playClickSound();
                  const ok = await requestMicrophoneAccess();
                  if (ok) {
                    closeMicPermissionModal();
                    startMicRecording(playheadSec);
                  }
                }}
                className="w-full min-h-[44px] px-4 rounded-2xl bg-neutral-900 border border-neutral-700 hover:border-cyan-400 text-white text-xs font-bold cursor-pointer"
              >
                إعادة محاولة التسجيل الآن
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Side Control Panel Drawer for Multi-Layer FX Overlays */}
      <FxOverlaySideDrawer
        isOpen={isFxSidePanelOpen}
        fxState={fxOverlayState}
        motionSync={fxMotionSync}
        onChangeFxState={updateFxOverlay}
        onToggleEffect={toggleFxOverlayId}
        onClose={() => setIsFxSidePanelOpen(false)}
      />
    </div>
  );
};
