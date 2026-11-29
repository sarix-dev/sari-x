import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { VideoPost, FeedType } from '../types.ts';
import { formatCompactNumber } from '../data/initialVideos.ts';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import { audioService } from '../services/audioService.ts';
import { getCategoryMeta } from '../config/sariPlatformConfig.ts';
import {
  formatFileSizeLabel,
  isVideoMediaUrl,
} from '../services/waveformService.ts';
import { SARI_NEUTRAL_AVATAR } from '../utils/avatarUtils.ts';
import {
  getVideoPreloadStrategy,
  isEducationalVideoPost,
  resolveEffectiveVideoQuality,
  useBackgroundPlaybackPreference,
  usePerformanceHudPreference,
  useSignLanguageOverlayPreference,
  useVideoQualityPreference,
} from '../utils/playbackPreferences.ts';
import { computeVideoAudioMix } from '../utils/videoAudioEngine.ts';
import { SignLanguagePipOverlay } from './SignLanguagePipOverlay.tsx';
import { LivePerformanceHud } from './LivePerformanceHud.tsx';

interface VideoPlayerCardProps {
  video: VideoPost;
  feedType: FeedType;
  onChangeFeedType: (type: FeedType) => void;
  onOpenSearch: () => void;
  onToggleLike: (id: string) => void;
  onToggleSave: (id: string) => void;
  onToggleFollow: (id: string) => void;
  onOpenComments: (id: string) => void;
  onOpenShare: (id: string) => void;
  isPlayingAudio: boolean;
  onToggleAudio: () => void;
  onNextVideo: () => void;
  onPrevVideo: () => void;
  hasPrev: boolean;
  hasNext: boolean;
  isLogoPulsing?: boolean;
  logoPulseKey?: number | string;
  superReadingMode?: boolean;
  forcePaused?: boolean;
  onOpenLiveStream?: () => void;
  onOpenSponsorsPortal?: (tab?: 'onboarding' | 'showcase' | 'contact') => void;
  onOpenCreatorProfile?: (creator: VideoPost['creator']) => void;
}

interface FloatingHeart {
  id: number;
  x: number;
  y: number;
}

// 4 Feed Tabs per TikTok Standard
const FEED_TABS: { key: FeedType; label: string; badge?: string }[] = [
  { key: 'tech', label: 'العلوم والتقنية' },
  { key: 'community', label: 'المجتمع' },
  { key: 'following', label: 'أتابعه' },
  { key: 'foryou', label: 'لك' },
];

const HAVE_CURRENT_DATA = 2;

export interface PlayRetryResult {
  played: boolean;
  attempts: number;
  mutedFallback: boolean;
  unsupported: boolean;
}

type PlayableVideoTarget = Pick<
  HTMLVideoElement,
  'play' | 'muted' | 'ended' | 'currentTime' | 'isConnected'
> &
  Partial<
    Pick<
      HTMLVideoElement,
      'paused' | 'readyState' | 'addEventListener' | 'removeEventListener'
    >
  >;

const waitNextFrameOrDelay = (delayMs: number): Promise<void> =>
  new Promise((resolve) => {
    if (
      typeof window !== 'undefined' &&
      typeof window.requestAnimationFrame === 'function'
    ) {
      window.requestAnimationFrame(() => {
        if (delayMs > 16) {
          window.setTimeout(resolve, delayMs);
        } else {
          resolve();
        }
      });
      return;
    }
    setTimeout(resolve, Math.max(1, delayMs));
  });

const waitUntilVideoReadyState = (
  el: PlayableVideoTarget,
  shouldAbort: () => boolean,
  maxWaitFrames = 360
): Promise<boolean> => {
  const initialReady = typeof el.readyState === 'number' ? el.readyState : 4;
  if (initialReady >= HAVE_CURRENT_DATA) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    let settled = false;
    let rafId = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let frameCount = 0;

    const cleanup = () => {
      if (rafId && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafId);
      }
      if (timerId !== null) {
        clearTimeout(timerId);
      }
      el.removeEventListener?.('loadeddata', onMediaReady);
      el.removeEventListener?.('canplay', onMediaReady);
      el.removeEventListener?.('canplaythrough', onMediaReady);
      el.removeEventListener?.('error', onMediaError);
    };

    const finish = (ready: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(ready);
    };

    const onMediaReady = () => {
      if (shouldAbort()) {
        finish(false);
        return;
      }
      if (typeof el.readyState !== 'number' || el.readyState >= HAVE_CURRENT_DATA) {
        finish(true);
      }
    };

    const onMediaError = () => {
      finish(false);
    };

    el.addEventListener?.('loadeddata', onMediaReady);
    el.addEventListener?.('canplay', onMediaReady);
    el.addEventListener?.('canplaythrough', onMediaReady);
    el.addEventListener?.('error', onMediaError);

    const pollFrame = () => {
      if (settled) return;
      if (shouldAbort()) {
        finish(false);
        return;
      }
      const rs = typeof el.readyState === 'number' ? el.readyState : 4;
      if (rs >= HAVE_CURRENT_DATA) {
        finish(true);
        return;
      }
      frameCount += 1;
      if (frameCount >= maxWaitFrames) {
        finish(false);
        return;
      }
      if (
        typeof window !== 'undefined' &&
        typeof window.requestAnimationFrame === 'function'
      ) {
        rafId = window.requestAnimationFrame(pollFrame);
      } else {
        timerId = setTimeout(pollFrame, 16);
      }
    };

    if (
      typeof window !== 'undefined' &&
      typeof window.requestAnimationFrame === 'function'
    ) {
      rafId = window.requestAnimationFrame(pollFrame);
    } else {
      timerId = setTimeout(pollFrame, 16);
    }
  });
};

/**
 * Verifies readyState >= HAVE_CURRENT_DATA (2) before calling video.play(),
 * handles browser autoplay/abort Promise rejections explicitly, and uses
 * requestAnimationFrame fallback retries during rapid video switching.
 */
export async function retryPlayVideoElement(
  el: PlayableVideoTarget | null,
  options?: {
    maxRetries?: number;
    retryDelayMs?: number;
    shouldAbort?: () => boolean;
    onAutoplayMuted?: () => void;
    onUnsupported?: () => void;
  }
): Promise<PlayRetryResult> {
  const maxRetries = Math.max(0, options?.maxRetries ?? 3);
  const retryDelayMs = Math.max(0, options?.retryDelayMs ?? 90);
  const shouldAbort = () =>
    !el || !el.isConnected || Boolean(options?.shouldAbort?.());

  if (shouldAbort()) {
    return { played: false, attempts: 0, mutedFallback: false, unsupported: false };
  }

  let attempts = 0;
  let mutedFallback = false;

  for (let retry = 0; retry <= maxRetries; retry++) {
    if (shouldAbort()) {
      return { played: false, attempts, mutedFallback, unsupported: false };
    }

    const ready = await waitUntilVideoReadyState(el!, shouldAbort);
    if (!ready || shouldAbort()) {
      return { played: false, attempts, mutedFallback, unsupported: false };
    }

    if (el!.ended) {
      try {
        el!.currentTime = 0;
      } catch {}
    }

    attempts += 1;
    let playErr: unknown = null;
    let rejected = false;

    try {
      const playPromise = el!.play();
      if (playPromise && typeof playPromise.then === 'function') {
        await playPromise.then(
          () => {
            rejected = false;
          },
          (err: unknown) => {
            rejected = true;
            playErr = err;
          }
        );
      }
    } catch (syncErr: unknown) {
      rejected = true;
      playErr = syncErr;
    }

    if (!rejected) {
      // Confirm via requestAnimationFrame fallback that React lifecycle did not re-pause the element
      await waitNextFrameOrDelay(0);
      if (!shouldAbort() && el!.paused === true && retry < maxRetries) {
        continue;
      }
      return { played: true, attempts, mutedFallback, unsupported: false };
    }

    if (shouldAbort()) {
      return { played: false, attempts, mutedFallback, unsupported: false };
    }

    const errName =
      playErr instanceof DOMException
        ? playErr.name
        : playErr instanceof Error
        ? playErr.name
        : '';

    if (errName === 'NotSupportedError') {
      options?.onUnsupported?.();
      return { played: false, attempts, mutedFallback, unsupported: true };
    }

    if (errName === 'NotAllowedError' || errName === '') {
      if (!el!.muted) {
        el!.muted = true;
        mutedFallback = true;
        options?.onAutoplayMuted?.();
        await waitNextFrameOrDelay(16);
        continue;
      }
      return { played: false, attempts, mutedFallback, unsupported: false };
    }

    if (retry < maxRetries) {
      await waitNextFrameOrDelay(retryDelayMs);
      continue;
    }

    return { played: false, attempts, mutedFallback, unsupported: false };
  }

  return { played: false, attempts, mutedFallback, unsupported: false };
}

/**
 * Lightweight self-test helper verifying readyState gating + automatic
 * retryPlayVideoElement recovery after simulated AbortError rejections.
 */
export async function runPlayRetrySelfTest(): Promise<{
  passed: boolean;
  attempts: number;
  details: string;
}> {
  let callCount = 0;
  let readyChecks = 0;
  const mockVideoEl: PlayableVideoTarget = {
    isConnected: true,
    muted: false,
    ended: false,
    paused: false,
    currentTime: 0,
    get readyState() {
      readyChecks += 1;
      // Transition from HAVE_METADATA (1) -> HAVE_CURRENT_DATA (2) before allowing play()
      return readyChecks < 2 ? 1 : 4;
    },
    play: async () => {
      if (mockVideoEl.readyState !== undefined && mockVideoEl.readyState < HAVE_CURRENT_DATA) {
        throw new Error('play() called before readyState >= HAVE_CURRENT_DATA');
      }
      callCount += 1;
      if (callCount < 3) {
        throw new DOMException(
          'The play() request was interrupted by a new load request.',
          'AbortError'
        );
      }
    },
  };

  const result = await retryPlayVideoElement(mockVideoEl, {
    maxRetries: 3,
    retryDelayMs: 5,
  });

  const passed =
    result.played && result.attempts === 3 && callCount === 3 && readyChecks >= 2;
  return {
    passed,
    attempts: result.attempts,
    details: passed
      ? 'retryPlayVideoElement verified readyState >= 2 gating and succeeded on attempt 3 after 2 AbortError rejections.'
      : `Unexpected retry result: played=${result.played}, attempts=${result.attempts}, calls=${callCount}, readyChecks=${readyChecks}`,
  };
}

export const VideoPlayerCard: React.FC<VideoPlayerCardProps> = ({
  video,
  feedType,
  onChangeFeedType,
  onOpenSearch,
  onToggleLike,
  onToggleSave,
  onToggleFollow,
  onOpenComments,
  onOpenShare,
  isPlayingAudio,
  onToggleAudio,
  onNextVideo,
  onPrevVideo,
  hasPrev,
  hasNext,
  isLogoPulsing = false,
  logoPulseKey,
  superReadingMode = false,
  forcePaused = false,
  onOpenLiveStream,
  onOpenSponsorsPortal,
  onOpenCreatorProfile,
}) => {
  const [floatingHearts, setFloatingHearts] = useState<FloatingHeart[]>([]);
  const [showSpecsOverlay, setShowSpecsOverlay] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isAppHidden, setIsAppHidden] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState !== 'visible' : false
  );
  const [isCaptionVisible, setIsCaptionVisible] = useState(false);
  const [captionClockSec, setCaptionClockSec] = useState(0);
  const [blockedByAutoplay, setBlockedByAutoplay] = useState(false);
  const [isVideoFrameReady, setIsVideoFrameReady] = useState(false);
  const [showAnimatedEmblem, setShowAnimatedEmblem] = useState(false);
  const [useSmartCoverFallback, setUseSmartCoverFallback] = useState(
    video.codecFallbackMode === 'smart_cover'
  );
  const backgroundPlayback = useBackgroundPlaybackPreference();
  const signLanguageOverlayEnabled = useSignLanguageOverlayPreference();
  const performanceHudEnabled = usePerformanceHudPreference();
  const isEducationalPost = useMemo(() => isEducationalVideoPost(video), [video]);
  const preferredVideoQuality = useVideoQualityPreference();
  const effectiveVideoQuality = resolveEffectiveVideoQuality(preferredVideoQuality);
  const mediaPreloadStrategy = getVideoPreloadStrategy(preferredVideoQuality);
  const effectivePaused = isPaused || forcePaused || (isAppHidden && !backgroundPlayback);
  const isAnimatedMotionPost = Boolean(
    video.isAnimatedVideo || (video.motionClass && video.motionClass.trim() !== '')
  );
  const audioMix = useMemo(() => computeVideoAudioMix(video), [video]);
  const audioMixSignature = useMemo(
    () =>
      JSON.stringify({
        muted: audioMix.isOriginalMuted,
        origVol: audioMix.originalVolume,
        addVol: audioMix.addedMasterVolume,
        iso: audioMix.aiIsolationMode,
        layers: audioMix.resolvedLayers.map((l) => [
          l.id,
          l.resolvedAudioUrl,
          l.startSec,
          l.trimStartSec,
          l.trimEndSec,
          l.volume,
          l.fadeInSec,
          l.fadeOutSec,
        ]),
        vos: audioMix.resolvedVoiceovers.map((v) => [v.id, v.audioUrl, v.startSec, v.durationSec]),
      }),
    [audioMix]
  );
  const audioMixRef = useRef(audioMix);
  audioMixRef.current = audioMix;
  const isAudioActuallyActive =
    isPlayingAudio && !effectivePaused && !blockedByAutoplay && audioMix.hasAnySound;

  const fallbackDurationSec = useMemo(() => {
    const maxLayerEnd = audioMix.resolvedLayers.reduce(
      (m, l) => Math.max(m, l.startSec + Math.max(0.5, l.trimEndSec - l.trimStartSec)),
      0
    );
    const maxCaptionEnd = (video.autoCaptions || []).reduce((m, c) => Math.max(m, c.endSec), 0);
    return Math.max(video.totalDurationSec || 0, maxLayerEnd, maxCaptionEnd, 12);
  }, [audioMix.resolvedLayers, video.autoCaptions, video.totalDurationSec]);

  const [playbackTimeSec, setPlaybackTimeSec] = useState(0);
  const [mediaDurationSec, setMediaDurationSec] = useState<number>(fallbackDurationSec);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubPreviewSec, setScrubPreviewSec] = useState<number | null>(null);

  const lastTapRef = useRef<number>(0);
  const shownEmblemVideoIdRef = useRef<string | null>(null);
  const isPausedRef = useRef<boolean>(false);
  const forcePausedRef = useRef<boolean>(forcePaused);
  const prevForcePausedRef = useRef<boolean>(forcePaused);
  const isPlayingAudioRef = useRef<boolean>(isPlayingAudio);
  isPlayingAudioRef.current = isPlayingAudio;
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const [activeVideoEl, setActiveVideoEl] = useState<HTMLVideoElement | null>(null);
  const progressTrackRef = useRef<HTMLDivElement | null>(null);
  const isScrubbingRef = useRef<boolean>(false);
  const layerAudioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const voiceoverAudioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const fallbackClockRef = useRef<number>(0);
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captionHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playAttemptTokenRef = useRef<number>(0);

  // Stable callback ref (React 19 invokes oldRef(null) on inline ref identity changes, which previously paused/muted <video> on every render!)
  const setVideoElementRef = useCallback((el: HTMLVideoElement | null) => {
    if (el && videoElRef.current && videoElRef.current !== el) {
      try {
        videoElRef.current.pause();
        videoElRef.current.muted = true;
      } catch {}
    }
    videoElRef.current = el;
    setActiveVideoEl((prev) => (prev === el ? prev : el));
  }, []);

  const formatClock = (sec: number) => {
    const safe = Math.max(0, Math.floor(sec));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const serializeMediaElementState = (el: HTMLMediaElement | null) => {
    if (!el) return null;
    return {
      tag: el.tagName.toLowerCase(),
      src: el.currentSrc || el.getAttribute('src') || '',
      paused: el.paused,
      ended: el.ended,
      muted: el.muted,
      volume: el.volume,
      readyState: el.readyState,
      networkState: el.networkState,
      currentTime: Number.isFinite(el.currentTime) ? Number(el.currentTime.toFixed(2)) : 0,
      duration: Number.isFinite(el.duration) ? Number(el.duration.toFixed(2)) : null,
      error: el.error
        ? {
            code: el.error.code,
            message: el.error.message || 'MEDIA_ERR',
          }
        : null,
    };
  };

  const logMediaDiagnostic = useCallback(
    (
      reason: string,
      targetEl?: HTMLMediaElement | null,
      extra?: Record<string, unknown>
    ) => {
      const resolvedTarget = targetEl ?? videoElRef.current;
      const isTransientLoading =
        resolvedTarget !== null &&
        !resolvedTarget.error &&
        ((resolvedTarget.readyState < HAVE_CURRENT_DATA &&
          resolvedTarget.networkState === 2 &&
          (reason === 'video_retry_incomplete_scheduling_raf' ||
            reason === 'video_readiness_timeout')) ||
          ((reason === 'video_stalled' ||
            reason === 'audio_layer_stalled' ||
            reason === 'audio_voiceover_stalled') &&
            (isPausedRef.current ||
              forcePausedRef.current ||
              resolvedTarget.paused ||
              resolvedTarget.readyState >= HAVE_CURRENT_DATA)));

      const layerStates = Object.entries(layerAudioRefs.current)
        .filter(([, a]) => Boolean(a))
        .map(([id, a]) => ({ id, kind: 'layer', ...serializeMediaElementState(a) }));
      const voiceoverStates = Object.entries(voiceoverAudioRefs.current)
        .filter(([, a]) => Boolean(a))
        .map(([id, a]) => ({ id, kind: 'voiceover', ...serializeMediaElementState(a) }));

      const payload = {
        videoId: video.id,
        mediaUrl: video.mediaUrl,
        mediaType: video.mediaType,
        isPausedState: isPausedRef.current,
        forcePausedState: forcePausedRef.current,
        blockedByAutoplay,
        targetElement: serializeMediaElementState(resolvedTarget),
        videoElement: serializeMediaElementState(videoElRef.current),
        audioElements: [...layerStates, ...voiceoverStates],
        ...(extra || {}),
      };

      if (isTransientLoading) {
        console.warn(`[SariX Media Diagnostic] ${reason}`, payload);
      } else {
        console.error(`[SariX Media Diagnostic] ${reason}`, payload);
      }
    },
    [video.id, video.mediaUrl, video.mediaType, blockedByAutoplay]
  );

  const attemptVideoPlayback = (el: HTMLVideoElement | null) => {
    if (!el || !el.isConnected) return;
    if (isPausedRef.current || forcePausedRef.current) return;
    const token = ++playAttemptTokenRef.current;
    const isStaleAttempt = () =>
      token !== playAttemptTokenRef.current ||
      !el.isConnected ||
      el !== videoElRef.current ||
      isPausedRef.current ||
      forcePausedRef.current;

    void retryPlayVideoElement(el, {
      maxRetries: 4,
      retryDelayMs: 80,
      shouldAbort: isStaleAttempt,
      onAutoplayMuted: () => setBlockedByAutoplay(true),
      onUnsupported: () => {
        logMediaDiagnostic('video_not_supported_error', el);
        setUseSmartCoverFallback(true);
      },
    }).then((res) => {
      if (isStaleAttempt() || res.unsupported) return;
      if (!res.played || el.paused) {
        // If video is still actively loading over network without error, wait for canplay instead of logging an error
        if (el.readyState < HAVE_CURRENT_DATA && el.networkState === 2 && !el.error) {
          const onReady = () => {
            if (!isStaleAttempt() && el.paused) {
              attemptVideoPlayback(el);
            }
          };
          el.addEventListener('canplay', onReady, { once: true });
          el.addEventListener('loadeddata', onReady, { once: true });
          return;
        }
        logMediaDiagnostic('video_retry_incomplete_scheduling_raf', el, {
          attempts: res.attempts,
          mutedFallback: res.mutedFallback,
        });
        window.requestAnimationFrame(() => {
          if (isStaleAttempt() || el.readyState < HAVE_CURRENT_DATA || !el.paused) return;
          void retryPlayVideoElement(el, {
            maxRetries: 2,
            retryDelayMs: 60,
            shouldAbort: isStaleAttempt,
            onAutoplayMuted: () => setBlockedByAutoplay(true),
            onUnsupported: () => setUseSmartCoverFallback(true),
          });
        });
      }
    });
  };

  const stopAllClipAudioElements = (resetTime = false) => {
    Object.values(layerAudioRefs.current).forEach((el) => {
      if (!el) return;
      try {
        el.pause();
        if (resetTime) el.currentTime = 0;
      } catch {}
    });
    Object.values(voiceoverAudioRefs.current).forEach((el) => {
      if (!el) return;
      try {
        el.pause();
        if (resetTime) el.currentTime = 0;
      } catch {}
    });
  };

  const resumeMediaSynchronously = () => {
    if (singleTapTimerRef.current) {
      clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
    playAttemptTokenRef.current += 1;
    setBlockedByAutoplay(false);
    isPausedRef.current = false;
    setIsPaused(false);
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      setIsAppHidden(false);
    }

    const mix = audioMixRef.current;
    const allowSound = isPlayingAudioRef.current;
    const vidEl = videoElRef.current;

    if (vidEl && !useSmartCoverFallback && isVideoMediaUrl(video.mediaUrl, video.mediaType)) {
      try {
        if (vidEl.error || vidEl.networkState === 3) {
          logMediaDiagnostic('video_reload_before_resume', vidEl);
          vidEl.load();
        }
        if (vidEl.ended) vidEl.currentTime = 0;
        vidEl.playbackRate = video.playbackRate || 1;
        vidEl.muted = !allowSound || mix.isOriginalMuted;
        vidEl.volume = mix.originalVolume;
      } catch {}

      if (vidEl.readyState >= HAVE_CURRENT_DATA) {
        try {
          const gesturePlayPromise = vidEl.play();
          if (gesturePlayPromise && typeof gesturePlayPromise.then === 'function') {
            gesturePlayPromise.then(
              () => {
                window.requestAnimationFrame(() => {
                  if (!isPausedRef.current && !forcePausedRef.current && vidEl.paused) {
                    attemptVideoPlayback(vidEl);
                  }
                });
              },
              (err: unknown) => {
                logMediaDiagnostic('video_gesture_play_rejected', vidEl, {
                  errorName: err instanceof Error ? err.name : String(err),
                });
                window.requestAnimationFrame(() => {
                  attemptVideoPlayback(vidEl);
                });
              }
            );
          }
        } catch (syncErr: unknown) {
          logMediaDiagnostic('video_gesture_play_threw', vidEl, {
            errorName: syncErr instanceof Error ? syncErr.name : String(syncErr),
          });
          window.requestAnimationFrame(() => {
            attemptVideoPlayback(vidEl);
          });
        }
      } else {
        window.requestAnimationFrame(() => {
          attemptVideoPlayback(vidEl);
        });
      }
    }

    if (allowSound) {
      const clockSec =
        vidEl &&
        !useSmartCoverFallback &&
        isVideoMediaUrl(video.mediaUrl, video.mediaType) &&
        Number.isFinite(vidEl.currentTime)
          ? vidEl.currentTime
          : fallbackClockRef.current;

      mix.resolvedLayers.forEach((layer) => {
        const audioEl = layerAudioRefs.current[layer.id];
        if (!audioEl) return;
        const activeLen = Math.max(0.5, layer.trimEndSec - layer.trimStartSec);
        const layerEnd = layer.startSec + activeLen;
        if (clockSec >= layer.startSec && clockSec <= layerEnd) {
          try {
            if (audioEl.error || audioEl.networkState === 3) {
              audioEl.load();
            }
            if (audioEl.ended) audioEl.currentTime = 0;
            audioEl.play().catch((err: unknown) => {
              logMediaDiagnostic('audio_layer_resume_rejected', audioEl, {
                layerId: layer.id,
                errorName: err instanceof Error ? err.name : String(err),
              });
            });
          } catch {}
        }
      });

      mix.resolvedVoiceovers.forEach((vo) => {
        const voEl = voiceoverAudioRefs.current[vo.id];
        if (!voEl) return;
        if (clockSec >= vo.startSec && clockSec <= vo.startSec + vo.durationSec) {
          try {
            if (voEl.error || voEl.networkState === 3) {
              voEl.load();
            }
            if (voEl.ended) voEl.currentTime = 0;
            voEl.play().catch((err: unknown) => {
              logMediaDiagnostic('audio_voiceover_resume_rejected', voEl, {
                voiceoverId: vo.id,
                errorName: err instanceof Error ? err.name : String(err),
              });
            });
          } catch {}
        }
      });
    }
  };

  // Reset caption, frame readiness, fallback mode, autoplay & pause state when switching videos
  useEffect(() => {
    setIsCaptionVisible(false);
    setCaptionClockSec(0);
    setBlockedByAutoplay(false);
    setIsVideoFrameReady(false);
    setShowAnimatedEmblem(false);
    shownEmblemVideoIdRef.current = null;
    setUseSmartCoverFallback(video.codecFallbackMode === 'smart_cover');
    fallbackClockRef.current = 0;
    setPlaybackTimeSec(0);
    setMediaDurationSec(fallbackDurationSec);
    setIsScrubbing(false);
    setScrubPreviewSec(null);
    isScrubbingRef.current = false;
    isPausedRef.current = false;
    setIsPaused(false);
    setShowSpecsOverlay(false);
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      setIsAppHidden(false);
    }
    if (singleTapTimerRef.current) {
      clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
    playAttemptTokenRef.current += 1;
    if (captionHideTimerRef.current) {
      clearTimeout(captionHideTimerRef.current);
      captionHideTimerRef.current = null;
    }

    const activeElAtMount = videoElRef.current;
    const layerSnapshot = Object.values(layerAudioRefs.current).filter(
      (el): el is HTMLAudioElement => Boolean(el)
    );
    const voSnapshot = Object.values(voiceoverAudioRefs.current).filter(
      (el): el is HTMLAudioElement => Boolean(el)
    );

    return () => {
      layerSnapshot.forEach((el) => {
        if (Object.values(layerAudioRefs.current).includes(el)) return;
        try {
          el.pause();
          el.currentTime = 0;
        } catch {}
      });
      voSnapshot.forEach((el) => {
        if (Object.values(voiceoverAudioRefs.current).includes(el)) return;
        try {
          el.pause();
          el.currentTime = 0;
        } catch {}
      });
      if (activeElAtMount && activeElAtMount !== videoElRef.current) {
        try {
          activeElAtMount.pause();
          activeElAtMount.muted = true;
          activeElAtMount.currentTime = 0;
        } catch {}
      }
      audioService.stopAllAudioImmediate();
    };
  }, [video.id, video.mediaUrl]);

  // Resume cleanly when closing overlays (e.g., CreatePostModal after picking/publishing a gallery video)
  useEffect(() => {
    forcePausedRef.current = forcePaused;
    const wasForcePaused = prevForcePausedRef.current;
    prevForcePausedRef.current = forcePaused;
    if (wasForcePaused && !forcePaused) {
      isPausedRef.current = false;
      setIsPaused(false);
      setBlockedByAutoplay(false);
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        setIsAppHidden(false);
      }
    }
  }, [forcePaused]);

  // Show compact circular Sari X emblem briefly (~3s) only for videos animated via motion tools
  useEffect(() => {
    if (!isAnimatedMotionPost) {
      setShowAnimatedEmblem(false);
      return;
    }
    if (effectivePaused) {
      if (shownEmblemVideoIdRef.current !== video.id) {
        setShowAnimatedEmblem(false);
      }
      return;
    }
    if (shownEmblemVideoIdRef.current === video.id) {
      setShowAnimatedEmblem(false);
      return;
    }
    setShowAnimatedEmblem(true);
    const hideTimer = window.setTimeout(() => {
      shownEmblemVideoIdRef.current = video.id;
      setShowAnimatedEmblem(false);
    }, 3000);
    return () => {
      window.clearTimeout(hideTimer);
    };
  }, [video.id, isAnimatedMotionPost, effectivePaused]);

  // Recover unmuted playback immediately on the first user gesture if browser blocked initial autoplay
  useEffect(() => {
    if (!blockedByAutoplay) return;
    const unlock = () => setBlockedByAutoplay(false);
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [blockedByAutoplay]);

  // Immediately pause video & merged audio only when app is actually hidden or page is left (never on transient blur)
  useEffect(() => {
    const haltMedia = () => {
      isPausedRef.current = true;
      setIsPaused(true);
      if (videoElRef.current) {
        try {
          videoElRef.current.pause();
          videoElRef.current.muted = true;
        } catch {}
      }
      stopAllClipAudioElements(false);
      audioService.stopAllAudioImmediate();
    };
    const syncVisibility = () => {
      const hidden = document.visibilityState !== 'visible';
      setIsAppHidden(hidden);
      if (hidden && !backgroundPlayback && !forcePausedRef.current) {
        haltMedia();
      } else if (!hidden && !forcePausedRef.current) {
        isPausedRef.current = false;
        setIsPaused(false);
      }
    };
    const handleFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        setIsAppHidden(false);
      }
    };
    const handlePageHide = () => {
      if (!backgroundPlayback && !forcePausedRef.current) {
        haltMedia();
      }
    };
    document.addEventListener('visibilitychange', syncVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [backgroundPlayback]);

  // Keep HTML5 <video> element synchronized with per-video embedded audio settings, effectivePaused & playbackRate
  useEffect(() => {
    const el = videoElRef.current;
    if (!el || useSmartCoverFallback) return;
    el.playbackRate = video.playbackRate || 1;
    const shouldMuteEmbedded =
      !isPlayingAudio ||
      effectivePaused ||
      audioMix.isOriginalMuted ||
      blockedByAutoplay;
    el.muted = shouldMuteEmbedded;
    el.volume = audioMix.originalVolume;

    if (effectivePaused) {
      playAttemptTokenRef.current += 1;
      el.pause();
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let fallbackRafId = 0;
    let rafRetries = 0;
    let readinessRafRetries = 0;
    const maxRafRetries = 8;
    const maxReadinessRafRetries = 360;

    const isInvalidState = (token?: number) =>
      cancelled ||
      !el.isConnected ||
      el !== videoElRef.current ||
      isPausedRef.current ||
      forcePausedRef.current ||
      (token !== undefined && token !== playAttemptTokenRef.current);

    const scheduleRafFallback = (delayMs = 0) => {
      if (cancelled || rafRetries >= maxRafRetries) return;
      rafRetries += 1;
      if (fallbackRafId) {
        window.cancelAnimationFrame(fallbackRafId);
      }
      const enqueue = () => {
        fallbackRafId = window.requestAnimationFrame(() => {
          if (isInvalidState()) return;
          schedulePlayAfterCommit();
        });
      };
      if (delayMs > 0) {
        window.setTimeout(() => {
          if (!isInvalidState()) enqueue();
        }, delayMs);
      } else {
        enqueue();
      }
    };

    const schedulePlayAfterCommit = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      rafId = window.requestAnimationFrame(() => {
        if (isInvalidState()) return;

        // Verify readyState >= HAVE_CURRENT_DATA (2) before calling .play()
        if (el.readyState < HAVE_CURRENT_DATA) {
          if (readinessRafRetries < maxReadinessRafRetries) {
            readinessRafRetries += 1;
            schedulePlayAfterCommit();
          } else if (el.networkState !== 2 || el.error) {
            logMediaDiagnostic('video_readiness_timeout', el, {
              readinessRafRetries,
            });
          }
          return;
        }

        if (el.ended) {
          try {
            el.currentTime = 0;
          } catch {}
        }

        const token = ++playAttemptTokenRef.current;
        try {
          const playPromise = el.play();
          if (playPromise && typeof playPromise.then === 'function') {
            playPromise.then(
              () => {
                // requestAnimationFrame fallback check after React lifecycle commits
                fallbackRafId = window.requestAnimationFrame(() => {
                  if (!isInvalidState(token) && el.paused) {
                    logMediaDiagnostic('video_paused_after_play_resolve', el);
                    scheduleRafFallback();
                  }
                });
              },
              (err: unknown) => {
                if (isInvalidState(token)) return;
                const errName =
                  err instanceof DOMException
                    ? err.name
                    : err instanceof Error
                    ? err.name
                    : '';

                logMediaDiagnostic('video_effect_play_rejected', el, {
                  errName,
                  errMessage: err instanceof Error ? err.message : String(err),
                });

                if (errName === 'NotSupportedError') {
                  setUseSmartCoverFallback(true);
                  return;
                }

                if (errName === 'NotAllowedError' || errName === '') {
                  if (!el.muted) {
                    el.muted = true;
                    setBlockedByAutoplay(true);
                    try {
                      const mutedPromise = el.play();
                      if (mutedPromise && typeof mutedPromise.then === 'function') {
                        mutedPromise.then(
                          () => {
                            fallbackRafId = window.requestAnimationFrame(() => {
                              if (!isInvalidState(token) && el.paused) {
                                scheduleRafFallback();
                              }
                            });
                          },
                          (mutedErr: unknown) => {
                            if (isInvalidState(token)) return;
                            const mutedErrName =
                              mutedErr instanceof DOMException ? mutedErr.name : '';
                            logMediaDiagnostic('video_muted_fallback_rejected', el, {
                              mutedErrName,
                            });
                            if (mutedErrName === 'NotSupportedError') {
                              setUseSmartCoverFallback(true);
                            } else {
                              scheduleRafFallback();
                            }
                          }
                        );
                      }
                    } catch {
                      scheduleRafFallback();
                    }
                  } else {
                    scheduleRafFallback();
                  }
                  return;
                }

                // AbortError / lifecycle interruption fallback via requestAnimationFrame
                scheduleRafFallback();
              }
            );
          }
        } catch (syncErr: unknown) {
          logMediaDiagnostic('video_effect_play_threw', el, {
            error: syncErr instanceof Error ? syncErr.message : String(syncErr),
          });
          scheduleRafFallback();
        }
      });
    };

    const handleMediaReady = () => {
      if (isInvalidState()) return;
      if (el.readyState >= HAVE_CURRENT_DATA && el.paused) {
        schedulePlayAfterCommit();
      }
    };

    el.addEventListener('loadeddata', handleMediaReady);
    el.addEventListener('canplay', handleMediaReady);
    if (el.paused) {
      schedulePlayAfterCommit();
    }

    return () => {
      cancelled = true;
      playAttemptTokenRef.current += 1;
      el.removeEventListener('loadeddata', handleMediaReady);
      el.removeEventListener('canplay', handleMediaReady);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      if (fallbackRafId) {
        window.cancelAnimationFrame(fallbackRafId);
      }
    };
  }, [
    activeVideoEl,
    effectivePaused,
    isPlayingAudio,
    blockedByAutoplay,
    useSmartCoverFallback,
    video.id,
    video.mediaUrl,
    video.playbackRate,
    audioMix.isOriginalMuted,
    audioMix.originalVolume,
  ]);

  // Synchronize saved audioEngineering audioLayers and voiceoverTracks with active clip playback
  useEffect(() => {
    const currentMix = audioMixRef.current;
    const hasAddedAudio =
      currentMix.resolvedLayers.length > 0 || currentMix.resolvedVoiceovers.length > 0;
    if (!hasAddedAudio) return;

    if (effectivePaused || !isPlayingAudio || blockedByAutoplay) {
      stopAllClipAudioElements(false);
      return;
    }

    const isRealVideoActive = isVideoMediaUrl(video.mediaUrl, video.mediaType) && !useSmartCoverFallback;

    const syncLayersTick = () => {
      const mix = audioMixRef.current;
      let clockSec = fallbackClockRef.current;
      const vidEl = videoElRef.current;
      if (isRealVideoActive && vidEl && Number.isFinite(vidEl.currentTime)) {
        clockSec = vidEl.currentTime;
        fallbackClockRef.current = clockSec;
      } else {
        clockSec = fallbackClockRef.current;
      }

      mix.resolvedLayers.forEach((layer) => {
        const el = layerAudioRefs.current[layer.id];
        if (!el) return;
        const activeLen = Math.max(0.5, layer.trimEndSec - layer.trimStartSec);
        const layerEnd = layer.startSec + activeLen;
        const inRange = clockSec >= layer.startSec && clockSec <= layerEnd;

        if (!inRange) {
          if (!el.paused) el.pause();
          return;
        }

        const localElapsed = Math.max(0, clockSec - layer.startSec);
        const localRemaining = Math.max(0, layerEnd - clockSec);
        let envelope = 1;
        if (layer.fadeInSec > 0 && localElapsed < layer.fadeInSec) {
          envelope = Math.min(envelope, Math.max(0.05, localElapsed / layer.fadeInSec));
        }
        if (layer.fadeOutSec > 0 && localRemaining < layer.fadeOutSec) {
          envelope = Math.min(envelope, Math.max(0.05, localRemaining / layer.fadeOutSec));
        }

        const isolationDuck =
          mix.aiIsolationMode === 'engine_boost' && layer.sourceType === 'music'
            ? 0.42
            : mix.aiIsolationMode === 'vocal_clean' && layer.sourceType === 'music'
            ? 0.45
            : 1;

        el.volume = Math.min(
          1,
          Math.max(0, (layer.volume / 100) * mix.addedMasterVolume * envelope * isolationDuck)
        );
        el.playbackRate = video.playbackRate || 1;

        const rawTargetTime = layer.trimStartSec + localElapsed;
        const safeTargetTime =
          Number.isFinite(el.duration) && el.duration > 0.2
            ? rawTargetTime % el.duration
            : rawTargetTime;

        if (Math.abs(el.currentTime - safeTargetTime) > 0.45) {
          try {
            el.currentTime = safeTargetTime;
          } catch {}
        }
        if (el.paused) {
          el.play().catch((err: unknown) => {
            logMediaDiagnostic('audio_layer_tick_play_rejected', el, {
              layerId: layer.id,
              errorName: err instanceof Error ? err.name : String(err),
            });
          });
        }
      });

      mix.resolvedVoiceovers.forEach((vo) => {
        const el = voiceoverAudioRefs.current[vo.id];
        if (!el) return;
        const voEnd = vo.startSec + vo.durationSec;
        const inRange = clockSec >= vo.startSec && clockSec <= voEnd;
        if (!inRange) {
          if (!el.paused) el.pause();
          return;
        }
        el.volume = mix.aiIsolationMode === 'vocal_clean' ? 1 : 0.92;
        el.playbackRate = video.playbackRate || 1;
        const targetTime = Math.max(0, clockSec - vo.startSec);
        if (Math.abs(el.currentTime - targetTime) > 0.45) {
          try {
            el.currentTime = targetTime;
          } catch {}
        }
        if (el.paused) {
          el.play().catch((err: unknown) => {
            logMediaDiagnostic('audio_voiceover_tick_play_rejected', el, {
              voiceoverId: vo.id,
              errorName: err instanceof Error ? err.name : String(err),
            });
          });
        }
      });
    };

    syncLayersTick();
    const intervalId = window.setInterval(syncLayersTick, 100);
    return () => {
      window.clearInterval(intervalId);
      stopAllClipAudioElements(false);
    };
  }, [
    video.id,
    video.mediaUrl,
    video.mediaType,
    video.playbackRate,
    video.totalDurationSec,
    useSmartCoverFallback,
    effectivePaused,
    isPlayingAudio,
    blockedByAutoplay,
    audioMixSignature,
  ]);

  // Smooth playback progress tracker for both real <video> streams and visual/fallback reels
  useEffect(() => {
    const isRealVideoActive =
      isVideoMediaUrl(video.mediaUrl, video.mediaType) && !useSmartCoverFallback;
    if (effectivePaused || isScrubbing) return;

    const tickMs = 60;
    const rate = video.playbackRate || 1;
    const id = window.setInterval(() => {
      if (isScrubbingRef.current) return;
      const vidEl = videoElRef.current;
      if (isRealVideoActive && vidEl) {
        if (Number.isFinite(vidEl.duration) && vidEl.duration > 0) {
          setMediaDurationSec(vidEl.duration);
        }
        if (Number.isFinite(vidEl.currentTime)) {
          fallbackClockRef.current = vidEl.currentTime;
          setPlaybackTimeSec(vidEl.currentTime);
        }
      } else {
        const cap = Math.max(fallbackDurationSec, 1);
        setMediaDurationSec(cap);
        const next = (fallbackClockRef.current + (tickMs / 1000) * rate) % cap;
        fallbackClockRef.current = next;
        setPlaybackTimeSec(next);
      }
    }, tickMs);

    return () => window.clearInterval(id);
  }, [
    video.id,
    video.mediaUrl,
    video.mediaType,
    video.playbackRate,
    useSmartCoverFallback,
    effectivePaused,
    isScrubbing,
    fallbackDurationSec,
  ]);

  // Synchronize timed auto-captions progression while playing
  useEffect(() => {
    if (effectivePaused || isScrubbing || !video.autoCaptions || video.autoCaptions.length === 0) return;
    const maxCaptionEnd = video.autoCaptions.reduce((m, c) => Math.max(m, c.endSec), 4);
    const timer = setInterval(() => {
      setCaptionClockSec((prev) => {
        const next = prev + 0.15;
        return next > maxCaptionEnd ? 0 : Number(next.toFixed(2));
      });
    }, 150);
    return () => clearInterval(timer);
  }, [effectivePaused, isScrubbing, video.id, video.autoCaptions]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      playAttemptTokenRef.current += 1;
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
      if (captionHideTimerRef.current) clearTimeout(captionHideTimerRef.current);
    };
  }, []);

  const effectiveDurationSec = Math.max(mediaDurationSec || fallbackDurationSec, 0.5);
  const displayedProgressTimeSec =
    isScrubbing && scrubPreviewSec !== null ? scrubPreviewSec : playbackTimeSec;
  const progressPercent = Math.max(
    0,
    Math.min(100, (displayedProgressTimeSec / effectiveDurationSec) * 100)
  );

  const applySeekToSeconds = (targetSec: number) => {
    const clamped = Math.max(0, Math.min(effectiveDurationSec, targetSec));
    fallbackClockRef.current = clamped;
    setPlaybackTimeSec(clamped);
    setScrubPreviewSec(clamped);

    const vidEl = videoElRef.current;
    if (vidEl && !useSmartCoverFallback && isVideoMediaUrl(video.mediaUrl, video.mediaType)) {
      try {
        vidEl.currentTime = clamped;
      } catch {}
    }
    if (video.autoCaptions && video.autoCaptions.length > 0) {
      const maxCaptionEnd = video.autoCaptions.reduce((m, c) => Math.max(m, c.endSec), 4);
      setCaptionClockSec(clamped % Math.max(maxCaptionEnd, 0.1));
    }
  };

  const computeTimeFromPointerX = (clientX: number) => {
    const rect = progressTrackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return displayedProgressTimeSec;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Number((ratio * effectiveDurationSec).toFixed(2));
  };

  const handleProgressPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    isScrubbingRef.current = true;
    setIsScrubbing(true);
    const nextSec = computeTimeFromPointerX(e.clientX);
    applySeekToSeconds(nextSec);
  };

  const handleProgressPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    e.stopPropagation();
    const nextSec = computeTimeFromPointerX(e.clientX);
    applySeekToSeconds(nextSec);
  };

  const handleProgressPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    e.stopPropagation();
    const nextSec = computeTimeFromPointerX(e.clientX);
    applySeekToSeconds(nextSec);
    isScrubbingRef.current = false;
    setIsScrubbing(false);
    setScrubPreviewSec(null);
    if (!effectivePaused && videoElRef.current && !useSmartCoverFallback && videoElRef.current.paused) {
      attemptVideoPlayback(videoElRef.current);
    }
  };

  const handleProgressKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      applySeekToSeconds(displayedProgressTimeSec + 2);
      setScrubPreviewSec(null);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      applySeekToSeconds(displayedProgressTimeSec - 2);
      setScrubPreviewSec(null);
    }
  };

  const handleRevealCaptionFor4s = () => {
    audioService.playClickSound();
    setIsCaptionVisible(true);
    if (captionHideTimerRef.current) {
      clearTimeout(captionHideTimerRef.current);
    }
    captionHideTimerRef.current = setTimeout(() => {
      setIsCaptionVisible(false);
      captionHideTimerRef.current = null;
    }, 4000);
  };

  // Touch Swipe Gesture State (Vertical for Next/Prev, Horizontal for 4 Tabs)
  const touchStartXRef = useRef<number>(0);
  const touchStartYRef = useRef<number>(0);
  const touchStartTimeRef = useRef<number>(0);
  const lastWheelTimeRef = useRef<number>(0);

  // Touch Start
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 1) {
      touchStartXRef.current = e.touches[0].clientX;
      touchStartYRef.current = e.touches[0].clientY;
      touchStartTimeRef.current = Date.now();
    }
  };

  // Touch End: detect vertical swipe (up/down) or horizontal swipe (left/right across 4 tabs)
  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.changedTouches.length === 1) {
      const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
      const deltaY = e.changedTouches[0].clientY - touchStartYRef.current;
      const deltaTime = Date.now() - touchStartTimeRef.current;

      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);

      // Require swift gesture under 650ms and distance > 40px
      if (deltaTime < 650) {
        if (absY > absX && absY > 40) {
          // Vertical swipe
          if (deltaY < -40 && hasNext) {
            // Swipe Up -> Next video
            audioService.playClickSound();
            onNextVideo();
          } else if (deltaY > 40 && hasPrev) {
            // Swipe Down -> Prev video
            audioService.playClickSound();
            onPrevVideo();
          }
        } else if (absX > absY && absX > 40) {
          // Horizontal swipe across: ['tech', 'community', 'following', 'foryou']
          const currentIndex = FEED_TABS.findIndex((t) => t.key === feedType);
          if (deltaX > 40) {
            // Swipe Right: In RTL, moves towards previous tab (towards right)
            if (currentIndex > 0) {
              onChangeFeedType(FEED_TABS[currentIndex - 1].key);
              audioService.playClickSound();
            }
          } else if (deltaX < -40) {
            // Swipe Left: In RTL, moves towards next tab (towards left)
            if (currentIndex < FEED_TABS.length - 1) {
              onChangeFeedType(FEED_TABS[currentIndex + 1].key);
              audioService.playClickSound();
            }
          }
        }
      }
    }
  };

  // Desktop Wheel (Mouse / Trackpad) Swiping with debounce
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const now = Date.now();
    if (now - lastWheelTimeRef.current < 600) return;

    if (e.deltaY > 35 && hasNext) {
      lastWheelTimeRef.current = now;
      onNextVideo();
    } else if (e.deltaY < -35 && hasPrev) {
      lastWheelTimeRef.current = now;
      onPrevVideo();
    }
  };

  // Single tap toggles Pause/Play synchronously; Double tap triggers Like with floating heart burst
  const handleFeedClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const now = Date.now();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (now - lastTapRef.current < 260) {
      // Double tap detected! Cancel pending single-tap pause toggle
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }

      if (!video.isLiked) {
        onToggleLike(video.id);
      }
      audioService.playClickSound();

      const newHeart: FloatingHeart = {
        id: now,
        x,
        y,
      };
      setFloatingHearts((prev) => [...prev, newHeart]);

      setTimeout(() => {
        setFloatingHearts((prev) => prev.filter((h) => h.id !== newHeart.id));
      }, 900);

      lastTapRef.current = 0;
      return;
    }

    lastTapRef.current = now;
    const vidEl = videoElRef.current;
    const isDomVideoStopped = Boolean(
      vidEl &&
        !useSmartCoverFallback &&
        isVideoMediaUrl(video.mediaUrl, video.mediaType) &&
        (vidEl.paused || vidEl.ended)
    );
    const isAnyAudioStopped =
      isPlayingAudioRef.current &&
      [
        ...Object.values(layerAudioRefs.current),
        ...Object.values(voiceoverAudioRefs.current),
      ].some((a) => Boolean(a && (a.paused || a.ended || a.error)));

    const currentlyPaused =
      isPausedRef.current ||
      forcePausedRef.current ||
      isDomVideoStopped ||
      isAnyAudioStopped ||
      blockedByAutoplay;

    // When paused/stopped/muted by autoplay, resume IMMEDIATELY inside the user gesture
    if (currentlyPaused) {
      resumeMediaSynchronously();
      return;
    }

    if (singleTapTimerRef.current) {
      clearTimeout(singleTapTimerRef.current);
    }
    singleTapTimerRef.current = setTimeout(() => {
      isPausedRef.current = true;
      setIsPaused(true);
      if (videoElRef.current) {
        try {
          videoElRef.current.pause();
        } catch {}
      }
      stopAllClipAudioElements(false);
      audioService.stopAllAudioImmediate();
      singleTapTimerRef.current = null;
    }, 260);
  };

  return (
    <div
      className="relative w-full h-full bg-neutral-950 overflow-hidden select-none touch-pan-y flex flex-col"
      onClick={handleFeedClick}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onWheel={handleWheel}
    >
      {/* Top Navigation Bar: Dedicated non-overlapping header so top video phrases remain 100% unobstructed */}
      <header
        className="relative z-30 shrink-0 bg-neutral-950/95 backdrop-blur-md border-b border-white/10 pt-[max(0.75rem,env(safe-area-inset-top))] lg:pt-7 pb-2.5 px-3 flex flex-col gap-2 pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          {/* Search button & Partner Logo pill */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={onOpenSearch}
              className="w-8 h-8 rounded-full bg-black/40 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/60 transition-colors cursor-pointer border border-white/10"
              title="بحث في ساري X وسوق السلع"
            >
              <i className="fa-solid fa-magnifying-glass text-xs" />
            </button>
            <button
              onClick={() => onOpenSponsorsPortal?.('showcase')}
              className="flex items-center gap-1.5 bg-black/40 backdrop-blur-md px-2.5 py-1 rounded-full border border-neutral-700 hover:border-cyan-400 cursor-pointer transition-colors"
              title="استعراض عروض السوق المفتوح في ساري X"
            >
              <SariXBrandEmblem size={14} />
              <span className="text-[10px] font-bold text-neutral-200">السوق المفتوح</span>
            </button>
          </div>

          {/* LIVE and Open Market Portal Badges */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={onOpenLiveStream}
              className="flex items-center gap-1 py-1 px-2.5 rounded-full bg-red-600/90 hover:bg-red-600 text-white text-[10px] font-black shadow-lg shadow-red-600/30 transition-transform active:scale-95 cursor-pointer shrink-0"
              title="فتح البث المباشر فيديو وصوت"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
              <span>LIVE</span>
            </button>
            {onOpenSponsorsPortal && (
              <button
                onClick={() => onOpenSponsorsPortal('onboarding')}
                className="py-1 px-2 rounded-full bg-linear-to-r from-amber-500/20 to-neutral-900/80 border border-amber-500/60 hover:border-amber-400 text-amber-300 text-[10px] font-black flex items-center gap-1 transition-all cursor-pointer shadow-md active:scale-95"
                title="بوابة اشتراكات السوق المفتوحة — ساري X"
              >
                <i className="fa-solid fa-store text-[10px] text-amber-400" />
                <span>بوابة الاشتراكات</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 TikTok Top Swipeable Feed Tabs: (العلوم والتقنية، المجتمع، أتابعه، لك) */}
        <div className="flex items-center justify-center gap-3 text-xs font-bold bg-black/40 backdrop-blur-md py-1 px-3 rounded-full border border-white/10 self-center">
          {FEED_TABS.map((tab) => {
            const isActive = feedType === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => {
                  onChangeFeedType(tab.key);
                  audioService.playClickSound();
                }}
                className={`transition-all py-0.5 px-1.5 rounded-md cursor-pointer relative ${
                  isActive
                    ? 'text-white font-black'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                {isActive && (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-4 h-0.5 bg-cyan-400 rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Dedicated Non-Overlapping Performance HUD & Compatibility Bar (Separated cleanly above the media frame) */}
      {(performanceHudEnabled ||
        (useSmartCoverFallback && isVideoMediaUrl(video.mediaUrl, video.mediaType))) && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative z-30 shrink-0 bg-neutral-950 border-b border-white/15 px-3 py-2 flex flex-col gap-1.5 pointer-events-auto"
        >
          {performanceHudEnabled && (
            <LivePerformanceHud
              videoEl={activeVideoEl}
              isPaused={effectivePaused}
              isVideoStream={
                !useSmartCoverFallback && isVideoMediaUrl(video.mediaUrl, video.mediaType)
              }
              playbackRate={video.playbackRate || 1}
              hasFilterEffects={Boolean(video.filterStyle && video.filterStyle !== 'none')}
              effectiveQuality={effectiveVideoQuality}
            />
          )}

          {useSmartCoverFallback && isVideoMediaUrl(video.mediaUrl, video.mediaType) && (
            <div className="flex items-center justify-between gap-1.5 px-2.5 py-1 rounded-xl bg-black/70 border border-cyan-500/35 text-[10px] text-cyan-200">
              <div className="flex items-center gap-1.5">
                <i className="fa-solid fa-film text-cyan-400 text-[10px]" />
                <span className="font-mono">
                  {[video.fileFormat || 'VIDEO', formatFileSizeLabel(video.fileSizeBytes)]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUseSmartCoverFallback(false);
                  setIsVideoFrameReady(false);
                  isPausedRef.current = false;
                  setIsPaused(false);
                  setIsAppHidden(false);
                  setTimeout(() => {
                    const el = videoElRef.current;
                    if (el) {
                      el.load();
                      attemptVideoPlayback(el);
                    }
                  }, 40);
                }}
                className="px-1.5 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-300 font-bold cursor-pointer"
              >
                تشغيل مباشر
              </button>
            </div>
          )}
        </div>
      )}

      {/* Dedicated Media & Overlays Stage (Separated cleanly below Top Navigation Bar & HUD Strip) */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden bg-neutral-950 pt-3">
      {/* Visual background (car reel photo/stream or recorded video) */}
      <div className="absolute inset-0 top-3 bg-neutral-950 pointer-events-none flex items-center justify-center">
        {(() => {
          const baseFilter =
            video.filterStyle && video.filterStyle !== 'none' ? video.filterStyle : '';
          const combinedFilter = baseFilter || undefined;

          if (!video.mediaUrl) return null;
          const mediaSizeClass =
            video.aspectRatio === '16:9'
              ? 'w-full aspect-video object-cover'
              : video.aspectRatio === '1:1'
              ? 'w-full aspect-square object-cover'
              : 'w-full h-full object-cover object-center';
          const videoSizeClass =
            video.aspectRatio === '16:9'
              ? 'w-full aspect-video object-contain'
              : video.aspectRatio === '1:1'
              ? 'w-full aspect-square object-cover'
              : 'w-full h-full object-contain';
          return isVideoMediaUrl(video.mediaUrl, video.mediaType) ? (
            useSmartCoverFallback ? (
              <img
                src={video.posterUrl || '/src/assets/images/clean_media_studio_1795292281651.jpg'}
                alt={video.postTitle || video.carSpecs.model}
                style={{
                  filter: combinedFilter,
                  transform: video.transformStyle || undefined,
                  animationPlayState: effectivePaused ? 'paused' : 'running',
                }}
                className={`pointer-events-none transition-all duration-500 ${mediaSizeClass} ${
                  effectivePaused ? '' : video.motionClass || 'animate-cinematic-zoom'
                }`}
                loading="eager"
              />
            ) : (
              <>
                {video.posterUrl && !isVideoFrameReady && (
                  <img
                    src={video.posterUrl}
                    alt={video.postTitle || video.carSpecs.model}
                    style={{
                      filter: combinedFilter,
                      transform: video.transformStyle || undefined,
                    }}
                    className={`absolute inset-0 pointer-events-none ${videoSizeClass}`}
                  />
                )}
                <video
                  ref={setVideoElementRef}
                  key={`${video.id}:${video.mediaUrl}`}
                  src={video.mediaUrl}
                  poster={video.posterUrl || undefined}
                  autoPlay={!effectivePaused}
                  loop
                  muted={!isPlayingAudio || effectivePaused || audioMix.isOriginalMuted || blockedByAutoplay}
                  playsInline
                  preload={video.mediaUrl.startsWith('blob:') ? 'auto' : mediaPreloadStrategy === 'metadata' ? 'auto' : mediaPreloadStrategy}
                  data-video-quality={effectiveVideoQuality}
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget;
                    if (el.videoWidth > 0 && el.videoHeight > 0) {
                      setUseSmartCoverFallback(false);
                    }
                    if (Number.isFinite(el.duration) && el.duration > 0) {
                      setMediaDurationSec(el.duration);
                    }
                    if (!effectivePaused && el.paused && el.readyState >= HAVE_CURRENT_DATA) {
                      attemptVideoPlayback(el);
                    }
                  }}
                  onDurationChange={(e) => {
                    const el = e.currentTarget;
                    if (Number.isFinite(el.duration) && el.duration > 0) {
                      setMediaDurationSec(el.duration);
                    }
                  }}
                  onTimeUpdate={(e) => {
                    if (isScrubbingRef.current) return;
                    const el = e.currentTarget;
                    if (!isVideoFrameReady && el.videoWidth > 0 && el.videoHeight > 0) {
                      setIsVideoFrameReady(true);
                      setUseSmartCoverFallback(false);
                    }
                    if (Number.isFinite(el.currentTime)) {
                      fallbackClockRef.current = el.currentTime;
                      setPlaybackTimeSec(el.currentTime);
                    }
                  }}
                  onLoadedData={(e) => {
                    const el = e.currentTarget;
                    if (el.videoWidth > 0 && el.videoHeight > 0) {
                      setIsVideoFrameReady(true);
                      setUseSmartCoverFallback(false);
                    }
                    if (!effectivePaused && el.paused) {
                      attemptVideoPlayback(el);
                    }
                  }}
                  onCanPlay={(e) => {
                    const el = e.currentTarget;
                    if (el.videoWidth > 0 && el.videoHeight > 0) {
                      setIsVideoFrameReady(true);
                      setUseSmartCoverFallback(false);
                    }
                    if (!effectivePaused && el.paused) {
                      attemptVideoPlayback(el);
                    }
                  }}
                  onPlaying={() => {
                    setIsVideoFrameReady(true);
                    setUseSmartCoverFallback(false);
                  }}
                  onEnded={(e) => {
                    const el = e.currentTarget;
                    if (!isPausedRef.current && !forcePausedRef.current) {
                      try {
                        el.currentTime = 0;
                      } catch {}
                      attemptVideoPlayback(el);
                    }
                  }}
                  onPause={(e) => {
                    const el = e.currentTarget;
                    if (!isPausedRef.current && !forcePausedRef.current && !el.ended) {
                      logMediaDiagnostic('video_unexpected_pause', el);
                    }
                  }}
                  onStalled={(e) => {
                    const el = e.currentTarget;
                    if (isPausedRef.current || forcePausedRef.current || el.paused || el.ended) {
                      return;
                    }
                    if (el.error || el.readyState < HAVE_CURRENT_DATA) {
                      logMediaDiagnostic('video_stalled', el);
                    }
                  }}
                  onAbort={(e) => {
                    const el = e.currentTarget;
                    if (
                      !isPausedRef.current &&
                      !forcePausedRef.current &&
                      el.isConnected &&
                      !el.ended &&
                      el.error
                    ) {
                      logMediaDiagnostic('video_abort', el);
                    }
                  }}
                  onEmptied={(e) => {
                    const el = e.currentTarget;
                    if (
                      !isPausedRef.current &&
                      !forcePausedRef.current &&
                      el.isConnected &&
                      !el.ended &&
                      el.error
                    ) {
                      logMediaDiagnostic('video_emptied', el);
                    }
                  }}
                  onError={(e) => {
                    logMediaDiagnostic('video_error', e.currentTarget);
                    setUseSmartCoverFallback(true);
                  }}
                  style={{
                    filter: combinedFilter,
                    transform: video.transformStyle || undefined,
                  }}
                  className={`pointer-events-none transition-all duration-500 ${videoSizeClass}`}
                />
              </>
            )
          ) : (
            <img
              src={video.mediaUrl}
              alt={video.postTitle || video.carSpecs.model}
              style={{
                filter: combinedFilter,
                transform: video.transformStyle || undefined,
                animationPlayState: effectivePaused ? 'paused' : 'running',
              }}
              className={`pointer-events-none transition-all duration-500 ${mediaSizeClass} ${
                effectivePaused ? '' : video.motionClass || ''
              }`}
              loading="eager"
            />
          );
        })()}
        {/* Edge-only subtle bottom fade so the video frame itself stays bright, clear, and unobstructed */}
        <div
          className={`absolute bottom-0 left-0 right-0 pointer-events-none transition-all duration-300 ${
            superReadingMode
              ? 'h-32 bg-gradient-to-t from-black/60 to-transparent'
              : 'h-24 bg-gradient-to-t from-black/35 to-transparent'
          }`}
        />
      </div>

      {/* Compact Circular Animated-Only Sari X Watermark (Auto-hides after 3s) */}
      {isAnimatedMotionPost && (
        <div
          aria-hidden="true"
          className={`absolute ${
            signLanguageOverlayEnabled && isEducationalPost ? 'top-6 left-3' : 'top-6 right-3'
          } z-25 pointer-events-none transition-all duration-500 ${
            showAnimatedEmblem ? 'opacity-65 scale-100' : 'opacity-0 scale-90'
          }`}
        >
          <div className="w-7 h-7 rounded-full bg-black/25 backdrop-blur-xs border border-white/15 flex items-center justify-center shadow-xs">
            <SariXBrandEmblem size={15} glow={false} />
          </div>
        </div>
      )}

      {/* Hidden Per-Video Synced Audio Layers & Voiceover Tracks */}
      {audioMix.resolvedLayers.map((layer) => (
        <audio
          key={`${video.id}-${layer.id}`}
          ref={(el) => {
            layerAudioRefs.current[layer.id] = el;
          }}
          src={layer.resolvedAudioUrl}
          loop
          preload={mediaPreloadStrategy}
          onPause={(e) => {
            const el = e.currentTarget;
            if (!isPausedRef.current && !forcePausedRef.current && !el.ended && isPlayingAudioRef.current) {
              logMediaDiagnostic('audio_layer_unexpected_pause', el, { layerId: layer.id });
            }
          }}
          onStalled={(e) => {
            const el = e.currentTarget;
            if (
              !isPausedRef.current &&
              !forcePausedRef.current &&
              isPlayingAudioRef.current &&
              !el.paused &&
              !el.ended &&
              (el.error || el.readyState < HAVE_CURRENT_DATA)
            ) {
              logMediaDiagnostic('audio_layer_stalled', el, { layerId: layer.id });
            }
          }}
          onError={(e) => {
            logMediaDiagnostic('audio_layer_error', e.currentTarget, { layerId: layer.id });
          }}
          className="hidden"
        />
      ))}
      {audioMix.resolvedVoiceovers.map((vo) => (
        <audio
          key={`${video.id}-${vo.id}`}
          ref={(el) => {
            voiceoverAudioRefs.current[vo.id] = el;
          }}
          src={vo.audioUrl}
          preload={mediaPreloadStrategy}
          onPause={(e) => {
            const el = e.currentTarget;
            if (!isPausedRef.current && !forcePausedRef.current && !el.ended && isPlayingAudioRef.current) {
              logMediaDiagnostic('audio_voiceover_unexpected_pause', el, { voiceoverId: vo.id });
            }
          }}
          onStalled={(e) => {
            const el = e.currentTarget;
            if (
              !isPausedRef.current &&
              !forcePausedRef.current &&
              isPlayingAudioRef.current &&
              !el.paused &&
              !el.ended &&
              (el.error || el.readyState < HAVE_CURRENT_DATA)
            ) {
              logMediaDiagnostic('audio_voiceover_stalled', el, { voiceoverId: vo.id });
            }
          }}
          onError={(e) => {
            logMediaDiagnostic('audio_voiceover_error', e.currentTarget, { voiceoverId: vo.id });
          }}
          className="hidden"
        />
      ))}

      {/* Center Play / Pause Button (Direct Immediate Gesture Resume) */}
      {effectivePaused && (
        <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
          <button
            type="button"
            aria-label="تشغيل الفيديو"
            onClick={(e) => {
              e.stopPropagation();
              resumeMediaSynchronously();
            }}
            className="w-16 h-16 rounded-full bg-black/60 hover:bg-black/75 backdrop-blur-md border border-white/30 flex items-center justify-center text-white shadow-2xl pointer-events-auto cursor-pointer active:scale-95 transition-transform animate-in zoom-in-90 duration-150"
          >
            <i className="fa-solid fa-play text-2xl mr-[-3px]" />
          </button>
        </div>
      )}

      {/* Rendered Timed Auto-Captions if generated in Studio */}
      {video.autoCaptions && video.autoCaptions.length > 0 && (() => {
        const currentCap =
          video.autoCaptions.find(
            (c) => captionClockSec >= c.startSec && captionClockSec <= c.endSec
          ) || null;
        if (!currentCap) return null;
        return (
          <div className="absolute bottom-28 left-4 right-16 z-25 flex justify-center pointer-events-none">
            <div
              className={`px-3 py-1 rounded-xl backdrop-blur-md text-xs font-black shadow-lg text-center transition-all ${
                currentCap.style === 'gold'
                  ? superReadingMode
                    ? 'bg-neutral-950/95 border border-amber-400/90 text-amber-200 super-reading-text'
                    : 'bg-neutral-950/85 border border-amber-400/65 text-amber-300'
                  : currentCap.style === 'minimal'
                  ? superReadingMode
                    ? 'bg-neutral-950/95 border border-white/45 text-white super-reading-text'
                    : 'bg-black/65 border border-white/20 text-white'
                  : superReadingMode
                  ? 'bg-neutral-950/95 border border-cyan-400/90 text-white super-reading-text'
                  : 'bg-black/80 border border-cyan-400/50 text-cyan-300'
              }`}
            >
              {currentCap.text}
            </div>
          </div>
        );
      })()}

      {/* Synchronized Sign-Language PiP Window for Educational Videos when enabled in Accessibility Settings */}
      {signLanguageOverlayEnabled && isEducationalPost && (
        <SignLanguagePipOverlay
          video={video}
          currentTimeSec={displayedProgressTimeSec}
          durationSec={effectiveDurationSec}
          isPaused={effectivePaused}
          playbackRate={video.playbackRate || 1}
        />
      )}

      {/* Rendered Free-Transform PiP Overlay */}
      {video.pipOverlay && (
        <div
          style={{
            left: `${video.pipOverlay.xPercent}%`,
            top: `${Math.max(18, Math.min(88, video.pipOverlay.yPercent))}%`,
            transform: `translate(-50%, -50%) scale(${video.pipOverlay.scale}) rotate(${video.pipOverlay.rotation}deg)`,
            opacity: video.pipOverlay.opacity / 100,
            mixBlendMode: video.pipOverlay.blendMode || 'normal',
            zIndex: 21,
          }}
          className="absolute w-24 h-32 pointer-events-none select-none"
        >
          <div
            style={{
              borderRadius: `${video.pipOverlay.borderRadius}%`,
              borderWidth: `${video.pipOverlay.borderWidth}px`,
              borderStyle: video.pipOverlay.borderWidth > 0 ? 'solid' : 'none',
              borderColor: video.pipOverlay.borderColor,
              boxShadow: video.pipOverlay.shadow ? '0 10px 28px rgba(0,0,0,0.75)' : 'none',
            }}
            className="w-full h-full overflow-hidden bg-black"
          >
            {video.pipOverlay.url ? (
              video.pipOverlay.mediaType === 'video' && video.pipOverlay.url.startsWith('blob:') ? (
                <video
                  src={video.pipOverlay.url}
                  autoPlay
                  loop
                  muted
                  playsInline
                  style={{
                    filter: `blur(${video.pipOverlay.blur}px) brightness(${video.pipOverlay.brightness}%) contrast(${video.pipOverlay.contrast}%)`,
                  }}
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={video.pipOverlay.url}
                  alt="Overlay PiP"
                  style={{
                    filter: `blur(${video.pipOverlay.blur}px) brightness(${video.pipOverlay.brightness}%) contrast(${video.pipOverlay.contrast}%)`,
                  }}
                  className="w-full h-full object-cover"
                />
              )
            ) : null}
          </div>
        </div>
      )}

      {/* Rendered Multi-Layer Special Visual Effects from Studio */}
      {video.visualEffectLayers &&
        video.visualEffectLayers.map((fxLayer) => (
          <React.Fragment key={fxLayer.id}>
            <div
              style={{
                opacity: Math.min(0.42, (fxLayer.opacity / 100) * 0.42),
                background: `radial-gradient(circle at ${fxLayer.xPercent}% ${fxLayer.yPercent}%, rgba(34,211,238,0.22), transparent 60%)`,
                zIndex: 17,
              }}
              className="absolute inset-0 pointer-events-none"
            />
            <div
              style={{
                left: `${fxLayer.xPercent}%`,
                top: `${Math.max(18, Math.min(90, fxLayer.yPercent))}%`,
                opacity: fxLayer.opacity / 100,
                zIndex: fxLayer.zIndex || 21,
                transform: `translate(-50%, -50%) scale(${fxLayer.scale}) rotate(${fxLayer.rotation}deg)`,
              }}
              className="absolute pointer-events-none select-none"
            >
              <div className="bg-black/70 backdrop-blur-md border border-cyan-400/50 px-2.5 py-1 rounded-xl flex items-center gap-1.5 text-[11px] font-bold text-white shadow-lg whitespace-nowrap">
                <i className={`fa-solid ${fxLayer.icon} ${fxLayer.accentColor || 'text-cyan-400'}`} />
                <span>{fxLayer.label}</span>
              </div>
            </div>
          </React.Fragment>
        ))}

      {/* Rendered Canvas Elements (Interactive Stickers / HUDs placed in Studio) */}
      {video.canvasElements &&
        video.canvasElements.map((el) => (
          <div
            key={el.id}
            style={{
              left: `${el.xPercent}%`,
              top: `${Math.max(18, Math.min(90, el.yPercent))}%`,
              opacity: (el.opacity ?? 100) / 100,
              zIndex: el.zIndex || 22,
              transform: `translate(-50%, -50%) scale(${el.scale}) rotate(${el.rotation}deg)`,
            }}
            className={`absolute pointer-events-none select-none ${
              el.animation === 'zoom_pulse'
                ? 'animate-text-zoom-pulse'
                : el.animation === 'slide'
                ? 'animate-text-slide'
                : el.animation === 'fade'
                ? 'animate-text-fade'
                : el.animation === 'shake'
                ? 'animate-text-shake'
                : el.animation === 'glow'
                ? 'animate-text-glow'
                : el.animation === 'bounce'
                ? 'animate-text-bounce'
                : ''
            }`}
          >
            {el.kind === 'hud' ? (
              <div className="bg-black/80 backdrop-blur-md border border-cyan-400/70 px-3 py-1.5 rounded-xl text-right shadow-xl">
                <div className="text-[8px] font-mono font-black text-cyan-400">{el.label}</div>
                <div className="text-sm font-black font-mono text-white">164 KM/H</div>
              </div>
            ) : (
              <div className="bg-black/70 backdrop-blur-md border border-cyan-400/60 px-2.5 py-1 rounded-xl flex items-center gap-1.5 text-xs text-white shadow-lg">
                {el.icon && <i className={`fa-solid ${el.icon} ${el.color || 'text-cyan-400'}`} />}
                <span className="font-bold">{el.label}</span>
              </div>
            )}
          </div>
        ))}

      {/* Rendered Advanced Text Studio Overlays */}
      {video.textOverlays &&
        video.textOverlays.map((item) => {
          const boxClasses =
            item.bgStyle === 'pill_dark'
              ? 'bg-black/75 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/15'
              : item.bgStyle === 'pill_cyan'
              ? 'bg-cyan-500/85 text-black px-3 py-1.5 rounded-xl shadow-lg'
              : item.bgStyle === 'outline'
              ? 'px-2.5 py-1 border-2 border-white/80 rounded-xl bg-black/25'
              : 'drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]';
          const animClass =
            item.animation === 'slide'
              ? 'animate-text-slide'
              : item.animation === 'fade'
              ? 'animate-text-fade'
              : item.animation === 'shake'
              ? 'animate-text-shake'
              : item.animation === 'glow'
              ? 'animate-text-glow'
              : item.animation === 'bounce'
              ? 'animate-text-bounce'
              : item.animation === 'zoom_pulse'
              ? 'animate-text-zoom-pulse'
              : '';
          return (
            <div
              key={item.id}
              style={{
                left: `${item.xPercent}%`,
                top: `${Math.max(18, Math.min(90, item.yPercent))}%`,
                zIndex: item.zIndex || 20,
                transform: `translate(-50%, -50%) rotate(${item.rotation}deg)`,
                fontFamily: `"${item.fontFamily}", sans-serif`,
                fontSize: `${item.fontSize}px`,
                color: item.bgStyle === 'pill_cyan' ? '#000000' : item.color,
                textAlign: item.align,
              }}
              className={`absolute max-w-[85%] whitespace-pre-wrap break-words font-black leading-snug pointer-events-none ${boxClasses} ${animClass}`}
            >
              {item.text}
            </div>
          );
        })}

      {/* Floating hearts on double tap */}
      {floatingHearts.map((heart) => (
        <div
          key={heart.id}
          className="absolute pointer-events-none animate-float-heart z-40 text-red-500 drop-shadow-[0_4px_12px_rgba(254,44,85,0.7)]"
          style={{
            left: heart.x - 28,
            top: heart.y - 28,
          }}
        >
          <i className="fa-solid fa-heart text-5xl" />
        </div>
      ))}

      {/* Side Action Counters (TikTok / Reels layout) */}
      <div
        className="absolute left-3 bottom-5 z-30 flex flex-col items-center gap-3 pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Profile Avatar Badge: clicking navigates to creator profile! */}
        <div className="relative mb-1">
          <button
            onClick={() => onOpenCreatorProfile?.(video.creator)}
            className="w-12 h-12 rounded-full p-0.5 bg-gradient-to-tr from-cyan-400 to-amber-400 cursor-pointer hover:scale-105 transition-transform block"
            title="عرض الملف الشخصي للمنشئ"
          >
            <img
              src={video.creator.avatar || SARI_NEUTRAL_AVATAR}
              alt={video.creator.name}
              className="w-full h-full rounded-full object-cover object-center bg-neutral-950 border border-black shadow-lg"
            />
          </button>

          {/* Follow (+) isolated button with check animation */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleFollow(video.id);
            }}
            className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white transition-all shadow-md cursor-pointer ${
              video.isFollowing
                ? 'bg-emerald-500 scale-90'
                : 'bg-[#fe2c55] hover:scale-110 active:scale-95'
            }`}
            title={video.isFollowing ? 'تتابع الحساب' : 'متابعة الحساب'}
          >
            {video.isFollowing ? (
              <i className="fa-solid fa-check" />
            ) : (
              <i className="fa-solid fa-plus" />
            )}
          </button>
        </div>

        {/* Like Button */}
        <button
          onClick={() => {
            audioService.playClickSound();
            onToggleLike(video.id);
          }}
          className="flex flex-col items-center group cursor-pointer"
        >
          <div
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-transform active:scale-75 ${
              video.isLiked ? 'text-[#fe2c55] animate-pop' : 'text-white'
            }`}
          >
            <i className="fa-solid fa-heart text-2xl drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]" />
          </div>
          <span className="text-[11px] font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] -mt-1 font-mono">
            {formatCompactNumber(video.likes)}
          </span>
        </button>

        {/* Comments Button */}
        <button
          onClick={() => onOpenComments(video.id)}
          className="flex flex-col items-center group cursor-pointer"
        >
          <div className="w-11 h-11 rounded-full flex items-center justify-center text-white transition-transform active:scale-75">
            <i className="fa-solid fa-comment-dots text-2xl drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]" />
          </div>
          <span className="text-[11px] font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] -mt-1 font-mono">
            {formatCompactNumber(video.commentsCount)}
          </span>
        </button>

        {/* Save / Bookmark Button */}
        <button
          onClick={() => {
            audioService.playClickSound();
            onToggleSave(video.id);
          }}
          className="flex flex-col items-center group cursor-pointer"
        >
          <div
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-transform active:scale-75 ${
              video.isSaved ? 'text-[#face15] animate-pop' : 'text-white'
            }`}
          >
            <i className="fa-solid fa-bookmark text-2xl drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]" />
          </div>
          <span className="text-[11px] font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] -mt-1 font-mono">
            {formatCompactNumber(video.savesCount)}
          </span>
        </button>

        {/* Share Button (TikTok style bottom sheet) */}
        <button
          onClick={() => onOpenShare(video.id)}
          className="flex flex-col items-center group cursor-pointer"
        >
          <div className="w-11 h-11 rounded-full flex items-center justify-center text-white transition-transform active:scale-75">
            <i className="fa-solid fa-share text-2xl drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]" />
          </div>
          <span className="text-[11px] font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] -mt-1 font-mono">
            {formatCompactNumber(video.sharesCount)}
          </span>
        </button>

        {/* Rotating Sound Disc -> Toggles Per-Video Audio */}
        <button
          onClick={() => {
            if (blockedByAutoplay && isPlayingAudio) {
              setBlockedByAutoplay(false);
              return;
            }
            onToggleAudio();
          }}
          className="relative mt-1 cursor-pointer group hover:scale-105 transition-transform"
          title={
            !audioMix.hasAnySound
              ? 'هذا المنشور بدون مسار صوتي'
              : blockedByAutoplay || !isPlayingAudio
              ? 'تشغيل صوت المقطع'
              : 'كتم صوت المقطع'
          }
        >
          <div
            className={`w-11 h-11 rounded-full bg-neutral-900 border-[4px] border-neutral-950 flex items-center justify-center shadow-xl ${
              isAudioActuallyActive ? 'animate-spin-slow ring-2 ring-cyan-400' : ''
            }`}
          >
            <SariXBrandEmblem size={18} glow={false} />
          </div>
          {isAudioActuallyActive && (
            <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-cyan-400 animate-ping" />
          )}
          {audioMix.hasAnySound && (!isPlayingAudio || blockedByAutoplay) && (
            <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-600 border border-black flex items-center justify-center text-[8px] text-white">
              <i className="fa-solid fa-volume-xmark" />
            </div>
          )}
        </button>
      </div>

      {/* Bottom Details Overlay (Positioned neatly above ultra-thin progress bar, RTL) */}
      <div
        className={`absolute bottom-5 right-3 left-18 z-30 pointer-events-auto text-right ${
          superReadingMode ? 'super-reading-text' : ''
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Creator Name & Handle (Clickable to open profile) */}
        <div
          onClick={() => onOpenCreatorProfile?.(video.creator)}
          className="flex items-center gap-2 mb-1 justify-start cursor-pointer group"
        >
          <span
            className={`text-sm font-black transition-colors ${
              superReadingMode
                ? 'text-white drop-shadow-[0_2px_8px_rgba(0,0,0,1)]'
                : 'text-white group-hover:text-cyan-400 drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]'
            }`}
          >
            @{video.creator.handle}
          </span>
          {video.creator.verified && (
            <i
              className="fa-solid fa-circle-check text-cyan-400 text-xs"
              title="حساب VIP موثق"
            />
          )}
          {video.creator.badgeText && (
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-sm border ${
                superReadingMode
                  ? 'text-cyan-100 bg-neutral-950/95 border-cyan-400/80'
                  : 'text-cyan-300 bg-cyan-950/70 border-cyan-800/60'
              }`}
            >
              {video.creator.badgeText}
            </span>
          )}
        </div>

        {/* Interactive Category / Partner Car Hub Chip */}
        {(() => {
          const isPartnerPost = video.isPartnerHub !== false;
          const categoryMeta = getCategoryMeta(video.category);
          const displayTitle = video.postTitle || video.carSpecs.model;
          return (
            <>
              <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                {isPartnerPost ? (
                  <button
                    type="button"
                    onClick={() => setShowSpecsOverlay(!showSpecsOverlay)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md border transition-all cursor-pointer ${
                      isLogoPulsing
                        ? 'border-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.4)]'
                        : 'border-amber-500/40 hover:border-amber-400/70'
                    } text-[11px] text-neutral-200`}
                  >
                    <SariXBrandEmblem
                      size={14}
                      glow={isLogoPulsing}
                      pulse={isLogoPulsing}
                      pulseKey={logoPulseKey}
                      glowColor="cyan"
                    />
                    <span className="text-[9px] font-black text-amber-300 bg-amber-500/15 px-1 py-0.2 rounded">
                      معرض مستقل
                    </span>
                    <span className="font-bold text-white">{displayTitle}</span>
                    {video.carSpecs.horsepower && (
                      <span className="text-cyan-400 font-mono">({video.carSpecs.horsepower})</span>
                    )}
                    <i
                      className={`fa-solid ${
                        showSpecsOverlay ? 'fa-chevron-up' : 'fa-info'
                      } text-[9px] mr-1 text-neutral-400`}
                    />
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md border border-white/15 text-[11px] text-neutral-200">
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9px] font-black ${categoryMeta.accentClass}`}
                    >
                      <i className={`${categoryMeta.icon} text-[9px]`} />
                      <span>{categoryMeta.shortLabel}</span>
                    </span>
                    <span className="font-bold text-white max-w-[190px] truncate">
                      {displayTitle}
                    </span>
                  </div>
                )}

                {/* Auto-hide Caption Toggle Pill when collapsed */}
                {!isCaptionVisible && (
                  <button
                    type="button"
                    onClick={handleRevealCaptionFor4s}
                    className="px-2.5 py-1 rounded-lg bg-black/55 backdrop-blur-md border border-white/15 hover:border-cyan-400/70 text-[10px] font-bold text-neutral-200 flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <i className="fa-solid fa-align-right text-[9px] text-cyan-400" />
                    <span>عرض الوصف</span>
                  </button>
                )}

                {(video.isGlobalExplore || video.privacy === 'global_explore') && (
                  <span className="px-2 py-0.5 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-[9px] font-black text-cyan-200 backdrop-blur-md flex items-center gap-1">
                    <i className="fa-solid fa-fire-flame-curved text-[8px] text-cyan-300" />
                    <span>اكسبلور عام</span>
                  </span>
                )}

                {video.locationName && (
                  <span className="px-2 py-0.5 rounded-lg bg-black/55 border border-emerald-500/40 text-[9px] font-bold text-emerald-200 backdrop-blur-md flex items-center gap-1 max-w-[140px] truncate">
                    <i className="fa-solid fa-location-dot text-[8px] text-emerald-400" />
                    <span className="truncate">{video.locationName}</span>
                  </span>
                )}

                {video.isPinned && (
                  <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/60 text-[9px] font-black text-amber-200 backdrop-blur-md flex items-center gap-1">
                    <i className="fa-solid fa-thumbtack text-[8px] text-amber-300" />
                    <span>مثبّت في الملف</span>
                  </span>
                )}

                {video.playbackRate && video.playbackRate !== 1 && (
                  <span className="px-2 py-0.5 rounded-lg bg-cyan-500/20 border border-cyan-400/60 text-[9px] font-black font-mono text-cyan-200 backdrop-blur-md flex items-center gap-1">
                    <i className="fa-solid fa-gauge-high text-[8px] text-cyan-300" />
                    <span>{video.playbackRate}x</span>
                  </span>
                )}

                {video.allowDuet && (
                  <span className="px-2 py-0.5 rounded-lg bg-black/55 border border-violet-500/40 text-[9px] font-bold text-violet-200 backdrop-blur-md flex items-center gap-1">
                    <i className="fa-solid fa-users-viewfinder text-[8px] text-violet-400" />
                    <span>دمج تفاعلي</span>
                  </span>
                )}
              </div>

              {video.taggedUsers && video.taggedUsers.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap mb-1">
                  {video.taggedUsers.map((handle) => (
                    <span
                      key={handle}
                      className="text-[10px] font-bold text-cyan-300 bg-black/50 px-1.5 py-0.5 rounded-md border border-cyan-500/30"
                    >
                      @{handle}
                    </span>
                  ))}
                </div>
              )}

              {/* Car Specs Popover if clicked (Partner Hub Posts Only) */}
              {isPartnerPost && showSpecsOverlay && (
                <div
                  className={`mb-2 p-3 rounded-xl backdrop-blur-lg border text-xs animate-in fade-in max-w-sm ${
                    superReadingMode
                      ? 'bg-neutral-950/95 border-neutral-500 text-white shadow-2xl'
                      : 'bg-black/80 border-neutral-700 text-neutral-200'
                  }`}
                >
                  <div className="grid grid-cols-2 gap-2 text-right">
                    <div>
                      <span className={`text-[10px] block ${superReadingMode ? 'text-neutral-200' : 'text-neutral-400'}`}>المحرك:</span>
                      <span className="font-bold text-white">{video.carSpecs.engine}</span>
                    </div>
                    <div>
                      <span className={`text-[10px] block ${superReadingMode ? 'text-neutral-200' : 'text-neutral-400'}`}>التسارع:</span>
                      <span className="font-bold text-cyan-300">{video.carSpecs.acceleration}</span>
                    </div>
                    <div>
                      <span className={`text-[10px] block ${superReadingMode ? 'text-neutral-200' : 'text-neutral-400'}`}>السرعة القصوى:</span>
                      <span className="font-bold text-white">{video.carSpecs.topSpeed}</span>
                    </div>
                    <div>
                      <span className={`text-[10px] block ${superReadingMode ? 'text-neutral-200' : 'text-neutral-400'}`}>السعر التقديري:</span>
                      <span className="font-bold text-emerald-300">{video.carSpecs.priceEstimate}</span>
                    </div>
                  </div>
                </div>
              )}
            </>
          );
        })()}

        {/* Full Video Caption: Hidden by default, appears for 4 seconds on user tap, then auto-hides */}
        {isCaptionVisible && (
          <div
            onClick={handleRevealCaptionFor4s}
            className={`mb-1.5 p-2.5 rounded-xl backdrop-blur-md border shadow-xl animate-in fade-in slide-in-from-bottom-2 duration-200 cursor-pointer ${
              superReadingMode
                ? 'bg-neutral-950/95 border-cyan-400/80'
                : 'bg-black/75 border-cyan-500/40'
            }`}
          >
            <p className={`leading-relaxed ${superReadingMode ? 'text-[13px] text-white font-semibold' : 'text-xs text-neutral-100 font-normal'}`}>
              {video.caption}
            </p>
            <span className="text-[9px] text-cyan-300 font-mono mt-1 block">
              يختفي تلقائياً خلال 4 ثوانٍ
            </span>
          </div>
        )}

        {/* Music Track with Rotating Icon & Audio Visualizer -> toggles audio */}
        <div
          onClick={() => {
            if (blockedByAutoplay && isPlayingAudio) {
              setBlockedByAutoplay(false);
              return;
            }
            onToggleAudio();
          }}
          className={`flex items-center gap-2 text-xs cursor-pointer group hover:text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] ${
            superReadingMode ? 'text-white font-semibold' : 'text-neutral-200'
          }`}
          title="تشغيل أو كتم الصوت"
        >
          <i
            className={`fa-solid fa-music text-[11px] ${
              isAudioActuallyActive
                ? 'text-cyan-400 animate-bounce'
                : superReadingMode
                ? 'text-neutral-200'
                : 'text-neutral-400'
            }`}
          />
          <span className="text-[11px] font-medium truncate max-w-[200px]">
            {video.musicTitle}
          </span>
          {/* Animated audio equalizer bars */}
          {isAudioActuallyActive && (
            <div className="flex items-end gap-0.5 h-3 ml-2">
              <span className="w-0.5 bg-cyan-400 rounded-full animate-pulse h-3" />
              <span className="w-0.5 bg-cyan-400 rounded-full animate-pulse h-2" />
              <span className="w-0.5 bg-cyan-400 rounded-full animate-pulse h-3.5" />
              <span className="w-0.5 bg-cyan-400 rounded-full animate-pulse h-1.5" />
            </div>
          )}
        </div>
      </div>

      {/* Ultra-Thin Interactive Video Progress & Scrubbing Bar */}
      <div
        ref={progressTrackRef}
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label="شريط التمرير وتقدم تشغيل الفيديو"
        aria-valuemin={0}
        aria-valuemax={Math.round(effectiveDurationSec)}
        aria-valuenow={Math.round(displayedProgressTimeSec)}
        onPointerDown={handleProgressPointerDown}
        onPointerMove={handleProgressPointerMove}
        onPointerUp={handleProgressPointerEnd}
        onPointerCancel={handleProgressPointerEnd}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleProgressKeyDown}
        className="group/scrub absolute bottom-0 left-0 right-0 z-40 h-6 flex items-end cursor-pointer touch-none pointer-events-auto focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
      >
        {/* Floating Timestamp Readout While Scrubbing */}
        {isScrubbing && (
          <div className="absolute bottom-7 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-black/85 backdrop-blur-md border border-white/15 shadow-xl pointer-events-none select-none flex items-center gap-1.5 font-mono text-xs tabular-nums whitespace-nowrap">
            <span className="font-black text-white">{formatClock(displayedProgressTimeSec)}</span>
            <span className="text-neutral-500">/</span>
            <span className="text-neutral-300">{formatClock(effectiveDurationSec)}</span>
          </div>
        )}

        {/* Ultra-thin Track & Active Progress Fill */}
        <div
          className={`relative w-full bg-white/20 transition-[height] duration-150 ${
            isScrubbing ? 'h-[4px]' : 'h-[2px] group-hover/scrub:h-[4px]'
          }`}
        >
          <div
            style={{ width: `${progressPercent}%` }}
            className={`relative h-full bg-gradient-to-r from-cyan-400 via-sky-300 to-white ${
              isScrubbing ? 'transition-none' : 'transition-[width] duration-75 ease-linear'
            }`}
          >
            {/* Precision Scrubbing Thumb */}
            <span
              className={`absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2 rounded-full bg-white ring-2 ring-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)] transition-all duration-150 pointer-events-none ${
                isScrubbing
                  ? 'w-3 h-3 opacity-100 scale-100'
                  : 'w-2.5 h-2.5 opacity-0 scale-75 group-hover/scrub:opacity-100 group-hover/scrub:scale-100'
              }`}
            />
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
