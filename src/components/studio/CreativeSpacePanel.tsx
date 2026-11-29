import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  StudioAudioEngineering,
  StudioClip,
  TextOverlayItem,
  VoiceoverTrackItem,
} from '../../types.ts';
import { useAudioRecorder } from '../../hooks/useAudioRecorder.ts';
import { audioService } from '../../services/audioService.ts';
import { isPlayableVideoClip } from '../../services/waveformService.ts';
import {
  AspectRatioOption,
  BUILTIN_FILTERS,
  ENTRY_ANIMATIONS,
} from './studioData.ts';

interface ArtisticTemplatePreset {
  id: string;
  title: string;
  subtitle: string;
  filterId: string;
  filterIntensity: number;
  entryAnimationId: string;
  accentHex: string;
  badge: string;
  suggestedText: string;
  suggestedFont: string;
  suggestedColor: string;
  suggestedBg: TextOverlayItem['bgStyle'];
  suggestedAnim: TextOverlayItem['animation'];
}

const ARTISTIC_TEMPLATES: ArtisticTemplatePreset[] = [
  {
    id: 'art-sari-cinema',
    title: 'سينمائي ليلي فاخر',
    subtitle: 'تباين عميق وتوهج نيون مع حركة دخول مدارية',
    filterId: 'neon_glow',
    filterIntensity: 90,
    entryAnimationId: 'cinematic_orbit',
    accentHex: '#22d3ee',
    badge: 'VIP',
    suggestedText: 'إبداع بلا حدود · ساري X',
    suggestedFont: 'Cairo',
    suggestedColor: '#22d3ee',
    suggestedBg: 'pill_dark',
    suggestedAnim: 'glow',
  },
  {
    id: 'art-noir-drama',
    title: 'نوار درامي أحادي',
    subtitle: 'أبيض وأسود سينمائي مع تلاشي دخول ناعم',
    filterId: 'noir',
    filterIntensity: 100,
    entryAnimationId: 'fade_in',
    accentHex: '#e5e5e5',
    badge: 'كلاسيك',
    suggestedText: 'لحظة تستحق التوثيق',
    suggestedFont: 'Amiri',
    suggestedColor: '#ffffff',
    suggestedBg: 'outline',
    suggestedAnim: 'fade',
  },
  {
    id: 'art-golden-vintage',
    title: 'ذهبي دافئ ريترو',
    subtitle: 'ألوان فيلم دافئة وإحساس فخامة هادئة',
    filterId: 'cinema_warm',
    filterIntensity: 95,
    entryAnimationId: 'fade_in',
    accentHex: '#fbbf24',
    badge: 'ذهبي',
    suggestedText: 'تفاصيل تصنع الفارق ✨',
    suggestedFont: 'Tajawal',
    suggestedColor: '#facc15',
    suggestedBg: 'pill_dark',
    suggestedAnim: 'slide',
  },
  {
    id: 'art-adrenaline-zoom',
    title: 'نبض الأدرينالين',
    subtitle: 'تشبع ألوان عالٍ مع زووم ديناميكي خاطف',
    filterId: 'vibrant',
    filterIntensity: 100,
    entryAnimationId: 'zoom_punch',
    accentHex: '#f43f5e',
    badge: 'حماسي',
    suggestedText: 'أقصى سرعة · طاقة قصوى ⚡',
    suggestedFont: 'Orbitron',
    suggestedColor: '#ffffff',
    suggestedBg: 'pill_cyan',
    suggestedAnim: 'zoom_pulse',
  },
  {
    id: 'art-cyber-cool',
    title: 'سايبر نيون بارد',
    subtitle: 'تدرجات ليلية زرقاء وانزلاق بصري سريع',
    filterId: 'cyber_cool',
    filterIntensity: 95,
    entryAnimationId: 'whip_enter',
    accentHex: '#38bdf8',
    badge: 'عصري',
    suggestedText: 'مستقبل المحتوى الرقمي',
    suggestedFont: 'Cairo',
    suggestedColor: '#38bdf8',
    suggestedBg: 'pill_dark',
    suggestedAnim: 'bounce',
  },
  {
    id: 'art-neon-blush',
    title: 'إطلالة نيون حيوية',
    subtitle: 'إضاءة مشرقة بألوان مفعمة بالحيوية',
    filterId: 'neon_blush',
    filterIntensity: 90,
    entryAnimationId: 'cinematic_orbit',
    accentHex: '#fb7185',
    badge: 'مبتكر',
    suggestedText: 'قصتك بأسلوبك الخاص',
    suggestedFont: 'Reem Kufi',
    suggestedColor: '#fb7185',
    suggestedBg: 'outline',
    suggestedAnim: 'glow',
  },
  {
    id: 'art-natural-clean',
    title: 'طبيعي نقي',
    subtitle: 'ألوان الكاميرا الأصلية بدون مؤثرات',
    filterId: 'original',
    filterIntensity: 100,
    entryAnimationId: 'none',
    accentHex: '#34d399',
    badge: 'أصلي',
    suggestedText: 'لقطة طبيعية صافية',
    suggestedFont: 'Cairo',
    suggestedColor: '#ffffff',
    suggestedBg: 'transparent',
    suggestedAnim: 'none',
  },
];

const TEXT_ANIMATION_OPTIONS: {
  id: TextOverlayItem['animation'];
  label: string;
  icon: string;
}[] = [
  { id: 'none', label: 'ثابت', icon: 'fa-minus' },
  { id: 'slide', label: 'انزلاق', icon: 'fa-arrow-left' },
  { id: 'fade', label: 'تلاشي', icon: 'fa-circle-half-stroke' },
  { id: 'zoom_pulse', label: 'نبض تكبير', icon: 'fa-up-right-and-down-left-from-center' },
  { id: 'glow', label: 'توهج نيون', icon: 'fa-wand-magic-sparkles' },
  { id: 'bounce', label: 'ارتداد', icon: 'fa-arrows-up-down' },
  { id: 'shake', label: 'اهتزاز', icon: 'fa-bolt' },
];

const FONT_OPTIONS = ['Cairo', 'Tajawal', 'Amiri', 'Reem Kufi', 'Orbitron'];

const COLOR_SWATCHES = ['#ffffff', '#22d3ee', '#facc15', '#fb7185', '#34d399', '#c084fc'];

const BG_STYLE_OPTIONS: { id: TextOverlayItem['bgStyle']; label: string }[] = [
  { id: 'pill_dark', label: 'داكن أنيق' },
  { id: 'pill_cyan', label: 'سيان بارز' },
  { id: 'outline', label: 'إطار شفاف' },
  { id: 'transparent', label: 'نص حر' },
];

interface CreativeSnapshot {
  activeFilterId: string;
  filterIntensity: number;
  entryAnimation: string;
  textOverlays: TextOverlayItem[];
  audioEngineering: StudioAudioEngineering;
  activeTemplateId: string | null;
}

interface CreativeSpacePanelProps {
  clips: StudioClip[];
  fallbackMediaUrl: string;
  aspectRatio: AspectRatioOption['id'];
  activeFilterId: string;
  filterIntensity: number;
  entryAnimation: string;
  combinedFilterStyle: string;
  transformStyle: string;
  motionClass: string;
  textOverlays: TextOverlayItem[];
  audioEngineering: StudioAudioEngineering;
  onSelectFilterAndIntensity: (filterId: string, intensity: number) => void;
  onChangeEntryAnimation: (animId: string) => void;
  onChangeTextOverlays: React.Dispatch<React.SetStateAction<TextOverlayItem[]>>;
  onChangeAudioEngineering: React.Dispatch<React.SetStateAction<StudioAudioEngineering>>;
  onBackToCamera: () => void;
  onOpenTimelineStudio: () => void;
  onGoToPublish: () => void;
  onCloseModal: () => void;
  onNotify: (msg: string) => void;
}

const getTextAnimClass = (anim: TextOverlayItem['animation']) => {
  switch (anim) {
    case 'slide':
      return 'animate-text-slide';
    case 'fade':
      return 'animate-text-fade';
    case 'shake':
      return 'animate-text-shake';
    case 'glow':
      return 'animate-text-glow';
    case 'bounce':
      return 'animate-text-bounce';
    case 'zoom_pulse':
      return 'animate-text-zoom-pulse';
    default:
      return '';
  }
};

export const CreativeSpacePanel: React.FC<CreativeSpacePanelProps> = ({
  clips,
  fallbackMediaUrl,
  aspectRatio,
  activeFilterId,
  filterIntensity,
  entryAnimation,
  combinedFilterStyle,
  transformStyle,
  motionClass,
  textOverlays,
  audioEngineering,
  onSelectFilterAndIntensity,
  onChangeEntryAnimation,
  onChangeTextOverlays,
  onChangeAudioEngineering,
  onBackToCamera,
  onOpenTimelineStudio,
  onGoToPublish,
  onCloseModal,
  onNotify,
}) => {
  const primaryClip = clips[0] || null;
  const previewSrc = primaryClip?.url || fallbackMediaUrl;
  const isVideoPreview = primaryClip
    ? isPlayableVideoClip(primaryClip.url, primaryClip.mediaType) &&
      primaryClip.codecFallbackMode !== 'smart_cover'
    : false;

  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(() => {
    const matched = ARTISTIC_TEMPLATES.find(
      (tpl) => tpl.filterId === activeFilterId && tpl.entryAnimationId === entryAnimation
    );
    return matched ? matched.id : null;
  });

  // Undo stack inside Creative Space
  const [undoStack, setUndoStack] = useState<CreativeSnapshot[]>([]);

  const pushUndoSnapshot = () => {
    const snapshot: CreativeSnapshot = {
      activeFilterId,
      filterIntensity,
      entryAnimation,
      textOverlays: textOverlays.map((t) => ({ ...t })),
      audioEngineering: {
        ...audioEngineering,
        voiceoverTracks: (audioEngineering.voiceoverTracks || []).map((v) => ({ ...v })),
        audioLayers: (audioEngineering.audioLayers || []).map((l) => ({ ...l })),
      },
      activeTemplateId,
    };
    setUndoStack((prev) => [...prev.slice(-24), snapshot]);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    audioService.playClickSound();
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    onSelectFilterAndIntensity(prev.activeFilterId, prev.filterIntensity);
    onChangeEntryAnimation(prev.entryAnimation);
    onChangeTextOverlays(prev.textOverlays);
    onChangeAudioEngineering(prev.audioEngineering);
    setActiveTemplateId(prev.activeTemplateId);
    onNotify('تم التراجع خطوة واحدة للخلف');
  };

  // Live stage playback + voiceover playback
  const stageVideoRef = useRef<HTMLVideoElement | null>(null);
  const voiceAudioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const [isStagePlaying, setIsStagePlaying] = useState(false);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [animReplayKey, setAnimReplayKey] = useState(0);

  // Quick-jump section refs in unified scrollable canvas
  const voiceSectionRef = useRef<HTMLElement | null>(null);
  const textSectionRef = useRef<HTMLElement | null>(null);
  const templatesSectionRef = useRef<HTMLElement | null>(null);
  const [activeFocusSection, setActiveFocusSection] = useState<'voice' | 'text' | 'templates'>('voice');

  const scrollToSection = (section: 'voice' | 'text' | 'templates') => {
    audioService.playClickSound();
    setActiveFocusSection(section);
    const target =
      section === 'voice'
        ? voiceSectionRef.current
        : section === 'text'
        ? textSectionRef.current
        : templatesSectionRef.current;
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Text Animation Studio state
  const [selectedTextId, setSelectedTextId] = useState<string | null>(
    () => textOverlays[0]?.id ?? null
  );
  const [draftText, setDraftText] = useState<string>(
    () => textOverlays[0]?.text ?? ''
  );
  const [draftFont, setDraftFont] = useState<string>(
    () => textOverlays[0]?.fontFamily ?? 'Cairo'
  );
  const [draftColor, setDraftColor] = useState<string>(
    () => textOverlays[0]?.color ?? '#ffffff'
  );
  const [draftBgStyle, setDraftBgStyle] = useState<TextOverlayItem['bgStyle']>(
    () => textOverlays[0]?.bgStyle ?? 'pill_dark'
  );
  const [draftAnim, setDraftAnim] = useState<TextOverlayItem['animation']>(
    () => textOverlays[0]?.animation ?? 'slide'
  );
  const [draftFontSize, setDraftFontSize] = useState<number>(
    () => textOverlays[0]?.fontSize ?? 20
  );
  const [draftYPercent, setDraftYPercent] = useState<number>(
    () => textOverlays[0]?.yPercent ?? 76
  );

  const selectedOverlay = useMemo(
    () => textOverlays.find((t) => t.id === selectedTextId) || null,
    [textOverlays, selectedTextId]
  );

  useEffect(() => {
    if (selectedOverlay) {
      setDraftText(selectedOverlay.text);
      setDraftFont(selectedOverlay.fontFamily);
      setDraftColor(selectedOverlay.color);
      setDraftBgStyle(selectedOverlay.bgStyle);
      setDraftAnim(selectedOverlay.animation);
      setDraftFontSize(selectedOverlay.fontSize);
      setDraftYPercent(selectedOverlay.yPercent);
    }
  }, [selectedOverlay]);

  // Voice recorder hook
  const {
    permissionState: micPermission,
    isRecording: isRecordingVoice,
    elapsedSec: voiceElapsedSec,
    waveformLevels,
    errorMessage: micError,
    isPermissionModalOpen,
    openPermissionModal,
    closePermissionModal,
    requestMicrophoneAccess,
    startRecording,
    stopRecording,
  } = useAudioRecorder({
    onRecordingComplete: (newTrack: VoiceoverTrackItem) => {
      pushUndoSnapshot();
      audioService.playRecordBeep(false);
      onChangeAudioEngineering((prev) => ({
        ...prev,
        voiceoverTracks: [...(prev.voiceoverTracks || []), newTrack],
      }));
      onNotify(`تم حفظ التسجيل الصوتي (${newTrack.durationSec.toFixed(1)} ث)`);
    },
    onError: (msg) => onNotify(msg),
  });

  const voiceoverTracks = audioEngineering.voiceoverTracks || [];

  const togglePlayVoiceTrack = (track: VoiceoverTrackItem) => {
    audioService.playClickSound();
    if (playingVoiceId === track.id) {
      const el = voiceAudioRefs.current[track.id];
      if (el) el.pause();
      setPlayingVoiceId(null);
      return;
    }
    Object.entries(voiceAudioRefs.current).forEach(([id, el]) => {
      if (id !== track.id && el) {
        el.pause();
        el.currentTime = 0;
      }
    });
    const el = voiceAudioRefs.current[track.id];
    if (el) {
      el.currentTime = 0;
      el.volume = Math.max(0, Math.min(1, (audioEngineering.voiceoverVolume ?? 100) / 100));
      el.play().catch(() => {});
      setPlayingVoiceId(track.id);
    }
  };

  const handleDeleteVoiceTrack = (trackId: string) => {
    pushUndoSnapshot();
    audioService.playClickSound();
    if (playingVoiceId === trackId) {
      voiceAudioRefs.current[trackId]?.pause();
      setPlayingVoiceId(null);
    }
    onChangeAudioEngineering((prev) => ({
      ...prev,
      voiceoverTracks: (prev.voiceoverTracks || []).filter((t) => t.id !== trackId),
    }));
    onNotify('تم حذف المقطع الصوتي');
  };

  const toggleStagePlayPreview = () => {
    audioService.playClickSound();
    const nextPlay = !isStagePlaying;
    setIsStagePlaying(nextPlay);
    if (nextPlay) {
      setAnimReplayKey((k) => k + 1);
      if (stageVideoRef.current) {
        stageVideoRef.current.currentTime = 0;
        stageVideoRef.current.play().catch(() => {});
      }
      const firstVo = voiceoverTracks[0];
      if (firstVo && voiceAudioRefs.current[firstVo.id]) {
        const el = voiceAudioRefs.current[firstVo.id]!;
        el.currentTime = 0;
        el.volume = Math.max(0, Math.min(1, (audioEngineering.voiceoverVolume ?? 100) / 100));
        el.play().catch(() => {});
        setPlayingVoiceId(firstVo.id);
      }
    } else {
      stageVideoRef.current?.pause();
      Object.values(voiceAudioRefs.current).forEach((el) => {
        if (el) el.pause();
      });
      setPlayingVoiceId(null);
    }
  };

  const updateSelectedOverlayField = (patch: Partial<TextOverlayItem>) => {
    if (!selectedTextId) return;
    pushUndoSnapshot();
    onChangeTextOverlays((prev) =>
      prev.map((item) => (item.id === selectedTextId ? { ...item, ...patch } : item))
    );
    if (patch.animation) {
      setAnimReplayKey((k) => k + 1);
    }
  };

  const handleAddOrUpdateText = () => {
    const clean = draftText.trim();
    if (!clean) {
      onNotify('اكتب نصاً أولاً لإضافته على المشهد');
      return;
    }
    pushUndoSnapshot();
    audioService.playClickSound();
    if (selectedOverlay) {
      onChangeTextOverlays((prev) =>
        prev.map((item) =>
          item.id === selectedOverlay.id
            ? {
                ...item,
                text: clean,
                fontFamily: draftFont,
                color: draftColor,
                bgStyle: draftBgStyle,
                animation: draftAnim,
                fontSize: draftFontSize,
                yPercent: draftYPercent,
              }
            : item
        )
      );
      setAnimReplayKey((k) => k + 1);
      onNotify('تم تحديث حركة وتنسيق النص');
      return;
    }

    const newItem: TextOverlayItem = {
      id: `cs-txt-${Date.now()}`,
      text: clean,
      fontFamily: draftFont,
      color: draftColor,
      bgStyle: draftBgStyle,
      animation: draftAnim,
      fontSize: draftFontSize,
      xPercent: 50,
      yPercent: draftYPercent,
      rotation: 0,
      align: 'center',
      zIndex: 20 + textOverlays.length,
    };
    onChangeTextOverlays((prev) => [...prev, newItem]);
    setSelectedTextId(newItem.id);
    setAnimReplayKey((k) => k + 1);
    onNotify('تمت إضافة النص المتحرك إلى المشهد');
  };

  const handlePrepareNewTextLayer = () => {
    audioService.playClickSound();
    setSelectedTextId(null);
    setDraftText('');
    setDraftAnim('slide');
    setDraftYPercent(textOverlays.length === 0 ? 75 : textOverlays.length === 1 ? 26 : 50);
  };

  const handleDeleteSelectedText = () => {
    if (!selectedTextId) return;
    pushUndoSnapshot();
    audioService.playClickSound();
    const remaining = textOverlays.filter((t) => t.id !== selectedTextId);
    onChangeTextOverlays(remaining);
    setSelectedTextId(remaining[0]?.id ?? null);
    if (remaining.length === 0) setDraftText('');
    onNotify('تم حذف طبقة النص');
  };

  const handleApplyTemplate = (tpl: ArtisticTemplatePreset, includeSampleText: boolean) => {
    pushUndoSnapshot();
    audioService.playClickSound();
    onSelectFilterAndIntensity(tpl.filterId, tpl.filterIntensity);
    onChangeEntryAnimation(tpl.entryAnimationId);
    setActiveTemplateId(tpl.id);
    setAnimReplayKey((k) => k + 1);

    if (includeSampleText) {
      const newOverlay: TextOverlayItem = {
        id: `tpl-txt-${Date.now()}`,
        text: tpl.suggestedText,
        fontFamily: tpl.suggestedFont,
        color: tpl.suggestedColor,
        bgStyle: tpl.suggestedBg,
        animation: tpl.suggestedAnim,
        fontSize: 19,
        xPercent: 50,
        yPercent: 25,
        rotation: 0,
        align: 'center',
        zIndex: 20 + textOverlays.length,
      };
      onChangeTextOverlays((prev) => [...prev, newOverlay]);
      setSelectedTextId(newOverlay.id);
      onNotify(`تم تطبيق قالب "${tpl.title}" مع نص متحرك`);
    } else {
      onNotify(`تم تطبيق القالب الفني "${tpl.title}"`);
    }
  };

  const getAspectBoxClass = () => {
    switch (aspectRatio) {
      case '16:9':
        return 'aspect-video w-full max-w-[360px]';
      case '1:1':
        return 'aspect-square w-full max-w-[270px]';
      case '4:5':
        return 'aspect-4/5 w-full max-w-[250px]';
      default:
        return 'aspect-9/16 h-[220px] sm:h-[260px] lg:h-[400px]';
    }
  };

  const entryAnimObj = ENTRY_ANIMATIONS.find((a) => a.id === entryAnimation);
  const activeFilterObj = BUILTIN_FILTERS.find((f) => f.id === activeFilterId);

  return (
    <div className="flex-1 flex flex-col bg-neutral-950 text-white overflow-hidden select-none text-right">
      {/* Hidden voiceover preview <audio> tags */}
      {voiceoverTracks
        .filter((vo) => Boolean(vo.audioUrl))
        .map((vo) => (
          <audio
            key={vo.id}
            ref={(el) => {
              voiceAudioRefs.current[vo.id] = el;
            }}
            src={vo.audioUrl || undefined}
            onEnded={() => {
              if (playingVoiceId === vo.id) setPlayingVoiceId(null);
            }}
            className="hidden"
          />
        ))}

      {/* 1. TOP BAR: Navigation, Undo, Title, Publish CTA */}
      <header className="h-[54px] px-3 border-b border-neutral-800 bg-neutral-950/95 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onCloseModal}
            className="w-9 h-9 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-rose-400 text-neutral-300 hover:text-rose-300 flex items-center justify-center cursor-pointer"
            title="إغلاق"
            aria-label="إغلاق"
          >
            <i className="fa-solid fa-xmark text-xs" />
          </button>
          <button
            type="button"
            onClick={onBackToCamera}
            className="min-h-[36px] px-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-cyan-400 text-neutral-200 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <i className="fa-solid fa-camera text-[10px] text-cyan-400" />
            <span>الكاميرا</span>
          </button>
          <button
            type="button"
            onClick={onOpenTimelineStudio}
            className="min-h-[36px] px-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-amber-400/70 text-neutral-200 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <i className="fa-solid fa-sliders text-[10px] text-amber-400" />
            <span className="hidden sm:inline">المخطط الزمني</span>
            <span className="sm:hidden">المونتاج</span>
          </button>
        </div>

        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-cyan-500/10 border border-cyan-500/35 shrink-0">
            <i className="fa-solid fa-wand-magic-sparkles text-cyan-400 text-xs" />
            <span className="text-xs font-black text-white whitespace-nowrap">مساحة الإبداع</span>
          </div>
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="min-h-[36px] px-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-cyan-400 text-white disabled:opacity-35 disabled:pointer-events-none flex items-center gap-1 text-[11px] font-black cursor-pointer whitespace-nowrap tabular-nums"
            title="تراجع خطوة واحدة"
          >
            <i className="fa-solid fa-rotate-right text-cyan-400 text-[10px]" />
            <span>تراجع</span>
            {undoStack.length > 0 && (
              <span className="text-[10px] font-mono text-cyan-300">({undoStack.length})</span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            audioService.playClickSound();
            onGoToPublish();
          }}
          className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-l from-cyan-400 to-cyan-500 hover:from-cyan-300 hover:to-cyan-400 text-black text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-[0_0_20px_rgba(34,211,238,0.28)] shrink-0 whitespace-nowrap"
        >
          <span>التالي للنشر</span>
          <i className="fa-solid fa-arrow-left text-[10px]" />
        </button>
      </header>

      {/* 2. MAIN UNIFIED CREATIVE WORKSPACE (2 Columns on Desktop, Stacked on Mobile) */}
      <div className="flex-1 flex flex-col lg:grid lg:grid-cols-[360px_1fr] overflow-hidden">
        {/* LIVE PREVIEW STAGE */}
        <aside className="bg-black border-b lg:border-b-0 lg:border-l border-neutral-800 p-3 flex flex-col items-center justify-center gap-2.5 shrink-0">
          <div
            key={`stage-${animReplayKey}-${entryAnimation}`}
            className={`relative rounded-2xl overflow-hidden border border-neutral-800 bg-neutral-900 flex items-center justify-center shadow-2xl ${getAspectBoxClass()}`}
          >
            {previewSrc ? (
              isVideoPreview ? (
                <video
                  ref={stageVideoRef}
                  src={previewSrc}
                  poster={primaryClip?.posterUrl}
                  loop
                  playsInline
                  muted={audioEngineering.originalMuted}
                  style={{
                    filter: combinedFilterStyle,
                    transform: transformStyle,
                  }}
                  className={`w-full h-full object-cover ${motionClass || entryAnimObj?.cssClass || ''}`}
                />
              ) : (
                <img
                  src={previewSrc}
                  alt="معاينة مساحة الإبداع"
                  style={{
                    filter: combinedFilterStyle,
                    transform: transformStyle,
                  }}
                  className={`w-full h-full object-cover ${motionClass || entryAnimObj?.cssClass || ''}`}
                />
              )
            ) : (
              <div className="text-neutral-500 text-xs font-bold">اختر أو التقط وسائط للمعاينة</div>
            )}

            {/* Animated Text Overlays Preview Layer */}
            {textOverlays.map((item) => {
              const isSelected = selectedTextId === item.id;
              const boxClasses =
                item.bgStyle === 'pill_dark'
                  ? 'bg-black/75 backdrop-blur-md px-3 py-1 rounded-xl border border-white/15'
                  : item.bgStyle === 'pill_cyan'
                  ? 'bg-cyan-400 text-black px-3 py-1 rounded-xl shadow-lg'
                  : item.bgStyle === 'outline'
                  ? 'px-2.5 py-1 border-2 border-white/85 rounded-xl bg-black/30'
                  : 'drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]';
              return (
                <button
                  key={`${item.id}-${animReplayKey}`}
                  type="button"
                  onClick={() => {
                    setSelectedTextId(item.id);
                    scrollToSection('text');
                  }}
                  style={{
                    left: `${item.xPercent}%`,
                    top: `${item.yPercent}%`,
                    transform: `translate(-50%, -50%) rotate(${item.rotation}deg)`,
                    fontFamily: `"${item.fontFamily}", sans-serif`,
                    fontSize: `${Math.max(12, Math.round(item.fontSize * 0.78))}px`,
                    color: item.bgStyle === 'pill_cyan' ? '#000000' : item.color,
                    zIndex: item.zIndex ?? 20,
                  }}
                  className={`absolute max-w-[88%] whitespace-pre-wrap break-words font-black leading-snug cursor-pointer ${boxClasses} ${getTextAnimClass(
                    item.animation
                  )} ${isSelected ? 'ring-2 ring-cyan-400' : ''}`}
                >
                  {item.text}
                </button>
              );
            })}

            {/* Play/Replay Preview Overlay Trigger */}
            <button
              type="button"
              onClick={toggleStagePlayPreview}
              className="absolute bottom-2.5 left-2.5 z-30 min-h-[34px] px-3 rounded-xl bg-black/80 hover:bg-black border border-white/20 text-white text-[11px] font-black flex items-center gap-1.5 cursor-pointer backdrop-blur-md"
            >
              <i className={`fa-solid ${isStagePlaying ? 'fa-pause text-amber-400' : 'fa-play text-cyan-400'} text-[10px]`} />
              <span>{isStagePlaying ? 'إيقاف المعاينة' : 'معاينة الحركة والصوت'}</span>
            </button>
          </div>

          {/* Live Creative Summary Row (clean plain typography, no excessive pills) */}
          <div className="w-full max-w-[360px] flex items-center justify-between gap-2 text-[11px] text-neutral-400 px-1 tabular-nums">
            <span className="truncate">
              المظهر: <strong className="text-neutral-200">{activeFilterObj?.name || 'الأصلي'}</strong>
            </span>
            <span className="shrink-0">
              النصوص: <strong className="text-cyan-300">{textOverlays.length}</strong> · الأصوات:{' '}
              <strong className="text-rose-300">{voiceoverTracks.length}</strong>
            </span>
          </div>
        </aside>

        {/* UNIFIED 3-IN-1 CREATIVE WORKSPACE */}
        <div className="flex-1 flex flex-col overflow-hidden bg-neutral-950">
          {/* Quick-Jump Section Tabs inside Unified Workspace */}
          <nav
            aria-label="أقسام مساحة الإبداع"
            className="px-3 py-2 border-b border-neutral-800/90 bg-neutral-950 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0"
          >
            <button
              type="button"
              onClick={() => scrollToSection('voice')}
              className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-black flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                activeFocusSection === 'voice'
                  ? 'bg-rose-500/15 border-rose-400 text-rose-200'
                  : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-700'
              }`}
            >
              <i className="fa-solid fa-microphone text-rose-400 text-xs" />
              <span>تسجيل الصوت</span>
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('text')}
              className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-black flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                activeFocusSection === 'text'
                  ? 'bg-cyan-500/15 border-cyan-400 text-cyan-200'
                  : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-700'
              }`}
            >
              <i className="fa-solid fa-font text-cyan-400 text-xs" />
              <span>تحريك النصوص</span>
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('templates')}
              className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-black flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                activeFocusSection === 'templates'
                  ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                  : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-700'
              }`}
            >
              <i className="fa-solid fa-layer-group text-amber-400 text-xs" />
              <span>القوالب الفنية</span>
            </button>
          </nav>

          {/* Unified Single Scroll Area Containing All 3 Tools */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-5">
            {/* SECTION 1: VOICE RECORDING (تسجيل الصوت) */}
            <section
              ref={voiceSectionRef}
              onMouseEnter={() => setActiveFocusSection('voice')}
              className="rounded-2xl bg-neutral-900/75 border border-neutral-800 p-3.5 space-y-3 scroll-mt-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400">
                    <i className="fa-solid fa-microphone text-xs" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white">تسجيل الصوت والتعليق</h3>
                    <p className="text-[11px] text-neutral-400">سجّل صوتك مباشرة وادمج المقطع مع الفيديو</p>
                  </div>
                </div>
                <span className="font-mono text-xs font-black text-rose-300 tabular-nums">
                  {isRecordingVoice ? `${voiceElapsedSec.toFixed(1)} ث` : `${voiceoverTracks.length} مقطع`}
                </span>
              </div>

              {/* Live Waveform & Record CTA */}
              <div className="p-3 rounded-xl bg-black/50 border border-neutral-800 flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (isRecordingVoice) {
                      stopRecording();
                    } else if (micPermission === 'denied') {
                      openPermissionModal();
                    } else {
                      audioService.playRecordBeep(true);
                      startRecording(0);
                    }
                  }}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer shrink-0 transition-all ${
                    isRecordingVoice
                      ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-[0_0_20px_rgba(225,29,72,0.5)] animate-pulse'
                      : 'bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/70 text-rose-200'
                  }`}
                >
                  <i className={`fa-solid ${isRecordingVoice ? 'fa-stop' : 'fa-microphone'}`} />
                  <span>{isRecordingVoice ? 'إيقاف وحفظ التسجيل' : 'بدء تسجيل صوتي جديد'}</span>
                </button>

                {/* Live 28-bar audio meter */}
                <div
                  className="flex-1 h-10 flex items-center justify-center gap-1 px-2"
                  aria-label="مؤشر مستوى الصوت"
                >
                  {waveformLevels.map((lvl, idx) => (
                    <div
                      key={idx}
                      style={{ height: `${Math.max(14, lvl)}%` }}
                      className={`w-1 rounded-full transition-all duration-75 ${
                        isRecordingVoice ? 'bg-rose-400' : 'bg-neutral-700'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {micError && (
                <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 flex items-center justify-between gap-2 text-[11px] text-rose-200">
                  <span>{micError}</span>
                  <button
                    type="button"
                    onClick={requestMicrophoneAccess}
                    className="px-2.5 py-1 rounded-lg bg-rose-500 text-white font-black shrink-0 cursor-pointer"
                  >
                    منح الإذن
                  </button>
                </div>
              )}

              {/* Voice Balance Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800/80 flex items-center gap-2 text-[11px]">
                  <span className="text-neutral-400 shrink-0">صوت التعليق:</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={audioEngineering.voiceoverVolume ?? 100}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onChangeAudioEngineering((prev) => ({
                        ...prev,
                        voiceoverVolume: val,
                      }));
                    }}
                    className="flex-1 accent-rose-400 cursor-pointer"
                  />
                  <span className="font-mono text-rose-300 w-9 text-left tabular-nums">
                    {audioEngineering.voiceoverVolume ?? 100}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    pushUndoSnapshot();
                    const nextMuted = !audioEngineering.originalMuted;
                    onChangeAudioEngineering((prev) => ({
                      ...prev,
                      originalMuted: nextMuted,
                    }));
                    onNotify(nextMuted ? 'تم كتم الصوت الأصلي للمقطع' : 'تم تفعيل الصوت الأصلي للمقطع');
                  }}
                  className={`min-h-[40px] px-3 rounded-xl border text-[11px] font-black flex items-center justify-between cursor-pointer ${
                    audioEngineering.originalMuted
                      ? 'bg-rose-950/40 border-rose-500/50 text-rose-200'
                      : 'bg-neutral-950 border-neutral-800 text-neutral-200'
                  }`}
                >
                  <span>الصوت الأصلي للفيديو</span>
                  <span className={audioEngineering.originalMuted ? 'text-rose-300' : 'text-emerald-400'}>
                    {audioEngineering.originalMuted ? 'مكتوم' : 'مفعّل'}
                  </span>
                </button>
              </div>

              {/* Recorded Voiceover Tracks List */}
              {voiceoverTracks.length > 0 && (
                <div className="space-y-1.5">
                  {voiceoverTracks.map((track) => {
                    const isPlaying = playingVoiceId === track.id;
                    return (
                      <div
                        key={track.id}
                        className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => togglePlayVoiceTrack(track)}
                            className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer shrink-0 ${
                              isPlaying
                                ? 'bg-rose-500 text-white'
                                : 'bg-neutral-900 border border-neutral-700 text-rose-300'
                            }`}
                            aria-label={isPlaying ? 'إيقاف الصوت' : 'تشغيل الصوت'}
                          >
                            <i className={`fa-solid ${isPlaying ? 'fa-pause' : 'fa-play'} text-xs`} />
                          </button>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{track.title}</div>
                            <div className="text-[10px] font-mono text-neutral-400 tabular-nums">
                              المدة: {track.durationSec.toFixed(1)} ثانية
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteVoiceTrack(track.id)}
                          className="w-9 h-9 rounded-xl bg-neutral-900 hover:bg-rose-950 border border-neutral-800 hover:border-rose-500/60 text-neutral-400 hover:text-rose-300 flex items-center justify-center cursor-pointer shrink-0"
                          title="حذف التسجيل"
                        >
                          <i className="fa-solid fa-trash-can text-xs" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* SECTION 2: TEXT ANIMATION (تحريك النصوص) */}
            <section
              ref={textSectionRef}
              onMouseEnter={() => setActiveFocusSection('text')}
              className="rounded-2xl bg-neutral-900/75 border border-neutral-800 p-3.5 space-y-3 scroll-mt-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
                    <i className="fa-solid fa-font text-xs" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white">تحريك وتنسيق النصوص</h3>
                    <p className="text-[11px] text-neutral-400">أضف طبقات نصوص متعددة واختر مؤثر الحركة</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handlePrepareNewTextLayer}
                  className="min-h-[34px] px-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-300 text-[11px] font-black cursor-pointer whitespace-nowrap"
                >
                  + نص جديد
                </button>
              </div>

              {/* Existing Text Layers Selector */}
              {textOverlays.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {textOverlays.map((item, idx) => {
                    const active = item.id === selectedTextId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          audioService.playClickSound();
                          setSelectedTextId(item.id);
                        }}
                        className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0 max-w-[160px] ${
                          active
                            ? 'bg-cyan-500 text-black border-cyan-300 font-black'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                        }`}
                      >
                        <span className="font-mono text-[10px] opacity-75">#{idx + 1}</span>
                        <span className="truncate">{item.text}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Text Input & Action Button */}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={draftText}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraftText(val);
                    if (selectedOverlay) {
                      onChangeTextOverlays((prev) =>
                        prev.map((item) =>
                          item.id === selectedOverlay.id ? { ...item, text: val } : item
                        )
                      );
                    }
                  }}
                  placeholder="اكتب عبارتك أو عنوان الفيديو هنا..."
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-neutral-950 border border-neutral-800 focus:border-cyan-400 text-sm font-bold text-white placeholder-neutral-500 outline-none"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleAddOrUpdateText}
                    className="min-h-[42px] px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black cursor-pointer whitespace-nowrap"
                  >
                    {selectedOverlay ? 'تحديث النص' : 'إضافة للمشهد'}
                  </button>
                  {selectedOverlay && (
                    <button
                      type="button"
                      onClick={handleDeleteSelectedText}
                      className="min-h-[42px] w-[42px] rounded-xl bg-neutral-950 hover:bg-rose-950 border border-neutral-800 hover:border-rose-500/60 text-neutral-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                      title="حذف الطبقة المحددة"
                    >
                      <i className="fa-solid fa-trash-can text-xs" />
                    </button>
                  )}
                </div>
              </div>

              {/* Animation Presets Grid */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-neutral-400">
                  <span className="font-bold text-neutral-200">تأثير تحريك النص</span>
                  <button
                    type="button"
                    onClick={() => setAnimReplayKey((k) => k + 1)}
                    className="text-cyan-400 hover:text-cyan-300 font-bold cursor-pointer"
                  >
                    إعادة تشغيل الحركة ↻
                  </button>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                  {TEXT_ANIMATION_OPTIONS.map((anim) => {
                    const active = draftAnim === anim.id;
                    return (
                      <button
                        key={anim.id}
                        type="button"
                        onClick={() => {
                          audioService.playClickSound();
                          setDraftAnim(anim.id);
                          if (selectedOverlay) {
                            updateSelectedOverlayField({ animation: anim.id });
                          }
                        }}
                        className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          active
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-black'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                        }`}
                      >
                        <i className={`fa-solid ${anim.icon} text-[10px]`} />
                        <span>{anim.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Font, Style, Position & Color */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div className="space-y-1.5">
                  <span className="text-[11px] text-neutral-400 block">الخط والموضع</span>
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {FONT_OPTIONS.map((font) => (
                      <button
                        key={font}
                        type="button"
                        onClick={() => {
                          setDraftFont(font);
                          if (selectedOverlay) updateSelectedOverlayField({ fontFamily: font });
                        }}
                        style={{ fontFamily: `"${font}", sans-serif` }}
                        className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                          draftFont === font
                            ? 'bg-white text-black border-white'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-300'
                        }`}
                      >
                        {font}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { label: 'أعلى', y: 24 },
                      { label: 'وسط', y: 50 },
                      { label: 'أسفل', y: 76 },
                    ].map((pos) => (
                      <button
                        key={pos.label}
                        type="button"
                        onClick={() => {
                          setDraftYPercent(pos.y);
                          if (selectedOverlay) updateSelectedOverlayField({ yPercent: pos.y });
                        }}
                        className={`min-h-[32px] rounded-lg border text-[11px] font-bold cursor-pointer ${
                          Math.abs(draftYPercent - pos.y) <= 10
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] text-neutral-400 block">الخلفية واللون والحجم</span>
                  <div className="grid grid-cols-4 gap-1">
                    {BG_STYLE_OPTIONS.map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => {
                          setDraftBgStyle(bg.id);
                          if (selectedOverlay) updateSelectedOverlayField({ bgStyle: bg.id });
                        }}
                        className={`min-h-[32px] px-1 rounded-lg border text-[10px] font-bold cursor-pointer truncate ${
                          draftBgStyle === bg.id
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                        }`}
                      >
                        {bg.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1.5">
                      {COLOR_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => {
                            setDraftColor(hex);
                            if (selectedOverlay) updateSelectedOverlayField({ color: hex });
                          }}
                          style={{ backgroundColor: hex }}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                            draftColor === hex ? 'border-cyan-400 scale-110' : 'border-neutral-700'
                          }`}
                          aria-label={`لون ${hex}`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-neutral-300 tabular-nums">
                      <span>{draftFontSize}px</span>
                      <input
                        type="range"
                        min={14}
                        max={34}
                        value={draftFontSize}
                        onChange={(e) => {
                          const sz = Number(e.target.value);
                          setDraftFontSize(sz);
                          if (selectedOverlay) updateSelectedOverlayField({ fontSize: sz });
                        }}
                        className="w-20 accent-cyan-400 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION 3: ARTISTIC TEMPLATES (القوالب الفنية) */}
            <section
              ref={templatesSectionRef}
              onMouseEnter={() => setActiveFocusSection('templates')}
              className="rounded-2xl bg-neutral-900/75 border border-neutral-800 p-3.5 space-y-3 scroll-mt-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
                    <i className="fa-solid fa-layer-group text-xs" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white">القوالب الفنية الجاهزة</h3>
                    <p className="text-[11px] text-neutral-400">تدرج لوني + حركة كاميرا متناغمة بضغطة واحدة</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ARTISTIC_TEMPLATES.map((tpl) => {
                  const isActive = activeTemplateId === tpl.id;
                  const filterObj = BUILTIN_FILTERS.find((f) => f.id === tpl.filterId);
                  return (
                    <div
                      key={tpl.id}
                      className={`p-2.5 rounded-2xl border transition-all flex flex-col justify-between gap-2.5 ${
                        isActive
                          ? 'bg-neutral-900 border-cyan-400 shadow-[0_0_20px_rgba(34,211,238,0.16)]'
                          : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-14 h-16 rounded-xl overflow-hidden border border-neutral-800 shrink-0 bg-black relative">
                          {previewSrc ? (
                            <img
                              src={primaryClip?.posterUrl || previewSrc}
                              alt={tpl.title}
                              style={{ filter: filterObj?.baseFilter || 'none' }}
                              className="w-full h-full object-cover"
                            />
                          ) : null}
                          <span
                            style={{ backgroundColor: tpl.accentHex }}
                            className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[9px] font-black text-black"
                          >
                            {tpl.badge}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-black text-white truncate">{tpl.title}</div>
                          <div className="text-[11px] text-neutral-400 leading-snug mt-0.5">
                            {tpl.subtitle}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleApplyTemplate(tpl, false)}
                          className={`flex-1 min-h-[36px] rounded-xl text-[11px] font-black cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-cyan-500 text-black'
                              : 'bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white'
                          }`}
                        >
                          {isActive ? 'مطبق حالياً ✓' : 'تطبيق المظهر'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyTemplate(tpl, true)}
                          className="min-h-[36px] px-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          title="تطبيق القالب مع إضافة النص المقترح"
                        >
                          + مع نص
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Microphone Permission Modal */}
      {isPermissionModalOpen && (
        <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-neutral-900 border border-neutral-700 p-4 space-y-3 text-right">
            <h4 className="text-sm font-black text-white">إذن الميكروفون مطلوب</h4>
            <p className="text-xs text-neutral-300 leading-relaxed">
              لتسجيل التعليق الصوتي في مساحة الإبداع، فعّل إذن الميكروفون من إعدادات المتصفح ثم اضغط إعادة المحاولة.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closePermissionModal}
                className="min-h-[36px] px-3 rounded-xl bg-neutral-800 text-neutral-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={requestMicrophoneAccess}
                className="min-h-[36px] px-3.5 rounded-xl bg-cyan-500 text-black text-xs font-black cursor-pointer"
              >
                طلب الإذن الآن
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
