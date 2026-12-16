import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  VideoPost,
  TextOverlayItem,
  CanvasElementItem,
  StudioClip,
  AutoCaptionItem,
  StudioAudioEngineering,
  PipOverlayConfig,
  SariPostCategory,
  SariPostVisibilityId,
  UserProfile,
  GpsStoreVerification,
  ProductItem,
  ProductCategory,
  VisualEffectLayer,
} from "../types.ts";
import {
  SARI_PLATFORM_CATEGORIES,
  SariPostCreationConfig,
  getCategoryMeta,
  validateAndPublishPost,
} from "../config/sariPlatformConfig.ts";
import {
  savePublishedMarketOffer,
  saveVerifiedStoreLocation,
} from "../data/marketUserOffers.ts";
import { auditComplianceText } from "./SariZeroBanEngine.tsx";
import { SariXBrandEmblem } from "./SariXBrandEmblem.tsx";
import { SARI_NEUTRAL_AVATAR } from "../utils/avatarUtils.ts";
import { aiService } from "../services/aiService.ts";
import { audioService } from "../services/audioService.ts";
import {
  readAudioDurationFromUrl,
  isPlayableVideoClip,
  isVideoMediaUrl,
} from "../services/waveformService.ts";
import {
  ORIGINAL_AUDIO_DEFAULT_TITLE,
  cloneAudioEngineering,
  fileToPlayableAudioUrl,
  resolveLibraryTrackAudioUrl,
  resolvePublishedMusicTitle,
} from "../utils/videoAudioEngine.ts";
import { CameraBottomBar, StudioMainMode, CaptureDurationMode } from "./CameraBottomBar.tsx";
import { MediaGalleryPortal } from "./studio/MediaGalleryPortal.tsx";
import { TimelineEditingSuite, ExportQualityOption } from "./studio/TimelineEditingSuite.tsx";
import { CreativeSpacePanel } from "./studio/CreativeSpacePanel.tsx";
import { PublishPostScreen } from "./studio/PublishPostScreen.tsx";
import { InteractiveCanvasStudio } from "./studio/InteractiveCanvasStudio.tsx";
import { DEFAULT_FX_OVERLAY_STATE, FxOverlayState } from "./studio/fxOverlayEngine.ts";
import {
  AUDIO_LIBRARY_TRACKS,
  AspectRatioOption,
  BUILTIN_FILTERS,
  CINEMATIC_PUBLISH_FILTERS,
  DOWNLOADABLE_FILTER_PACKS,
  ENTRY_ANIMATIONS,
  LibraryTrack,
  StudioDraft,
  clearActiveProjectDraft,
  clearAllStudioDrafts,
  deleteStudioDraft,
  duplicateStudioDraft,
  loadActiveProjectDraft,
  loadInstalledFilterIds,
  loadStudioDrafts,
  renameStudioDraft,
  saveActiveProjectDraft,
  saveInstalledFilterId,
  saveStudioDraft,
  scaleCssFilterIntensity,
  upsertAutoExitDraft,
} from "./studio/studioData.ts";

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile?: UserProfile;
  onReturnHome?: () => void;
  onPublish: (newPost: VideoPost) => void;
  onOpenLiveStream?: () => void;
}

type StudioStep = "camera" | "gallery" | "studio" | "creative_space" | "publish";
type HudStyle = "amg_hud" | "porsche_chrono" | "lambo_corsa" | "none";
type EffectsSubTab = "all" | "filters" | "adjust" | "cutout" | "autocut";
type CutoutBackdrop = "none" | "studio_dark" | "riyadh_night" | "cyan_neon" | "desert_sunset";

interface CameraUndoSnapshot {
  activeFilterId: string;
  filterIntensity: number;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  shadows: number;
  cutoutBackdrop: CutoutBackdrop;
  activeHud: HudStyle;
  videoSpeed: string;
  musicTitle: string;
  overlayStickers: { id: string; content: string; type: "emoji" | "sticker"; icon?: string; color?: string }[];
  textOverlays: TextOverlayItem[];
  canvasElements: CanvasElementItem[];
}

const getAnimationClass = (anim: TextOverlayItem["animation"]) => {
  switch (anim) {
    case "slide":
      return "animate-text-slide";
    case "fade":
      return "animate-text-fade";
    case "shake":
      return "animate-text-shake";
    case "glow":
      return "animate-text-glow";
    case "bounce":
      return "animate-text-bounce";
    case "zoom_pulse":
      return "animate-text-zoom-pulse";
    default:
      return "";
  }
};

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  isOpen,
  onClose,
  userProfile,
  onReturnHome,
  onPublish,
  onOpenLiveStream,
}) => {
  const initialDraftRef = useRef<StudioDraft | null | undefined>(undefined);
  if (initialDraftRef.current === undefined) {
    initialDraftRef.current = loadActiveProjectDraft();
  }
  const initialDraft = initialDraftRef.current;

  const [studioStep, setStudioStep] = useState<StudioStep>("camera");
  const [mainMode, setMainMode] = useState<StudioMainMode>("camera");
  const [durationMode, setDurationMode] = useState<CaptureDurationMode>("video");

  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isShutterFlashing, setIsShutterFlashing] = useState(false);
  const [postRecordingModalOpen, setPostRecordingModalOpen] = useState(false);
  const [pendingRecordedClip, setPendingRecordedClip] = useState<StudioClip | null>(null);

  const [isEffectsDrawerOpen, setIsEffectsDrawerOpen] = useState(false);
  const [effectsSubTab, setEffectsSubTab] = useState<EffectsSubTab>("all");
  const [isHudDrawerOpen, setIsHudDrawerOpen] = useState(false);
  const [isAudioDrawerOpen, setIsAudioDrawerOpen] = useState(false);
  const [isTextStudioOpen, setIsTextStudioOpen] = useState(false);

  const [isFlashActive, setIsFlashActive] = useState(false);
  const [timerDelay, setTimerDelay] = useState<0 | 3 | 10>(0);
  const [countdownRemaining, setCountdownRemaining] = useState<number | null>(null);
  const [activeCamAngle, setActiveCamAngle] = useState<"cockpit" | "exhaust" | "track">("cockpit");
  const [currentFacingMode, setCurrentFacingMode] = useState<"environment" | "user">("environment");
  const [hasLiveCameraStream, setHasLiveCameraStream] = useState<boolean>(false);
  const [hasFirstVideoFrame, setHasFirstVideoFrame] = useState<boolean>(false);
  const [cameraPermissionGranted, setCameraPermissionGranted] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("sari_x_user_permissions");
      if (saved) return JSON.parse(saved).camera ?? true;
    } catch {
      // Ignore storage error
    }
    return true;
  });
  const [isFlippingCamera, setIsFlippingCamera] = useState<boolean>(false);
  const [cameraPermissionError, setCameraPermissionError] = useState<string | null>(null);
  const [isPermissionBannerDismissed, setIsPermissionBannerDismissed] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [zoomBounds, setZoomBounds] = useState<{
    min: number;
    max: number;
    hardwareSupported: boolean;
  }>({ min: 1, max: 5, hardwareSupported: false });
  const [isCameraStabilized, setIsCameraStabilized] = useState<boolean>(true);
  const [cameraFramingMode, setCameraFramingMode] = useState<"cover" | "contain">("cover");

  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const fallbackPreviewImgRef = useRef<HTMLImageElement | null>(null);
  const zoomReadoutRef = useRef<HTMLSpanElement | null>(null);
  const zoomSliderInputRef = useRef<HTMLInputElement | null>(null);
  const liveCameraStreamRef = useRef<MediaStream | null>(null);
  const activeAudioStreamRef = useRef<MediaStream | null>(null);
  const cameraRequestIdRef = useRef<number>(0);
  const countdownTimerRef = useRef<number | null>(null);
  const isStoppingRecordingRef = useRef<boolean>(false);
  const compositeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const compositeRafRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const facingModeRef = useRef<"environment" | "user">("environment");
  const isRecordingPausedRef = useRef<boolean>(false);
  const fallbackImgRef = useRef<HTMLImageElement | null>(null);
  const selectedPhotoRef = useRef<string>("");
  const zoomLevelRef = useRef<number>(1);
  const hardwareZoomSupportedRef = useRef<boolean>(false);
  const zoomBoundsRef = useRef<{ min: number; max: number }>({ min: 1, max: 5 });
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchBaseZoomRef = useRef<number>(1);
  const singleDragStartYRef = useRef<number | null>(null);
  const singleDragBaseZoomRef = useRef<number>(1);
  const singleDragActiveRef = useRef<boolean>(false);
  const lastHardwareZoomAtRef = useRef<number>(0);
  const pendingHardwareZoomRef = useRef<number | null>(null);
  const hardwareZoomTimerRef = useRef<number | null>(null);
  const zoomStateSyncTimerRef = useRef<number | null>(null);
  const zoomRafRef = useRef<number | null>(null);
  const combinedFilterStyleRef = useRef<string>("none");
  const cameraFramingModeRef = useRef<"cover" | "contain">("cover");
  facingModeRef.current = currentFacingMode;
  isRecordingPausedRef.current = isRecordingPaused;
  cameraFramingModeRef.current = cameraFramingMode;

  const [activeHud, setActiveHud] = useState<HudStyle>("amg_hud");
  const [simulatedSpeed, setSimulatedSpeed] = useState<number>(142);
  const [simulatedRpm, setSimulatedRpm] = useState<number>(6800);

  const [audioSearch, setAudioSearch] = useState("");
  const [musicTitle, setMusicTitle] = useState(
    initialDraft?.musicTitle || ORIGINAL_AUDIO_DEFAULT_TITLE
  );
  const [previewingTrackId, setPreviewingTrackId] = useState<string | null>(null);
  const [localAudioUrl, setLocalAudioUrl] = useState<string | null>(null);
  const [localAudioName, setLocalAudioName] = useState<string | null>(null);
  const [targetReplaceAudioLayerId, setTargetReplaceAudioLayerId] = useState<string | null>(null);
  const [audioEngineering, setAudioEngineering] = useState<StudioAudioEngineering>(
    initialDraft?.audioEngineering || {
      originalMuted: false,
      originalVolume: 100,
      addedAudioVolume: 90,
      extractedAudioTrackName: null,
      voiceEnhanced: false,
      noiseReduction: false,
      voiceoverVolume: 100,
      voiceoverTracks: [],
      audioLayers: [],
    }
  );
  const localAudioElRef = useRef<HTMLAudioElement | null>(null);
  const libraryPreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const localAudioInputRef = useRef<HTMLInputElement>(null);

  const [textOverlays, setTextOverlays] = useState<TextOverlayItem[]>(
    initialDraft?.textOverlays ?? []
  );
  const [selectedTextId, setSelectedTextId] = useState<string | null>(
    initialDraft?.textOverlays?.[0]?.id || null
  );
  const [canvasElements, setCanvasElements] = useState<CanvasElementItem[]>(
    initialDraft?.canvasElements || []
  );
  const [autoCaptions, setAutoCaptions] = useState<AutoCaptionItem[]>(
    initialDraft?.autoCaptions || []
  );

  const [activeFilterId, setActiveFilterId] = useState<string>(
    initialDraft?.activeFilterId || "original"
  );
  const [filterIntensity, setFilterIntensity] = useState<number>(
    initialDraft?.filterIntensity ?? 100
  );
  const [visualEffectLayers, setVisualEffectLayers] = useState<VisualEffectLayer[]>(
    initialDraft?.visualEffectLayers || []
  );
  const [studioResolvedFilterCss, setStudioResolvedFilterCss] = useState<string | null>(null);
  const [installedFilterIds, setInstalledFilterIds] = useState<string[]>(() => loadInstalledFilterIds());
  const [brightness, setBrightness] = useState<number>(initialDraft?.brightness ?? 100);
  const [contrast, setContrast] = useState<number>(initialDraft?.contrast ?? 100);
  const [saturation, setSaturation] = useState<number>(initialDraft?.saturation ?? 100);
  const [shadows, setShadows] = useState<number>(initialDraft?.shadows ?? 20);
  const [warmth, setWarmth] = useState<number>(initialDraft?.warmth ?? 0);
  const [cutoutBackdrop, setCutoutBackdrop] = useState<CutoutBackdrop>("none");

  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption["id"]>(
    initialDraft?.aspectRatio || "9:16"
  );
  const [exportQuality, setExportQuality] = useState<ExportQualityOption>(
    initialDraft?.exportQuality || "1080P"
  );
  const [scale, setScale] = useState<number>(initialDraft?.scale ?? 100);
  const [rotation, setRotation] = useState<number>(initialDraft?.rotation ?? 0);
  const [flipH, setFlipH] = useState<boolean>(initialDraft?.flipH ?? false);
  const [flipV, setFlipV] = useState<boolean>(initialDraft?.flipV ?? false);
  const [motionBlur, setMotionBlur] = useState<number>(initialDraft?.motionBlur ?? 0);
  const [entryAnimation, setEntryAnimation] = useState<string>(
    initialDraft?.entryAnimation || "none"
  );
  const [fxOverlay, setFxOverlay] = useState<FxOverlayState>(
    initialDraft?.fxOverlay ?? DEFAULT_FX_OVERLAY_STATE
  );

  const [studioClips, setStudioClips] = useState<StudioClip[]>(
    initialDraft?.clips ?? [
      {
        id: "init-clip-1",
        title: "استوديو ساري X",
        url: "/src/assets/images/clean_media_studio_1795292281651.jpg",
        mediaType: "image",
        durationSec: 6,
        trimStartSec: 0,
        trimEndSec: 6,
        transitionAfter: "fade",
      },
    ]
  );
  const [overlayPipUrl, setOverlayPipUrl] = useState<string | null>(
    initialDraft?.overlayPipUrl ?? null
  );
  const [pipOverlay, setPipOverlay] = useState<PipOverlayConfig | null>(
    initialDraft?.pipOverlay ?? null
  );
  const [drafts, setDrafts] = useState<StudioDraft[]>(() => loadStudioDrafts());
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string | null>(
    initialDraft?.savedAt || null
  );
  const skipNextAutoSaveRef = useRef<boolean>(false);
  const freshEmptyProjectRef = useRef<boolean>(false);

  const [postCategory, setPostCategory] = useState<SariPostCategory>("general_feed");
  const [model, setModel] = useState(initialDraft?.model || "سيارة رياضية هجينة — أداء رياضي عالٍ");
  const [horsepower, setHorsepower] = useState(initialDraft?.horsepower || "1063 HP");
  const [acceleration, setAcceleration] = useState(initialDraft?.acceleration || "0-100 في 2.9 ث");
  const [caption, setCaption] = useState(
    initialDraft?.caption ??
      "تجربة قيادة سيارة رياضية هجينة بأداء رياضي عالٍ 🔥 حضور استثنائي في شوارع العاصمة #ساري_X #أداء_عالٍ #اكسبلور"
  );
  const [privacy, setPrivacy] = useState<SariPostVisibilityId>("global_explore");
  const [taggedUsers, setTaggedUsers] = useState<string[]>([]);
  const [locationName, setLocationName] = useState<string>("");
  const [gpsVerification, setGpsVerification] = useState<GpsStoreVerification | null>(null);
  const [isFetchingGps, setIsFetchingGps] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [publishAsStoreOffer, setPublishAsStoreOffer] = useState<boolean>(false);
  const [storeName, setStoreName] = useState<string>(() =>
    userProfile?.name ? userProfile.name + " — متجر مستقل" : "متجر ساري X المستقل"
  );
  const [offerPriceSAR, setOfferPriceSAR] = useState<string>("1500");
  const [allowDuet, setAllowDuet] = useState<boolean>(true);
  const [scheduledAt, setScheduledAt] = useState<string | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<string>(
    initialDraft?.clips?.[0]?.url || "/src/assets/images/clean_media_studio_1795292281651.jpg"
  );

  const [isAutoCutApplied, setIsAutoCutApplied] = useState(false);

  const [textContent, setTextContent] = useState("اكتشف أحدث العروض والمنتجات الإبداعية في السوق المفتوح ساري X ✨");
  const [textBgStyle, setTextBgStyle] = useState<"carbon" | "amg_cyan" | "sunset" | "emerald">("amg_cyan");

  const [videoSpeed, setVideoSpeed] = useState<string>(initialDraft?.videoSpeed || "1.0x");
  const [activeAIMotion, setActiveAIMotion] = useState<string | null>("horizon_stabilize");
  const [isAITrackingActive, setIsAITrackingActive] = useState<boolean>(false);
  const [directorMotionClass, setDirectorMotionClass] = useState<string>("");

  const [overlayStickers, setOverlayStickers] = useState<
    { id: string; content: string; type: "emoji" | "sticker"; icon?: string; color?: string }[]
  >([
    { id: "initial-1", content: "Mercedes Star", type: "sticker", icon: "fa-star", color: "text-cyan-400" },
  ]);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const MAX_SAFE_RECORDING_SECONDS = 600;
  const maxSeconds = MAX_SAFE_RECORDING_SECONDS;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2600);
  };

  const [cameraHistoryPast, setCameraHistoryPast] = useState<CameraUndoSnapshot[]>([]);
  const cameraCommittedRef = useRef<{ json: string; data: CameraUndoSnapshot } | null>(null);
  const isCameraRestoringRef = useRef(false);
  const cameraLastMetaRef = useRef<{ key: string | null; atTs: number }>({ key: null, atTs: 0 });

  const currentCameraSnapshot = useMemo<CameraUndoSnapshot>(
    () => ({
      activeFilterId,
      filterIntensity,
      brightness,
      contrast,
      saturation,
      warmth,
      shadows,
      cutoutBackdrop,
      activeHud,
      videoSpeed,
      musicTitle,
      overlayStickers: overlayStickers.map((s) => ({ ...s })),
      textOverlays: textOverlays.map((t) => ({ ...t })),
      canvasElements: canvasElements.map((e) => ({ ...e })),
    }),
    [
      activeFilterId,
      filterIntensity,
      brightness,
      contrast,
      saturation,
      warmth,
      shadows,
      cutoutBackdrop,
      activeHud,
      videoSpeed,
      musicTitle,
      overlayStickers,
      textOverlays,
      canvasElements,
    ]
  );

  useEffect(() => {
    if (!isOpen) return;
    const onHardwareBack = (e: Event) => {
      if (e.defaultPrevented) return;
      if (isTextStudioOpen) {
        e.preventDefault();
        setIsTextStudioOpen(false);
        return;
      }
      if (isAudioDrawerOpen) {
        e.preventDefault();
        setIsAudioDrawerOpen(false);
        return;
      }
      if (isEffectsDrawerOpen) {
        e.preventDefault();
        setIsEffectsDrawerOpen(false);
        return;
      }
      if (isHudDrawerOpen) {
        e.preventDefault();
        setIsHudDrawerOpen(false);
        return;
      }
      if (postRecordingModalOpen) {
        e.preventDefault();
        setPostRecordingModalOpen(false);
        return;
      }
      if (studioStep === "publish") {
        e.preventDefault();
        setStudioStep("studio");
        return;
      }
      if (studioStep === "studio") {
        e.preventDefault();
        setStudioStep("camera");
      }
    };
    window.addEventListener("sari:hardware-back", onHardwareBack);
    return () => window.removeEventListener("sari:hardware-back", onHardwareBack);
  }, [
    isOpen,
    isTextStudioOpen,
    isAudioDrawerOpen,
    isEffectsDrawerOpen,
    isHudDrawerOpen,
    postRecordingModalOpen,
    studioStep,
  ]);

  useEffect(() => {
    if (studioStep !== "camera" || isRecording) {
      cameraCommittedRef.current = null;
      return;
    }
    const json = JSON.stringify(currentCameraSnapshot);
    if (!cameraCommittedRef.current) {
      cameraCommittedRef.current = { json, data: currentCameraSnapshot };
      return;
    }
    if (isCameraRestoringRef.current) {
      cameraCommittedRef.current = { json, data: currentCameraSnapshot };
      cameraLastMetaRef.current = { key: null, atTs: 0 };
      isCameraRestoringRef.current = false;
      return;
    }
    const prevCommitted = cameraCommittedRef.current;
    if (prevCommitted.json === json) return;

    const now = Date.now();
    const keys = Object.keys(currentCameraSnapshot) as (keyof CameraUndoSnapshot)[];
    const changedKeys = keys.filter(
      (k) => JSON.stringify(prevCommitted.data[k]) !== JSON.stringify(currentCameraSnapshot[k])
    );
    const sliderKeys = new Set<string>([
      "filterIntensity",
      "brightness",
      "contrast",
      "saturation",
      "warmth",
      "shadows",
    ]);
    const canCoalesce =
      changedKeys.length === 1 &&
      sliderKeys.has(changedKeys[0]) &&
      cameraLastMetaRef.current.key === changedKeys[0] &&
      now - cameraLastMetaRef.current.atTs < 450;

    if (canCoalesce) {
      cameraCommittedRef.current = { json, data: currentCameraSnapshot };
      cameraLastMetaRef.current.atTs = now;
      return;
    }

    setCameraHistoryPast((past) => [...past.slice(-29), prevCommitted.data]);
    cameraCommittedRef.current = { json, data: currentCameraSnapshot };
    cameraLastMetaRef.current = {
      key: changedKeys.length === 1 && sliderKeys.has(changedKeys[0]) ? changedKeys[0] : null,
      atTs: now,
    };
  }, [currentCameraSnapshot, studioStep, isRecording]);

  const handleCameraUndo = () => {
    if (cameraHistoryPast.length === 0) return;
    audioService.playClickSound();
    const prev = cameraHistoryPast[cameraHistoryPast.length - 1];
    isCameraRestoringRef.current = true;
    setCameraHistoryPast((p) => p.slice(0, -1));
    setStudioResolvedFilterCss(null);
    setActiveFilterId(prev.activeFilterId);
    setFilterIntensity(prev.filterIntensity);
    setBrightness(prev.brightness);
    setContrast(prev.contrast);
    setSaturation(prev.saturation);
    setWarmth(prev.warmth);
    setShadows(prev.shadows);
    setCutoutBackdrop(prev.cutoutBackdrop);
    setActiveHud(prev.activeHud);
    setVideoSpeed(prev.videoSpeed);
    setMusicTitle(prev.musicTitle);
    setOverlayStickers(prev.overlayStickers.map((s) => ({ ...s })));
    setTextOverlays(prev.textOverlays.map((t) => ({ ...t })));
    setCanvasElements(prev.canvasElements.map((e) => ({ ...e })));
    showToast("تم التراجع خطوة للخلف ↶ (" + (cameraHistoryPast.length - 1) + " متبقية)");
  };

  useEffect(() => {
    if (!isRecording) {
      setSimulatedSpeed(142);
      setSimulatedRpm(6800);
      return;
    }
    if (isRecordingPaused) {
      return;
    }
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => Math.min(MAX_SAFE_RECORDING_SECONDS, prev + 1));
      setSimulatedSpeed((prev) => Math.min(330, prev + Math.floor(Math.random() * 8) + 2));
      setSimulatedRpm(5000 + Math.floor(Math.random() * 3200));
    }, 1000);
    return () => clearInterval(interval);
  }, [isRecording, isRecordingPaused]);

  useEffect(() => {
    if (isRecording && elapsedSeconds >= MAX_SAFE_RECORDING_SECONDS) {
      handleStopRecording(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRecording, elapsedSeconds]);

  const stopCameraVideoTracks = () => {
    if (liveCameraStreamRef.current) {
      liveCameraStreamRef.current.getTracks().forEach((t) => t.stop());
      liveCameraStreamRef.current = null;
    }
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    setHasLiveCameraStream(false);
    setHasFirstVideoFrame(false);
  };

  const stopAllCameraAndRecorderResources = () => {
    cameraRequestIdRef.current += 1;
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
      setCountdownRemaining(null);
    }
    if (hardwareZoomTimerRef.current !== null) {
      window.clearTimeout(hardwareZoomTimerRef.current);
      hardwareZoomTimerRef.current = null;
    }
    if (zoomStateSyncTimerRef.current !== null) {
      window.clearTimeout(zoomStateSyncTimerRef.current);
      zoomStateSyncTimerRef.current = null;
    }
    if (zoomRafRef.current !== null) {
      window.cancelAnimationFrame(zoomRafRef.current);
      zoomRafRef.current = null;
    }
    if (compositeRafRef.current !== null) {
      cancelAnimationFrame(compositeRafRef.current);
      compositeRafRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    stopCameraVideoTracks();
    if (activeAudioStreamRef.current) {
      activeAudioStreamRef.current.getTracks().forEach((t) => t.stop());
      activeAudioStreamRef.current = null;
    }
  };

  const readSavedPermissions = (): { camera: boolean; audio: boolean } => {
    try {
      const saved = localStorage.getItem("sari_x_user_permissions");
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          camera: parsed.camera ?? true,
          audio: parsed.audio ?? true,
        };
      }
    } catch {
      // Ignore storage error
    }
    return { camera: true, audio: true };
  };

  const grantCameraPermissionAndStart = async () => {
    audioService.playClickSound();
    try {
      const saved = localStorage.getItem("sari_x_user_permissions");
      const prev = saved ? JSON.parse(saved) : {};
      localStorage.setItem(
        "sari_x_user_permissions",
        JSON.stringify({ ...prev, camera: true, audio: prev.audio ?? true })
      );
    } catch {
      // Ignore storage error
    }
    setCameraPermissionGranted(true);
    setCameraPermissionError(null);
    setIsPermissionBannerDismissed(false);

    const stream = await ensureCameraStream(facingModeRef.current, true, false);
    if (stream) {
      showToast("تم تفعيل عدسة الكاميرا بنجاح 📷");
    } else {
      setIsPermissionBannerDismissed(false);
    }
  };

  const ensureCameraStream = async (
    mode: "environment" | "user" = "environment",
    notifyOnError = false,
    forceOverrideOnDeny = false
  ): Promise<MediaStream | null> => {
    const appPerms = readSavedPermissions();
    setCameraPermissionGranted(appPerms.camera);

    if (!appPerms.camera && !forceOverrideOnDeny) {
      stopCameraVideoTracks();
      setIsPermissionBannerDismissed(false);
      setCameraPermissionError("إذن الكاميرا معطّل في الإعدادات — اضغط لتفعيله الآن.");
      return null;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setHasLiveCameraStream(false);
      setHasFirstVideoFrame(false);
      setCameraPermissionError("المتصفح لا يدعم فتح الكاميرا المباشرة.");
      return null;
    }

    const videoElement =
      cameraVideoRef.current ||
      (document.getElementById("sari-camera-preview") as HTMLVideoElement | null);

    if (!videoElement) {
      return null;
    }

    const requestId = ++cameraRequestIdRef.current;

    try {
      if (liveCameraStreamRef.current) {
        liveCameraStreamRef.current.getVideoTracks().forEach((t) => t.stop());
        liveCameraStreamRef.current = null;
      }

      const existingLiveAudio = activeAudioStreamRef.current
        ?.getAudioTracks()
        .some((t) => t.readyState === "live" && t.enabled);
      const needAudio = appPerms.audio && !existingLiveAudio;
      const highQualityAudioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        sampleRate: { ideal: 48000 },
        channelCount: { ideal: 1 },
      };
      let rawStream: MediaStream | null = null;

      try {
        rawStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1080, min: 720 },
            height: { ideal: 1920, min: 1080 },
            frameRate: { ideal: 30, min: 24 },
          },
          audio: needAudio ? highQualityAudioConstraints : false,
        });
      } catch (primaryErr) {
        const errName = primaryErr instanceof DOMException ? primaryErr.name : "";
        if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
          throw primaryErr;
        }
        try {
          rawStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
              frameRate: { ideal: 30, min: 20 },
            },
            audio: needAudio,
          });
        } catch {
          try {
            rawStream = await navigator.mediaDevices.getUserMedia({
              video: {
                facingMode: { ideal: mode },
                frameRate: { ideal: 30 },
              },
              audio: false,
            });
          } catch {
            rawStream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          }
        }
      }

      if (!rawStream) {
        setHasLiveCameraStream(false);
        setHasFirstVideoFrame(false);
        return null;
      }

      if (requestId !== cameraRequestIdRef.current) {
        rawStream.getTracks().forEach((t) => t.stop());
        return null;
      }

      const audioTracks = rawStream.getAudioTracks();
      if (audioTracks.length > 0 && !existingLiveAudio) {
        audioTracks.forEach((t) => {
          t.enabled = true;
        });
        if (activeAudioStreamRef.current) {
          activeAudioStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        activeAudioStreamRef.current = new MediaStream(audioTracks);
      }

      const videoOnlyStream = new MediaStream(rawStream.getVideoTracks());
      liveCameraStreamRef.current = videoOnlyStream;

      videoElement.style.width = "100%";
      videoElement.style.height = "100%";
      videoElement.style.objectFit = cameraFramingModeRef.current;
      videoElement.style.transform = (mode === "user" ? "scaleX(-1) " : "") + "scale(1) translateZ(0)";
      videoElement.style.backfaceVisibility = "hidden";
      videoElement.style.willChange = "transform";

      const primaryVideoTrack = videoOnlyStream.getVideoTracks()[0];
      if (primaryVideoTrack) {
        primaryVideoTrack.onended = () => {
          if (liveCameraStreamRef.current === videoOnlyStream) {
            setHasLiveCameraStream(false);
            setHasFirstVideoFrame(false);
          }
        };
      }
      const trackCaps = primaryVideoTrack?.getCapabilities
        ? (primaryVideoTrack.getCapabilities() as MediaTrackCapabilities & {
            zoom?: { min: number; max: number; step?: number };
            focusMode?: string[];
            exposureMode?: string[];
          })
        : null;

      if (primaryVideoTrack && trackCaps) {
        const focusSupported = Array.isArray(trackCaps.focusMode) && trackCaps.focusMode.includes("continuous");
        const exposureSupported = Array.isArray(trackCaps.exposureMode) && trackCaps.exposureMode.includes("continuous");
        if (focusSupported || exposureSupported) {
          const adv: Record<string, unknown>[] = [];
          if (focusSupported) adv.push({ focusMode: "continuous" });
          if (exposureSupported) adv.push({ exposureMode: "continuous" });
          primaryVideoTrack.applyConstraints({ advanced: adv as MediaTrackConstraintSet[] }).catch(() => {});
        }
      }

      if (
        trackCaps?.zoom &&
        typeof trackCaps.zoom.min === "number" &&
        typeof trackCaps.zoom.max === "number" &&
        trackCaps.zoom.max > trackCaps.zoom.min
      ) {
        const minZ = Math.max(0.5, trackCaps.zoom.min);
        const maxZ = Math.min(8, trackCaps.zoom.max);
        const naturalZ = Math.min(Math.max(1, minZ), maxZ);
        hardwareZoomSupportedRef.current = true;
        zoomBoundsRef.current = { min: minZ, max: maxZ };
        setZoomBounds({ min: minZ, max: maxZ, hardwareSupported: true });
        zoomLevelRef.current = naturalZ;
        setZoomLevel(naturalZ);
        if (zoomSliderInputRef.current) zoomSliderInputRef.current.value = String(naturalZ);
        if (zoomReadoutRef.current) zoomReadoutRef.current.textContent = naturalZ.toFixed(1) + "x";
        primaryVideoTrack
          .applyConstraints({ advanced: [{ zoom: naturalZ } as MediaTrackConstraintSet] })
          .catch(() => {});
      } else {
        hardwareZoomSupportedRef.current = false;
        zoomBoundsRef.current = { min: 1, max: 5 };
        setZoomBounds({ min: 1, max: 5, hardwareSupported: false });
        zoomLevelRef.current = 1;
        setZoomLevel(1);
        if (zoomSliderInputRef.current) zoomSliderInputRef.current.value = "1";
        if (zoomReadoutRef.current) zoomReadoutRef.current.textContent = "1.0x";
      }

      videoElement.muted = true;
      videoElement.playsInline = true;
      videoElement.autoplay = true;
      videoElement.srcObject = videoOnlyStream;

      try {
        await videoElement.play();
      } catch {
        await new Promise<void>((resolve) => {
          const onReady = () => {
            videoElement.play().catch(() => {}).finally(resolve);
          };
          videoElement.addEventListener("loadedmetadata", onReady, { once: true });
          window.setTimeout(resolve, 400);
        });
      }

      if (requestId !== cameraRequestIdRef.current) {
        videoOnlyStream.getTracks().forEach((t) => t.stop());
        return null;
      }

      const trackLive = primaryVideoTrack?.readyState === "live";
      setHasLiveCameraStream(trackLive);
      if (trackLive || (videoElement.readyState >= 2 && videoElement.videoWidth > 0)) {
        setHasFirstVideoFrame(true);
      }
      setCameraPermissionGranted(true);
      setCameraPermissionError(null);
      setIsPermissionBannerDismissed(true);
      return videoOnlyStream;
    } catch {
      if (requestId !== cameraRequestIdRef.current) {
        return null;
      }
      setHasLiveCameraStream(false);
      setHasFirstVideoFrame(false);
      if (forceOverrideOnDeny) {
        setCameraPermissionGranted(true);
        setCameraPermissionError(null);
        setIsPermissionBannerDismissed(true);
        return null;
      }
      const errMsg =
        "لم يتم السماح بالكاميرا أو الكاميرا غير متاحة حالياً. فعّل إذن الكاميرا والميكروفون من إعدادات المتصفح/الجهاز ثم اضغط إعادة المحاولة.";
      setIsPermissionBannerDismissed(false);
      setCameraPermissionError(errMsg);
      if (notifyOnError) {
        showToast(errMsg);
      }
      return null;
    }
  };

  const flushHardwareZoomConstraint = (targetZoom: number) => {
    if (!hardwareZoomSupportedRef.current || !liveCameraStreamRef.current) return;
    const track = liveCameraStreamRef.current.getVideoTracks()[0];
    if (!track || typeof track.applyConstraints !== "function") return;

    const now = performance.now();
    const elapsed = now - lastHardwareZoomAtRef.current;
    pendingHardwareZoomRef.current = targetZoom;

    if (elapsed >= 70) {
      lastHardwareZoomAtRef.current = now;
      pendingHardwareZoomRef.current = null;
      track
        .applyConstraints({ advanced: [{ zoom: targetZoom } as MediaTrackConstraintSet] })
        .catch(() => {});
      return;
    }

    if (hardwareZoomTimerRef.current === null) {
      hardwareZoomTimerRef.current = window.setTimeout(() => {
        hardwareZoomTimerRef.current = null;
        const latest = pendingHardwareZoomRef.current;
        if (latest !== null) {
          lastHardwareZoomAtRef.current = performance.now();
          pendingHardwareZoomRef.current = null;
          track
            .applyConstraints({ advanced: [{ zoom: latest } as MediaTrackConstraintSet] })
            .catch(() => {});
        }
      }, Math.max(16, 70 - elapsed));
    }
  };
  const applyCameraZoom = (nextZoom: number, options?: { interactive?: boolean }) => {
    const isInteractive = Boolean(options?.interactive);
    const { min, max } = zoomBoundsRef.current;
    const clamped = Math.max(min, Math.min(max, Number(nextZoom.toFixed(2))));
    zoomLevelRef.current = clamped;

    if (zoomRafRef.current !== null) {
      window.cancelAnimationFrame(zoomRafRef.current);
    }
    zoomRafRef.current = window.requestAnimationFrame(() => {
      zoomRafRef.current = null;
      const mirrorPrefix = facingModeRef.current === "user" ? "scaleX(-1) " : "";
      const hasLive = Boolean(liveCameraStreamRef.current);
      const effectiveVideoScale =
        hardwareZoomSupportedRef.current && hasLive ? 1 : clamped;

      if (cameraVideoRef.current) {
        cameraVideoRef.current.style.transition = isInteractive ? "none" : "transform 140ms ease-out";
        cameraVideoRef.current.style.transform = mirrorPrefix + "scale(" + effectiveVideoScale.toFixed(3) + ") translateZ(0)";
      }
      if (fallbackPreviewImgRef.current) {
        fallbackPreviewImgRef.current.style.transition = isInteractive
          ? "none"
          : "transform 140ms ease-out";
        fallbackPreviewImgRef.current.style.transform = mirrorPrefix + "scale(" + clamped.toFixed(3) + ") translateZ(0)";
      }
      if (zoomReadoutRef.current) {
        zoomReadoutRef.current.textContent = clamped.toFixed(1) + "x";
      }
      if (zoomSliderInputRef.current) {
        zoomSliderInputRef.current.value = String(clamped);
      }
    });

    flushHardwareZoomConstraint(clamped);

    if (!isInteractive) {
      if (zoomStateSyncTimerRef.current !== null) {
        window.clearTimeout(zoomStateSyncTimerRef.current);
        zoomStateSyncTimerRef.current = null;
      }
      setZoomLevel(clamped);
    } else if (zoomStateSyncTimerRef.current === null) {
      zoomStateSyncTimerRef.current = window.setTimeout(() => {
        zoomStateSyncTimerRef.current = null;
        setZoomLevel(zoomLevelRef.current);
      }, 130);
    }
  };

  const handleViewportTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (durationMode === "text") return;
    if (e.touches.length === 2) {
      singleDragStartYRef.current = null;
      singleDragActiveRef.current = false;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchBaseZoomRef.current = zoomLevelRef.current;
    } else if (e.touches.length === 1) {
      pinchStartDistRef.current = null;
      singleDragStartYRef.current = e.touches[0].clientY;
      singleDragBaseZoomRef.current = zoomLevelRef.current;
      singleDragActiveRef.current = false;
    }
  };

  const handleViewportTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (durationMode === "text") return;
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDist = Math.hypot(dx, dy);
      if (pinchStartDistRef.current > 0) {
        const zoomFactor = currentDist / pinchStartDistRef.current;
        applyCameraZoom(pinchBaseZoomRef.current * zoomFactor, { interactive: true });
      }
      return;
    }

    if (e.touches.length === 1 && singleDragStartYRef.current !== null) {
      const deltaY = singleDragStartYRef.current - e.touches[0].clientY;
      if (!singleDragActiveRef.current && Math.abs(deltaY) < 8) {
        return;
      }
      singleDragActiveRef.current = true;
      const { min, max } = zoomBoundsRef.current;
      const span = Math.max(1, max - min);
      const sensitivity = span / 240;
      applyCameraZoom(singleDragBaseZoomRef.current + deltaY * sensitivity, { interactive: true });
    }
  };

  const handleViewportTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStartDistRef.current = null;
    }
    if (e.touches.length === 0) {
      if (singleDragActiveRef.current) {
        applyCameraZoom(zoomLevelRef.current, { interactive: false });
      } else {
        setZoomLevel(zoomLevelRef.current);
      }
      singleDragStartYRef.current = null;
      singleDragActiveRef.current = false;
    }
  };

  const handleViewportWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (durationMode === "text") return;
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    applyCameraZoom(zoomLevelRef.current + delta);
  };

  useEffect(() => {
    if (!isOpen) {
      if (localAudioElRef.current) {
        localAudioElRef.current.pause();
      }
      if (libraryPreviewAudioRef.current) {
        libraryPreviewAudioRef.current.pause();
        libraryPreviewAudioRef.current.currentTime = 0;
      }
      audioService.stopAllAudioImmediate();
      setPreviewingTrackId(null);
      stopAllCameraAndRecorderResources();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    selectedPhotoRef.current = selectedPhoto;
    if (!selectedPhoto) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      fallbackImgRef.current = img;
    };
    img.src = selectedPhoto;
  }, [selectedPhoto]);

  useEffect(() => {
    if (isOpen && studioStep === "camera" && durationMode !== "text") {
      const rafId = window.requestAnimationFrame(() => {
        ensureCameraStream(facingModeRef.current);
      });
      return () => window.cancelAnimationFrame(rafId);
    } else if (!isRecording && studioStep !== "camera") {
      stopCameraVideoTracks();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, studioStep, durationMode]);

  useEffect(() => {
    return () => {
      stopAllCameraAndRecorderResources();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const buildCurrentDraftSnapshot = (
    customTitle?: string,
    isAutoSaved = false
  ): StudioDraft => {
    const savedTime = new Date().toLocaleTimeString("ar-SA", {
      hour: "2-digit",
      minute: "2-digit",
    });
    const totalDurationSec = Number(
      studioClips
        .reduce((sum, c) => sum + Math.max(0.5, c.trimEndSec - c.trimStartSec), 0)
        .toFixed(1)
    );
    return {
      id: "draft-" + Date.now(),
      title: (customTitle || "").trim() || model || "مسودة ساري X",
      savedAt: savedTime,
      clips: studioClips,
      aspectRatio,
      activeFilterId,
      filterIntensity,
      saturation,
      brightness,
      contrast,
      shadows,
      warmth,
      scale,
      rotation,
      flipH,
      flipV,
      motionBlur,
      entryAnimation,
      videoSpeed,
      musicTitle,
      audioEngineering,
      textOverlays,
      canvasElements,
      visualEffectLayers,
      autoCaptions,
      overlayPipUrl,
      pipOverlay,
      model,
      horsepower,
      acceleration,
      caption,
      isAutoSaved,
      updatedAtTs: Date.now(),
      totalDurationSec,
      exportQuality,
      fxOverlay,
    };
  };

  const latestSnapshotGetterRef = useRef<
    (customTitle?: string, isAutoSaved?: boolean) => StudioDraft
  >(buildCurrentDraftSnapshot);
  latestSnapshotGetterRef.current = buildCurrentDraftSnapshot;

  const flushProjectDraftOnExit = (saveToLibrary: boolean, updateState = true) => {
    if (freshEmptyProjectRef.current) {
      clearActiveProjectDraft();
      return;
    }
    const snap = latestSnapshotGetterRef.current(undefined, true);
    saveActiveProjectDraft({ ...snap, id: "active-project-draft", isAutoSaved: true });
    if (
      saveToLibrary &&
      (snap.clips.length > 0 ||
        snap.textOverlays.length > 0 ||
        (snap.canvasElements?.length ?? 0) > 0 ||
        (snap.visualEffectLayers?.length ?? 0) > 0)
    ) {
      const autoTitle = snap.model
        ? "حفظ تلقائي · " + snap.model
        : "مسودة تلقائية عند الخروج";
      const nextDrafts = upsertAutoExitDraft({ ...snap, title: autoTitle });
      if (updateState) {
        setDrafts(nextDrafts);
      }
    }
    if (updateState) {
      setLastAutoSavedAt(snap.savedAt);
    }
  };

  useEffect(() => {
    if (
      studioClips.length > 0 ||
      textOverlays.length > 0 ||
      canvasElements.length > 0 ||
      visualEffectLayers.length > 0 ||
      (audioEngineering.audioLayers?.length ?? 0) > 0
    ) {
      freshEmptyProjectRef.current = false;
    }
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      const snap = latestSnapshotGetterRef.current(undefined, true);
      saveActiveProjectDraft({ ...snap, id: "active-project-draft", isAutoSaved: true });
      setLastAutoSavedAt(snap.savedAt);
    }, 350);
    return () => clearTimeout(timer);
  }, [
    studioClips,
    aspectRatio,
    activeFilterId,
    filterIntensity,
    saturation,
    brightness,
    contrast,
    shadows,
    warmth,
    scale,
    rotation,
    flipH,
    flipV,
    motionBlur,
    entryAnimation,
    videoSpeed,
    musicTitle,
    audioEngineering,
    textOverlays,
    canvasElements,
    visualEffectLayers,
    autoCaptions,
    overlayPipUrl,
    pipOverlay,
    model,
    horsepower,
    acceleration,
    caption,
    exportQuality,
    fxOverlay,
  ]);

  useEffect(() => {
    const handleExitSave = () => {
      flushProjectDraftOnExit(true, false);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushProjectDraftOnExit(true, true);
      }
    };
    window.addEventListener("beforeunload", handleExitSave);
    window.addEventListener("pagehide", handleExitSave);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("beforeunload", handleExitSave);
      window.removeEventListener("pagehide", handleExitSave);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      flushProjectDraftOnExit(true, false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const prevOpenRef = useRef<boolean>(isOpen);
  useEffect(() => {
    if (prevOpenRef.current && !isOpen) {
      flushProjectDraftOnExit(true, true);
    }
    prevOpenRef.current = isOpen;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const photoOptions = [
    { name: "استوديو صناعة المحتوى", url: "/src/assets/images/clean_media_studio_1795292281651.jpg", angle: "cockpit" },
    { name: "كاميرات وتقنيات العرض", url: "/src/assets/images/clean_tech_display_cam_1795292280885.jpg", angle: "exhaust" },
    { name: "حلول الطاقة الذكية", url: "/src/assets/images/clean_solar_appliance_1795292280820.jpg", angle: "track" },
  ];

  const filtersList = [
    {
      id: "motion_blur",
      name: "حركة السرعة (Motion Blur)",
      desc: "انسيابية ديناميكية للتسارع",
      baseFilter: "contrast(1.15) saturate(1.15)",
      badge: "قالب ذكي",
    },
    {
      id: "ai_track",
      name: "تتبع الذكاء الاصطناعي (AI Track)",
      desc: "رصد مسار السيارة وزوايا التسارع",
      baseFilter: "contrast(1.1) hue-rotate(-8deg)",
      badge: "AI Track",
    },
    {
      id: "night_drift",
      name: "دريفت ليلي نيون (Night Drift)",
      desc: "أجواء حلبة الدريفت الليلي",
      baseFilter: "contrast(1.25) saturate(1.3) hue-rotate(185deg)",
      badge: "Drift VIP",
    },
    {
      id: "vhs_retro",
      name: "VHS ريترو كلاسيك",
      desc: "تأثير كاميرا التسعينات الكلاسيكي",
      baseFilter: "sepia(0.35) contrast(1.2) saturate(0.9)",
      badge: "ترند",
    },
    {
      id: "neon_glow",
      name: "توهج نيون فاخر (Neon Glow)",
      desc: "إبراز الكروم والإضاءة الليلية",
      baseFilter: "contrast(1.3) saturate(1.5) drop-shadow(0 0 10px rgba(34,211,238,0.45))",
      badge: "جديد",
    },
    {
      id: "glitch_turbo",
      name: "غليتش تيربو (Glitch)",
      desc: "مؤثر رقمي فائق السرعة",
      baseFilter: "contrast(1.35) saturate(1.4) hue-rotate(45deg)",
      badge: "FX",
    },
    {
      id: "obsidian_stealth",
      name: "أحادي شبحي (Stealth)",
      desc: "فخامة الكروم والأسود المطفي",
      baseFilter: "grayscale(1) contrast(1.25)",
      badge: "",
    },
  ];

  const allFiltersList = [...BUILTIN_FILTERS, ...DOWNLOADABLE_FILTER_PACKS.filter((p) => installedFilterIds.includes(p.id))];
  const currentFilterObj = allFiltersList.find((f) => f.id === activeFilterId) || allFiltersList[0];

  const scaledFilterPresetCss = scaleCssFilterIntensity(
    currentFilterObj.baseFilter,
    filterIntensity
  );
  const baseCombinedFilterStyle =
    [
      scaledFilterPresetCss !== "none" ? scaledFilterPresetCss : "",
      brightness !== 100 ? "brightness(" + brightness + "%)" : "",
      contrast !== 100 ? "contrast(" + contrast + "%)" : "",
      saturation !== 100 ? "saturate(" + saturation + "%)" : "",
      warmth > 0 ? "sepia(" + warmth + "%)" : "",
      motionBlur > 0 ? "blur(" + motionBlur.toFixed(1) + "px)" : "",
    ]
      .filter(Boolean)
      .join(" ") || "none";

  const combinedFilterStyle =
    studioResolvedFilterCss !== null ? studioResolvedFilterCss : baseCombinedFilterStyle;
  combinedFilterStyleRef.current = combinedFilterStyle;

  const handleSelectCinematicPublishFilter = (filterId: string) => {
    setStudioResolvedFilterCss(null);
    setActiveFilterId(filterId);
    setFilterIntensity(100);
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setWarmth(0);
    setMotionBlur(0);
  };

  const transformStyle =
    "scale(" +
    (scale / 100).toFixed(2) +
    ") rotate(" +
    rotation +
    "deg) scaleX(" +
    (flipH ? -1 : 1) +
    ") scaleY(" +
    (flipV ? -1 : 1) +
    ")";

  const aiPresets = aiService.getAIMotionPresets();
  let activeMotionClass = "";
  if (isAITrackingActive && activeAIMotion) {
    const aiPreset = aiPresets.find((p) => p.trackingMode === activeAIMotion);
    activeMotionClass = aiPreset ? aiPreset.cssAnimation : "";
  }
  const entryAnimObj = ENTRY_ANIMATIONS.find((a) => a.id === entryAnimation);
  const finalMotionClass = directorMotionClass || entryAnimObj?.cssClass || activeMotionClass;

  const getCutoutClasses = () => {
    switch (cutoutBackdrop) {
      case "studio_dark":
        return "bg-gradient-to-b from-neutral-900 via-black to-neutral-950";
      case "riyadh_night":
        return "bg-gradient-to-tr from-indigo-950 via-purple-950 to-cyan-950";
      case "cyan_neon":
        return "bg-gradient-to-br from-cyan-900 via-slate-950 to-sky-900";
      case "desert_sunset":
        return "bg-gradient-to-tr from-amber-950 via-orange-950 to-neutral-950";
      default:
        return "bg-neutral-900";
    }
  };

  const stopAudioPreviewElements = () => {
    if (localAudioElRef.current) {
      localAudioElRef.current.pause();
      localAudioElRef.current.currentTime = 0;
    }
    if (libraryPreviewAudioRef.current) {
      libraryPreviewAudioRef.current.pause();
      libraryPreviewAudioRef.current.currentTime = 0;
    }
    audioService.stopAllAudioImmediate();
  };

  const handleToggleTrackPreview = (track: LibraryTrack) => {
    const wasSame = previewingTrackId === track.id;
    stopAudioPreviewElements();
    if (wasSame) {
      setPreviewingTrackId(null);
      return;
    }
    const trackUrl = resolveLibraryTrackAudioUrl(track.id, track.title);
    if (trackUrl && libraryPreviewAudioRef.current) {
      libraryPreviewAudioRef.current.src = trackUrl;
      libraryPreviewAudioRef.current.loop = true;
      libraryPreviewAudioRef.current.volume = 0.85;
      libraryPreviewAudioRef.current.play().catch(() => {});
    }
    setPreviewingTrackId(track.id);
  };

  const syncStudioAudioToLayers = (
    title: string,
    sourceType: "music" | "sfx",
    durationSec: number,
    audioUrl?: string,
    engineKey?: "mercedes" | "bmw" | "toyota" | "volkswagen"
  ) => {
    setAudioEngineering((prev) => {
      const existing = prev.audioLayers || [];
      const targetId = targetReplaceAudioLayerId || (sourceType === "music" && existing.length > 0 ? existing[0].id : null);
      if (targetId && existing.some((l) => l.id === targetId)) {
        return {
          ...prev,
          audioLayers: existing.map((l) =>
            l.id === targetId
              ? {
                  ...l,
                  title,
                  sourceType,
                  audioUrl,
                  engineKey,
                  durationSec,
                  trimStartSec: 0,
                  trimEndSec: durationSec,
                }
              : l
          ),
        };
      }
      let freeLane = sourceType === "sfx" && existing.some((l) => (l.lane || 0) === 0) ? 1 : 0;
      for (let candidate = freeLane; candidate < 6; candidate++) {
        const collides = existing.some((l) => {
          if ((l.lane || 0) !== candidate) return false;
          const lEnd = l.startSec + Math.max(0.5, l.trimEndSec - l.trimStartSec);
          return !(durationSec <= l.startSec + 0.1 || 0 >= lEnd - 0.1);
        });
        if (!collides) {
          freeLane = candidate;
          break;
        }
        freeLane = candidate + 1;
      }

      const nextLayer = {
        id: "al-lib-" + Date.now(),
        title,
        sourceType,
        audioUrl,
        engineKey,
        startSec: 0,
        durationSec,
        trimStartSec: 0,
        trimEndSec: durationSec,
        volume: prev.addedAudioVolume ?? 95,
        fadeInSec: 0.4,
        fadeOutSec: 0.8,
        muted: false,
        lane: Math.min(5, freeLane),
      };
      return {
        ...prev,
        audioLayers: [...existing, nextLayer],
      };
    });
  };

  const handleSelectTrack = (track: LibraryTrack) => {
    setMusicTitle(track.title);
    const parsedDur = (() => {
      const m = track.duration?.match(/(\d+):(\d+)/);
      if (!m) return 28;
      return Math.max(15, Number(m[1]) * 60 + Number(m[2]));
    })();
    const realAudioUrl = resolveLibraryTrackAudioUrl(track.id, track.title);
    syncStudioAudioToLayers(track.title, "music", parsedDur, realAudioUrl, track.engineKey);
    setTargetReplaceAudioLayerId(null);
    stopAudioPreviewElements();
    setPreviewingTrackId(null);
    setIsAudioDrawerOpen(false);
    audioService.playClickSound();
    showToast("تم اعتماد وتحديث المسار الصوتي (" + parsedDur + "ث): " + track.title + " 🎵");
  };

  const handleUseOriginalVideoAudio = () => {
    stopAudioPreviewElements();
    setPreviewingTrackId(null);
    setTargetReplaceAudioLayerId(null);
    setMusicTitle(ORIGINAL_AUDIO_DEFAULT_TITLE);
    setAudioEngineering((prev) => ({
      ...prev,
      originalMuted: false,
      originalVolume: prev.originalVolume > 0 ? prev.originalVolume : 100,
      audioLayers: [],
    }));
    setIsAudioDrawerOpen(false);
    audioService.playClickSound();
    showToast("تم اعتماد الصوت الأصلي المدمج للفيديو ✓");
  };

  const handleLocalAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    stopAudioPreviewElements();
    const url = await fileToPlayableAudioUrl(file);
    const cleanTitle = file.name.replace(/\.[^/.]+$/, "").slice(0, 28);
    const realDuration = await readAudioDurationFromUrl(url, 32);
    setLocalAudioUrl(url);
    setLocalAudioName(file.name);
    setMusicTitle(cleanTitle);
    syncStudioAudioToLayers(cleanTitle, "sfx", realDuration, url);
    setTargetReplaceAudioLayerId(null);
    setPreviewingTrackId("local-file");
    showToast("تم إرفاق الملف الصوتي بكامل مدته (" + realDuration + "ث): " + file.name + " 🎧");
  };

  const startCompositeCanvasLoop = () => {
    const videoEl = cameraVideoRef.current;
    const srcW = videoEl?.videoWidth || 0;
    const srcH = videoEl?.videoHeight || 0;
    const useFullHd = Math.max(srcW, srcH) >= 960;
    const targetW = useFullHd ? 1080 : 720;
    const targetH = useFullHd ? 1920 : 1280;

    if (!compositeCanvasRef.current) {
      compositeCanvasRef.current = document.createElement("canvas");
    }
    const canvas = compositeCanvasRef.current;
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true }) || canvas.getContext("2d");
    if (!ctx) return canvas;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (compositeRafRef.current !== null) {
      cancelAnimationFrame(compositeRafRef.current);
    }

    let lastDrawAt = 0;
    const drawFrame = (now: number) => {
      if (!isRecordingPausedRef.current && now - lastDrawAt >= 31) {
        lastDrawAt = now;
        const activeVideo = cameraVideoRef.current;
        const cw = canvas.width;
        const ch = canvas.height;
        const shouldMirror = facingModeRef.current === "user";
        const hasLiveStream = Boolean(liveCameraStreamRef.current);

        const digitalZoom =
          hardwareZoomSupportedRef.current && hasLiveStream ? 1 : zoomLevelRef.current;
        const useContain = cameraFramingModeRef.current === "contain";
        const activeFilter = combinedFilterStyleRef.current;

        if (useContain) {
          ctx.fillStyle = "#000000";
          ctx.fillRect(0, 0, cw, ch);
        }

        if (activeVideo && activeVideo.readyState >= 2 && activeVideo.videoWidth > 0 && activeVideo.videoHeight > 0) {
          const vw = activeVideo.videoWidth;
          const vh = activeVideo.videoHeight;
          const baseScale = useContain ? Math.min(cw / vw, ch / vh) : Math.max(cw / vw, ch / vh);
          const scaleFactor = baseScale * digitalZoom;
          const dw = vw * scaleFactor;
          const dh = vh * scaleFactor;
          const dx = (cw - dw) / 2;
          const dy = (ch - dh) / 2;

          ctx.save();
          if (activeFilter && activeFilter !== "none" && "filter" in ctx) {
            ctx.filter = activeFilter;
          }
          if (shouldMirror) {
            ctx.translate(cw, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(activeVideo, dx, dy, dw, dh);
          ctx.restore();
        } else if (fallbackImgRef.current && fallbackImgRef.current.complete) {
          const img = fallbackImgRef.current;
          const iw = img.naturalWidth || cw;
          const ih = img.naturalHeight || ch;
          const baseScale = useContain ? Math.min(cw / iw, ch / ih) : Math.max(cw / iw, ch / ih);
          const scaleFactor = baseScale * zoomLevelRef.current;
          const dw = iw * scaleFactor;
          const dh = ih * scaleFactor;
          const dx = (cw - dw) / 2;
          const dy = (ch - dh) / 2;

          ctx.save();
          if (activeFilter && activeFilter !== "none" && "filter" in ctx) {
            ctx.filter = activeFilter;
          }
          if (shouldMirror) {
            ctx.translate(cw, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(img, dx, dy, dw, dh);
          ctx.restore();
        }
      }
      compositeRafRef.current = requestAnimationFrame(drawFrame);
    };

    compositeRafRef.current = requestAnimationFrame(drawFrame);
    return canvas;
  };

  const beginContinuousMediaRecorder = async () => {
    recordedChunksRef.current = [];
    const canvas = startCompositeCanvasLoop();
    if (!canvas || typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      return;
    }

    try {
      const hasLiveMic = activeAudioStreamRef.current
        ?.getAudioTracks()
        .some((t) => t.readyState === "live");
      if (!hasLiveMic && navigator.mediaDevices?.getUserMedia) {
        try {
          activeAudioStreamRef.current = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              sampleRate: { ideal: 48000 },
              channelCount: { ideal: 1 },
            },
          });
        } catch {
          try {
            activeAudioStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
          } catch {
            activeAudioStreamRef.current = null;
          }
        }
      }

      const canvasStream = canvas.captureStream(30);
      const combinedStream = new MediaStream();
      canvasStream.getVideoTracks().forEach((t) => combinedStream.addTrack(t));
      if (activeAudioStreamRef.current) {
        activeAudioStreamRef.current.getAudioTracks().forEach((t) => {
          if (t.readyState === "live") {
            t.enabled = true;
            combinedStream.addTrack(t);
          }
        });
      }

      const mimeCandidates = [
        "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
        "video/mp4",
        "video/webm;codecs=h264,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm;codecs=vp9,opus",
        "video/webm",
      ];
      const supportedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
      const createBestRecorder = () => {
        const optionAttempts: MediaRecorderOptions[] = supportedMime
          ? [
              {
                mimeType: supportedMime,
                videoBitsPerSecond: 8_000_000,
                audioBitsPerSecond: 128_000,
              },
              {
                mimeType: supportedMime,
                videoBitsPerSecond: 5_000_000,
                audioBitsPerSecond: 128_000,
              },
              { mimeType: supportedMime },
            ]
          : [
              { videoBitsPerSecond: 6_000_000, audioBitsPerSecond: 128_000 },
              {},
            ];

        for (const opts of optionAttempts) {
          try {
            return new MediaRecorder(combinedStream, opts);
          } catch {
            // Retry with next supported bitrate/codec option
          }
        }
        return new MediaRecorder(combinedStream);
      };

      const recorder = createBestRecorder();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(1000);
    } catch {
      mediaRecorderRef.current = null;
    }
  };

  const flipCameraDuringRecording = async () => {
    if (isFlippingCamera) return;
    audioService.playClickSound();
    setIsFlippingCamera(true);

    const nextMode: "environment" | "user" =
      currentFacingMode === "environment" ? "user" : "environment";
    setCurrentFacingMode(nextMode);
    facingModeRef.current = nextMode;

    const angles: ("cockpit" | "exhaust" | "track")[] = ["cockpit", "exhaust", "track"];
    const nextAngle = angles[(angles.indexOf(activeCamAngle) + 1) % angles.length];
    setActiveCamAngle(nextAngle);
    setSelectedPhoto(photoOptions[angles.indexOf(nextAngle)].url);

    try {
      await ensureCameraStream(nextMode);
      showToast(
        isRecording
          ? nextMode === "user"
            ? "🔄 تم التحويل للكاميرا الأمامية مع استمرار التسجيل المتصل"
            : "🔄 تم التحويل للكاميرا الخلفية مع استمرار التسجيل المتصل"
          : nextMode === "user"
          ? "🔄 الكاميرا الأمامية مفعّلة"
          : "🔄 الكاميرا الخلفية مفعّلة"
      );
    } finally {
      window.setTimeout(() => setIsFlippingCamera(false), 260);
    }
  };

  const handleStartRecording = () => {
    if (isRecording || countdownTimerRef.current !== null || isStoppingRecordingRef.current) {
      return;
    }
    if (!cameraPermissionGranted) {
      setCameraPermissionGranted(true);
      setIsPermissionBannerDismissed(true);
      setCameraPermissionError(null);
    }
    setIsRecordingPaused(false);
    isRecordingPausedRef.current = false;
    setPostRecordingModalOpen(false);
    setPendingRecordedClip(null);
    if (timerDelay > 0) {
      setCountdownRemaining(timerDelay);
      countdownTimerRef.current = window.setInterval(() => {
        setCountdownRemaining((prev) => {
          if (!prev || prev <= 1) {
            if (countdownTimerRef.current !== null) {
              window.clearInterval(countdownTimerRef.current);
              countdownTimerRef.current = null;
            }
            setIsRecording(true);
            setIsRecordingPaused(false);
            setElapsedSeconds(0);
            beginContinuousMediaRecorder();
            return null;
          }
          audioService.playClickSound();
          return prev - 1;
        });
      }, 1000);
    } else {
      setIsRecording(true);
      setIsRecordingPaused(false);
      setElapsedSeconds(0);
      beginContinuousMediaRecorder();
    }
  };

  const handleTogglePauseRecording = () => {
    if (!isRecording) return;
    const next = !isRecordingPaused;
    setIsRecordingPaused(next);
    isRecordingPausedRef.current = next;
    const rec = mediaRecorderRef.current;
    if (rec) {
      try {
        if (next && rec.state === "recording") rec.pause();
        else if (!next && rec.state === "paused") rec.resume();
      } catch {
        // ignore if unsupported
      }
    }
    showToast(
      next
        ? "تم الإيقاف المؤقت للتسجيل ⏸ — غيّر زاوية التصوير أو اضغط استئناف للمواصلة"
        : "تم استئناف التسجيل في نفس الملف ▶"
    );
  };

  const finalizeSingleRecordedFile = async (): Promise<{ url: string; posterUrl?: string }> => {
    let posterUrl: string | undefined;
    if (compositeCanvasRef.current) {
      try {
        posterUrl = compositeCanvasRef.current.toDataURL("image/jpeg", 0.88);
      } catch {
        posterUrl = undefined;
      }
    }

    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      if (compositeRafRef.current !== null) {
        cancelAnimationFrame(compositeRafRef.current);
        compositeRafRef.current = null;
      }
      return { url: selectedPhotoRef.current || selectedPhoto, posterUrl };
    }

    const blob = await new Promise<Blob | null>((resolve) => {
      let done = false;
      const timer = window.setTimeout(() => {
        if (done) return;
        done = true;
        resolve(
          recordedChunksRef.current.length > 0
            ? new Blob(recordedChunksRef.current, { type: recorder.mimeType || "video/webm" })
            : null
        );
      }, 2500);

      recorder.onstop = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        if (recordedChunksRef.current.length === 0) {
          resolve(null);
          return;
        }
        resolve(
          new Blob(recordedChunksRef.current, { type: recorder.mimeType || "video/webm" })
        );
      };

      try {
        if (recorder.state === "recording" && typeof recorder.requestData === "function") {
          recorder.requestData();
        }
        recorder.stop();
      } catch {
        if (!done) {
          done = true;
          window.clearTimeout(timer);
          resolve(null);
        }
      }
    });

    mediaRecorderRef.current = null;
    if (compositeRafRef.current !== null) {
      cancelAnimationFrame(compositeRafRef.current);
      compositeRafRef.current = null;
    }

    if (blob && blob.size > 0) {
      return { url: URL.createObjectURL(blob), posterUrl: posterUrl || selectedPhoto };
    }
    return { url: selectedPhotoRef.current || selectedPhoto, posterUrl };
  };
  const handleStopRecording = async (reachedLimit = false) => {
    if (isStoppingRecordingRef.current) return;
    isStoppingRecordingRef.current = true;
    try {
      setIsRecording(false);
      setIsRecordingPaused(false);
      isRecordingPausedRef.current = false;
      const recDuration = Math.max(2, elapsedSeconds || 3);
      const { url: recordedUrl, posterUrl } = await finalizeSingleRecordedFile();
      audioService.playRecordBeep(false);

      const recClip: StudioClip = {
        id: "cam-rec-" + Date.now(),
        title: "تسجيل حر (" + recDuration + "ث)",
        url: recordedUrl,
        posterUrl,
        mediaType: "video",
        durationSec: recDuration,
        trimStartSec: 0,
        trimEndSec: recDuration,
        transitionAfter: "fade",
      };
      setStudioClips([recClip]);
      setPendingRecordedClip(recClip);
      setPostRecordingModalOpen(true);
      showToast(
        reachedLimit
          ? "تم الوصول إلى الحد الأقصى الآمن للتسجيل المستمر (10 دقائق) — اختر الإجراء التالي ⏱️"
          : "اكتمل التسجيل في ملف واحد متصل (" + recDuration + "ث) ✓ اختر النشر المباشر أو التعديل"
      );
    } finally {
      isStoppingRecordingRef.current = false;
    }
  };

  const handleResetRecording = () => {
    audioService.playClickSound();
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
      setCountdownRemaining(null);
    }
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.onstop = null;
        rec.stop();
      } catch {
        // Ignore recorder stop error
      }
    }
    mediaRecorderRef.current = null;
    recordedChunksRef.current = [];
    if (compositeRafRef.current !== null) {
      cancelAnimationFrame(compositeRafRef.current);
      compositeRafRef.current = null;
    }
    setIsRecording(false);
    setIsRecordingPaused(false);
    isRecordingPausedRef.current = false;
    setElapsedSeconds(0);
    setPendingRecordedClip(null);
    setPostRecordingModalOpen(false);
    showToast("تم تصفير التسجيل وإعادة ضبط العداد ↺");
  };

  const resolveStoreDisplayName = () => {
    const trimmed = storeName.trim();
    if (trimmed) return trimmed;
    return userProfile?.name ? userProfile.name + " — متجر مستقل" : "متجر ساري X المستقل";
  };

  const handleFetchCurrentStoreGps = () => {
    audioService.playClickSound();
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsError("خدمة تحديد الموقع الجغرافي غير مدعومة في هذا المتصفح.");
      return;
    }

    setIsFetchingGps(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const verifiedAt = new Date().toLocaleTimeString("ar-SA", {
          hour: "2-digit",
          minute: "2-digit",
        });
        const gpsData: GpsStoreVerification = {
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
          accuracyMeters: Math.max(1, Math.round(position.coords.accuracy || 15)),
          verifiedAt,
          source: "gps",
        };
        setGpsVerification(gpsData);
        setIsFetchingGps(false);
        setGpsError(null);

        if (!locationName.trim()) {
          setLocationName("موقع ميداني موثّق عبر GPS");
        }

        const resolvedStore = resolveStoreDisplayName();
        saveVerifiedStoreLocation(resolvedStore, gpsData);
        if (userProfile?.name && userProfile.name.trim() !== resolvedStore) {
          saveVerifiedStoreLocation(userProfile.name, gpsData);
        }

        showToast("تم ربط إحداثيات المتجر وتوثيقه كـ «موثق ميدانياً» ✓");
      },
      (err) => {
        setIsFetchingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError("تم رفض إذن الموقع الجغرافي. فعّل صلاحية الموقع من المتصفح لتوثيق المتجر.");
        } else if (err.code === err.TIMEOUT) {
          setGpsError("انتهت مهلة تحديد الموقع. يرجى المحاولة مرة أخرى في مكان مفتوح.");
        } else {
          setGpsError("تعذر جلب الموقع الجغرافي حالياً. تحقق من تفعيل GPS وحاول مجدداً.");
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  };

  const handleClearStoreGps = () => {
    audioService.playClickSound();
    setGpsVerification(null);
    setGpsError(null);
    showToast("تم إلغاء ربط إحداثيات GPS عن هذا المنشور");
  };

  const syncPublishedOfferToMarket = (params: {
    offerTitle: string;
    description: string;
    mediaUrl: string;
    posterUrl?: string;
    category: SariPostCategory;
  }): { ok: boolean; reason?: string; resolvedStoreName: string; isFieldVerified: boolean } => {
    const resolvedStoreName = resolveStoreDisplayName();
    const isFieldVerified = Boolean(
      gpsVerification &&
        Number.isFinite(gpsVerification.lat) &&
        Number.isFinite(gpsVerification.lng)
    );

    if (isFieldVerified && gpsVerification) {
      saveVerifiedStoreLocation(resolvedStoreName, gpsVerification);
      if (userProfile?.name && userProfile.name.trim() !== resolvedStoreName) {
        saveVerifiedStoreLocation(userProfile.name, gpsVerification);
      }
    }

    const shouldPublishToMarket =
      publishAsStoreOffer || params.category === "accessories_and_stores";

    if (!shouldPublishToMarket) {
      return { ok: true, resolvedStoreName, isFieldVerified };
    }

    const storeAudit = auditComplianceText(resolvedStoreName, true);
    if (!storeAudit.ok) {
      return {
        ok: false,
        reason: storeAudit.reason,
        resolvedStoreName,
        isFieldVerified,
      };
    }

    const titleAudit = auditComplianceText(params.offerTitle, true);
    if (!titleAudit.ok) {
      return {
        ok: false,
        reason: titleAudit.reason,
        resolvedStoreName,
        isFieldVerified,
      };
    }

    const marketMapping: Record<
      SariPostCategory,
      { cat: ProductCategory; label: string; fallbackImg: string }
    > = {
      exclusive_partner_hub: {
        cat: "cars",
        label: "السيارات والمركبات",
        fallbackImg: "/src/assets/images/modern_neutral_suv_1797015458219.jpg",
      },
      accessories_and_stores: {
        cat: "parts",
        label: "قطع وإكسسوارات",
        fallbackImg: "/src/assets/images/clean_forged_wheel_exhaust_1795292280600.jpg",
      },
      science_and_technology: {
        cat: "electronics",
        label: "الإلكترونيات وتقنية",
        fallbackImg: "/src/assets/images/clean_tech_smartphone_1795292280893.jpg",
      },
      stories_and_novels: {
        cat: "lifestyle",
        label: "سلع تجارية عامة",
        fallbackImg: "/src/assets/images/clean_oud_perfume_1795292281468.jpg",
      },
      entertainment_videos: {
        cat: "services",
        label: "خدمات ومعدات",
        fallbackImg: "/src/assets/images/clean_media_studio_1795292281651.jpg",
      },
      wisdom_and_quotes: {
        cat: "lifestyle",
        label: "سلع تجارية عامة",
        fallbackImg: "/src/assets/images/clean_oud_perfume_1795292281468.jpg",
      },
      general_talents: {
        cat: "services",
        label: "خدمات ومعدات",
        fallbackImg: "/src/assets/images/clean_media_studio_1795292281651.jpg",
      },
      general_feed: {
        cat: "lifestyle",
        label: "سلع تجارية عامة",
        fallbackImg: "/src/assets/images/clean_solar_appliance_1795292280820.jpg",
      },
    };

    const mapped = marketMapping[params.category] || marketMapping.general_feed;
    const candidateImage =
      params.posterUrl && !params.posterUrl.startsWith("blob:")
        ? params.posterUrl
        : params.mediaUrl && !params.mediaUrl.startsWith("blob:")
        ? params.mediaUrl
        : mapped.fallbackImg;

    const numericPrice = Math.max(1, Number(offerPriceSAR) || 1500);

    const newMarketOffer: ProductItem = {
      id: "user-store-offer-" + Date.now(),
      title: params.offerTitle,
      category: mapped.cat,
      categoryLabel: mapped.label,
      price: numericPrice,
      currency: "SAR",
      image: candidateImage,
      description: params.description,
      specs: {
        "تصنيف العرض": mapped.label,
        "حالة التوثيق": isFieldVerified ? "موثق ميدانياً عبر GPS" : "عرض متجر مستقل",
      },
      seller: {
        name: resolvedStoreName,
        verified: true,
        verifiedBadge: "متجر مستقل معتمد في ساري X",
        fieldVerified: isFieldVerified,
        gpsVerification: isFieldVerified && gpsVerification ? gpsVerification : undefined,
        rating: 4.9,
        phone: userProfile?.phone || "730344734",
      },
      condition: "جديد",
      availabilityStatus: "متوفر الآن",
      city: locationName.trim() || (isFieldVerified ? "موقع ميداني موثّق عبر GPS" : "الرياض"),
      sortOrder: Date.now(),
      inStock: true,
    };

    savePublishedMarketOffer(newMarketOffer);
    return { ok: true, resolvedStoreName, isFieldVerified };
  };

  const handleDirectPublishRecorded = () => {
    if (!pendingRecordedClip) return;
    audioService.playClickSound();
    const categoryMeta = getCategoryMeta(postCategory);
    const isPartner = categoryMeta.isPartnerHub;
    const finalCaption =
      caption.trim() ||
      (isPartner
        ? "تسجيل مباشر حصري عبر قسم السيارات المعتمد في ساري X 🏎️🔥 #ساري_X"
        : "منشور إبداعي مباشر في قسم " + categoryMeta.shortLabel + " عبر منصة ساري X ✨ #ساري_X");
    const postTitle = isPartner
      ? model
      : model === "سيارة رياضية هجينة — أداء رياضي عالٍ"
      ? categoryMeta.shortLabel + " · بث مباشر"
      : model;

    let publishResultMsg = "تم رفع ونشر الفيديو مباشرة بنجاح! 🚀";
    try {
      const res = validateAndPublishPost({
        description: finalCaption,
        title: postTitle,
        tags: ["ساري_X", categoryMeta.shortLabel],
        visibility: privacy,
        scheduledAt,
      });
      publishResultMsg = res.message;
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "عذراً، هذا المحتوى مخالف لسياسة الأمان والأخلاق لمنصة ساري إكس."
      );
      return;
    }

    const marketSync = syncPublishedOfferToMarket({
      offerTitle: postTitle,
      description: finalCaption,
      mediaUrl: pendingRecordedClip.url || selectedPhoto,
      posterUrl: pendingRecordedClip.posterUrl,
      category: postCategory,
    });

    if (!marketSync.ok) {
      showToast(marketSync.reason || "تعذر توثيق العرض في السوق المفتوح.");
      return;
    }

    const parsedOfferPrice = Number(offerPriceSAR);
    const recMediaUrl = pendingRecordedClip.url || selectedPhoto;
    const recMediaType: "video" | "image" = isVideoMediaUrl(
      recMediaUrl,
      pendingRecordedClip.mediaType
    )
      ? "video"
      : "image";
    const persistedAudioEng = cloneAudioEngineering(audioEngineering);
    const speedNum = parseFloat(videoSpeed) || 1;
    const resolvedTitle = resolvePublishedMusicTitle(
      musicTitle,
      persistedAudioEng,
      recMediaType === "video"
    );
    const newVideo: VideoPost = {
      id: "sari-live-rec-" + Date.now(),
      category: postCategory,
      isPartnerHub: isPartner,
      postTitle,
      createdAt: new Date().toISOString(),
      creator: {
        name: userProfile?.name || "ساري العتيبي",
        handle: userProfile?.handle || "SariX_User",
        avatar: userProfile?.avatar || SARI_NEUTRAL_AVATAR,
        verified: userProfile?.verified ?? true,
        isFollowing: true,
        bio: userProfile?.bio || "مؤسس منصة ساري X الشاملة للإبداع والمحتوى والمتاجر",
        badgeText: isPartner ? "VIP Partner" : userProfile?.badgeText || "Sari Creator",
      },
      caption: finalCaption,
      tags: isPartner
        ? ["ساري_X", "تسجيل_مباشر", "السوق_المفتوح", "اكسبلور"]
        : ["ساري_X", categoryMeta.shortLabel.replace(/\s+/g, "_"), "تسجيل_مباشر", "اكسبلور"],
      carSpecs: isPartner
        ? {
            model: postTitle,
            engine: "V8 / Turbocharged Performance",
            horsepower,
            acceleration,
            topSpeed: "345 كم/س",
            priceEstimate: "2,500,000 ريال",
          }
        : {
            model: postTitle,
            engine: categoryMeta.label,
            horsepower: "",
            acceleration: "",
            topSpeed: "",
            priceEstimate: "",
          },
      musicTitle: speedNum !== 1 ? resolvedTitle + " (" + videoSpeed + ")" : resolvedTitle,
      mediaUrl: recMediaUrl,
      posterUrl: pendingRecordedClip.posterUrl,
      mediaType: recMediaType,
      likes: 1,
      commentsCount: 0,
      savesCount: 0,
      sharesCount: 0,
      isLiked: true,
      isSaved: false,
      isFollowing: true,
      createdTime: "الآن",
      aspectRatio,
      filterStyle: combinedFilterStyle,
      filterIntensity,
      transformStyle,
      motionClass: finalMotionClass,
      isAnimatedVideo: Boolean(
        finalMotionClass ||
          (entryAnimation && entryAnimation !== "none") ||
          isAITrackingActive
      ),
      playbackRate: speedNum,
      stickers: overlayStickers.map((s) => s.content),
      textOverlays,
      canvasElements,
      visualEffectLayers,
      autoCaptions,
      pipOverlay,
      originalVolume: persistedAudioEng?.originalMuted ? 0 : persistedAudioEng?.originalVolume ?? 100,
      addedAudioVolume: persistedAudioEng?.addedAudioVolume ?? 90,
      audioEngineering: persistedAudioEng,
      privacy,
      isGlobalExplore: privacy === "global_explore",
      taggedUsers,
      locationName: locationName || undefined,
      fieldVerified: marketSync.isFieldVerified,
      gpsVerification: marketSync.isFieldVerified && gpsVerification ? gpsVerification : undefined,
      storeName:
        publishAsStoreOffer || postCategory === "accessories_and_stores" || marketSync.isFieldVerified
          ? marketSync.resolvedStoreName
          : undefined,
      offerPriceSAR:
        (publishAsStoreOffer || postCategory === "accessories_and_stores") &&
        Number.isFinite(parsedOfferPrice) &&
        parsedOfferPrice > 0
          ? parsedOfferPrice
          : undefined,
      allowDuet,
      scheduledAt,
      clipsCount: 1,
      totalDurationSec: pendingRecordedClip.durationSec,
      comments: [],
    };

    onPublish(newVideo);
    setPostRecordingModalOpen(false);
    setPendingRecordedClip(null);
    handleStartFreshProject("camera");
    showToast(
      marketSync.isFieldVerified
        ? publishResultMsg + " (تم توثيق المتجر ميدانياً عبر GPS ✓)"
        : publishResultMsg
    );
    onClose();
  };

  const handleOpenRecordedInStudio = () => {
    audioService.playClickSound();
    setPostRecordingModalOpen(false);
    setPendingRecordedClip(null);
    setMainMode("creative");
    setStudioStep("studio");
    showToast("تم فتح الفيديو في الاستوديو للتعديل 🎬");
  };

  const handleCapturePhoto = () => {
    audioService.playShutterSound();
    setIsShutterFlashing(true);
    setTimeout(() => setIsShutterFlashing(false), 250);

    let capturedPhotoUrl = selectedPhoto;
    const videoEl = cameraVideoRef.current;
    if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
      try {
        const snapCanvas = document.createElement("canvas");
        const useFullHd = Math.max(videoEl.videoWidth, videoEl.videoHeight) >= 960;
        const cw = useFullHd ? 1080 : 720;
        const ch = useFullHd ? 1920 : 1280;
        snapCanvas.width = cw;
        snapCanvas.height = ch;
        const ctx = snapCanvas.getContext("2d");
        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          const vw = videoEl.videoWidth;
          const vh = videoEl.videoHeight;
          const useContain = cameraFramingModeRef.current === "contain";
          if (useContain) {
            ctx.fillStyle = "#000000";
            ctx.fillRect(0, 0, cw, ch);
          }
          const digitalZoom =
            hardwareZoomSupportedRef.current && Boolean(liveCameraStreamRef.current)
              ? 1
              : zoomLevelRef.current;
          const baseScale = useContain ? Math.min(cw / vw, ch / vh) : Math.max(cw / vw, ch / vh);
          const scaleFactor = baseScale * digitalZoom;
          const dw = vw * scaleFactor;
          const dh = vh * scaleFactor;
          const dx = (cw - dw) / 2;
          const dy = (ch - dh) / 2;
          const activeFilter = combinedFilterStyleRef.current;
          ctx.save();
          if (activeFilter && activeFilter !== "none" && "filter" in ctx) {
            ctx.filter = activeFilter;
          }
          if (facingModeRef.current === "user") {
            ctx.translate(cw, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(videoEl, dx, dy, dw, dh);
          ctx.restore();
          capturedPhotoUrl = snapCanvas.toDataURL("image/jpeg", 0.94);
        }
      } catch {
        capturedPhotoUrl = selectedPhoto;
      }
    }

    const photoClip: StudioClip = {
      id: "cam-photo-" + Date.now(),
      title: "لقطة كاميرا HD",
      url: capturedPhotoUrl,
      mediaType: "image",
      durationSec: 4,
      trimStartSec: 0,
      trimEndSec: 4,
      transitionAfter: "fade",
    };
    setSelectedPhoto(capturedPhotoUrl);
    setStudioClips([photoClip]);
    showToast("تم التقاط الصورة بنجاح بدقة عالية! 📸");
    setTimeout(() => {
      setMainMode("creative");
      setStudioStep("studio");
    }, 300);
  };

  const handleShutterClick = () => {
    if (durationMode === "photo") {
      handleCapturePhoto();
    } else if (durationMode === "text") {
      audioService.playClickSound();
      setMainMode("creative");
      setStudioStep("studio");
      showToast("تم فتح استوديو المونتاج لمنشورك النصي");
    } else {
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
        setCountdownRemaining(null);
        showToast("تم إلغاء مؤقت التسجيل");
        return;
      }
      if (isRecording) handleStopRecording();
      else handleStartRecording();
    }
  };

  const handleSelectMainMode = (mode: StudioMainMode) => {
    audioService.playClickSound();
    if (mode === "live") {
      if (onOpenLiveStream) {
        onClose();
        onOpenLiveStream();
      } else {
        showToast("جاري فتح استوديو البث المباشر...");
      }
      return;
    }
    setMainMode(mode);
    if (mode === "creative") {
      setStudioStep("studio");
    } else if (mode === "creative_space") {
      setStudioStep("creative_space");
    } else {
      setStudioStep("camera");
    }
  };

  const applyAutoCutPreset = (presetName: string, filterId: string, speed: string, track: string) => {
    setActiveFilterId(filterId);
    setVideoSpeed(speed);
    setMusicTitle(track);
    setIsAutoCutApplied(true);
    audioService.playClickSound();
    showToast("تم تطبيق قالب AutoCut: " + presetName + " ✨");
  };

  const handleInstallFilterPack = (packId: string) => {
    const updated = saveInstalledFilterId(packId);
    setInstalledFilterIds(updated);
  };

  const handleSaveCurrentDraft = (customTitle?: string) => {
    freshEmptyProjectRef.current = false;
    const draft = buildCurrentDraftSnapshot(customTitle, false);
    const nextDrafts = saveStudioDraft(draft);
    saveActiveProjectDraft({ ...draft, id: "active-project-draft" });
    setLastAutoSavedAt(draft.savedAt);
    setDrafts(nextDrafts);
    showToast("تم حفظ المسودة «" + draft.title + "» بنجاح ✅");
  };

  const handleLoadDraft = (draft: StudioDraft) => {
    audioService.playClickSound();
    freshEmptyProjectRef.current = draft.clips.length === 0;
    setStudioClips(draft.clips);
    setAspectRatio(draft.aspectRatio);
    if (draft.exportQuality) setExportQuality(draft.exportQuality);
    setActiveFilterId(draft.activeFilterId);
    setFilterIntensity(draft.filterIntensity ?? 100);
    setSaturation(draft.saturation);
    setBrightness(draft.brightness);
    setContrast(draft.contrast);
    setShadows(draft.shadows);
    setWarmth(draft.warmth);
    setScale(draft.scale);
    setRotation(draft.rotation);
    setFlipH(draft.flipH);
    setFlipV(draft.flipV);
    setMotionBlur(draft.motionBlur);
    setEntryAnimation(draft.entryAnimation);
    setVideoSpeed(draft.videoSpeed);
    setMusicTitle(draft.musicTitle);
    setAudioEngineering(draft.audioEngineering);
    setTextOverlays(draft.textOverlays);
    setCanvasElements(draft.canvasElements || []);
    setVisualEffectLayers(draft.visualEffectLayers || []);
    setAutoCaptions(draft.autoCaptions);
    setOverlayPipUrl(draft.overlayPipUrl);
    setPipOverlay(draft.pipOverlay ?? null);
    setModel(draft.model);
    setHorsepower(draft.horsepower);
    setAcceleration(draft.acceleration);
    setCaption(draft.caption);
    setFxOverlay(draft.fxOverlay ?? DEFAULT_FX_OVERLAY_STATE);
    if (draft.clips[0]) setSelectedPhoto(draft.clips[0].url);
    saveActiveProjectDraft({ ...draft, id: "active-project-draft" });
    setLastAutoSavedAt(draft.savedAt);
    setMainMode("creative");
    setStudioStep("studio");
    showToast("تم استرجاع المسودة: " + draft.title + " ✨");
  };

  const handleRenameDraft = (draftId: string, newTitle: string) => {
    audioService.playClickSound();
    setDrafts(renameStudioDraft(draftId, newTitle));
    showToast("تم تحديث اسم المسودة ✓");
  };

  const handleDuplicateDraft = (draftId: string) => {
    audioService.playClickSound();
    setDrafts(duplicateStudioDraft(draftId));
    showToast("تم إنشاء نسخة من المسودة ⧉");
  };

  const handleDeleteDraft = (draftId: string) => {
    audioService.playClickSound();
    setDrafts(deleteStudioDraft(draftId));
    showToast("تم حذف المسودة");
  };

  const handleClearAllDrafts = () => {
    audioService.playClickSound();
    setDrafts(clearAllStudioDrafts());
    showToast("تم مسح جميع المسودات المحفوظة");
  };

  const handleCloseWithAutoSave = () => {
    flushProjectDraftOnExit(true, true);
    onClose();
  };

  const handleReturnHome = () => {
    flushProjectDraftOnExit(true, true);
    if (onReturnHome) {
      onReturnHome();
    } else {
      onClose();
    }
  };

  const handleStartFreshProject = (nextStep: StudioStep = "studio") => {
    audioService.playClickSound();
    freshEmptyProjectRef.current = true;
    skipNextAutoSaveRef.current = true;
    clearActiveProjectDraft();
    setLastAutoSavedAt(null);
    setIsRecording(false);
    setIsRecordingPaused(false);
    setPostRecordingModalOpen(false);
    setPendingRecordedClip(null);
    setElapsedSeconds(0);
    setStudioClips([]);
    setSelectedPhoto(photoOptions[0].url);
    setActiveFilterId("original");
    setStudioResolvedFilterCss(null);
    setFilterIntensity(100);
    setBrightness(100);
    setContrast(105);
    setSaturation(110);
    setShadows(20);
    setWarmth(0);
    setCutoutBackdrop("none");
    setAspectRatio("9:16");
    setExportQuality("1080P");
    setScale(100);
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setMotionBlur(0);
    setEntryAnimation("none");
    setDirectorMotionClass("");
    setIsAITrackingActive(false);
    setFxOverlay(DEFAULT_FX_OVERLAY_STATE);
    setVideoSpeed("1.0x");
    setIsAutoCutApplied(false);
    setTextOverlays([]);
    setSelectedTextId(null);
    setCanvasElements([]);
    setVisualEffectLayers([]);
    setAutoCaptions([]);
    setOverlayPipUrl(null);
    setPipOverlay(null);
    setLocalAudioUrl(null);
    setLocalAudioName(null);
    setMusicTitle(ORIGINAL_AUDIO_DEFAULT_TITLE);
    setAudioEngineering({
      originalMuted: false,
      originalVolume: 100,
      addedAudioVolume: 90,
      extractedAudioTrackName: null,
      voiceEnhanced: false,
      noiseReduction: false,
      voiceoverVolume: 100,
      voiceoverTracks: [],
      audioLayers: [],
    });
    setCaption("");
    setPostCategory("general_feed");
    setPrivacy("global_explore");
    setTaggedUsers([]);
    setLocationName("");
    setGpsVerification(null);
    setGpsError(null);
    setIsFetchingGps(false);
    setPublishAsStoreOffer(false);
    setAllowDuet(true);
    setScheduledAt(null);
    setMainMode(nextStep === "camera" ? "camera" : "creative");
    setStudioStep(nextStep);
    showToast("تم بدء مشروع جديد وتصفير المخطط الزمني ✨");
  };

  const handlePublishFinal = (coverUrl: string) => {
    const finalCaption = durationMode === "text" ? textContent : caption;
    if (!finalCaption.trim()) {
      showToast("يرجى كتابة وصف أو محتوى للمنشور");
      return;
    }

    const categoryMeta = getCategoryMeta(postCategory);
    const isPartner = categoryMeta.isPartnerHub;
    const postTitle = isPartner
      ? model
      : model === "سيارة رياضية هجينة — أداء رياضي عالٍ"
      ? categoryMeta.label
      : model;

    let publishResultMsg = "تم نشر المنشور على ساري X بنجاح! 🚀";
    try {
      const res = validateAndPublishPost({
        description: finalCaption,
        title: postTitle,
        tags: ["ساري_X", categoryMeta.shortLabel],
        visibility: privacy,
        scheduledAt,
      });
      publishResultMsg = res.message;
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "عذراً، هذا المحتوى مخالف لسياسة الأمان والأخلاق لمنصة ساري إكس."
      );
      return;
    }

    const primaryVideoClip = studioClips.find((c) =>
      isPlayableVideoClip(c.url, c.mediaType)
    );
    const resolvedMediaUrl = isPlayableVideoClip(coverUrl, "video")
      ? coverUrl
      : primaryVideoClip?.url ||
        coverUrl ||
        studioClips[0]?.url ||
        selectedPhoto ||
        "/src/assets/images/clean_media_studio_1795292281651.jpg";
    const resolvedMediaType: "video" | "image" = isVideoMediaUrl(
      resolvedMediaUrl,
      primaryVideoClip?.mediaType || studioClips[0]?.mediaType
    )
      ? "video"
      : "image";
    const resolvedPosterUrl =
      primaryVideoClip?.posterUrl ||
      (!isVideoMediaUrl(coverUrl) && coverUrl && coverUrl !== primaryVideoClip?.url
        ? coverUrl
        : undefined) ||
      studioClips[0]?.posterUrl;

    const marketSync = syncPublishedOfferToMarket({
      offerTitle: postTitle,
      description: finalCaption,
      mediaUrl: resolvedMediaUrl,
      posterUrl: resolvedPosterUrl,
      category: postCategory,
    });

    if (!marketSync.ok) {
      showToast(marketSync.reason || "تعذر توثيق العرض في السوق المفتوح.");
      return;
    }

    const totalDur = studioClips.reduce(
      (sum, c) => sum + Math.max(0.5, c.trimEndSec - c.trimStartSec),
      0
    );

    const parsedOfferPrice = Number(offerPriceSAR);
    const persistedAudioEng = cloneAudioEngineering(audioEngineering);
    const speedNum = parseFloat(videoSpeed) || 1;
    const resolvedTitle = resolvePublishedMusicTitle(
      musicTitle,
      persistedAudioEng,
      resolvedMediaType === "video"
    );
    const newVideo: VideoPost = {
      id: "sari-user-" + Date.now(),
      category: postCategory,
      isPartnerHub: isPartner,
      postTitle,
      createdAt: new Date().toISOString(),
      creator: {
        name: userProfile?.name || "ساري العتيبي",
        handle: userProfile?.handle || "SariX_User",
        avatar: userProfile?.avatar || SARI_NEUTRAL_AVATAR,
        verified: userProfile?.verified ?? true,
        isFollowing: true,
        bio: userProfile?.bio || "مؤسس منصة ساري X الشاملة للإبداع والمحتوى والمتاجر",
        badgeText: isPartner ? "VIP Partner" : userProfile?.badgeText || "Sari Creator",
      },
      caption: finalCaption,
      tags: isPartner
        ? ["ساري_X", "متاجر_ساري", "السوق_المفتوح", "اكسبلور"]
        : ["ساري_X", categoryMeta.shortLabel.replace(/\s+/g, "_"), "إبداع", "اكسبلور"],
      carSpecs: isPartner
        ? {
            model: postTitle,
            engine: "V8 / Turbocharged Performance",
            horsepower,
            acceleration,
            topSpeed: "345 كم/س",
            priceEstimate: "2,500,000 ريال",
          }
        : {
            model: postTitle,
            engine: categoryMeta.label,
            horsepower: "",
            acceleration: "",
            topSpeed: "",
            priceEstimate: "",
          },
      musicTitle: speedNum !== 1 ? resolvedTitle + " (" + videoSpeed + ")" : resolvedTitle,
      mediaUrl: resolvedMediaUrl,
      posterUrl: resolvedPosterUrl,
      mediaType: resolvedMediaType,
      fileSizeBytes: primaryVideoClip?.fileSizeBytes || studioClips[0]?.fileSizeBytes,
      fileFormat: primaryVideoClip?.fileFormat || studioClips[0]?.fileFormat,
      codecFallbackMode: primaryVideoClip?.codecFallbackMode || studioClips[0]?.codecFallbackMode,
      likes: 1,
      commentsCount: 0,
      savesCount: 0,
      sharesCount: 0,
      isLiked: true,
      isSaved: false,
      isFollowing: true,
      createdTime: "الآن",
      aspectRatio,
      filterStyle: combinedFilterStyle,
      filterIntensity,
      transformStyle,
      motionClass: finalMotionClass,
      isAnimatedVideo: Boolean(
        finalMotionClass ||
          (entryAnimation && entryAnimation !== "none") ||
          isAITrackingActive ||
          studioClips.some((c) => Boolean(c.keyframes && c.keyframes.length > 0))
      ),
      playbackRate: speedNum,
      stickers: overlayStickers.map((s) => s.content),
      textOverlays,
      canvasElements,
      visualEffectLayers,
      autoCaptions,
      pipOverlay,
      originalVolume: persistedAudioEng?.originalMuted ? 0 : persistedAudioEng?.originalVolume ?? 100,
      addedAudioVolume: persistedAudioEng?.addedAudioVolume ?? 90,
      audioEngineering: persistedAudioEng,
      privacy,
      isGlobalExplore: privacy === "global_explore",
      taggedUsers,
      locationName: locationName || undefined,
      fieldVerified: marketSync.isFieldVerified,
      gpsVerification: marketSync.isFieldVerified && gpsVerification ? gpsVerification : undefined,
      storeName:
        publishAsStoreOffer || postCategory === "accessories_and_stores" || marketSync.isFieldVerified
          ? marketSync.resolvedStoreName
          : undefined,
      offerPriceSAR:
        (publishAsStoreOffer || postCategory === "accessories_and_stores") &&
        Number.isFinite(parsedOfferPrice) &&
        parsedOfferPrice > 0
          ? parsedOfferPrice
          : undefined,
      allowDuet,
      scheduledAt,
      clipsCount: studioClips.length,
      totalDurationSec: Number(totalDur.toFixed(1)),
      comments: [],
    };

    onPublish(newVideo);
    handleStartFreshProject("camera");
    showToast(
      marketSync.isFieldVerified
        ? publishResultMsg + " (تم توثيق المتجر ميدانياً عبر GPS ✓)"
        : publishResultMsg
    );
    onClose();
  };

  const recordingProgress = maxSeconds > 0 ? (elapsedSeconds / maxSeconds) * 100 : 0;
  const renderTextOverlaysLayer = (interactive: boolean) => (
    <>
      {canvasElements.map((el) => (
        <div
          key={el.id}
          onClick={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            setIsTextStudioOpen(true);
          }}
          style={{
            left: el.xPercent + "%",
            top: el.yPercent + "%",
            opacity: (el.opacity ?? 100) / 100,
            transform: "translate(-50%, -50%) scale(" + el.scale + ") rotate(" + el.rotation + "deg)",
            zIndex: el.zIndex ?? 15,
          }}
          className={
            "absolute select-none " +
            (interactive ? "cursor-pointer" : "pointer-events-none") +
            " " +
            getAnimationClass(el.animation)
          }
        >
          {el.kind === "hud" ? (
            <div className="bg-black/80 backdrop-blur-md border border-cyan-400/70 px-3 py-1.5 rounded-2xl text-right shadow-xl whitespace-nowrap">
              <div className="text-[9px] font-mono text-cyan-300 font-black">
                {el.hudStyle === "porsche_chrono"
                  ? "PORSCHE CHRONO"
                  : el.hudStyle === "lambo_corsa"
                  ? "CORSA V12"
                  : "AMG TELEMETRY"}
              </div>
              <div className="text-sm font-mono font-black text-white">{el.label}</div>
            </div>
          ) : (
            <div className="bg-black/70 backdrop-blur-md border border-cyan-400/60 px-3 py-1 rounded-xl flex items-center gap-1.5 text-xs font-black text-white shadow-xl whitespace-nowrap">
              {el.icon && <i className={"fa-solid " + el.icon + " " + (el.color || "text-cyan-400")} />}
              <span>{el.label}</span>
            </div>
          )}
        </div>
      ))}

      {textOverlays.map((item) => {
        const isSelected = interactive && selectedTextId === item.id;
        const boxClasses =
          item.bgStyle === "pill_dark"
            ? "bg-black/75 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/15"
            : item.bgStyle === "pill_cyan"
            ? "bg-cyan-500/85 text-black px-3 py-1.5 rounded-xl shadow-lg"
            : item.bgStyle === "outline"
            ? "px-2.5 py-1 border-2 border-white/80 rounded-xl bg-black/25"
            : "drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]";

        return (
          <div
            key={item.id}
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              setSelectedTextId(item.id);
              setIsTextStudioOpen(true);
            }}
            style={{
              left: item.xPercent + "%",
              top: item.yPercent + "%",
              transform: "translate(-50%, -50%) rotate(" + item.rotation + "deg)",
              fontFamily: String.fromCharCode(34) + item.fontFamily + String.fromCharCode(34) + ", sans-serif",
              fontSize: item.fontSize + "px",
              color: item.bgStyle === "pill_cyan" ? "#000000" : item.color,
              textAlign: item.align,
              zIndex: item.zIndex ?? 20,
            }}
            className={
              "absolute max-w-[88%] whitespace-pre-wrap break-words font-black leading-snug select-none transition-shadow " +
              (interactive ? "cursor-pointer" : "pointer-events-none") +
              " " +
              boxClasses +
              " " +
              getAnimationClass(item.animation) +
              " " +
              (isSelected ? "ring-2 ring-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.6)]" : "")
            }
          >
            {item.text}
          </div>
        );
      })}
    </>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-0 md:p-4 animate-in fade-in select-none">
      <div
        className={
          "relative w-full h-dvh bg-neutral-950 border-neutral-800 md:border md:rounded-3xl shadow-2xl flex flex-col overflow-hidden transition-all " +
          (studioStep === "camera"
            ? "sm:max-w-[480px] sm:h-[92vh]"
            : "md:w-[95vw] md:max-w-[1040px] md:h-[90vh]")
        }
      >
        {/* Hidden Audio Input */}
        <input
          ref={localAudioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={handleLocalAudioUpload}
        />

        {localAudioUrl ? (
          <audio
            ref={localAudioElRef}
            src={localAudioUrl || undefined}
            onEnded={() => setPreviewingTrackId(null)}
            className="hidden"
          />
        ) : null}
        <audio
          ref={libraryPreviewAudioRef}
          onEnded={() => setPreviewingTrackId(null)}
          className="hidden"
        />

        {/* Shutter Flash */}
        {isShutterFlashing && (
          <div className="absolute inset-0 bg-white z-50 pointer-events-none animate-out fade-out duration-250" />
        )}

        {/* Self-Timer Countdown */}
        {countdownRemaining !== null && (
          <div className="absolute inset-0 z-50 bg-black/70 flex items-center justify-center pointer-events-none">
            <div className="text-7xl font-black text-cyan-400 font-mono drop-shadow-[0_0_20px_#22d3ee] animate-pulse">
              {countdownRemaining}
            </div>
          </div>
        )}

        {/* Toast */}
        {toastMessage && (
          <div className="absolute top-14 left-4 right-4 z-[70] p-2.5 bg-cyan-950/95 border border-cyan-500 rounded-xl shadow-2xl text-center text-xs font-bold text-cyan-200 animate-in fade-in duration-200">
            {toastMessage}
          </div>
        )}

        {/* ----------------- 1. CAMERA VIEWFINDER (studioStep === "camera") ----------------- */}
        {studioStep === "camera" && (
          <div className="relative flex-1 flex flex-col overflow-hidden bg-black">
            {/* Top Camera Toolbar */}
            <div className="absolute top-0 left-0 right-0 z-20 p-3 bg-linear-to-b from-black/85 via-black/40 to-transparent flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  if (isEffectsDrawerOpen) {
                    setIsEffectsDrawerOpen(false);
                  } else if (isHudDrawerOpen) {
                    setIsHudDrawerOpen(false);
                  } else if (isAudioDrawerOpen) {
                    setIsAudioDrawerOpen(false);
                  } else {
                    handleCloseWithAutoSave();
                  }
                }}
                className="py-1 px-2.5 rounded-lg bg-black/60 backdrop-blur-md border border-neutral-700 text-white hover:border-cyan-400 flex items-center gap-1 text-xs font-bold cursor-pointer transition-colors shrink-0"
              >
                <i className="fa-solid fa-arrow-right text-[10px] text-cyan-400" />
                <span>رجوع</span>
              </button>

              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setIsAudioDrawerOpen(true);
                  }}
                  className="px-2.5 py-1 bg-black/70 backdrop-blur-md border border-cyan-500/60 hover:border-cyan-400 rounded-full flex items-center gap-1.5 text-xs text-white max-w-[140px] cursor-pointer transition-all shadow-md active:scale-95"
                >
                  <i className="fa-solid fa-music text-cyan-400 text-[10px]" />
                  <span className="truncate text-[11px] font-bold">
                    {musicTitle ? musicTitle : "إضافة صوت"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectMainMode("creative_space")}
                  className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 backdrop-blur-md border border-amber-400/70 rounded-full flex items-center gap-1 text-[11px] font-black text-amber-200 cursor-pointer transition-all shadow-md whitespace-nowrap shrink-0 active:scale-95"
                >
                  <i className="fa-solid fa-wand-magic-sparkles text-amber-400 text-[10px]" />
                  <span>مساحة الإبداع</span>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleCameraUndo}
                  disabled={cameraHistoryPast.length === 0}
                  className="px-2 py-1 rounded-lg backdrop-blur-md border border-cyan-500/50 bg-black/65 text-cyan-300 disabled:opacity-35 disabled:pointer-events-none flex items-center gap-1 text-[10px] font-black cursor-pointer tabular-nums"
                  title="تراجع خطوة واحدة للخلف"
                >
                  <i className="fa-solid fa-rotate-right text-[9px]" />
                  <span>تراجع{cameraHistoryPast.length > 0 ? " (" + cameraHistoryPast.length + ")" : ""}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsHudDrawerOpen(!isHudDrawerOpen)}
                  className={
                    "px-2 py-1 rounded-lg backdrop-blur-md border flex items-center gap-1 text-[10px] font-bold cursor-pointer " +
                    (activeHud !== "none"
                      ? "bg-cyan-950/80 text-cyan-300 border-cyan-400"
                      : "bg-black/50 border-neutral-700 text-neutral-300")
                  }
                >
                  <i className="fa-solid fa-gauge text-[10px]" />
                  <span>HUD</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsFlashActive(!isFlashActive);
                    showToast(isFlashActive ? "تم إيقاف الفلاش" : "تم تفعيل الفلاش ⚡");
                  }}
                  className={
                    "w-7 h-7 rounded-full backdrop-blur-md border flex items-center justify-center text-xs cursor-pointer " +
                    (isFlashActive
                      ? "bg-amber-400 text-black border-amber-300"
                      : "bg-black/50 border-neutral-700 text-neutral-300")
                  }
                >
                  <i className="fa-solid fa-bolt" />
                </button>
              </div>
            </div>

            {/* Left Vertical Camera Action Tools */}
            <div className="absolute top-14 left-3 z-20 flex flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={flipCameraDuringRecording}
                title={
                  currentFacingMode === "environment"
                    ? "عكس إلى الكاميرا الأمامية"
                    : "عكس إلى الكاميرا الخلفية"
                }
                className="flex flex-col items-center gap-0.5 cursor-pointer group"
              >
                <div
                  className={
                    "w-8 h-8 rounded-full backdrop-blur-md border flex items-center justify-center text-white text-xs transition-all " +
                    (isRecording
                      ? "bg-cyan-500/25 border-cyan-400 text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.45)]"
                      : "bg-black/55 border-neutral-700 group-hover:border-cyan-400")
                  }
                >
                  <i
                    className={
                      "fa-solid fa-camera-rotate transition-transform duration-300 " +
                      (isFlippingCamera ? "rotate-180 scale-110 text-cyan-300" : "")
                    }
                  />
                </div>
                <span className="text-[9px] font-bold text-neutral-200">
                  {currentFacingMode === "user" ? "الأمامية" : "الخلفية"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  setIsTextStudioOpen(true);
                }}
                className="flex flex-col items-center gap-0.5 cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-cyan-500 text-black border border-cyan-300 flex items-center justify-center text-xs font-black shadow-lg">
                  Aa
                </div>
                <span className="text-[9px] font-bold text-cyan-300">النص</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  setIsAudioDrawerOpen(true);
                }}
                className="flex flex-col items-center gap-0.5 cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-black/55 backdrop-blur-md border border-neutral-700 flex items-center justify-center text-rose-400 text-xs">
                  <i className="fa-solid fa-music" />
                </div>
                <span className="text-[9px] font-bold text-neutral-200">الصوت</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const speeds = ["0.5x", "1.0x", "2.0x", "3.0x"];
                  const nextSpeed = speeds[(speeds.indexOf(videoSpeed) + 1) % speeds.length];
                  setVideoSpeed(nextSpeed);
                  audioService.playClickSound();
                  showToast("سرعة التصوير: " + nextSpeed);
                }}
                className="flex flex-col items-center gap-0.5 cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-black/55 backdrop-blur-md border border-neutral-700 flex items-center justify-center text-cyan-400 text-[10px] font-mono font-bold">
                  {videoSpeed}
                </div>
                <span className="text-[9px] font-bold text-neutral-200">السرعة</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const delays: (0 | 3 | 10)[] = [0, 3, 10];
                  const nextDelay = delays[(delays.indexOf(timerDelay) + 1) % delays.length];
                  setTimerDelay(nextDelay);
                  audioService.playClickSound();
                }}
                className="flex flex-col items-center gap-0.5 cursor-pointer"
              >
                <div
                  className={
                    "w-8 h-8 rounded-full backdrop-blur-md border flex items-center justify-center text-xs " +
                    (timerDelay > 0
                      ? "bg-cyan-500 text-black border-cyan-300 font-bold"
                      : "bg-black/55 border-neutral-700 text-white")
                  }
                >
                  <i className="fa-solid fa-stopwatch" />
                </div>
                <span className="text-[9px] font-bold text-neutral-200">
                  {timerDelay > 0 ? timerDelay + "ث" : "مؤقت"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setIsEffectsDrawerOpen(!isEffectsDrawerOpen)}
                className="flex flex-col items-center gap-0.5 cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-cyan-950/90 border border-cyan-400 text-cyan-300 flex items-center justify-center text-xs shadow-md">
                  <i className="fa-solid fa-wand-magic-sparkles" />
                </div>
                <span className="text-[9px] font-bold text-cyan-300 leading-tight text-center">الفلاتر والألوان</span>
              </button>
            </div>

            {/* Central Fullscreen Camera Viewport Display */}
            <div
              onTouchStart={handleViewportTouchStart}
              onTouchMove={handleViewportTouchMove}
              onTouchEnd={handleViewportTouchEnd}
              onWheel={handleViewportWheelZoom}
              className={
                "relative flex-1 w-full h-full overflow-hidden flex items-center justify-center " +
                (durationMode !== "text" ? "touch-none" : "") +
                " " +
                getCutoutClasses()
              }
            >
              {durationMode === "text" ? (
                <div
                  className={
                    "w-full h-full flex flex-col items-center justify-center p-6 pb-48 text-center transition-all " +
                    (textBgStyle === "amg_cyan"
                      ? "bg-gradient-to-br from-cyan-950 via-neutral-900 to-black text-white"
                      : textBgStyle === "carbon"
                      ? "bg-gradient-to-b from-neutral-900 via-black to-neutral-950 text-white"
                      : textBgStyle === "sunset"
                      ? "bg-gradient-to-br from-amber-950 via-rose-950 to-black text-white"
                      : "bg-gradient-to-br from-emerald-950 via-neutral-950 to-black text-white")
                  }
                >
                  <div className="mb-4">
                    <SariXBrandEmblem size={36} glow={true} />
                  </div>
                  <textarea
                    rows={4}
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    className="w-full max-w-xs bg-transparent text-center text-base lg:text-lg font-black text-white placeholder-neutral-500 focus:outline-hidden resize-none leading-relaxed"
                    placeholder="اكتب منشورك هنا..."
                  />
                  <div className="mt-4 flex items-center gap-2 bg-black/60 p-1.5 rounded-full border border-neutral-800">
                    {(["amg_cyan", "carbon", "sunset", "emerald"] as const).map((bg) => (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => setTextBgStyle(bg)}
                        className={
                          "w-6 h-6 rounded-full border-2 cursor-pointer " +
                          (bg === "amg_cyan"
                            ? "bg-cyan-500"
                            : bg === "carbon"
                            ? "bg-neutral-800"
                            : bg === "sunset"
                            ? "bg-amber-600"
                            : "bg-emerald-600") +
                          " " +
                          (textBgStyle === bg ? "border-white scale-110" : "border-transparent")
                        }
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <video
                    id="sari-camera-preview"
                    ref={cameraVideoRef}
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={() => setHasFirstVideoFrame(true)}
                    onCanPlay={() => setHasFirstVideoFrame(true)}
                    onLoadedData={() => setHasFirstVideoFrame(true)}
                    onPlaying={() => setHasFirstVideoFrame(true)}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: cameraFramingMode,
                      filter: combinedFilterStyle,
                      transform:
                        (currentFacingMode === "user" ? "scaleX(-1) " : "") +
                        "scale(" +
                        (zoomBounds.hardwareSupported && hasLiveCameraStream ? 1 : zoomLevel).toFixed(3) +
                        ") translateZ(0)",
                      backfaceVisibility: "hidden",
                      willChange: "transform",
                    }}
                    className={
                      "absolute inset-0 w-full h-full transition-opacity duration-200 ease-out " +
                      (cutoutBackdrop !== "none" ? "scale-90 rounded-3xl shadow-2xl border border-white/20" : "") +
                      " " +
                      (hasLiveCameraStream && hasFirstVideoFrame ? "opacity-100 z-10" : "opacity-0 pointer-events-none") +
                      " " +
                      (isCameraStabilized ? "" : activeMotionClass)
                    }
                  />
                  {!(hasLiveCameraStream && hasFirstVideoFrame) && (selectedPhoto || photoOptions[0]?.url) ? (
                    <img
                      ref={fallbackPreviewImgRef}
                      src={selectedPhoto || photoOptions[0].url}
                      alt="Camera View"
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: cameraFramingMode,
                        filter: combinedFilterStyle,
                        transform:
                          (currentFacingMode === "user" ? "scaleX(-1) " : "") +
                          "scale(" +
                          zoomLevel.toFixed(3) +
                          ") translateZ(0)",
                        backfaceVisibility: "hidden",
                        willChange: "transform",
                      }}
                      className={
                        "absolute inset-0 w-full h-full " +
                        (cutoutBackdrop !== "none" ? "scale-90 rounded-3xl shadow-2xl border border-white/20" : "") +
                        " " +
                        (isCameraStabilized ? "" : activeMotionClass)
                      }
                    />
                  ) : null}

                  {!hasLiveCameraStream &&
                    !isPermissionBannerDismissed &&
                    (!cameraPermissionGranted || cameraPermissionError) && (
                      <div className="absolute bottom-52 left-1/2 -translate-x-1/2 z-30 w-[92%] max-w-[360px] bg-black/90 backdrop-blur-md border border-amber-500/60 rounded-2xl p-3 flex items-center justify-between gap-2 shadow-2xl">
                        <div className="min-w-0 text-right flex-1">
                          <div className="text-[11px] font-black text-amber-400">
                            {cameraPermissionGranted
                              ? "تفعيل عدسة الكاميرا المباشرة"
                              : "إذن الكاميرا مطلوب لتشغيل العدسة"}
                          </div>
                          <div className="text-[10px] text-neutral-300 leading-snug">
                            {cameraPermissionError || "اضغط لمنح الإذن أو تفعيل وضع التصوير البديل."}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={grantCameraPermissionAndStart}
                          className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-[10px] font-black shrink-0 cursor-pointer transition-colors shadow-md"
                        >
                          طلب إذن وتشغيل الكاميرا الآن 📷
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCameraPermissionGranted(true);
                            setCameraPermissionError(null);
                            setIsPermissionBannerDismissed(true);
                            showToast("تم تفعيل الوضع البديل للتصوير 📷");
                          }}
                          className="w-7 h-7 rounded-full bg-neutral-800 hover:bg-neutral-700 text-neutral-300 flex items-center justify-center text-xs shrink-0 cursor-pointer"
                          title="استخدام الوضع البديل"
                        >
                          ✕
                        </button>
                      </div>
                    )}

                  {/* Active Camera Lens, Stabilization & Framing Badges */}
                  <div className="absolute top-14 left-14 z-20 flex flex-wrap items-center gap-1">
                    <div className="px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-[9px] font-bold text-amber-300 flex items-center gap-1 pointer-events-none">
                      <span
                        className={
                          "w-1.5 h-1.5 rounded-full " +
                          (isRecording ? "bg-red-500 animate-pulse" : hasLiveCameraStream ? "bg-emerald-400" : "bg-cyan-400")
                        }
                      />
                      <span>{currentFacingMode === "user" ? "الأمامية" : "الخلفية"} · HD</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        const next = !isCameraStabilized;
                        setIsCameraStabilized(next);
                        showToast(next ? "تم تفعيل تثبيت العدسة ومنع الاهتزاز 🛡️" : "تم إيقاف التثبيت");
                      }}
                      title="تثبيت الاهتزاز ومنع تذبذب العدسة"
                      className={
                        "px-2 py-0.5 rounded-full backdrop-blur-md border text-[9px] font-bold flex items-center gap-1 cursor-pointer transition-colors " +
                        (isCameraStabilized
                          ? "bg-emerald-950/75 border-emerald-400/60 text-emerald-300"
                          : "bg-black/60 border-white/15 text-neutral-300")
                      }
                    >
                      <i className="fa-solid fa-shield-halved text-[8px]" />
                      <span>{isCameraStabilized ? "مثبّت" : "عادي"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        const next = cameraFramingMode === "cover" ? "contain" : "cover";
                        setCameraFramingMode(next);
                        showToast(
                          next === "contain"
                            ? "عرض الإطار الكامل للعدسة دون قص (100%) 📐"
                            : "عرض ملء الشاشة بنمط تيك توك (9:16) 📱"
                        );
                      }}
                      title="تبديل أبعاد إطار الكاميرا (ملء الشاشة / الإطار الكامل)"
                      className={
                        "px-2 py-0.5 rounded-full backdrop-blur-md border text-[9px] font-bold flex items-center gap-1 cursor-pointer transition-colors " +
                        (cameraFramingMode === "contain"
                          ? "bg-cyan-950/80 border-cyan-400/70 text-cyan-300"
                          : "bg-black/60 border-white/15 text-neutral-200")
                      }
                    >
                      <i className="fa-solid fa-expand text-[8px]" />
                      <span>{cameraFramingMode === "contain" ? "إطار كامل" : "ملء 9:16"}</span>
                    </button>
                  </div>

                  {/* Ultra-Smooth Zoom Control */}
                  <div
                    onTouchStart={(e) => e.stopPropagation()}
                    onTouchMove={(e) => e.stopPropagation()}
                    className={
                      "absolute left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 transition-all " +
                      (isRecording ? "bottom-52" : "bottom-48")
                    }
                  >
                    <div className="flex items-center gap-1 bg-black/70 backdrop-blur-md border border-white/15 px-1.5 py-1 rounded-full shadow-lg">
                      {(zoomBounds.min < 0.9 ? [0.5, 1, 2, 3] : [1, 2, 3]).map((preset) => {
                        const isDisabled = preset < zoomBounds.min - 0.05 || preset > zoomBounds.max;
                        const isActive = Math.abs(zoomLevel - preset) < 0.2;
                        return (
                          <button
                            key={preset}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => {
                              audioService.playClickSound();
                              applyCameraZoom(preset, { interactive: false });
                            }}
                            className={
                              "min-w-[30px] h-6 px-1.5 rounded-full text-[10px] font-mono font-black transition-all cursor-pointer " +
                              (isActive
                                ? "bg-cyan-400 text-black shadow-[0_0_10px_rgba(34,211,238,0.6)] scale-105"
                                : "text-neutral-200 hover:text-white") +
                              " " +
                              (isDisabled ? "opacity-30 cursor-not-allowed" : "")
                            }
                          >
                            {preset}x
                          </button>
                        );
                      })}
                      <span
                        ref={zoomReadoutRef}
                        className="px-2 h-6 rounded-full bg-neutral-900 border border-cyan-400/50 text-cyan-300 text-[10px] font-mono font-black flex items-center tabular-nums"
                      >
                        {zoomLevel.toFixed(1)}x
                      </span>
                    </div>

                    <div
                      dir="ltr"
                      className="flex items-center gap-1.5 bg-black/65 backdrop-blur-md border border-white/15 px-2.5 py-1 rounded-full shadow-md w-[196px]"
                    >
                      <button
                        type="button"
                        onClick={() => applyCameraZoom(zoomLevelRef.current - 0.25, { interactive: false })}
                        className="text-[11px] font-black text-neutral-300 hover:text-white w-4 h-4 flex items-center justify-center cursor-pointer"
                        aria-label="تصغير"
                      >
                        −
                      </button>
                      <input
                        ref={zoomSliderInputRef}
                        type="range"
                        min={zoomBounds.min}
                        max={zoomBounds.max}
                        step={0.05}
                        defaultValue={zoomLevel}
                        onInput={(e) => {
                          const val = parseFloat((e.target as HTMLInputElement).value);
                          applyCameraZoom(val, { interactive: true });
                        }}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          applyCameraZoom(val, { interactive: false });
                        }}
                        className="flex-1 accent-cyan-400 h-1.5 cursor-pointer touch-pan-x"
                        aria-label="شريط تقريب الكاميرا السريع"
                      />
                      <button
                        type="button"
                        onClick={() => applyCameraZoom(zoomLevelRef.current + 0.25, { interactive: false })}
                        className="text-[11px] font-black text-neutral-300 hover:text-white w-4 h-4 flex items-center justify-center cursor-pointer"
                        aria-label="تكبير"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {activeFilterId === "motion_blur" && (
                    <div className="absolute inset-0 pointer-events-none bg-[repeating-linear-gradient(90deg,transparent,transparent_40px,rgba(6,182,212,0.06)_40px,rgba(6,182,212,0.06)_42px)] animate-pulse" />
                  )}

                  {activeFilterId === "ai_track" && (
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="w-48 h-48 border-2 border-emerald-400/60 rounded-2xl relative animate-pulse flex items-center justify-center">
                        <span className="absolute top-1 left-2 text-[9px] font-mono text-emerald-400">AI TRACK: 99.4%</span>
                      </div>
                    </div>
                  )}

                  {/* Text Overlays Preview */}
                  {renderTextOverlaysLayer(true)}

                  {/* HUD Overlays */}
                  {activeHud === "amg_hud" && (
                    <div className="absolute top-14 right-3 bg-black/75 backdrop-blur-md border border-cyan-500/70 p-2.5 rounded-2xl text-right pointer-events-none shadow-xl">
                      <div className="flex items-center justify-between gap-3 mb-1">
                        <span className="text-[9px] font-black text-cyan-400 font-mono">SARI PRO HUD</span>
                        <SariXBrandEmblem size={12} />
                      </div>
                      <div className="flex items-baseline gap-1 justify-end font-mono">
                        <span className="text-xl font-black text-white leading-none">{simulatedSpeed}</span>
                        <span className="text-[10px] text-cyan-400 font-bold">KM/H</span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[9px] text-neutral-300 font-mono">
                        <span>RPM {simulatedRpm}</span>
                      </div>
                    </div>
                  )}

                  {activeHud === "porsche_chrono" && (
                    <div className="absolute top-14 right-3 bg-neutral-950/85 backdrop-blur-md border border-amber-500/80 p-2.5 rounded-2xl text-right pointer-events-none shadow-xl">
                      <div className="text-[9px] font-black text-amber-400 font-mono mb-1">SPORT CHRONO HUD</div>
                      <div className="text-xl font-black text-white font-mono leading-none">{simulatedSpeed} KM/H</div>
                    </div>
                  )}

                  {activeHud === "lambo_corsa" && (
                    <div className="absolute top-14 right-3 bg-black/85 backdrop-blur-md border border-red-500/80 p-2.5 rounded-2xl text-right pointer-events-none shadow-xl">
                      <div className="text-[9px] font-black text-red-400 font-mono mb-1">CORSA TELEMETRY V12</div>
                      <div className="text-xl font-black text-white font-mono leading-none">{simulatedSpeed} KM/H</div>
                    </div>
                  )}

                  {/* Active Stickers */}
                  <div className="absolute top-36 right-3 left-14 flex flex-wrap gap-1.5 pointer-events-auto">
                    {overlayStickers.map((s) => (
                      <div
                        key={s.id}
                        onClick={() => setOverlayStickers((prev) => prev.filter((item) => item.id !== s.id))}
                        className="bg-black/70 backdrop-blur-md border border-cyan-400/60 px-2 py-0.5 rounded-lg flex items-center gap-1 text-[10px] text-white cursor-pointer hover:border-red-500"
                      >
                        {s.type === "sticker" && s.icon && (
                          <i className={"fa-solid " + s.icon + " " + (s.color || "text-cyan-400") + " text-[9px]"} />
                        )}
                        <span className="font-bold">{s.content}</span>
                        <span className="text-neutral-400 text-[8px]">✕</span>
                      </div>
                    ))}
                  </div>

                  {/* Paused Recording Banner */}
                  {isRecording && isRecordingPaused && (
                    <div className="absolute bottom-48 left-3 right-3 z-30 bg-black/85 border border-amber-400/80 rounded-2xl p-2.5 flex items-center justify-between gap-2 shadow-2xl">
                      <div className="min-w-0 text-right">
                        <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                          <i className="fa-solid fa-pause text-[10px]" />
                          <span>التسجيل متوقف مؤقتاً ({elapsedSeconds}ث)</span>
                        </div>
                        <div className="text-[10px] text-neutral-300 truncate">
                          يمكنك تغيير زاوية التصوير الآن ثم استئناف نفس الفيديو.
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={handleTogglePauseRecording}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-500 text-black text-[11px] font-black cursor-pointer"
                        >
                          استئناف ▶
                        </button>
                        <button
                          type="button"
                          onClick={handleResetRecording}
                          className="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-[11px] font-black cursor-pointer"
                          title="تصفير وإلغاء التسجيل الحالي"
                        >
                          تصفير ↺
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStopRecording(false)}
                          className="px-2.5 py-1.5 rounded-xl bg-red-600 text-white text-[11px] font-black cursor-pointer"
                        >
                          إنهاء ⏹
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* HUD Drawer */}
            {isHudDrawerOpen && (
              <div className="absolute bottom-48 left-2 right-2 z-40 bg-neutral-950/95 backdrop-blur-md border border-cyan-500/50 rounded-2xl p-3 shadow-2xl text-right">
                <div className="flex items-center justify-between pb-2 border-b border-neutral-800 mb-2">
                  <span className="text-xs font-black text-white">عدادات لوحة القيادة (HUD)</span>
                  <button type="button" onClick={() => setIsHudDrawerOpen(false)} className="text-neutral-400 text-xs cursor-pointer">
                    ✕
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "amg_hud", label: "Mercedes AMG HUD", desc: "سرعة + تسارع" },
                    { id: "porsche_chrono", label: "Porsche Sport Chrono", desc: "توقيت الحلبة" },
                    { id: "lambo_corsa", label: "Lamborghini Corsa", desc: "شريط RPM" },
                    { id: "none", label: "بدون عداد", desc: "إخفاء العداد" },
                  ].map((hud) => (
                    <button
                      key={hud.id}
                      type="button"
                      onClick={() => {
                        setActiveHud(hud.id as HudStyle);
                        setIsHudDrawerOpen(false);
                      }}
                      className={
                        "p-2 rounded-xl border text-right cursor-pointer " +
                        (activeHud === hud.id ? "bg-cyan-950/80 border-cyan-400" : "bg-neutral-900 border-neutral-800")
                      }
                    >
                      <div className="text-[11px] font-bold text-white">{hud.label}</div>
                      <div className="text-[9px] text-neutral-400">{hud.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Unified Creative Studio Drawer */}
            {isEffectsDrawerOpen && (
              <div className="absolute bottom-48 left-2 right-2 z-40 bg-neutral-950/95 backdrop-blur-md border border-cyan-500/50 rounded-2xl p-3 shadow-2xl text-right">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-800 mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-white">
                    <i className="fa-solid fa-palette text-cyan-400" />
                    <span>الفلاتر والألوان</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCameraUndo}
                      disabled={cameraHistoryPast.length === 0}
                      className="px-2 py-1 rounded-lg bg-neutral-900 border border-cyan-500/45 text-cyan-300 disabled:opacity-35 text-[10px] font-black cursor-pointer tabular-nums"
                    >
                      تراجع ↶{cameraHistoryPast.length > 0 ? " (" + cameraHistoryPast.length + ")" : ""}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        setStudioResolvedFilterCss(null);
                        setActiveFilterId("original");
                        setFilterIntensity(100);
                        setBrightness(100);
                        setContrast(100);
                        setSaturation(100);
                        setWarmth(0);
                        setShadows(20);
                        showToast("تم تصفير الفلاتر والألوان ↺");
                      }}
                      className="px-2 py-1 rounded-lg bg-neutral-900 border border-rose-500/40 text-rose-300 text-[10px] font-bold cursor-pointer"
                    >
                      تصفير ↺
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEffectsDrawerOpen(false)}
                      className="px-1.5 text-neutral-400 hover:text-white text-xs cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {/* Unified Studio Tabs */}
                <div className="flex items-center gap-1 p-1 bg-neutral-900 rounded-xl border border-neutral-800 mb-2.5 text-[10px] font-bold overflow-x-auto no-scrollbar">
                  {[
                    { id: "all", label: "الكل معاً" },
                    { id: "filters", label: "الفلاتر" },
                    { id: "adjust", label: "الضبط والألوان" },
                    { id: "cutout", label: "قص الخلفية" },
                    { id: "autocut", label: "AutoCut" },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setEffectsSubTab(t.id as EffectsSubTab)}
                      className={
                        "flex-1 py-1.5 px-2 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0 " +
                        (effectsSubTab === t.id ? "bg-cyan-500 text-black font-black" : "text-neutral-400 hover:text-white")
                      }
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {(effectsSubTab === "all" || effectsSubTab === "filters" || effectsSubTab === "adjust") && (
                  <div className="space-y-3 max-h-56 overflow-y-auto no-scrollbar pr-0.5">
                    {(effectsSubTab === "all" || effectsSubTab === "filters") && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-1.5">
                          {filtersList.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => {
                                setStudioResolvedFilterCss(null);
                                setActiveFilterId(f.id);
                                audioService.playClickSound();
                                showToast("تم تفعيل: " + f.name);
                              }}
                              className={
                                "p-2 rounded-xl border text-right cursor-pointer " +
                                (activeFilterId === f.id
                                  ? "bg-cyan-950/80 border-cyan-400"
                                  : "bg-neutral-900 border-neutral-800 hover:bg-neutral-800")
                              }
                            >
                              <div className="flex items-center justify-between mb-0.5">
                                <span className="text-[11px] font-bold text-white truncate">{f.name}</span>
                                {f.badge && (
                                  <span className="text-[8px] font-black bg-cyan-500 text-black px-1 rounded">
                                    {f.badge}
                                  </span>
                                )}
                              </div>
                              <div className="text-[9px] text-neutral-400 line-clamp-1">{f.desc}</div>
                            </button>
                          ))}
                        </div>

                        {activeFilterId !== "original" && (
                          <div className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 text-[11px]">
                            <div className="flex justify-between text-neutral-300 mb-0.5">
                              <span>قوة الفلتر (Filter Intensity)</span>
                              <span className="font-mono text-cyan-400 font-bold tabular-nums">{filterIntensity}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={filterIntensity}
                              onChange={(e) => {
                                setStudioResolvedFilterCss(null);
                                setFilterIntensity(Number(e.target.value));
                              }}
                              className="w-full accent-cyan-400 h-1 cursor-pointer"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {(effectsSubTab === "all" || effectsSubTab === "adjust") && (
                      <div className="space-y-2.5 text-[11px] p-2.5 rounded-xl bg-neutral-900/80 border border-neutral-800">
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <span className="text-[10px] font-black text-amber-300">الضبط والألوان الرقمي:</span>
                          <div className="flex items-center gap-1">
                            {[
                              { label: "نيون ساري", br: 104, co: 118, sa: 132, wa: 0, sh: 15 },
                              { label: "سينمائي دافئ", br: 102, co: 112, sa: 110, wa: 24, sh: 28 },
                              { label: "تباين حاد", br: 98, co: 135, sa: 92, wa: 0, sh: 35 },
                            ].map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  audioService.playClickSound();
                                  setStudioResolvedFilterCss(null);
                                  setBrightness(preset.br);
                                  setContrast(preset.co);
                                  setSaturation(preset.sa);
                                  setWarmth(preset.wa);
                                  setShadows(preset.sh);
                                }}
                                className="px-2 py-0.5 rounded-md bg-neutral-950 border border-neutral-700 hover:border-cyan-400 text-[9px] font-bold text-neutral-200 cursor-pointer"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-neutral-300 mb-0.5">
                            <span>السطوع (Brightness)</span>
                            <span className="font-mono text-cyan-400 tabular-nums">{brightness}%</span>
                          </div>
                          <input
                            type="range"
                            min={60}
                            max={150}
                            value={brightness}
                            onChange={(e) => {
                              setStudioResolvedFilterCss(null);
                              setBrightness(Number(e.target.value));
                            }}
                            className="w-full accent-cyan-400 h-1 cursor-pointer"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-neutral-300 mb-0.5">
                            <span>التباين (Contrast)</span>
                            <span className="font-mono text-cyan-400 tabular-nums">{contrast}%</span>
                          </div>
                          <input
                            type="range"
                            min={60}
                            max={160}
                            value={contrast}
                            onChange={(e) => {
                              setStudioResolvedFilterCss(null);
                              setContrast(Number(e.target.value));
                            }}
                            className="w-full accent-cyan-400 h-1 cursor-pointer"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-neutral-300 mb-0.5">
                            <span>تشبع الألوان (Saturation)</span>
                            <span className="font-mono text-cyan-400 tabular-nums">{saturation}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={180}
                            value={saturation}
                            onChange={(e) => {
                              setStudioResolvedFilterCss(null);
                              setSaturation(Number(e.target.value));
                            }}
                            className="w-full accent-cyan-400 h-1 cursor-pointer"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-neutral-300 mb-0.5">
                            <span>الدفء السينمائي (Warmth)</span>
                            <span className="font-mono text-amber-400 tabular-nums">{warmth}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={70}
                            value={warmth}
                            onChange={(e) => {
                              setStudioResolvedFilterCss(null);
                              setWarmth(Number(e.target.value));
                            }}
                            className="w-full accent-amber-400 h-1 cursor-pointer"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-neutral-300 mb-0.5">
                            <span>الظلال (Shadows)</span>
                            <span className="font-mono text-cyan-400 tabular-nums">{shadows}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={shadows}
                            onChange={(e) => {
                              setStudioResolvedFilterCss(null);
                              setShadows(Number(e.target.value));
                            }}
                            className="w-full accent-cyan-400 h-1 cursor-pointer"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {effectsSubTab === "cutout" && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: "none", label: "أصلي (بدون عزل)", desc: "عرض كامل الشاشة" },
                      { id: "studio_dark", label: "أستوديو كربون داكن", desc: "عزل وتأطير السيارة" },
                      { id: "riyadh_night", label: "ليالي الرياض نيون", desc: "خلفية بوليفارد متوهجة" },
                      { id: "cyan_neon", label: "هالة سيان مستقبلية", desc: "أضواء مرسيدس EQ" },
                      { id: "desert_sunset", label: "غروب النفود الذهبي", desc: "طابع صحراوي فاخر" },
                    ].map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => {
                          setCutoutBackdrop(bg.id as CutoutBackdrop);
                          audioService.playClickSound();
                          showToast("خلفية العزل: " + bg.label);
                        }}
                        className={
                          "p-2 rounded-xl border text-right cursor-pointer " +
                          (cutoutBackdrop === bg.id
                            ? "bg-cyan-950 border-cyan-400 text-white"
                            : "bg-neutral-900 border-neutral-800 text-neutral-300")
                        }
                      >
                        <div className="text-[11px] font-bold">{bg.label}</div>
                        <div className="text-[9px] text-neutral-400">{bg.desc}</div>
                      </button>
                    ))}
                  </div>
                )}

                {effectsSubTab === "autocut" && (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        applyAutoCutPreset("حماسي سريع 15ث", "motion_blur", "2.0x", "Riyadh Midnight Drift Phonk")
                      }
                      className="w-full p-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/40 flex items-center justify-between cursor-pointer"
                    >
                      <span className="text-xs font-bold text-white">⚡ مونتاج تسارع وحلبة سريع (AutoCut)</span>
                      <span className="text-[10px] text-cyan-400 font-bold">تطبيق</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyAutoCutPreset("استعراض VIP فاخر", "neon_glow", "1.0x", "Maybach S680 Luxury Lounge Mix")
                      }
                      className="w-full p-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-amber-500/40 flex items-center justify-between cursor-pointer"
                    >
                      <span className="text-xs font-bold text-white">👑 قالب فخامة مايباخ الليلي</span>
                      <span className="text-[10px] text-amber-400 font-bold">تطبيق</span>
                    </button>
                  </div>
                )}
              </div>
            )}
            {/* Overlaid Translucent Bottom Controls for Fullscreen Camera Feed */}
            <div className="absolute bottom-0 left-0 right-0 z-30">
              <CameraBottomBar
                mainMode={mainMode}
                onSelectMainMode={handleSelectMainMode}
                durationMode={durationMode}
                onSelectDurationMode={(mode) => {
                  audioService.playClickSound();
                  setDurationMode(mode);
                }}
                isRecording={isRecording}
                isPaused={isRecordingPaused}
                isCountdownActive={countdownRemaining !== null}
                recordingProgress={recordingProgress}
                elapsedSeconds={elapsedSeconds}
                maxSeconds={maxSeconds}
                onShutterClick={handleShutterClick}
                onTogglePause={handleTogglePauseRecording}
                onStopRecording={() => handleStopRecording(false)}
                onOpenEffects={() => setIsEffectsDrawerOpen(!isEffectsDrawerOpen)}
                onOpenGallery={() => {
                  audioService.playClickSound();
                  setIsEffectsDrawerOpen(false);
                  setIsHudDrawerOpen(false);
                  setStudioStep("gallery");
                }}
                activeFilterName={currentFilterObj.name}
                recentThumbnail={selectedPhoto}
              />
            </div>

            {/* Post-Recording Options Modal */}
            {postRecordingModalOpen && pendingRecordedClip && (
              <div className="absolute inset-0 z-[65] bg-black/90 flex items-end sm:items-center justify-center p-3 sm:p-4 animate-in fade-in">
                <div className="w-full max-w-[400px] rounded-3xl bg-neutral-950 border border-neutral-800 p-4 space-y-3.5 text-right shadow-2xl">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                      <h3 className="text-sm font-black text-white">اكتمل التسجيل بنجاح</h3>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-neutral-900 border border-neutral-700 text-[11px] font-mono text-cyan-400 font-bold">
                      {pendingRecordedClip.durationSec} ثانية
                    </span>
                  </div>

                  {/* Preview Card */}
                  <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800">
                    {pendingRecordedClip.posterUrl ? (
                      <img
                        src={pendingRecordedClip.posterUrl}
                        alt={pendingRecordedClip.title}
                        style={{ filter: combinedFilterStyle }}
                        className="w-16 h-20 rounded-xl object-cover shrink-0 border border-neutral-700"
                      />
                    ) : pendingRecordedClip.url && pendingRecordedClip.url.startsWith("blob:") ? (
                      <video
                        src={pendingRecordedClip.url}
                        muted
                        playsInline
                        autoPlay
                        loop
                        style={{ filter: combinedFilterStyle }}
                        className="w-16 h-20 rounded-xl object-cover shrink-0 border border-neutral-700"
                      />
                    ) : pendingRecordedClip.url ? (
                      <img
                        src={pendingRecordedClip.url}
                        alt={pendingRecordedClip.title}
                        style={{ filter: combinedFilterStyle }}
                        className="w-16 h-20 rounded-xl object-cover shrink-0 border border-neutral-700"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="text-xs font-black text-white truncate">
                        {pendingRecordedClip.title}
                      </div>
                      <input
                        type="text"
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        placeholder="أضف وصفاً سريعاً قبل النشر المباشر..."
                        className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-2.5 py-1.5 text-[11px] text-white focus:border-cyan-400 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  {/* Cinematic CSS Filter Library Strip */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-neutral-400 block">
                      فلتر سينمائي (CSS مباشر دون تعديل الملف):
                    </span>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {CINEMATIC_PUBLISH_FILTERS.map((flt) => {
                        const isSelected = activeFilterId === flt.id;
                        return (
                          <button
                            key={flt.id}
                            type="button"
                            onClick={() => {
                              audioService.playClickSound();
                              handleSelectCinematicPublishFilter(flt.id);
                            }}
                            className={
                              "px-2.5 py-1 rounded-lg border text-[10px] font-bold whitespace-nowrap cursor-pointer transition-colors " +
                              (isSelected
                                ? "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                                : "bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white")
                            }
                          >
                            {flt.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quick Category Selector Strip */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-neutral-400 block">
                      اختر قسم النشر:
                    </span>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {SARI_PLATFORM_CATEGORIES.map((cat) => {
                        const active = postCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              audioService.playClickSound();
                              setPostCategory(cat.id);
                            }}
                            className={
                              "px-2 py-1 rounded-lg border text-[10px] font-bold whitespace-nowrap flex items-center gap-1 cursor-pointer transition-colors " +
                              (active
                                ? cat.isPartnerHub
                                  ? "bg-amber-500/20 border-amber-400 text-amber-200"
                                  : "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                                : "bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white")
                            }
                          >
                            <i className={cat.icon + " text-[9px]"} />
                            <span>{cat.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quick Global Explore Toggle */}
                  <div className="flex items-center gap-1.5">
                    {SariPostCreationConfig.visibilityOptions.slice(0, 2).map((opt) => {
                      const active = privacy === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            audioService.playClickSound();
                            setPrivacy(opt.id);
                          }}
                          className={
                            "flex-1 py-1.5 px-2 rounded-xl border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors " +
                            (active
                              ? "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                              : "bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white")
                          }
                        >
                          <i className={opt.icon + " text-[9px]"} />
                          <span className="truncate">{opt.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* GPS Field Verification Quick Action */}
                  <div className="p-2.5 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-white flex items-center gap-1.5">
                        <i className="fa-solid fa-location-crosshairs text-cyan-400" />
                        <span>توثيق المتجر ميدانياً (GPS)</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleFetchCurrentStoreGps}
                        disabled={isFetchingGps}
                        className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-[10px] font-black text-cyan-200 cursor-pointer disabled:opacity-60"
                      >
                        {isFetchingGps
                          ? "جاري الجلب..."
                          : gpsVerification
                          ? "تحديث GPS"
                          : "جلب موقعي الآن"}
                      </button>
                    </div>
                    {gpsVerification && (
                      <div className="flex items-center justify-between text-[10px] text-emerald-300 font-bold">
                        <span>✓ تم التوثيق كـ «موثق ميدانياً»</span>
                        <span dir="ltr" className="font-mono text-cyan-300">
                          {gpsVerification.lat.toFixed(4)}, {gpsVerification.lng.toFixed(4)}
                        </span>
                      </div>
                    )}
                    {gpsError && (
                      <p className="text-[10px] text-rose-400 font-bold">{gpsError}</p>
                    )}
                  </div>

                  {/* Two Explicit Post-Recording Options */}
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleDirectPublishRecorded}
                      className="w-full py-3.5 px-4 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs flex items-center justify-between cursor-pointer shadow-lg transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <i className="fa-solid fa-paper-plane" />
                        <span>نشر / رفع مباشر الآن</span>
                      </span>
                      <span className="text-[10px] font-bold bg-black/15 px-2 py-0.5 rounded-lg">
                        بدون تعديل
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenRecordedInStudio}
                      className="w-full py-3.5 px-4 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/60 text-white font-black text-xs flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <i className="fa-solid fa-sliders text-cyan-400" />
                        <span>فتح في الاستوديو للتعديل</span>
                      </span>
                      <span className="text-[10px] font-bold text-cyan-300">
                        المونتاج والمؤثرات 🎬
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setPostRecordingModalOpen(false);
                      setPendingRecordedClip(null);
                      setElapsedSeconds(0);
                    }}
                    className="w-full py-2 rounded-xl bg-neutral-900/70 hover:bg-neutral-900 text-neutral-400 hover:text-rose-300 text-[11px] font-bold cursor-pointer"
                  >
                    إلغاء وإعادة التسجيل ↺
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ----------------- 2. SMART MULTI-SELECT MEDIA GALLERY PORTAL ----------------- */}
        {studioStep === "gallery" && (
          <MediaGalleryPortal
            initialClips={studioClips}
            drafts={drafts}
            onBackToCamera={() => {
              setMainMode("camera");
              setStudioStep("camera");
            }}
            onEnterStudio={(clips, merged) => {
              setStudioClips(clips);
              if (clips[0]) {
                const thumb = clips[0].posterUrl || (clips[0].mediaType === "image" ? clips[0].url : null);
                if (thumb) setSelectedPhoto(thumb);
                if (
                  clips[0].mediaType === "video" &&
                  (!audioEngineering.audioLayers || audioEngineering.audioLayers.length === 0)
                ) {
                  setMusicTitle(ORIGINAL_AUDIO_DEFAULT_TITLE);
                  setAudioEngineering((prev) => ({
                    ...prev,
                    originalMuted: false,
                    originalVolume: prev.originalVolume > 0 ? prev.originalVolume : 100,
                  }));
                }
              }
              setIsAutoCutApplied(merged);
              setMainMode("creative");
              setStudioStep("studio");
            }}
            onQuickPublish={(clips, merged) => {
              setStudioClips(clips);
              setEntryAnimation("none");
              setDirectorMotionClass("");
              setIsAITrackingActive(false);
              handleSelectCinematicPublishFilter("original");
              if (clips[0]) {
                const thumb = clips[0].posterUrl || (clips[0].mediaType === "image" ? clips[0].url : null);
                if (thumb) setSelectedPhoto(thumb);
                if (clips[0].id.startsWith("device-") && model === "سيارة رياضية هجينة — أداء رياضي عالٍ") {
                  setModel(clips[0].title);
                }
                if (
                  clips[0].mediaType === "video" &&
                  (!audioEngineering.audioLayers || audioEngineering.audioLayers.length === 0)
                ) {
                  setMusicTitle(ORIGINAL_AUDIO_DEFAULT_TITLE);
                  setAudioEngineering((prev) => ({
                    ...prev,
                    originalMuted: false,
                    originalVolume: prev.originalVolume > 0 ? prev.originalVolume : 100,
                  }));
                }
              }
              setIsAutoCutApplied(merged);
              setMainMode("creative");
              setStudioStep("publish");
              showToast("تم الانتقال مباشرة إلى شاشة النشر السريع 🚀");
            }}
            onLoadDraft={handleLoadDraft}
            onDeleteDraft={handleDeleteDraft}
            onRenameDraft={handleRenameDraft}
            onDuplicateDraft={handleDuplicateDraft}
            onNewProject={() => handleStartFreshProject("gallery")}
            onNotify={showToast}
          />
        )}

        {/* ----------------- 3. TIMELINE & ALL-IN-ONE EDITING SUITE ----------------- */}
        {studioStep === "studio" && (
          <TimelineEditingSuite
            clips={studioClips}
            onChangeClips={setStudioClips}
            aspectRatio={aspectRatio}
            onChangeAspectRatio={setAspectRatio}
            activeFilterId={activeFilterId}
            onChangeActiveFilterId={setActiveFilterId}
            filterIntensity={filterIntensity}
            onChangeFilterIntensity={setFilterIntensity}
            installedFilterIds={installedFilterIds}
            onInstallFilterPack={handleInstallFilterPack}
            saturation={saturation}
            onChangeSaturation={setSaturation}
            brightness={brightness}
            onChangeBrightness={setBrightness}
            contrast={contrast}
            onChangeContrast={setContrast}
            shadows={shadows}
            onChangeShadows={setShadows}
            warmth={warmth}
            onChangeWarmth={setWarmth}
            scale={scale}
            onChangeScale={setScale}
            rotation={rotation}
            onChangeRotation={setRotation}
            flipH={flipH}
            onChangeFlipH={setFlipH}
            flipV={flipV}
            onChangeFlipV={setFlipV}
            motionBlur={motionBlur}
            onChangeMotionBlur={setMotionBlur}
            entryAnimation={entryAnimation}
            onChangeEntryAnimation={setEntryAnimation}
            onChangeDirectorMotionClass={setDirectorMotionClass}
            videoSpeed={videoSpeed}
            onChangeVideoSpeed={setVideoSpeed}
            musicTitle={musicTitle}
            audioEngineering={audioEngineering}
            onChangeAudioEngineering={setAudioEngineering}
            textOverlays={textOverlays}
            onChangeTextOverlays={setTextOverlays}
            canvasElements={canvasElements}
            onChangeCanvasElements={setCanvasElements}
            visualEffectLayers={visualEffectLayers}
            onChangeVisualEffectLayers={setVisualEffectLayers}
            onAddTextTemplate={(overlay) => {
              setTextOverlays((prev) => [...prev, overlay]);
              setSelectedTextId(overlay.id);
            }}
            autoCaptions={autoCaptions}
            onChangeAutoCaptions={setAutoCaptions}
            overlayPipUrl={overlayPipUrl}
            onChangeOverlayPipUrl={setOverlayPipUrl}
            pipOverlay={pipOverlay}
            onChangePipOverlay={setPipOverlay}
            exportQuality={exportQuality}
            onChangeExportQuality={setExportQuality}
            fxOverlay={fxOverlay}
            onChangeFxOverlay={setFxOverlay}
            onOpenTextStudio={() => {
              audioService.playClickSound();
              setIsTextStudioOpen(true);
            }}
            onOpenAudioLibrary={(replaceLayerId) => {
              setTargetReplaceAudioLayerId(replaceLayerId || null);
              audioService.playClickSound();
              setIsAudioDrawerOpen(true);
            }}
            onBackToGallery={() => {
              flushProjectDraftOnExit(true, true);
              setStudioStep("gallery");
            }}
            onCloseStudio={handleCloseWithAutoSave}
            onReturnHome={handleReturnHome}
            onNewProject={() => handleStartFreshProject("studio")}
            onSaveDraft={handleSaveCurrentDraft}
            drafts={drafts}
            onLoadDraft={handleLoadDraft}
            onDeleteDraft={handleDeleteDraft}
            onRenameDraft={handleRenameDraft}
            onDuplicateDraft={handleDuplicateDraft}
            onClearAllDrafts={handleClearAllDrafts}
            autoSavedAt={lastAutoSavedAt}
            onSyncCombinedFilterStyle={setStudioResolvedFilterCss}
            onOpenCreativeSpace={() => {
              setMainMode("creative_space");
              setStudioStep("creative_space");
            }}
            onGoToPublish={() => setStudioStep("publish")}
            onNotify={showToast}
          />
        )}

        {/* ----------------- 3B. UNIFIED CREATIVE SPACE TAB ----------------- */}
        {studioStep === "creative_space" && (
          <CreativeSpacePanel
            clips={studioClips}
            fallbackMediaUrl={selectedPhoto || photoOptions[0]?.url || ""}
            aspectRatio={aspectRatio}
            activeFilterId={activeFilterId}
            filterIntensity={filterIntensity}
            entryAnimation={entryAnimation}
            combinedFilterStyle={combinedFilterStyle}
            transformStyle={transformStyle}
            motionClass={finalMotionClass}
            textOverlays={textOverlays}
            audioEngineering={audioEngineering}
            onSelectFilterAndIntensity={(filterId, intensity) => {
              setStudioResolvedFilterCss(null);
              setActiveFilterId(filterId);
              setFilterIntensity(intensity);
            }}
            onChangeEntryAnimation={(animId) => {
              setDirectorMotionClass("");
              setEntryAnimation(animId);
            }}
            onChangeTextOverlays={setTextOverlays}
            onChangeAudioEngineering={setAudioEngineering}
            onBackToCamera={() => {
              setMainMode("camera");
              setStudioStep("camera");
            }}
            onOpenTimelineStudio={() => {
              setMainMode("creative");
              setStudioStep("studio");
            }}
            onGoToPublish={() => setStudioStep("publish")}
            onCloseModal={handleCloseWithAutoSave}
            onNotify={showToast}
          />
        )}

        {/* ----------------- 4. DEDICATED PUBLISH & DRAFT SCREEN ----------------- */}
        {studioStep === "publish" && (
          <PublishPostScreen
            clips={studioClips}
            aspectRatio={aspectRatio}
            exportQuality={exportQuality}
            activeFilterId={activeFilterId}
            onChangeActiveFilterId={handleSelectCinematicPublishFilter}
            combinedFilterStyle={combinedFilterStyle}
            transformStyle={transformStyle}
            motionClass={finalMotionClass}
            musicTitle={musicTitle}
            videoSpeed={videoSpeed}
            audioEngineering={audioEngineering}
            textOverlays={textOverlays}
            autoCaptions={autoCaptions}
            model={model}
            horsepower={horsepower}
            acceleration={acceleration}
            caption={durationMode === "text" ? textContent : caption}
            privacy={privacy}
            postCategory={postCategory}
            taggedUsers={taggedUsers}
            locationName={locationName}
            gpsVerification={gpsVerification}
            isFetchingGps={isFetchingGps}
            gpsError={gpsError}
            publishAsStoreOffer={publishAsStoreOffer}
            storeName={storeName}
            offerPriceSAR={offerPriceSAR}
            allowDuet={allowDuet}
            scheduledAt={scheduledAt}
            onChangeModel={setModel}
            onChangeHorsepower={setHorsepower}
            onChangeAcceleration={setAcceleration}
            onChangeCaption={(val) => {
              if (durationMode === "text") setTextContent(val);
              else setCaption(val);
            }}
            onChangePrivacy={setPrivacy}
            onChangePostCategory={setPostCategory}
            onChangeTaggedUsers={setTaggedUsers}
            onChangeLocationName={setLocationName}
            onFetchCurrentStoreGps={handleFetchCurrentStoreGps}
            onClearStoreGps={handleClearStoreGps}
            onChangePublishAsStoreOffer={setPublishAsStoreOffer}
            onChangeStoreName={setStoreName}
            onChangeOfferPriceSAR={setOfferPriceSAR}
            onChangeAllowDuet={setAllowDuet}
            onChangeScheduledAt={setScheduledAt}
            onBackToStudio={() => setStudioStep("studio")}
            onSaveDraft={handleSaveCurrentDraft}
            onPublishNow={handlePublishFinal}
            onNotify={showToast}
          />
        )}

        {/* ----------------- AUDIO LIBRARY & LOCAL AUDIO UPLOAD DRAWER ----------------- */}
        {isAudioDrawerOpen && (
          <div className="absolute inset-0 z-50 bg-neutral-950/98 backdrop-blur-lg flex flex-col text-right animate-in slide-in-from-bottom">
            <div className="p-3.5 border-b border-neutral-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stopAudioPreviewElements();
                    setPreviewingTrackId(null);
                    setIsAudioDrawerOpen(false);
                  }}
                  className="py-1 px-2.5 rounded-lg bg-neutral-900 border border-neutral-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <i className="fa-solid fa-arrow-right text-[10px] text-cyan-400" />
                  <span>رجوع</span>
                </button>
                <h3 className="text-xs font-black text-white">مكتبة الموسيقى وإدارة الصوت</h3>
              </div>

              <button
                type="button"
                onClick={() => localAudioInputRef.current?.click()}
                className="px-2.5 py-1 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-[10px] flex items-center gap-1 cursor-pointer"
              >
                <i className="fa-solid fa-upload" />
                <span>صوت من الجهاز</span>
              </button>
            </div>

            <div className="p-3 border-b border-neutral-800 space-y-2">
              <div className="relative">
                <i className="fa-solid fa-magnifying-glass absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 text-xs" />
                <input
                  type="text"
                  value={audioSearch}
                  onChange={(e) => setAudioSearch(e.target.value)}
                  placeholder="ابحث في مكتبة الموسيقى والمؤثرات الصوتية..."
                  className="w-full bg-neutral-900 text-white text-xs rounded-xl pr-9 pl-3 py-2 border border-neutral-800 focus:border-cyan-500"
                />
              </div>

              <button
                type="button"
                onClick={handleUseOriginalVideoAudio}
                className={
                  "w-full p-2.5 rounded-xl border flex items-center justify-between text-xs cursor-pointer transition-colors " +
                  ((!audioEngineering.audioLayers || audioEngineering.audioLayers.length === 0) &&
                  !audioEngineering.originalMuted
                    ? "bg-emerald-950/50 border-emerald-400/70 text-emerald-200"
                    : "bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-white")
                }
              >
                <div className="flex items-center gap-2">
                  <i className="fa-solid fa-volume-high text-emerald-400 text-xs" />
                  <span className="font-black">اعتماد الصوت الأصلي المدمج للفيديو فقط</span>
                </div>
                <span className="text-[10px] font-bold text-emerald-300">افتراضي</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-2">
              {localAudioName && (
                <div className="p-3 rounded-2xl bg-cyan-950/50 border border-cyan-500 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate">{localAudioName}</div>
                    <div className="text-[10px] text-cyan-300">ملف صوتي مرفق من جهازك</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (!localAudioElRef.current) return;
                        if (localAudioElRef.current.paused) {
                          localAudioElRef.current.play().catch(() => {
                            setPreviewingTrackId(null);
                          });
                          setPreviewingTrackId("local-file");
                        } else {
                          localAudioElRef.current.pause();
                          setPreviewingTrackId(null);
                        }
                      }}
                      className="w-8 h-8 rounded-full bg-cyan-500 text-black flex items-center justify-center text-xs cursor-pointer"
                    >
                      <i className={"fa-solid " + (previewingTrackId === "local-file" ? "fa-pause" : "fa-play")} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAudioDrawerOpen(false);
                        showToast("تم اعتماد الصوت من جهازك");
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-white text-black text-[10px] font-black cursor-pointer"
                    >
                      استخدام
                    </button>
                  </div>
                </div>
              )}

              {AUDIO_LIBRARY_TRACKS.filter(
                (tr) =>
                  tr.title.toLowerCase().includes(audioSearch.toLowerCase()) ||
                  tr.category.includes(audioSearch)
              ).map((track) => {
                const isPreviewing = previewingTrackId === track.id;
                const isSelected = musicTitle === track.title;
                return (
                  <div
                    key={track.id}
                    className={
                      "p-3 rounded-2xl border flex items-center justify-between gap-2 transition-all " +
                      (isSelected
                        ? "bg-cyan-950/60 border-cyan-400"
                        : "bg-neutral-900 border-neutral-800")
                    }
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleToggleTrackPreview(track)}
                        className={
                          "w-9 h-9 rounded-xl flex items-center justify-center text-xs cursor-pointer shrink-0 " +
                          (isPreviewing
                            ? "bg-rose-500 text-white animate-pulse"
                            : "bg-neutral-800 text-cyan-400 hover:bg-neutral-700")
                        }
                      >
                        <i className={"fa-solid " + (isPreviewing ? "fa-stop" : "fa-play")} />
                      </button>
                      <div className="min-w-0">
                        <div className="text-xs font-black text-white truncate">{track.title}</div>
                        <div className="text-[10px] text-neutral-400">
                          {track.artist} · <span className="text-cyan-400">{track.category}</span> · {track.duration}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectTrack(track)}
                      className={
                        "px-3 py-1.5 rounded-xl text-[10px] font-black cursor-pointer shrink-0 " +
                        (isSelected
                          ? "bg-emerald-500 text-black"
                          : "bg-cyan-500 hover:bg-cyan-400 text-black")
                      }
                    >
                      {isSelected ? "مختار ✓" : "اختيار"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ----------------- INTERACTIVE LIVE-CANVAS TEXT, STICKERS & GESTURE STUDIO ----------------- */}
        {isTextStudioOpen && (
          <InteractiveCanvasStudio
            mediaUrl={
              (studioStep === "camera"
                ? selectedPhoto
                : studioClips[0]?.url || selectedPhoto) || undefined
            }
            mediaType={
              studioStep === "camera"
                ? "image"
                : studioClips[0]?.mediaType || "image"
            }
            filterStyle={combinedFilterStyle}
            initialTextOverlays={textOverlays}
            initialCanvasElements={canvasElements}
            initialSelectedTextId={selectedTextId}
            onCancel={() => {
              audioService.playClickSound();
              setIsTextStudioOpen(false);
              showToast("تم إلغاء التعديلات بدون حفظ");
            }}
            onSave={(nextTexts, nextElements) => {
              audioService.playClickSound();
              setTextOverlays(nextTexts);
              setCanvasElements(nextElements);
              if (nextTexts[0] && !nextTexts.some((t) => t.id === selectedTextId)) {
                setSelectedTextId(nextTexts[0].id);
              }
              setIsTextStudioOpen(false);
              showToast("تم حفظ وتثبيت عناصر الكانفس ✨");
            }}
            onNotify={showToast}
          />
        )}
      </div>
    </div>
  );
};
