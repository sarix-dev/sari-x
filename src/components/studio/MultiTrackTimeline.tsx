import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLayerTrack,
  AutoCaptionItem,
  PipOverlayConfig,
  StudioAudioEngineering,
  StudioClip,
  TextOverlayItem,
} from '../../types.ts';
import { audioService } from '../../services/audioService.ts';
import {
  decodeAudioWaveformPeaks,
  generateSyntheticWaveformPeaks,
  isPlayableVideoClip,
  sliceWaveformForLayer,
} from '../../services/waveformService.ts';
import { TRANSITION_PRESETS, formatStudioTime } from './studioData.ts';

export type TimelineTrackType = 'video' | 'pip' | 'text' | 'audio' | 'voiceover';

export interface ClipSegment {
  clip: StudioClip;
  startAt: number;
  endAt: number;
  length: number;
}

interface ActiveTrimFeedback {
  clipId: string;
  edge: 'left' | 'right';
  anchorPx: number;
  trimStart: number;
  trimEnd: number;
  lengthSec: number;
}

interface MultiTrackTimelineProps {
  clipSegments: ClipSegment[];
  totalDuration: number;
  playheadSec: number;
  selectedClipId: string;
  selectedAudioLayerId?: string | null;
  activeTrackType: TimelineTrackType;
  pipOverlay: PipOverlayConfig | null;
  textOverlays: TextOverlayItem[];
  autoCaptions: AutoCaptionItem[];
  beats: number[];
  musicTitle: string;
  audioEngineering: StudioAudioEngineering;
  isRecordingVoiceover: boolean;
  liveWaveformLevels: number[];
  isVideoTrackLocked?: boolean;
  isAudioTrackLocked?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onToggleVideoTrackLock?: () => void;
  onToggleAudioTrackLock?: () => void;
  onTrackLockFeedback?: (msg: string) => void;
  onScrubPlayhead: (sec: number) => void;
  onSelectClip: (clipId: string, jumpToSec?: number) => void;
  onSelectTrack: (trackType: TimelineTrackType) => void;
  onTrimClip: (clipId: string, nextStart: number, nextEnd: number) => void;
  onSplitAtPlayhead: () => void;
  onDeleteClipById: (clipId: string) => void;
  onReplaceClipById: (clipId: string) => void;
  onReorderClip: (clipId: string, direction: -1 | 1) => void;
  onMoveClipToIndex?: (clipId: string, targetIndex: number) => void;
  onRotateClipById: (clipId: string) => void;
  onFlipClipById: (clipId: string) => void;
  onRequestInsertClip: (insertAtIndex: number) => void;
  onOpenTransitionEdit: (clipId: string) => void;
  onToggleKeyframeAtPlayhead?: () => void;
  onOpenKeyframeEditor?: (clipId: string) => void;
  onSelectAudioLayer?: (layerId: string) => void;
  onOpenAudioLayerSettings?: (layerId: string) => void;
  onReplaceAudioLayer?: (layerId: string) => void;
  onSplitAudioLayerAtPlayhead?: (layerId: string, forceMidpoint?: boolean) => void;
  onUpdateAudioLayer?: (layerId: string, patch: Partial<AudioLayerTrack>) => void;
  onDeleteAudioLayer?: (layerId: string) => void;
  onOpenPipTab: () => void;
  onOpenTextTab: () => void;
  onOpenCaptionsTab?: () => void;
  onDeleteCaption?: (captionId: string) => void;
  onOpenAudioTab: () => void;
  onClearSelection?: () => void;
}

const AudioClipWaveform: React.FC<{
  layer: AudioLayerTrack;
  widthPx: number;
}> = memo(({ layer, widthPx }) => {
  const [realPeaks, setRealPeaks] = useState<number[] | null>(null);

  useEffect(() => {
    let active = true;
    if (!layer.audioUrl) {
      setRealPeaks(null);
      return;
    }
    decodeAudioWaveformPeaks(layer.audioUrl, 160).then((peaks) => {
      if (active && peaks) setRealPeaks(peaks);
    });
    return () => {
      active = false;
    };
  }, [layer.audioUrl]);

  const bars = useMemo(() => {
    const base =
      realPeaks ||
      generateSyntheticWaveformPeaks(
        `${layer.id}-${layer.title}`,
        layer.engineKey,
        layer.sourceType,
        160
      );
    const barCount = Math.max(20, Math.min(144, Math.floor(widthPx / 2.8)));
    return sliceWaveformForLayer(
      base,
      layer.durationSec,
      layer.trimStartSec,
      layer.trimEndSec,
      barCount,
      layer.fadeInSec || 0,
      layer.fadeOutSec || 0
    );
  }, [
    realPeaks,
    layer.id,
    layer.title,
    layer.engineKey,
    layer.sourceType,
    layer.durationSec,
    layer.trimStartSec,
    layer.trimEndSec,
    layer.fadeInSec,
    layer.fadeOutSec,
    widthPx,
  ]);

  const isEngineOrSecondary = Boolean(layer.engineKey) || layer.lane >= 1;

  return (
    <div
      aria-hidden="true"
      className="absolute inset-x-4 inset-y-1 flex items-center justify-between gap-[1px] pointer-events-none"
    >
      {/* Subtle centerline guide for waveform symmetry */}
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-white/15 pointer-events-none" />
      {bars.map((amp, i) => {
        const isPeak = amp >= 0.74;
        const isMid = amp >= 0.42 && amp < 0.74;
        const barColorClass = layer.muted
          ? 'bg-neutral-500/45'
          : isPeak
          ? isEngineOrSecondary
            ? 'bg-amber-300 shadow-[0_0_5px_rgba(252,211,77,0.85)]'
            : 'bg-cyan-200 shadow-[0_0_5px_rgba(165,243,252,0.85)]'
          : isMid
          ? isEngineOrSecondary
            ? 'bg-amber-400/85'
            : 'bg-cyan-400/85'
          : isEngineOrSecondary
          ? 'bg-amber-500/45'
          : 'bg-sky-400/45';

        return (
          <div
            key={i}
            className="flex-1 max-w-[2.5px] h-full flex flex-col items-center justify-center relative"
          >
            <span
              style={{ height: `${Math.max(14, Math.round(amp * 96))}%` }}
              className={`w-full rounded-full transition-[height] duration-75 ${barColorClass}`}
            />
            {isPeak && !layer.muted && (
              <span
                className={`absolute top-0 w-1 h-1 rounded-full ${
                  isEngineOrSecondary ? 'bg-amber-200' : 'bg-cyan-200'
                } opacity-90`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
});

const VideoClipWaveformStrip: React.FC<{
  clip: StudioClip;
  widthPx: number;
  isSelected: boolean;
  isMuted: boolean;
  isEngineBoost: boolean;
}> = memo(({ clip, widthPx, isSelected, isMuted, isEngineBoost }) => {
  const [realPeaks, setRealPeaks] = useState<number[] | null>(null);

  useEffect(() => {
    let active = true;
    if (clip.mediaType !== 'video' || !clip.url) {
      setRealPeaks(null);
      return;
    }
    decodeAudioWaveformPeaks(clip.url, 140).then((peaks) => {
      if (active && peaks) setRealPeaks(peaks);
    });
    return () => {
      active = false;
    };
  }, [clip.url, clip.mediaType]);

  const bars = useMemo(() => {
    if (clip.mediaType === 'image') return [];
    const base =
      realPeaks ||
      generateSyntheticWaveformPeaks(
        `v1-${clip.id}-${clip.title}`,
        isEngineBoost ? 'mercedes' : undefined,
        isEngineBoost ? 'sfx' : 'music',
        140
      );
    const barCount = Math.max(14, Math.min(120, Math.floor(widthPx / 3.2)));
    return sliceWaveformForLayer(
      base,
      clip.durationSec,
      clip.trimStartSec,
      clip.trimEndSec,
      barCount
    );
  }, [
    clip.mediaType,
    clip.id,
    clip.title,
    clip.durationSec,
    clip.trimStartSec,
    clip.trimEndSec,
    realPeaks,
    widthPx,
    isEngineBoost,
  ]);

  if (clip.mediaType === 'image' || bars.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className={`absolute inset-x-1 bottom-0 ${
        isSelected ? 'h-7 bg-black/45 border-t border-cyan-400/25' : 'h-5 bg-black/30'
      } flex items-end justify-between gap-[1px] px-1 pb-0.5 pointer-events-none transition-all`}
    >
      {bars.map((amp, i) => {
        const isPeak = amp >= 0.72;
        const barColor = isMuted
          ? 'bg-neutral-500/35'
          : isPeak
          ? isEngineBoost
            ? 'bg-amber-300 shadow-[0_0_4px_rgba(252,211,77,0.8)]'
            : 'bg-cyan-300 shadow-[0_0_4px_rgba(103,232,249,0.85)]'
          : isSelected
          ? 'bg-cyan-400/75'
          : 'bg-emerald-300/55';
        return (
          <span
            key={i}
            style={{ height: `${Math.max(15, Math.round(amp * 92))}%` }}
            className={`flex-1 max-w-[2.5px] rounded-t-full ${barColor}`}
          />
        );
      })}
    </div>
  );
});

const MultiTrackTimelineBase: React.FC<MultiTrackTimelineProps> = ({
  clipSegments,
  totalDuration,
  playheadSec,
  selectedClipId,
  selectedAudioLayerId,
  activeTrackType,
  pipOverlay,
  textOverlays,
  autoCaptions,
  beats,
  musicTitle,
  audioEngineering,
  isRecordingVoiceover,
  liveWaveformLevels,
  isVideoTrackLocked = false,
  isAudioTrackLocked = false,
  isCollapsed = false,
  onToggleCollapse,
  onToggleVideoTrackLock,
  onToggleAudioTrackLock,
  onTrackLockFeedback,
  onScrubPlayhead,
  onSelectClip,
  onSelectTrack,
  onTrimClip,
  onSplitAtPlayhead,
  onDeleteClipById,
  onReplaceClipById,
  onReorderClip,
  onMoveClipToIndex,
  onRotateClipById,
  onFlipClipById,
  onRequestInsertClip,
  onOpenTransitionEdit,
  onToggleKeyframeAtPlayhead,
  onOpenKeyframeEditor,
  onSelectAudioLayer,
  onOpenAudioLayerSettings,
  onReplaceAudioLayer,
  onSplitAudioLayerAtPlayhead,
  onUpdateAudioLayer,
  onDeleteAudioLayer,
  onOpenPipTab,
  onOpenTextTab,
  onOpenCaptionsTab,
  onDeleteCaption,
  onOpenAudioTab,
  onClearSelection,
}) => {
  const dividerDragStartYRef = useRef<number | null>(null);
  const [pxPerSec, setPxPerSec] = useState<number>(52);
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [snapGuideSec, setSnapGuideSec] = useState<number | null>(null);
  const [isDraggingTimeline, setIsDraggingTimeline] = useState<boolean>(false);
  const [trimFeedback, setTrimFeedback] = useState<ActiveTrimFeedback | null>(null);
  const [audioFeedback, setAudioFeedback] = useState<{
    label: string;
    anchorPx: number;
    snapped: boolean;
    collision?: boolean;
  } | null>(null);
  const [showSecondAudioLane, setShowSecondAudioLane] = useState<boolean>(false);
  const [quickMenuClipId, setQuickMenuClipId] = useState<string | null>(null);
  const [quickMenuAudioId, setQuickMenuAudioId] = useState<string | null>(null);
  const [draggingClipState, setDraggingClipState] = useState<{
    clipId: string;
    origIndex: number;
    targetIndex: number;
    deltaX: number;
  } | null>(null);
  const tracksAreaRef = useRef<HTMLDivElement>(null);
  const isScrubbingRef = useRef(false);
  const wasDraggingRecentlyRef = useRef<number>(0);
  const [activeDraggingAudioId, setActiveDraggingAudioId] = useState<string | null>(null);
  const clipReorderDragRef = useRef<{
    clipId: string;
    origIndex: number;
    startX: number;
    startY: number;
    isDragging: boolean;
  } | null>(null);

  const trimDragRef = useRef<{
    clip: StudioClip;
    segStartAt: number;
    edge: 'left' | 'right';
    startX: number;
    origTrimStart: number;
    origTrimEnd: number;
  } | null>(null);

  const audioDragRef = useRef<{
    layer: AudioLayerTrack;
    mode: 'move' | 'trim_left' | 'trim_right' | 'fade_in' | 'fade_out';
    startX: number;
    startY: number;
    pointerId: number;
    origStartSec: number;
    origTrimStart: number;
    origTrimEnd: number;
    origFadeIn: number;
    origFadeOut: number;
    activated: boolean;
    hasMoved: boolean;
    notifiedLock: boolean;
  } | null>(null);
  const lastAudioTapRef = useRef<{
    layerId: string;
    time: number;
    x: number;
    y: number;
  } | null>(null);

  const audioLayers = useMemo(
    () => audioEngineering.audioLayers || [],
    [audioEngineering.audioLayers]
  );

  // Organize audio layers into distinct horizontal lanes (supports multi-track A1 / A2 / A3...)
  const audioLaneIndices = useMemo(() => {
    const maxExistingLane = audioLayers.reduce((m, l) => Math.max(m, l.lane || 0), 0);
    const laneCount = Math.max(showSecondAudioLane ? 2 : 1, maxExistingLane + 1);
    return Array.from({ length: laneCount }, (_, i) => i);
  }, [audioLayers, showSecondAudioLane]);

  const maxAudioEnd = useMemo(
    () =>
      audioLayers.reduce(
        (m, l) => Math.max(m, l.startSec + Math.max(0.5, l.trimEndSec - l.trimStartSec)),
        0
      ),
    [audioLayers]
  );

  const effectiveTimelineSec = Math.max(totalDuration, maxAudioEnd);
  const timelineWidthPx = Math.max(300, Math.ceil(effectiveTimelineSec * pxPerSec) + 96);
  const tickStepSec = pxPerSec >= 72 ? 1 : pxPerSec >= 38 ? 2 : 5;

  const ticks = useMemo(() => {
    const arr: number[] = [];
    const maxSec = Math.ceil(effectiveTimelineSec + 1);
    for (let s = 0; s <= maxSec; s += tickStepSec) arr.push(s);
    return arr;
  }, [effectiveTimelineSec, tickStepSec]);

  const clientXToTimelineSec = (clientX: number) => {
    if (!tracksAreaRef.current) return playheadSec;
    const rect = tracksAreaRef.current.getBoundingClientRect();
    const xInside = Math.max(0, Math.min(rect.width, clientX - rect.left));
    return Math.max(0, Math.min(effectiveTimelineSec, Number((xInside / pxPerSec).toFixed(2))));
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (trimDragRef.current || audioDragRef.current) return;
    isScrubbingRef.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    onScrubPlayhead(clientXToTimelineSec(e.clientX));
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    onScrubPlayhead(clientXToTimelineSec(e.clientX));
  };

  const handleRulerPointerUp = () => {
    isScrubbingRef.current = false;
  };

  const SNAP_THRESHOLD_PX = 10;

  // Collect magnetic snap points (0s, playhead, beats, PiP, clip seams, and audio edges)
  const collectSnapTargets = (opts?: {
    excludeAudioId?: string;
    excludeClipLeftId?: string;
    excludeClipRightId?: string;
  }): number[] => {
    const targets = new Set<number>([0, Number(playheadSec.toFixed(2))]);
    for (const b of beats) targets.add(Number(b.toFixed(2)));
    if (pipOverlay) {
      if (typeof pipOverlay.startSec === 'number') {
        targets.add(Number(pipOverlay.startSec.toFixed(2)));
      }
      if (typeof pipOverlay.endSec === 'number') {
        targets.add(Number(pipOverlay.endSec.toFixed(2)));
      }
    }
    for (const seg of clipSegments) {
      if (seg.clip.id !== opts?.excludeClipLeftId) {
        targets.add(Number(seg.startAt.toFixed(2)));
      }
      if (seg.clip.id !== opts?.excludeClipRightId) {
        targets.add(Number(seg.endAt.toFixed(2)));
      }
    }
    for (const l of audioLayers) {
      if (l.id === opts?.excludeAudioId) continue;
      const len = Math.max(0.5, l.trimEndSec - l.trimStartSec);
      targets.add(Number(l.startSec.toFixed(2)));
      targets.add(Number((l.startSec + len).toFixed(2)));
    }
    return Array.from(targets);
  };

  const snapScalarToTargets = (
    rawSec: number,
    targets: number[]
  ): { sec: number; snapped: boolean; guideSec: number | null; pxDist: number } => {
    if (!snapEnabled) {
      return { sec: rawSec, snapped: false, guideSec: null, pxDist: Infinity };
    }
    let bestTarget: number | null = null;
    let bestPxDist = SNAP_THRESHOLD_PX;
    for (const t of targets) {
      const pxDist = Math.abs(rawSec - t) * pxPerSec;
      if (pxDist < bestPxDist) {
        bestPxDist = pxDist;
        bestTarget = t;
      }
    }
    if (bestTarget !== null) {
      return {
        sec: Number(bestTarget.toFixed(2)),
        snapped: true,
        guideSec: bestTarget,
        pxDist: bestPxDist,
      };
    }
    return { sec: rawSec, snapped: false, guideSec: null, pxDist: Infinity };
  };

  // --- Video Clip Trim Drag ---
  const startEdgeTrim = (e: React.PointerEvent, seg: ClipSegment, edge: 'left' | 'right') => {
    e.stopPropagation();
    if (isVideoTrackLocked) {
      onTrackLockFeedback?.('مسار الفيديو مقفل 🔒 — افتح القفل لتعديل المدة');
      return;
    }
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
    setIsDraggingTimeline(true);
    // Strict separation: trimming a video clip selects it without jumping the playhead
    onSelectClip(seg.clip.id);
    trimDragRef.current = {
      clip: seg.clip,
      segStartAt: seg.startAt,
      edge,
      startX: e.clientX,
      origTrimStart: seg.clip.trimStartSec,
      origTrimEnd: seg.clip.trimEndSec,
    };
    const anchorPx =
      edge === 'left' ? seg.startAt * pxPerSec : (seg.startAt + seg.length) * pxPerSec;
    setTrimFeedback({
      clipId: seg.clip.id,
      edge,
      anchorPx,
      trimStart: seg.clip.trimStartSec,
      trimEnd: seg.clip.trimEndSec,
      lengthSec: Number((seg.clip.trimEndSec - seg.clip.trimStartSec).toFixed(1)),
    });
  };

  const moveEdgeTrim = (e: React.PointerEvent) => {
    const td = trimDragRef.current;
    if (!td) return;
    e.stopPropagation();
    const deltaSec = (e.clientX - td.startX) / pxPerSec;
    const maxCap = td.clip.mediaType === 'image' ? 15 : td.clip.durationSec;

    if (td.edge === 'left') {
      const rawStart = Math.max(0, Math.min(td.origTrimEnd - 0.5, td.origTrimStart + deltaSec));
      const rawGlobalEdge = td.segStartAt + (rawStart - td.origTrimStart);
      const snapRes = snapScalarToTargets(
        rawGlobalEdge,
        collectSnapTargets({ excludeClipLeftId: td.clip.id })
      );
      const snappedStart = snapRes.snapped
        ? Math.max(
            0,
            Math.min(
              td.origTrimEnd - 0.5,
              Number((td.origTrimStart + (snapRes.sec - td.segStartAt)).toFixed(1))
            )
          )
        : Number(rawStart.toFixed(1));
      setSnapGuideSec(snapRes.guideSec);
      onTrimClip(td.clip.id, snappedStart, td.origTrimEnd);
      setTrimFeedback({
        clipId: td.clip.id,
        edge: 'left',
        anchorPx: td.segStartAt * pxPerSec,
        trimStart: snappedStart,
        trimEnd: td.origTrimEnd,
        lengthSec: Number((td.origTrimEnd - snappedStart).toFixed(1)),
      });
    } else {
      const rawEnd = Math.min(maxCap, Math.max(td.origTrimStart + 0.5, td.origTrimEnd + deltaSec));
      const rawGlobalEnd = td.segStartAt + (rawEnd - td.origTrimStart);
      const snapRes = snapScalarToTargets(
        rawGlobalEnd,
        collectSnapTargets({ excludeClipRightId: td.clip.id })
      );
      const snappedEnd = snapRes.snapped
        ? Math.min(
            maxCap,
            Math.max(
              td.origTrimStart + 0.5,
              Number((td.origTrimStart + (snapRes.sec - td.segStartAt)).toFixed(1))
            )
          )
        : Number(rawEnd.toFixed(1));
      setSnapGuideSec(snapRes.guideSec);
      const lengthSec = Number((snappedEnd - td.origTrimStart).toFixed(1));
      onTrimClip(td.clip.id, td.origTrimStart, snappedEnd);
      setTrimFeedback({
        clipId: td.clip.id,
        edge: 'right',
        anchorPx: (td.segStartAt + lengthSec) * pxPerSec,
        trimStart: td.origTrimStart,
        trimEnd: snappedEnd,
        lengthSec,
      });
    }
  };

  const endEdgeTrim = (e?: React.PointerEvent) => {
    e?.stopPropagation();
    if (trimDragRef.current) wasDraggingRecentlyRef.current = Date.now();
    trimDragRef.current = null;
    setTrimFeedback(null);
    setSnapGuideSec(null);
    setIsDraggingTimeline(false);
  };

  // --- Video Clip Pointer Drag-and-Drop Reordering (X-axis locked + <10px magnetic snapping) ---
  const startClipReorderDrag = (e: React.PointerEvent<HTMLDivElement>, seg: ClipSegment, idx: number) => {
    e.stopPropagation();
    if (trimDragRef.current || audioDragRef.current) return;
    if (isVideoTrackLocked) return;
    if (clipSegments.length < 2 || !onMoveClipToIndex) return;
    clipReorderDragRef.current = {
      clipId: seg.clip.id,
      origIndex: idx,
      startX: e.clientX,
      startY: e.clientY,
      isDragging: false,
    };
  };

  const moveClipReorderDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = clipReorderDragRef.current;
    if (!drag || !tracksAreaRef.current) return;
    e.stopPropagation();
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.isDragging) {
      // Strictly require horizontal X-axis intent before activating reorder drag
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 0.75) return;
      drag.isDragging = true;
      setIsDraggingTimeline(true);
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }

    const draggedSeg = clipSegments[drag.origIndex];
    let snappedDeltaX = dx;
    let activeGuide: number | null = null;

    if (draggedSeg && snapEnabled) {
      const deltaSec = dx / pxPerSec;
      const targets = collectSnapTargets({
        excludeClipLeftId: draggedSeg.clip.id,
        excludeClipRightId: draggedSeg.clip.id,
      });
      const leftSnap = snapScalarToTargets(Math.max(0, draggedSeg.startAt + deltaSec), targets);
      const rightSnap = snapScalarToTargets(Math.max(0, draggedSeg.endAt + deltaSec), targets);

      if (leftSnap.snapped && (!rightSnap.snapped || leftSnap.pxDist <= rightSnap.pxDist)) {
        snappedDeltaX = (leftSnap.sec - draggedSeg.startAt) * pxPerSec;
        activeGuide = leftSnap.guideSec;
      } else if (rightSnap.snapped) {
        snappedDeltaX = (rightSnap.sec - draggedSeg.endAt) * pxPerSec;
        activeGuide = rightSnap.guideSec;
      }
    }
    setSnapGuideSec(activeGuide);

    const rect = tracksAreaRef.current.getBoundingClientRect();
    const effectiveClientX = drag.startX + snappedDeltaX;
    const pointerSec = Math.max(0, (effectiveClientX - rect.left) / pxPerSec);
    let targetIdx = clipSegments.length - 1;
    for (let i = 0; i < clipSegments.length; i++) {
      const mid = clipSegments[i].startAt + clipSegments[i].length / 2;
      if (pointerSec < mid) {
        targetIdx = i;
        break;
      }
    }
    setDraggingClipState({
      clipId: drag.clipId,
      origIndex: drag.origIndex,
      targetIndex: targetIdx,
      deltaX: snappedDeltaX,
    });
  };

  const endClipReorderDrag = (e?: React.PointerEvent) => {
    e?.stopPropagation();
    const drag = clipReorderDragRef.current;
    if (drag && drag.isDragging) {
      wasDraggingRecentlyRef.current = Date.now();
      if (draggingClipState && onMoveClipToIndex && draggingClipState.targetIndex !== drag.origIndex) {
        onMoveClipToIndex(drag.clipId, draggingClipState.targetIndex);
      }
    }
    clipReorderDragRef.current = null;
    setDraggingClipState(null);
    setSnapGuideSec(null);
    setIsDraggingTimeline(false);
  };

  const AUDIO_DRAG_THRESHOLD_PX = 6;
  const AUDIO_DOUBLE_TAP_MS = 320;
  const AUDIO_DOUBLE_TAP_DIST_PX = 24;

  // --- Audio Layer Drag (Touch-Isolated Free Reposition + Fade Handles + 6px Drag Threshold + Quick Popover) ---
  const startAudioDrag = (
    e: React.PointerEvent,
    layer: AudioLayerTrack,
    mode: 'move' | 'trim_left' | 'trim_right' | 'fade_in' | 'fade_out'
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    onSelectTrack('audio');
    onSelectAudioLayer?.(layer.id);

    const isHandle = mode !== 'move';
    if (isAudioTrackLocked && isHandle) {
      onTrackLockFeedback?.('مسار الصوت مقفل 🔒 — افتح القفل لتحريك أو قص الصوت');
      return;
    }

    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }

    if (isHandle) {
      lastAudioTapRef.current = null;
      setIsDraggingTimeline(true);
    }

    audioDragRef.current = {
      layer,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      pointerId: e.pointerId,
      origStartSec: layer.startSec,
      origTrimStart: layer.trimStartSec,
      origTrimEnd: layer.trimEndSec,
      origFadeIn: layer.fadeInSec || 0,
      origFadeOut: layer.fadeOutSec || 0,
      activated: isHandle,
      hasMoved: isHandle,
      notifiedLock: false,
    };
  };

  const moveAudioDrag = (e: React.PointerEvent) => {
    const ad = audioDragRef.current;
    if (!ad || !onUpdateAudioLayer) return;
    e.stopPropagation();

    const deltaPx = e.clientX - ad.startX;
    const deltaYPx = e.clientY - ad.startY;

    if (!ad.activated) {
      // Strictly lock to horizontal X-axis motion inside the track
      if (Math.abs(deltaPx) < AUDIO_DRAG_THRESHOLD_PX || Math.abs(deltaPx) < Math.abs(deltaYPx) * 0.75) {
        return;
      }
      ad.hasMoved = true;
      lastAudioTapRef.current = null;
      if (isAudioTrackLocked) {
        if (!ad.notifiedLock) {
          ad.notifiedLock = true;
          onTrackLockFeedback?.('مسار الصوت مقفل 🔒 — افتح القفل لتحريك أو قص الصوت');
        }
        return;
      }
      ad.activated = true;
      setActiveDraggingAudioId(ad.layer.id);
      setIsDraggingTimeline(true);
    }

    if (isAudioTrackLocked) return;

    const deltaSec = deltaPx / pxPerSec;
    const targets = collectSnapTargets({ excludeAudioId: ad.layer.id });
    const clipSpan = Math.max(0.5, ad.origTrimEnd - ad.origTrimStart);

    // Same-lane collision boundaries so audio clips never overlap on the same lane
    const laneSiblings = audioLayers
      .filter((l) => l.id !== ad.layer.id && (l.lane || 0) === (ad.layer.lane || 0))
      .map((l) => ({
        start: l.startSec,
        end: l.startSec + Math.max(0.5, l.trimEndSec - l.trimStartSec),
      }))
      .sort((a, b) => a.start - b.start);

    const hasLaneCollision = (candStart: number, candLen: number) =>
      laneSiblings.some(
        (sib) => candStart < sib.end - 0.02 && candStart + candLen > sib.start + 0.02
      );

    const origEnd = ad.origStartSec + clipSpan;
    let gapLeft = 0;
    let gapRight = Infinity;
    for (const sib of laneSiblings) {
      if (sib.end <= ad.origStartSec + 0.08) {
        gapLeft = Math.max(gapLeft, Math.min(ad.origStartSec, sib.end));
      } else if (sib.start >= origEnd - 0.08) {
        gapRight = Math.min(gapRight, Math.max(origEnd, sib.start));
        break;
      }
    }

    if (ad.mode === 'move') {
      const safeGapLeft = Number(gapLeft.toFixed(1));
      const maxAllowedStart =
        gapRight === Infinity
          ? Infinity
          : Math.max(safeGapLeft, Number((gapRight - clipSpan).toFixed(1)));
      const clampedRawStart = Math.max(
        safeGapLeft,
        Math.min(maxAllowedStart, ad.origStartSec + deltaSec)
      );
      const startSnap = snapScalarToTargets(clampedRawStart, targets);
      const endSnap = snapScalarToTargets(clampedRawStart + clipSpan, targets);

      let nextStartSec = Number(clampedRawStart.toFixed(1));
      let guide: number | null = null;
      let snapped = false;

      if (startSnap.snapped && (!endSnap.snapped || startSnap.pxDist <= endSnap.pxDist)) {
        const cand = Number(startSnap.sec.toFixed(1));
        if (cand >= safeGapLeft && cand <= maxAllowedStart && !hasLaneCollision(cand, clipSpan)) {
          nextStartSec = cand;
          guide = startSnap.guideSec;
          snapped = true;
        }
      } else if (endSnap.snapped) {
        const cand = Number((endSnap.sec - clipSpan).toFixed(1));
        if (cand >= safeGapLeft && cand <= maxAllowedStart && !hasLaneCollision(cand, clipSpan)) {
          nextStartSec = cand;
          guide = endSnap.guideSec;
          snapped = true;
        }
      }

      if (hasLaneCollision(nextStartSec, clipSpan)) {
        nextStartSec = Number(
          Math.max(safeGapLeft, Math.min(maxAllowedStart, ad.layer.startSec)).toFixed(1)
        );
      }

      const rawWanted = ad.origStartSec + deltaSec;
      const hitLeftWall = safeGapLeft > 0 && rawWanted < safeGapLeft - 0.04;
      const hitRightWall = gapRight < Infinity && rawWanted > maxAllowedStart + 0.04;
      const collision = hitLeftWall || hitRightWall;

      setSnapGuideSec(guide);
      setAudioFeedback({
        label: collision
          ? `🚧 حافة المقطع المجاور · ${nextStartSec.toFixed(1)}ث`
          : `A${(ad.layer.lane || 0) + 1} · ${nextStartSec.toFixed(1)}ث (${clipSpan.toFixed(1)}ث)`,
        anchorPx: nextStartSec * pxPerSec,
        snapped,
        collision,
      });
      onUpdateAudioLayer(ad.layer.id, { startSec: nextStartSec });
    } else if (ad.mode === 'trim_left') {
      const maxTrimShiftLeft = ad.origStartSec - gapLeft;
      const minAllowedTrimStart = Math.max(0, ad.origTrimStart - maxTrimShiftLeft);
      const rawTrimStartExact = Math.max(
        minAllowedTrimStart,
        Math.min(ad.origTrimEnd - 0.5, ad.origTrimStart + deltaSec)
      );
      const rawStartExact = Math.max(gapLeft, ad.origStartSec + (rawTrimStartExact - ad.origTrimStart));
      const snapRes = snapScalarToTargets(rawStartExact, targets);

      let nextTrimStart = Number(rawTrimStartExact.toFixed(1));
      let nextStartSec = Number(rawStartExact.toFixed(1));
      if (snapRes.snapped && snapRes.sec >= gapLeft) {
        const candidateTrim = Number((ad.origTrimStart + (snapRes.sec - ad.origStartSec)).toFixed(1));
        if (candidateTrim >= minAllowedTrimStart && candidateTrim <= ad.origTrimEnd - 0.5) {
          nextTrimStart = candidateTrim;
          nextStartSec = Math.max(gapLeft, Number(snapRes.sec.toFixed(1)));
        }
      }
      const collision = gapLeft > 0 && ad.origStartSec + deltaSec < gapLeft - 0.05;
      setSnapGuideSec(snapRes.guideSec);
      const newLen = Math.max(0.5, Number((ad.origTrimEnd - nextTrimStart).toFixed(1)));
      setAudioFeedback({
        label: collision
          ? `🚧 حد المقطع المجاور · ${newLen.toFixed(1)}ث`
          : `بداية ${nextStartSec.toFixed(1)}ث · ${newLen.toFixed(1)}ث`,
        anchorPx: nextStartSec * pxPerSec,
        snapped: snapRes.snapped,
        collision,
      });
      onUpdateAudioLayer(ad.layer.id, {
        trimStartSec: nextTrimStart,
        startSec: nextStartSec,
      });
    } else if (ad.mode === 'fade_in') {
      const maxFade = Math.min(3, Number((clipSpan * 0.48).toFixed(1)));
      const nextFadeIn = Number(Math.max(0, Math.min(maxFade, ad.origFadeIn + deltaSec)).toFixed(1));
      setSnapGuideSec(null);
      setAudioFeedback({
        label: `دخول تدريجي: ${nextFadeIn.toFixed(1)}ث`,
        anchorPx: (ad.layer.startSec + nextFadeIn) * pxPerSec,
        snapped: false,
      });
      onUpdateAudioLayer(ad.layer.id, { fadeInSec: nextFadeIn });
    } else if (ad.mode === 'fade_out') {
      const maxFade = Math.min(3, Number((clipSpan * 0.48).toFixed(1)));
      // Dragging left increases fadeOutSec; dragging right decreases it
      const nextFadeOut = Number(Math.max(0, Math.min(maxFade, ad.origFadeOut - deltaSec)).toFixed(1));
      setSnapGuideSec(null);
      setAudioFeedback({
        label: `تلاشي خروج: ${nextFadeOut.toFixed(1)}ث`,
        anchorPx: (ad.layer.startSec + clipSpan - nextFadeOut) * pxPerSec,
        snapped: false,
      });
      onUpdateAudioLayer(ad.layer.id, { fadeOutSec: nextFadeOut });
    } else {
      const maxSpanByNeighbor =
        gapRight === Infinity ? Infinity : Math.max(0.5, gapRight - ad.origStartSec);
      const maxAllowedTrimEnd = Math.min(
        ad.layer.durationSec,
        ad.origTrimStart + maxSpanByNeighbor
      );
      const rawTrimEndExact = Math.min(
        maxAllowedTrimEnd,
        Math.max(ad.origTrimStart + 0.5, ad.origTrimEnd + deltaSec)
      );
      const rawEndGlobalExact = ad.origStartSec + (rawTrimEndExact - ad.origTrimStart);
      const snapRes = snapScalarToTargets(rawEndGlobalExact, targets);

      let nextTrimEnd = Number(rawTrimEndExact.toFixed(1));
      if (snapRes.snapped && snapRes.sec <= gapRight) {
        const candidateEnd = Number((ad.origTrimStart + (snapRes.sec - ad.origStartSec)).toFixed(1));
        if (candidateEnd >= ad.origTrimStart + 0.5 && candidateEnd <= maxAllowedTrimEnd) {
          nextTrimEnd = candidateEnd;
        }
      }
      const collision = gapRight < Infinity && ad.origStartSec + (ad.origTrimEnd - ad.origTrimStart) + deltaSec > gapRight + 0.05;
      setSnapGuideSec(snapRes.guideSec);
      const newLen = Math.max(0.5, Number((nextTrimEnd - ad.origTrimStart).toFixed(1)));
      setAudioFeedback({
        label: collision
          ? `🚧 حافة المقطع المجاور · ${newLen.toFixed(1)}ث`
          : `المدة ${newLen.toFixed(1)}ث`,
        anchorPx: (ad.origStartSec + newLen) * pxPerSec,
        snapped: snapRes.snapped,
        collision,
      });
      onUpdateAudioLayer(ad.layer.id, { trimEndSec: nextTrimEnd });
    }
  };

  const openAudioSettingsForLayer = (layerId: string) => {
    audioService.playClickSound();
    onSelectTrack('audio');
    onSelectAudioLayer?.(layerId);
    if (onOpenAudioLayerSettings) {
      onOpenAudioLayerSettings(layerId);
    } else {
      onOpenAudioTab();
    }
  };

  const endAudioDrag = (e?: React.PointerEvent) => {
    e?.stopPropagation();
    const ad = audioDragRef.current;
    if (e) {
      try {
        const el = e.currentTarget as HTMLElement;
        if (el.hasPointerCapture?.(e.pointerId)) {
          el.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }

    if (ad && e?.type === 'pointerup' && ad.mode === 'move' && !ad.hasMoved && !ad.activated) {
      const distFromStart = Math.hypot(e.clientX - ad.startX, e.clientY - ad.startY);
      if (distFromStart < AUDIO_DRAG_THRESHOLD_PX) {
        const now = Date.now();
        const prevTap = lastAudioTapRef.current;
        if (
          prevTap &&
          prevTap.layerId === ad.layer.id &&
          now - prevTap.time <= AUDIO_DOUBLE_TAP_MS &&
          Math.hypot(e.clientX - prevTap.x, e.clientY - prevTap.y) <= AUDIO_DOUBLE_TAP_DIST_PX
        ) {
          lastAudioTapRef.current = null;
          setQuickMenuAudioId(ad.layer.id);
          openAudioSettingsForLayer(ad.layer.id);
        } else {
          lastAudioTapRef.current = {
            layerId: ad.layer.id,
            time: now,
            x: e.clientX,
            y: e.clientY,
          };
          // Single stationary tap shows the lightweight Quick Audio Action Bar inside timeline (does NOT pop drawer)
          setQuickMenuClipId(null);
          setQuickMenuAudioId((cur) => (cur === ad.layer.id ? null : ad.layer.id));
        }
      } else {
        lastAudioTapRef.current = null;
      }
    } else if (ad?.hasMoved || e?.type === 'pointercancel') {
      lastAudioTapRef.current = null;
      if (ad?.activated) wasDraggingRecentlyRef.current = Date.now();
    }

    audioDragRef.current = null;
    setActiveDraggingAudioId(null);
    setSnapGuideSec(null);
    setAudioFeedback(null);
    setIsDraggingTimeline(false);
  };

  const canSplitVideo = clipSegments.some(
    (seg) => playheadSec > seg.startAt + 0.35 && playheadSec < seg.endAt - 0.35
  );
  const selectedAudioObj =
    audioLayers.find((l) => l.id === (quickMenuAudioId || selectedAudioLayerId)) || null;
  const audioLayerUnderPlayhead =
    (selectedAudioObj &&
    playheadSec > selectedAudioObj.startSec + 0.25 &&
    playheadSec <
      selectedAudioObj.startSec + Math.max(0.5, selectedAudioObj.trimEndSec - selectedAudioObj.trimStartSec) - 0.25
      ? selectedAudioObj
      : null) ||
    audioLayers.find((l) => {
      const len = Math.max(0.5, l.trimEndSec - l.trimStartSec);
      return playheadSec > l.startSec + 0.25 && playheadSec < l.startSec + len - 0.25;
    }) ||
    null;
  const canSplitAudio = Boolean(audioLayerUnderPlayhead && onSplitAudioLayerAtPlayhead);
  const shouldSplitAudioTarget =
    (activeTrackType === 'audio' && canSplitAudio) || (!canSplitVideo && canSplitAudio);
  const canSplit = shouldSplitAudioTarget
    ? !isAudioTrackLocked
    : canSplitVideo && !isVideoTrackLocked;

  const currentSegAtPlayhead =
    clipSegments.find((seg) => playheadSec >= seg.startAt && playheadSec <= seg.endAt) ||
    clipSegments[0] ||
    null;
  const hasKeyframeAtPlayhead = Boolean(
    currentSegAtPlayhead &&
      (currentSegAtPlayhead.clip.keyframes || []).some(
        (kf) => Math.abs(currentSegAtPlayhead.startAt + kf.timeSec - playheadSec) <= 0.25
      )
  );
  const voiceoverCount = (audioEngineering.voiceoverTracks || []).length;
  const activeQuickSegIndex = clipSegments.findIndex((s) => s.clip.id === quickMenuClipId);
  const activeQuickSeg = activeQuickSegIndex >= 0 ? clipSegments[activeQuickSegIndex] : null;
  const activeQuickAudioLayer = audioLayers.find((l) => l.id === quickMenuAudioId) || null;

  const handleClearTimelineEmptySpace = (e: React.MouseEvent<HTMLElement>) => {
    if (isDraggingTimeline || Date.now() - wasDraggingRecentlyRef.current < 160) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('.timeline-clip, button, input, [role="button"]')) return;
    setQuickMenuClipId(null);
    setQuickMenuAudioId(null);
    onClearSelection?.();
  };

  return (
    <div
      onClick={handleClearTimelineEmptySpace}
      className="timeline-container border-b border-neutral-800 bg-neutral-950 shrink-0 select-none"
    >
      {/* Timeline Header Controls */}
      <div className="px-3 py-1.5 bg-neutral-900/60 border-b border-neutral-800/80 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!canSplit}
            onClick={() => {
              audioService.playClickSound();
              if (shouldSplitAudioTarget && audioLayerUnderPlayhead && onSplitAudioLayerAtPlayhead) {
                onSplitAudioLayerAtPlayhead(audioLayerUnderPlayhead.id, false);
              } else {
                onSplitAtPlayhead();
              }
            }}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
              canSplit
                ? shouldSplitAudioTarget
                  ? 'bg-sky-500/25 border border-sky-400 text-sky-200 cursor-pointer'
                  : 'bg-cyan-500/20 border border-cyan-400 text-cyan-300 cursor-pointer'
                : 'bg-neutral-900 border border-neutral-800 text-neutral-500 cursor-not-allowed'
            }`}
            title={shouldSplitAudioTarget ? 'تقسيم المقطع الصوتي عند المؤشر' : 'تقسيم مقطع الفيديو عند المؤشر'}
          >
            <i className="fa-solid fa-scissors text-[10px]" />
            <span>{shouldSplitAudioTarget ? 'تقسيم الصوت' : 'تقسيم'}</span>
          </button>

          {onToggleKeyframeAtPlayhead && (
            <button
              type="button"
              disabled={clipSegments.length === 0 || isVideoTrackLocked}
              onClick={() => {
                audioService.playClickSound();
                onToggleKeyframeAtPlayhead();
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-35 ${
                hasKeyframeAtPlayhead
                  ? 'bg-amber-400 text-black border border-amber-300 font-black'
                  : 'bg-amber-500/15 border border-amber-400/50 text-amber-300 hover:bg-amber-500/25'
              }`}
              title={
                hasKeyframeAtPlayhead
                  ? 'إزالة نقطة التحريك (Keyframe) عند المؤشر'
                  : 'إضافة نقطة التحريك (Keyframe) عند المؤشر'
              }
            >
              <span className="text-[10px]">◆</span>
              <span>{hasKeyframeAtPlayhead ? 'إزالة إطار' : '+ إطار حركة'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setShowSecondAudioLane(true);
              onSelectTrack('audio');
              onOpenAudioTab();
            }}
            className="px-2.5 py-1 rounded-lg bg-sky-950/70 border border-sky-500/40 text-sky-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            title="إضافة / دمج مسار صوتي مستقل (A1 / A2)"
          >
            <i className="fa-solid fa-plus text-[9px]" />
            <span>مسار صوتي</span>
          </button>

          {/* Magnetic Timeline Snapping Toggle */}
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setSnapEnabled((s) => !s);
            }}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              snapEnabled
                ? 'bg-amber-400/20 border-amber-400 text-amber-300 font-black'
                : 'bg-neutral-900 border-neutral-800 text-neutral-400'
            }`}
            title="المحاذاة المغناطيسية التلقائية للمقاطع"
          >
            <i className="fa-solid fa-magnet text-[10px]" />
            <span>محاذاة</span>
          </button>

          <span className="text-[11px] font-mono tabular-nums text-neutral-300 hidden sm:inline">
            {formatStudioTime(playheadSec)} / {formatStudioTime(effectiveTimelineSec)}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0" dir="ltr">
          {!isCollapsed && (
            <>
              <button
                type="button"
                onClick={() => setPxPerSec((p) => Math.max(12, p - 10))}
                className="w-7 h-7 rounded-lg bg-neutral-900 border border-neutral-800 text-neutral-300 text-xs flex items-center justify-center cursor-pointer"
                title="تصغير المخطط"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => setPxPerSec((p) => Math.min(120, p + 10))}
                className="w-7 h-7 rounded-lg bg-neutral-900 border border-neutral-800 text-neutral-300 text-xs flex items-center justify-center cursor-pointer"
                title="تكبير المخطط"
              >
                +
              </button>
            </>
          )}
          {onToggleCollapse && (
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                onToggleCollapse();
              }}
              dir="rtl"
              className={`h-7 px-2.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                isCollapsed
                  ? 'bg-cyan-500 text-black border-cyan-400 font-black'
                  : 'bg-neutral-900 border-neutral-800 hover:border-cyan-500/50 text-neutral-200'
              }`}
              title={isCollapsed ? 'إظهار مسارات المخطط الزمني' : 'تصغير المخطط الزمني لتوسيع مساحة الأدوات'}
            >
              <i className={`fa-solid ${isCollapsed ? 'fa-chevron-down' : 'fa-chevron-up'} text-[9px]`} />
              <span>{isCollapsed ? 'إظهار المخطط' : 'تصغير'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsed Mini Scrub Bar when Timeline is minimized */}
      {isCollapsed && (
        <div
          dir="rtl"
          className="px-3 py-2 bg-neutral-950/95 flex items-center gap-3 border-b border-neutral-900"
        >
          <span className="text-[10px] font-mono tabular-nums text-cyan-400 shrink-0">
            {formatStudioTime(playheadSec)}
          </span>
          <div
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
              onScrubPlayhead(Number((ratio * Math.max(0.5, effectiveTimelineSec)).toFixed(2)));
            }}
            dir="ltr"
            className="flex-1 h-6 flex items-center cursor-pointer group"
            title="اضغط للتمرير السريع في الفيديو"
          >
            <div className="w-full h-1.5 rounded-full bg-neutral-800 relative overflow-hidden">
              <div
                style={{
                  width: `${
                    effectiveTimelineSec > 0
                      ? Math.min(100, Math.max(0, (playheadSec / effectiveTimelineSec) * 100))
                      : 0
                  }%`,
                }}
                className="h-full bg-gradient-to-r from-cyan-500 to-sky-400 rounded-full"
              />
            </div>
          </div>
          <span className="text-[10px] font-mono tabular-nums text-neutral-400 shrink-0">
            {formatStudioTime(totalDuration)}
          </span>
        </div>
      )}

      {/* Quick Clip Action Popover Bar (Opens right inside timeline when clicking any clip) */}
      {!isCollapsed && activeQuickSeg && (
        <div
          dir="rtl"
          className="px-3 py-1.5 bg-neutral-900/95 border-b border-cyan-500/40 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar animate-in fade-in"
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] font-black text-cyan-300 truncate max-w-[95px]">
              {activeQuickSeg.clip.title}
            </span>

            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                onSplitAtPlayhead();
              }}
              className="px-2 py-1 rounded-lg bg-neutral-950 border border-neutral-700 hover:border-cyan-400 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <i className="fa-solid fa-scissors text-cyan-400 text-[9px]" />
              <span>تقسيم</span>
            </button>

            <button
              type="button"
              disabled={activeQuickSegIndex <= 0}
              onClick={() => onReorderClip(activeQuickSeg.clip.id, -1)}
              className="px-2 py-1 rounded-lg bg-neutral-950 border border-neutral-700 disabled:opacity-35 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="تحريك المقطع للأمام"
            >
              <i className="fa-solid fa-arrow-right text-[9px] text-amber-400" />
              <span>تقديم</span>
            </button>

            <button
              type="button"
              disabled={activeQuickSegIndex >= clipSegments.length - 1}
              onClick={() => onReorderClip(activeQuickSeg.clip.id, 1)}
              className="px-2 py-1 rounded-lg bg-neutral-950 border border-neutral-700 disabled:opacity-35 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="تحريك المقطع للخلف"
            >
              <span>تأخير</span>
              <i className="fa-solid fa-arrow-left text-[9px] text-amber-400" />
            </button>

            <button
              type="button"
              onClick={() => onRotateClipById(activeQuickSeg.clip.id)}
              className="px-2 py-1 rounded-lg bg-neutral-950 border border-neutral-700 hover:border-cyan-400 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="تدوير 90 درجة"
            >
              <i className="fa-solid fa-rotate-right text-cyan-400 text-[9px]" />
              <span>تدوير</span>
            </button>

            <button
              type="button"
              onClick={() => onFlipClipById(activeQuickSeg.clip.id)}
              className="px-2 py-1 rounded-lg bg-neutral-950 border border-neutral-700 hover:border-cyan-400 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="عكس أفقي"
            >
              <i className="fa-solid fa-left-right text-emerald-400 text-[9px]" />
              <span>عكس</span>
            </button>

            {onOpenKeyframeEditor && (
              <button
                type="button"
                onClick={() => onOpenKeyframeEditor(activeQuickSeg.clip.id)}
                className="px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/60 text-amber-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="تحرير نقاط التحريك عبر الزمن"
              >
                <span>◆</span>
                <span>تحريك Keyframe</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onReplaceClipById(activeQuickSeg.clip.id)}
              className="px-2 py-1 rounded-lg bg-neutral-950 border border-cyan-500/50 text-cyan-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <i className="fa-solid fa-arrows-rotate text-[9px]" />
              <span>استبدال</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setQuickMenuClipId(null);
                onDeleteClipById(activeQuickSeg.clip.id);
              }}
              className="px-2 py-1 rounded-lg bg-rose-950/70 border border-rose-500/50 text-rose-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <i className="fa-solid fa-trash text-[9px]" />
              <span>حذف</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setQuickMenuClipId(null)}
            className="w-6 h-6 rounded-md bg-neutral-800 text-neutral-300 text-[10px] flex items-center justify-center cursor-pointer shrink-0"
            title="إغلاق القائمة"
          >
            ✕
          </button>
        </div>
      )}

      {/* Quick Audio Layer Action Bar (Concise & Direct on Single Tap) */}
      {!isCollapsed && activeQuickAudioLayer && (
        <div
          dir="rtl"
          className="px-3 py-1.5 bg-sky-950/90 border-b border-sky-400/45 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar"
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`px-1.5 py-0.5 rounded text-black text-[9px] font-black ${
                (activeQuickAudioLayer.lane || 0) >= 1 ? 'bg-amber-400' : 'bg-sky-400'
              }`}
            >
              A{(activeQuickAudioLayer.lane || 0) + 1}
            </span>
            <span className="text-[11px] font-black text-sky-200 truncate max-w-[90px]">
              {activeQuickAudioLayer.title}
            </span>

            {onSplitAudioLayerAtPlayhead && (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  const len = Math.max(0.5, activeQuickAudioLayer.trimEndSec - activeQuickAudioLayer.trimStartSec);
                  const canSplitHere =
                    playheadSec > activeQuickAudioLayer.startSec + 0.25 &&
                    playheadSec < activeQuickAudioLayer.startSec + len - 0.25;
                  onSplitAudioLayerAtPlayhead(activeQuickAudioLayer.id, !canSplitHere);
                }}
                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-neutral-950 border border-cyan-400/60 hover:border-cyan-300 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="تقسيم المقطع الصوتي عند المؤشر أو من المنتصف"
              >
                <i className="fa-solid fa-scissors text-cyan-400 text-[9px]" />
                <span>تقسيم</span>
              </button>
            )}

            {onDeleteAudioLayer && !isAudioTrackLocked && (
              <button
                type="button"
                onClick={() => {
                  setQuickMenuAudioId(null);
                  onDeleteAudioLayer(activeQuickAudioLayer.id);
                }}
                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-rose-600/90 hover:bg-rose-500 border border-rose-400/70 text-white text-[10px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="حذف هذا الجزء الصوتي فوراً"
              >
                <i className="fa-solid fa-trash text-[9px]" />
                <span>حذف الجزء</span>
              </button>
            )}

            {onUpdateAudioLayer && !isAudioTrackLocked && (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  const targetLane = (activeQuickAudioLayer.lane || 0) === 0 ? 1 : 0;
                  if (targetLane === 1) setShowSecondAudioLane(true);
                  const len = Math.max(0.5, activeQuickAudioLayer.trimEndSec - activeQuickAudioLayer.trimStartSec);
                  const targetSiblings = audioLayers.filter(
                    (l) => l.id !== activeQuickAudioLayer.id && (l.lane || 0) === targetLane
                  );
                  const collides = targetSiblings.some((s) => {
                    const sEnd = s.startSec + Math.max(0.5, s.trimEndSec - s.trimStartSec);
                    return !(
                      activeQuickAudioLayer.startSec + len <= s.startSec + 0.05 ||
                      activeQuickAudioLayer.startSec >= sEnd - 0.05
                    );
                  });
                  const safeStart = collides
                    ? Number(
                        targetSiblings
                          .reduce(
                            (maxE, s) =>
                              Math.max(maxE, s.startSec + Math.max(0.5, s.trimEndSec - s.trimStartSec)),
                            0
                          )
                          .toFixed(1)
                      )
                    : activeQuickAudioLayer.startSec;
                  onUpdateAudioLayer(activeQuickAudioLayer.id, {
                    lane: targetLane,
                    startSec: safeStart,
                  });
                }}
                className="min-h-[30px] px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="نقل بين مسار الموسيقى A1 ومسار صوت المحرك A2"
              >
                <i className="fa-solid fa-right-left text-[9px]" />
                <span>{(activeQuickAudioLayer.lane || 0) === 0 ? 'نقل لـ A2' : 'نقل لـ A1'}</span>
              </button>
            )}

            {onReplaceAudioLayer && (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  onReplaceAudioLayer(activeQuickAudioLayer.id);
                }}
                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black text-[10px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <i className="fa-solid fa-arrows-rotate text-[9px]" />
                <span>استبدال</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openAudioSettingsForLayer(activeQuickAudioLayer.id)}
              className="min-h-[30px] px-2 py-1 rounded-lg bg-neutral-950 border border-emerald-400/50 hover:border-emerald-300 text-emerald-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <i className="fa-solid fa-volume-high text-[9px]" />
              <span>الصوت</span>
            </button>

            {onUpdateAudioLayer && !isAudioTrackLocked && (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  onUpdateAudioLayer(activeQuickAudioLayer.id, { muted: !activeQuickAudioLayer.muted });
                }}
                className={`min-h-[30px] px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                  activeQuickAudioLayer.muted
                    ? 'bg-rose-500 text-white border-rose-400'
                    : 'bg-neutral-950 border-neutral-700 text-neutral-200'
                }`}
              >
                {activeQuickAudioLayer.muted ? 'تشغيل' : 'كتم'}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setQuickMenuAudioId(null)}
            className="w-6 h-6 rounded-md bg-neutral-800 text-neutral-300 text-[10px] flex items-center justify-center cursor-pointer shrink-0"
            title="إغلاق القائمة"
          >
            ✕
          </button>
        </div>
      )}

      {/* Track Lock & Multi-Track Management Bar (V1, A1, A2 Toggle) */}
      {!isCollapsed && (
      <>
      <div className="px-3 py-1 bg-neutral-950 border-b border-neutral-900 flex items-center justify-between gap-2 text-[10px] overflow-x-auto no-scrollbar" dir="rtl">
        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleVideoTrackLock && (
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                onToggleVideoTrackLock();
              }}
              className={`min-h-[26px] px-2 rounded-lg border flex items-center gap-1 font-bold cursor-pointer whitespace-nowrap transition-colors ${
                isVideoTrackLocked
                  ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                  : 'bg-neutral-900 border-neutral-800 text-cyan-200 hover:border-cyan-500/50'
              }`}
              title="قفل أو فتح مسار الفيديو V1"
            >
              <i className={`fa-solid ${isVideoTrackLocked ? 'fa-lock' : 'fa-lock-open'} text-[9px]`} />
              <span>V1 الفيديو</span>
            </button>
          )}
          {onToggleAudioTrackLock && (
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                onToggleAudioTrackLock();
              }}
              className={`min-h-[26px] px-2 rounded-lg border flex items-center gap-1 font-bold cursor-pointer whitespace-nowrap transition-colors ${
                isAudioTrackLocked
                  ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                  : 'bg-neutral-900 border-neutral-800 text-sky-200 hover:border-sky-400/50'
              }`}
              title="قفل أو فتح مسارات الصوت A1 / A2"
            >
              <i className={`fa-solid ${isAudioTrackLocked ? 'fa-lock' : 'fa-lock-open'} text-[9px]`} />
              <span>A1/A2 الصوت</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              const hasClipsOnA2 = audioLayers.some((l) => (l.lane || 0) >= 1);
              if (hasClipsOnA2) {
                onSelectTrack('audio');
                onOpenAudioTab();
                return;
              }
              setShowSecondAudioLane((prev) => !prev);
            }}
            className={`min-h-[26px] px-2.5 rounded-lg border font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
              audioLaneIndices.length >= 2
                ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                : 'bg-neutral-900 border-amber-500/40 text-amber-300 hover:bg-amber-500/15'
            }`}
            title="تبديل إظهار أو إخفاء المسار الصوتي الثاني A2 لخلط صوت المحرك مع الموسيقى"
          >
            <i className={`fa-solid ${audioLaneIndices.length >= 2 ? 'fa-layer-group' : 'fa-plus'} text-[9px]`} />
            <span>
              {audioLayers.some((l) => (l.lane || 0) >= 1)
                ? `A2 صوت المحرك (${audioLayers.filter((l) => (l.lane || 0) >= 1).length})`
                : showSecondAudioLane
                ? 'إخفاء A2 (المحرك)'
                : 'تفعيل A2 (صوت المحرك)'}
            </span>
          </button>
        </div>
        <span className="text-neutral-500 hidden sm:inline whitespace-nowrap">
          {isAudioTrackLocked ? 'الصوت محمي ومقفل 🔒' : 'V1 فيديو · A1 موسيقى · A2 صوت المحرك'}
        </span>
      </div>

      {/* Scrollable Horizontal Multi-Track Timeline (Scroll locks automatically during clip/audio drag!) */}
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget && !isDraggingTimeline) {
            setQuickMenuClipId(null);
            setQuickMenuAudioId(null);
            onClearSelection?.();
          }
        }}
        className={`${
          isDraggingTimeline ? 'overflow-x-hidden touch-none' : 'overflow-x-auto'
        } no-scrollbar bg-neutral-950 px-3`}
        dir="ltr"
      >
        <div
          ref={tracksAreaRef}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDraggingTimeline) {
              setQuickMenuClipId(null);
              setQuickMenuAudioId(null);
              onClearSelection?.();
            }
          }}
          style={{ width: `${timelineWidthPx}px` }}
          className="relative min-w-full py-1"
        >
          {/* 1. Ruler + Beats Markers */}
          <div
            onPointerDown={handleRulerPointerDown}
            onPointerMove={handleRulerPointerMove}
            onPointerUp={handleRulerPointerUp}
            onPointerCancel={handleRulerPointerUp}
            className="h-6 border-b border-neutral-800 relative cursor-ew-resize touch-none"
          >
            {ticks.map((sec) => (
              <div
                key={sec}
                style={{ left: `${sec * pxPerSec}px` }}
                className="absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none"
              >
                <span className="text-[9px] font-mono text-neutral-500 leading-none pt-0.5">
                  {sec}s
                </span>
                <div className="w-px h-1.5 bg-neutral-700" />
              </div>
            ))}

            {/* Clickable Music & Engine Peak Beat Diamonds */}
            {beats.map((b, i) => (
              <button
                key={`${b}-${i}`}
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  audioService.playClickSound();
                  onScrubPlayhead(b);
                }}
                style={{ left: `${b * pxPerSec}px` }}
                className="absolute bottom-0.5 -translate-x-1/2 w-2.5 h-2.5 bg-amber-400 hover:bg-amber-200 hover:scale-125 rotate-45 cursor-pointer z-20 shadow-[0_0_6px_rgba(251,191,36,0.8)] transition-transform"
                title={`القفز إلى نقطة الإيقاع ${b.toFixed(2)}ث`}
              />
            ))}

            {/* Floating Live Trim Duration Pill */}
            {trimFeedback && (
              <div
                style={{
                  left: `${Math.max(50, Math.min(timelineWidthPx - 60, trimFeedback.anchorPx))}px`,
                }}
                className={`absolute top-0 -translate-x-1/2 z-40 px-2 py-0.5 rounded-full text-black text-[10px] font-mono font-black whitespace-nowrap pointer-events-none ${
                  snapGuideSec !== null ? 'bg-amber-400 shadow-lg' : 'bg-cyan-400'
                }`}
                dir="rtl"
              >
                {snapGuideSec !== null
                  ? `🧲 ${trimFeedback.lengthSec.toFixed(1)}ث`
                  : `${trimFeedback.lengthSec.toFixed(1)}ث`}
              </div>
            )}

            {/* Floating Live Audio Move/Trim & Magnetic Snap / Collision Feedback Pill */}
            {audioFeedback && (
              <div
                style={{
                  left: `${Math.max(70, Math.min(timelineWidthPx - 75, audioFeedback.anchorPx))}px`,
                }}
                className={`absolute top-0 -translate-x-1/2 z-40 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black whitespace-nowrap pointer-events-none shadow-lg ${
                  audioFeedback.collision
                    ? 'bg-rose-500 text-white ring-2 ring-amber-300'
                    : audioFeedback.snapped
                    ? 'bg-amber-400 text-black'
                    : 'bg-sky-400 text-black'
                }`}
                dir="rtl"
              >
                {audioFeedback.collision
                  ? audioFeedback.label
                  : audioFeedback.snapped
                  ? `🧲 ${audioFeedback.label}`
                  : audioFeedback.label}
              </div>
            )}
          </div>

          {/* 1B. Dedicated V2 Overlay / PiP Track Row (when active — strict track separation from V1 & Audio) */}
          {pipOverlay && (
            <div className="h-8 relative my-1 rounded-lg bg-emerald-950/35 border border-emerald-500/35">
              <button
                type="button"
                onClick={() => {
                  onSelectTrack('pip');
                  onOpenPipTab();
                }}
                style={{
                  left: `${(pipOverlay.startSec ?? 0) * pxPerSec}px`,
                  width: `${Math.max(82, ((pipOverlay.endSec ?? totalDuration) - (pipOverlay.startSec ?? 0)) * pxPerSec)}px`,
                }}
                className="absolute top-0.5 bottom-0.5 rounded-lg bg-emerald-500/25 border border-emerald-400/70 px-2 flex items-center justify-between gap-1.5 text-[10px] text-emerald-200 font-bold cursor-pointer overflow-hidden"
                title="مسار التراكب المستقل (V2)"
              >
                <span className="px-1 rounded bg-emerald-400 text-black text-[8px] font-black shrink-0">
                  V2
                </span>
                <span className="truncate">تراكب / صورة داخل صورة (PiP)</span>
              </button>
            </div>
          )}

          {/* 2. Main Video Track (V1) — Strictly Separated Track with Real-Time Push/Shift Reorder */}
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget && !isDraggingTimeline) {
                setQuickMenuClipId(null);
                setQuickMenuAudioId(null);
                onClearSelection?.();
              }
            }}
            className={`h-16 relative my-1.5 rounded-xl border border-cyan-500/20 bg-neutral-900/30 transition-opacity ${isVideoTrackLocked ? 'opacity-75' : ''}`}
          >
            <span className="absolute top-1 left-1.5 z-10 px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 text-[8px] font-mono font-black pointer-events-none">
              V1
            </span>
            {clipSegments.map((seg, idx) => {
              const isSelected = seg.clip.id === selectedClipId;
              const isBeingDragged = draggingClipState?.clipId === seg.clip.id;
              const isDropTarget =
                draggingClipState &&
                draggingClipState.clipId !== seg.clip.id &&
                draggingClipState.targetIndex === idx;
              const widthPx = Math.max(18, seg.length * pxPerSec);
              const leftPx = seg.startAt * pxPerSec;

              // Smooth Push/Shift translation so adjacent V1 clips part cleanly instead of overlapping
              let pushShiftPx = 0;
              if (draggingClipState && !isBeingDragged) {
                const draggedSeg = clipSegments[draggingClipState.origIndex];
                const draggedSpanPx = draggedSeg ? Math.max(18, draggedSeg.length * pxPerSec) : 64;
                if (
                  draggingClipState.origIndex < draggingClipState.targetIndex &&
                  idx > draggingClipState.origIndex &&
                  idx <= draggingClipState.targetIndex
                ) {
                  pushShiftPx = -draggedSpanPx;
                } else if (
                  draggingClipState.origIndex > draggingClipState.targetIndex &&
                  idx >= draggingClipState.targetIndex &&
                  idx < draggingClipState.origIndex
                ) {
                  pushShiftPx = draggedSpanPx;
                }
              }

              return (
                <React.Fragment key={seg.clip.id}>
                  <div
                    data-clip-id={seg.clip.id}
                    onPointerDown={(e) => startClipReorderDrag(e, seg, idx)}
                    onPointerMove={moveClipReorderDrag}
                    onPointerUp={endClipReorderDrag}
                    onPointerCancel={endClipReorderDrag}
                    onTouchStart={(e) => e.stopPropagation()}
                    onTouchMove={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (draggingClipState?.clipId === seg.clip.id) return;
                      audioService.playClickSound();
                      onSelectTrack('video');
                      // Strict playhead separation: tapping a clip selects it without jumping the playhead
                      onSelectClip(seg.clip.id);
                      setQuickMenuClipId((prev) =>
                        prev === seg.clip.id ? null : seg.clip.id
                      );
                    }}
                    style={{
                      left: `${leftPx}px`,
                      width: `${widthPx}px`,
                      touchAction: 'none',
                      transform: isBeingDragged
                        ? `translateX(${draggingClipState.deltaX}px) scale(1.03)`
                        : pushShiftPx !== 0
                        ? `translateX(${pushShiftPx}px)`
                        : undefined,
                    }}
                    className={`timeline-clip group absolute top-0.5 bottom-0.5 rounded-xl overflow-hidden touch-none transition-transform duration-150 ${
                      isVideoTrackLocked
                        ? 'cursor-not-allowed'
                        : clipSegments.length > 1
                        ? 'cursor-grab active:cursor-grabbing'
                        : 'cursor-pointer'
                    } ${
                      isBeingDragged
                        ? 'ring-2 ring-amber-400 z-[100] shadow-2xl opacity-95'
                        : isDropTarget
                        ? 'ring-2 ring-emerald-400 z-20'
                        : isSelected
                        ? 'selected ring-2 ring-cyan-400 z-10'
                        : 'border border-neutral-700 opacity-90 hover:opacity-100'
                    }`}
                  >
                    {seg.clip.posterUrl ? (
                      <img
                        src={seg.clip.posterUrl}
                        alt={seg.clip.title}
                        loading="lazy"
                        className="w-full h-full object-cover pointer-events-none"
                      />
                    ) : isPlayableVideoClip(seg.clip.url, seg.clip.mediaType) ? (
                      <video
                        src={seg.clip.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover pointer-events-none"
                      />
                    ) : seg.clip.url ? (
                      <img
                        src={seg.clip.url}
                        alt={seg.clip.title}
                        loading="lazy"
                        className="w-full h-full object-cover pointer-events-none"
                      />
                    ) : null}
                    <div className="video-clip-gradient absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/45 pointer-events-none" />

                    {/* Accurate Video Clip Audio / Engine Waveform Terrain for Peak Cutting */}
                    <VideoClipWaveformStrip
                      clip={seg.clip}
                      widthPx={widthPx}
                      isSelected={isSelected}
                      isMuted={Boolean(audioEngineering.originalMuted)}
                      isEngineBoost={
                        audioEngineering.aiIsolationMode === 'engine_boost' ||
                        audioEngineering.beatSyncMode === 'v8_exhaust'
                      }
                    />

                    {/* Direct X Delete & Replace Quick Buttons directly on Clip */}
                    {!isVideoTrackLocked && (
                      <div
                        className="absolute top-1 left-1.5 flex items-center gap-1 z-30"
                        onPointerDown={(e) => e.stopPropagation()}
                        onTouchStart={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            audioService.playClickSound();
                            onDeleteClipById(seg.clip.id);
                          }}
                          className="w-5 h-5 rounded-full bg-black/85 hover:bg-rose-600 text-white text-[9px] font-black flex items-center justify-center border border-white/25 cursor-pointer shadow"
                          title="حذف / استبدال فوري (X)"
                        >
                          ✕
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            audioService.playClickSound();
                            onReplaceClipById(seg.clip.id);
                          }}
                          className="w-5 h-5 rounded-full bg-black/85 hover:bg-cyan-500 hover:text-black text-cyan-300 text-[8px] flex items-center justify-center border border-white/25 cursor-pointer shadow"
                          title="استبدال هذا المقطع"
                        >
                          <i className="fa-solid fa-arrows-rotate" />
                        </button>
                      </div>
                    )}

                    {/* Keyframe & SpeedCurve Micro Badges */}
                    <div className="absolute top-1 right-1.5 flex items-center gap-1 pointer-events-none">
                      {seg.clip.keyframes && seg.clip.keyframes.length > 0 && (
                        <span className="px-1 rounded bg-amber-400 text-black text-[8px] font-black">
                          ◆{seg.clip.keyframes.length}
                        </span>
                      )}
                      {seg.clip.speedCurve && seg.clip.speedCurve.presetId !== 'normal' && (
                        <span className="px-1 rounded bg-cyan-400 text-black text-[8px] font-black">
                          ⚡
                        </span>
                      )}
                    </div>

                    {/* Interactive Clickable Keyframe Diamonds on Timeline Clip */}
                    {(seg.clip.keyframes || []).map((kf) => {
                      const kfGlobalSec = seg.startAt + kf.timeSec;
                      const isActiveKf = Math.abs(kfGlobalSec - playheadSec) <= 0.25;
                      const xOffsetPx = Math.max(8, Math.min(widthPx - 8, kf.timeSec * pxPerSec));
                      return (
                        <button
                          key={kf.id}
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onTouchStart={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            audioService.playClickSound();
                            onSelectClip(seg.clip.id, Number(kfGlobalSec.toFixed(2)));
                            onOpenKeyframeEditor?.(seg.clip.id);
                          }}
                          style={{ left: `${xOffsetPx}px`, touchAction: 'none' }}
                          className={`absolute bottom-1.5 -translate-x-1/2 w-2.5 h-2.5 rotate-45 border z-30 cursor-pointer transition-transform ${
                            isActiveKf
                              ? 'bg-amber-300 border-white scale-125 shadow-[0_0_8px_rgba(251,191,36,0.95)]'
                              : 'bg-amber-400/90 border-neutral-950 hover:scale-125'
                          }`}
                          title={`نقطة تحريك عند ${kf.timeSec.toFixed(1)}ث (الحجم ${kf.scale}% · دوران ${kf.rotation}°)`}
                        />
                      );
                    })}

                    <span className="clip-title absolute bottom-1 right-2 left-5 truncate text-[9px] font-mono font-bold text-white bg-black/70 px-1.5 rounded pointer-events-none tabular-nums">
                      {seg.clip.title} · {seg.length.toFixed(1)}ث
                    </span>

                    {isSelected && !isVideoTrackLocked && (
                      <>
                        <div
                          onPointerDown={(e) => startEdgeTrim(e, seg, 'left')}
                          onPointerMove={moveEdgeTrim}
                          onPointerUp={endEdgeTrim}
                          onPointerCancel={endEdgeTrim}
                          onTouchStart={(e) => e.stopPropagation()}
                          onTouchMove={(e) => e.stopPropagation()}
                          style={{ touchAction: 'none' }}
                          className="trim-handle left absolute left-0 top-0 bottom-0 w-4 bg-cyan-400 cursor-ew-resize flex items-center justify-center gap-0.5 touch-none z-20"
                        >
                          <div className="w-0.5 h-5 bg-black rounded-full" />
                          <div className="w-0.5 h-5 bg-black rounded-full" />
                        </div>
                        <div
                          onPointerDown={(e) => startEdgeTrim(e, seg, 'right')}
                          onPointerMove={moveEdgeTrim}
                          onPointerUp={endEdgeTrim}
                          onPointerCancel={endEdgeTrim}
                          onTouchStart={(e) => e.stopPropagation()}
                          onTouchMove={(e) => e.stopPropagation()}
                          style={{ touchAction: 'none' }}
                          className="trim-handle right absolute right-0 top-0 bottom-0 w-4 bg-cyan-400 cursor-ew-resize flex items-center justify-center gap-0.5 touch-none z-20"
                        >
                          <div className="w-0.5 h-5 bg-black rounded-full" />
                          <div className="w-0.5 h-5 bg-black rounded-full" />
                        </div>
                      </>
                    )}
                  </div>

                  {/* Clean Transition Button at Seam */}
                  {idx < clipSegments.length - 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenTransitionEdit(seg.clip.id);
                      }}
                      style={{ left: `${seg.endAt * pxPerSec - 11}px` }}
                      className="absolute top-1/2 -translate-y-1/2 w-5 h-5 rounded-md bg-neutral-900 border border-neutral-600 text-cyan-400 flex items-center justify-center text-[8px] z-20 cursor-pointer"
                      title="الانتقال"
                    >
                      <i
                        className={`fa-solid ${
                          TRANSITION_PRESETS.find((t) => t.id === seg.clip.transitionAfter)?.icon ||
                          'fa-bolt'
                        }`}
                      />
                    </button>
                  )}
                </React.Fragment>
              );
            })}

            {clipSegments.length === 0 ? (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  onRequestInsertClip(0);
                }}
                className="w-full h-full rounded-xl bg-neutral-900/75 hover:bg-neutral-900 border border-dashed border-cyan-500/60 hover:border-cyan-400 text-cyan-300 flex items-center justify-center gap-2 text-xs font-black cursor-pointer transition-colors"
              >
                <i className="fa-solid fa-plus text-sm" />
                <span>المخطط الزمني مهيأ وفارغ — اضغط لإضافة أول مقطع</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  onRequestInsertClip(clipSegments.length);
                }}
                style={{ left: `${totalDuration * pxPerSec + 10}px` }}
                className="absolute top-0.5 bottom-0.5 w-11 rounded-xl bg-neutral-900 hover:bg-cyan-500 hover:text-black border border-dashed border-cyan-400/70 text-cyan-300 flex items-center justify-center cursor-pointer transition-colors"
                title="إضافة مقطع"
              >
                <i className="fa-solid fa-plus text-sm" />
              </button>
            )}
          </div>

          {/* 3. DRAGGABLE & COLLISION-SAFE MULTI-LAYER AUDIO LANES (A1, A2...) WITH WAVEFORM */}
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget && !isDraggingTimeline) {
                setQuickMenuClipId(null);
                setQuickMenuAudioId(null);
                onClearSelection?.();
              }
            }}
            className={`space-y-1.5 my-1.5 transition-opacity ${isAudioTrackLocked ? 'opacity-75' : ''}`}
          >
            {audioLaneIndices.map((laneIdx) => {
              const laneLayers = audioLayers.filter((l) => (l.lane || 0) === laneIdx);
              return (
                <div
                  key={`audio-lane-${laneIdx}`}
                  onClick={(e) => {
                    if (e.target === e.currentTarget && !isDraggingTimeline) {
                      setQuickMenuClipId(null);
                      setQuickMenuAudioId(null);
                      onClearSelection?.();
                    }
                  }}
                  className={`h-12 relative rounded-xl border ${
                    laneIdx === 0
                      ? 'bg-sky-950/20 border-sky-500/25'
                      : 'bg-amber-950/15 border-amber-500/25'
                  }`}
                >
                  {laneLayers.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTrack('audio');
                        onOpenAudioTab();
                      }}
                      className="w-full h-full px-3 flex items-center gap-2 text-[10px] text-neutral-400 hover:text-sky-300 cursor-pointer relative overflow-hidden"
                      dir="rtl"
                    >
                      {laneIdx === 0 && (
                        <div
                          aria-hidden="true"
                          className="absolute inset-x-3 inset-y-1.5 flex items-center justify-between gap-[2px] opacity-35 pointer-events-none"
                        >
                          {generateSyntheticWaveformPeaks(
                            audioEngineering.extractedAudioTrackName || musicTitle || 'sari-default-a1',
                            audioEngineering.beatSyncMode === 'v8_exhaust' ? 'mercedes' : undefined,
                            'music',
                            72
                          ).map((amp, wIdx) => (
                            <span
                              key={wIdx}
                              style={{ height: `${Math.max(16, Math.round(amp * 88))}%` }}
                              className={`flex-1 max-w-[3px] rounded-full ${
                                amp >= 0.74 ? 'bg-amber-300' : 'bg-sky-400/70'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                      <span
                        className={`relative z-10 px-1.5 py-0.5 rounded text-[9px] font-mono font-black ${
                          laneIdx === 0
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        A{laneIdx + 1}
                      </span>
                      <i className="fa-solid fa-music text-sky-400 text-[9px] relative z-10" />
                      <span className="truncate relative z-10 bg-neutral-950/60 px-1.5 rounded">
                        {laneIdx === 0
                          ? `${audioEngineering.extractedAudioTrackName || musicTitle} · اضغط لإضافة الموسيقى الخلفية`
                          : 'مسار A2 (صوت المحرك / مؤثرات) · اضغط لإضافة هدير المحرك وخلطه مع الموسيقى'}
                      </span>
                    </button>
                  ) : (
                    laneLayers.map((layer) => {
                      const lenSec = Math.max(0.5, layer.trimEndSec - layer.trimStartSec);
                      const leftPx = layer.startSec * pxPerSec;
                      const widthPx = Math.max(24, lenSec * pxPerSec);
                      const isCompactAudio = widthPx < 92;
                      const isAudSel = layer.id === selectedAudioLayerId;
                      const isAudioDragged = activeDraggingAudioId === layer.id;
                      const fadeInPct = Math.min(40, (layer.fadeInSec / lenSec) * 100);
                      const fadeOutPct = Math.min(40, (layer.fadeOutSec / lenSec) * 100);
                      const isCollisionActive = Boolean(audioFeedback?.collision && isAudSel);

                      return (
                        <div
                          key={layer.id}
                          data-clip-id={layer.id}
                          onPointerDown={(e) => startAudioDrag(e, layer, 'move')}
                          onPointerMove={moveAudioDrag}
                          onPointerUp={endAudioDrag}
                          onPointerCancel={endAudioDrag}
                          onTouchStart={(e) => e.stopPropagation()}
                          onTouchMove={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            left: `${leftPx}px`,
                            width: `${widthPx}px`,
                            touchAction: 'none',
                          }}
                          className={`timeline-clip absolute top-0.5 bottom-0.5 rounded-xl overflow-hidden touch-none flex items-center justify-between ${
                            isCompactAudio ? 'px-3.5' : 'px-6'
                          } select-none ${
                            isAudioTrackLocked
                              ? 'cursor-not-allowed'
                              : 'cursor-grab active:cursor-grabbing'
                          } ${
                            layer.muted
                              ? 'bg-neutral-800/80 border border-neutral-600 text-neutral-400'
                              : isCollisionActive
                              ? 'bg-sky-900/95 border-2 border-rose-400 ring-2 ring-amber-400 text-white z-[100] shadow-[0_0_16px_rgba(251,113,133,0.45)]'
                              : isAudioDragged
                              ? 'bg-sky-900/95 border-2 border-cyan-300 text-white z-[100] shadow-2xl'
                              : isAudSel
                              ? 'selected bg-sky-900/95 border-2 border-sky-400 text-white z-20 shadow-[0_0_12px_rgba(56,189,248,0.28)]'
                              : laneIdx >= 1
                              ? 'bg-amber-950/75 border border-amber-500/60 text-amber-100 z-10'
                              : 'bg-sky-950/90 border border-sky-600/70 text-sky-100 z-10'
                          }`}
                          title={
                            isAudioTrackLocked
                              ? 'مسار الصوت مقفل 🔒 — نقرتان أو أيقونة الترس ⚙️ لفتح إعدادات الصوت'
                              : 'اسحب أفقياً لتحريك المسار الصوتي · نقرة واحدة للقائمة السريعة · نقرتان للإعدادات'
                          }
                        >
                          {/* Real / Acoustic Audio Waveform Visualization */}
                          <AudioClipWaveform layer={layer} widthPx={widthPx} />

                          {/* Visual Fade In & Fade Out Slope Curves */}
                          {fadeInPct > 0 && (
                            <div
                              style={{ width: `${fadeInPct}%` }}
                              className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-black/65 to-transparent pointer-events-none"
                            >
                              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full opacity-80">
                                <line x1="0" y1="100" x2="100" y2="6" stroke="#22d3ee" strokeWidth="3" />
                              </svg>
                            </div>
                          )}
                          {fadeOutPct > 0 && (
                            <div
                              style={{ width: `${fadeOutPct}%` }}
                              className="absolute right-0 top-0 bottom-0 bg-gradient-to-l from-black/65 to-transparent pointer-events-none"
                            >
                              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full opacity-80">
                                <line x1="0" y1="6" x2="100" y2="100" stroke="#fbbf24" strokeWidth="3" />
                              </svg>
                            </div>
                          )}

                          {/* Interactive Draggable Fade-In & Fade-Out Handles */}
                          {!isAudioTrackLocked && !isCompactAudio && (
                            <>
                              <div
                                onPointerDown={(e) => startAudioDrag(e, layer, 'fade_in')}
                                onPointerMove={moveAudioDrag}
                                onPointerUp={endAudioDrag}
                                onPointerCancel={endAudioDrag}
                                onTouchStart={(e) => e.stopPropagation()}
                                onTouchMove={(e) => e.stopPropagation()}
                                style={{
                                  left: `${Math.max(22, Math.min(widthPx * 0.44, layer.fadeInSec * pxPerSec + 20))}px`,
                                  touchAction: 'none',
                                }}
                                className="absolute top-0.5 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-cyan-300 border-2 border-neutral-950 shadow-[0_0_8px_rgba(34,211,238,0.9)] cursor-ew-resize z-35 touch-none hover:scale-125 transition-transform"
                                title={`اسحب للتحكم بالدخول التدريجي (Fade In: ${layer.fadeInSec.toFixed(1)}ث)`}
                              />
                              <div
                                onPointerDown={(e) => startAudioDrag(e, layer, 'fade_out')}
                                onPointerMove={moveAudioDrag}
                                onPointerUp={endAudioDrag}
                                onPointerCancel={endAudioDrag}
                                onTouchStart={(e) => e.stopPropagation()}
                                onTouchMove={(e) => e.stopPropagation()}
                                style={{
                                  right: `${Math.max(22, Math.min(widthPx * 0.44, layer.fadeOutSec * pxPerSec + 20))}px`,
                                  touchAction: 'none',
                                }}
                                className="absolute top-0.5 translate-x-1/2 w-3.5 h-3.5 rounded-full bg-amber-300 border-2 border-neutral-950 shadow-[0_0_8px_rgba(251,191,36,0.9)] cursor-ew-resize z-35 touch-none hover:scale-125 transition-transform"
                                title={`اسحب للتحكم بالتلاشي التدريجي للخروج (Fade Out: ${layer.fadeOutSec.toFixed(1)}ث)`}
                              />
                            </>
                          )}

                          <div className="flex items-center gap-1.5 min-w-0 z-10 pointer-events-none">
                            <span className="text-[9px] font-mono text-sky-300 shrink-0">
                              A{laneIdx + 1}
                            </span>
                            {!isCompactAudio && (
                              <span className="text-[10px] font-bold truncate">{layer.title}</span>
                            )}
                          </div>

                          {!isCompactAudio && (
                          <div className="flex items-center gap-1 z-20 shrink-0">
                            {widthPx >= 145 && (
                              <span className="text-[9px] font-mono text-sky-300 tabular-nums pointer-events-none">
                                {layer.muted ? 'كتم' : `${layer.volume}%`}
                              </span>
                            )}
                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onTouchStart={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                openAudioSettingsForLayer(layer.id);
                              }}
                              style={{ touchAction: 'none' }}
                              className="w-5 h-5 rounded-full bg-sky-500/25 hover:bg-sky-400 hover:text-black border border-sky-400/50 text-sky-200 text-[9px] flex items-center justify-center cursor-pointer transition-colors"
                              title="إعدادات الصوت (حزمة الصوتيات)"
                              aria-label="إعدادات الصوت"
                            >
                              <i className="fa-solid fa-gear" />
                            </button>
                            {onDeleteAudioLayer && !isAudioTrackLocked && (
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onTouchStart={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteAudioLayer(layer.id);
                                }}
                                style={{ touchAction: 'none' }}
                                className="w-5 h-5 rounded-full bg-black/75 hover:bg-rose-600 text-white text-[9px] flex items-center justify-center cursor-pointer"
                                title="حذف المسار الصوتي"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                          )}

                          {/* Wide Touch-Friendly Audio Trim Handles (Responsive width + isolated touch events) */}
                          {!isAudioTrackLocked && (
                            <>
                              <div
                                onPointerDown={(e) => startAudioDrag(e, layer, 'trim_left')}
                                onPointerMove={moveAudioDrag}
                                onPointerUp={endAudioDrag}
                                onPointerCancel={endAudioDrag}
                                onTouchStart={(e) => e.stopPropagation()}
                                onTouchMove={(e) => e.stopPropagation()}
                                style={{ touchAction: 'none' }}
                                className={`absolute left-0 top-0 bottom-0 ${
                                  isCompactAudio ? 'w-3' : 'w-5'
                                } bg-sky-400/90 hover:bg-sky-300 active:bg-white cursor-ew-resize z-30 flex items-center justify-center gap-0.5 touch-none border-r border-black/30`}
                                title="اسحب لتقصير أو تمديد بداية الصوت"
                              >
                                <span className="w-0.5 h-5 bg-neutral-950 rounded-full pointer-events-none" />
                                {!isCompactAudio && (
                                  <span className="w-0.5 h-5 bg-neutral-950 rounded-full pointer-events-none" />
                                )}
                              </div>
                              <div
                                onPointerDown={(e) => startAudioDrag(e, layer, 'trim_right')}
                                onPointerMove={moveAudioDrag}
                                onPointerUp={endAudioDrag}
                                onPointerCancel={endAudioDrag}
                                onTouchStart={(e) => e.stopPropagation()}
                                onTouchMove={(e) => e.stopPropagation()}
                                style={{ touchAction: 'none' }}
                                className={`absolute right-0 top-0 bottom-0 ${
                                  isCompactAudio ? 'w-3' : 'w-5'
                                } bg-sky-400/90 hover:bg-sky-300 active:bg-white cursor-ew-resize z-30 flex items-center justify-center gap-0.5 touch-none border-l border-black/30`}
                                title="اسحب لتقصير أو تمديد نهاية الصوت"
                              >
                                <span className="w-0.5 h-5 bg-neutral-950 rounded-full pointer-events-none" />
                                {!isCompactAudio && (
                                  <span className="w-0.5 h-5 bg-neutral-950 rounded-full pointer-events-none" />
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>

          {/* 3B. Dedicated Timed Auto-Captions Track (CC) Synced with Audio & Playhead */}
          {autoCaptions.length > 0 && (
            <div className="h-9 relative my-1.5 rounded-xl bg-cyan-950/20 border border-cyan-500/30">
              <span className="absolute top-1 left-1.5 z-10 px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 text-[8px] font-mono font-black pointer-events-none">
                CC
              </span>
              {autoCaptions.map((cap) => {
                const lenSec = Math.max(0.4, cap.endSec - cap.startSec);
                const leftPx = Math.max(0, cap.startSec * pxPerSec);
                const widthPx = Math.max(38, lenSec * pxPerSec);
                const isActiveCap = playheadSec >= cap.startSec && playheadSec <= cap.endSec;
                const isGold = cap.style === 'gold';

                return (
                  <div
                    key={cap.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      audioService.playClickSound();
                      onSelectTrack('text');
                      onScrubPlayhead(cap.startSec);
                      onOpenCaptionsTab?.();
                    }}
                    style={{
                      left: `${leftPx}px`,
                      width: `${widthPx}px`,
                    }}
                    className={`absolute top-0.5 bottom-0.5 rounded-lg px-2 flex items-center justify-between gap-1 cursor-pointer overflow-hidden transition-all ${
                      isActiveCap
                        ? isGold
                          ? 'bg-amber-400/35 border-2 border-amber-300 text-amber-100 z-20 shadow-[0_0_10px_rgba(251,191,36,0.45)]'
                          : 'bg-cyan-400/35 border-2 border-cyan-300 text-white z-20 shadow-[0_0_10px_rgba(34,211,238,0.45)]'
                        : isGold
                        ? 'bg-amber-950/75 border border-amber-500/50 text-amber-200 z-10 hover:border-amber-300'
                        : 'bg-cyan-950/80 border border-cyan-500/50 text-cyan-100 z-10 hover:border-cyan-300'
                    }`}
                    title={`${cap.text} (${cap.startSec}ث - ${cap.endSec}ث)`}
                    dir="rtl"
                  >
                    <span className="text-[10px] font-bold truncate pointer-events-none">
                      {cap.text}
                    </span>
                    {onDeleteCaption && widthPx >= 58 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          audioService.playClickSound();
                          onDeleteCaption(cap.id);
                        }}
                        className="w-4 h-4 rounded-full bg-black/60 hover:bg-rose-600 text-white text-[8px] flex items-center justify-center shrink-0 cursor-pointer"
                        title="حذف سطر الترجمة"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 4. Lightweight Active Layers Summary Chips */}
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget && !isDraggingTimeline) {
                setQuickMenuClipId(null);
                setQuickMenuAudioId(null);
                onClearSelection?.();
              }
            }}
            className="h-7 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
            dir="rtl"
          >
            {(textOverlays.length > 0 || autoCaptions.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  onSelectTrack('text');
                  if (autoCaptions.length > 0 && onOpenCaptionsTab) {
                    onOpenCaptionsTab();
                  } else {
                    onOpenTextTab();
                  }
                }}
                className={`h-6 px-2.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0 ${
                  activeTrackType === 'text'
                    ? 'bg-amber-950 border-amber-400 text-amber-200'
                    : 'bg-neutral-900 border-neutral-800 text-amber-300'
                }`}
              >
                <span className="font-mono text-[9px]">Aa</span>
                <span>
                  {autoCaptions.length > 0
                    ? `ترجمة (${autoCaptions.length})`
                    : `نصوص (${textOverlays.length})`}
                </span>
              </button>
            )}

            {pipOverlay && (
              <button
                type="button"
                onClick={() => {
                  onSelectTrack('pip');
                  onOpenPipTab();
                }}
                className={`h-6 px-2.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0 ${
                  activeTrackType === 'pip'
                    ? 'bg-emerald-950 border-emerald-400 text-emerald-200'
                    : 'bg-neutral-900 border-neutral-800 text-emerald-300'
                }`}
              >
                <i className="fa-solid fa-layer-group text-[9px]" />
                <span>تراكب PiP</span>
              </button>
            )}

            {(isRecordingVoiceover || voiceoverCount > 0) && (
              <button
                type="button"
                onClick={() => {
                  onSelectTrack('voiceover');
                  onOpenAudioTab();
                }}
                className="h-6 px-2.5 rounded-lg bg-rose-950/80 border border-rose-400/60 text-rose-200 text-[10px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <i className="fa-solid fa-microphone text-[9px]" />
                <span>
                  {isRecordingVoiceover
                    ? `جاري التسجيل (${liveWaveformLevels[0] ?? 20}%)`
                    : `تسجيل مايك (${voiceoverCount})`}
                </span>
              </button>
            )}
          </div>

          {/* Full-Height Translucent Beat Marker Alignment Guide Lines */}
          {beats.map((b, i) => (
            <div
              key={`beat-guide-${b}-${i}`}
              style={{ left: `${b * pxPerSec}px` }}
              className={`absolute top-6 bottom-6 w-px border-l border-dashed pointer-events-none z-15 ${
                audioEngineering.beatSyncEnabled
                  ? 'border-amber-400/55'
                  : 'border-amber-400/30'
              }`}
            />
          ))}

          {/* Vertical Magnetic Snap Guide Line */}
          {snapGuideSec !== null && (
            <div
              style={{
                left: `${Math.max(0, snapGuideSec) * pxPerSec}px`,
              }}
              className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-35 pointer-events-none shadow-[0_0_8px_rgba(251,191,36,0.95)]"
            />
          )}

          {/* Vertical Playhead Needle */}
          <div
            style={{
              left: `${Math.min(effectiveTimelineSec, Math.max(0, playheadSec)) * pxPerSec}px`,
            }}
            className="absolute top-0 bottom-0 w-0.5 bg-white z-30 pointer-events-none"
          >
            <div className="w-2.5 h-2.5 -ml-1 bg-cyan-400 rounded-xs rotate-45 -mt-0.5" />
          </div>
        </div>
      </div>
      </>
      )}

      {/* Draggable Divider Bar to Collapse/Expand Timeline by Swipe or Tap */}
      {onToggleCollapse && (
        <div
          role="button"
          tabIndex={0}
          aria-label={isCollapsed ? 'توسيع المخطط الزمني' : 'طي المخطط الزمني'}
          onPointerDown={(e) => {
            dividerDragStartYRef.current = e.clientY;
            try {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
          }}
          onPointerMove={(e) => {
            if (dividerDragStartYRef.current === null) return;
            const dy = e.clientY - dividerDragStartYRef.current;
            if (!isCollapsed && dy < -24) {
              dividerDragStartYRef.current = null;
              audioService.playClickSound();
              onToggleCollapse();
            } else if (isCollapsed && dy > 24) {
              dividerDragStartYRef.current = null;
              audioService.playClickSound();
              onToggleCollapse();
            }
          }}
          onPointerUp={(e) => {
            if (dividerDragStartYRef.current !== null && Math.abs(e.clientY - dividerDragStartYRef.current) < 8) {
              audioService.playClickSound();
              onToggleCollapse();
            }
            dividerDragStartYRef.current = null;
          }}
          onPointerCancel={() => {
            dividerDragStartYRef.current = null;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggleCollapse();
            }
          }}
          style={{ touchAction: 'none' }}
          className="h-4 bg-neutral-950 hover:bg-neutral-900 border-t border-neutral-900 flex items-center justify-center cursor-ns-resize touch-none transition-colors"
          title={isCollapsed ? 'اسحب للأسفل أو اضغط لتوسيع المخطط الزمني' : 'اسحب للأعلى أو اضغط لتصغير المخطط الزمني'}
        >
          <span className="w-10 h-1 rounded-full bg-neutral-700 hover:bg-cyan-400/70 transition-colors" />
        </div>
      )}
    </div>
  );
};

export const MultiTrackTimeline = memo(MultiTrackTimelineBase);
